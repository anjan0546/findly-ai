const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'was', 'are', 'its',
]);

export function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractKeywords(value = '') {
  return normalizeText(value)
    .split(' ')
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function evaluateSingleCheck(evidence, rawAnswer) {
  const expectedNorm = normalizeText(evidence.expectedValue);
  const answerNorm = normalizeText(rawAnswer);

  if (!expectedNorm || !answerNorm) {
    return { matched: false, matchType: 'none' };
  }

  // Exact normalized match (case-insensitive)
  if (answerNorm === expectedNorm) {
    return { matched: true, matchType: 'exact' };
  }

  // For serials or exact text, allow exact containment of the normalized token
  if (evidence.type === 'serial_or_id' || evidence.type === 'exact_text') {
    const expectedCompact = expectedNorm.replace(/\s+/g, '');
    const answerCompact = answerNorm.replace(/\s+/g, '');
    if (answerCompact === expectedCompact || answerCompact.includes(expectedCompact)) {
      return { matched: true, matchType: 'exact_substring' };
    }
    return { matched: false, matchType: 'mismatch' };
  }

  // Descriptive fact: keyword overlap check
  if (answerNorm.includes(expectedNorm) || expectedNorm.includes(answerNorm)) {
    return { matched: true, matchType: 'phrase_match' };
  }

  const expectedTokens = extractKeywords(evidence.expectedValue);
  const answerTokens = new Set(extractKeywords(rawAnswer));

  if (expectedTokens.length === 0) {
    return { matched: false, matchType: 'none' };
  }

  const hits = expectedTokens.filter((t) => answerTokens.has(t)).length;
  const ratio = hits / expectedTokens.length;

  if (ratio >= 0.6) {
    return { matched: true, matchType: 'keyword_match' };
  }

  return { matched: false, matchType: 'mismatch' };
}

/**
 * Deterministic verification comparing claimant answers against finder privateEvidence.
 * Never treats a numerical count as ownership proof and always requires human review.
 */
export function verifyClaimAnswersDeterministically(privateEvidence = [], questions = [], submittedAnswers = []) {
  const evidenceById = new Map(privateEvidence.map((ev) => [ev.evidenceId, ev]));
  const answerByQuestionId = new Map(
    submittedAnswers.map((ans) => [ans.questionId, ans.answer])
  );

  const checkDetails = [];
  let matchedChecks = 0;

  for (const question of questions) {
    const evidence = evidenceById.get(question.evidenceId);
    if (!evidence) continue;

    const rawAnswer = answerByQuestionId.get(question.questionId) || '';
    const outcome = evaluateSingleCheck(evidence, rawAnswer);

    if (outcome.matched) {
      matchedChecks += 1;
    }

    checkDetails.push({
      questionId: question.questionId,
      label: evidence.label,
      matched: outcome.matched,
      matchType: outcome.matchType,
    });
  }

  const totalChecks = checkDetails.length;
  const verificationSummary =
    totalChecks === 0
      ? 'No private evidence checks available; human review required.'
      : `${matchedChecks} of ${totalChecks} deterministic evidence check(s) matched. Human review is required before approval.`;

  return {
    matchedChecks,
    totalChecks,
    verificationSummary,
    requiresHumanReview: true,
    checkDetails,
  };
}
