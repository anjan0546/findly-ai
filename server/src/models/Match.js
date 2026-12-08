import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'organizationId is required'],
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
    // Heuristic similarity score (0-100), NOT an ownership probability
    similarityScore: {
      type: Number,
      required: true,
      min: [0, 'similarityScore cannot be less than 0'],
      max: [100, 'similarityScore cannot exceed 100'],
    },
    scoreBreakdown: {
      attributeScore: { type: Number, min: 0, max: 100, default: 0 },
      locationTimeScore: { type: Number, min: 0, max: 100, default: 0 },
      aiComparisonScore: { type: Number, min: 0, max: 100, default: null },
    },
    matchReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    matchingFeatures: {
      type: [String],
      default: [],
    },
    differences: {
      type: [String],
      default: [],
    },
    aiRecommendation: {
      type: String,
      enum: ['possible_match', 'weak_match', 'unlikely_match', 'unavailable'],
      default: 'unavailable',
    },
    visualConsistency: {
      type: String,
      enum: ['consistent', 'uncertain', 'contradictory'],
      default: 'uncertain',
    },
    matchingStatus: {
      type: String,
      enum: ['potential', 'confirmed_by_users', 'dismissed'],
      default: 'potential',
      index: true,
    },
    dismissedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    dismissedAt: {
      type: Date,
      default: null,
    },
    lastEvaluatedAt: {
      type: Date,
      default: Date.now,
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

// Prevent duplicate match records for the same lost/found pair
matchSchema.index({ lostItemId: 1, foundItemId: 1 }, { unique: true });
matchSchema.index({ organizationId: 1, matchingStatus: 1, similarityScore: -1 });

matchSchema.pre('validate', function validatePair(next) {
  if (this.lostItemId && this.foundItemId && String(this.lostItemId) === String(this.foundItemId)) {
    return next(new Error('lostItemId and foundItemId cannot be the same item'));
  }
  return next();
});

export const Match = mongoose.model('Match', matchSchema);
