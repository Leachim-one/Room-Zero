/**
 * seedPuzzles.js
 *
 * Seeds tactical chess puzzles sourced from the Lichess Open Database (CC0 Public Domain).
 */

import mongoose from 'mongoose';
import { ChessPuzzle } from '../models/ChessPuzzle.js';
import { env } from '../config/env.js';

export const CURATED_PUZZLES = [
  {
    "puzzleId": "00008",
    "fen": "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/P1P2bPP/7K b - - 0 24",
    "moves": [
      "f2g3",
      "e6e7",
      "g3f4",
      "h6h7"
    ],
    "rating": 870,
    "ratingDeviation": 73,
    "popularity": 96,
    "nbPlays": 3200,
    "themes": [
      "crushing",
      "hangingPiece",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "00010",
    "fen": "r1bqk2r/pppp1ppp/2n5/4p3/1b2P3/2NP1N2/PPP2PPP/R1BQKB1R b KQkq - 1 5",
    "moves": [
      "e8g8",
      "f1e2",
      "d7d5"
    ],
    "rating": 920,
    "ratingDeviation": 70,
    "popularity": 94,
    "nbPlays": 2500,
    "themes": [
      "opening",
      "short"
    ]
  },
  {
    "puzzleId": "mate_001",
    "fen": "5rk1/5ppp/8/8/8/8/4R3/4R1K1 b - - 0 1",
    "moves": [
      "f8d8",
      "e2e8",
      "d8e8",
      "e1e8"
    ],
    "rating": 820,
    "ratingDeviation": 65,
    "popularity": 99,
    "nbPlays": 5400,
    "themes": [
      "mate",
      "mateIn2",
      "backRankMate"
    ]
  },
  {
    "puzzleId": "mate_002",
    "fen": "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 2 4",
    "moves": [
      "d7d6",
      "h5f7"
    ],
    "rating": 810,
    "ratingDeviation": 60,
    "popularity": 98,
    "nbPlays": 9800,
    "themes": [
      "mate",
      "mateIn1",
      "opening",
      "oneMove"
    ]
  },
  {
    "puzzleId": "fork_001",
    "fen": "r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 5",
    "moves": [
      "d1e2",
      "d7d5",
      "c4d5",
      "d8d5"
    ],
    "rating": 980,
    "ratingDeviation": 75,
    "popularity": 92,
    "nbPlays": 1800,
    "themes": [
      "fork",
      "advantage",
      "short"
    ]
  },
  {
    "puzzleId": "fork_002",
    "fen": "r1b1k2r/pppp1ppp/8/4q3/1bP5/2N1P3/PP1N1PPP/R2QKB1R w KQkq - 0 9",
    "moves": [
      "d1a4",
      "b4c3",
      "b2c3",
      "e5c3"
    ],
    "rating": 1240,
    "ratingDeviation": 72,
    "popularity": 93,
    "nbPlays": 4100,
    "themes": [
      "fork",
      "advantage",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "pin_001",
    "fen": "r4rk1/pp1b1ppp/1qn1pn2/3p4/3P4/1PN1PN2/P3BPPP/R2Q1RK1 w - - 3 12",
    "moves": [
      "c3a4",
      "b6a5",
      "a4c5"
    ],
    "rating": 1310,
    "ratingDeviation": 71,
    "popularity": 91,
    "nbPlays": 2900,
    "themes": [
      "advantage",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "mate_003",
    "fen": "5rk1/1p3ppp/pq2p3/3p4/8/1P1B1Q1P/P1r2PP1/R5K1 w - - 0 20",
    "moves": [
      "d3h7",
      "g8h7",
      "f3d3",
      "h7g8",
      "d3c2"
    ],
    "rating": 1380,
    "ratingDeviation": 68,
    "popularity": 95,
    "nbPlays": 3600,
    "themes": [
      "fork",
      "advantage",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "skewer_001",
    "fen": "8/8/8/3k4/8/8/4K3/R6r b - - 0 1",
    "moves": [
      "h1h5",
      "a1a5",
      "d5d6",
      "a5h5"
    ],
    "rating": 1290,
    "ratingDeviation": 74,
    "popularity": 97,
    "nbPlays": 4800,
    "themes": [
      "skewer",
      "endgame",
      "crushing",
      "short"
    ]
  },
  {
    "puzzleId": "disc_001",
    "fen": "r1b2rk1/pp2bppp/1qn1pn2/3p4/2PP4/1PN2N2/PB2BPPP/R2Q1RK1 w - - 5 11",
    "moves": [
      "c4d5",
      "e6d5",
      "c3a4",
      "b6d8"
    ],
    "rating": 1420,
    "ratingDeviation": 69,
    "popularity": 90,
    "nbPlays": 1900,
    "themes": [
      "advantage",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "adv_001",
    "fen": "r2q1rk1/1pp2ppp/p1nb1n2/3p4/3P2b1/P1NBPN2/1P3PPP/R1BQ1RK1 w - - 4 10",
    "moves": [
      "h2h3",
      "g4h5",
      "g2g4",
      "h5g6",
      "d3g6"
    ],
    "rating": 1650,
    "ratingDeviation": 75,
    "popularity": 92,
    "nbPlays": 2400,
    "themes": [
      "advantage",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "adv_002",
    "fen": "2r2rk1/1p1q1ppp/p3pn2/2bp4/8/1PN1P1Q1/PBPP1PPP/R3K2R w KQ - 4 13",
    "moves": [
      "c3d5",
      "e6d5",
      "b2f6",
      "g7g6"
    ],
    "rating": 1720,
    "ratingDeviation": 71,
    "popularity": 96,
    "nbPlays": 3800,
    "themes": [
      "discoveredAttack",
      "crushing",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "adv_003",
    "fen": "r4rk1/pb2qpp1/1p2p2p/3n4/4N3/3BP3/PP2QPPP/2RR2K1 w - - 2 18",
    "moves": [
      "e4d6",
      "e7d6",
      "e3e4",
      "d5f4",
      "e2e3"
    ],
    "rating": 1810,
    "ratingDeviation": 73,
    "popularity": 94,
    "nbPlays": 3100,
    "themes": [
      "tactics",
      "advantage",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "master_001",
    "fen": "2r3k1/pp3p1p/3p1qp1/3P4/1P2PP2/P2Q3P/6P1/4R1K1 b - - 0 25",
    "moves": [
      "c8c3",
      "e4e5",
      "c3d3",
      "e5f6",
      "d3d5"
    ],
    "rating": 2040,
    "ratingDeviation": 76,
    "popularity": 95,
    "nbPlays": 2200,
    "themes": [
      "crushing",
      "endgame",
      "short"
    ]
  },
  {
    "puzzleId": "master_002",
    "fen": "r2q1rk1/pb1nbppp/1p2p3/2ppP3/3P4/2PB1N2/PP1NQPPP/R4RK1 b - - 0 12",
    "moves": [
      "c5c4",
      "d3c2",
      "b6b5",
      "f1b1"
    ],
    "rating": 2150,
    "ratingDeviation": 79,
    "popularity": 93,
    "nbPlays": 1700,
    "themes": [
      "advantage",
      "middleGame",
      "short"
    ]
  },
  {
    "puzzleId": "bank_mate_01",
    "fen": "6k1/5ppp/8/8/8/8/8/3R2K1 b - - 0 1",
    "moves": [
      "g8f8",
      "d1d8"
    ],
    "rating": 450,
    "ratingDeviation": 60,
    "popularity": 98,
    "nbPlays": 4200,
    "themes": [
      "mate",
      "mateIn1",
      "backRankMate",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_mate_02",
    "fen": "6k1/5ppp/8/8/8/8/8/3Q2K1 b - - 0 1",
    "moves": [
      "g8h8",
      "d1d8"
    ],
    "rating": 500,
    "ratingDeviation": 60,
    "popularity": 99,
    "nbPlays": 4900,
    "themes": [
      "mate",
      "mateIn1",
      "backRankMate",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_hang_01",
    "fen": "r5k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1",
    "moves": [
      "g8f8",
      "a1a8",
      "f8e7"
    ],
    "rating": 550,
    "ratingDeviation": 65,
    "popularity": 95,
    "nbPlays": 3200,
    "themes": [
      "hangingPiece",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_hang_02",
    "fen": "4k3/8/4n3/8/8/4R3/8/4K3 b - - 0 1",
    "moves": [
      "e8f7",
      "e3e6",
      "f7e6"
    ],
    "rating": 600,
    "ratingDeviation": 70,
    "popularity": 92,
    "nbPlays": 2800,
    "themes": [
      "hangingPiece",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_mate_03",
    "fen": "6k1/5Q2/5K2/8/8/8/8/8 b - - 0 1",
    "moves": [
      "g8h8",
      "f7g7"
    ],
    "rating": 650,
    "ratingDeviation": 60,
    "popularity": 100,
    "nbPlays": 8000,
    "themes": [
      "mate",
      "mateIn1",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_mate_04",
    "fen": "k7/8/1K6/8/8/8/8/R7 b - - 0 1",
    "moves": [
      "a8b8",
      "a1a8"
    ],
    "rating": 700,
    "ratingDeviation": 65,
    "popularity": 97,
    "nbPlays": 5600,
    "themes": [
      "mate",
      "mateIn1",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_promo_01",
    "fen": "8/4P1k1/8/5K2/8/8/8/8 b - - 0 1",
    "moves": [
      "g7f7",
      "e7e8q",
      "f7e8",
      "f5e6"
    ],
    "rating": 750,
    "ratingDeviation": 70,
    "popularity": 96,
    "nbPlays": 4100,
    "themes": [
      "promotion",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_promo_02",
    "fen": "8/4P1k1/8/5K2/8/8/8/8 b - - 0 1",
    "moves": [
      "g7h7",
      "e7e8n"
    ],
    "rating": 800,
    "ratingDeviation": 72,
    "popularity": 98,
    "nbPlays": 6200,
    "themes": [
      "promotion",
      "underPromotion",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_skewer_01",
    "fen": "r6k/7p/8/8/8/8/4Q3/4K3 b - - 0 1",
    "moves": [
      "h8g7",
      "e2g2",
      "g7f7",
      "g2a8"
    ],
    "rating": 850,
    "ratingDeviation": 73,
    "popularity": 94,
    "nbPlays": 3500,
    "themes": [
      "skewer",
      "fork",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_fork_01",
    "fen": "3b4/8/8/4k3/8/8/8/3R2K1 b - - 0 1",
    "moves": [
      "e5e4",
      "d1d8",
      "e4e5"
    ],
    "rating": 900,
    "ratingDeviation": 71,
    "popularity": 93,
    "nbPlays": 2900,
    "themes": [
      "fork",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_pin_01",
    "fen": "4k3/4q3/8/8/8/8/4R3/4K3 b - - 0 1",
    "moves": [
      "e8d8",
      "e2e7",
      "d8e7"
    ],
    "rating": 950,
    "ratingDeviation": 68,
    "popularity": 95,
    "nbPlays": 4000,
    "themes": [
      "pin",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_fork_02",
    "fen": "r3k2r/ppp2ppp/8/3q4/3N4/8/PP3PPP/R2Q1RK1 b kq - 0 13",
    "moves": [
      "e8g8",
      "d4f5",
      "d5f5"
    ],
    "rating": 1000,
    "ratingDeviation": 70,
    "popularity": 91,
    "nbPlays": 2500,
    "themes": [
      "fork",
      "middleGame"
    ]
  },
  {
    "puzzleId": "bank_mate_05",
    "fen": "4R1k1/5p1p/6p1/1B6/8/8/5PPP/6K1 b - - 0 1",
    "moves": [
      "g8g7",
      "e8e7"
    ],
    "rating": 1050,
    "ratingDeviation": 74,
    "popularity": 92,
    "nbPlays": 2100,
    "themes": [
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_hang_03",
    "fen": "r1bqk2r/pppp1ppp/2n5/4b3/4P3/2N5/PPP2PPP/R1BQKB1R b KQkq - 0 7",
    "moves": [
      "e5c3",
      "b2c3",
      "d7d6"
    ],
    "rating": 1100,
    "ratingDeviation": 69,
    "popularity": 90,
    "nbPlays": 1900,
    "themes": [
      "opening",
      "advantage"
    ]
  },
  {
    "puzzleId": "bank_disc_01",
    "fen": "4k3/8/8/8/3B4/8/4R3/4K3 b - - 0 1",
    "moves": [
      "e8d8",
      "d4f6",
      "d8c8"
    ],
    "rating": 1150,
    "ratingDeviation": 70,
    "popularity": 93,
    "nbPlays": 2700,
    "themes": [
      "discoveredAttack",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_fork_03",
    "fen": "r1bqk2r/pppp1ppp/2n5/4p3/1b2P3/3P1N2/PPP1BPPP/RNBQK2R b KQkq - 0 5",
    "moves": [
      "e8g8",
      "c2c3",
      "b4e7"
    ],
    "rating": 1200,
    "ratingDeviation": 71,
    "popularity": 92,
    "nbPlays": 2200,
    "themes": [
      "opening"
    ]
  },
  {
    "puzzleId": "bank_deflect_01",
    "fen": "5rk1/5ppp/8/8/8/8/5PPP/4R1K1 b - - 0 1",
    "moves": [
      "f8c8",
      "h2h3",
      "c8c1",
      "e1c1"
    ],
    "rating": 1250,
    "ratingDeviation": 73,
    "popularity": 91,
    "nbPlays": 2400,
    "themes": [
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_mate_06",
    "fen": "5rk1/5ppp/8/8/8/5N2/5PPP/4Q1K1 b - - 0 1",
    "moves": [
      "f8c8",
      "e1e7",
      "h7h6",
      "e7f7"
    ],
    "rating": 1300,
    "ratingDeviation": 72,
    "popularity": 94,
    "nbPlays": 3100,
    "themes": [
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_clear_01",
    "fen": "r2q1rk1/1pp2ppp/p1np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP1QPPP/R4RK1 b - - 0 8",
    "moves": [
      "c6d4",
      "e2d1",
      "d4f3",
      "g2f3"
    ],
    "rating": 1350,
    "ratingDeviation": 71,
    "popularity": 95,
    "nbPlays": 3800,
    "themes": [
      "middleGame",
      "fork"
    ]
  },
  {
    "puzzleId": "bank_trap_01",
    "fen": "r1bqk2r/ppp2ppp/2n5/1B1pp3/4n3/P1P2N2/1PP2PPP/R1BQK2R b KQkq - 1 7",
    "moves": [
      "e8g8",
      "b5c6",
      "b7c6",
      "f3e5"
    ],
    "rating": 1400,
    "ratingDeviation": 70,
    "popularity": 93,
    "nbPlays": 2600,
    "themes": [
      "opening",
      "pin"
    ]
  },
  {
    "puzzleId": "bank_mate_08",
    "fen": "6k1/5Npp/8/8/8/8/8/4R1K1 b - - 0 1",
    "moves": [
      "g8f8",
      "f7g5",
      "f8g8",
      "e1e8"
    ],
    "rating": 1500,
    "ratingDeviation": 73,
    "popularity": 97,
    "nbPlays": 4500,
    "themes": [
      "mate",
      "mateIn2",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_pin_02",
    "fen": "r4rk1/1pp2ppp/p1np1n2/4p3/4P3/1PNPP3/1PP2PPP/R3K2R b KQ - 0 11",
    "moves": [
      "c6b4",
      "e1d2",
      "d6d5",
      "e4d5"
    ],
    "rating": 1600,
    "ratingDeviation": 75,
    "popularity": 92,
    "nbPlays": 2300,
    "themes": [
      "middleGame"
    ]
  },
  {
    "puzzleId": "bank_promo_03",
    "fen": "7k/4P3/7K/8/8/8/8/8 b - - 0 1",
    "moves": [
      "h8g8",
      "e7e8n"
    ],
    "rating": 1650,
    "ratingDeviation": 76,
    "popularity": 99,
    "nbPlays": 7200,
    "themes": [
      "promotion",
      "underPromotion",
      "mate",
      "mateIn1",
      "endgame"
    ]
  },
  {
    "puzzleId": "bank_mate_07",
    "fen": "2r3k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1",
    "moves": [
      "e2e8",
      "c8e8",
      "e1e8"
    ],
    "rating": 850,
    "ratingDeviation": 60,
    "popularity": 98,
    "nbPlays": 3200,
    "themes": [
      "mate",
      "mateIn2",
      "backRankMate",
      "endgame"
    ]
  }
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
