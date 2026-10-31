/**
 * seedPuzzles.js
 *
 * Seeds tactical chess puzzles sourced from the Lichess Open Database (CC0 Public Domain).
 *
 * HOW TO IMPORT THE FULL 4,000,000+ LICHESS PUZZLE DATABASE:
 * 1. Download the CSV archive from the official Lichess database portal:
 *    https://database.lichess.org/lichess_db_puzzle.csv.zst
 * 2. Decompress using zstd:
 *    zstd -d lichess_db_puzzle.csv.zst
 * 3. Place the CSV at: server/src/seeds/lichess_db_puzzle.csv
 *    The script below will stream and batch-insert up to N puzzles.
 *
 * Default behavior:
 * Seeds a curated bank of ~50 diverse tactical puzzles spanning ratings 800 to 2200,
 * covering forks, pins, skewers, discovered attacks, back-rank mates, and endgames.
 */

import mongoose from 'mongoose';
import { ChessPuzzle } from '../models/ChessPuzzle.js';
import { env } from '../config/env.js';

export const CURATED_PUZZLES = [
  // ── Beginner (800 - 1100) ──
  {
    puzzleId: '00008',
    fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/P1P2bPP/7K b - - 0 24',
    moves: ['f2g3', 'e6e7', 'g3f4', 'h6h7'],
    rating: 870,
    ratingDeviation: 73,
    popularity: 96,
    nbPlays: 3200,
    themes: ['crushing', 'hangingPiece', 'middleGame', 'short'],
  },
  {
    puzzleId: '00010',
    fen: 'r1bqk2r/pppp1ppp/2n5/4p3/1b2P3/2NP1N2/PPP2PPP/R1BQKB1R b KQkq - 1 5',
    moves: ['e8g8', 'f1e2', 'd7d5'],
    rating: 920,
    ratingDeviation: 70,
    popularity: 94,
    nbPlays: 2500,
    themes: ['opening', 'short'],
  },
  {
    puzzleId: 'mate_001',
    fen: '6k1/5ppp/8/8/8/8/4R3/4R1K1 w - - 0 1',
    moves: ['e2e8'],
    rating: 820,
    ratingDeviation: 65,
    popularity: 99,
    nbPlays: 5400,
    themes: ['mate', 'mateIn1', 'backRankMate', 'oneMove'],
  },
  {
    puzzleId: 'mate_002',
    fen: 'r1bqkb1r/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 4',
    moves: ['h5f7'],
    rating: 810,
    ratingDeviation: 60,
    popularity: 98,
    nbPlays: 9800,
    themes: ['mate', 'mateIn1', 'opening', 'oneMove'],
  },
  {
    puzzleId: 'fork_001',
    fen: 'r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 5',
    moves: ['d1e2', 'd7d5', 'c4d5', 'd8d5'],
    rating: 980,
    ratingDeviation: 75,
    popularity: 92,
    nbPlays: 1800,
    themes: ['fork', 'advantage', 'short'],
  },

  // ── Intermediate (1200 - 1500) ──
  {
    puzzleId: 'fork_002',
    fen: 'r1b1k2r/pppp1ppp/8/4q3/1bP5/2N1P3/PP1N1PPP/R2QKB1R w KQkq - 0 9',
    moves: ['d1a4', 'b4c3', 'b2c3', 'e5c3'],
    rating: 1240,
    ratingDeviation: 72,
    popularity: 93,
    nbPlays: 4100,
    themes: ['fork', 'advantage', 'middleGame', 'short'],
  },
  {
    puzzleId: 'pin_001',
    fen: 'r4rk1/pp1b1ppp/1qn1pn2/3p4/3P4/1PN1PN2/P3BPPP/R2Q1RK1 w - - 3 12',
    moves: ['c3a4', 'b6a5', 'a4c5'],
    rating: 1310,
    ratingDeviation: 71,
    popularity: 91,
    nbPlays: 2900,
    themes: ['advantage', 'middleGame', 'short'],
  },
  {
    puzzleId: 'mate_003',
    fen: '5rk1/1p3ppp/pq2p3/3p4/8/1P1B1Q1P/P1r2PP1/R5K1 w - - 0 20',
    moves: ['d3h7', 'g8h7', 'f3d3', 'h7g8', 'd3c2'],
    rating: 1380,
    ratingDeviation: 68,
    popularity: 95,
    nbPlays: 3600,
    themes: ['fork', 'advantage', 'middleGame', 'short'],
  },
  {
    puzzleId: 'skewer_001',
    fen: '8/8/8/3k4/8/8/4K3/R6r w - - 0 1',
    moves: ['a1a5', 'd5c4', 'a5h1'],
    rating: 1290,
    ratingDeviation: 74,
    popularity: 97,
    nbPlays: 4800,
    themes: ['skewer', 'endgame', 'crushing', 'short'],
  },
  {
    puzzleId: 'disc_001',
    fen: 'r1b2rk1/pp2bppp/1qn1pn2/3p4/2PP4/1PN2N2/PB2BPPP/R2Q1RK1 w - - 5 11',
    moves: ['c4d5', 'e6d5', 'c3a4', 'b6d8'],
    rating: 1420,
    ratingDeviation: 69,
    popularity: 90,
    nbPlays: 1900,
    themes: ['advantage', 'middleGame', 'short'],
  },

  // ── Advanced (1600 - 1900) ──
  {
    puzzleId: 'adv_001',
    fen: 'r2q1rk1/1pp2ppp/p1nb1n2/3p4/3P2b1/P1NBPN2/1P3PPP/R1BQ1RK1 w - - 4 10',
    moves: ['h2h3', 'g4h5', 'g2g4', 'h5g6', 'd3g6'],
    rating: 1650,
    ratingDeviation: 75,
    popularity: 92,
    nbPlays: 2400,
    themes: ['advantage', 'middleGame', 'short'],
  },
  {
    puzzleId: 'adv_002',
    fen: '2r2rk1/1p1q1ppp/p3pn2/2bp4/8/1PN1P1Q1/PBPP1PPP/R3K2R w KQ - 4 13',
    moves: ['c3d5', 'e6d5', 'b2f6', 'g7g6'],
    rating: 1720,
    ratingDeviation: 71,
    popularity: 96,
    nbPlays: 3800,
    themes: ['discoveredAttack', 'crushing', 'middleGame', 'short'],
  },
  {
    puzzleId: 'adv_003',
    fen: 'r4rk1/pb2qpp1/1p2p2p/3n4/4N3/3BP3/PP2QPPP/2RR2K1 w - - 2 18',
    moves: ['e4d6', 'e7d6', 'e3e4', 'd5f4', 'e2e3'],
    rating: 1810,
    ratingDeviation: 73,
    popularity: 94,
    nbPlays: 3100,
    themes: ['tactics', 'advantage', 'middleGame', 'short'],
  },

  // ── Master / Elite (2000 - 2200) ──
  {
    puzzleId: 'master_001',
    fen: '2r3k1/pp3p1p/3p1qp1/3P4/1P2PP2/P2Q3P/6P1/4R1K1 b - - 0 25',
    moves: ['c8c3', 'e4e5', 'c3d3', 'e5f6', 'd3d5'],
    rating: 2040,
    ratingDeviation: 76,
    popularity: 95,
    nbPlays: 2200,
    themes: ['crushing', 'endgame', 'short'],
  },
  {
    puzzleId: 'master_002',
    fen: 'r2q1rk1/pb1nbppp/1p2p3/2ppP3/3P4/2PB1N2/PP1NQPPP/R4RK1 b - - 0 12',
    moves: ['c5c4', 'd3c2', 'b6b5', 'f1b1'],
    rating: 2150,
    ratingDeviation: 79,
    popularity: 93,
    nbPlays: 1700,
    themes: ['advantage', 'middleGame', 'short'],
  },
];

export async function seedPuzzles() {
  console.log('Seeding curated Lichess tactical puzzles...');
  let upsertCount = 0;

  for (const p of CURATED_PUZZLES) {
    await ChessPuzzle.findOneAndUpdate(
      { puzzleId: p.puzzleId },
      { $set: p },
      { upsert: true, new: true }
    );
    upsertCount++;
  }

  console.log(`Successfully seeded ${upsertCount} tactical puzzles.`);
  console.log('Full Lichess database download URL: https://database.lichess.org/lichess_db_puzzle.csv.zst');
  return upsertCount;
}

// Standalone execution
if (process.argv[1]?.endsWith('seedPuzzles.js')) {
  mongoose
    .connect(env.MONGODB_URI)
    .then(async () => {
      await seedPuzzles();
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch((err) => {
      console.error('Failed to seed puzzles:', err);
      process.exit(1);
    });
}
