import { ProgressEvent, PROGRESS_MODULES, PROGRESS_KINDS } from '../models/ProgressEvent.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { getEffectiveDisabledFeatures } from './featureToggleGuard.service.js';
import { getDisabledCalendarModules } from '../config/featureRegistry.js';
import { getUserModuleFlags } from '../modules/navigation/moduleFlags.service.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

/**
 * Formats any valid Date/ISO string into YYYY-MM-DD in the given IANA timezone.
 */
export function toLocalDateString(dateInput = new Date(), timezone = DEFAULT_TZ) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    throw ApiError.badRequest('Invalid event date');
  }

  let tz = timezone || DEFAULT_TZ;
  try {
    // Validate timezone
    new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(date);
  } catch {
    tz = DEFAULT_TZ;
  }

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Returns local HH:mm time string in user timezone.
 */
export function toLocalTimeString(dateInput = new Date(), timezone = DEFAULT_TZ) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '00:00';
  let tz = timezone || DEFAULT_TZ;
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: DEFAULT_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  }
}

/**
 * Parses YYYY-MM-DD as UTC midnight ms for exact integer calendar-day arithmetic.
 */
function dateKeyToDayNumber(dateKey) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

function dayNumberToDateKey(dayNum) {
  return new Date(dayNum * 86400000).toISOString().slice(0, 10);
}

/**
 * Computes current & longest streaks from an array/set of YYYY-MM-DD active dates.
 */
