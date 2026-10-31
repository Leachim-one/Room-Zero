import mongoose from 'mongoose';

const chessPuzzleSchema = new mongoose.Schema(
  {
    puzzleId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    fen: {
      type: String,
      required: true,
    },
    moves: [
      {
        type: String,
        required: true,
      },
    ], // UCI format: [opponentMove, playerSolution1, opponentReply1, playerSolution2, ...]
    rating: {
      type: Number,
      required: true,
      index: true,
    },
    ratingDeviation: {
      type: Number,
      default: 75,
    },
    popularity: {
      type: Number,
      default: 95,
    },
    nbPlays: {
      type: Number,
      default: 1000,
    },
    themes: [
      {
        type: String,
        index: true,
      },
    ],
    gameUrl: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const ChessPuzzle = mongoose.model('ChessPuzzle', chessPuzzleSchema);
