import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    evidenceId: { type: String, required: true },
    prompt: { type: String, required: true, trim: true, maxlength: 400 },
    answerType: {
      type: String,
      enum: ['exact_text', 'serial_or_id', 'descriptive_fact'],
      default: 'descriptive_fact',
    },
  },
  { _id: false }
);

const submittedAnswerSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    answer: { type: String, required: true, trim: true, maxlength: 1000 },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const checkDetailSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    label: { type: String, required: true },
    matched: { type: Boolean, required: true },
    matchType: { type: String, default: 'none' },
  },
  { _id: false }
);

const claimSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'organizationId is required'],
      index: true,
    },
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: [true, 'matchId is required'],
      index: true,
    },
    lostItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: [true, 'lostItemId is required'],
    },
    foundItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: [true, 'foundItemId is required'],
    },
    claimantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'claimantId is required'],
      index: true,
    },
    finderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'finderId is required'],
      index: true,
    },
    // Claimant-visible questions ONLY (expected privateEvidence is stored separately on Item)
    questions: {
      type: [questionSchema],
      default: [],
    },
    submittedAnswers: {
      type: [submittedAnswerSchema],
      default: [],
    },
    deterministicResult: {
      matchedChecks: { type: Number, default: 0 },
      totalChecks: { type: Number, default: 0 },
      verificationSummary: { type: String, default: '' },
      requiresHumanReview: { type: Boolean, default: true },
      checkDetails: { type: [checkDetailSchema], default: [] },
    },
    aiAdvisoryResult: {
      advisoryFlag: {
        type: String,
        enum: ['consistent_answers', 'uncertain', 'inconsistent_answers', 'unavailable'],
        default: 'unavailable',
      },
      summary: { type: String, default: '' },
      ambiguities: { type: [String], default: [] },
    },
    humanReview: {
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      decision: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'pending',
      },
      reason: { type: String, trim: true, default: '', maxlength: 800 },
      reviewedAt: { type: Date, default: null },
    },
    status: {
      type: String,
      enum: [
        'pending_answers',
        'needs_review',
        'ready_for_review',
        'approved',
        'rejected',
        'completed',
      ],
      default: 'pending_answers',
      index: true,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
    demoOwnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
  },
  { timestamps: true }
);

claimSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
claimSchema.index(
  { matchId: 1, claimantId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['pending_answers', 'needs_review', 'ready_for_review', 'approved'] },
    },
  }
);

export const Claim = mongoose.model('Claim', claimSchema);
