import { Item } from '../models/Item.js';
import { compareLostAndFoundItems } from './geminiService.js';

const MAX_SHORTLIST_FOR_GEMINI = 5;
const MIN_PRESCORE_FOR_GEMINI = 25;
const MIN_FINAL_SIMILARITY_SCORE = 40;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'lost', 'found', 'item', 'left', 'this', 'that',
]);

function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function jaccardOverlap(arrA = [], arrB = []) {
  const setA = new Set(arrA.map((s) => String(s).toLowerCase().trim()).filter(Boolean));
  const setB = new Set(arrB.map((s) => String(s).toLowerCase().trim()).filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const val of setA) {
    if (setB.has(val)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export function areCategoriesCompatible(itemA, itemB) {
  const catA = (itemA.category || itemA.aiAnalysis?.category || '').trim().toLowerCase();
  const catB = (itemB.category || itemB.aiAnalysis?.category || '').trim().toLowerCase();

  if (!catA || !catB || catA === 'other' || catB === 'other' || catA === 'unspecified' || catB === 'unspecified') {
    return true;
  }
  return catA === catB;
}

/**
 * Computes deterministic attribute similarity (0-100) using public/visible attributes only.
 */
export function computeAttributeScore(lostItem, foundItem) {
  let score = 0;

  // 1. Category match (up to 25 pts)
  const catA = (lostItem.category || lostItem.aiAnalysis?.category || '').toLowerCase();
  const catB = (foundItem.category || foundItem.aiAnalysis?.category || '').toLowerCase();
  if (catA && catB && catA === catB && catA !== 'other') {
    score += 25;
  } else if (catA === 'other' || catB === 'other') {
    score += 10;
  }

  // 2. Brand match (up to 20 pts)
  const brandA = (lostItem.aiAnalysis?.brand || '').toLowerCase().trim();
  const brandB = (foundItem.aiAnalysis?.brand || '').toLowerCase().trim();
  if (brandA && brandB) {
    if (brandA === brandB) {
      score += 20;
    } else if (brandA.includes(brandB) || brandB.includes(brandA)) {
      score += 12;
    }
  }

  // 3. Color overlap (up to 15 pts)
  const colorOverlap = jaccardOverlap(lostItem.aiAnalysis?.color, foundItem.aiAnalysis?.color);
  score += Math.round(colorOverlap * 15);

  // 4. AI tags + distinctive features overlap (up to 20 pts)
  const tagsA = [
    ...(lostItem.aiAnalysis?.tags || []),
    ...(lostItem.aiAnalysis?.distinctiveFeatures || []).flatMap(tokenize),
  ];
  const tagsB = [
    ...(foundItem.aiAnalysis?.tags || []),
    ...(foundItem.aiAnalysis?.distinctiveFeatures || []).flatMap(tokenize),
  ];
  const tagOverlap = jaccardOverlap(tagsA, tagsB);
  score += Math.round(tagOverlap * 20);

  // 5. Title & description keyword overlap (up to 20 pts)
  const textA = [...tokenize(lostItem.title), ...tokenize(lostItem.description)];
  const textB = [...tokenize(foundItem.title), ...tokenize(foundItem.description)];
  const textOverlap = jaccardOverlap(textA, textB);
  score += Math.round(textOverlap * 20);

  return Math.max(0, Math.min(100, score));
}

/**
 * Computes deterministic location & time proximity score (0-100).
 */
export function computeLocationTimeScore(lostItem, foundItem) {
  let score = 0;

  // Location zone (up to 60 pts)
  const zoneA = (lostItem.location?.zone || '').toLowerCase().trim();
  const zoneB = (foundItem.location?.zone || '').toLowerCase().trim();
  if (zoneA && zoneB) {
    if (zoneA === zoneB) {
      score += 60;
    } else {
      score += 15; // Same campus org, different zone
    }
  }

  // Time proximity (up to 40 pts)
  if (lostItem.date && foundItem.date) {
    const lostMs = new Date(lostItem.date).getTime();
    const foundMs = new Date(foundItem.date).getTime();
    const diffDays = Math.abs(foundMs - lostMs) / (1000 * 60 * 60 * 24);

    if (diffDays <= 1) score += 40;
    else if (diffDays <= 3) score += 32;
    else if (diffDays <= 7) score += 22;
    else if (diffDays <= 14) score += 12;
    else if (diffDays <= 30) score += 6;
  }

  return Math.max(0, Math.min(100, score));
}

/**
 * Evaluates an open targetItem against opposite-type open items in the same organization.
 * Returns ranked heuristic match candidates ready for persistence.
 */
export async function findAndScoreCandidates(targetItem) {
  if (!targetItem || targetItem.status !== 'open') {
    return [];
  }

  const oppositeType = targetItem.type === 'lost' ? 'found' : 'lost';

  // Fetch ONLY open opposite-type items in the SAME organization (privateEvidence excluded by schema select:false)
  const candidateFilter = {
    organizationId: targetItem.organizationId,
    type: oppositeType,
    status: 'open',
    _id: { $ne: targetItem._id },
  };

  if (targetItem.isDemo) {
    candidateFilter.isDemo = true;
    candidateFilter.reportedBy = targetItem.reportedBy;
  } else {
    candidateFilter.isDemo = { $ne: true };
  }

  const candidates = await Item.find(candidateFilter)
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  if (candidates.length === 0) {
    return [];
  }

  const preScored = [];
  for (const candidate of candidates) {
    if (!areCategoriesCompatible(targetItem, candidate)) {
      continue;
    }

    const lostItem = targetItem.type === 'lost' ? targetItem : candidate;
    const foundItem = targetItem.type === 'found' ? targetItem : candidate;

    const attributeScore = computeAttributeScore(lostItem, foundItem);
    const locationTimeScore = computeLocationTimeScore(lostItem, foundItem);
    const deterministicScore = Math.round((0.5 * attributeScore + 0.2 * locationTimeScore) / 0.7);

    if (deterministicScore >= MIN_PRESCORE_FOR_GEMINI) {
      preScored.push({
        lostItem,
        foundItem,
        attributeScore,
        locationTimeScore,
        deterministicScore,
      });
    }
  }

  // Rank deterministically before calling Gemini and shortlist top 3-5
  preScored.sort((a, b) => b.deterministicScore - a.deterministicScore);
  const shortlisted = preScored.slice(0, MAX_SHORTLIST_FOR_GEMINI);

  const results = [];
  for (const entry of shortlisted) {
    let aiComparisonScore = null;
    let matchReason = `Heuristic match based on attribute (${entry.attributeScore}/100) and location/time (${entry.locationTimeScore}/100) similarity.`;
    let matchingFeatures = [];
    let differences = [];
    let aiRecommendation = 'unavailable';
    let visualConsistency = 'uncertain';

    try {
      const aiResult = await compareLostAndFoundItems({
        lostItem: entry.lostItem,
        foundItem: entry.foundItem,
      });
      aiComparisonScore = aiResult.similarityScore;
      visualConsistency = aiResult.visualConsistency || 'uncertain';
      matchReason = aiResult.matchReason;
      matchingFeatures = aiResult.matchingFeatures;
      differences = aiResult.differences;
      aiRecommendation = aiResult.recommendation;
    } catch (err) {
      // If Gemini fails, mark visual comparison as uncertain and do not fabricate results
      visualConsistency = 'uncertain';
      matchReason = `${matchReason} (AI visual comparison unavailable: ${err.message})`;
    }

    let similarityScore =
      aiComparisonScore !== null
        ? Math.round(
            0.5 * entry.attributeScore +
              0.2 * entry.locationTimeScore +
              0.3 * aiComparisonScore
          )
        : entry.deterministicScore;

    // Strong visual contradiction: text similarity must NEVER override it
    if (visualConsistency === 'contradictory') {
      similarityScore = Math.min(Math.round(similarityScore * 0.25), 20);
      continue; // Reject candidate from potential matches
    }

    if (similarityScore >= MIN_FINAL_SIMILARITY_SCORE) {
      results.push({
        organizationId: targetItem.organizationId,
        lostItemId: entry.lostItem._id,
        foundItemId: entry.foundItem._id,
        similarityScore: Math.max(0, Math.min(100, similarityScore)),
        scoreBreakdown: {
          attributeScore: entry.attributeScore,
          locationTimeScore: entry.locationTimeScore,
          aiComparisonScore,
        },
        visualConsistency,
        matchReason,
        matchingFeatures,
        differences,
        aiRecommendation,
      });
    }
  }

  results.sort((a, b) => b.similarityScore - a.similarityScore);
  return results;
}
