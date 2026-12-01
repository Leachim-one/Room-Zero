import mongoose from 'mongoose';

const igboShadowHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sentenceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'IgboShadowSentence',
      required: true,
    },
    fingerprint: { type: String, required: true, index: true },
    selfRating: { type: Number, min: 1, max: 5, default: 3 },
    playbackSpeed: { type: Number, default: 1.0 },
    pronunciationFeedback: { type: String, default: '' },
    streakDateKey: { type: String, required: true, index: true },
    practicedAt: { type: Date, default: Date.now, index: true },
  },
  {
    timestamps: true,
    collection: 'igbo_shadow_history',
  }
);

igboShadowHistorySchema.index({ userId: 1, fingerprint: 1 });
igboShadowHistorySchema.index({ userId: 1, streakDateKey: 1 });

export const IgboShadowHistory =
  mongoose.models.IgboShadowHistory ||
  mongoose.model('IgboShadowHistory', igboShadowHistorySchema);
