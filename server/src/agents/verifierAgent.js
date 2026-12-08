import crypto from 'crypto';
import { Item } from '../models/Item.js';
import { verifyClaimAnswersDeterministically } from '../services/verificationService.js';
import { evaluateClaimAnswersAdvisory } from '../services/geminiService.js';

const MAX_QUESTIONS = 3;

function formatQuestionPrompt(evidence) {
  const label = evidence.label;
  if (evidence.type === 'serial_or_id') {
    return `Please provide the identifying serial, ID, or code detail for: ${label}.`;
  }
  if (evidence.type === 'exact_text') {
    return `What exact text, inscription, or marking appears on/for: ${label}?`;
  }
  return `Please describe the specific private detail regarding: ${label}.`;
}

/**
 * Generates 2-3 claimant-visible questions from finder-provided privateEvidence
 * without ever revealing expected answers.
 */
export function buildQuestionsFromPrivateEvidence(privateEvidence = []) {
  if (!Array.isArray(privateEvidence) || privateEvidence.length === 0) {
    return [];
  }

  return privateEvidence.slice(0, MAX_QUESTIONS).map((ev) => ({
    questionId: crypto.randomUUID(),
    evidenceId: ev.evidenceId,
    prompt: formatQuestionPrompt(ev),
    answerType: ev.type || 'descriptive_fact',
  }));
}

/**
 * VerifierAgent:
 * 1. Builds verification questions from finder privateEvidence (never fabricates if missing).
 * 2. Evaluates claimant answers deterministically + optional non-binding Gemini advisory.
 * 3. Always routes to human review; NEVER independently approves ownership.
 */
export async function prepareVerificationChallenge(foundItemId, organizationId) {
  const foundItem = await Item.findOne({
    _id: foundItemId,
    organizationId,
  }).select('+privateEvidence');

  if (!foundItem) {
    throw new Error('Found item not found for verification');
  }

  const questions = buildQuestionsFromPrivateEvidence(foundItem.privateEvidence || []);
  return {
    questions,
    hasSufficientEvidence: questions.length > 0,
  };
}

export async function evaluateClaimSubmission(claimDoc, submittedAnswers) {
  const foundItem = await Item.findOne({
    _id: claimDoc.foundItemId,
    organizationId: claimDoc.organizationId,
  }).select('+privateEvidence');

  if (!foundItem) {
    throw new Error('Found item not found for claim evaluation');
  }

  const deterministicResult = verifyClaimAnswersDeterministically(
    foundItem.privateEvidence || [],
    claimDoc.questions || [],
    submittedAnswers
  );

  // Advisory Gemini check: NEVER receives privateEvidence or expected answers
  let aiAdvisoryResult = {
    advisoryFlag: 'unavailable',
    summary: 'AI advisory evaluation unavailable; rely on deterministic checks and human review.',
    ambiguities: [],
  };

  try {
    if ((claimDoc.questions || []).length > 0) {
      aiAdvisoryResult = await evaluateClaimAnswersAdvisory({
        itemTitle: foundItem.title,
        itemDescription: foundItem.description,
        questions: claimDoc.questions,
        submittedAnswers,
      });
    }
  } catch (err) {
    aiAdvisoryResult = {
      advisoryFlag: 'unavailable',
      summary: `AI advisory unavailable (${err.message}); deterministic checks and human review remain active.`,
      ambiguities: [],
    };
  }

  claimDoc.submittedAnswers = submittedAnswers.map((a) => ({
    questionId: a.questionId,
    answer: String(a.answer).trim(),
    submittedAt: new Date(),
  }));
  claimDoc.deterministicResult = deterministicResult;
  claimDoc.aiAdvisoryResult = aiAdvisoryResult;

  // Never auto-approve: always route to human review
  if (
    deterministicResult.totalChecks > 0 &&
    deterministicResult.matchedChecks === deterministicResult.totalChecks
  ) {
    claimDoc.status = 'ready_for_review';
  } else {
    claimDoc.status = 'needs_review';
  }

  await claimDoc.save();
  return claimDoc;
}
