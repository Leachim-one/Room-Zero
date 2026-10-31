import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { CHESS_LESSONS } from '../src/config/chessLessons.js';
import { CURATED_PUZZLES } from '../src/seeds/seedPuzzles.js';
import {
  calculatePuzzleEloChange,
  calculateNextReviewInterval,
} from '../src/services/chessLearn.service.js';

describe('Chess Learn - Lesson Curriculum & Move Integrity', () => {
  test('curriculum covers all 5 required modules', () => {
    const modules = new Set(CHESS_LESSONS.map((l) => l.module));
    assert.ok(modules.has('check_mate_patterns'));
    assert.ok(modules.has('basic_mates'));
    assert.ok(modules.has('tactics'));
    assert.ok(modules.has('opening_principles'));
    assert.ok(modules.has('basic_endgames'));
  });

  test('all lessons have valid starting FEN and legal solution moves', () => {
    for (const lesson of CHESS_LESSONS) {
      assert.ok(lesson.id, 'Lesson must have id');
      assert.ok(lesson.title, 'Lesson must have title');
      assert.ok(lesson.instruction, 'Lesson must have instruction');
      assert.ok(lesson.explanation, 'Lesson must have explanation');
      assert.ok(Array.isArray(lesson.solutionMoves) && lesson.solutionMoves.length > 0);

      // Verify FEN is valid
      const chess = new Chess(lesson.fen);
      assert.strictEqual(typeof chess.fen(), 'string');

      // Verify at least one solution move is legal from this FEN
      let atLeastOneLegal = false;
      for (const m of lesson.solutionMoves) {
        try {
          const temp = new Chess(lesson.fen);
          // Try SAN or UCI
          let res = null;
          if (m.length === 4 || m.length === 5) {
            res = temp.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] || 'q' });
          }
          if (!res) {
            res = temp.move(m);
          }
          if (res) atLeastOneLegal = true;
        } catch {}
      }
      assert.strictEqual(atLeastOneLegal, true, `Lesson ${lesson.id} has no legal solution moves!`);
    }
  });

  test('covers basic mates (K+Q, K+R) and opposition', () => {
    const mateIds = CHESS_LESSONS.map((l) => l.id);
    assert.ok(mateIds.includes('mate_king_queen'));
    assert.ok(mateIds.includes('mate_king_rook'));
    assert.ok(mateIds.includes('endgame_opposition'));
  });
});

describe('Chess Puzzle Trainer - Elo Adaptation Engine', () => {
  test('solved puzzle against equal rating yields +16 (K=32)', () => {
    const newRating = calculatePuzzleEloChange(1200, 1200, true);
    assert.strictEqual(newRating, 1216);
  });

  test('failed puzzle against equal rating yields -16 (K=32)', () => {
    const newRating = calculatePuzzleEloChange(1200, 1200, false);
    assert.strictEqual(newRating, 1184);
  });

  test('solving much harder puzzle (+400 Elo) yields massive gain (+29)', () => {
    const newRating = calculatePuzzleEloChange(1200, 1600, true);
    assert.strictEqual(newRating >= 1225, true);
  });

  test('failing much harder puzzle (+400 Elo) loses minimal points (-3)', () => {
    const newRating = calculatePuzzleEloChange(1200, 1600, false);
    assert.strictEqual(newRating >= 1195, true);
  });

  test('enforces floor rating of 400', () => {
    const newRating = calculatePuzzleEloChange(410, 2000, false);
    assert.strictEqual(newRating >= 400, true);
  });
});

describe('Chess Puzzle Trainer - SM-2 Spaced Repetition Engine', () => {
  test('advances interval and repetition on high rating (quality 5)', () => {
    const step1 = calculateNextReviewInterval(0, 2.5, 5);
    assert.strictEqual(step1.repetition, 1);
    assert.strictEqual(step1.intervalDays, 1);

    const step2 = calculateNextReviewInterval(1, 2.5, 5);
    assert.strictEqual(step2.repetition, 2);
    assert.strictEqual(step2.intervalDays, 6);
  });

  test('resets repetition to 0 and interval to 1 on failure (quality < 3)', () => {
    const failed = calculateNextReviewInterval(3, 2.5, 1);
    assert.strictEqual(failed.repetition, 0);
    assert.strictEqual(failed.intervalDays, 1);
  });

  test('enforces minimum easiness factor of 1.3', () => {
    let ef = 2.5;
    for (let i = 0; i < 10; i++) {
      const res = calculateNextReviewInterval(0, ef, 0);
      ef = res.easinessFactor;
    }
    assert.strictEqual(ef >= 1.3, true);
  });
});

describe('Chess Puzzle Bank - Seed Data Integrity', () => {
  test('contains puzzles spanning beginner to master tiers', () => {
    const ratings = CURATED_PUZZLES.map((p) => p.rating);
    assert.ok(Math.min(...ratings) <= 900, 'Must have beginner puzzles');
    assert.ok(Math.max(...ratings) >= 2000, 'Must have master puzzles');
  });

  test('every curated puzzle has valid FEN and legal initial move', () => {
    for (const p of CURATED_PUZZLES) {
      assert.ok(p.puzzleId);
      assert.ok(p.fen);
      assert.ok(p.moves.length >= 1);

      const chess = new Chess(p.fen);
      const firstMove = p.moves[0];
      const from = firstMove.slice(0, 2);
      const to = firstMove.slice(2, 4);
      const promo = firstMove[4] || 'q';
      const res = chess.move({ from, to, promotion: promo });
      assert.ok(res, `Initial move ${firstMove} is illegal in puzzle ${p.puzzleId}`);
    }
  });
});
