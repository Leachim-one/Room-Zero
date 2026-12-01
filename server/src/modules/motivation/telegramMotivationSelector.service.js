import { TELEGRAM_COACHING_CONFIG } from '../../config/telegramCoaching.config.js';
import { CsNotificationSetting } from '../../models/CsNotificationSetting.js';
import { formatLocalDateKey, getAuthoritativeNow, getNowDate, sanitizeTimezone } from '../../services/csClock.service.js';
import {
  getBodyForgePlanForCoachingDay,
  getDoneStateForDate,
} from '../../services/telegramCoachingScheduler.service.js';
import { isFeatureEnabledForUser } from '../../services/featureToggleGuard.service.js';
import { isModuleEnabledForUser } from '../navigation/moduleFlags.service.js';

export const DEFAULT_ACTIVITY_PRIORITY = Object.freeze([
  'EXERCISE',
  'CS_TRACK',
  'AI_META',
  'LANGUAGES',
  'CHESS',
]);

/**
 * Classifies local HH:MM (Africa/Porto-Novo) into time-aware coaching framing.
 * Late evening (>= 21:30) is gentle and points to tomorrow instead of pressing.
 */
export function resolveTimeWindow(localHHMM = '12:00') {
  const m = String(localHHMM || '12:00').match(/^(\d{1,2}):(\d{2})$/);
  const mins = m ? Number(m[1]) * 60 + Number(m[2]) : 720;
  if (mins >= 21 * 60 + 30 || mins < 6 * 60) return 'late_evening';
  if (mins < 12 * 60) return 'morning';
  if (mins < 18 * 60) return 'afternoon';
  return 'evening';
}

/**
 * Builds the exact ordered pending list for a user's current local day state.
 * - EXERCISE: ONLY if !isRestDay && !workoutDone (never on a rest day or once logged).
 * - CS_TRACK: if !csDone.
 * - AI_META: if venturesEnabled && !aiMetaDone.
 * - LANGUAGES: if languagesEnabled && !langDone.
 * - CHESS: ONLY if chessEnabled && chessHabit.status is AT_RISK or BEHIND.
 */
export function computePendingActivities({
  isRestDay = false,
  workoutDone = false,
  csDone = false,
  aiMetaDone = false,
  langDone = false,
  chessStatus = 'OK',
  chessDoneToday = false,
  bodyweightEnabled = true,
  venturesEnabled = true,
  languagesEnabled = true,
  chessEnabled = true,
} = {}) {
  const pending = [];

  if (bodyweightEnabled && !isRestDay && !workoutDone) {
    pending.push('EXERCISE');
  }
  if (!csDone) {
    pending.push('CS_TRACK');
  }
  if (venturesEnabled && !aiMetaDone) {
    pending.push('AI_META');
  }
  if (languagesEnabled && !langDone) {
    pending.push('LANGUAGES');
  }
  if (chessEnabled && ['AT_RISK', 'BEHIND'].includes(String(chessStatus || '').toUpperCase()) && !chessDoneToday) {
    pending.push('CHESS');
  }

  return pending;
}

/**
 * Deterministic activity selector honoring:
 * - Zero pending -> ALL_DONE
 * - One pending -> that activity
 * - Several pending -> priority + rotation so:
 *   1) the same type is NEVER chosen 3 clicks in a row while others are pending
 *   2) consecutive clicks rotate cleanly across pending types
 *   3) optionally mentions a second pending item in one short closing line
 */
