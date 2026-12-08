import fs from 'fs/promises';
import path from 'path';
import { getGeminiClient } from '../../config/gemini.js';
import { UPLOADS_DIR } from '../../middleware/uploadMiddleware.js';

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = 20000;

function normalizeStringOrNull(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'unknown') {
    return null;
  }
  return trimmed.slice(0, 200);
}

function normalizeStringArray(value, maxItems = 12) {
  if (!Array.isArray(value)) return [];
  const cleaned = value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter((entry) => entry.length > 0 && entry.toLowerCase() !== 'unknown')
    .slice(0, maxItems);
  return [...new Set(cleaned)];
}

export function validateAiAnalysisResponse(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Gemini response is not a valid JSON object');
  }

  return {
    category: normalizeStringOrNull(parsed.category),
    brand: normalizeStringOrNull(parsed.brand),
    color: normalizeStringArray(parsed.color, 6),
    distinctiveFeatures: normalizeStringArray(parsed.distinctiveFeatures, 10),
    extractedText: normalizeStringOrNull(parsed.extractedText),
    tags: normalizeStringArray(parsed.tags, 15).map((t) => t.toLowerCase()),
  };
}

function parseJsonFromGeminiText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty response from Gemini');
  }
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Analyzes visible/user-provided item attributes using Gemini.
 * Never receives privateEvidence and never makes ownership decisions.
 */
export async function analyzeItemVisibleAttributes({
  title,
  description,
  category,
  imagePath = null,
  mimeType = null,
}) {
  const client = getGeminiClient();
  if (!client) {
    throw new Error('Gemini API key is not configured');
  }

  const prompt = [
    'You are an intake assistant for a campus Lost & Found system.',
    'Analyze ONLY the visible image details (if an image is provided) and the user-supplied title/description.',
    'Return ONLY a valid JSON object with these exact keys:',
    '{',
    '  "category": string | null,',
    '  "brand": string | null,',
    '  "color": string[],',
    '  "distinctiveFeatures": string[],',
    '  "extractedText": string | null,',
    '  "tags": string[]',
    '}',
    'Strict rules:',
    '- Do NOT invent or guess missing information. Use null or [] when unavailable.',
    '- Only set "brand" if clearly identifiable in the image or explicitly stated.',
    '- Only set "extractedText" if text/serial/label is clearly visible or stated.',
    '- Do NOT make ownership decisions or generate private verification questions/answers.',
    '',
    `User title: ${title}`,
    `User description: ${description}`,
    `User selected category: ${category || 'Unspecified'}`,
  ].join('\n');

  const contents = [prompt];

  if (imagePath && mimeType) {
    const fileBuffer = await fs.readFile(imagePath);
    contents.push({
      inlineData: {
        data: fileBuffer.toString('base64'),
        mimeType,
      },
    });
  }

  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.1,
    },
  });

  const rawText = response?.text;
  const parsed = parseJsonFromGeminiText(rawText);
  return validateAiAnalysisResponse(parsed);
}

const ALLOWED_RECOMMENDATIONS = ['possible_match', 'weak_match', 'unlikely_match'];
const ALLOWED_CONSISTENCY = ['consistent', 'uncertain', 'contradictory'];

export function validateComparisonResponse(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Gemini comparison response is not a valid JSON object');
  }

  const rawScore = Number(parsed.similarityScore);
  if (Number.isNaN(rawScore)) {
    throw new Error('Gemini comparison similarityScore is not a valid number');
  }

  const similarityScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const visualConsistency = ALLOWED_CONSISTENCY.includes(parsed.visualConsistency)
    ? parsed.visualConsistency
    : 'uncertain';
  const recommendation = ALLOWED_RECOMMENDATIONS.includes(parsed.recommendation)
    ? parsed.recommendation
    : visualConsistency === 'contradictory'
      ? 'unlikely_match'
      : similarityScore >= 60
        ? 'possible_match'
        : similarityScore >= 35
          ? 'weak_match'
          : 'unlikely_match';

  return {
    similarityScore,
    visualConsistency,
    matchReason:
      typeof parsed.matchReason === 'string' && parsed.matchReason.trim()
        ? parsed.matchReason.trim().slice(0, 800)
        : 'Visual and textual similarity evaluated.',
    matchingFeatures: normalizeStringArray(parsed.matchingFeatures, 10),
    differences: normalizeStringArray(parsed.differences, 10),
    recommendation,
  };
}

async function readSafeUploadImage(item) {
  if (!item?.image?.filename || !item?.image?.mimeType) {
    return null;
  }
  const safeFilename = path.basename(item.image.filename);
  const fullPath = path.join(UPLOADS_DIR, safeFilename);
  try {
    const buffer = await fs.readFile(fullPath);
    return {
      inlineData: {
        data: buffer.toString('base64'),
        mimeType: item.image.mimeType,
      },
    };
  } catch {
    return null;
  }
}

function summarizePublicItem(item, label) {
  const ai = item.aiAnalysis || {};
  return [
    `${label}:`,
    `- Title: ${item.title}`,
    `- Category: ${item.category || ai.category || 'Unspecified'}`,
    `- Description: ${item.description}`,
    `- Location Zone: ${item.location?.zone || 'Unspecified'}`,
    `- Date: ${item.date ? new Date(item.date).toISOString().slice(0, 10) : 'Unspecified'}`,
    `- Public AI Attributes: brand=${ai.brand || 'unknown'}, colors=${(ai.color || []).join(', ') || 'none'}, features=${(ai.distinctiveFeatures || []).join(', ') || 'none'}, text=${ai.extractedText || 'none'}, tags=${(ai.tags || []).join(', ') || 'none'}`,
  ].join('\n');
}

