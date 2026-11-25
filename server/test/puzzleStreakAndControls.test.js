import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { ChessPuzzle } from '../src/models/ChessPuzzle.js';
import { ChessPuzzleAttempt } from '../src/models/ChessPuzzleAttempt.js';
import { ChessProfile } from '../src/models/ChessProfile.js';
import { User } from '../src/models/User.js';
import {
  getAdaptivePuzzle,
  submitPuzzleAttempt,
  calculatePuzzleEloChange,
} from '../src/services/chessLearn.service.js';
import { getChessStats } from '../src/services/chess.service.js';

describe('CH-6: Puzzle Streak & Interactive Controls Validation', () => {
  let testUser;
  let testUserId;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    const timestamp = Date.now();
    testUser = await User.create({
      name: `Puzzle Streak Tester ${timestamp}`,
      username: `puzzle_streak_${timestamp}`,
      email: `puzzle_streak_${timestamp}@roomzero.io`,
      password: 'Password123!',
    });
    testUserId = testUser._id;

    await ChessProfile.create({
      userId: testUserId,
      puzzleRating: 400,
      bestPuzzleRating: 400,
      puzzleStreak: 0,
      bestPuzzleStreak: 0,
      puzzlesAttempted: 0,
      puzzlesSolved: 0,
    });
  });

  after(async () => {
    if (testUserId) {
      await User.deleteMany({ _id: testUserId });
      await ChessProfile.deleteMany({ userId: testUserId });
      await ChessPuzzleAttempt.deleteMany({ userId: testUserId });
    }
    await mongoose.disconnect();
  });

  it('1. getAdaptivePuzzle includes puzzleStreak and bestPuzzleStreak from profile', async () => {
    const puzzle = await getAdaptivePuzzle(testUserId, []);
    assert.ok(puzzle.puzzleId, 'Returns puzzle ID');
    assert.strictEqual(puzzle.puzzleStreak, 0, 'Initial streak is 0');
    assert.strictEqual(puzzle.bestPuzzleStreak, 0, 'Initial best streak is 0');
  });

  it('2. submitPuzzleAttempt increments streak on successive solves', async () => {
    const puzzle1 = await getAdaptivePuzzle(testUserId, []);
    const attempt1 = await submitPuzzleAttempt({
      userId: testUserId,
      puzzleId: puzzle1.puzzleId,
      solved: true,
      timeSpentMs: 3000,
      attemptId: `att_solve_1_${Date.now()}`,
    });

    assert.strictEqual(attempt1.solved, true);
    assert.strictEqual(attempt1.puzzleStreak, 1, 'First solve increases streak to 1');
    assert.strictEqual(attempt1.bestPuzzleStreak, 1, 'Best streak is 1');
    assert.ok(attempt1.ratingChange > 0, 'Rating increased');

    // Solve second puzzle
    const puzzle2 = await getAdaptivePuzzle(testUserId, [puzzle1.puzzleId]);
    const attempt2 = await submitPuzzleAttempt({
      userId: testUserId,
      puzzleId: puzzle2.puzzleId,
      solved: true,
      timeSpentMs: 4000,
      attemptId: `att_solve_2_${Date.now()}`,
    });

    assert.strictEqual(attempt2.solved, true);
    assert.strictEqual(attempt2.puzzleStreak, 2, 'Second consecutive solve increases streak to 2');
    assert.strictEqual(attempt2.bestPuzzleStreak, 2, 'Best streak is updated to 2');
  });

  it('3. submitPuzzleAttempt resets streak to 0 on failure while preserving bestPuzzleStreak', async () => {
    const puzzle = await getAdaptivePuzzle(testUserId, []);
    const failAttempt = await submitPuzzleAttempt({
      userId: testUserId,
      puzzleId: puzzle.puzzleId,
      solved: false,
      timeSpentMs: 5000,
      attemptId: `att_fail_${Date.now()}`,
    });

    assert.strictEqual(failAttempt.solved, false);
    assert.strictEqual(failAttempt.puzzleStreak, 0, 'Failed puzzle resets current streak to 0');
    assert.strictEqual(failAttempt.bestPuzzleStreak, 2, 'Best streak is preserved at 2');
    assert.ok(failAttempt.ratingChange < 0, 'Rating decreases on fail');
  });

  it('4. getChessStats returns puzzleStreak and bestPuzzleStreak from profile', async () => {
    const stats = await getChessStats(testUserId);
    assert.strictEqual(stats.profile.puzzleStreak, 0, 'Stats reflects current streak of 0');
    assert.strictEqual(stats.profile.bestPuzzleStreak, 2, 'Stats reflects peak streak of 2');
  });

  it('5. calculatePuzzleEloChange respects Elo standard and 100 floor', () => {
    const gain = calculatePuzzleEloChange(400, 500, true);
    assert.ok(gain > 400, 'Gain when winning against higher rated puzzle');

    const loss = calculatePuzzleEloChange(400, 400, false);
    assert.ok(loss < 400, 'Loss when failing against equal rated puzzle');
    assert.ok(loss >= 100, 'Floor of 100 is strictly respected');

    // Failing against an equal/lower puzzle near the floor clamps to 100
    const clampedLoss = calculatePuzzleEloChange(105, 100, false);
    assert.strictEqual(clampedLoss, 100, 'Rating cannot drop below 100 floor');
  });
});
