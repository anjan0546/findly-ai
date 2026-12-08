import mongoose from 'mongoose';

const privateEvidenceSchema = new mongoose.Schema(
  {
    evidenceId: {
      type: String,
      required: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    type: {
      type: String,
      enum: ['exact_text', 'serial_or_id', 'descriptive_fact'],
      default: 'descriptive_fact',
    },
    expectedValue: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
  },
  { _id: false }
);

const itemSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'organizationId is required'],
      index: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'reportedBy is required'],
      index: true,
    },
    type: {
      type: String,
      enum: {
        values: ['lost', 'found'],
        message: 'Item type must be lost or found',
      },
      required: [true, 'Item type is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    category: {
      type: String,
      trim: true,
      default: 'Other',
    },
    image: {
      url: { type: String, default: null },
      filename: { type: String, default: null },
      mimeType: { type: String, default: null },
      size: { type: Number, default: null },
    },
    location: {
      zone: {
        type: String,
        required: [true, 'Campus location zone is required'],
        trim: true,
      },
      details: {
        type: String,
        trim: true,
        default: '',
        maxlength: [300, 'Location details cannot exceed 300 characters'],
      },
    },
    date: {
      type: Date,
      required: [true, 'Incident date is required'],
    },
    aiAnalysis: {
      category: { type: String, default: null },
      brand: { type: String, default: null },
      color: { type: [String], default: [] },
      distinctiveFeatures: { type: [String], default: [] },
      extractedText: { type: String, default: null },
      tags: { type: [String], default: [] },
      analyzedAt: { type: Date, default: null },
    },
    analysisStatus: {
      type: String,
      enum: ['pending', 'completed', 'failed'],
      default: 'pending',
    },
    analysisError: {
      type: String,
      default: null,
    },
    // Private verification details supplied ONLY by the finder; never exposed publicly or sent to Gemini
    privateEvidence: {
      type: [privateEvidenceSchema],
      select: false,
      default: [],
    },
    status: {
      type: String,
      enum: ['open', 'matched', 'recovered', 'closed'],
      default: 'open',
      index: true,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

itemSchema.index({ organizationId: 1, type: 1, status: 1, createdAt: -1 });
itemSchema.index({ organizationId: 1, reportedBy: 1, createdAt: -1 });
itemSchema.index({ organizationId: 1, 'aiAnalysis.tags': 1 });

export const Item = mongoose.model('Item', itemSchema);
