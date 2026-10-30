import { test, describe } from 'node:test';
import assert from 'node:assert';
import { calculateQuotaAdaptation } from '../src/services/day.service.js';
import { getUnlockedTracksForDay } from '../src/services/state.service.js';
import { CORE_PATH_ORDER } from '../src/seeds/seedCurriculum.js';

describe('CS Quota & Adaptation Logic', () => {
  test('increments streak when topics done >= quota (streak < 3)', () => {
    const result = calculateQuotaAdaptation({ done: 2, quota: 2, streak: 0 });
    assert.strictEqual(result.newStreak, 1);
    assert.strictEqual(result.newQuota, 2);
    assert.strictEqual(result.outcome, 'streak-up');
    assert.strictEqual(result.quotaMet, true);
  });

  test('increments quota and resets streak when streak reaches 3', () => {
    const result = calculateQuotaAdaptation({ done: 3, quota: 2, streak: 2 });
    assert.strictEqual(result.newStreak, 0);
    assert.strictEqual(result.newQuota, 3);
    assert.strictEqual(result.outcome, 'quota-up');
    assert.strictEqual(result.quotaMet, true);
  });

  test('reduces quota and resets streak when done < quota / 2', () => {
    // 0 done when quota is 2 (0 < 1)
    const result = calculateQuotaAdaptation({ done: 0, quota: 2, streak: 2 });
    assert.strictEqual(result.newStreak, 0);
    assert.strictEqual(result.newQuota, 1);
    assert.strictEqual(result.outcome, 'quota-down');
    assert.strictEqual(result.quotaMet, false);
  });

  test('does not reduce quota below minimum of 1', () => {
    const result = calculateQuotaAdaptation({ done: 0, quota: 1, streak: 1 });
    assert.strictEqual(result.newStreak, 0);
    assert.strictEqual(result.newQuota, 1);
    assert.strictEqual(result.outcome, 'quota-down');
  });

  test('resets streak to 0 and keeps quota when quota/2 <= done < quota', () => {
    // 1 done when quota is 2 (1 >= 1 and 1 < 2)
    const result = calculateQuotaAdaptation({ done: 1, quota: 2, streak: 2 });
    assert.strictEqual(result.newStreak, 0);
    assert.strictEqual(result.newQuota, 2);
    assert.strictEqual(result.outcome, 'streak-reset');
    assert.strictEqual(result.quotaMet, false);
  });
});

describe('Unlock Schedule Rules', () => {
  test('Day 1 unlocks CS, maths, and bodyweight only', () => {
    const unlocked = getUnlockedTracksForDay(1);
    assert.ok(unlocked.includes('cs'));
    assert.ok(unlocked.includes('maths'));
    assert.ok(unlocked.includes('bodyweight'));
    assert.strictEqual(unlocked.includes('french_spelling'), false);
    assert.strictEqual(unlocked.includes('chess'), false);
  });

  test('Day 4 unlocks french_spelling along with Day 1 tracks', () => {
    const unlocked = getUnlockedTracksForDay(4);
    assert.ok(unlocked.includes('french_spelling'));
    assert.ok(unlocked.includes('cs'));
    assert.strictEqual(unlocked.includes('chess'), false);
  });

  test('Day 8 unlocks chess', () => {
    const unlocked = getUnlockedTracksForDay(8);
    assert.ok(unlocked.includes('chess'));
    assert.strictEqual(unlocked.includes('french_writing'), false);
  });

  test('Day 15 unlocks all tracks including biology', () => {
    const unlocked = getUnlockedTracksForDay(15);
    assert.ok(unlocked.includes('biology'));
    assert.ok(unlocked.includes('french_writing'));
    assert.strictEqual(unlocked.length, 7);
  });
});

describe('Curriculum Core Path Ordering', () => {
  test('respects exact core path sequence as specified', () => {
    const expected = ['l0', 'l8', 'l1', 'l2', 'l3', 'l8b', 'l5', 'l6', 'l9', 'l13'];
    const slice = CORE_PATH_ORDER.slice(0, 10);
    assert.deepStrictEqual(slice, expected);
  });
});
