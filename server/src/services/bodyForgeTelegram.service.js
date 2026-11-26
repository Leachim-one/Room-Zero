import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { WellbeingLog } from '../models/WellbeingLog.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { TelegramDelivery } from '../models/TelegramDelivery.js';
import { env } from '../config/env.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import { isFeatureEnabledForUser } from './featureToggleGuard.service.js';
import { WEEKLY_SPLIT_TEMPLATE, generateWorkoutSession } from './bodyweight.service.js';
import { sendModuleTelegramNotification } from './telegramComposer.service.js';

let bfSchedulerTimer = null;

function parseMinutes(hhmm = '07:30') {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Compares planned workout day exercises against a logged WorkoutSession
 * to surface completed, missed/skipped, and partial exercises.
 */
export function detectMissedExercises({ plannedDay, session } = {}) {
  const plannedList = Array.isArray(plannedDay?.exercises) ? plannedDay.exercises : [];
  const loggedList = Array.isArray(session?.exercises) ? session.exercises : [];

  const loggedMap = new Map();
  for (const ex of loggedList) {
    if (!ex?.exerciseKey) continue;
    loggedMap.set(ex.exerciseKey, ex);
  }

  const completedExercises = [];
  const missedExercises = [];
  const skippedExercises = [];
  const partialExercises = [];

  for (const pEx of plannedList) {
    const logged = loggedMap.get(pEx.exerciseKey);
    const targetSets = Math.max(1, Number(pEx.targetSets) || 1);

    if (!logged) {
      missedExercises.push({
        exerciseKey: pEx.exerciseKey,
        name: pEx.name,
        targetSets,
        restSec: pEx.restSec || 60,
        reason: 'not_logged',
      });
      continue;
    }

    const completedSets = (logged.sets || []).filter((s) => s.completed !== false).length;
    if (logged.skipped || completedSets === 0) {
      const item = {
        exerciseKey: pEx.exerciseKey,
        name: pEx.name || logged.name,
        targetSets,
        completedSets,
        restSec: pEx.restSec || 60,
        reason: logged.skipped ? 'skipped' : 'zero_sets_completed',
      };
      missedExercises.push(item);
      if (logged.skipped) skippedExercises.push(item);
      continue;
    }

    if (completedSets < targetSets) {
      partialExercises.push({
        exerciseKey: pEx.exerciseKey,
        name: pEx.name || logged.name,
        targetSets,
        completedSets,
        restSec: pEx.restSec || 60,
      });
    } else {
      completedExercises.push({
        exerciseKey: pEx.exerciseKey,
        name: pEx.name || logged.name,
        targetSets,
        completedSets,
      });
    }
  }

  return {
    completedExercises,
    missedExercises,
    skippedExercises,
    partialExercises,
  };
}

/**
 * Resolves today's planned Body Forge workout from saved program or live fallback.
 */
export async function resolveTodayPlanForUser({ userId, dayIdx }) {
  const activeProg = await BodyweightProgram.findOne({ userId, isActive: true })
    .sort({ generatedAt: -1 })
    .lean();

  if (activeProg?.schedule?.length) {
    const found = activeProg.schedule.find((d) => d.dayIndex === dayIdx);
    if (found) return found;
  }

  const tmpl = WEEKLY_SPLIT_TEMPLATE.find((d) => d.dayIndex === dayIdx) || WEEKLY_SPLIT_TEMPLATE[0];
  if (tmpl.focus === 'rest' || tmpl.muscleGroup === 'rest') {
    return {
      ...tmpl,
      isRest: true,
      exercises: [],
      mobilityBlock: {
        title: 'Light Joint Mobility & Recovery Walk',
        durationMin: 15,
        drills: ['Shoulder circles', 'Deep squat hold', 'Thoracic rotations'],
      },
    };
  }

  try {
    const generated = await generateWorkoutSession({
      userId,
      muscleGroup: tmpl.muscleGroup,
      customFocus: tmpl.focus,
    });
    return {
      ...tmpl,
      isRest: false,
      exercises: (generated.exercises || []).map((ex) => ({
        exerciseKey: ex.exerciseKey,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        isIsometric: Boolean(ex.isIsometric),
        targetSets: Array.isArray(ex.sets) ? ex.sets.length : 3,
        targetReps: ex.sets?.[0]?.targetReps || 10,
        targetHoldSec: ex.sets?.[0]?.targetHoldSec || 0,
        restSec: ex.defaultRestSec || 60,
      })),
    };
  } catch {
    return { ...tmpl, isRest: tmpl.focus === 'rest', exercises: [] };
  }
}

export function buildWorkoutPrescriptionMessage({
  dayPlan,
  wellbeingCheckIn = null,
  localDate = '',
  todaySession = null,
  kind = 'morning',
} = {}) {
  const painSev = wellbeingCheckIn?.painSeverity || wellbeingCheckIn?.painLevel;
  const mandatoryRest =
    wellbeingCheckIn?.sessionAdjustment === 'mandatory_rest' ||
    painSev === 'sharp' ||
    (wellbeingCheckIn?.painReported && painSev !== 'mild');

  if (mandatoryRest) {
    return {
      title: `Recovery Priority (${dayPlan?.dayName || localDate})`,
      isMandatoryRest: true,
      text:
        `Never train through pain. Because you reported pain today, heavy sets are paused to protect your joints and recovery.\n\n` +
        `Today's plan: Gentle breathing, hydration, and pain-free walking/mobility only (${dayPlan?.mobilityBlock?.durationMin || 10} min max if comfortable).\n` +
        `Tap "Need Rest Today" below if you want rest mode confirmed.`,
    };
  }

  if (!dayPlan || dayPlan.isRest || dayPlan.focus === 'rest') {
    const mob = dayPlan?.mobilityBlock || {};
    return {
      title: `Rest & Recovery Day (${dayPlan?.dayName || 'Today'})`,
      isMandatoryRest: false,
      text:
        `Today (${dayPlan?.dayName || localDate}) is your scheduled Active Rest & Recovery day — rest builds muscle and protects tendons.\n\n` +
        `Optional recovery: ${mob.title || 'Light joint mobility & easy walk'} (~${mob.durationMin || 15} min).\n` +
        `Stay hydrated, hit your protein target, and sleep well for tomorrow's session.`,
    };
  }

  const exercises = Array.isArray(dayPlan.exercises) ? dayPlan.exercises : [];
  const exLines = exercises.map((ex, i) => {
    const sets = Math.max(1, Number(ex.targetSets) || 3);
    const work = ex.isIsometric
      ? `${sets} x ${ex.targetHoldSec || 30}s hold`
      : `${sets} x ${ex.targetReps || 10} reps`;
    const rest = Number(ex.restSec) || 60;
    return `${i + 1}. ${ex.name} — ${work} (Rest ${rest}s between sets)`;
  });

  const missedReport = todaySession
    ? detectMissedExercises({ plannedDay: dayPlan, session: todaySession })
    : null;

  let intro = `Today's ${dayPlan.dayName} plan: ${dayPlan.sessionType || dayPlan.focus} (~${dayPlan.targetDurationMin || 30} min).`;
  if (kind === 'evening') {
    intro = `No workout logged yet for ${dayPlan.dayName} (${dayPlan.sessionType || dayPlan.focus}). Even 2 focused rounds keep momentum alive — no guilt if you need recovery instead.`;
  } else if (kind === 'missed' && missedReport?.missedExercises?.length) {
    intro = `Quick check-in on today's ${dayPlan.dayName} session:`;
  }

  const parts = [
    intro,
    '',
    'Exercises & Rest Timers:',
    exLines.length ? exLines.join('\n') : '• Guided bodyweight sequence ready in Workout Chamber.',
  ];

  if (['lighter_volume', 'mobility_only', 'reduced_volume'].includes(wellbeingCheckIn?.sessionAdjustment)) {
    const pct = Math.round((wellbeingCheckIn.intensityReduction || 0.25) * 100);
    parts.push('', `Recovery note: Volume trimmed by ${pct}% due to fatigue check-in — stop 1-2 reps before form slips.`);
  }

  if (dayPlan.cardioBlock?.type && dayPlan.cardioBlock.type !== 'none' && dayPlan.cardioBlock.durationMin > 0) {
    parts.push('', `Finisher: ${dayPlan.cardioBlock.title} (${dayPlan.cardioBlock.durationMin} min)`);
  }

  if (missedReport) {
    if (missedReport.missedExercises.length > 0) {
      parts.push(
        '',
        `Missed / skipped exercises so far (${missedReport.missedExercises.length}):`,
        missedReport.missedExercises
          .map((m) => `• ${m.name} (${m.targetSets} sets, rest ${m.restSec}s)`)
          .join('\n')
      );
    } else if (todaySession) {
      parts.push('', 'Completed check: Every planned exercise is logged today!');
    }
  } else {
    parts.push('', 'Missed check: Session not started yet.');
  }

  return {
    title:
      kind === 'evening'
        ? `Session Check-In (${dayPlan.dayName})`
        : kind === 'missed'
        ? `Missed Exercise Check (${dayPlan.dayName})`
        : `Today's Training (${dayPlan.dayName})`,
    isMandatoryRest: false,
    text: parts.join('\n'),
  };
}

export async function sendBodyForgeWorkoutBrief({
  userId,
  kind = 'morning',
  now = new Date(),
  bypassScheduleDedup = false,
  bypassQuietHours = false,
  bypassCap = false,
  fetchImpl = fetch,
  tokenOverride = null,
  skipRatePace = false,
} = {}) {
  const bwEnabled = await isFeatureEnabledForUser(userId, 'bodyweight');
  if (!bwEnabled) {
    return { ok: false, skipped: true, code: 'feature_disabled', reason: 'Body Forge is paused in Settings.' };
  }

  const setting = await CsNotificationSetting.findOne({ userId }).lean();
  const tz = sanitizeTimezone(setting?.timezone || env.DEFAULT_TZ || 'Africa/Lagos');
  const nowObj = getAuthoritativeNow(tz, now);
  const dayIdx = new Date(nowObj.epochMs).getDay();

  const [dayPlan, wellbeingCheckIn, todaySession] = await Promise.all([
    resolveTodayPlanForUser({ userId, dayIdx }),
    WellbeingLog.findOne({ userId, date: nowObj.localDate }).sort({ createdAt: -1 }).lean(),
    WorkoutSession.findOne({ userId, date: nowObj.localDate, status: 'completed' })
      .sort({ completedAt: -1 })
      .lean(),
  ]);

  const msg = buildWorkoutPrescriptionMessage({
    dayPlan,
    wellbeingCheckIn,
    localDate: nowObj.localDate,
    todaySession,
    kind,
  });

  const idempotencyKey = bypassScheduleDedup ? null : `bf:${kind}:${nowObj.localDate}`;

  return sendModuleTelegramNotification({
    userId,
    source: 'body_forge',
    title: msg.title,
    text: msg.text,
    deepLinkPath: '/bodyweight/workout',
    idempotencyKey,
    bypassQuietHours,
    bypassCap,
    replyMarkup: {
      inline_keyboard: [
        [
          { text: '⏰ Remind in 30m', callback_data: 'bf:snooze:30' },
          { text: '🛌 Need Rest Today', callback_data: 'bf:rest_today' },
        ],
      ],
    },
    now,
    fetchImpl,
    tokenOverride,
    skipRatePace,
  });
}

export async function sendBodyForgePostWorkoutDebrief({
  userId,
  session,
  newPRs = [],
  userTimezone = 'Africa/Lagos',
  now = new Date(),
  bypassQuietHours = false,
  bypassCap = true,
  fetchImpl = fetch,
  tokenOverride = null,
  skipRatePace = false,
} = {}) {
  if (!session) return { ok: false, skipped: true, code: 'no_session' };

  const setting = await CsNotificationSetting.findOne({ userId }).lean();
  if (!setting?.channels?.telegram?.enabled) {
    return { ok: false, skipped: true, code: 'telegram_unconfigured' };
  }
  if (setting.channels.telegram?.bodyForgeSchedule?.postWorkoutDebrief === false) {
    return { ok: false, skipped: true, code: 'debrief_disabled' };
  }

  const tz = sanitizeTimezone(setting.timezone || userTimezone || 'Africa/Lagos');
  const sessionDate = session.date || getAuthoritativeNow(tz, now).localDate;
  const dayIdx = new Date(`${sessionDate}T12:00:00Z`).getUTCDay();
  const plannedDay = await resolveTodayPlanForUser({ userId, dayIdx });

  const missedReport = detectMissedExercises({ plannedDay, session });

  let totalSets = 0;
  let totalReps = 0;
  let totalHold = 0;
  for (const ex of session.exercises || []) {
    for (const s of ex.sets || []) {
      if (s.completed === false) continue;
      totalSets += 1;
      totalReps += Number(s.actualReps) || 0;
      totalHold += Number(s.actualHoldSec) || 0;
    }
  }

  const lines = [
    `Strong work finishing ${session.programName || session.muscleGroup} (~${session.durationMin || 30} min).`,
    `Completed volume: ${totalSets} sets • ${totalReps} reps${totalHold > 0 ? ` • ${totalHold}s holds` : ''} • Effort ${session.overallRPE || 7}/10.`,
  ];

  if (Array.isArray(newPRs) && newPRs.length > 0) {
    lines.push(
      `New PR(s): ${newPRs.map((p) => `${p.exercise} (${p.value} ${p.metric === 'holdSec' ? 's' : 'reps'})`).join(', ')}.`
    );
  }

  if (missedReport.missedExercises.length > 0) {
    lines.push(
      '',
      `Missed / skipped exercises from today's plan:`,
      ...missedReport.missedExercises.map((m) => `• ${m.name} (${m.targetSets} sets, rest ${m.restSec}s)`)
    );
  } else if (missedReport.partialExercises.length > 0) {
    lines.push(
      '',
      `Partial sets logged:`,
      ...missedReport.partialExercises.map((p) => `• ${p.name}: ${p.completedSets}/${p.targetSets} sets completed`)
    );
  } else if (plannedDay?.exercises?.length) {
    lines.push('', 'Coverage check: Every planned exercise completed cleanly!');
  }

  const highStrain = Number(session.overallRPE || 7) >= 9;
  lines.push(
    '',
    highStrain
      ? 'Rest guidance: High exertion session — prioritize 7.5+ hours of sleep, protein + hydration, and keep tomorrow lighter if soreness rises.'
      : 'Rest guidance: Rehydrate, hit a balanced protein meal, and allow 48h before reloading the same prime movers hard.',
    '',
    'How did your body feel? Tap one option:'
  );

  const sId = String(session._id || '');
  return sendModuleTelegramNotification({
    userId,
    source: 'body_forge',
    title: 'Post-Workout Debrief',
    text: lines.join('\n'),
    deepLinkPath: '/bodyweight/weekly',
    idempotencyKey: `bf:debrief:${sId}`,
    bypassQuietHours,
    bypassCap,
    replyMarkup: {
      inline_keyboard: [
        [
          { text: '💪 Great', callback_data: `bf:debrief:great:${sId}` },
          { text: '👍 Solid', callback_data: `bf:debrief:solid:${sId}` },
        ],
        [
          { text: '😤 Tough', callback_data: `bf:debrief:tough:${sId}` },
          { text: '🩹 Felt Pain', callback_data: `bf:debrief:pain:${sId}` },
        ],
      ],
    },
    now,
    fetchImpl,
    tokenOverride,
    skipRatePace,
  });
}

export async function runBodyForgeTelegramSweep({
  userId = null,
  now = new Date(),
  fetchImpl = fetch,
  tokenOverride = null,
  skipRatePace = false,
} = {}) {
  const query = { 'channels.telegram.enabled': true };
  if (userId) query.userId = userId;
  const settings = await CsNotificationSetting.find(query).lean();
  let processedUsers = 0;
  let dispatched = 0;

  for (const st of settings) {
    if (st.channels?.telegram?.sourceToggles?.bodyForge === false) continue;
    const bwOn = await isFeatureEnabledForUser(st.userId, 'bodyweight');
    if (!bwOn) continue;

    processedUsers += 1;
    const tz = sanitizeTimezone(st.timezone || 'Africa/Lagos');
    const nowObj = getAuthoritativeNow(tz, now);
    const curMin = parseMinutes(nowObj.localTimeHHMM);
    if (curMin === null) continue;

    const sched = st.channels?.telegram?.bodyForgeSchedule || {};
    const morningMin = parseMinutes(sched.morningTime || '07:30') ?? 7 * 60 + 30;
    const eveningMin = parseMinutes(sched.eveningCheckTime || '19:30') ?? 19 * 60 + 30;

    // 1. Morning workout brief within 2h window after configured morningTime
    if (curMin >= morningMin && curMin < morningMin + 120) {
      const mKey = `bf:morning:${nowObj.localDate}`;
      const alreadyMorning = await TelegramDelivery.exists({ userId: st.userId, idempotencyKey: mKey, status: 'sent' });
      if (!alreadyMorning) {
        const res = await sendBodyForgeWorkoutBrief({
          userId: st.userId,
          kind: 'morning',
          now,
          fetchImpl,
          tokenOverride,
          skipRatePace,
        });
        if (res?.ok) dispatched += 1;
      }
    }

    // 2. Evening check-in within 2h window after configured eveningCheckTime
    if (curMin >= eveningMin && curMin < eveningMin + 120) {
      const todayIdx = new Date(nowObj.epochMs).getDay();
      const dayPlan = await resolveTodayPlanForUser({ userId: st.userId, dayIdx: todayIdx });
      const wellbeing = await WellbeingLog.findOne({ userId: st.userId, date: nowObj.localDate })
        .sort({ createdAt: -1 })
        .lean();
      const mandatoryRest = wellbeing?.sessionAdjustment === 'mandatory_rest';
      const todaySession = await WorkoutSession.findOne({
        userId: st.userId,
        date: nowObj.localDate,
        status: 'completed',
      }).lean();

      if (!dayPlan?.isRest && !mandatoryRest && !todaySession) {
        const eKey = `bf:evening:${nowObj.localDate}`;
        const alreadyEve = await TelegramDelivery.exists({ userId: st.userId, idempotencyKey: eKey, status: 'sent' });
        if (!alreadyEve) {
          const res = await sendBodyForgeWorkoutBrief({
            userId: st.userId,
            kind: 'evening',
            now,
            fetchImpl,
            tokenOverride,
            skipRatePace,
          });
          if (res?.ok) dispatched += 1;
        }
      } else if (todaySession && !dayPlan?.isRest) {
        const missedCheck = detectMissedExercises({ plannedDay: dayPlan, session: todaySession });
        if (missedCheck.missedExercises.length > 0) {
          const missKey = `bf:missed:${nowObj.localDate}`;
          const alreadyMiss = await TelegramDelivery.exists({
            userId: st.userId,
            idempotencyKey: missKey,
            status: 'sent',
          });
          if (!alreadyMiss) {
            const res = await sendBodyForgeWorkoutBrief({
              userId: st.userId,
              kind: 'missed',
              now,
              fetchImpl,
              tokenOverride,
              skipRatePace,
            });
            if (res?.ok) dispatched += 1;
          }
        }
      }
    }
  }

  return { processedUsers, dispatched };
}

export function startBodyForgeTelegramScheduler() {
  if (bfSchedulerTimer) return;
  const tick = async () => {
    try {
      await runBodyForgeTelegramSweep();
    } catch (err) {
      console.error('[bodyForgeTelegram] Sweep failed:', err?.message || err);
    }
  };
  setTimeout(tick, 4500).unref?.();
  bfSchedulerTimer = setInterval(tick, 60000);
  bfSchedulerTimer.unref?.();
}

export function stopBodyForgeTelegramScheduler() {
  if (bfSchedulerTimer) {
    clearInterval(bfSchedulerTimer);
    bfSchedulerTimer = null;
  }
}
