import mongoose from 'mongoose';

const chessPuzzleAttemptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    puzzleId: {
      type: String,
      required: true,
      index: true,
    },
    attemptId: {
      type: String,
      sparse: true,
      index: true,
    },
    solved: {
      type: Boolean,
      required: true,
    },
    timeSpentMs: {
      type: Number,
      required: true,
    },
    userRatingBefore: {
      type: Number,
      required: true,
    },
    userRatingAfter: {
      type: Number,
      required: true,
    },
    ratingChange: {
      type: Number,
      required: true,
    },
    themes: [
      {
        type: String,
      },
    ],
    // SM-2 Spaced Repetition fields for failed puzzles
    repetition: {
      type: Number,
      default: 0,
    },
    intervalDays: {
      type: Number,
      default: 1,
    },
    easinessFactor: {
      type: Number,
      default: 2.5,
    },
    nextReviewAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

chessPuzzleAttemptSchema.index({ userId: 1, puzzleId: 1 });
chessPuzzleAttemptSchema.index({ userId: 1, attemptId: 1 }, { sparse: true });

export const ChessPuzzleAttempt = mongoose.model(
  'ChessPuzzleAttempt',
  chessPuzzleAttemptSchema
);
