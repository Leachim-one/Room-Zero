import { env, assertTelegramSchedulerEnvReady } from '../config/env.js';
import { TELEGRAM_COACHING_CONFIG } from '../config/telegramCoaching.config.js';
import { User } from '../models/User.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { BodyweightState } from '../models/BodyweightState.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { DayLog } from '../models/DayLog.js';
import { CalendarEvent } from '../models/CalendarEvent.js';
import { CalendarSubscription } from '../models/CalendarSubscription.js';
import { TelegramDelivery } from '../models/TelegramDelivery.js';
import { TelegramBotState } from '../models/TelegramBotState.js';
import { ConquestDailyLog } from '../modules/conquest/ConquestDailyLog.model.js';
import { TrackStep } from '../modules/conquest/TrackStep.model.js';
import { IgboShadowHistory } from '../modules/igbo-studio/IgboShadowHistory.model.js';
import {
  addDaysToLocalDate,
  formatLocalDateKey,
  getAuthoritativeNow,
  getNowDate,
  sanitizeTimezone,
} from './csClock.service.js';
import { resolveNoticesForTargetDate } from './calendarObservances.service.js';
import { loadUserChessHabitState, logChessActivityForDate } from './chessHabit.service.js';
import {
  formatNorthStarSummary,
  pickLevelAppropriateDailyChallenge,
  recordPushupPerformance,
  shouldOfferBenchmark,
} from './northStar.service.js';
import { getRosaryForDate, renderCoachingMessage } from './telegramCoachingCatalogue.service.js';
import * as telegramService from './telegram.service.js';
import { sendModuleTelegramNotification } from './telegramComposer.service.js';
import { resolveTodayPlanForUser } from './bodyForgeTelegram.service.js';
import { generateWorkoutSession } from './bodyweight.service.js';

let coachingTimer = null;

/**
 * Parses an "HH:MM" clock string into total minutes since midnight (0..1439).
 */
export function parseHHMMToMinutes(hhmm = '00:00') {
  const [hRaw, mRaw] = String(hhmm || '00:00').split(':');
  const h = Math.max(0, Math.min(23, Number(hRaw) || 0));
  const m = Math.max(0, Math.min(59, Number(mRaw) || 0));
  return h * 60 + m;
}

/**
 * Formats minutes since midnight (0..1439) as "HH:MM".
 */
