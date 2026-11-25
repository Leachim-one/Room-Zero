import mongoose from 'mongoose';

const portfolioChecklistItemSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    weight: { type: Number, required: true, min: 0, max: 100 },
    passed: { type: Boolean, default: false },
    earnedPoints: { type: Number, default: 0, min: 0, max: 100 },
    evidenceNote: { type: String, default: '' },
  },
  { _id: false }
);

const csPortfolioReviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    targetType: {
      type: String,
      enum: ['profile', 'repo', 'live_only'],
      default: 'repo',
    },
    archetypeKey: {
      type: String,
      default: 'general',
      trim: true,
    },
    projectTitle: {
      type: String,
      required: true,
      trim: true,
      maxLength: 200,
    },
    githubUrl: {
      type: String,
      default: '',
      trim: true,
      maxLength: 500,
    },
    liveUrl: {
      type: String,
      default: '',
      trim: true,
      maxLength: 500,
    },
    submittedNotes: {
      type: String,
      default: '',
      maxLength: 4000,
    },
    evidenceSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    checklist: [portfolioChecklistItemSchema],
    deterministicScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    passingThreshold: {
      type: Number,
      default: 75,
      min: 50,
      max: 95,
    },
    isGoodYet: {
      type: Boolean,
      default: false,
    },
    verdictLabel: {
      type: String,
      default: 'Not Ready Yet',
      trim: true,
    },
    whatsGood: [{ type: String }],
    whatsMissing: [{ type: String }],
    nextThreeActions: [{ type: String }],
    rubricNarrative: {
      type: String,
      default: '',
    },
    reviewedBy: {
      type: String,
      enum: ['groq_rubric', 'deterministic_rubric'],
      default: 'deterministic_rubric',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

csPortfolioReviewSchema.index({ userId: 1, createdAt: -1 });

export const CsPortfolioReview = mongoose.model('CsPortfolioReview', csPortfolioReviewSchema);
