import mongoose from 'mongoose';

const recoveryHistorySchema = new mongoose.Schema(
  {
    event: { type: String, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: { type: String, default: 'system' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const recoverySchema = new mongoose.Schema(
  {
    recoveryId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    claimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Claim',
      required: true,
      unique: true,
      index: true,
    },
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
    },
    lostItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    foundItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    finderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Plaintext QR token and OTP are NEVER stored in MongoDB
    qrTokenHash: {
      type: String,
      select: false,
      default: null,
    },
    otpHash: {
      type: String,
      select: false,
      default: null,
    },
    credentialsExpiresAt: {
      type: Date,
      required: true,
    },
    qrUsedAt: {
      type: Date,
      default: null,
    },
    otpUsedAt: {
      type: Date,
      default: null,
    },
    failedAttempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
    },
    verifiedMethod: {
      type: String,
      enum: ['qr', 'otp', null],
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    finderConfirmedAt: {
      type: Date,
      default: null,
    },
    receiverConfirmedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: [
        'pending_scan',
        'verified_awaiting_confirmation',
        'finder_confirmed',
        'receiver_confirmed',
        'completed',
        'expired',
        'locked',
      ],
      default: 'pending_scan',
      index: true,
    },
    history: {
      type: [recoveryHistorySchema],
      default: [],
    },
  },
  { timestamps: true }
);

recoverySchema.index({ organizationId: 1, status: 1, createdAt: -1 });

export const Recovery = mongoose.model('Recovery', recoverySchema);