function formatMinutesToHHMM(totalMinutes) {
  const clamped = Math.max(0, Math.min(1439, Math.floor(Number(totalMinutes) || 0)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Checks whether local HH:MM sits inside [quietStart, quietEnd).
 * Supports overnight wrap (e.g. 23:00 -> 06:00). 23:00 is quiet; 06:00 is awake.
 */
export function isTimeInQuietHours(hhmm, quietStart = '23:00', quietEnd = '06:00') {
  const min = parseHHMMToMinutes(hhmm);
  const startMin = parseHHMMToMinutes(quietStart);
  const endMin = parseHHMMToMinutes(quietEnd);
  if (startMin === endMin) return false;
  if (startMin > endMin) {
    return min >= startMin || min < endMin;
  }
  return min >= startMin && min < endMin;
}

/**
 * Builds deterministic daily idempotency key stored on TelegramDelivery.idempotencyKey.
 */
export function buildCoachingDedupeKey(type, localDate, slot) {
  return `coach:${String(type || '').trim()}:${String(localDate || '').trim()}:${String(slot || '').trim()}`;
}

/**
 * Evaluates whether a scheduled slot at slotHHMM is due at nowHHMM,
 * allowing catch-up within graceWindowMinutes (labelled isLateCatchUp if >= 15m late).
 */
export function evaluateSlotTiming({ slotHHMM, nowHHMM, graceWindowMinutes = 180 }) {
  const delta = parseHHMMToMinutes(nowHHMM) - parseHHMMToMinutes(slotHHMM);
  if (delta < 0) {
    return { due: false, reason: 'future_slot', deltaMinutes: delta, isLateCatchUp: false };
  }
  if (delta > graceWindowMinutes) {
    return { due: false, reason: 'stale_past_grace_window', deltaMinutes: delta, isLateCatchUp: false };
  }
  return {
    due: true,
    reason: 'due',
    deltaMinutes: delta,
    isLateCatchUp: delta >= 15,
  };
}

/**
 * Acquires the single-instance scheduler lock on TelegramBotState so two Node
 * processes cannot double-fire scheduled notifications.
 */
export async function acquireSchedulerLock({
  ownerId = `pid:${process.pid}`,
  now = getNowDate(),
  ttlMs = 55000,
} = {}) {
  const tsNow = now instanceof Date ? now : new Date(now);
  const lockExpiresAt = new Date(tsNow.getTime() + Math.max(5000, Number(ttlMs) || 55000));

  try {
    const doc = await TelegramBotState.findOneAndUpdate(
      {
        key: 'primary',
        $or: [
          { lockExpiresAt: null },
          { lockExpiresAt: { $exists: false } },
          { lockExpiresAt: { $lte: tsNow } },
          { lockOwner: ownerId },
        ],
      },
      {
        $set: {
          lockOwner: ownerId,
          lockExpiresAt,
        },
      },
      { upsert: true, new: true }
    );

    const acquired = Boolean(doc && doc.lockOwner === ownerId);
    return { acquired, reason: acquired ? 'acquired' : 'lock_held', state: doc };
  } catch (err) {
    if (err?.code === 11000) {
      return { acquired: false, reason: 'lock_held' };
    }
    throw err;
  }
}

/**
 * Releases the single-instance scheduler lock if still held by ownerId.
 */
export async function releaseSchedulerLock({ ownerId = `pid:${process.pid}` } = {}) {
  await TelegramBotState.updateOne(
    { key: 'primary', lockOwner: ownerId },
    { $set: { lockOwner: '', lockExpiresAt: null } }
  );
}

function formatExercisesBlock(exercises = [], fallbackLine = 'Open Body Forge Workout Chamber for your guided sets.') {
  if (!Array.isArray(exercises) || exercises.length === 0) return fallbackLine;
  return exercises
    .slice(0, 8)
    .map((ex) => {
      const sets = ex.targetSets || (Array.isArray(ex.sets) ? ex.sets.length : 3);
      const rest = ex.restSec || ex.defaultRestSec || 60;
      const targetStr = ex.isIsometric || ex.targetHoldSec
        ? `${ex.targetHoldSec || ex.sets?.[0]?.targetHoldSec || 25}s hold`
        : `${ex.targetReps || ex.sets?.[0]?.targetReps || 8} reps`;
      return `• ${ex.name} — ${sets} sets × ${targetStr} (${rest}s rest)`;
    })
    .join('\n');
}

function mapGeneratedSessionExercises(generated) {
  return (generated?.exercises || []).map((ex) => ({
    exerciseKey: ex.exerciseKey,
    name: ex.name,
    muscleGroup: ex.muscleGroup,
    isIsometric: Boolean(ex.isIsometric),
    targetSets: Array.isArray(ex.sets) ? ex.sets.length : 3,
    targetReps: ex.sets?.[0]?.targetReps || 8,
    targetHoldSec: ex.sets?.[0]?.targetHoldSec || 0,
    restSec: ex.defaultRestSec || 60,
  }));
}

/**
 * Syncs today's coaching day type (WEEKLY_TRAINING_TEMPLATE) with the user's real
 * active Body Forge BodyweightProgram & BodyweightState progression level.
 */
export async function getBodyForgePlanForCoachingDay(userId, localDate, tz = TELEGRAM_COACHING_CONFIG.TIMEZONE) {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(localDate || ''))
    ? localDate
    : formatLocalDateKey(getNowDate(), sanitizeTimezone(tz));
  const weekday = new Date(`${safeDate}T12:00:00Z`).getUTCDay();
  const template =
    TELEGRAM_COACHING_CONFIG.WEEKLY_TRAINING_TEMPLATE[weekday] ||
    TELEGRAM_COACHING_CONFIG.WEEKLY_TRAINING_TEMPLATE[0];

  const states = userId ? await BodyweightState.find({ userId }).lean() : [];
  const chestState = states.find((s) => s.muscleGroup === 'chest');
  const bodyweightLevel = Math.max(1, Math.min(4, Number(chestState?.level || states[0]?.level || 1)));

  if (template.isRest || template.dayType === 'rest') {
    return {
      weekday,
      dayName: template.dayName,
      dayType: 'rest',
      focusLabel: 'Rest & Recovery',
      isRest: true,
      bodyweightLevel,
      exercises: [],
      exercisesBlock: 'Active recovery, light stretching & hydration. Heavy sets return Monday.',
    };
  }

  let rawPlan = null;
  if (userId) {
    try {
      rawPlan = await resolveTodayPlanForUser({ userId, dayIdx: weekday });
    } catch {
      rawPlan = null;
    }
  }

  const upperGroups = new Set(['chest', 'shoulders', 'triceps', 'back', 'biceps', 'upper', 'push']);
  const lowerGroups = new Set(['legs', 'glutes', 'abs', 'core', 'lower']);
  const rawMg = String(rawPlan?.muscleGroup || '').toLowerCase();

  let exercises = [];
  if (template.dayType === 'upper') {
    if (rawPlan && !rawPlan.isRest && upperGroups.has(rawMg) && Array.isArray(rawPlan.exercises) && rawPlan.exercises.length > 0) {
      exercises = rawPlan.exercises;
    } else if (userId) {
      try {
        const gen = await generateWorkoutSession({
          userId,
          muscleGroup: weekday === 1 ? 'chest' : 'shoulders',
          customFocus: template.label,
        });
        exercises = mapGeneratedSessionExercises(gen);
      } catch {
        exercises = [];
      }
    }
    if (exercises.length === 0) {
      exercises = bodyweightLevel === 1
        ? [
            { name: 'Wall Push-Ups', targetSets: 3, targetReps: 10, restSec: 60 },
            { name: 'Incline Push-Ups', targetSets: 3, targetReps: 8, restSec: 60 },
            { name: 'Dead Bug / Plank Hold', isIsometric: true, targetSets: 3, targetHoldSec: 25, restSec: 45 },
          ]
        : [
            { name: 'Standard Push-Ups', targetSets: 3, targetReps: 12, restSec: 60 },
            { name: 'Pike Push-Ups', targetSets: 3, targetReps: 8, restSec: 60 },
            { name: 'Plank Shoulder Taps', targetSets: 3, targetReps: 14, restSec: 45 },
          ];
    }
  } else if (template.dayType === 'lower_core') {
    if (rawPlan && !rawPlan.isRest && lowerGroups.has(rawMg) && Array.isArray(rawPlan.exercises) && rawPlan.exercises.length > 0) {
      exercises = rawPlan.exercises;
    } else if (userId) {
      try {
        const gen = await generateWorkoutSession({
          userId,
          muscleGroup: weekday === 2 ? 'legs' : 'abs',
          customFocus: template.label,
        });
        exercises = mapGeneratedSessionExercises(gen);
      } catch {
        exercises = [];
      }
    }
    if (exercises.length === 0) {
      exercises = [
        { name: 'Bodyweight Squats', targetSets: 3, targetReps: bodyweightLevel === 1 ? 12 : 16, restSec: 60 },
        { name: 'Reverse Lunges', targetSets: 3, targetReps: 10, restSec: 60 },
        { name: 'Forearm Plank', isIsometric: true, targetSets: 3, targetHoldSec: bodyweightLevel === 1 ? 25 : 40, restSec: 45 },
      ];
    }
  } else if (template.dayType === 'cardio_mobility') {
    if (rawPlan?.mobilityBlock?.drills?.length) {
      exercises = rawPlan.mobilityBlock.drills.map((drill) => ({
        name: drill,
        targetSets: 2,
        targetHoldSec: 30,
        isIsometric: true,
        restSec: 30,
      }));
    } else {
      exercises = [
        { name: 'Brisk Walk / Zone-2 Cardio', targetSets: 1, targetHoldSec: 1200, isIsometric: true, restSec: 60 },
        { name: 'Shoulder & Thoracic Mobility Flow', targetSets: 2, targetReps: 10, restSec: 30 },
        { name: 'Deep Squat Hold + Hip Openers', isIsometric: true, targetSets: 2, targetHoldSec: 30, restSec: 30 },
      ];
    }
  } else {
    // Saturday Active conditioning
    if (rawPlan && !rawPlan.isRest && rawMg === 'conditioning' && Array.isArray(rawPlan.exercises) && rawPlan.exercises.length > 0) {
      exercises = rawPlan.exercises;
    } else if (userId) {
      try {
        const gen = await generateWorkoutSession({
          userId,
          muscleGroup: 'conditioning',
          customFocus: template.label,
        });
        exercises = mapGeneratedSessionExercises(gen);
      } catch {
        exercises = [];
      }
    }
    if (exercises.length === 0) {
      exercises = [
        { name: 'Jumping Jacks / Step Jacks', isIsometric: true, targetSets: 3, targetHoldSec: 40, restSec: 40 },
        { name: 'Mountain Climbers (Controlled)', targetSets: 3, targetReps: 16, restSec: 45 },
        { name: 'Glute Bridges + Light Walk', targetSets: 3, targetReps: 12, restSec: 45 },
      ];
    }
  }

  return {
    weekday,
    dayName: template.dayName,
    dayType: template.dayType,
    focusLabel: `${template.label} (Level ${bodyweightLevel})`,
    isRest: false,
    bodyweightLevel,
    exercises,
    exercisesBlock: formatExercisesBlock(exercises),
  };
}

/**
 * Computes today's real completion flags from app DB collections + Telegram /done flags,
 * plus active snoozes, skips, pause status, and rolling 7-day Chess state.
 */
export async function getDoneStateForDate(
  userId,
  localDate,
  tz = TELEGRAM_COACHING_CONFIG.TIMEZONE,
  settingDoc = null,
  { now = getNowDate() } = {}
) {
  const setting = settingDoc || (await CsNotificationSetting.findOne({ userId }).lean()) || {};
  const flagsList = Array.isArray(setting?.coaching?.doneFlags) ? setting.coaching.doneFlags : [];
  const flag = flagsList.find((f) => f.date === localDate) || {};

  const [
    hasWorkoutSession,
    hasWorkoutEvent,
    hasCsEvent,
    hasCsLog,
    hasLangEvent,
    hasIgboPractice,
    hasAiMetaLog,
    hasAiMetaEvent,
    hasAiMetaStep,
    chessHabit,
  ] = await Promise.all([
    flag.workout ? Promise.resolve(true) : WorkoutSession.exists({ userId, date: localDate, status: 'completed' }),
    flag.workout
      ? Promise.resolve(true)
      : ProgressEvent.exists({ userId, module: { $in: ['bodyweight', 'cardio'] }, localDate }),
    flag.cs ? Promise.resolve(true) : ProgressEvent.exists({ userId, module: 'cs', localDate }),
    flag.cs
      ? Promise.resolve(true)
      : DayLog.exists({
          userId,
          dateKey: localDate,
          $or: [{ csMinutes: { $gt: 0 } }, { csSessionsCompleted: { $gt: 0 } }],
        }),
    flag.lang
      ? Promise.resolve(true)
      : ProgressEvent.exists({
          userId,
          module: { $in: ['languages', 'igbo', 'writing', 'drills'] },
          localDate,
        }),
    flag.lang
      ? Promise.resolve(true)
      : IgboShadowHistory.exists({ userId, streakDateKey: localDate }).catch(() => false),
    flag.ai_meta
      ? Promise.resolve(true)
      : ConquestDailyLog.exists({ userId, date: localDate }).catch(() => false),
    flag.ai_meta
      ? Promise.resolve(true)
      : ProgressEvent.exists({ userId, module: { $in: ['meta_ads', 'ventures'] }, localDate }),
    flag.ai_meta
      ? Promise.resolve(true)
      : TrackStep.findOne({ userId, done_at: { $ne: null } })
          .sort({ done_at: -1 })
          .select('done_at')
          .lean()
          .then((s) => Boolean(s?.done_at && formatLocalDateKey(s.done_at, tz) === localDate))
          .catch(() => false),
    loadUserChessHabitState(userId, { now, timezone: tz, setting }),
  ]);

  const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
  const activeSnoozes = new Map();
  for (const s of setting?.coaching?.snoozes || []) {
    if (!s?.key || !s?.until) continue;
    const untilDt = new Date(s.until);
    if (!Number.isNaN(untilDt.getTime()) && untilDt.getTime() > nowMs) {
      activeSnoozes.set(String(s.key), untilDt);
    }
  }

  const pausedUntil = setting?.coaching?.pausedUntil ? new Date(setting.coaching.pausedUntil) : null;
  const isPaused = Boolean(pausedUntil && !Number.isNaN(pausedUntil.getTime()) && pausedUntil.getTime() > nowMs);

  return {
    workoutDone: Boolean(flag.workout || hasWorkoutSession || hasWorkoutEvent),
    csDone: Boolean(flag.cs || hasCsEvent || hasCsLog),
    aiMetaDone: Boolean(flag.ai_meta || hasAiMetaLog || hasAiMetaEvent || hasAiMetaStep),
    langDone: Boolean(flag.lang || hasLangEvent || hasIgboPractice),
    chessDoneToday: chessHabit.T === 1,
    chessHabit,
    skippedTypes: new Set(Array.isArray(flag.skippedTypes) ? flag.skippedTypes : []),
    activeSnoozes,
    isPaused,
    pausedUntil: isPaused ? pausedUntil : null,
  };
}

/**
 * Marks 'workout', 'cs', 'ai_meta', 'lang'/'languages', or 'chess' done for today's local date.
 */
export async function markItemDoneForDate(
  userId,
  item,
  { now = getNowDate(), timezone = TELEGRAM_COACHING_CONFIG.TIMEZONE } = {}
) {
  const cleanItem = String(item || '').trim().toLowerCase();
  const normalized =
    cleanItem === 'languages'
      ? 'lang'
      : cleanItem === 'training' || cleanItem === 'bodyforge'
      ? 'workout'
      : cleanItem === 'meta' || cleanItem === 'aimeta' || cleanItem === 'ai-meta'
      ? 'ai_meta'
      : cleanItem;
  if (!['workout', 'cs', 'ai_meta', 'lang', 'chess'].includes(normalized)) {
    return {
      ok: false,
      error: 'Use `/done workout`, `/done cs`, `/done ai_meta`, `/done lang`, or `/done chess`.',
    };
  }

  const tz = sanitizeTimezone(timezone);
  const localDate = formatLocalDateKey(now, tz);

  if (normalized === 'chess') {
    const chessRes = await logChessActivityForDate(userId, 'today', { now, timezone: tz });
    return { ok: chessRes.ok, item: 'chess', localDate, chessHabit: chessRes.habitState, error: chessRes.error };
  }

  let setting = await CsNotificationSetting.findOne({ userId });
  if (!setting) {
    setting = await CsNotificationSetting.create({ userId, timezone: tz });
  }
  if (!setting.coaching) setting.coaching = {};
  const flags = Array.isArray(setting.coaching.doneFlags) ? [...setting.coaching.doneFlags] : [];
  let idx = flags.findIndex((f) => f.date === localDate);
  if (idx < 0) {
    flags.push({
      date: localDate,
      workout: false,
      cs: false,
      ai_meta: false,
      lang: false,
      chess: false,
      skippedTypes: [],
    });
    idx = flags.length - 1;
  }
  flags[idx][normalized] = true;
  setting.coaching.doneFlags = flags.slice(-45);
  setting.markModified('coaching');
  await setting.save();

  return { ok: true, item: normalized, localDate };
}

/**
 * Snoozes a coaching category ('workout', 'cs', 'lang', 'chess') for N minutes.
 */
export async function snoozeCoachingItem(userId, itemKey, minutes = 60, { now = getNowDate() } = {}) {
  const key = String(itemKey || '').trim().toLowerCase();
  const mins = Math.max(5, Math.min(360, Number(minutes) || 60));
  const until = new Date((now instanceof Date ? now : new Date(now)).getTime() + mins * 60000);

  let setting = await CsNotificationSetting.findOne({ userId });
  if (!setting) setting = await CsNotificationSetting.create({ userId });
  if (!setting.coaching) setting.coaching = {};

  const existing = (Array.isArray(setting.coaching.snoozes) ? setting.coaching.snoozes : []).filter(
    (s) => s?.key !== key && s?.until && new Date(s.until).getTime() > Date.now() - 86400000
  );
  existing.push({ key, until });
  setting.coaching.snoozes = existing;
  setting.markModified('coaching');
  await setting.save();

  return { ok: true, key, until, minutes: mins };
}

/**
 * Marks a specific coaching slot/type skipped for today's local date.
 */
export async function skipCoachingSlot(
  userId,
  skipKey,
  { now = getNowDate(), timezone = TELEGRAM_COACHING_CONFIG.TIMEZONE } = {}
) {
  const cleanKey = String(skipKey || '').trim();
  if (!cleanKey) return { ok: false };
  const tz = sanitizeTimezone(timezone);
  const localDate = formatLocalDateKey(now, tz);

  let setting = await CsNotificationSetting.findOne({ userId });
  if (!setting) setting = await CsNotificationSetting.create({ userId, timezone: tz });
  if (!setting.coaching) setting.coaching = {};

  const flags = Array.isArray(setting.coaching.doneFlags) ? [...setting.coaching.doneFlags] : [];
  let idx = flags.findIndex((f) => f.date === localDate);
  if (idx < 0) {
    flags.push({ date: localDate, workout: false, cs: false, lang: false, chess: false, skippedTypes: [] });
    idx = flags.length - 1;
  }
  const skipped = new Set(Array.isArray(flags[idx].skippedTypes) ? flags[idx].skippedTypes : []);
  skipped.add(cleanKey);
  flags[idx].skippedTypes = Array.from(skipped);
  setting.coaching.doneFlags = flags.slice(-45);
  setting.markModified('coaching');
  await setting.save();

  return { ok: true, skipKey: cleanKey, localDate };
}

/**
 * Pauses coaching challenges & workout nudges for N hours (e.g. illness, injury, travel).
 */
export async function pauseCoaching(
  userId,
  { hours = 24, reason = 'Paused by user', now = getNowDate() } = {}
) {
  const hrs = Math.max(1, Math.min(336, Number(hours) || 24));
  const until = new Date((now instanceof Date ? now : new Date(now)).getTime() + hrs * 3600000);
  let setting = await CsNotificationSetting.findOne({ userId });
  if (!setting) setting = await CsNotificationSetting.create({ userId });
  if (!setting.coaching) setting.coaching = {};
  setting.coaching.pausedUntil = until;
  setting.coaching.pausedReason = String(reason || 'Paused by user').slice(0, 200);
  setting.markModified('coaching');
  await setting.save();
  return { ok: true, pausedUntil: until, hours: hrs };
}

/**
 * Resumes coaching immediately after a pause.
 */
export async function resumeCoaching(userId) {
  let setting = await CsNotificationSetting.findOne({ userId });
  if (!setting) setting = await CsNotificationSetting.create({ userId });
  if (!setting.coaching) setting.coaching = {};
  setting.coaching.pausedUntil = null;
  setting.coaching.pausedReason = '';
  setting.markModified('coaching');
  await setting.save();
  return { ok: true };
}

/**
 * Records a push-up benchmark/set against the user's NORTH_STAR standard and persists PBs/milestones.
 */
export async function recordUserPushupBenchmark(
  userId,
  { reps, seconds = 60, rounds = 1, restSec = 60, now = getNowDate(), timezone = TELEGRAM_COACHING_CONFIG.TIMEZONE } = {}
) {
  let setting = await CsNotificationSetting.findOne({ userId });
  const tz = sanitizeTimezone(setting?.timezone || timezone || TELEGRAM_COACHING_CONFIG.TIMEZONE);
  const localDate = formatLocalDateKey(now, tz);
  if (!setting) {
    setting = await CsNotificationSetting.create({ userId, timezone: tz });
  }
  if (!setting.coaching) setting.coaching = {};

  const evalRes = recordPushupPerformance(setting.coaching.northStar || {}, {
    reps,
    seconds,
    rounds,
    restSec,
    localDate,
  });

  const nextNorthStarState = evalRes.state || evalRes.updatedState;
  setting.coaching.northStar = nextNorthStarState;
  setting.markModified('coaching');
  await setting.save();

  return {
    ok: true,
    localDate,
    ...evalRes,
    updatedState: nextNorthStarState,
    summaryText: formatNorthStarSummary(nextNorthStarState),
  };
}

/**
 * Loads complete cross-module state for a user on now's local calendar date.
 */
export async function buildUserCoachingContext(
  userId,
  { now = getNowDate(), setting: settingArg = null, user: userArg = null } = {}
) {
  const [user, setting] = await Promise.all([
    userArg ? Promise.resolve(userArg) : User.findById(userId).select('name email timezone').lean(),
    settingArg ? Promise.resolve(settingArg) : CsNotificationSetting.findOne({ userId }).lean(),
  ]);

  const tz = sanitizeTimezone(setting?.timezone || user?.timezone || TELEGRAM_COACHING_CONFIG.TIMEZONE);
  const nowInfo = getAuthoritativeNow(tz, now);
  const localDate = nowInfo.localDate;
  const tomorrowDateKey = addDaysToLocalDate(localDate, 1);
  const weekStartDateKey = addDaysToLocalDate(localDate, -6);

  const [
    dayPlan,
    doneState,
    stages,
    calendarEvents,
    subscription,
    weekWorkouts,
    weekCsLogs,
    weekLangEvents,
  ] = await Promise.all([
    getBodyForgePlanForCoachingDay(userId, localDate, tz),
    getDoneStateForDate(userId, localDate, tz, setting, { now }),
    CsStageProgress.find({ userId }).sort({ order: 1 }).lean(),
    CalendarEvent.find({ userId, completed: { $ne: true } }).lean(),
    CalendarSubscription.findOne({ userId }).lean(),
    WorkoutSession.countDocuments({ userId, status: 'completed', date: { $gte: weekStartDateKey, $lte: localDate } }),
    ProgressEvent.countDocuments({ userId, module: 'cs', localDate: { $gte: weekStartDateKey, $lte: localDate } }),
    ProgressEvent.distinct('localDate', {
      userId,
      module: { $in: ['languages', 'igbo', 'writing', 'drills'] },
      localDate: { $gte: weekStartDateKey, $lte: localDate },
    }),
  ]);

  const activeStage =
    stages.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
    stages.find((s) => s.status !== 'passed') ||
    stages[0] ||
    null;
  const stageTitle = activeStage?.title || 'JavaScript Basics I';

  const todayNotices = resolveNoticesForTargetDate({
    targetDateKey: localDate,
    calendarEvents,
    subscription: subscription || { cbcnHolyDays: true, catholicMajorFeasts: true },
    customParishEvents: TELEGRAM_COACHING_CONFIG.CUSTOM_PARISH_EVENTS,
  });

  const tomorrowNotices = resolveNoticesForTargetDate({
    targetDateKey: tomorrowDateKey,
    calendarEvents,
    subscription: subscription || { cbcnHolyDays: true, catholicMajorFeasts: true },
    customParishEvents: TELEGRAM_COACHING_CONFIG.CUSTOM_PARISH_EVENTS,
  });

  const rosary = getRosaryForDate(localDate, {
    seasonalSundayOverride: TELEGRAM_COACHING_CONFIG.ROSARY.seasonalSundayOverride,
  });

  const northStarState = setting?.coaching?.northStar || {};
  const dailyChallenge = pickLevelAppropriateDailyChallenge({
    dayPlan,
    bodyweightLevel: dayPlan.bodyweightLevel,
    northStarState,
    dayType: dayPlan.dayType,
    isPaused: doneState.isPaused,
  });

  const fullName = user?.name ? String(user.name).trim() : env.USER_NAME || TELEGRAM_COACHING_CONFIG.USER_NAME || 'Oji Michael';
  const name = fullName;
  const northStarText = formatNorthStarSummary(northStarState);

  const completedToday = [];
  const missedToday = [];

  if (dayPlan.isRest) {
    completedToday.push('Body Forge (Active Rest Day honored)');
  } else if (doneState.isPaused) {
    completedToday.push('Body Forge (paused for recovery)');
  } else if (doneState.workoutDone) {
    completedToday.push(`Body Forge (${dayPlan.focusLabel})`);
  } else {
    missedToday.push(`Body Forge (${dayPlan.focusLabel})`);
  }

  if (doneState.csDone) {
    completedToday.push(`CS Track (${stageTitle})`);
  } else {
    missedToday.push(`CS Track (${stageTitle})`);
  }

  if (doneState.langDone) {
    completedToday.push('Languages Practice');
  } else {
    missedToday.push('Languages Practice');
  }

  if (doneState.chessDoneToday) {
    completedToday.push('Chess (played today)');
  } else if (doneState.chessHabit.compliant) {
    completedToday.push(`Chess (rolling 7-day goal already met: ${doneState.chessHabit.totalCount}/${doneState.chessHabit.requiredDays})`);
  } else {
    missedToday.push(`Chess (${doneState.chessHabit.totalCount} of ${doneState.chessHabit.requiredDays} active days in last 7d)`);
  }

  const winsParts = [];
  if (doneState.workoutDone) winsParts.push('Workout ✅');
  if (doneState.csDone) winsParts.push('CS Track ✅');
  if (doneState.langDone) winsParts.push('Languages ✅');
  if (doneState.chessDoneToday) winsParts.push('Chess ✅');
  const winsSummary =
    winsParts.length > 0
      ? `Completed today: ${winsParts.join(' · ')}. Chess 7-day window: ${doneState.chessHabit.totalCount}/${doneState.chessHabit.requiredDays}.`
      : `Tomorrow is another clean page. Chess 7-day window: ${doneState.chessHabit.totalCount}/${doneState.chessHabit.requiredDays}.`;

  const langDaysCount = Array.isArray(weekLangEvents) ? weekLangEvents.length : 0;
  const weekSummary =
    `• Workouts completed (7d): ${weekWorkouts}\n` +
    `• CS Track sessions (7d): ${weekCsLogs}\n` +
    `• Languages active days (7d): ${langDaysCount}/7\n` +
    `• Chess rolling 7d: ${doneState.chessHabit.totalCount}/${doneState.chessHabit.requiredDays} (${doneState.chessHabit.state})\n` +
    `• ${northStarText}`;

  const renderContext = {
    localDate,
    name,
    fullName,
    completedToday,
    missedToday,
    northStarState,
    northStarText,
    dayName: dayPlan.dayName,
    focusLabel: dayPlan.focusLabel,
    exercisesBlock: dayPlan.exercisesBlock,
    todayTrainingLine: dayPlan.isRest
      ? 'Rest Day (active recovery & mobility)'
      : `${dayPlan.focusLabel}${doneState.workoutDone ? ' ✅' : ''}`,
    csLine: `${stageTitle}${doneState.csDone ? ' ✅' : ''}`,
    languagesLine: doneState.langDone ? 'Daily practice ✅' : 'Daily practice pending',
    chessWindow: doneState.chessHabit,
    todayEvents: todayNotices.otherEvents,
    todayBirthdays: todayNotices.birthdays,
    todayCatholic: todayNotices.catholicEvents,
    challengeTitle: dailyChallenge?.title || '',
    targetText: dailyChallenge?.targetText || '',
    stageTitle,
    winsSummary,
    rosary,
    weekSummary,
  };

  return {
    userId,
    user,
    setting,
    tz,
    nowInfo,
    localDate,
    tomorrowDateKey,
    dayPlan,
    doneState,
    activeStage,
    calendarEvents,
    todayNotices,
    tomorrowNotices,
    rosary,
    northStarState,
    northStarText,
    dailyChallenge,
    renderContext,
  };
}

/**
 * Pure schedule evaluator for a single user tick (or 7-day dry-run projection).
 * Determines which messages send now, which are suppressed (with explicit reasons),
 * and enforces quiet hours, dedupe, done-state cancellation, and priority budget.
 */
export function evaluateCoachingCandidates({
  contextBundle,
  now = getNowDate(),
  deliveredSet = new Set(),
  sentCountToday = 0,
  recentVariantsByType = new Map(),
  projectFullDay = false,
  config = TELEGRAM_COACHING_CONFIG,
} = {}) {
  const {
    setting,
    nowInfo,
    localDate,
    tomorrowDateKey,
    dayPlan,
    doneState,
    todayNotices,
    tomorrowNotices,
    northStarState,
    dailyChallenge,
    renderContext,
  } = contextBundle;

  const quietStart = setting?.coaching?.quietHoursStart || config.QUIET_HOURS.start || '23:00';
  const quietEnd = setting?.coaching?.quietHoursEnd || config.QUIET_HOURS.end || '06:00';
  const dailyBudget = Math.max(1, Math.min(30, Number(setting?.coaching?.dailyBudget ?? config.DAILY_BUDGET ?? 20)));
  const graceWindowMinutes = Number(setting?.coaching?.graceWindowMinutes ?? config.GRACE_WINDOW_MINUTES ?? 180);

  const mutedUntilMs = setting?.schedule?.mutedUntil ? new Date(setting.schedule.mutedUntil).getTime() : 0;
  const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
  const isMuted = Boolean(mutedUntilMs && !Number.isNaN(mutedUntilMs) && mutedUntilMs > nowMs);

  const suppressed = [];
  const upcomingToday = [];
  const dueOrProjected = [];

  // Build candidate slots dynamically for today
  const rawSlots = config.TIMELINE.map((s) => ({ ...s }));

  // Morning today-birthdays notice at 06:35 if any
  (todayNotices?.birthdays || []).forEach((bday, idx) => {
    rawSlots.push({
      slot: `06:35_bday_${idx}`,
      timeHHMM: '06:35',
      type: 'BIRTHDAY',
      priorityGroup: 'birthdays',
      deepLinkPath: '/calendar',
      subContext: {
        personTitle: bday.title,
        targetDate: localDate,
        whenLabel: 'today',
      },
    });
  });

  // 14-day biweekly 60s Push-Up Benchmark Invite on Upper days
  if (
    shouldOfferBenchmark({
      northStarState,
      dayType: dayPlan.dayType,
      isPaused: doneState.isPaused,
      localDate,
    })
  ) {
    rawSlots.push({
      slot: '07:35_bench',
      timeHHMM: '07:35',
      type: 'BENCHMARK_INVITE',
      priorityGroup: 'training',
      deepLinkPath: '/bodyweight/workout',
    });
  } else {
    suppressed.push({
      slot: '07:35_bench',
      timeHHMM: '07:35',
      type: 'BENCHMARK_INVITE',
      reason: doneState.isPaused
        ? 'paused_for_recovery'
        : dayPlan.dayType !== 'upper'
        ? `not_upper_day (${dayPlan.dayType})`
        : 'benchmark_interval_under_14d',
    });
  }

  // Timed calendar events (-60m and -15m) occurring today
  const leads = config.TIMED_EVENT_LEAD_MINUTES || [60, 15];
  for (const ev of todayNotices?.otherEvents || []) {
    if (ev.allDay || !/^\d{1,2}:\d{2}$/.test(String(ev.time || ''))) continue;
    const evMin = parseHHMMToMinutes(ev.time);
    for (const leadMin of leads) {
      const triggerMin = evMin - leadMin;
      if (triggerMin < 0) continue;
      rawSlots.push({
        slot: `cal_${ev._id || ev.title}_${leadMin}`,
        timeHHMM: formatMinutesToHHMM(triggerMin),
        type: 'CALENDAR_SOON',
        priorityGroup: 'events',
        deepLinkPath: '/calendar',
        subContext: {
          eventTitle: ev.title,
          eventDate: localDate,
          eventTime: ev.time,
          leadText: leadMin >= 60 ? 'In 1 hour' : `In ${leadMin} minutes`,
        },
      });
    }
  }

  // Expand each slot through suppression, quiet hours, dedupe, and catch-up timing
  const localWeekdayNum = Number.isInteger(dayPlan?.weekday)
    ? dayPlan.weekday
    : new Date(`${localDate}T12:00:00Z`).getUTCDay();
  const expandedItems = [];

  for (const raw of rawSlots) {
    if (raw.weekdayOnly !== undefined && raw.weekdayOnly !== localWeekdayNum) {
      suppressed.push({ slot: raw.slot, timeHHMM: raw.timeHHMM, type: raw.type, reason: 'wrong_weekday' });
      continue;
    }

    if (raw.type === 'TOMORROW_NOTICES') {
      const bdays = tomorrowNotices?.birthdays || [];
      const cath = tomorrowNotices?.catholicEvents || [];
      const other = tomorrowNotices?.otherEvents || [];
      if (bdays.length === 0 && cath.length === 0 && other.length === 0) {
        suppressed.push({ slot: raw.slot, timeHHMM: raw.timeHHMM, type: raw.type, reason: 'no_notices_tomorrow' });
        continue;
      }
      bdays.forEach((b, idx) => {
        expandedItems.push({
          slot: `${raw.slot}_bday_${idx}`,
          timeHHMM: raw.timeHHMM,
          concreteType: 'BIRTHDAY',
          subContext: { personTitle: b.title, targetDate: tomorrowDateKey, whenLabel: 'tomorrow' },
        });
      });
      cath.forEach((c, idx) => {
        expandedItems.push({
          slot: `${raw.slot}_cath_${idx}`,
          timeHHMM: raw.timeHHMM,
          concreteType: 'CATHOLIC_EVENT',
          subContext: {
            feastTitle: c.title,
            feastDate: tomorrowDateKey,
            feastNote: c.note || (c.isObligation ? 'Check locally with your Diocese/Parish.' : 'Liturgical observance.'),
          },
        });
      });
      other.forEach((o, idx) => {
        expandedItems.push({
          slot: `${raw.slot}_ev_${idx}`,
          timeHHMM: raw.timeHHMM,
          concreteType: 'CALENDAR_SOON',
          subContext: {
            eventTitle: o.title,
            eventDate: tomorrowDateKey,
            eventTime: o.allDay ? 'All day' : o.time || '09:00',
            leadText: 'Tomorrow',
          },
        });
      });
      continue;
    }

    let concreteType = raw.type;
    if (raw.type === 'TRAINING_OR_REST') {
      concreteType = dayPlan.isRest ? 'REST_DAY' : 'TRAINING_TODAY';
    }

    expandedItems.push({
      slot: raw.slot,
      timeHHMM: raw.timeHHMM,
      concreteType,
      rawType: raw.type,
      subContext: raw.subContext || {},
    });
  }

  for (const item of expandedItems) {
    let concreteType = item.concreteType;

    if (isMuted) {
      suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'channel_muted' });
      continue;
    }

    // Pause suppression (pauses push-up/workout challenges & nudges while preserving prayer/birthdays/events/CS/lang)
    if (
      doneState.isPaused &&
      ['TRAINING_TODAY', 'TRAINING_NUDGE_1', 'TRAINING_NUDGE_2', 'TRAINING_NUDGE_3', 'DAILY_CHALLENGE', 'BENCHMARK_INVITE'].includes(concreteType)
    ) {
      suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'paused_for_recovery' });
      continue;
    }

    if (['TRAINING_NUDGE_1', 'TRAINING_NUDGE_2', 'TRAINING_NUDGE_3'].includes(concreteType)) {
      if (dayPlan.isRest) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'rest_day' });
        continue;
      }
      if (doneState.workoutDone) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'workout_already_done' });
        continue;
      }
      if (doneState.activeSnoozes.has('workout')) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'workout_snoozed' });
        continue;
      }
    }

    if (concreteType === 'DAILY_CHALLENGE' && (dayPlan.isRest || !dailyChallenge)) {
      suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'rest_day' });
      continue;
    }

    if (concreteType === 'CS_TRACK' || concreteType === 'CS_TRACK_2') {
      if (doneState.csDone) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'cs_already_done' });
        continue;
      }
      if (doneState.activeSnoozes.has('cs')) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'cs_snoozed' });
        continue;
      }
    }

    if (concreteType === 'LANGUAGES' || concreteType === 'LANGUAGES_2') {
      if (doneState.langDone) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'languages_already_done' });
        continue;
      }
      if (doneState.activeSnoozes.has('lang')) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'languages_snoozed' });
        continue;
      }
    }

    if (['CHESS_1', 'CHESS_2', 'CHESS_3'].includes(concreteType)) {
      const level = Number(concreteType.slice(-1)) || 1;
      const chess = doneState.chessHabit;
      if (doneState.activeSnoozes.has('chess')) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'chess_snoozed' });
        continue;
      }
      if (!chess.shouldNotify) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'chess_compliant' });
        continue;
      }
      if (!chess.allowedLevels.includes(level)) {
        suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'chess_level_cap_reached' });
        continue;
      }
      concreteType = `${chess.messageTypePrefix}_${level}`;
    }

    const skipped =
      doneState.skippedTypes.has(`${concreteType}_${localDate}`) ||
      doneState.skippedTypes.has(`${item.rawType}_${localDate}`) ||
      (concreteType === 'TRAINING_TODAY' && doneState.skippedTypes.has(`training_${localDate}`));
    if (skipped) {
      suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'skipped_by_user' });
      continue;
    }

    // Quiet hours check
    const checkClockHHMM = projectFullDay ? item.timeHHMM : nowInfo.localTimeHHMM;
    if (isTimeInQuietHours(checkClockHHMM, quietStart, quietEnd)) {
      suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'quiet_hours' });
      continue;
    }

    const dedupeKey = buildCoachingDedupeKey(concreteType, localDate, item.slot);
    if (deliveredSet.has(dedupeKey)) {
      suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, dedupeKey, reason: 'already_delivered' });
      continue;
    }

    let isLateCatchUp = false;
    if (!projectFullDay) {
      const timing = evaluateSlotTiming({
        slotHHMM: item.timeHHMM,
        nowHHMM: nowInfo.localTimeHHMM,
        graceWindowMinutes,
      });
      if (!timing.due) {
        if (timing.reason === 'stale_past_grace_window') {
          suppressed.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, reason: 'stale_past_grace_window' });
        } else {
          upcomingToday.push({ slot: item.slot, timeHHMM: item.timeHHMM, type: concreteType, dedupeKey });
        }
        continue;
      }
      isLateCatchUp = timing.isLateCatchUp;
    }

    const historyFamily =
      concreteType === 'CS_TRACK_2' ? 'CS_TRACK' : concreteType === 'LANGUAGES_2' ? 'LANGUAGES' : concreteType;
    const recentVariants = recentVariantsByType.get(historyFamily) || recentVariantsByType.get(concreteType) || [];

    const rendered = renderCoachingMessage({
      type: concreteType,
      context: { ...renderContext, ...(item.subContext || {}) },
      recentVariantIndices: recentVariants,
      isLateCatchUp,
    });

    dueOrProjected.push({
      slot: item.slot,
      timeHHMM: item.timeHHMM,
      concreteType,
      historyFamily,
      dedupeKey,
      isLateCatchUp,
      rendered,
      priority: rendered.priority,
    });
  }

  // Sort by priority (lower weight wins) then chronological timeHHMM
  dueOrProjected.sort((a, b) => a.priority - b.priority || a.timeHHMM.localeCompare(b.timeHHMM));

  const remainingBudget = Math.max(0, dailyBudget - Math.max(0, Number(sentCountToday) || 0));
  const selected = [];
  for (let i = 0; i < dueOrProjected.length; i += 1) {
    const cand = dueOrProjected[i];
    if (selected.length < remainingBudget) {
      selected.push(cand);
    } else {
      suppressed.push({
        slot: cand.slot,
        timeHHMM: cand.timeHHMM,
        type: cand.concreteType,
        dedupeKey: cand.dedupeKey,
        reason: 'daily_budget_exceeded',
      });
    }
  }

  // Re-sort selected in chronological clock order for clean display/dispatch
  selected.sort((a, b) => a.timeHHMM.localeCompare(b.timeHHMM) || a.priority - b.priority);
  upcomingToday.sort((a, b) => a.timeHHMM.localeCompare(b.timeHHMM));

  return {
    localDate,
    localTimeHHMM: nowInfo.localTimeHHMM,
    quietStart,
    quietEnd,
    dailyBudget,
    sentCountToday,
    selected,
    suppressed,
    upcomingToday,
  };
}

