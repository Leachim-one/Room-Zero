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
} from '../src/services/chessLearn.service.js';

describe('Chess Lab - Puzzle Advancement & Idempotency Engine', () => {
  let testUser;
  let testUserId;

  before(async () => {
    await mongoose.connect(env.MONGODB_URI);

    // Clean up or create test user
    await User.deleteMany({ email: 'puzzle_adv_test@example.com' });
    testUser = await User.create({
      name: 'Puzzle Adv Tester',
      username: 'puzzle_adv_tester',
      email: 'puzzle_adv_test@example.com',
      password: 'Password123!',
    });
    testUserId = testUser._id;

    // Reset profile and attempts for testUser
    await ChessProfile.deleteMany({ userId: testUserId });
    await ChessPuzzleAttempt.deleteMany({ userId: testUserId });

    await ChessProfile.create({
      userId: testUserId,
      puzzleRating: 800,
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

  it('1. getAdaptivePuzzle strictly excludes current puzzle and clientExcludes', async () => {
    const puzzle1 = await getAdaptivePuzzle(testUserId, []);
    assert.ok(puzzle1.puzzleId, 'Returns a valid puzzle');

    // Request next puzzle while excluding puzzle1
    const puzzle2 = await getAdaptivePuzzle(testUserId, [puzzle1.puzzleId]);
    assert.ok(puzzle2.puzzleId, 'Returns a second puzzle');
    assert.notEqual(
      puzzle2.puzzleId,
      puzzle1.puzzleId,
      'Next puzzle must not match the excluded current puzzle'
    );

    // Request third puzzle while excluding both puzzle1 and puzzle2
    const puzzle3 = await getAdaptivePuzzle(testUserId, [
      puzzle2.puzzleId,
      puzzle1.puzzleId,
    ]);
    assert.notEqual(
      puzzle3.puzzleId,
      puzzle1.puzzleId,
      'Third puzzle must not match puzzle1'
    );
    assert.notEqual(
      puzzle3.puzzleId,
      puzzle2.puzzleId,
      'Third puzzle must not match puzzle2'
    );
  });

  it('2. submitPuzzleAttempt logs attempt and updates profile rating and counts', async () => {
    const puzzle = await getAdaptivePuzzle(testUserId, []);
    const attemptId = `attempt_test_${Date.now()}_1`;

    const result = await submitPuzzleAttempt({
      userId: testUserId,
      puzzleId: puzzle.puzzleId,
      solved: true,
      timeSpentMs: 5000,
      attemptId,
    });

    assert.equal(result.solved, true);
    assert.ok(result.ratingChange > 0, 'Solving increases rating');
    assert.equal(result.puzzlesAttempted, 1);
    assert.equal(result.puzzlesSolved, 1);

    const saved = await ChessPuzzleAttempt.findOne({ userId: testUserId, attemptId });
    assert.ok(saved, 'Attempt document saved in MongoDB with attemptId');
    assert.equal(saved.attemptId, attemptId);
  });

  it('3. submitPuzzleAttempt is strictly idempotent on duplicate attemptId', async () => {
    const puzzle = await getAdaptivePuzzle(testUserId, []);
    const attemptId = `attempt_duplicate_check_${Date.now()}`;

    // First submission
    const res1 = await submitPuzzleAttempt({
      userId: testUserId,
      puzzleId: puzzle.puzzleId,
      solved: true,
      timeSpentMs: 4000,
      attemptId,
    });

    const ratingAfterRes1 = res1.newPuzzleRating;
    const attemptedCountAfterRes1 = res1.puzzlesAttempted;
    const solvedCountAfterRes1 = res1.puzzlesSolved;

    // Second submission with exact same attemptId (simulating rapid double-click or network retry)
    const res2 = await submitPuzzleAttempt({
      userId: testUserId,
      puzzleId: puzzle.puzzleId,
      solved: true,
      timeSpentMs: 4000,
      attemptId,
    });

    assert.equal(res2.isDuplicate, true, 'Returns isDuplicate flag');
    assert.equal(res2.newPuzzleRating, ratingAfterRes1, 'Rating must NOT change on duplicate');
    assert.equal(res2.puzzlesAttempted, attemptedCountAfterRes1, 'Attempt count must NOT increment on duplicate');
    assert.equal(res2.puzzlesSolved, solvedCountAfterRes1, 'Solved count must NOT increment on duplicate');

    // Verify only ONE document exists in MongoDB with this attemptId
    const count = await ChessPuzzleAttempt.countDocuments({ userId: testUserId, attemptId });
    assert.equal(count, 1, 'MongoDB contains exactly 1 attempt document for this attemptId');
  });

  it('4. Failed attempts schedule nextReviewAt at least 1 day in the future', async () => {
    const puzzle = await getAdaptivePuzzle(testUserId, []);
    const attemptId = `attempt_fail_check_${Date.now()}`;

    const res = await submitPuzzleAttempt({
      userId: testUserId,
      puzzleId: puzzle.puzzleId,
      solved: false,
      timeSpentMs: 12000,
      attemptId,
    });

    assert.equal(res.solved, false);
    assert.ok(res.nextReviewAt instanceof Date || typeof res.nextReviewAt === 'string');

    const reviewDate = new Date(res.nextReviewAt);
    const now = new Date();
    const diffHours = (reviewDate.getTime() - now.getTime()) / (1000 * 60 * 60);

    assert.ok(diffHours >= 20, `nextReviewAt is at least 20 hours ahead (actual: ${diffHours.toFixed(1)}h)`);

    // Next puzzle call must NOT immediately return this failed puzzle
    const nextP = await getAdaptivePuzzle(testUserId, [puzzle.puzzleId]);
    assert.notEqual(nextP.puzzleId, puzzle.puzzleId, 'Failed puzzle is NOT served immediately next');
  });

  it('5. Small pool fallback never returns current puzzle even under heavy exclusions', async () => {
    const allPuzzles = await ChessPuzzle.find().select('puzzleId');
    const allIds = allPuzzles.map((p) => p.puzzleId);

    // Pass ALL puzzle IDs except 1, with the current puzzle at index 0
    const currentId = allIds[0];
    const clientExcludes = [currentId, ...allIds.slice(2)]; // leaves allIds[1] available

    const nextP = await getAdaptivePuzzle(testUserId, clientExcludes);
    assert.ok(nextP.puzzleId);
    assert.notEqual(nextP.puzzleId, currentId, 'Never returns currentId even under heavy exclusions');

    // What if ALL IDs are excluded?
    const nextPAllExcluded = await getAdaptivePuzzle(testUserId, allIds);
    assert.ok(nextPAllExcluded.puzzleId);
    // Relaxed fallback must not return current puzzle (allIds[0])
    assert.notEqual(
      nextPAllExcluded.puzzleId,
      allIds[0],
      'Under 100% pool exclusion, fallback relaxes older puzzles but strictly avoids allIds[0]'
    );
  });
});
