import { shiftDateKey } from '../time/clock.js';

/**
 * Evaluates rolling 7-day distinct-local-date Chess habit compliance (default 5 days out of 7).
 */
export function evaluateRollingChessHabit(
  playedLocalDates = [],
  todayLocalDate = '',
  requiredDistinctDays = 5
) {
  const requiredDays = Math.max(1, Number(requiredDistinctDays || 5));
  const playedSet = new Set(
    (Array.isArray(playedLocalDates) ? playedLocalDates : [])
      .map((d) => String(d || '').trim())
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
  );

  const window = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(todayLocalDate)) {
    for (let offset = -6; offset <= 0; offset += 1) {
      const dateKey = shiftDateKey(todayLocalDate, offset);
      window.push({
        dateKey,
        played: playedSet.has(dateKey),
      });
    }
  }

  const playedCount = window.filter((d) => d.played).length;
  const todayPlayed = /^\d{4}-\d{2}-\d{2}$/.test(todayLocalDate)
    ? playedSet.has(todayLocalDate)
    : false;
  const compliant = playedCount >= requiredDays;
  const missingDays = Math.max(0, requiredDays - playedCount);

  return {
    todayLocalDate,
    playedCount,
    requiredDays,
    compliant,
    todayPlayed,
    missingDays,
    window,
  };
}
