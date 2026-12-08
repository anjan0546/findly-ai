import mongoose from 'mongoose';
import { Claim } from '../models/Claim.js';
import { Match } from '../models/Match.js';
import { Item } from '../models/Item.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { serializeItem } from '../utils/itemSerializer.js';
import {
  prepareVerificationChallenge,
  evaluateClaimSubmission,
} from '../agents/verifierAgent.js';
import { orchestrator } from '../orchestrator/orchestrator.js';

function isAuthorizedReviewer(claim, user) {
  if (String(claim.organizationId) !== String(user.organizationId)) return false;
  // A claimant can NEVER review or approve their own claim
  if (String(claim.claimantId?._id || claim.claimantId) === String(user.id)) return false;

  const isFinder = String(claim.finderId?._id || claim.finderId) === String(user.id);
  const isStaffOrAdmin = user.role === 'staff' || user.role === 'admin';
  return isFinder || isStaffOrAdmin;
}

function serializeClaimForClaimant(claimDoc, viewer) {
  const raw = typeof claimDoc.toObject === 'function' ? claimDoc.toObject() : { ...claimDoc };

  return {
    id: String(raw._id),
    organizationId: String(raw.organizationId),
    matchId: String(raw.matchId),
    lostItem:
      raw.lostItemId && typeof raw.lostItemId === 'object' && raw.lostItemId._id
        ? serializeItem(raw.lostItemId, viewer, { includePrivateIfAuthorized: false })
        : String(raw.lostItemId),
    foundItem:
      raw.foundItemId && typeof raw.foundItemId === 'object' && raw.foundItemId._id
        ? serializeItem(raw.foundItemId, viewer, { includePrivateIfAuthorized: false })
        : String(raw.foundItemId),
    claimantId: String(raw.claimantId?._id || raw.claimantId),
    finderId: String(raw.finderId?._id || raw.finderId),
    questions: (raw.questions || []).map((q) => ({
      questionId: q.questionId,
      prompt: q.prompt,
      answerType: q.answerType,
    })),
    submittedAnswers: raw.submittedAnswers || [],
    hasInsufficientEvidence: (raw.questions || []).length === 0,
    humanReview: {
      decision: raw.humanReview?.decision || 'pending',
      reason: raw.humanReview?.reason || '',
      reviewedAt: raw.humanReview?.reviewedAt || null,
    },
    status: raw.status,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function serializeClaimForReviewer(claimDoc, foundItemWithPrivate, viewer) {
  const base = serializeClaimForClaimant(claimDoc, viewer);
  const raw = typeof claimDoc.toObject === 'function' ? claimDoc.toObject() : { ...claimDoc };

  return {
    ...base,
    claimant:
      raw.claimantId && typeof raw.claimantId === 'object' && raw.claimantId._id
        ? { id: String(raw.claimantId._id), name: raw.claimantId.name, role: raw.claimantId.role }
        : { id: String(raw.claimantId) },
    deterministicResult: raw.deterministicResult,
    aiAdvisoryResult: raw.aiAdvisoryResult,
    privateEvidence: (foundItemWithPrivate?.privateEvidence || []).map((ev) => ({
      evidenceId: ev.evidenceId,
      label: ev.label,
      type: ev.type,
      expectedValue: ev.expectedValue,
    })),
  };
}

export async function createClaim(req, res, next) {
  try {
    const { matchId } = req.body;
    if (!matchId || !mongoose.Types.ObjectId.isValid(matchId)) {
      throw new AppError('Valid matchId is required', 400, 'INVALID_MATCH_ID');
    }

    const match = await Match.findOne({
      _id: matchId,
      organizationId: req.organizationId,
    })
      .populate('lostItemId')
      .populate('foundItemId');

    if (!match) {
      throw new AppError('Match not found', 404, 'MATCH_NOT_FOUND');
    }

    if (match.matchingStatus === 'dismissed') {
      throw new AppError('Cannot claim a dismissed match', 400, 'MATCH_DISMISSED');
    }

    const lostItem = match.lostItemId;
    const foundItem = match.foundItemId;
    if (!lostItem || !foundItem) {
      throw new AppError('Match items no longer exist', 404, 'ITEM_NOT_FOUND');
    }

    // Finder of the found item cannot claim their own found item
    if (String(foundItem.reportedBy) === String(req.user.id)) {
      throw new AppError('The finder cannot initiate an ownership claim on their own found item', 403, 'FORBIDDEN');
    }

    // Claimant must be the lost item reporter (or staff/admin acting on behalf, though typically lost reporter)
    const isLostReporter = String(lostItem.reportedBy) === String(req.user.id);
    if (!isLostReporter) {
      throw new AppError('Only the lost-item reporter can claim this match', 403, 'FORBIDDEN');
    }

    // Prevent duplicate active claims for the same claimant and match
    const existingActive = await Claim.findOne({
      organizationId: req.organizationId,
      matchId: match._id,
      claimantId: req.user.id,
      status: { $in: ['pending_answers', 'needs_review', 'ready_for_review', 'approved'] },
    });

    if (existingActive) {
      return res.status(200).json({
        success: true,
        data: serializeClaimForClaimant(existingActive, req.user),
      });
    }

    const { questions, hasSufficientEvidence } = await prepareVerificationChallenge(
      foundItem._id,
      req.organizationId
    );

    const claim = await Claim.create({
      organizationId: req.organizationId,
      matchId: match._id,
      lostItemId: lostItem._id,
      foundItemId: foundItem._id,
      claimantId: req.user.id,
      finderId: foundItem.reportedBy,
      questions,
      status: hasSufficientEvidence ? 'pending_answers' : 'needs_review',
    });

    await orchestrator.onClaimInitiated(claim);
    await claim.populate(['lostItemId', 'foundItemId']);

    res.status(201).json({
      success: true,
      data: serializeClaimForClaimant(claim, req.user),
    });
  } catch (err) {
    next(err);
  }
}

export async function listClaims(req, res, next) {
  try {
    const filter = {
      organizationId: req.organizationId,
    };

    const andClauses = [
      {
        $or: [
          { isDemo: { $ne: true } },
          { isDemo: true, demoOwnerId: req.user.id },
        ],
      },
    ];

    if (req.user.role === 'student') {
      andClauses.push({
        $or: [{ claimantId: req.user.id }, { finderId: req.user.id }],
      });
    }

    filter.$and = andClauses;

    const claims = await Claim.find(filter)
      .populate('lostItemId')
      .populate('foundItemId')
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      data: claims.map((c) => serializeClaimForClaimant(c, req.user)),
    });
  } catch (err) {
    next(err);
  }
}