export function computeStreaksFromDates(dateKeys = [], referenceTodayKey = toLocalDateString(new Date())) {
  const uniqueSorted = [...new Set(dateKeys.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
  if (uniqueSorted.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalActiveDays: 0,
      lastActiveDate: null,
    };
  }

  const dayNumbers = uniqueSorted.map(dateKeyToDayNumber);
  let longestStreak = 1;
  let running = 1;

  for (let i = 1; i < dayNumbers.length; i++) {
    if (dayNumbers[i] - dayNumbers[i - 1] === 1) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else if (dayNumbers[i] > dayNumbers[i - 1]) {
      running = 1;
    }
  }

  const refDayNum = dateKeyToDayNumber(referenceTodayKey);
  const daySet = new Set(dayNumbers);

  let currentStreak = 0;
  let cursor = refDayNum;
  // If today has not been ticked yet, streak remains alive if yesterday was ticked
  if (!daySet.has(cursor)) {
    if (daySet.has(cursor - 1)) {
      cursor -= 1;
    } else {
      return {
        currentStreak: 0,
        longestStreak,
        totalActiveDays: uniqueSorted.length,
        lastActiveDate: uniqueSorted[uniqueSorted.length - 1],
      };
    }
  }

  while (daySet.has(cursor)) {
    currentStreak += 1;
    cursor -= 1;
  }

  return {
    currentStreak,
    longestStreak,
    totalActiveDays: uniqueSorted.length,
    lastActiveDate: uniqueSorted[uniqueSorted.length - 1],
  };
}

/**
 * Validates and records a unified progress event.
 * Supports idempotent dedupeKey handling.
 */
export async function recordProgressEvent(userId, payload, userTimezone = DEFAULT_TZ) {
  if (!userId) {
    throw ApiError.badRequest('userId is required to record a progress event');
  }

  const {
    module,
    page,
    kind,
    date,
    durationSec,
    passed,
    score,
    metrics = {},
    meta = {},
    dedupeKey,
  } = payload || {};

  if (!PROGRESS_MODULES.includes(module)) {
    throw ApiError.badRequest(`Invalid progress module: ${module}`);
  }
  if (!PROGRESS_KINDS.includes(kind)) {
    throw ApiError.badRequest(`Invalid progress kind: ${kind}`);
  }
  if (!page || typeof page !== 'string' || !page.trim()) {
    throw ApiError.badRequest('page is required');
  }

  const eventDate = date ? new Date(date) : new Date();
  if (Number.isNaN(eventDate.getTime())) {
    throw ApiError.badRequest('Invalid ISO date string');
  }

  const cleanDedupeKey =
    typeof dedupeKey === 'string' && dedupeKey.trim().length > 0 ? dedupeKey.trim() : undefined;

  if (cleanDedupeKey) {
    const existing = await ProgressEvent.findOne({ userId, dedupeKey: cleanDedupeKey }).lean();
    if (existing) {
      return { event: existing, deduped: true };
    }
  }

  const tz = userTimezone || DEFAULT_TZ;
  const localDate = toLocalDateString(eventDate, tz);

  try {
    const doc = await ProgressEvent.create({
      userId,
      module,
      page: page.trim(),
      kind,
      date: eventDate,
      localDate,
      timezone: tz,
      durationSec: durationSec !== undefined && durationSec !== null ? Number(durationSec) : undefined,
      passed: passed !== undefined && passed !== null ? Boolean(passed) : undefined,
      score: score !== undefined && score !== null ? Number(score) : undefined,
      metrics: metrics && typeof metrics === 'object' ? metrics : {},
      meta: meta && typeof meta === 'object' ? meta : {},
      dedupeKey: cleanDedupeKey,
    });

    return { event: doc.toObject(), deduped: false };
  } catch (err) {
    if (err?.code === 11000 && cleanDedupeKey) {
      const existing = await ProgressEvent.findOne({ userId, dedupeKey: cleanDedupeKey }).lean();
      if (existing) {
        return { event: existing, deduped: true };
      }
    }
    throw err;
  }
}

/**
 * Safely records an event without throwing into non-critical caller workflows.
 */
export async function safeRecordProgressEvent(userId, payload, userTimezone = DEFAULT_TZ) {
  try {
    return await recordProgressEvent(userId, payload, userTimezone);
  } catch (err) {
    console.warn('[ProgressEvents] Non-fatal emit warning:', err.message);
    return null;
  }
}

/**
 * Aggregates module summaries, streaks, and today ticks from ProgressEvent.
 */
export async function getProgressSummary(userId, { timezone = DEFAULT_TZ, now = new Date() } = {}) {
  const tz = timezone || DEFAULT_TZ;
  const [effectiveDisabled, moduleFlagsRes] = await Promise.all([
    getEffectiveDisabledFeatures(userId),
    getUserModuleFlags(userId).catch(() => ({ flags: {} })),
  ]);
  const disabledModules = new Set(getDisabledCalendarModules(effectiveDisabled));
  if (moduleFlagsRes?.flags?.['module.library'] === false) {
    disabledModules.add('reading');
  }
  const rawEvents = await ProgressEvent.find({ userId }).sort({ date: -1 }).lean();
  const events = rawEvents.filter((evt) => !disabledModules.has(evt.module));

  const todayLocalDate = toLocalDateString(now, tz);
  const activeDatesSet = new Set();
  const todayModulesSet = new Set();

  const modulesSummary = {};
  for (const mod of PROGRESS_MODULES) {
    modulesSummary[mod] = {
      count: 0,
      completedSessions: 0,
      passedCount: 0,
      scoredCount: 0,
      totalScore: 0,
      avgScore: null,
      totalDurationSec: 0,
      latestMetrics: {},
      lastEventAt: null,
      lastLocalDate: null,
    };
  }

  for (const evt of events) {
    const evtLocalDate = toLocalDateString(evt.date, tz);
    activeDatesSet.add(evtLocalDate);
    if (evtLocalDate === todayLocalDate) {
      todayModulesSet.add(evt.module);
    }

    const bucket = modulesSummary[evt.module];
    if (!bucket) continue;

    bucket.count += 1;
    if (evt.kind === 'session_completed') bucket.completedSessions += 1;
    if (evt.passed === true) bucket.passedCount += 1;
    if (typeof evt.score === 'number' && !Number.isNaN(evt.score)) {
      bucket.scoredCount += 1;
      bucket.totalScore += evt.score;
    }
    if (typeof evt.durationSec === 'number' && !Number.isNaN(evt.durationSec)) {
      bucket.totalDurationSec += evt.durationSec;
    }
    if (!bucket.lastEventAt) {
      bucket.lastEventAt = evt.date;
      bucket.lastLocalDate = evtLocalDate;
    }
    if (evt.metrics && typeof evt.metrics === 'object') {
      for (const [k, v] of Object.entries(evt.metrics)) {
        if (bucket.latestMetrics[k] === undefined && v !== undefined && v !== null) {
          bucket.latestMetrics[k] = v;
        }
      }
    }
  }

  for (const mod of PROGRESS_MODULES) {
    const b = modulesSummary[mod];
    if (b.scoredCount > 0) {
      b.avgScore = Math.round((b.totalScore / b.scoredCount) * 10) / 10;
    }
    delete b.totalScore;
  }

  const streaks = computeStreaksFromDates([...activeDatesSet], todayLocalDate);

  return {
    timezone: tz,
    todayLocalDate,
    totalEvents: events.length,
    todayModules: [...todayModulesSet],
    streaks,
    modules: modulesSummary,
    recentEvents: events.slice(0, 15).map((e) => ({
      ...e,
      localDate: toLocalDateString(e.date, tz),
      localTime: toLocalTimeString(e.date, tz),
    })),
  };
}

/**
 * Returns timezone-bucketed calendar day map and streaks for [from, to] and optional module filter.
 */
export async function getProgressCalendar(
  userId,
  { from, to, module: moduleFilter, timezone = DEFAULT_TZ, now = new Date() } = {}
) {
  const tz = timezone || DEFAULT_TZ;
  const todayKey = toLocalDateString(now, tz);
  const toKey = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : todayKey;
  const fromKey =
    from && /^\d{4}-\d{2}-\d{2}$/.test(from)
      ? from
      : dayNumberToDateKey(dateKeyToDayNumber(toKey) - 364);

  const [effectiveDisabled, moduleFlagsRes] = await Promise.all([
    getEffectiveDisabledFeatures(userId),
    getUserModuleFlags(userId).catch(() => ({ flags: {} })),
  ]);
  const disabledModules = new Set(getDisabledCalendarModules(effectiveDisabled));
  if (moduleFlagsRes?.flags?.['module.library'] === false) {
    disabledModules.add('reading');
  }

  const query = { userId };
  if (moduleFilter && PROGRESS_MODULES.includes(moduleFilter)) {
    query.module = disabledModules.has(moduleFilter) ? '__disabled__' : moduleFilter;
  } else if (disabledModules.size > 0) {
    query.module = { $nin: Array.from(disabledModules) };
  }

  // Broad UTC buffer (+/- 2 days around local YYYY-MM-DD range) then bucket strictly by local timezone date
  const fromUtcBuffer = new Date(`${fromKey}T00:00:00Z`);
  fromUtcBuffer.setUTCDate(fromUtcBuffer.getUTCDate() - 2);
  const toUtcBuffer = new Date(`${toKey}T23:59:59Z`);
  toUtcBuffer.setUTCDate(toUtcBuffer.getUTCDate() + 2);
  query.date = { $gte: fromUtcBuffer, $lte: toUtcBuffer };

  const events = await ProgressEvent.find(query).sort({ date: 1 }).lean();

  // Compute lifetime active dates for accurate current & longest streaks under the same filter
  const streakQuery = { userId };
  if (moduleFilter && PROGRESS_MODULES.includes(moduleFilter)) {
    streakQuery.module = disabledModules.has(moduleFilter) ? '__disabled__' : moduleFilter;
  } else if (disabledModules.size > 0) {
    streakQuery.module = { $nin: Array.from(disabledModules) };
  }
  const allDatesRaw = await ProgressEvent.find(streakQuery).select('date').lean();
  const allActiveDates = allDatesRaw.map((e) => toLocalDateString(e.date, tz));
  const streaks = computeStreaksFromDates(allActiveDates, todayKey);

  const days = {};
  const totalsByModule = {};
  for (const mod of PROGRESS_MODULES) {
    totalsByModule[mod] = 0;
  }

  let totalMatchedEvents = 0;
  for (const evt of events) {
    const localDate = toLocalDateString(evt.date, tz);
    if (localDate < fromKey || localDate > toKey) continue;

    totalMatchedEvents += 1;
    totalsByModule[evt.module] = (totalsByModule[evt.module] || 0) + 1;

    if (!days[localDate]) {
      days[localDate] = {
        date: localDate,
        count: 0,
        modules: [],
        countsByModule: {},
        totalDurationSec: 0,
        items: [],
      };
    }

    const dayEntry = days[localDate];
    dayEntry.count += 1;
    if (!dayEntry.modules.includes(evt.module)) {
      dayEntry.modules.push(evt.module);
    }
    dayEntry.countsByModule[evt.module] = (dayEntry.countsByModule[evt.module] || 0) + 1;
    if (typeof evt.durationSec === 'number') {
      dayEntry.totalDurationSec += evt.durationSec;
    }

    dayEntry.items.push({
      id: String(evt._id),
      module: evt.module,
      page: evt.page,
      kind: evt.kind,
      date: evt.date,
      localDate,
      localTime: toLocalTimeString(evt.date, tz),
      durationSec: evt.durationSec,
      passed: evt.passed,
      score: evt.score,
      metrics: evt.metrics || {},
      meta: evt.meta || {},
    });
  }

  let csLedgerTotals = { hoursLearned: 0, hoursBuilt: 0, hoursRead: 0 };
  if (!moduleFilter || moduleFilter === 'cs') {
    try {
      const { getCalendarCsLedgerMap } = await import('./csMentorLedger.service.js');
      const csLedgerMap = await getCalendarCsLedgerMap(userId, fromKey, toKey);
      for (const [dateKey, ledgerInfo] of Object.entries(csLedgerMap)) {
        csLedgerTotals.hoursLearned += ledgerInfo.hoursLearned || 0;
        csLedgerTotals.hoursBuilt += ledgerInfo.hoursBuilt || 0;
        csLedgerTotals.hoursRead += ledgerInfo.hoursRead || 0;

        if (!days[dateKey]) {
          const fallbackItems = (ledgerInfo.topicsStudied || []).length + (ledgerInfo.projectWork || []).length;
          if (fallbackItems === 0 && (ledgerInfo.sessions || []).length === 0) continue;
          days[dateKey] = {
            date: dateKey,
            count: fallbackItems || ledgerInfo.sessions.length,
            modules: ['cs'],
            countsByModule: { cs: fallbackItems || ledgerInfo.sessions.length },
            totalDurationSec: (ledgerInfo.secondsLearned || 0) + (ledgerInfo.secondsBuilt || 0),
            items: [],
          };
          if (!totalsByModule.cs) totalsByModule.cs = 0;
        } else if (
          ((ledgerInfo.topicsStudied || []).length > 0 ||
            (ledgerInfo.projectWork || []).length > 0 ||
            (ledgerInfo.sessions || []).length > 0) &&
          !days[dateKey].modules.includes('cs')
        ) {
          days[dateKey].modules.push('cs');
        }
        days[dateKey].csLedger = ledgerInfo;
      }
      csLedgerTotals = {
        hoursLearned: Math.round(csLedgerTotals.hoursLearned * 100) / 100,
        hoursBuilt: Math.round(csLedgerTotals.hoursBuilt * 100) / 100,
        hoursRead: Math.round(csLedgerTotals.hoursRead * 100) / 100,
      };
    } catch (err) {
      console.warn('[Calendar] CS Ledger merge warning:', err.message);
    }
  }

  return {
    timezone: tz,
    from: fromKey,
    to: toKey,
    todayLocalDate: todayKey,
    moduleFilter: moduleFilter || null,
    totalEvents: totalMatchedEvents,
    activeDates: Object.keys(days).sort(),
    days,
    totalsByModule,
    streaks,
    csLedgerTotals,
  };
}
