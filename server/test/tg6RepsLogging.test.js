import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateLoggedSetInput,
  normalizeSessionExertionPayload,
} from '../src/utils/exertionMigration.js';

test('TG6-01: Target 15 with logged 17 preserves independent targetReps=15 and actualReps=17 without clamping', () => {
  const check = validateLoggedSetInput(17);
  assert.equal(check.valid, true);
  assert.equal(check.value, 17);

  const normalized = normalizeSessionExertionPayload({
    durationMin: 25,
    overallRPE: 7,
    exercises: [
      {
        exerciseKey: 'standard_pushup',
        name: 'Standard Push-Up',
        muscleGroup: 'chest',
        isIsometric: false,
        sets: [
          {
            setNumber: 1,
            targetReps: 15,
            actualReps: 17,
            completed: true,
          },
        ],
      },
    ],
  });

  const savedSet = normalized.exercises[0].sets[0];
  assert.equal(savedSet.targetReps, 15);
  assert.equal(savedSet.actualReps, 17);
});

test('TG6-02: Zero reps (0) and zero holdSec (0) are valid integer inputs', () => {
  assert.deepEqual(validateLoggedSetInput(0), { valid: true, value: 0, error: null });
  assert.deepEqual(validateLoggedSetInput('0'), { valid: true, value: 0, error: null });

  const normalized = normalizeSessionExertionPayload({
    exercises: [
      {
        exerciseKey: 'plank_hold',
        isIsometric: true,
        sets: [{ setNumber: 1, targetHoldSec: 45, actualHoldSec: 0, completed: true }],
      },
    ],
  });
  assert.equal(normalized.exercises[0].sets[0].targetHoldSec, 45);
  assert.equal(normalized.exercises[0].sets[0].actualHoldSec, 0);
});

test('TG6-03: Negative numbers, NaN, empty strings, and non-integers are rejected', () => {
  assert.equal(validateLoggedSetInput(-1).valid, false);
  assert.equal(validateLoggedSetInput(-15).valid, false);
  assert.equal(validateLoggedSetInput(NaN).valid, false);
  assert.equal(validateLoggedSetInput(12.5).valid, false);
  assert.equal(validateLoggedSetInput('12.5').valid, false);
  assert.equal(validateLoggedSetInput('').valid, false);
  assert.equal(validateLoggedSetInput('abc').valid, false);
});
