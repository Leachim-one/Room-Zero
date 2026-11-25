import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  calculatePressureIndex,
  calculateTimePressure,
} from '../src/services/adaptiveEngine.js';
import { getRequiredUnlockDay } from '../src/middleware/requireUnlocked.middleware.js';

describe('Room Zero - Statistics & Cognitive Pressure Index', () => {
  test('calculates Pressure Index as sum of all track levels plus CS daily quota', () => {
    // Trainee track state snapshot
    const trackLevels = {
      cs: 3,
      maths: 5,
      french_spelling: 4,
      french_writing: 2,
    };
    const csQuota = 4;

    // Sum of levels = 3 + 5 + 4 + 2 = 14. Quota = 4. Pressure Index = 18.
    const pressureIndex = calculatePressureIndex(trackLevels, csQuota);
    assert.strictEqual(pressureIndex, 18);
  });

  test('calculates Pressure Index with default initial values (Level 1s + Quota 2)', () => {
    const initialLevels = {
      cs: 1,
      maths: 1,
      french_spelling: 2, // Spelling starting level is 2
      french_writing: 1,
    };
    const initialQuota = 2;

    // 1 + 1 + 2 + 1 + 2 = 7
    const pressureIndex = calculatePressureIndex(initialLevels, initialQuota);
    assert.strictEqual(pressureIndex, 7);
  });

  test('calculates Time Pressure % accurately across time scale boundaries', () => {
    // Normal baseline ts = 1.0 -> 100%
    assert.strictEqual(calculateTimePressure(1.0), 100);

    // Tightened time scale ts = 0.8 -> 125%
    assert.strictEqual(calculateTimePressure(0.8), 125);

    // Maximum cognitive pressure ts = 0.5 -> 200%
    assert.strictEqual(calculateTimePressure(0.5), 200);

    // Relaxed time scale ts = 1.2 -> 83.3%
    assert.strictEqual(calculateTimePressure(1.2), 83.3);
  });

  test('verifies unlock schedule days for all self-logged checklist tracks', () => {
    assert.strictEqual(getRequiredUnlockDay('bodyweight'), 1);
    assert.strictEqual(getRequiredUnlockDay('chess'), 8);
    assert.strictEqual(getRequiredUnlockDay('biology'), 15);
  });

  test('calculates Pressure Index defensively with undefined/null/empty tracks', () => {
    assert.strictEqual(calculatePressureIndex(null, null), 2);
    assert.strictEqual(calculatePressureIndex({}, undefined), 2);
    assert.strictEqual(calculatePressureIndex({ cs: undefined, maths: null }, 3), 5);
  });
});