/**
 * Executes one scheduler tick across all enabled users under atomic MongoDB lock.
 */
export async function runTelegramCoachingTick({
  now = getNowDate(),
  fetchImpl = fetch,
  sleepFn = null,
  tokenOverride = null,
  skipRatePace = false,
  userIdFilter = null,
  bypassSchedulerFlag = false,
} = {}) {
  const schedulerEnabled =
    bypassSchedulerFlag ||
    Boolean(env.TELEGRAM_SCHEDULER_ENABLED) ||
    String(process.env.TELEGRAM_SCHEDULER_ENABLED || '').toLowerCase() === 'true';

  if (!schedulerEnabled) {
    return { ok: true, skipped: true, reason: 'scheduler_disabled', sentCount: 0 };
  }

  if (!tokenOverride) {
    assertTelegramSchedulerEnvReady({
      TELEGRAM_SCHEDULER_ENABLED: true,
      TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN ?? env.TELEGRAM_BOT_TOKEN,
      DEFAULT_TZ: process.env.DEFAULT_TZ ?? env.DEFAULT_TZ,
    });
  }

  const tsNow = now instanceof Date ? now : new Date(now);
  const ownerId = `pid:${process.pid}:${tsNow.getTime()}:${Math.random().toString(36).slice(2, 6)}`;
  const lockRes = await acquireSchedulerLock({ ownerId, now: tsNow });
  if (!lockRes.acquired) {
    return { ok: true, skipped: true, reason: 'lock_held', sentCount: 0 };
  }

  const results = [];
  let totalSent = 0;
  let failureCount = 0;

  try {
    await TelegramBotState.updateOne({ key: 'primary' }, { $set: { lastTickAt: tsNow } }, { upsert: true });

    const query = { 'channels.telegram.enabled': true };
    if (userIdFilter) query.userId = userIdFilter;
    const settings = await CsNotificationSetting.find(query).lean();

    for (const setting of settings) {
      const chatId = String(setting?.channels?.telegram?.chatId || env.TELEGRAM_CHAT_ID || '').trim();
      if (!chatId) continue;

      const tz = sanitizeTimezone(setting?.timezone || env.DEFAULT_TZ || TELEGRAM_COACHING_CONFIG.TIMEZONE);
      const nowInfo = getAuthoritativeNow(tz, tsNow);
      const cutoff14d = new Date(tsNow.getTime() - (TELEGRAM_COACHING_CONFIG.VARIANT_NO_REPEAT_DAYS || 14) * 86400000);

      const recentDeliveries = await TelegramDelivery.find({
        userId: setting.userId,
        status: 'sent',
        isDryRun: { $ne: true },
        createdAt: { $gte: cutoff14d },
      })
        .select('idempotencyKey type variantIndex sentAt')
        .sort({ sentAt: -1 })
        .lean();

      const deliveredSet = new Set();
      let sentCountToday = 0;
      const recentVariantsByType = new Map();

      for (const deliv of recentDeliveries) {
        if (deliv.idempotencyKey) deliveredSet.add(deliv.idempotencyKey);
        if (
          deliv.sentAt &&
          String(deliv.idempotencyKey || '').startsWith('coach:') &&
          getAuthoritativeNow(tz, deliv.sentAt).localDate === nowInfo.localDate
        ) {
          sentCountToday += 1;
        }
        if (deliv.type && Number.isInteger(deliv.variantIndex)) {
          const list = recentVariantsByType.get(deliv.type) || [];
          if (!list.includes(deliv.variantIndex)) list.push(deliv.variantIndex);
          recentVariantsByType.set(deliv.type, list);
          if (deliv.type === 'CS_TRACK_2' || deliv.type === 'CS_TRACK') {
            const cList = recentVariantsByType.get('CS_TRACK') || [];
            if (!cList.includes(deliv.variantIndex)) cList.push(deliv.variantIndex);
            recentVariantsByType.set('CS_TRACK', cList);
          }
          if (deliv.type === 'LANGUAGES_2' || deliv.type === 'LANGUAGES') {
            const lList = recentVariantsByType.get('LANGUAGES') || [];
            if (!lList.includes(deliv.variantIndex)) lList.push(deliv.variantIndex);
            recentVariantsByType.set('LANGUAGES', lList);
          }
        }
      }

      const contextBundle = await buildUserCoachingContext(setting.userId, { now: tsNow, setting });
      const evaluation = evaluateCoachingCandidates({
        contextBundle,
        now: tsNow,
        deliveredSet,
        sentCountToday,
        recentVariantsByType,
        projectFullDay: false,
      });

      for (const item of evaluation.selected) {
        const scheduledFor = new Date(`${nowInfo.localDate}T${item.timeHHMM}:00+01:00`);
        const sendRes = await sendModuleTelegramNotification({
          userId: setting.userId,
          source: item.rendered.source,
          type: item.rendered.type,
          variantIndex: item.rendered.variantIndex,
          scheduledFor,
          isLateCatchUp: item.isLateCatchUp,
          priority: item.rendered.priority,
          title: item.rendered.title,
          text: item.rendered.text,
          deepLinkPath: item.rendered.deepLinkPath,
          replyMarkup: item.rendered.replyMarkup,
          idempotencyKey: item.dedupeKey,
          quietStartOverride: evaluation.quietStart,
          quietEndOverride: evaluation.quietEnd,
          dailyCapOverride: evaluation.dailyBudget,
          fetchImpl,
          sleepFn,
          tokenOverride,
          skipRatePace,
          now: tsNow,
        });

        results.push({
          userId: String(setting.userId),
          type: item.rendered.type,
          slot: item.slot,
          dedupeKey: item.dedupeKey,
          isLateCatchUp: item.isLateCatchUp,
          ok: Boolean(sendRes.ok),
          skipped: Boolean(sendRes.skipped),
          code: sendRes.code || null,
        });

        if (sendRes.ok && !sendRes.skipped) {
          totalSent += 1;
          deliveredSet.add(item.dedupeKey);
          const famList = recentVariantsByType.get(item.historyFamily) || [];
          famList.unshift(item.rendered.variantIndex);
          recentVariantsByType.set(item.historyFamily, famList);

          if (item.rendered.type === 'BENCHMARK_INVITE') {
            await CsNotificationSetting.updateOne(
              { userId: setting.userId },
              { $set: { 'coaching.northStar.lastBenchmarkOfferedDate': nowInfo.localDate } }
            );
          }
        } else if (!sendRes.skipped) {
          failureCount += 1;
        }
      }
    }

    if (failureCount > 0 && totalSent === 0) {
      const updatedState = await TelegramBotState.findOneAndUpdate(
        { key: 'primary' },
        { $inc: { consecutiveFailures: 1 } },
        { upsert: true, new: true }
      ).lean();

      const failures = Number(updatedState?.consecutiveFailures || 0);
      const lastAlertMs = updatedState?.lastFailureAlertAt
        ? new Date(updatedState.lastFailureAlertAt).getTime()
        : 0;
      const alertCooldownOk = !lastAlertMs || tsNow.getTime() - lastAlertMs > 6 * 3600000;
      const fallbackChatId = String(env.TELEGRAM_CHAT_ID || '').trim() ||
        String(settings[0]?.channels?.telegram?.chatId || '').trim();

      if (failures >= 3 && alertCooldownOk && fallbackChatId) {
        const alertRes = await telegramService
          .sendMessage(
            fallbackChatId,
            `Telegram coaching delivery experienced ${failures} consecutive send failures. Check /status and server logs.`,
            {
              userId: settings[0]?.userId || null,
              configuredChatId: fallbackChatId,
              title: '[Room Zero] Scheduler Alert',
              idempotencyKey: null,
              fetchImpl,
              sleepFn,
              tokenOverride,
              skipRatePace: true,
            }
          )
          .catch(() => null);
        if (alertRes?.ok) {
          await TelegramBotState.updateOne(
            { key: 'primary' },
            { $set: { lastFailureAlertAt: tsNow } }
          );
        }
      }
    } else if (totalSent > 0) {
      await TelegramBotState.updateOne(
        { key: 'primary' },
        { $set: { consecutiveFailures: 0, lastError: '' } }
      );
    }
  } finally {
    await releaseSchedulerLock({ ownerId });
  }

  return { ok: true, skipped: false, sentCount: totalSent, failureCount, results };
}

