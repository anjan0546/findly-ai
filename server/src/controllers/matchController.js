import mongoose from 'mongoose';
import { Match } from '../models/Match.js';
import { Item } from '../models/Item.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { serializeItem } from '../utils/itemSerializer.js';
import { orchestrator } from '../orchestrator/orchestrator.js';

function serializeMatch(matchDoc, viewer) {
  const raw = typeof matchDoc.toObject === 'function' ? matchDoc.toObject() : { ...matchDoc };

  return {
    id: String(raw._id),
    organizationId: String(raw.organizationId),
    lostItem:
      raw.lostItemId && typeof raw.lostItemId === 'object' && raw.lostItemId._id
        ? serializeItem(raw.lostItemId, viewer, { includePrivateIfAuthorized: false })
        : String(raw.lostItemId),
    foundItem:
      raw.foundItemId && typeof raw.foundItemId === 'object' && raw.foundItemId._id
        ? serializeItem(raw.foundItemId, viewer, { includePrivateIfAuthorized: false })
        : String(raw.foundItemId),
    similarityScore: raw.similarityScore,
    scoreBreakdown: raw.scoreBreakdown,
    matchReason: raw.matchReason,
    matchingFeatures: raw.matchingFeatures || [],
    differences: raw.differences || [],
    aiRecommendation: raw.aiRecommendation,
    visualConsistency: raw.visualConsistency || 'uncertain',
    matchingStatus: raw.matchingStatus,
    lastEvaluatedAt: raw.lastEvaluatedAt,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function canAccessMatch(matchDoc, user) {
  if (String(matchDoc.organizationId) !== String(user.organizationId)) {
    return false;
  }
  if (user.role === 'staff' || user.role === 'admin') {
    return true;
  }
  const lostReporter = String(matchDoc.lostItemId?.reportedBy?._id || matchDoc.lostItemId?.reportedBy || '');
  const foundReporter = String(matchDoc.foundItemId?.reportedBy?._id || matchDoc.foundItemId?.reportedBy || '');
  return lostReporter === String(user.id) || foundReporter === String(user.id);
}

export async function listMatches(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;
    const { status, itemId } = req.query;

    const filter = {
      organizationId: req.organizationId,
    };

    if (status && ['potential', 'confirmed_by_users', 'dismissed'].includes(status)) {
      filter.matchingStatus = status;
    } else if (!status) {
      filter.matchingStatus = { $ne: 'dismissed' };
    }

    const andClauses = [
      {
        $or: [
          { isDemo: { $ne: true } },
          { isDemo: true, demoOwnerId: req.user.id },
        ],
      },
    ];

    if (itemId) {
      if (!mongoose.Types.ObjectId.isValid(itemId)) {
        throw new AppError('Invalid itemId', 400, 'INVALID_ID');
      }
      andClauses.push({ $or: [{ lostItemId: itemId }, { foundItemId: itemId }] });
    } else if (req.user.role === 'student') {
      // Students see matches involving items they reported
      const myItemIds = await Item.find({
        organizationId: req.organizationId,
        reportedBy: req.user.id,
      }).distinct('_id');

      andClauses.push({
        $or: [
          { lostItemId: { $in: myItemIds } },
          { foundItemId: { $in: myItemIds } },
        ],
      });
    }

    filter.$and = andClauses;

    const [matches, total] = await Promise.all([
      Match.find(filter)
        .populate({
          path: 'lostItemId',
          populate: { path: 'reportedBy', select: 'name role' },
        })
        .populate({
          path: 'foundItemId',
          populate: { path: 'reportedBy', select: 'name role' },
        })
        .sort({ similarityScore: -1, lastEvaluatedAt: -1 })
        .skip(skip)
        .limit(limit),
      Match.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: matches.map((m) => serializeMatch(m, req.user)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMatchById(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid match id', 400, 'INVALID_ID');
    }

    const match = await Match.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    })
      .populate({
        path: 'lostItemId',
        populate: { path: 'reportedBy', select: 'name role' },
      })
      .populate({
        path: 'foundItemId',
        populate: { path: 'reportedBy', select: 'name role' },
      });

    if (!match) {
      throw new AppError('Match not found', 404, 'MATCH_NOT_FOUND');
    }

    if (match.isDemo && String(match.demoOwnerId) !== String(req.user.id)) {
      throw new AppError('Match not found', 404, 'MATCH_NOT_FOUND');
    }

    if (!canAccessMatch(match, req.user)) {
      throw new AppError('You are not authorized to view this match', 403, 'FORBIDDEN');
    }

    res.json({
      success: true,
      data: serializeMatch(match, req.user),
    });
  } catch (err) {
    next(err);
  }
}

export async function rematchItem(req, res, next) {
  try {
    const { itemId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      throw new AppError('Invalid itemId', 400, 'INVALID_ID');
    }

    const item = await Item.findOne({
      _id: itemId,
      organizationId: req.organizationId,
    });

    if (!item) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    if (item.isDemo && String(item.reportedBy) !== String(req.user.id)) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    const isOwner = String(item.reportedBy) === String(req.user.id);
    const isStaffOrAdmin = req.user.role === 'staff' || req.user.role === 'admin';
    if (!isOwner && !isStaffOrAdmin) {
      throw new AppError('You are not authorized to rematch this item', 403, 'FORBIDDEN');
    }

    if (item.status !== 'open') {
      throw new AppError('Only open items can be rematched', 400, 'ITEM_NOT_OPEN');
    }

    const result = await orchestrator.onRematchRequested(item);

    const populatedMatches = await Match.find({
      organizationId: req.organizationId,
      $or: [{ lostItemId: item._id }, { foundItemId: item._id }],
      matchingStatus: { $ne: 'dismissed' },
    })
      .populate({
        path: 'lostItemId',
        populate: { path: 'reportedBy', select: 'name role' },
      })
      .populate({
        path: 'foundItemId',
        populate: { path: 'reportedBy', select: 'name role' },
      })
      .sort({ similarityScore: -1 });

    res.json({
      success: true,
      data: {
        evaluatedItemId: String(item._id),
        matchesUpserted: result.matchesUpserted || 0,
        matches: populatedMatches.map((m) => serializeMatch(m, req.user)),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function dismissMatch(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid match id', 400, 'INVALID_ID');
    }

    const match = await Match.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    })
      .populate('lostItemId', 'reportedBy')
      .populate('foundItemId', 'reportedBy');

    if (!match) {
      throw new AppError('Match not found', 404, 'MATCH_NOT_FOUND');
    }

    if (match.isDemo && String(match.demoOwnerId) !== String(req.user.id)) {
      throw new AppError('Match not found', 404, 'MATCH_NOT_FOUND');
    }

    if (!canAccessMatch(match, req.user)) {
      throw new AppError('You are not authorized to dismiss this match', 403, 'FORBIDDEN');
    }

    match.matchingStatus = 'dismissed';
    match.dismissedBy = req.user.id;
    match.dismissedAt = new Date();
    await match.save();

    res.json({
      success: true,
      data: serializeMatch(match, req.user),
    });
  } catch (err) {
    next(err);
  }
}
