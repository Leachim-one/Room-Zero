import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseEntry,
  normalizeNoteKey,
  DEFAULT_TAXONOMY_CATEGORIES,
  formatCurrencyAmount,
  formatTelegramMoney,
  MASKED_AMOUNT_PLACEHOLDER,
  sanitizeMotivationTypography,
  findForbiddenDashes,
  haversineMeters,
  createLiveRouteTracker,
  DEFAULT_TIMEZONE,
  getLocalDateKey,
  getLocalTimeHHMM,
  shiftDateKey,
  isWithinQuietHours,
  formatDurationSec,
  LIGHT_THEME,
  DARK_THEME,
  MIN_TOUCH_TARGET,
  DEFAULT_CHANNEL_PREFS,
  OPENFREEMAP_STYLE_URL,
  getRosaryForDate,
  evaluateRollingChessHabit,
} from '../src/index.js';

describe('@room-zero/shared core package', () => {
  test('Treasury parser detects amount, kind, category, and conflict override cleanly', () => {
    const res = parseEntry('spent 3500 on lunch', { todayKey: '2026-12-08' });
    assert.equal(res.amount, 3500);
    assert.equal(res.kind, 'expense');
    assert.equal(normalizeNoteKey('Lunch Today!'), 'lunch');

    const inc = parseEntry('+250000 salary', {
      selectedType: 'expense',
      userSelectedType: true,
      todayKey: '2026-12-08',
    });
    assert.equal(inc.kind, 'income');
    assert.ok(inc.conflict);
  });

  test('Treasury money formatter formats NGN/XOF and enforces Mask Mode', () => {
    assert.equal(formatCurrencyAmount(45000, { currency: 'NGN' }), '₦45,000');
    assert.equal(formatTelegramMoney(45000, { masked: true }), MASKED_AMOUNT_PLACEHOLDER);
    assert.ok(DEFAULT_TAXONOMY_CATEGORIES.length > 5);
  });

  test('Typography sanitizer removes em/en/spaced dashes while keeping hyphenated words', () => {
    const cleaned = sanitizeMotivationTypography('Stay sharp — keep push-ups steady - 20–30 minutes');
    assert.equal(findForbiddenDashes(cleaned).length, 0);
    assert.ok(cleaned.includes('push-ups'));
    assert.ok(cleaned.includes('20 to 30 minutes'));
  });

  test('Cardio liveRouteCore tracks distance and filters high-accuracy spikes', () => {
    const d = haversineMeters({ lat: 6.435, lng: 3.448 }, { lat: 6.444, lng: 3.448 });
    assert.ok(d > 950 && d < 1050);

    const tracker = createLiveRouteTracker({ targetDistanceMeters: 1000 });
    tracker.pushPoint({ lat: 6.435, lng: 3.448, accuracy: 6, timestamp: 1700000000000 });
    const bad = tracker.pushPoint({ lat: 6.5, lng: 3.5, accuracy: 60, timestamp: 1700000005000 });
    assert.equal(bad.accepted, false);
  });

  test('Clock helpers anchor to Africa/Porto-Novo UTC+1 cleanly', () => {
    assert.equal(DEFAULT_TIMEZONE, 'Africa/Porto-Novo');
    // 23:30 UTC is 00:30 next day in Africa/Porto-Novo (UTC+1)
    const instant = new Date('2026-12-08T23:30:00Z');
    assert.equal(getLocalDateKey(instant, 'Africa/Porto-Novo'), '2026-12-09');
    assert.equal(getLocalTimeHHMM(instant, 'Africa/Porto-Novo'), '00:30');
    assert.equal(shiftDateKey('2026-12-08', 2), '2026-12-10');
    assert.equal(isWithinQuietHours('23:15', '22:00', '06:30'), true);
    assert.equal(isWithinQuietHours('12:00', '22:00', '06:30'), false);
    assert.equal(formatDurationSec(3665), '1:01:05');
  });

  test('Theme tokens & API constants preserve design system parity', () => {
    assert.equal(LIGHT_THEME.bgCanvas, '#F7F5F0');
    assert.equal(DARK_THEME.bgCanvas, '#121110');
    assert.equal(MIN_TOUCH_TARGET, 44);
    assert.equal(DEFAULT_CHANNEL_PREFS.training, 'both');
    assert.equal(DEFAULT_CHANNEL_PREFS.chess, 'telegram');
    assert.ok(OPENFREEMAP_STYLE_URL.startsWith('https://'));
  });

  test('Rosary mystery schedule and Chess 7d/5d habit helpers calculate accurately', () => {
    // 2026-12-08 is Tuesday -> Sorrowful Mysteries
    const rosary = getRosaryForDate('2026-12-08');
    assert.equal(rosary.setName, 'Sorrowful');
    assert.equal(rosary.mysteries.length, 5);

    const habit = evaluateRollingChessHabit(
      ['2026-12-02', '2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08'],
      '2026-12-08',
      5
    );
    assert.equal(habit.playedCount, 5);
    assert.equal(habit.compliant, true);
    assert.equal(habit.todayPlayed, true);
    assert.equal(habit.missingDays, 0);
  });
});
