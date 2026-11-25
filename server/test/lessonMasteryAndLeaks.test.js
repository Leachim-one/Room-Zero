import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';

import { User } from '../src/models/User.js';
import { ChessProfile } from '../src/models/ChessProfile.js';
import {
  getCurriculumLessons,
  recordLessonCompletion,
  getRecommendedLessons,
} from '../src/services/chessLearn.service.js';
import { getTraineeLeaksProfile } from '../src/services/chessAnalysis.service.js';

describe('CH-7: Lesson Mastery & Curriculum Integration', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    testUser = await User.create({
      name: 'CH7 Mastery Learner',
      email: `ch7_mastery_${Date.now()}@roomzero.io`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });
  });

  after(async () => {
    if (testUser) {
      await User.deleteOne({ _id: testUser._id });
      await ChessProfile.deleteOne({ userId: testUser._id });
    }
    await mongoose.disconnect();
  });

  test('1. Dynamic lesson recommendations map directly to player game leaks and puzzle themes', () => {
    // A: New trainee without leaks gets foundational recommendations
    const emptyProfile = { leaks: {}, weakThemes: {} };
    const defaultRecs = getRecommendedLessons(emptyProfile);
    assert.strictEqual(defaultRecs.length, 3);
    assert.ok(defaultRecs.some((r) => r.lessonId === 'opening_the_golden_rules'));
    assert.ok(defaultRecs.some((r) => r.lessonId === 'piece_relative_values'));

    // B: Trainee with missed_fork_or_pin gets tactical fork and pin lessons recommended
    const leakingProfile = {
      leaks: new Map([
        ['missed_fork_or_pin', 5],
        ['missed_mate', 2],
      ]),
      weakThemes: new Map(),
    };
    const targetedRecs = getRecommendedLessons(leakingProfile);
    assert.strictEqual(targetedRecs.length, 3);
    assert.strictEqual(targetedRecs[0].lessonId, 'tactics_knight_fork');
    assert.ok(targetedRecs[0].reason.includes('5 mistakes'));
    assert.strictEqual(targetedRecs[1].lessonId, 'tactics_absolute_pin');
    assert.strictEqual(targetedRecs[2].lessonId, 'mate_queen_helper');
  });

  test('2. Two-Stage Mastery Gate: Solving board alone awards boardSolved but NOT mastery', async () => {
    const lessonId = 'rules_board_geometry';

    // Solve board challenge only
    const res = await recordLessonCompletion(testUser._id, lessonId, { step: 'board' });
    assert.strictEqual(res.boardSolved, true);
    assert.strictEqual(res.quizPassed, false);
    assert.strictEqual(res.mastered, false);
    assert.strictEqual(res.completed, true);

    const curriculum = await getCurriculumLessons(testUser._id);
    assert.strictEqual(curriculum.masteredLessonsCount, 0);
    assert.strictEqual(curriculum.completedLessonsCount, 1);

    const mod1 = curriculum.modules.find((m) => m.key === 'rules_and_notation');
    const lesson = mod1.lessons.find((l) => l.id === lessonId);
    assert.strictEqual(lesson.boardSolved, true);
    assert.strictEqual(lesson.quizPassed, false);
    assert.strictEqual(lesson.isMastered, false);
  });

  test('3. Incorrect quiz attempt does NOT award quizPassed or mastery', async () => {
    const lessonId = 'rules_board_geometry';

    // Submit wrong quiz answer (0 instead of 1)
    const res = await recordLessonCompletion(testUser._id, lessonId, {
      step: 'quiz',
      quizAnswerIndex: 0,
    });
    assert.strictEqual(res.boardSolved, true);
    assert.strictEqual(res.quizPassed, false);
    assert.strictEqual(res.mastered, false);

    const profile = await ChessProfile.findOne({ userId: testUser._id });
    assert.strictEqual(profile.masteredLessons.includes(lessonId), false);
  });

  test('4. Correct quiz answer completes two-stage gate and awards TRUE Mastery', async () => {
    const lessonId = 'rules_board_geometry';

    // Submit correct quiz answer (option 1: h1)
    const res = await recordLessonCompletion(testUser._id, lessonId, {
      step: 'quiz',
      quizAnswerIndex: 1,
    });
    assert.strictEqual(res.boardSolved, true);
    assert.strictEqual(res.quizPassed, true);
    assert.strictEqual(res.mastered, true);
    assert.strictEqual(res.totalMastered, 1);

    const curriculum = await getCurriculumLessons(testUser._id);
    assert.strictEqual(curriculum.masteredLessonsCount, 1);
    assert.strictEqual(curriculum.totalLessons, 43);

    const mod1 = curriculum.modules.find((m) => m.key === 'rules_and_notation');
    const lesson = mod1.lessons.find((l) => l.id === lessonId);
    assert.strictEqual(lesson.isMastered, true);
    assert.strictEqual(lesson.boardSolved, true);
    assert.strictEqual(lesson.quizPassed, true);
  });

  test('5. Your Leaks endpoint surfaces recommendedLessonId and recommendedLessonTitle', async () => {
    // Seed leak onto profile
    await ChessProfile.updateOne(
      { userId: testUser._id },
      { $set: { 'leaks.missed_fork_or_pin': 3, 'leaks.hung_piece': 1 } }
    );

    const leaksProfile = await getTraineeLeaksProfile(testUser._id);
    assert.ok(leaksProfile.top3.length >= 2);

    const topLeak = leaksProfile.top3[0];
    assert.strictEqual(topLeak.key, 'missed_fork_or_pin');
    assert.strictEqual(topLeak.recommendedLessonId, 'tactics_knight_fork');
    assert.strictEqual(topLeak.recommendedLessonTitle, 'The Royal Knight Fork');

    const secondLeak = leaksProfile.top3[1];
    assert.strictEqual(secondLeak.key, 'hung_piece');
    assert.strictEqual(secondLeak.recommendedLessonId, 'piece_relative_values');
  });
});
