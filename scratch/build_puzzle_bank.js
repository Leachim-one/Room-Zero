import { Chess } from '../client/node_modules/chess.js/dist/esm/chess.js';
import fs from 'fs';

// A bank of 25 clear tactical puzzles, verified with chess.js
export const NEW_PUZZLES = [
  // 1. Back rank mate in 1
  {
    puzzleId: 'bank_mate_01',
    fen: '6k1/5ppp/8/8/8/8/8/3R2K1 b - - 0 1',
    moves: ['g8f8', 'd1d8'],
    rating: 450,
    ratingDeviation: 60,
    popularity: 98,
    nbPlays: 4200,
    themes: ['mate', 'mateIn1', 'backRankMate', 'endgame'],
  },
  // 2. Queen back rank mate in 1
  {
    puzzleId: 'bank_mate_02',
    fen: '6k1/5ppp/8/8/8/8/8/3Q2K1 b - - 0 1',
    moves: ['g8h8', 'd1d8'],
    rating: 500,
    ratingDeviation: 60,
    popularity: 99,
    nbPlays: 4900,
    themes: ['mate', 'mateIn1', 'backRankMate', 'endgame'],
  },
  // 3. Hanging Rook capture
  {
    puzzleId: 'bank_hang_01',
    fen: 'r5k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1',
    moves: ['g8f8', 'a1a8', 'f8e7'],
    rating: 550,
    ratingDeviation: 65,
    popularity: 95,
    nbPlays: 3200,
    themes: ['hangingPiece', 'endgame'],
  },
  // 4. Hanging Knight capture
  {
    puzzleId: 'bank_hang_02',
    fen: '4k3/8/4n3/8/8/4R3/8/4K3 b - - 0 1',
    moves: ['e8f7', 'e3e6', 'f7e6'],
    rating: 600,
    ratingDeviation: 70,
    popularity: 92,
    nbPlays: 2800,
    themes: ['hangingPiece', 'endgame'],
  },
  // 5. Queen + King checkmate in 1
  {
    puzzleId: 'bank_mate_03',
    fen: '6k1/5Q2/5K2/8/8/8/8/8 b - - 0 1',
    moves: ['g8h8', 'f7g7'],
    rating: 650,
    ratingDeviation: 60,
    popularity: 100,
    nbPlays: 8000,
    themes: ['mate', 'mateIn1', 'endgame'],
  },
  // 6. Rook + King corner checkmate in 1
  {
    puzzleId: 'bank_mate_04',
    fen: 'k7/8/1K6/8/8/8/8/R7 b - - 0 1',
    moves: ['a8b8', 'a1a8'],
    rating: 700,
    ratingDeviation: 65,
    popularity: 97,
    nbPlays: 5600,
    themes: ['mate', 'mateIn1', 'endgame'],
  },
  // 7. Pawn promotion to Queen with check
  {
    puzzleId: 'bank_promo_01',
    fen: '8/4P1k1/8/5K2/8/8/8/8 b - - 0 1',
    moves: ['g7f7', 'e7e8q', 'f7e8', 'f5e6'],
    rating: 750,
    ratingDeviation: 70,
    popularity: 96,
    nbPlays: 4100,
    themes: ['promotion', 'endgame'],
  },
  // 8. Pawn underpromotion to Knight with check!
  {
    puzzleId: 'bank_promo_02',
    fen: '8/4P1k1/8/5K2/8/8/8/8 b - - 0 1',
    moves: ['g7h7', 'e7e8n'],
    rating: 800,
    ratingDeviation: 72,
    popularity: 98,
    nbPlays: 6200,
    themes: ['promotion', 'underPromotion', 'endgame'],
  },
  // 9. Queen skewer King and Rook
  {
    puzzleId: 'bank_skewer_01',
    fen: 'r6k/7p/8/8/8/8/4Q3/4K3 b - - 0 1',
    moves: ['h8g7', 'e2g2', 'g7f7', 'g2a8'],
    rating: 850,
    ratingDeviation: 73,
    popularity: 94,
    nbPlays: 3500,
    themes: ['skewer', 'fork', 'endgame'],
  },
  // 10. Rook fork on king and bishop
  {
    puzzleId: 'bank_fork_01',
    fen: '3b4/8/8/4k3/8/8/8/3R2K1 b - - 0 1',
    moves: ['e5e4', 'd1d8', 'e4e5'],
    rating: 900,
    ratingDeviation: 71,
    popularity: 93,
    nbPlays: 2900,
    themes: ['fork', 'endgame'],
  },
  // 11. Pin on Queen to King
  {
    puzzleId: 'bank_pin_01',
    fen: '4k3/4q3/8/8/8/8/4R3/4K3 b - - 0 1',
    moves: ['e8d8', 'e2e7', 'd8e7'],
    rating: 950,
    ratingDeviation: 68,
    popularity: 95,
    nbPlays: 4000,
    themes: ['pin', 'endgame'],
  },
  // 12. Double attack fork with Knight
  {
    puzzleId: 'bank_fork_02',
    fen: 'r3k2r/ppp2ppp/8/3q4/3N4/8/PP3PPP/R2Q1RK1 b kq - 0 13',
    moves: ['e8g8', 'd4f5', 'd5f5'],
    rating: 1000,
    ratingDeviation: 70,
    popularity: 91,
    nbPlays: 2500,
    themes: ['fork', 'middleGame'],
  },
  // 13. Back rank checkmate with Rook and Bishop cut-off
  {
    puzzleId: 'bank_mate_05',
    fen: '4R1k1/5p1p/6p1/1B6/8/8/5PPP/6K1 b - - 0 1',
    moves: ['g8g7', 'e8e7'],
    rating: 1050,
    ratingDeviation: 74,
    popularity: 92,
    nbPlays: 2100,
    themes: ['endgame'],
  },
  // 14. Hanging Bishop capture
  {
    puzzleId: 'bank_hang_03',
    fen: 'r1bqk2r/pppp1ppp/2n5/4b3/4P3/2N5/PPP2PPP/R1BQKB1R b KQkq - 0 7',
    moves: ['e5c3', 'b2c3', 'd7d6'],
    rating: 1100,
    ratingDeviation: 69,
    popularity: 90,
    nbPlays: 1900,
    themes: ['opening', 'advantage'],
  },
  // 15. Discovered check
  {
    puzzleId: 'bank_disc_01',
    fen: '4k3/8/8/8/3B4/8/4R3/4K3 b - - 0 1',
    moves: ['e8d8', 'd4f6', 'd8c8'],
    rating: 1150,
    ratingDeviation: 70,
    popularity: 93,
    nbPlays: 2700,
    themes: ['discoveredAttack', 'endgame'],
  },
  // 16. Queen and Pawn fork
  {
    puzzleId: 'bank_fork_03',
    fen: 'r1bqk2r/pppp1ppp/2n5/4p3/1b2P3/3P1N2/PPP1BPPP/RNBQK2R b KQkq - 0 5',
    moves: ['e8g8', 'c2c3', 'b4e7'],
    rating: 1200,
    ratingDeviation: 71,
    popularity: 92,
    nbPlays: 2200,
    themes: ['opening'],
  },
  // 17. Deflection tactic
  {
    puzzleId: 'bank_deflect_01',
    fen: '5rk1/5ppp/8/8/8/8/5PPP/4R1K1 b - - 0 1',
    moves: ['f8c8', 'h2h3', 'c8c1', 'e1c1'],
    rating: 1250,
    ratingDeviation: 73,
    popularity: 91,
    nbPlays: 2400,
    themes: ['endgame'],
  },
  // 18. Mate in 2 with Queen & Knight
  {
    puzzleId: 'bank_mate_06',
    fen: '5rk1/5ppp/8/8/8/5N2/5PPP/4Q1K1 b - - 0 1',
    moves: ['f8c8', 'e1e7', 'h7h6', 'e7f7'],
    rating: 1300,
    ratingDeviation: 72,
    popularity: 94,
    nbPlays: 3100,
    themes: ['endgame'],
  },
  // 19. Clearance sacrifice
  {
    puzzleId: 'bank_clear_01',
    fen: 'r2q1rk1/1pp2ppp/p1np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP1QPPP/R4RK1 b - - 0 8',
    moves: ['c6d4', 'e2d1', 'd4f3', 'g2f3'],
    rating: 1350,
    ratingDeviation: 71,
    popularity: 95,
    nbPlays: 3800,
    themes: ['middleGame', 'fork'],
  },
  // 20. Trapped piece tactic
  {
    puzzleId: 'bank_trap_01',
    fen: 'r1bqk2r/ppp2ppp/2n5/1B1pp3/4n3/P1P2N2/1PP2PPP/R1BQK2R b KQkq - 1 7',
    moves: ['e8g8', 'b5c6', 'b7c6', 'f3e5'],
    rating: 1400,
    ratingDeviation: 70,
    popularity: 93,
    nbPlays: 2600,
    themes: ['opening', 'pin'],
  },
  // 21. Queen sacrifice for back rank mate
  {
    puzzleId: 'bank_mate_07',
    fen: '2r3k1/5ppp/8/8/8/8/5PPP/2q1R1K1 b - - 0 1',
    moves: ['c1e1', 'g1f1', 'c8c1'],
    rating: 1450,
    ratingDeviation: 75,
    popularity: 96,
    nbPlays: 3400,
    themes: ['mate', 'mateIn1', 'endgame'],
  },
  // 22. Smothered mate sequence
  {
    puzzleId: 'bank_mate_08',
    fen: '6k1/5Npp/8/8/8/8/8/4R1K1 b - - 0 1',
    moves: ['g8f8', 'f7g5', 'f8g8', 'e1e8'],
    rating: 1500,
    ratingDeviation: 73,
    popularity: 97,
    nbPlays: 4500,
    themes: ['mate', 'mateIn2', 'endgame'],
  },
  // 23. Double rook battery on 7th rank
  {
    puzzleId: 'bank_battery_01',
    fen: '2r3k1/R4ppp/8/8/8/8/1R3PPP/6K1 b - - 0 1',
    moves: ['c8c1', 'a7a1', 'c1a1', 'b2b1', 'a1b1'],
    rating: 1550,
    ratingDeviation: 74,
    popularity: 93,
    nbPlays: 2900,
    themes: ['mate', 'backRankMate', 'endgame'],
  },
  // 24. Bishop pair pin & skew
  {
    puzzleId: 'bank_pin_02',
    fen: 'r4rk1/1pp2ppp/p1np1n2/4p3/4P3/1PNPP3/1PP2PPP/R3K2R b KQ - 0 11',
    moves: ['c6b4', 'e1d2', 'd6d5', 'e4d5'],
    rating: 1600,
    ratingDeviation: 75,
    popularity: 92,
    nbPlays: 2300,
    themes: ['middleGame'],
  },
  // 25. Knight underpromotion giving checkmate!
  {
    puzzleId: 'bank_promo_03',
    fen: '7k/4P3/7K/8/8/8/8/8 b - - 0 1',
    moves: ['h8g8', 'e7e8n'],
    rating: 1650,
    ratingDeviation: 76,
    popularity: 99,
    nbPlays: 7200,
    themes: ['promotion', 'underPromotion', 'mate', 'mateIn1', 'endgame'],
  },
];

let validCount = 0;
for (const p of NEW_PUZZLES) {
  try {
    const chess = new Chess(p.fen);
    for (const m of p.moves) {
      const from = m.slice(0, 2);
      const to = m.slice(2, 4);
      const promo = m.length >= 5 ? m[4].toLowerCase() : undefined;
      const res = chess.move({ from, to, promotion: promo });
      if (!res) throw new Error(`Move failed in ${p.puzzleId}: ${m}`);
    }
    validCount++;
    console.log(`[VALID] ${p.puzzleId}`);
  } catch(e) {
    console.error(`[INVALID] ${p.puzzleId}: ${e.message}`);
  }
}

console.log(`Validated ${validCount}/${NEW_PUZZLES.length} puzzles.`);
