import mongoose from 'mongoose';

const categoryRatingSchema = new mongoose.Schema(
  {
    rating: { type: Number, default: 400, min: 100, max: 3200 },
    rd: { type: Number, default: 350, min: 30, max: 350 }, // Rating Deviation
    gamesPlayed: { type: Number, default: 0 },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    draws: { type: Number, default: 0 },
    bestRating: { type: Number, default: 400 },
  },
  { _id: false }
);

const chessProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    // Category ratings (WP-R3)
    bullet: {
      type: categoryRatingSchema,
      default: () => ({ rating: 400, rd: 350, gamesPlayed: 0, wins: 0, losses: 0, draws: 0, bestRating: 400 }),
    },
    blitz: {
      type: categoryRatingSchema,
      default: () => ({ rating: 400, rd: 350, gamesPlayed: 0, wins: 0, losses: 0, draws: 0, bestRating: 400 }),
    },
    rapid: {
      type: categoryRatingSchema,
      default: () => ({ rating: 400, rd: 350, gamesPlayed: 0, wins: 0, losses: 0, draws: 0, bestRating: 400 }),
    },
    // Overall / active rating (Rapid default)
    rating: {
      type: Number,
      default: 400,
      min: 100,
      max: 3200,
    },
    rd: {
      type: Number,
      default: 350,
      min: 30,
      max: 350,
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
      default: 400,
    },
    currentStreak: {
      type: Number,
      default: 0,
    },
    // Engine settings persistence (WP-R3, expanded to 25 levels in TG3)
    engineLevel: {
      type: Number,
      default: 1,
      min: 1,
      max: 25,
    },
    savedManualStrength: {
      type: Number,
      default: 1,
      min: 1,
      max: 25,
    },
    botStars: {
      type: Map,
      of: Number,
      default: {},
    },
    totalStars: {
      type: Number,
      default: 0,
    },
    characterStats: {
      type: Map,
      of: new mongoose.Schema(
        {
          gamesPlayed: { type: Number, default: 0 },
          wins: { type: Number, default: 0 },
          losses: { type: Number, default: 0 },
          draws: { type: Number, default: 0 },
          bestStars: { type: Number, default: 0 },
        },
        { _id: false }
      ),
      default: {},
    },
    adaptiveMode: {
      type: Boolean,
      default: false,
    },
    boardTheme: {
      type: String,
      default: 'slate_blue',
    },
    applyBoardThemeToLearn: {
      type: Boolean,
      default: false,
    },
    oneTimeRatingResetUsed: {
      type: Boolean,
      default: false,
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
      default: 400,
      min: 100,
      max: 3200,
    },
    bestPuzzleRating: {
      type: Number,
      default: 400,
    },
    puzzleStreak: {
      type: Number,
      default: 0,
    },
    bestPuzzleStreak: {
      type: Number,
      default: 0,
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
    masteredLessons: [
      {
        type: String,
      },
    ],
    lessonProgress: {
      type: Map,
      of: new mongoose.Schema(
        {
          boardSolved: { type: Boolean, default: false },
          quizPassed: { type: Boolean, default: false },
          mastered: { type: Boolean, default: false },
          attempts: { type: Number, default: 0 },
          challengesCompleted: { type: Number, default: 0 },
          masteryPoints: { type: Number, default: 0 },
          bestEfficiency: { type: Number, default: 0 },
          hintsUsedTotal: { type: Number, default: 0 },
          lastPlayedAt: { type: Date, default: null },
          completedVariants: { type: [Number], default: [] },
        },
        { _id: false }
      ),
      default: {},
    },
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
