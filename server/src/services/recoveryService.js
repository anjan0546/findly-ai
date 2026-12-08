import { Recovery } from '../models/Recovery.js';
import { Claim } from '../models/Claim.js';
import { Item } from '../models/Item.js';
import { AppError } from '../middleware/errorMiddleware.js';
import {
  generateRecoveryId,
  generateSecureToken,
  generateSixDigitOtp,
  hashSecret,
  timingSafeEqualHex,
} from '../utils/cryptoUtil.js';

const CREDENTIAL_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function serializeRecovery(recoveryDoc) {
  const raw =
    typeof recoveryDoc.toObject === 'function' ? recoveryDoc.toObject() : { ...recoveryDoc };

  return {
    id: String(raw._id),
    recoveryId: raw.recoveryId,
    organizationId: String(raw.organizationId),
    claimId: String(raw.claimId?._id || raw.claimId),
    matchId: String(raw.matchId?._id || raw.matchId),
    lostItem: raw.lostItemId && typeof raw.lostItemId === 'object' && raw.lostItemId._id
      ? {
          id: String(raw.lostItemId._id),
          title: raw.lostItemId.title,
          status: raw.lostItemId.status,
          location: raw.lostItemId.location,
        }
      : String(raw.lostItemId),
    foundItem: raw.foundItemId && typeof raw.foundItemId === 'object' && raw.foundItemId._id
      ? {
          id: String(raw.foundItemId._id),
          title: raw.foundItemId.title,
          status: raw.foundItemId.status,
          location: raw.foundItemId.location,
          image: raw.foundItemId.image?.url ? { url: raw.foundItemId.image.url } : null,
        }
      : String(raw.foundItemId),
    receiverId: String(raw.receiverId?._id || raw.receiverId),
    finderId: String(raw.finderId?._id || raw.finderId),
    credentialsExpiresAt: raw.credentialsExpiresAt,
    failedAttempts: raw.failedAttempts,
    maxAttempts: raw.maxAttempts,
    verifiedMethod: raw.verifiedMethod,
    verifiedAt: raw.verifiedAt,
    finderConfirmedAt: raw.finderConfirmedAt,
    receiverConfirmedAt: raw.receiverConfirmedAt,
    completedAt: raw.completedAt,
    status: raw.status,
    history: raw.history || [],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export async function createRecoverySession({ claim, actorId }) {
  if (!claim || claim.status !== 'approved') {
    throw new AppError(
      'Only approved claims can enter the recovery handover process',
      400,
      'CLAIM_NOT_APPROVED'
    );
  }

  const existing = await Recovery.findOne({
    claimId: claim._id,
    organizationId: claim.organizationId,
  });
  if (existing) {
    return { recovery: existing, created: false };
  }

  const qrToken = generateSecureToken(32);
  const otp = generateSixDigitOtp();
  const expiresAt = new Date(Date.now() + CREDENTIAL_TTL_MS);

  const recovery = await Recovery.create({
    recoveryId: generateRecoveryId(),
    organizationId: claim.organizationId,
    claimId: claim._id,
    matchId: claim.matchId,
    lostItemId: claim.lostItemId,
    foundItemId: claim.foundItemId,
    receiverId: claim.claimantId,
    finderId: claim.finderId,
    qrTokenHash: hashSecret(qrToken),
    otpHash: hashSecret(otp),
    credentialsExpiresAt: expiresAt,
    status: 'pending_scan',
    history: [
      {
        event: 'recovery_session_created',
        actorId,
        actorRole: 'system',
        note: 'Recovery session initialized after human claim approval.',
        timestamp: new Date(),
      },
    ],
  });

  return { recovery, created: true };
}

export async function getRecoveryByClaimId({ claimId, user }) {
  const recovery = await Recovery.findOne({
    claimId,
    organizationId: user.organizationId,
  })
    .populate('lostItemId', 'title status location')
    .populate('foundItemId', 'title status location image');

  if (!recovery) {
    throw new AppError('Recovery session not found', 404, 'RECOVERY_NOT_FOUND');
  }

  const isReceiver = String(recovery.receiverId) === String(user.id);
  const isFinder = String(recovery.finderId) === String(user.id);
  const isStaff = user.role === 'staff' || user.role === 'admin';
  if (!isReceiver && !isFinder && !isStaff) {
    throw new AppError('Not authorized to access this recovery session', 403, 'FORBIDDEN');
  }

  return recovery;
}

export async function issueReceiverCredentials({ claimId, user }) {
  const recovery = await Recovery.findOne({
    claimId,
    organizationId: user.organizationId,
  }).select('+qrTokenHash +otpHash');

  if (!recovery) {
    throw new AppError('Recovery session not found', 404, 'RECOVERY_NOT_FOUND');
  }

  if (String(recovery.receiverId) !== String(user.id)) {
    throw new AppError(
      'Only the approved receiver can generate or reveal handover credentials',
      403,
      'FORBIDDEN'
    );
  }

  const claim = await Claim.findOne({
    _id: recovery.claimId,
    organizationId: user.organizationId,
  });
  if (!claim || claim.status !== 'approved') {
    throw new AppError('Claim is not in approved state', 400, 'CLAIM_NOT_APPROVED');
  }

  if (recovery.status === 'locked') {
    throw new AppError('Recovery session is locked due to failed attempts', 403, 'RECOVERY_LOCKED');
  }

  if (!['pending_scan', 'expired'].includes(recovery.status)) {
    throw new AppError(
      `Credentials cannot be issued when recovery status is "${recovery.status}"`,
      400,
      'INVALID_RECOVERY_STATE'
    );
  }

  const qrToken = generateSecureToken(32);
  const otp = generateSixDigitOtp();
  const expiresAt = new Date(Date.now() + CREDENTIAL_TTL_MS);

  recovery.qrTokenHash = hashSecret(qrToken);
  recovery.otpHash = hashSecret(otp);
  recovery.credentialsExpiresAt = expiresAt;
  recovery.qrUsedAt = null;
  recovery.otpUsedAt = null;
  recovery.status = 'pending_scan';
  recovery.history.push({
    event: 'credentials_issued',
    actorId: user.id,
    actorRole: user.role,
    note: 'Fresh 5-minute QR token and backup OTP issued to receiver.',
    timestamp: new Date(),
  });
  await recovery.save();

  return {
    recoveryId: recovery.recoveryId,
    qrToken,
    otp,
    credentialsExpiresAt: expiresAt,
  };
}

export async function verifyHandoverCredential({ recoveryId, qrToken, otp, finderUser }) {
  if (!recoveryId || (!qrToken && !otp)) {
    throw new AppError('recoveryId and either qrToken or otp are required', 400, 'MISSING_FIELDS');
  }

  const recovery = await Recovery.findOne({
    recoveryId: String(recoveryId).trim(),
    organizationId: finderUser.organizationId,
  })
    .select('+qrTokenHash +otpHash')
    .populate('lostItemId', 'title status location')
    .populate('foundItemId', 'title status location image');

  if (!recovery) {
    throw new AppError('Recovery session not found', 404, 'RECOVERY_NOT_FOUND');
  }

  if (String(recovery.finderId) !== String(finderUser.id)) {
    throw new AppError(
      'Only the authorized finder for this claim can verify handover',
      403,
      'FORBIDDEN'
    );
  }

  const claim = await Claim.findOne({
    _id: recovery.claimId,
    organizationId: finderUser.organizationId,
  });
  if (!claim || claim.status !== 'approved') {
    throw new AppError('Associated claim is not approved', 400, 'CLAIM_NOT_APPROVED');
  }

  if (recovery.status === 'locked' || recovery.failedAttempts >= recovery.maxAttempts) {
    recovery.status = 'locked';
    await recovery.save();
    throw new AppError(
      'Recovery session locked due to too many failed verification attempts',
      403,
      'RECOVERY_LOCKED'
    );
  }

  if (recovery.status !== 'pending_scan') {
    throw new AppError(
      'Handover credential has already been used or session is closed',
      400,
      'CREDENTIAL_ALREADY_USED'
    );
  }

  if (new Date() > new Date(recovery.credentialsExpiresAt)) {
    recovery.status = 'expired';
    recovery.qrTokenHash = null;
    recovery.otpHash = null;
    await recovery.save();
    throw new AppError(
      'Handover QR/OTP has expired. Ask the receiver to refresh their code.',
      400,
      'CREDENTIALS_EXPIRED'
    );
  }

  let matched = false;
  let method = null;

  if (qrToken) {
    method = 'qr';
    matched = timingSafeEqualHex(hashSecret(String(qrToken).trim()), recovery.qrTokenHash);
  } else if (otp) {
    method = 'otp';
    matched = timingSafeEqualHex(hashSecret(String(otp).trim()), recovery.otpHash);
  }

  if (!matched) {
    recovery.failedAttempts += 1;
    if (recovery.failedAttempts >= recovery.maxAttempts) {
      recovery.status = 'locked';
    }
    recovery.history.push({
      event: `invalid_${method}_attempt`,
      actorId: finderUser.id,
      actorRole: finderUser.role,
      note: `Failed ${method.toUpperCase()} verification attempt (${recovery.failedAttempts}/${recovery.maxAttempts}).`,
      timestamp: new Date(),
    });
    await recovery.save();

    throw new AppError(
      recovery.status === 'locked'
        ? 'Maximum attempts reached; recovery session is now locked.'
        : `Invalid ${method.toUpperCase()} credential. Please check and try again.`,
      recovery.status === 'locked' ? 403 : 400,
      recovery.status === 'locked' ? 'RECOVERY_LOCKED' : 'INVALID_CREDENTIAL'
    );
  }

  // Single-use invalidation immediately on successful verification
  const now = new Date();
  if (method === 'qr') recovery.qrUsedAt = now;
  if (method === 'otp') recovery.otpUsedAt = now;
  recovery.qrTokenHash = null;
  recovery.otpHash = null;
  recovery.verifiedMethod = method;
  recovery.verifiedAt = now;
  recovery.status = 'verified_awaiting_confirmation';
  recovery.history.push({
    event: `verified_via_${method}`,
    actorId: finderUser.id,
    actorRole: finderUser.role,
    note: `Handover credential verified via ${method.toUpperCase()}. Awaiting mutual confirmation.`,
    timestamp: now,
  });
  await recovery.save();

  return recovery;
}

export async function confirmHandover({ recoveryId, user }) {
  const recovery = await Recovery.findOne({
    recoveryId: String(recoveryId).trim(),
    organizationId: user.organizationId,
  })
    .populate('lostItemId', 'title status location')
    .populate('foundItemId', 'title status location image');

  if (!recovery) {
    throw new AppError('Recovery session not found', 404, 'RECOVERY_NOT_FOUND');
  }

  const isFinder = String(recovery.finderId) === String(user.id);
  const isReceiver = String(recovery.receiverId) === String(user.id);

  if (!isFinder && !isReceiver) {
    throw new AppError('Not authorized to confirm this handover', 403, 'FORBIDDEN');
  }

  if (recovery.status === 'completed') {
    throw new AppError('Recovery has already been completed', 400, 'ALREADY_COMPLETED');
  }

  if (!recovery.verifiedAt) {
    throw new AppError(
      'Handover must be verified via QR or OTP before confirmation',
      400,
      'NOT_YET_VERIFIED'
    );
  }

  const now = new Date();

  if (isFinder) {
    if (recovery.finderConfirmedAt) {
      throw new AppError('Finder has already confirmed handover', 400, 'ALREADY_CONFIRMED');
    }
    recovery.finderConfirmedAt = now;
    recovery.history.push({
      event: 'finder_confirmed_handover',
      actorId: user.id,
      actorRole: user.role,
      note: 'Finder confirmed physical handover.',
      timestamp: now,
    });
  }

  if (isReceiver) {
    if (recovery.receiverConfirmedAt) {
      throw new AppError('Receiver has already confirmed receipt', 400, 'ALREADY_CONFIRMED');
    }
    recovery.receiverConfirmedAt = now;
    recovery.history.push({
      event: 'receiver_confirmed_receipt',
      actorId: user.id,
      actorRole: user.role,
      note: 'Receiver confirmed physical receipt.',
      timestamp: now,
    });
  }

  let justCompleted = false;
  if (recovery.finderConfirmedAt && recovery.receiverConfirmedAt) {
    recovery.status = 'completed';
    recovery.completedAt = now;
    recovery.history.push({
      event: 'recovery_completed',
      actorId: user.id,
      actorRole: 'system',
      note: 'Mutual confirmation received. Item marked recovered and claim completed.',
      timestamp: now,
    });
    justCompleted = true;

    await Promise.all([
      Item.updateMany(
        {
          _id: {
            $in: [
              recovery.lostItemId._id || recovery.lostItemId,
              recovery.foundItemId._id || recovery.foundItemId,
            ],
          },
          organizationId: recovery.organizationId,
        },
        { $set: { status: 'recovered' } }
      ),
      Claim.findOneAndUpdate(
        { _id: recovery.claimId, organizationId: recovery.organizationId },
        { $set: { status: 'completed' } }
      ),
    ]);
  } else if (recovery.finderConfirmedAt) {
    recovery.status = 'finder_confirmed';
  } else if (recovery.receiverConfirmedAt) {
    recovery.status = 'receiver_confirmed';
  }

  await recovery.save();
  return { recovery, justCompleted };
}