/**
 * Generates an accurate N-day local-time schedule projection (including suppressed slots)
 * without sending any network requests.
 */
export async function buildDryRunReportForNextDays({
  userId,
  days = 7,
  now = getNowDate(),
} = {}) {
  const setting = (await CsNotificationSetting.findOne({ userId }).lean()) || {
    timezone: TELEGRAM_COACHING_CONFIG.TIMEZONE,
    coaching: {},
  };
  const user = await User.findById(userId).select('name email timezone').lean();
  const tz = sanitizeTimezone(setting?.timezone || user?.timezone || TELEGRAM_COACHING_CONFIG.TIMEZONE);
  const startLocalDate = getAuthoritativeNow(tz, now).localDate;

  const recentVariantsByType = new Map();
  const reportDays = [];
  let simSetting = {
    ...setting,
    coaching: {
      ...(setting.coaching || {}),
      northStar: { ...(setting.coaching?.northStar || {}) },
    },
  };

  for (let offset = 0; offset < days; offset += 1) {
    const targetLocalDate = addDaysToLocalDate(startLocalDate, offset);
    // Construct UTC Date corresponding to 06:00 Africa/Porto-Novo (UTC+1 -> 05:00Z)
    const dayNow = new Date(`${targetLocalDate}T05:00:00Z`);
    const contextBundle = await buildUserCoachingContext(userId, { now: dayNow, setting: simSetting, user });
    const evalRes = evaluateCoachingCandidates({
      contextBundle,
      now: dayNow,
      deliveredSet: new Set(),
      sentCountToday: 0,
      recentVariantsByType,
      projectFullDay: true,
    });

    for (const item of evalRes.selected) {
      const list = recentVariantsByType.get(item.historyFamily) || [];
      list.unshift(item.rendered.variantIndex);
      recentVariantsByType.set(item.historyFamily, list.slice(0, 14));
      if (item.rendered.type === 'BENCHMARK_INVITE') {
        simSetting = {
          ...simSetting,
          coaching: {
            ...simSetting.coaching,
            northStar: {
              ...simSetting.coaching.northStar,
              lastBenchmarkOfferedDate: targetLocalDate,
            },
          },
        };
      }
    }

    reportDays.push({
      localDate: targetLocalDate,
      weekdayName: contextBundle.dayPlan.dayName,
      dayType: contextBundle.dayPlan.dayType,
      focusLabel: contextBundle.dayPlan.focusLabel,
      rosarySetName: contextBundle.rosary.setName,
      chessSummary: `${contextBundle.doneState.chessHabit.totalCount}/${contextBundle.doneState.chessHabit.requiredDays} (${contextBundle.doneState.chessHabit.state})`,
      scheduled: evalRes.selected.map((s) => ({
        timeHHMM: s.timeHHMM,
        type: s.rendered.type,
        title: s.rendered.title,
        variantIndex: s.rendered.variantIndex,
        priority: s.priority,
        dedupeKey: s.dedupeKey,
      })),
      suppressed: evalRes.suppressed,
    });
  }

  return {
    timezone: tz,
    startLocalDate,
    days: reportDays,
  };
}

