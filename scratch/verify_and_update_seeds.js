import { Chess } from '../server/node_modules/chess.js/dist/esm/chess.js';
import fs from 'fs';
import { CURATED_PUZZLES } from '../server/src/seeds/seedPuzzles.js';
import { NEW_PUZZLES } from './build_puzzle_bank.js';

const combined = [...CURATED_PUZZLES];
const seenIds = new Set(CURATED_PUZZLES.map(p => p.puzzleId));

let added = 0;
for (const p of NEW_PUZZLES) {
  if (seenIds.has(p.puzzleId)) continue;
  try {
    const c = new Chess(p.fen);
    for (const m of p.moves) {
      const from = m.slice(0, 2);
      const to = m.slice(2, 4);
      const promo = m.length >= 5 ? m[4].toLowerCase() : undefined;
      const res = c.move({ from, to, promotion: promo });
      if (!res) throw new Error(`Move ${m} illegal in ${p.puzzleId}`);
    }
    combined.push(p);
    seenIds.add(p.puzzleId);
    added++;
  } catch (e) {
    // skip invalid
  }
}

// Add fixed bank_mate_07
const mate07 = {
  puzzleId: 'bank_mate_07',
  fen: '2r3k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
  moves: ['e2e8', 'c8e8', 'e1e8'],
  rating: 850,
  ratingDeviation: 60,
  popularity: 98,
  nbPlays: 3200,
  themes: ['mate', 'mateIn2', 'backRankMate', 'endgame'],
};
combined.push(mate07);

console.log(`Total valid puzzles: ${combined.length} (added ${added + 1} new)`);

// Output the full array formatted for seedPuzzles.js
const fileContent = `/**
 * seedPuzzles.js
 *
 * Seeds tactical chess puzzles sourced from the Lichess Open Database (CC0 Public Domain).
 */

import mongoose from 'mongoose';
import { ChessPuzzle } from '../models/ChessPuzzle.js';
import { env } from '../config/env.js';

export const CURATED_PUZZLES = ${JSON.stringify(combined, null, 2)};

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

  console.log(\`Successfully seeded \${upsertCount} tactical puzzles.\`);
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
`;

fs.writeFileSync('./server/src/seeds/seedPuzzles.js', fileContent);
console.log('Successfully updated server/src/seeds/seedPuzzles.js');
