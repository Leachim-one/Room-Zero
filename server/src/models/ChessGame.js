import mongoose from 'mongoose';

const chessMoveSchema = new mongoose.Schema(
  {
    moveNumber: { type: Number, required: true },
    san: { type: String, required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    piece: { type: String, required: true },
    captured: { type: String, default: null },
    fen: { type: String, required: true },
    timeSpentMs: { type: Number, default: 0 },
    clockRemainingMs: { type: Number, default: null },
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
      enum: ['engine', 'adaptive_engine'],
      default: 'engine',
    },
    opponentElo: {
      type: Number,
      required: true,
    },
    timeControl: {
      type: String,
      enum: ['3+2', '5+0', '10+0', '15+10', 'unlimited'],
      required: true,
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
