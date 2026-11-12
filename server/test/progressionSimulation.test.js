import { test, describe } from 'node:test';
import assert from 'node:assert';
import { ProgressionEngine } from '../src/services/progressionEngine.service.js';
import { MOVEMENT_LADDERS } from '../src/config/movementLadders.js';

describe('Adaptive Progressive Calisthenics Engine (6-Month Simulation)', () => {
  test('simulates 6 months of novice horizontal push progression from Wall Push-Up to Standard/Diamond Push-Up', () => {
    let currentLevel = 1;
    let exerciseKey = 'wall_pushup';
    let prescriptionReps = 8;
    let totalXp = 0;
    let struggleCount = 0;
    let masteryStreak = 0;
    const patternLevels = { horizontal_push: 1 };

    const initialProfile = ProgressionEngine.computeProfileRating(patternLevels, totalXp);
    assert.strictEqual(initialProfile.overallLevel, 1);
    assert.strictEqual(initialProfile.tier, 'Novice Initiate');
    assert.ok(initialProfile.rating >= 800 && initialProfile.rating <= 950);

    const sessionLog = [];

    // Simulate 40 structured training sessions
    for (let session = 1; session <= 40; session++) {
      // Simulate user sets: 3 sets
      let userReps = prescriptionReps;
      let userRpe = 7.0;

      // In sessions 18-19, simulate a fatigue plateau to test the deload engine
      if (session === 18 || session === 19) {
        userReps = prescriptionReps - 2; // failed reps
        userRpe = 9.5;
      }

      const completedSets = [
        { setNumber: 1, reps: userReps, rpe: userRpe },
        { setNumber: 2, reps: userReps, rpe: userRpe },
        { setNumber: 3, reps: userReps, rpe: userRpe },
      ];

      const outcome = ProgressionEngine.evaluateExerciseSession({
        exerciseKey,
        currentLevel,
        currentPrescriptionReps: prescriptionReps,
        completedSets,
        sessionRpe: userRpe,
        struggleHistoryCount: struggleCount,
        masteryStreakCount: masteryStreak,
      });

      totalXp += outcome.earnedXp;
      prescriptionReps = outcome.nextPrescriptionReps;
      struggleCount = outcome.struggleHistoryCount || 0;
      masteryStreak = outcome.masteryStreakCount || 0;

      if (outcome.action === 'PROMOTE') {
        currentLevel = outcome.nextLevel;
        exerciseKey = outcome.nextExercise;
        patternLevels.horizontal_push = currentLevel;
      }

      sessionLog.push({
        session,
        action: outcome.action,
        exercise: exerciseKey,
        level: currentLevel,
        reps: prescriptionReps,
        totalXp,
      });
    }

    // Verify progression outcomes
    // 1. User must have graduated past Wall Push-Up (Level 1)
    assert.ok(currentLevel >= 4, `Expected level >= 4 (Standard Push-Up), got Level ${currentLevel}`);
    
    // 2. Deload must have triggered during the fatigue spike at sessions 18-19
    const deloadTriggered = sessionLog.some((s) => s.action === 'DELOAD');
    assert.ok(deloadTriggered, 'Expected automatic deload to trigger after 2 high-fatigue sessions');

    // 3. User rating must have advanced significantly
    const finalProfile = ProgressionEngine.computeProfileRating(patternLevels, totalXp);
    assert.ok(finalProfile.rating > initialProfile.rating, 'Rating should have increased with XP and rung mastery');
    assert.ok(finalProfile.overallLevel >= 3, `Expected tier level >= 3, got ${finalProfile.overallLevel}`);
    assert.ok(finalProfile.totalXp > 800, `Expected accumulated XP > 800, got ${finalProfile.totalXp}`);
  });

  test('validates all 7 movement ladders are defined with monotonically increasing levels and valid keys', () => {
    const patterns = Object.keys(MOVEMENT_LADDERS);
    assert.strictEqual(patterns.length, 7);

    for (const pId of patterns) {
      const ladder = MOVEMENT_LADDERS[pId];
      assert.ok(ladder.rungs.length >= 3, `${pId} should have at least 3 rungs`);
      for (let i = 0; i < ladder.rungs.length; i++) {
        const rung = ladder.rungs[i];
        assert.strictEqual(rung.level, i + 1, `${pId} rung levels must be strictly 1..N`);
        assert.ok(rung.exerciseKey, `${pId} rung ${rung.level} missing exerciseKey`);
        assert.ok(rung.name, `${pId} rung ${rung.level} missing name`);
        if (!rung.isIsometric) {
          assert.ok(rung.masteryReps > rung.entryReps, `${pId} rung ${rung.level} masteryReps must exceed entryReps`);
        } else {
          assert.ok(rung.masteryHoldSec > rung.entryHoldSec, `${pId} isometric rung ${rung.level} masteryHoldSec must exceed entryHoldSec`);
        }
      }
    }
  });
});
