import mongoose from 'mongoose';

const mistakeReportSchema = new mongoose.Schema(
  {
    note: { type: String, required: true },
    fixedIgbo: { type: String, default: null },
    fixedEnglish: { type: String, default: null },
    reportedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const igboShadowSentenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    igbo: { type: String, required: true, trim: true },
    english: { type: String, required: true, trim: true },
    pack: { type: String, default: 'greetings', index: true },
    level: { type: Number, min: 1, max: 7, default: 1, index: true },
    fingerprint: { type: String, required: true, index: true },
    tokens: { type: [String], default: [] },
    reviewStatus: {
      type: String,
      enum: ['curated', 'needs_native_review', 'verified', 'flagged'],
      default: 'curated',
      index: true,
    },
    source: {
      type: String,
      enum: ['seed', 'ai_batch', 'user'],
      default: 'seed',
    },
    nativeAudioFile: { type: String, default: null },
    cachedAudioFile: { type: String, default: null },
    mistakeReports: { type: [mistakeReportSchema], default: [] },
  },
  {
    timestamps: true,
    collection: 'igbo_shadow_sentences',
  }
);

igboShadowSentenceSchema.index({ userId: 1, fingerprint: 1 }, { unique: true });
igboShadowSentenceSchema.index({ userId: 1, pack: 1, level: 1 });

export const IgboShadowSentence =
  mongoose.models.IgboShadowSentence ||
  mongoose.model('IgboShadowSentence', igboShadowSentenceSchema);
