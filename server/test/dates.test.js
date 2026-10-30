import { test, describe } from 'node:test';
import assert from 'node:assert';
import { getTodayDateString, calculateTraineeDay } from '../src/utils/dates.js';

describe('Dates & Timezone Utility', () => {
  test('returns a valid YYYY-MM-DD date string for Lagos timezone', () => {
    const today = getTodayDateString('Africa/Lagos');
    assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  });

  test('calculates trainee day correctly for current day (Day 1)', () => {
    const now = new Date();
    const day = calculateTraineeDay(now, 'Africa/Lagos');
    assert.strictEqual(day, 1);
  });

  test('calculates trainee day correctly for signup in the past', () => {
    const past = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000); // 3 days ago
    const day = calculateTraineeDay(past, 'Africa/Lagos');
    assert.strictEqual(day, 4);
  });
});
