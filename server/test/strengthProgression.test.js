import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyExerciseTrajectory,
  evaluateCardioRecoveryAdvisory,
  evaluateWorkoutAdaptation,
} from '../src/services/bodyweight.service.js';

const makeSession = ({ date, key, name, muscleGroup = 'chest', repsPerSet = 10, sets = 3, rpe = 7 }) => ({
  date,
  completedAt: new Date(`${date}T12:00:00Z`),
  muscleGroup,
  overallRPE: rpe,
  exercises: [
    {
      exerciseKey: key,
      name,
      muscleGroup,
      sets: Array.from({ length: sets }, (_, i) => ({
        setNumber: i + 1,
        targetReps: repsPerSet,
        actualReps: repsPerSet,
        targetHoldSec: 0,
        actualHoldSec: 0,
        completed: true,
      })),
    },
  ],
});

test('classifyExerciseTrajectory distinguishes GAIN, PLATEAU, LOSS, and BASELINE cleanly', () => {
  // Single exposure -> BASELINE
  const baseline = classifyExerciseTrajectory([
    makeSession({ date: '2026-11-01', key: 'pushups', name: 'Push-Ups', repsPerSet: 10 }),
  ]);
  assert.equal(baseline.overallStatus, 'BASELINE');
  assert.equal(baseline.exercises[0].status, 'BASELINE');

  // Clear +33% increase -> GAIN
  const gain = classifyExerciseTrajectory([
    makeSession({ date: '2026-11-01', key: 'pushups', name: 'Push-Ups', repsPerSet: 10 }),
    makeSession({ date: '2026-11-04', key: 'pushups', name: 'Push-Ups', repsPerSet: 10 }),
    makeSession({ date: '2026-11-07', key: 'pushups', name: 'Push-Ups', repsPerSet: 14 }),
  ]);
  assert.equal(gain.overallStatus, 'GAIN');
  assert.equal(gain.exercises[0].status, 'GAIN');
  assert.ok(gain.exercises[0].pctDelta >= 30);

  // Flat output across 3 sessions -> PLATEAU
  const plateau = classifyExerciseTrajectory([
    makeSession({ date: '2026-11-01', key: 'rows', name: 'Inverted Rows', muscleGroup: 'back', repsPerSet: 10 }),
    makeSession({ date: '2026-11-04', key: 'rows', name: 'Inverted Rows', muscleGroup: 'back', repsPerSet: 10 }),
    makeSession({ date: '2026-11-07', key: 'rows', name: 'Inverted Rows', muscleGroup: 'back', repsPerSet: 10 }),
  ]);
  assert.equal(plateau.overallStatus, 'PLATEAU');
  assert.equal(plateau.exercises[0].status, 'PLATEAU');

  // Output dropped by 25% -> LOSS
  const loss = classifyExerciseTrajectory([
    makeSession({ date: '2026-11-01', key: 'squats', name: 'Split Squats', muscleGroup: 'legs', repsPerSet: 12 }),
    makeSession({ date: '2026-11-04', key: 'squats', name: 'Split Squats', muscleGroup: 'legs', repsPerSet: 12 }),
    makeSession({ date: '2026-11-07', key: 'squats', name: 'Split Squats', muscleGroup: 'legs', repsPerSet: 8 }),
  ]);
  assert.equal(loss.overallStatus, 'LOSS');
  assert.equal(loss.exercises[0].status, 'LOSS');
  assert.ok(loss.exercises[0].pctDelta <= -8);
});

test('evaluateCardioRecoveryAdvisory flags recent 24h and weekly high outdoor mileage cleanly', () => {
  const nowMs = Date.UTC(2026, 10, 15, 12, 0, 0);

  // Light mileage -> cleared
  const clear = evaluateCardioRecoveryAdvisory({
    recentRuns: [{ distanceMeters: 1800, startedAt: new Date(nowMs - 10 * 3600 * 1000) }],
    nowMs,
  });
  assert.equal(clear.needsLowerBodyRecovery, false);
  assert.equal(clear.suggestedVolumeFactor, 1.0);

  // Moderate: 3.5 km inside last 24h -> moderate lower-body recovery advisory
  const moderate = evaluateCardioRecoveryAdvisory({
    recentRuns: [{ distanceMeters: 3500, startedAt: new Date(nowMs - 6 * 3600 * 1000) }],
    nowMs,
  });
  assert.equal(moderate.needsLowerBodyRecovery, true);
  assert.equal(moderate.severity, 'moderate');
  assert.equal(moderate.suggestedVolumeFactor, 0.9);
  assert.ok(moderate.affectedMuscles.includes('legs'));

  // High: 6.0 km inside last 24h -> high recovery advisory (20% leg volume ease)
  const high = evaluateCardioRecoveryAdvisory({
    recentRuns: [{ distanceMeters: 6000, startedAt: new Date(nowMs - 3 * 3600 * 1000) }],
    nowMs,
  });
  assert.equal(high.needsLowerBodyRecovery, true);
  assert.equal(high.severity, 'high');
  assert.equal(high.suggestedVolumeFactor, 0.8);
});

test('evaluateWorkoutAdaptation promotes tier after 3 clean consecutive hits', () => {
  const res = evaluateWorkoutAdaptation({
    currentLevel: 1,
    currentVolumeScale: 1.1,
    consecutiveHits: 2,
    overallRPE: 7,
    allTargetsHit: true,
    sessionsCompleted: 5,
  });
  assert.equal(res.newLevel, 2);
  assert.equal(res.newVolumeScale, 1.0);
  assert.equal(res.consecutiveHits, 0);
});