/**
 * Returns live scheduler health, Chess rolling state, NORTH_STAR PBs, and next 5 scheduled messages.
 */
export async function getCoachStatusSnapshot(userId, { now = getNowDate() } = {}) {
  const [contextBundle, botState] = await Promise.all([
    buildUserCoachingContext(userId, { now }),
    TelegramBotState.findOne({ key: 'primary' }).lean(),
  ]);

  const tz = contextBundle.tz;
  const startOfWindow = new Date(contextBundle.nowInfo.epochMs - 48 * 3600000);
  const deliveries = await TelegramDelivery.find({
    userId,
    status: 'sent',
    isDryRun: { $ne: true },
    sentAt: { $gte: startOfWindow },
  })
    .select('idempotencyKey sentAt')
    .lean();

  const deliveredSet = new Set();
  let sentCountToday = 0;
  for (const d of deliveries) {
    if (d.idempotencyKey) deliveredSet.add(d.idempotencyKey);
    if (
      d.sentAt &&
      String(d.idempotencyKey || '').startsWith('coach:') &&
      getAuthoritativeNow(tz, d.sentAt).localDate === contextBundle.localDate
    ) {
      sentCountToday += 1;
    }
  }

  const evalRes = evaluateCoachingCandidates({
    contextBundle,
    now,
    deliveredSet,
    sentCountToday,
    projectFullDay: false,
  });

  const nextFive = [...evalRes.selected.map((s) => ({ timeHHMM: s.timeHHMM, type: s.rendered.type })), ...evalRes.upcomingToday]
    .sort((a, b) => a.timeHHMM.localeCompare(b.timeHHMM))
    .slice(0, 5);

  return {
    localDate: contextBundle.localDate,
    localTimeHHMM: contextBundle.nowInfo.localTimeHHMM,
    localTime12h: contextBundle.nowInfo.localTime12h,
    timezone: tz,
    schedulerEnabled:
      Boolean(env.TELEGRAM_SCHEDULER_ENABLED) ||
      String(process.env.TELEGRAM_SCHEDULER_ENABLED || '').toLowerCase() === 'true',
    lastTickAt: botState?.lastTickAt || null,
    isPaused: contextBundle.doneState.isPaused,
    pausedUntil: contextBundle.doneState.pausedUntil,
    chessHabit: contextBundle.doneState.chessHabit,
    northStarSummary: contextBundle.northStarText,
    dayPlan: contextBundle.dayPlan,
    sentCountToday,
    dailyBudget: evalRes.dailyBudget,
    nextScheduled: nextFive,
  };
}

