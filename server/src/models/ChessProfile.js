import mongoose from 'mongoose';

const chessProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    // Game Elo
    rating: {
      type: Number,
      default: 1200,
      min: 400,
      max: 3200,
    },
    gamesPlayed: {
      type: Number,
      default: 0,
    },
    wins: {
      type: Number,
      default: 0,
    },
    losses: {
      type: Number,
      default: 0,
    },
    draws: {
      type: Number,
      default: 0,
    },
    bestRating: {
      type: Number,
      default: 1200,
    },
    currentStreak: {
      type: Number,
      default: 0,
    },
    // Tactical Leaks (WP5B)
    leaks: {
      hung_piece: { type: Number, default: 0 },
      missed_capture: { type: Number, default: 0 },
      missed_mate: { type: Number, default: 0 },
      missed_fork_or_pin: { type: Number, default: 0 },
      opening_error: { type: Number, default: 0 },
      endgame_error: { type: Number, default: 0 },
      time_trouble: { type: Number, default: 0 },
    },
    // Puzzle Trainer & Learn (WP5C)
    puzzleRating: {
      type: Number,
      default: 1200,
      min: 400,
      max: 3200,
    },
    bestPuzzleRating: {
      type: Number,
      default: 1200,
    },
    puzzlesSolved: {
      type: Number,
      default: 0,
    },
    puzzlesAttempted: {
      type: Number,
      default: 0,
    },
    completedLessons: [
      {
        type: String,
      },
    ],
    weakThemes: {
      type: Map,
      of: Number,
      default: {},
    },
    lastPlayedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const ChessProfile = mongoose.model('ChessProfile', chessProfileSchema);