/**
 * Compares a lost item and a found item using Gemini (images + public descriptions/attributes).
 * Never receives privateEvidence and never establishes ownership.
 */
export async function compareLostAndFoundItems({ lostItem, foundItem }) {
  const client = getGeminiClient();
  if (!client) {
    throw new Error('Gemini API key is not configured');
  }

  const lostImagePart = await readSafeUploadImage(lostItem);
  const foundImagePart = await readSafeUploadImage(foundItem);

  const prompt = [
    'You are an AI similarity comparison assistant for a campus Lost & Found system.',
    'Compare the LOST item and the FOUND item using their public descriptions, extracted attributes, and any attached images.',
    'Return ONLY a valid JSON object with these exact keys:',
    '{',
    '  "similarityScore": number (0 to 100),',
    '  "visualConsistency": "consistent" | "uncertain" | "contradictory",',
    '  "matchReason": string,',
    '  "matchingFeatures": string[],',
    '  "differences": string[],',
    '  "recommendation": "possible_match" | "weak_match" | "unlikely_match"',
    '}',
    'Evaluate carefully:',
    '1. First check whether EACH uploaded image actually depicts the object described in its title/description/category.',
    '   If an image shows a completely different object (e.g., title says "Laptop" but image shows a sword, shoe, or unrelated object), mark visualConsistency as "contradictory", set recommendation to "unlikely_match", and keep similarityScore very low (<= 15).',
    '2. Check whether both items/images show the same type of object and compatible visible characteristics.',
    '   If the two images clearly depict different object categories (e.g., laptop vs smartphone), mark visualConsistency as "contradictory".',
    '3. If an image is blurry, dark, partial, or missing, mark visualConsistency as "uncertain" (NOT "contradictory") unless the text itself is incompatible.',
    '4. If both images show the same type of object from different angles or lighting, mark visualConsistency as "consistent".',
    'Strict rules:',
    '- similarityScore is an advisory similarity signal, NOT ownership proof.',
    '- Do NOT establish ownership or invent unobserved details.',
    '- Text similarity must NEVER hide a clear visual contradiction.',
    '',
    summarizePublicItem(lostItem, 'LOST ITEM'),
    '',
    summarizePublicItem(foundItem, 'FOUND ITEM'),
    '',
    `Images attached: lostItemImage=${Boolean(lostImagePart)}, foundItemImage=${Boolean(foundImagePart)}`,
  ].join('\n');

  const contents = [prompt];
  if (lostImagePart) {
    contents.push('Image 1 (LOST ITEM):', lostImagePart);
  }
  if (foundImagePart) {
    contents.push('Image 2 (FOUND ITEM):', foundImagePart);
  }

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Gemini comparison timed out')), GEMINI_TIMEOUT_MS)
  );

  const response = await Promise.race([
    client.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    }),
    timeoutPromise,
  ]);

  const parsed = parseJsonFromGeminiText(response?.text);
  return validateComparisonResponse(parsed);
}

const ALLOWED_ADVISORY_FLAGS = ['consistent_answers', 'uncertain', 'inconsistent_answers'];

/**
 * Advisory-only Gemini evaluation of claimant's natural-language answers.
 * NEVER receives privateEvidence or expected answers.
 */
export async function evaluateClaimAnswersAdvisory({
  itemTitle,
  itemDescription,
  questions = [],
  submittedAnswers = [],
}) {
  const client = getGeminiClient();
  if (!client) {
    throw new Error('Gemini API key is not configured');
  }

  const answerMap = new Map(submittedAnswers.map((a) => [a.questionId, a.answer]));
  const qaPairs = questions.map((q, idx) => {
    const ans = answerMap.get(q.questionId) || '(no answer provided)';
    return `Q${idx + 1}: ${q.prompt}\nClaimant Answer: ${ans}`;
  });

  const prompt = [
    'You are an advisory assistant for a campus Lost & Found human reviewer.',
    'Review the claimant answers for clarity, specificity, and consistency with the public item description.',
    'You do NOT have access to private verification answers and must NOT decide ownership.',
    'Return ONLY a valid JSON object:',
    '{',
    '  "advisoryFlag": "consistent_answers" | "uncertain" | "inconsistent_answers",',
    '  "summary": string,',
    '  "ambiguities": string[]',
    '}',
    '',
    `Public Item Title: ${itemTitle}`,
    `Public Item Description: ${itemDescription}`,
    '',
    'Questions and Claimant Answers:',
    ...qaPairs,
  ].join('\n');

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Gemini advisory check timed out')), GEMINI_TIMEOUT_MS)
  );

  const response = await Promise.race([
    client.models.generateContent({
      model: GEMINI_MODEL,
      contents: [prompt],
      config: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    }),
    timeoutPromise,
  ]);

  const parsed = parseJsonFromGeminiText(response?.text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid Gemini advisory response');
  }

  return {
    advisoryFlag: ALLOWED_ADVISORY_FLAGS.includes(parsed.advisoryFlag)
      ? parsed.advisoryFlag
      : 'uncertain',
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 600)
        : 'Advisory check completed; human review required.',
    ambiguities: normalizeStringArray(parsed.ambiguities, 6),
  };
}
