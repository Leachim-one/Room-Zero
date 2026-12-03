import mongoose from 'mongoose';

/**
 * MissedWord
 * Per-user SM-2 Spaced Repetition deck & teaching record for missed words
 * across French, English, and Igbo.
 */
const missedWordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    language: {
      type: String,
      enum: ['french', 'english', 'igbo'],
      required: true,
      index: true,
    },
    word: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedWord: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    translation: {
      type: String,
      default: '',
    },
    meaning: {
      type: String,
      default: '',
    },
    exampleSentence: {
      type: String,
      default: '',
    },
    spellingBreakdown: {
      type: String,
      default: '',
    },
    ipa: {
      type: String,
      default: '',
    },
    audioUrl: {
      type: String,
      default: '',
    },
    lastSubmittedAnswer: {
      type: String,
      default: '',
    },
    errorType: {
      type: String,
      default: 'spelling',
    },
    attemptsCount: {
      type: Number,
      default: 1,
    },
    lapses: {
      type: Number,
      default: 1,
    },
    repetitions: {
      type: Number,
      default: 0,
    },
    intervalDays: {
      type: Number,
      default: 1,
    },
    easeFactor: {
      type: Number,
      default: 2.5,
      min: 1.3,
    },
    nextReviewAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastReviewedAt: {
      type: Date,
      default: Date.now,
    },
    mastered: {
      type: Boolean,
      default: false,
    },
    source: {
      type: String,
      default: 'drill',
    },
  },
  { timestamps: true }
);

missedWordSchema.index({ userId: 1, language: 1, normalizedWord: 1 }, { unique: true });
missedWordSchema.index({ userId: 1, language: 1, mastered: 1, nextReviewAt: 1 });

export const MissedWord = mongoose.model('MissedWord', missedWordSchema);