export function selectMotivationActivity({
  pendingSnapshot = {},
  recentActivityTypes = [], // newest first
  localHHMM = '12:00',
} = {}) {
  const pendingList = computePendingActivities(pendingSnapshot);
  const timeWindow = resolveTimeWindow(localHHMM);

  if (pendingList.length === 0) {
    return {
      activityType: 'ALL_DONE',
      secondaryPending: null,
      pendingList: [],
      timeWindow,
      isRestDay: Boolean(pendingSnapshot.isRestDay),
    };
  }

  if (pendingList.length === 1) {
    return {
      activityType: pendingList[0],
      secondaryPending: null,
      pendingList,
      timeWindow,
      isRestDay: Boolean(pendingSnapshot.isRestDay),
    };
  }

  // Rotate cleanly when multiple items are pending:
  // Exclude last sent type if alternatives exist, AND guarantee never 3 in a row.
  const prev1 = recentActivityTypes[0] || null;
  const prev2 = recentActivityTypes[1] || null;

  let candidates = pendingList;
  if (prev1 && prev2 && prev1 === prev2 && candidates.length > 1) {
    candidates = candidates.filter((t) => t !== prev1);
  } else if (prev1 && candidates.length > 1) {
    const withoutImmediate = candidates.filter((t) => t !== prev1);
    if (withoutImmediate.length > 0) {
      candidates = withoutImmediate;
    }
  }

  // Also avoid repeating any type already used more often than others in the last 4 sends
  const recentWindow = recentActivityTypes.slice(0, 4);
  const freq = new Map(candidates.map((t) => [t, 0]));
  for (const r of recentWindow) {
    if (freq.has(r)) freq.set(r, freq.get(r) + 1);
  }

  candidates.sort((a, b) => {
    const diffCount = (freq.get(a) || 0) - (freq.get(b) || 0);
    if (diffCount !== 0) return diffCount;
    return DEFAULT_ACTIVITY_PRIORITY.indexOf(a) - DEFAULT_ACTIVITY_PRIORITY.indexOf(b);
  });

  const primary = candidates[0];
  const remaining = pendingList.filter((t) => t !== primary);
  const secondaryPending = remaining[0] || null;

  return {
    activityType: primary,
    secondaryPending,
    pendingList,
    timeWindow,
    isRestDay: Boolean(pendingSnapshot.isRestDay),
  };
}

/**
 * Loads authoritative real DB completion snapshot for a user in Africa/Porto-Novo local time.
 */
export async function buildUserPendingActivitySnapshot(
  userId,
  { now = getNowDate(), timezone = TELEGRAM_COACHING_CONFIG.TIMEZONE } = {}
) {
  const setting = await CsNotificationSetting.findOne({ userId }).lean();
  const tz = sanitizeTimezone(setting?.timezone || timezone || TELEGRAM_COACHING_CONFIG.TIMEZONE);
  const nowObj = getAuthoritativeNow(tz, now);
  const localDate = formatLocalDateKey(nowObj.epochMs, tz);

  const [bodyForgePlan, doneState, bodyweightEnabled, languagesEnabled, chessEnabled, venturesEnabled] =
    await Promise.all([
      getBodyForgePlanForCoachingDay(userId, localDate, tz),
      getDoneStateForDate(userId, localDate, tz, setting, { now }),
      isFeatureEnabledForUser(userId, 'bodyweight'),
      isFeatureEnabledForUser(userId, 'languages'),
      isFeatureEnabledForUser(userId, 'chess'),
      isModuleEnabledForUser(userId, 'conquest').catch(() => true),
    ]);

  const pendingSnapshot = {
    isRestDay: Boolean(bodyForgePlan?.isRest),
    workoutDone: Boolean(doneState.workoutDone),
    csDone: Boolean(doneState.csDone),
    aiMetaDone: Boolean(doneState.aiMetaDone),
    langDone: Boolean(doneState.langDone),
    chessStatus: doneState.chessHabit?.status || 'OK',
    chessDoneToday: Boolean(doneState.chessDoneToday),
    bodyweightEnabled,
    venturesEnabled,
    languagesEnabled,
    chessEnabled,
  };

  return {
    tz,
    localDate,
    localTimeHHMM: nowObj.localTimeHHMM,
    weekday: nowObj.weekday,
    bodyForgePlan,
    doneState,
    pendingSnapshot,
  };
}