/**
 * Starts the unified coaching tick interval (only active when TELEGRAM_SCHEDULER_ENABLED=true).
 * Fails loudly at startup if enabled without TELEGRAM_BOT_TOKEN or DEFAULT_TZ.
 */
export function startTelegramCoachingScheduler({ intervalMs = 60000 } = {}) {
  const ready = assertTelegramSchedulerEnvReady();
  if (!ready.enabled) {
    console.log('[Telegram Coaching Scheduler] Off (TELEGRAM_SCHEDULER_ENABLED=false).');
    return;
  }

  if (coachingTimer) return;
  console.log(`[Telegram Coaching Scheduler] Started (${ready.timezone}, every ${Math.round(intervalMs / 1000)}s).`);

  setTimeout(() => {
    runTelegramCoachingTick().catch((err) => {
      console.error('[Telegram Coaching Scheduler] Initial tick failed:', err.message);
    });
  }, 5000).unref();

  coachingTimer = setInterval(() => {
    runTelegramCoachingTick().catch((err) => {
      console.error('[Telegram Coaching Scheduler] Tick failed:', err.message);
    });
  }, intervalMs);

  if (coachingTimer.unref) coachingTimer.unref();
}

export function stopTelegramCoachingScheduler() {
  if (coachingTimer) {
    clearInterval(coachingTimer);
    coachingTimer = null;
  }
}
