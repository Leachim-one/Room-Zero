import mongoose from 'mongoose';

export const ADVICE_KINDS = Object.freeze([
  'insight',
  'savings_policy',
  'firmer_strategy',
  'nightly_summary',
  'weekly_review',
]);

const treasuryAdviceLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    kind: {
      type: String,
      enum: ADVICE_KINDS,
      required: true,
    },
    topicKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    strategyTier: {
      type: String,
      enum: ['gentle', 'firmer'],
      default: 'gentle',
    },
    // Field-level AES-256-GCM encrypted advice text (keeps quoted Naira totals private at rest)
    bodyEnc: {
      type: String,
      required: true,
    },
    alternativeEnc: {
      type: String,
      default: '',
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    followedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'advice_log',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryAdviceLogSchema.index({ userId: 1, date: -1 }, { name: 'userId_1_date_-1' });
treasuryAdviceLogSchema.index(
  { userId: 1, topicKey: 1, createdAt: -1 },
  { name: 'userId_1_topicKey_1_createdAt_-1' }
);

export const TreasuryAdviceLog =
  mongoose.models.TreasuryAdviceLog ||
  mongoose.model('TreasuryAdviceLog', treasuryAdviceLogSchema);
