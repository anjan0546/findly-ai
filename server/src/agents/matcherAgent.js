import { Item } from '../models/Item.js';
import { Match } from '../models/Match.js';
import { findAndScoreCandidates } from '../services/matchingService.js';

/**
 * MatcherAgent:
 * Evaluates an open lost or found item against opposite-type open items
 * in the same organization and upserts Match records without duplicates.
 */
export async function runMatcherAgent(itemOrId) {
  const item =
    typeof itemOrId === 'string' || itemOrId?._bsontype === 'ObjectId'
      ? await Item.findById(itemOrId).lean()
      : typeof itemOrId?.toObject === 'function'
        ? itemOrId.toObject()
        : itemOrId;

  if (!item || item.status !== 'open') {
    return {
      evaluatedItemId: item ? String(item._id) : null,
      matchesUpserted: 0,
      matches: [],
    };
  }

  const scoredCandidates = await findAndScoreCandidates(item);
  const savedMatches = [];
  const now = new Date();

  for (const candidate of scoredCandidates) {
    // Ensure both items are strictly in the same organization
    if (String(candidate.organizationId) !== String(item.organizationId)) {
      continue;
    }

    const matchDoc = await Match.findOneAndUpdate(
      {
        lostItemId: candidate.lostItemId,
        foundItemId: candidate.foundItemId,
      },
      {
        $set: {
          organizationId: candidate.organizationId,
          similarityScore: candidate.similarityScore,
          scoreBreakdown: candidate.scoreBreakdown,
          matchReason: candidate.matchReason,
          matchingFeatures: candidate.matchingFeatures,
          differences: candidate.differences,
          aiRecommendation: candidate.aiRecommendation,
          visualConsistency: candidate.visualConsistency || 'uncertain',
          lastEvaluatedAt: now,
        },
        $setOnInsert: {
          matchingStatus: 'potential',
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    );

    savedMatches.push(matchDoc);
  }

  return {
    evaluatedItemId: String(item._id),
    matchesUpserted: savedMatches.length,
    matches: savedMatches,
  };
}
