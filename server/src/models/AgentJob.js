import mongoose from 'mongoose';

const agentJobSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    eventType: {
      type: String,
      enum: [
        'onItemReported',
        'onItemUpdated',
        'onRematchRequested',
        'onMatchCreated',
        'onClaimInitiated',
        'onVerificationSubmitted',
        'onClaimReviewed',
        'onRecoveryInitiated',
        'onHandoverVerified',
        'onRecoveryCompleted',
      ],
      required: true,
    },
    agentName: {
      type: String,
      default: 'MatcherAgent',
    },
    targetItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: false,
      index: true,
    },
    targetClaimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Claim',
      required: false,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'running', 'completed', 'failed'],
      default: 'pending',
      index: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    lastError: {
      type: String,
      default: null,
    },
    resultSummary: {
      type: String,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

agentJobSchema.index({ status: 1, updatedAt: 1 });

export const AgentJob = mongoose.model('AgentJob', agentJobSchema);