export async function getClaimById(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid claim id', 400, 'INVALID_ID');
    }

    const claim = await Claim.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    })
      .populate('lostItemId')
      .populate('foundItemId');

    if (!claim) {
      throw new AppError('Claim not found', 404, 'CLAIM_NOT_FOUND');
    }

    if (claim.isDemo && String(claim.demoOwnerId) !== String(req.user.id)) {
      throw new AppError('Claim not found', 404, 'CLAIM_NOT_FOUND');
    }

    const isClaimant = String(claim.claimantId) === String(req.user.id);
    const canReview = isAuthorizedReviewer(claim, req.user);

    if (!isClaimant && !canReview) {
      throw new AppError('You are not authorized to view this claim', 403, 'FORBIDDEN');
    }

    res.json({
      success: true,
      data: serializeClaimForClaimant(claim, req.user),
    });
  } catch (err) {
    next(err);
  }
}

export async function submitClaimAnswers(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid claim id', 400, 'INVALID_ID');
    }

    const claim = await Claim.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    });

    if (!claim) {
      throw new AppError('Claim not found', 404, 'CLAIM_NOT_FOUND');
    }

    if (String(claim.claimantId) !== String(req.user.id)) {
      throw new AppError('Only the claimant can submit verification answers', 403, 'FORBIDDEN');
    }

    if (claim.status !== 'pending_answers') {
      throw new AppError(
        `Cannot submit answers when claim status is "${claim.status}"`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }

    const { answers } = req.body;
    if (!Array.isArray(answers) || answers.length === 0) {
      throw new AppError('answers array is required', 400, 'MISSING_ANSWERS');
    }

    const validQuestionIds = new Set(claim.questions.map((q) => q.questionId));
    const sanitizedAnswers = answers
      .filter((a) => a && validQuestionIds.has(a.questionId) && String(a.answer || '').trim())
      .map((a) => ({
        questionId: a.questionId,
        answer: String(a.answer).trim(),
      }));

    if (sanitizedAnswers.length === 0) {
      throw new AppError('At least one valid answer is required', 400, 'MISSING_ANSWERS');
    }

    await evaluateClaimSubmission(claim, sanitizedAnswers);
    await orchestrator.onVerificationSubmitted(claim);
    await claim.populate(['lostItemId', 'foundItemId']);

    res.json({
      success: true,
      data: serializeClaimForClaimant(claim, req.user),
    });
  } catch (err) {
    next(err);
  }
}

