import {
  parseEntry,
  formatCurrencyAmount,
  formatTelegramMoney,
  MASKED_AMOUNT_PLACEHOLDER,
  haversineMeters,
  getLocalDateKey,
  sanitizeMotivationTypography,
  findForbiddenDashes,
} from '@room-zero/shared';

describe('Mobile integration with @room-zero/shared', () => {
  test('parses Treasury entries and applies Mask Mode cleanly', () => {
    const parsed = parseEntry('+125000 client retainer', { todayKey: '2026-12-08' });
    expect(parsed.kind).toBe('income');
    expect(parsed.amount).toBe(125000);
    expect(formatCurrencyAmount(125000, { currency: 'NGN' })).toBe('₦125,000');
    expect(formatTelegramMoney(125000, { masked: true })).toBe(MASKED_AMOUNT_PLACEHOLDER);
  });

  test('computes GPS distance and Africa/Porto-Novo local date key', () => {
    const meters = haversineMeters({ lat: 6.435, lng: 3.448 }, { lat: 6.444, lng: 3.448 });
    expect(meters).toBeGreaterThan(950);
    expect(meters).toBeLessThan(1050);

    const lateUtc = new Date('2026-12-08T23:30:00Z');
    expect(getLocalDateKey(lateUtc, 'Africa/Porto-Novo')).toBe('2026-12-09');
  });

  test('sanitizes typography without losing legitimate hyphenated words', () => {
    const cleaned = sanitizeMotivationTypography('Push-ups — stay locked in - 10–15 reps');
    expect(findForbiddenDashes(cleaned)).toHaveLength(0);
    expect(cleaned).toContain('Push-ups');
  });
});
