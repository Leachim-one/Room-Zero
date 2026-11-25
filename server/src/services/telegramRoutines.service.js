import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { DayLog } from '../models/DayLog.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { CalendarEvent } from '../models/CalendarEvent.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { User } from '../models/User.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import { isFeatureEnabledForUser } from './featureToggleGuard.service.js';
import { sendModuleTelegramNotification } from './telegramComposer.service.js';
import { ApiError } from '../utils/ApiError.js';

export const MIN_SLEEP_MINUTES = 420; // Mandatory >= 7 hours of sleep in any schedule

export function parseHHMMToMinutes(hhmm = '06:30') {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function minutesToHHMM(totalMin) {
  const norm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeSleepDurationMinutes(bedMin, wakeMin) {
  const diff = (wakeMin - bedMin + 1440) % 1440;
  return diff === 0 ? 1440 : diff;
}

function medianNumber(arr = []) {
  if (!arr.length) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

/**
 * Deterministically recommends a bedtime, wake time (>= 7h sleep enforced), and optimal activity windows
 * from observed task timestamps + user internship/workout constraints.
 */
export function computeRecommendedSleepAndActivitySchedule({
  firstActivityMinutes = [],
  lastActivityMinutes = [],
  completionMinutes = [],
  internshipDays = ['Mon', 'Wed', 'Fri'],
  internshipWindow = '09:00-14:00',
  preferredWakeHHMM = null,
  preferredBedtimeHHMM = null,
} = {}) {
  const medFirst = medianNumber(firstActivityMinutes);
  const medLast = medianNumber(lastActivityMinutes);
  const medPeak = medianNumber(completionMinutes);

  // Baseline wake: respect observed morning pattern or safe 06:30 anchor (bounded 05:30..08:30)
  let wakeMin = preferredWakeHHMM ? parseHHMMToMinutes(preferredWakeHHMM) : null;
  if (wakeMin === null) {
    wakeMin = medFirst !== null ? Math.max(330, Math.min(480, medFirst - 30)) : 390; // 06:30 default
  }

  let bedMin = preferredBedtimeHHMM ? parseHHMMToMinutes(preferredBedtimeHHMM) : null;
  if (bedMin === null) {
    const candidateBed = medLast !== null ? Math.max(1290, Math.min(1425, medLast + 30)) : 1350; // 22:30 default
    bedMin = candidateBed;
  }

  let sleepDurationMin = computeSleepDurationMinutes(bedMin, wakeMin);
  let sleepAdjusted = false;
  let sleepGuardNote = '';

  if (sleepDurationMin < MIN_SLEEP_MINUTES) {
    // Move bedtime earlier so wake time still respects morning prep AND guarantees >= 7 hours sleep
    bedMin = (wakeMin - MIN_SLEEP_MINUTES + 1440) % 1440;
    sleepDurationMin = MIN_SLEEP_MINUTES;
    sleepAdjusted = true;
    sleepGuardNote =
      'Adjusted bedtime earlier to guarantee at least 7 hours of sleep (420 min minimum health & memory rule).';
  }

  // Optimal study block outside internship window
  const [internStartStr, internEndStr] = String(internshipWindow || '09:00-14:00').split('-');
  const internStartMin = parseHHMMToMinutes(internStartStr) ?? 540;
  const internEndMin = parseHHMMToMinutes(internEndStr) ?? 840;

  let peakStartMin = medPeak !== null ? Math.max(0, medPeak - 45) : 1110; // default 18:30
  // Shift peak block out of internship hours if overlapping
  if (peakStartMin >= internStartMin - 30 && peakStartMin < internEndMin) {
    peakStartMin = internEndMin + 90; // 90m post-internship decompression before study
  }
  const peakEndMin = Math.min(bedMin > 720 ? bedMin - 60 : 1260, peakStartMin + 90);
  const peakFocusWindow = `${minutesToHHMM(peakStartMin)}-${minutesToHHMM(peakEndMin)}`;

  const reasoningParts = [];
  if (medFirst !== null || medLast !== null) {
    reasoningParts.push(
      `Observed pattern: first activity around ${minutesToHHMM(medFirst ?? wakeMin + 30)}, last activity around ${minutesToHHMM(medLast ?? bedMin - 30)}.`
    );
  } else {
    reasoningParts.push('Using balanced beginner baseline until more daily study/workout logs accumulate.');
  }
  reasoningParts.push(
    `Internship days (${(internshipDays || []).join(', ') || 'none set'} ${internshipWindow}) kept clear; primary focus placed in ${peakFocusWindow}.`
  );
  reasoningParts.push(`Sleep protected at ${(sleepDurationMin / 60).toFixed(1)}h (${minutesToHHMM(bedMin)} -> ${minutesToHHMM(wakeMin)}).`);
  if (sleepAdjusted) reasoningParts.push(sleepGuardNote);

  return {
    recommendedWakeHHMM: minutesToHHMM(wakeMin),
    recommendedBedtimeHHMM: minutesToHHMM(bedMin),
    sleepDurationHours: Number((sleepDurationMin / 60).toFixed(2)),
    sleepAdjusted,
    sleepGuardNote,
    peakFocusWindow,
    morningWorkoutSlot: `${minutesToHHMM(wakeMin + 25)}-${minutesToHHMM(wakeMin + 60)}`,
    eveningReviewSlot: `${minutesToHHMM(bedMin > 720 ? bedMin - 45 : 1305)}-${minutesToHHMM(bedMin > 720 ? bedMin - 15 : 1335)}`,
    reasoning: reasoningParts.join(' '),
  };
}

async function gatherObservedActivityMinutes(userId, timezone) {
  const [sessions, events] = await Promise.all([
    CsStudySession.find({ userId, startedAt: { $ne: null } }).sort({ startedAt: -1 }).limit(30).lean(),
    ProgressEvent.find({ userId }).sort({ createdAt: -1 }).limit(40).lean(),
  ]);

  const byDay = new Map();
  const completionMinutes = [];

  const toLocalMin = (dateVal) => {
    try {
      const d = new Date(dateVal);
      if (Number.isNaN(d.getTime())) return null;
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour12: false,
      }).formatToParts(d);
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      const dayKey = `${map.year}-${map.month}-${map.day}`;
      const mins = Number(map.hour) * 60 + Number(map.minute);
      return { dayKey, mins };
    } catch {
      return null;
    }
  };

  for (const s of sessions) {
    const loc = toLocalMin(s.startedAt);
    if (!loc) continue;
    const arr = byDay.get(loc.dayKey) || [];
    arr.push(loc.mins);
    byDay.set(loc.dayKey, arr);
    if (s.status === 'completed') completionMinutes.push(loc.mins);
  }

  for (const ev of events) {
    const loc = toLocalMin(ev.createdAt);
    if (!loc) continue;
    const arr = byDay.get(loc.dayKey) || [];
    arr.push(loc.mins);
    byDay.set(loc.dayKey, arr);
    completionMinutes.push(loc.mins);
  }

  const firstActivityMinutes = [];
  const lastActivityMinutes = [];
  for (const arr of byDay.values()) {
    firstActivityMinutes.push(Math.min(...arr));
    lastActivityMinutes.push(Math.max(...arr));
  }

  return { firstActivityMinutes, lastActivityMinutes, completionMinutes };
}

export async function getTelegramRoutinesOverview(userId, tzInput = 'Africa/Lagos') {
  const tz = sanitizeTimezone(tzInput);
  const [setting, observed] = await Promise.all([
    CsNotificationSetting.findOne({ userId }),
    gatherObservedActivityMinutes(userId, tz),
  ]);

  const savedRoutine = setting?.routine?.toObject?.() || setting?.routine || {};
  const rec = computeRecommendedSleepAndActivitySchedule({
    ...observed,
    internshipDays: savedRoutine.internshipDays || ['Mon', 'Wed', 'Fri'],
    internshipWindow: savedRoutine.internshipWindow || '09:00-14:00',
  });

  return {
    routine: {
      morningEnabled: savedRoutine.morningEnabled ?? true,
      nightEnabled: savedRoutine.nightEnabled ?? true,
      wakeTimeHHMM: savedRoutine.wakeTimeHHMM || rec.recommendedWakeHHMM,
      bedtimeHHMM: savedRoutine.bedtimeHHMM || rec.recommendedBedtimeHHMM,
      internshipDays: savedRoutine.internshipDays || ['Mon', 'Wed', 'Fri'],
      internshipWindow: savedRoutine.internshipWindow || '09:00-14:00',
      peakFocusWindow: savedRoutine.peakFocusWindow || rec.peakFocusWindow,
    },
    recommendation: rec,
  };
}

export async function updateTelegramRoutines(userId, patch = {}, tzInput = 'Africa/Lagos') {
  const tz = sanitizeTimezone(tzInput);
  let setting = await CsNotificationSetting.findOne({ userId });
  if (!setting) {
    setting = await CsNotificationSetting.create({ userId, timezone: tz });
  }

  const prev = setting.routine?.toObject?.() || setting.routine || {};
  const wakeTimeHHMM = patch.wakeTimeHHMM || prev.wakeTimeHHMM || '06:30';
  const bedtimeHHMM = patch.bedtimeHHMM || prev.bedtimeHHMM || '22:30';
  const wakeMin = parseHHMMToMinutes(wakeTimeHHMM);
  const bedMin = parseHHMMToMinutes(bedtimeHHMM);

  if (wakeMin === null || bedMin === null) {
    throw ApiError.badRequest('Wake time and bedtime must use 24-hour HH:MM format.');
  }

  const observed = await gatherObservedActivityMinutes(userId, tz);
  const checked = computeRecommendedSleepAndActivitySchedule({
    ...observed,
    internshipDays: Array.isArray(patch.internshipDays) ? patch.internshipDays : prev.internshipDays,
    internshipWindow: patch.internshipWindow || prev.internshipWindow || '09:00-14:00',
    preferredWakeHHMM: wakeTimeHHMM,
    preferredBedtimeHHMM: bedtimeHHMM,
  });

  // Always enforce >= 7h sleep window even on custom manual saves
  const safeBed = checked.recommendedBedtimeHHMM;
  const safeWake = checked.recommendedWakeHHMM;

  setting.routine = {
    morningEnabled: patch.morningEnabled ?? prev.morningEnabled ?? true,
    nightEnabled: patch.nightEnabled ?? prev.nightEnabled ?? true,
    wakeTimeHHMM: safeWake,
    bedtimeHHMM: safeBed,
    internshipDays: Array.isArray(patch.internshipDays)
      ? patch.internshipDays
      : prev.internshipDays || ['Mon', 'Wed', 'Fri'],
    internshipWindow: patch.internshipWindow || prev.internshipWindow || '09:00-14:00',
    recommendedWakeHHMM: checked.recommendedWakeHHMM,
    recommendedBedtimeHHMM: checked.recommendedBedtimeHHMM,
    recommendedReasoning: checked.reasoning,
    peakFocusWindow: patch.peakFocusWindow || checked.peakFocusWindow,
    lastMorningSentDate: prev.lastMorningSentDate || '',
    lastNightSentDate: prev.lastNightSentDate || '',
  };

  // Sync quiet hours cleanly with bedtime -> wakeTime
  setting.schedule = {
    ...(setting.schedule?.toObject?.() || setting.schedule || {}),
    quietHoursStart: safeBed,
    quietHoursEnd: safeWake,
  };

  await setting.save();
  return {
    routine: setting.routine,
    sleepAdjusted: checked.sleepAdjusted,
    sleepGuardNote: checked.sleepGuardNote,
    recommendation: checked,
  };
}

export async function buildMorningRoutineBrief(userId, tzInput = 'Africa/Lagos', { wokenConfirmed = false } = {}) {
  const tz = sanitizeTimezone(tzInput);
  const nowObj = getAuthoritativeNow(tz);
  const [user, stages, bwProg, calEvents, bfEnabled, overview] = await Promise.all([
    User.findById(userId).select('name').lean(),
    CsStageProgress.find({ userId }).sort({ order: 1 }).lean(),
    BodyweightProgram.findOne({ userId, isActive: true }).sort({ generatedAt: -1 }).lean(),
    CalendarEvent.find({ userId, date: nowObj.localDate }).sort({ time: 1 }).limit(3).lean().catch(() => []),
    isFeatureEnabledForUser(userId, 'bodyweight'),
    getTelegramRoutinesOverview(userId, tz),
  ]);

  const activeStage =
    stages.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
    stages[0];
  const stageOrder = Number(activeStage?.order || 1);
  const suggestedMins = stageOrder <= 4 ? 45 : 60;

  const lines = [
    wokenConfirmed
      ? `Good morning, ${user?.name || 'Engineer'}! Congrats on being up and moving early.`
      : `Good morning, ${user?.name || 'Engineer'}! Here is your plan for ${nowObj.weekday}, ${nowObj.formattedDate}.`,
    '',
    `CS Focus (Stage ${stageOrder}): ${activeStage?.title || 'JavaScript Basics I'}`,
    `Suggested Timer: "Start a ${suggestedMins} minute timer" during peak window (${overview.routine.peakFocusWindow}).`,
  ];

  if (bfEnabled) {
    const todayIdx = new Date(nowObj.epochMs).getDay();
    const todayPlan = bwProg?.schedule?.find((d) => d.dayIndex === todayIdx);
    if (todayPlan) {
      lines.push(
        todayPlan.isRest
          ? `Body Forge: Active recovery / mobility day.`
          : `Body Forge (${overview.recommendation.morningWorkoutSlot}): ${todayPlan.focus} (${todayPlan.exercises?.length || 0} exercises).`
      );
    }
  }

  if (calEvents.length > 0) {
    lines.push(`Calendar Today: ${calEvents.map((e) => `${e.time || 'All day'} ${e.title}`).join('; ')}`);
  }

  lines.push(`Sleep Target Protected: Rest by ${overview.routine.bedtimeHHMM} (>=7h before ${overview.routine.wakeTimeHHMM} wake).`);

  return {
    title: 'Good Morning & Today Plan',
    text: lines.join('\n'),
    deepLinkPath: '/cs',
  };
}

export async function buildGoodNightRecap(userId, tzInput = 'Africa/Lagos') {
  const tz = sanitizeTimezone(tzInput);
  const nowObj = getAuthoritativeNow(tz);
  const [user, dayLog, sessionsToday, stages, overview] = await Promise.all([
    User.findById(userId).select('name').lean(),
    DayLog.findOne({ userId, date: nowObj.localDate }).lean(),
    CsStudySession.find({ userId, localDate: nowObj.localDate }).lean(),
    CsStageProgress.find({ userId }).sort({ order: 1 }).lean(),
    getTelegramRoutinesOverview(userId, tz),
  ]);

  const completedCount = sessionsToday.filter((s) => s.status === 'completed').length;
  const activeStage =
    stages.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
    stages[0];
  const checkedItems = dayLog?.checklist ? Object.values(dayLog.checklist).filter(Boolean).length : 0;

  const text = [
    `Good night, ${user?.name || 'Engineer'}. Step away from the screen and protect your rest.`,
    `Today's Wins: ${completedCount} completed CS block(s), ${checkedItems} daily habit check(s) logged.`,
    `Tomorrow's #1 First Step: Open Stage ${activeStage?.order || 1} (${activeStage?.title || 'Core Basics'}) after morning prep (${overview.routine.wakeTimeHHMM}).`,
    `Sleep well — aim for ${overview.recommendation.sleepDurationHours}h rest until ${overview.routine.wakeTimeHHMM}.`,
  ].join('\n');

  return {
    title: 'Good Night Recap',
    text,
    deepLinkPath: '/dashboard',
  };
}

export async function dispatchMorningRoutine(userId, extraOpts = {}) {
  const setting = await CsNotificationSetting.findOne({ userId });
  if (!setting || setting.routine?.morningEnabled === false) {
    return { sent: false, reason: 'morning_routine_disabled' };
  }
  const tz = sanitizeTimezone(setting.timezone || 'Africa/Lagos');
  const today = getAuthoritativeNow(tz, extraOpts.explicitNow).localDate;
  if (!extraOpts.force && setting.routine?.lastMorningSentDate === today) {
    return { sent: false, reason: 'already_sent_today' };
  }
  const brief = await buildMorningRoutineBrief(userId, tz, { wokenConfirmed: Boolean(extraOpts.wokenConfirmed) });
  const res = await sendModuleTelegramNotification({
    userId,
    source: 'cs_track',
    title: brief.title,
    text: brief.text,
    deepLinkPath: brief.deepLinkPath,
    bypassQuietHours: Boolean(extraOpts.wokenConfirmed || extraOpts.bypassQuietHours),
    fetchImpl: extraOpts.fetchImpl || fetch,
    tokenOverride: extraOpts.tokenOverride || null,
    skipRatePace: Boolean(extraOpts.skipRatePace),
  });
  if (res?.ok && !res?.skipped) {
    await CsNotificationSetting.updateOne({ _id: setting._id }, { $set: { 'routine.lastMorningSentDate': today } });
  }
  return res;
}

export async function dispatchGoodNightRoutine(userId, extraOpts = {}) {
  const setting = await CsNotificationSetting.findOne({ userId });
  if (!setting || setting.routine?.nightEnabled === false) {
    return { sent: false, reason: 'night_routine_disabled' };
  }
  const tz = sanitizeTimezone(setting.timezone || 'Africa/Lagos');
  const today = getAuthoritativeNow(tz, extraOpts.explicitNow).localDate;
  if (!extraOpts.force && setting.routine?.lastNightSentDate === today) {
    return { sent: false, reason: 'already_sent_today' };
  }
  const recap = await buildGoodNightRecap(userId, tz);
  const res = await sendModuleTelegramNotification({
    userId,
    source: 'cs_track',
    title: recap.title,
    text: recap.text,
    deepLinkPath: recap.deepLinkPath,
    bypassQuietHours: Boolean(extraOpts.userInitiated || extraOpts.bypassQuietHours),
    fetchImpl: extraOpts.fetchImpl || fetch,
    tokenOverride: extraOpts.tokenOverride || null,
    skipRatePace: Boolean(extraOpts.skipRatePace),
  });
  if (res?.ok && !res?.skipped) {
    await CsNotificationSetting.updateOne({ _id: setting._id }, { $set: { 'routine.lastNightSentDate': today } });
  }
  return res;
}
