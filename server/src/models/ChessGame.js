import mongoose from 'mongoose';

const chessMoveSchema = new mongoose.Schema(
  {
    moveNumber: { type: Number, required: true },
    san: { type: String, required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    piece: { type: String, required: true },
    captured: { type: String, default: null },
    promotion: { type: String, enum: ['q', 'r', 'b', 'n', null], default: null },
    fen: { type: String, required: true },
    timeSpentMs: { type: Number, default: 0 },
    clockRemainingMs: { type: Number, default: null },
  },
  { _id: false }
);

const analyzedMoveSchema = new mongoose.Schema(
  {
    moveIndex: { type: Number, required: true },
    san: { type: String, required: true },
    color: { type: String, enum: ['w', 'b'], required: true },
    eval: { type: Number, required: true }, // Centipawns from White's perspective
    evalBefore: { type: Number, default: null },
    evalAfter: { type: Number, default: null },
    winProb: { type: Number, required: true }, // 0 to 100
    centipawnLoss: { type: Number, default: 0 },
    classification: {
      type: String,
      enum: ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder', 'book'],
      required: true,
    },
    bestMoveUci: { type: String, default: null },
    bestMoveSan: { type: String, default: null },
    pv: [{ type: String }],
    leakTag: {
      type: String,
      enum: [
        'hung_piece',
        'missed_capture',
        'missed_mate',
        'missed_fork_or_pin',
        'opening_error',
        'endgame_error',
        'time_trouble',
        null,
      ],
      default: null,
    },
    explanation: { type: String, default: null },
  },
  { _id: false }
);

const chessGameSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    pgn: {
      type: String,
      required: true,
    },
    fen: {
      type: String,
      required: true,
    },
    result: {
      type: String,
      enum: ['1-0', '0-1', '1/2-1/2', '*'],
      required: true,
    },
    outcomeReason: {
      type: String,
      enum: [
        'checkmate',
        'stalemate',
        'insufficient_material',
        'threefold_repetition',
        'fifty_move_rule',
        'timeout',
        'resignation',
        'draw_agreed',
        'abandoned',
      ],
      required: true,
    },
    color: {
      type: String,
      enum: ['white', 'black'],
      required: true,
    },
    opponentType: {
      type: String,
      enum: ['engine', 'adaptive_engine', 'character'],
      default: 'engine',
    },
    opponentId: {
      type: String,
      default: null,
    },
    opponentName: {
      type: String,
      default: null,
    },
    opponentElo: {
      type: Number,
      required: true,
    },
    starsEarned: {
      type: Number,
      default: 0,
      min: 0,
      max: 3,
    },
    assistsUsed: {
      type: Number,
      default: 0,
    },
    timeControl: {
      type: String,
      enum: ['1+1', '3+2', '5+0', '10+0', '15+10', 'unlimited'],
      required: true,
    },
    category: {
      type: String,
      enum: ['bullet', 'blitz', 'rapid', 'unrated'],
      default: 'rapid',
    },
    moves: [chessMoveSchema],
    userEloBefore: {
      type: Number,
      required: true,
    },
    userEloAfter: {
      type: Number,
      required: true,
    },
    eloChange: {
      type: Number,
      required: true,
    },
    userRdBefore: {
      type: Number,
      default: 350,
    },
    userRdAfter: {
      type: Number,
      default: 350,
    },
    analysis: {
      depth: { type: Number, default: 14 },
      accuracyWhite: { type: Number, default: null },
      accuracyBlack: { type: Number, default: null },
      moves: [analyzedMoveSchema],
      coachDebrief: {
        mentor: { type: String, default: null },
        drill: { type: String, default: null },
      },
      topLeaks: [{ type: String }],
      completedAt: { type: Date, default: null },
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const ChessGame = mongoose.model('ChessGame', chessGameSchema);
