import test from 'node:test';
import assert from 'node:assert/strict';

import { computeExercisePrescription } from '../src/services/bodyForgeCoach.service.js';
import { computeLiveSetCoachFeedback } from '../../client/src/services/bodyForgeCoachClient.js';

const NOW = new Date('2026-11-16T12:00:00Z');
const daysAgo = (d) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000).toISOString();

function makeSession({ key = 'standard_pushup', swappedFrom = null, target = 15, actual = 15, rpe = 7, dAgo = 1 }) {
  return {
    status: 'completed',
    completedAt: daysAgo(dAgo),
    overallRPE: rpe,
    exercises: [
      {
        exerciseKey: key,
        swappedFrom,
        exerciseEffort: rpe,
        sets: [
          { setNumber: 1, targetReps: target, actualReps: actual, completed: true },
          { setNumber: 2, targetReps: target, actualReps: actual, completed: true },
        ],
      },
    ],
  };
}

test('TG7-01: Single high session (17 vs 15 once) holds target steady at 15', () => {
  const res = computeExercisePrescription({
    exerciseKey: 'standard_pushup',
    baseTargetReps: 15,
    recentSessions: [makeSession({ target: 15, actual: 17, dAgo: 1 })],
    now: NOW,
  });
  assert.equal(res.targetReps, 15);
  assert.equal(res.status, 'building_consistency');
  assert.match(res.why, /17/);
  assert.match(res.why, /15/);
});

test('TG7-02: 3 consecutive surplus sessions (17 vs 15) progresses target to 17 with plain-language why', () => {
  const res = computeExercisePrescription({
    exerciseKey: 'standard_pushup',
    baseTargetReps: 15,
    recentSessions: [
      makeSession({ target: 15, actual: 17, dAgo: 1 }),
      makeSession({ target: 15, actual: 17, dAgo: 3 }),
      makeSession({ target: 15, actual: 17, dAgo: 5 }),
    ],
    now: NOW,
  });
  assert.equal(res.targetReps, 17);
  assert.equal(res.status, 'progressed');
  assert.equal(
    res.why,
    'You did 17 vs a target of 15 for 3 sessions, so the next target is 17.'
  );
});

test('TG7-03: 2 consecutive misses or high RPE reduces target cleanly', () => {
  const res = computeExercisePrescription({
    exerciseKey: 'standard_pushup',
    baseTargetReps: 15,
    recentSessions: [
      makeSession({ target: 15, actual: 11, rpe: 8, dAgo: 1 }),
      makeSession({ target: 15, actual: 10, rpe: 8, dAgo: 3 }),
    ],
    now: NOW,
  });
  assert.equal(res.targetReps, 13);
  assert.equal(res.status, 'adjusted_down');
  assert.match(res.why, /13/);
});

test('TG7-04: Training gap >= 7 days deloads target by ~15%', () => {
  const res = computeExercisePrescription({
    exerciseKey: 'standard_pushup',
    baseTargetReps: 20,
    recentSessions: [makeSession({ target: 20, actual: 20, dAgo: 10 })],
    now: NOW,
  });
  assert.equal(res.targetReps, 17);
  assert.equal(res.status, 'deload_gap');
  assert.match(res.why, /10 days/);
});

test('TG7-05: 3 identical sessions at target without surplus triggers plateau_breaker cue', () => {
  const res = computeExercisePrescription({
    exerciseKey: 'standard_pushup',
    baseTargetReps: 15,
    recentSessions: [
      makeSession({ target: 15, actual: 15, dAgo: 1 }),
      makeSession({ target: 15, actual: 15, dAgo: 3 }),
      makeSession({ target: 15, actual: 15, dAgo: 5 }),
    ],
    now: NOW,
  });
  assert.equal(res.targetReps, 15);
  assert.equal(res.status, 'plateau_breaker');
  assert.match(res.why, /plateau/i);
});

test('TG7-06: Swapped exercise (swappedFrom) counts as completed adherence, never a miss', () => {
  const res = computeExercisePrescription({
    exerciseKey: 'standard_pushup',
    baseTargetReps: 15,
    recentSessions: [
      makeSession({ key: 'incline_pushup', swappedFrom: 'standard_pushup', target: 15, actual: 15, dAgo: 1 }),
      makeSession({ key: 'standard_pushup', target: 15, actual: 15, dAgo: 3 }),
    ],
    now: NOW,
  });
  assert.equal(res.status, 'progressed');
  assert.equal(res.targetReps, 16);
  assert.match(res.why, /swap/i);

  const feedback = computeLiveSetCoachFeedback({
    setNumber: 1,
    totalSets: 3,
    targetVal: 15,
    actualVal: 17,
    isHold: false,
  });
  assert.match(feedback, /\+2 above target 15/);
});