export async function getClaimForReview(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid claim id', 400, 'INVALID_ID');
    }

    const claim = await Claim.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    })
      .populate('lostItemId')
      .populate('foundItemId')
      .populate('claimantId', 'name role');

    if (!claim) {
      throw new AppError('Claim not found', 404, 'CLAIM_NOT_FOUND');
    }

    if (!isAuthorizedReviewer(claim, req.user)) {
      throw new AppError(
        'Only the authorized finder or campus staff can access claim review',
        403,
        'FORBIDDEN'
      );
    }

    const foundItemWithPrivate = await Item.findOne({
      _id: claim.foundItemId._id || claim.foundItemId,
      organizationId: req.organizationId,
    }).select('+privateEvidence');

    res.json({
      success: true,
      data: serializeClaimForReviewer(claim, foundItemWithPrivate, req.user),
    });
  } catch (err) {
    next(err);
  }
}

export async function reviewClaim(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid claim id', 400, 'INVALID_ID');
    }

    const { decision, reason } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      throw new AppError('decision must be "approved" or "rejected"', 400, 'INVALID_DECISION');
    }

    const claim = await Claim.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
    });

    if (!claim) {
      throw new AppError('Claim not found', 404, 'CLAIM_NOT_FOUND');
    }

    if (!isAuthorizedReviewer(claim, req.user)) {
      throw new AppError(
        'Claimants cannot approve their own claims; only finder or staff may review',
        403,
        'FORBIDDEN'
      );
    }

    if (!['needs_review', 'ready_for_review', 'pending_answers'].includes(claim.status)) {
      throw new AppError(
        `Claim cannot be reviewed in status "${claim.status}"`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }

    claim.humanReview = {
      reviewedBy: req.user.id,
      decision,
      reason: String(reason || '').trim(),
      reviewedAt: new Date(),
    };
    claim.status = decision;
    await claim.save();

    if (decision === 'approved') {
      await Match.findOneAndUpdate(
        { _id: claim.matchId, organizationId: req.organizationId },
        { $set: { matchingStatus: 'confirmed_by_users' } }
      );
      await Item.updateMany(
        {
          _id: { $in: [claim.lostItemId, claim.foundItemId] },
          organizationId: req.organizationId,
        },
        { $set: { status: 'matched' } }
      );
    }

    await orchestrator.onClaimReviewed(claim);
    await claim.populate(['lostItemId', 'foundItemId', 'claimantId']);

    const foundItemWithPrivate = await Item.findOne({
      _id: claim.foundItemId._id || claim.foundItemId,
      organizationId: req.organizationId,
    }).select('+privateEvidence');

    res.json({
      success: true,
      data: serializeClaimForReviewer(claim, foundItemWithPrivate, req.user),
    });
  } catch (err) {
    next(err);
  }
}
