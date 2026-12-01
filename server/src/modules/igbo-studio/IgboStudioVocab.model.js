import mongoose from 'mongoose';

const igboStudioVocabSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    igbo: { type: String, required: true, trim: true },
    english: { type: String, required: true, trim: true },
    exampleIgbo: { type: String, default: '', trim: true },
    exampleEnglish: { type: String, default: '', trim: true },
    pack: {
      type: String,
      required: true,
      enum: [
        'greetings',
        'body_parts',
        'everyday_objects',
        'animals',
        'family',
        'food',
        'numbers',
        'time',
        'places',
        'nature',
        'common_verbs',
      ],
      index: true,
    },
    difficulty: { type: Number, min: 1, max: 3, default: 1 },
    fingerprint: { type: String, required: true, index: true },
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
    mistakesCount: { type: Number, default: 0 },
    lastMistakeNote: { type: String, default: '' },
    nativeAudioFile: { type: String, default: null },
    cachedAudioFile: { type: String, default: null },
    srs: {
      intervalDays: { type: Number, default: 1 },
      easeFactor: { type: Number, default: 2.5 },
      repetitions: { type: Number, default: 0 },
      nextReviewAt: { type: Date, default: null },
      lastRatedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
    collection: 'igbo_studio_vocab',
  }
);

igboStudioVocabSchema.index({ userId: 1, fingerprint: 1 }, { unique: true });
igboStudioVocabSchema.index({ userId: 1, pack: 1, reviewStatus: 1 });

export const IgboStudioVocab =
  mongoose.models.IgboStudioVocab || mongoose.model('IgboStudioVocab', igboStudioVocabSchema);
