import mongoose from 'mongoose';
import { Claim } from '../models/Claim.js';
import { AppError } from '../middleware/errorMiddleware.js';
import {
  confirmHandover,
  getRecoveryByClaimId,
  issueReceiverCredentials,
  serializeRecovery,
  verifyHandoverCredential,
} from '../services/recoveryService.js';
import { orchestrator } from '../orchestrator/orchestrator.js';

export async function initiateRecovery(req, res, next) {
  try {
    const { claimId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(claimId)) {
      throw new AppError('Invalid claimId', 400, 'INVALID_ID');
    }

    const claim = await Claim.findOne({
      _id: claimId,
      organizationId: req.organizationId,
    });

    if (!claim) {
      throw new AppError('Claim not found', 404, 'CLAIM_NOT_FOUND');
    }

    const isParticipant =
      String(claim.claimantId) === String(req.user.id) ||
      String(claim.finderId) === String(req.user.id) ||
      req.user.role === 'staff' ||
      req.user.role === 'admin';

    if (!isParticipant) {
      throw new AppError('Not authorized for this claim', 403, 'FORBIDDEN');
    }

    const recovery = await orchestrator.onRecoveryInitiated(claim, req.user.id);
    await recovery.populate([
      { path: 'lostItemId', select: 'title status location' },
      { path: 'foundItemId', select: 'title status location image' },
    ]);

    res.status(201).json({
      success: true,
      data: serializeRecovery(recovery),
    });
  } catch (err) {
    next(err);
  }
}

export async function getRecoveryForClaim(req, res, next) {
  try {
    const { claimId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(claimId)) {
      throw new AppError('Invalid claimId', 400, 'INVALID_ID');
    }

    const recovery = await getRecoveryByClaimId({ claimId, user: req.user });
    res.json({
      success: true,
      data: serializeRecovery(recovery),
    });
  } catch (err) {
    next(err);
  }
}

export async function getReceiverCredentials(req, res, next) {
  try {
    const { claimId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(claimId)) {
      throw new AppError('Invalid claimId', 400, 'INVALID_ID');
    }

    const credentials = await issueReceiverCredentials({ claimId, user: req.user });
    res.json({
      success: true,
      data: credentials,
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyHandover(req, res, next) {
  try {
    const { recoveryId, qrToken, otp } = req.body;
    const recovery = await verifyHandoverCredential({
      recoveryId,
      qrToken,
      otp,
      finderUser: req.user,
    });

    await orchestrator.onHandoverVerified(recovery);

    res.json({
      success: true,
      data: serializeRecovery(recovery),
    });
  } catch (err) {
    next(err);
  }
}

export async function confirmRecoveryHandover(req, res, next) {
  try {
    const { recoveryId } = req.params;
    const { recovery, justCompleted } = await confirmHandover({
      recoveryId,
      user: req.user,
    });

    if (justCompleted) {
      await orchestrator.onRecoveryCompleted(recovery);
    }

    res.json({
      success: true,
      data: serializeRecovery(recovery),
    });
  } catch (err) {
    next(err);
  }
}
