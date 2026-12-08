import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { DayLog } from '../models/DayLog.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsActiveTimer } from '../models/CsActiveTimer.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { PersonalLifeEntry } from '../models/PersonalLifeEntry.js';
import { TelegramBotState } from '../models/TelegramBotState.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { WellbeingLog } from '../models/WellbeingLog.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import { executeMentorTool } from './csMentorTools.service.js';
import { isFeatureEnabledForUser } from './featureToggleGuard.service.js';
import { callGroqJson } from './groqService.js';
import * as telegramService from './telegram.service.js';
import { sendModuleTelegramNotification, getTelegramSourceMeta } from './telegramComposer.service.js';
import { startRingAlert, handleRingAction } from './telegramRing.service.js';
import { sendTelegramEncouragement, recordEncouragementFeedback } from './telegramEncouragement.service.js';
import { addDaysToDateKey } from './calendarObservances.service.js';
import {
  getCalendarBundleForRange,
  parseNaturalLanguageEvent,
  createCalendarEventForUser,
  formatLeadLabel,
} from './calendar.service.js';
import { buildWorkoutPrescriptionMessage } from './bodyForgeTelegram.service.js';
import { WEEKLY_SPLIT_TEMPLATE, generateWorkoutSession } from './bodyweight.service.js';
import { parseTimerCommand, buildAuthoritativeTimerConfirmation } from './csTimerParser.service.js';
import {
  classifyUserIntentDeterministic,
  buildAnswerFirstSystemDirective,
  buildTinyStage1VariableExercises,
  buildHonestFiveYearRelevanceAnswer,
} from './csIntentClassifier.service.js';
import {
  retrieveRelevantMemories,
  extractAndSaveMemoriesFromTurn,
} from './csMemory.service.js';
import {
  buildMorningRoutineBrief,
  buildGoodNightRecap,
} from './telegramRoutines.service.js';
import { getBuildStandardsAndReadiness } from './csBuildRubric.service.js';
import { getOpportunitiesHubBootstrap } from './csOpportunitiesHub.service.js';
import { CalendarEvent } from '../models/CalendarEvent.js';
import {
  formatChessWindowStatusText,
  logChessActivityForDate,
} from './chessHabit.service.js';
import {
  MESSAGE_VARIANT_BANK,
  renderCoachingMessage,
} from './telegramCoachingCatalogue.service.js';
import {
  buildUserCoachingContext,
  getCoachStatusSnapshot,
  markItemDoneForDate,
  pauseCoaching,
  recordUserPushupBenchmark,
  resumeCoaching,
  skipCoachingSlot,
  snoozeCoachingItem,
} from './telegramCoachingScheduler.service.js';
import { sendTelegramMotivationForUser } from '../modules/motivation/telegramMotivation.service.js';
import {
  handleTreasuryTelegramCommand,
  handleTreasuryCategoryCallback,
  handleTreasuryRevealCallback,
  handleTreasuryHideCallback,
  handleTreasuryPickCallback,
  attachMessageIdToReveal,
  hasPendingTreasuryClarification,
} from '../modules/treasury/treasuryTelegram.service.js';
import {
  attachMessageIdToCard,
  handleTreasuryCardCallback,
  createEditCardForTransaction,
  hasAwaitingTreasuryEdit,
  handleTreasuryEditReply,
} from '../modules/treasury/treasuryTelegramCard.service.js';

const botReplySchema = z.object({
  reply: z.string().min(4).max(3200),
});

const INBOUND_RATE_LIMIT_MAX = 15;
const INBOUND_RATE_WINDOW_MS = 60 * 1000;
const MAX_PROCESSED_UPDATE_IDS = 500;

const inboundTimestampsByChat = new Map();
const processedUpdateIds = [];
const processedUpdateIdSet = new Set();
const pendingCalendarDrafts = new Map();

let pollerTimer = null;
let pollerStopped = true;

const DESTRUCTIVE_INTENT_REGEX =
  /\b(reset|wipe|delete|erase|purge)\s+(all|everything|account|database|progress|data)\b/i;

export function resetTelegramBotStateForTests() {
  inboundTimestampsByChat.clear();
  processedUpdateIds.length = 0;
  processedUpdateIdSet.clear();
  pendingCalendarDrafts.clear();
}

function recordProcessedUpdate(updateId) {
  if (updateId === undefined || updateId === null) return true;
  const key = String(updateId);
  if (processedUpdateIdSet.has(key)) return false;
  processedUpdateIdSet.add(key);
  processedUpdateIds.push(key);
  if (processedUpdateIds.length > MAX_PROCESSED_UPDATE_IDS) {
    const oldest = processedUpdateIds.shift();
    if (oldest) processedUpdateIdSet.delete(oldest);
  }
  return true;
}

function checkInboundRateLimit(chatId, nowMs = Date.now()) {
  const key = String(chatId);
  const existing = inboundTimestampsByChat.get(key) || [];
  const fresh = existing.filter((ts) => nowMs - ts < INBOUND_RATE_WINDOW_MS);
  if (fresh.length >= INBOUND_RATE_LIMIT_MAX) {
    inboundTimestampsByChat.set(key, fresh);
    return false;
  }
  fresh.push(nowMs);
  inboundTimestampsByChat.set(key, fresh);
  return true;
}

export function isTelegramSenderAllowed(fromUserId) {
  const rawList = String(
    process.env.TELEGRAM_ALLOWED_USER_IDS ?? env.TELEGRAM_ALLOWED_USER_IDS ?? ''
  ).trim();
  if (!rawList) return true;
  const allowed = new Set(
    rawList
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (allowed.size === 0) return true;
  return allowed.has(String(fromUserId ?? '').trim());
}

export async function resolveAuthorizedUserByChatId(chatId) {
  const cleanChatId = String(chatId ?? '').trim();
  if (!cleanChatId) return null;

  const settings = await CsNotificationSetting.find({
    'channels.telegram.chatId': cleanChatId,
    'channels.telegram.enabled': true,
  })
    .sort({ updatedAt: -1, _id: -1 })
    .limit(5);

  for (const setting of settings) {
    const user = await User.findById(setting.userId).select('name email timezone').lean();
    if (user) {
      return {
        userId: setting.userId,
        user,
        setting,
        chatId: cleanChatId,
        tz: sanitizeTimezone(setting.timezone || user.timezone || env.DEFAULT_TZ),
      };
    }
  }
  return null;
}

export function classifyTelegramIntent(text = '') {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();

  if (/^\/cs\b/.test(lower)) {
    return { source: 'cs_track', query: raw.replace(/^\/cs\b\s*/i, '').trim() };
  }
  if (/^\/forge\b/.test(lower) || /^\/bodyforge\b/.test(lower) || /^\/workout\b/.test(lower)) {
    return {
      source: 'body_forge',
      query: raw.replace(/^\/(forge|bodyforge|workout)\b\s*/i, '').trim(),
    };
  }
  if (/^\/cal\b/.test(lower) || /^\/events\b/.test(lower)) {
    return { source: 'calendar', query: raw.replace(/^\/(cal|events)\b\s*/i, '').trim() };
  }
  if (/^\/chess\b/.test(lower)) {
    return { source: 'chess_lab', query: raw.replace(/^\/chess\b\s*/i, '').trim() };
  }

  if (
    /\b(workout|exercise|exercises|set|sets|rep|reps|rest|gym|body ?forge|tricep|chest|back|shoulder|bicep|legs|abs|cardio|jog|run|protein|macros|calories|weight|physique|sore|pain)\b/i.test(
      lower
    )
  ) {
    return { source: 'body_forge', query: raw };
  }

  if (
    /\b(calendar|event|events|birthday|passport|expiry|expires|catholic|holy day|easter|christmas|ramadan|eid|muslim|remind|reminder|deadline|schedule|appointment)\b/i.test(
      lower
    )
  ) {
    return { source: 'calendar', query: raw };
  }

  if (/\b(chess|puzzle|elo|stockfish|opening|endgame|mate|carlsen|rating)\b/i.test(lower)) {
    return { source: 'chess_lab', query: raw };
  }

  if (
    /\b(cs|curriculum|stage|mentor|timer|focus|revision|algorithm|javascript|python|react|node|study|project)\b/i.test(
      lower
    )
  ) {
    return { source: 'cs_track', query: raw };
  }

  return { source: 'cs_track', query: raw };
}

function getMainKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '📋 Today', callback_data: 'cmd:today' },
        { text: '🏋️ Workout', callback_data: 'cmd:workout' },
      ],
      [
        { text: '📊 Status', callback_data: 'cmd:status' },
        { text: '💙 Encourage', callback_data: 'cmd:encourage' },
      ],
    ],
  };
}

async function sendDirectBotReply(
  auth,
  { source = 'cs_track', title = 'Reply', text, deepLinkPath, replyMarkup = null },
  extraOpts = {}
) {
  return sendModuleTelegramNotification({
    userId: auth.userId,
    source,
    title,
    text,
    deepLinkPath,
    replyMarkup,
    disableNotification: false,
    bypassQuietHours: true,
    bypassCap: true,
    bypassMute: true,
    bypassSourceToggle: true,
    skipMobilePush: true,
    fetchImpl: extraOpts.fetchImpl || fetch,
    skipRatePace: Boolean(extraOpts.skipRatePace),
    tokenOverride: extraOpts.tokenOverride || null,
  });
}

async function buildTodaySummaryText(auth) {
  const nowObj = getAuthoritativeNow(auth.tz);
  const [ctx, dayLog, timer, chessProf, bwEnabled] = await Promise.all([
    buildUserCoachingContext(auth.userId, { setting: auth.setting, user: auth.user }),
    DayLog.findOne({ userId: auth.userId, dateKey: nowObj.localDate }).lean(),
    CsActiveTimer.findOne({ userId: auth.userId }).lean(),
    ChessProfile.findOne({ userId: auth.userId }).select('rating gamesPlayed').lean(),
    isFeatureEnabledForUser(auth.userId, 'bodyweight'),
  ]);

  const activeStage = ctx.activeStage;
  const chess = ctx.doneState.chessHabit;
  const lines = [
    `Date: ${nowObj.weekday}, ${nowObj.formattedDate} · ${nowObj.localDate} (${nowObj.localTime12h}, ${ctx.tz})`,
    '',
    `CS Track: ${activeStage ? `${activeStage.title}` : 'Ready on Day 1'}${ctx.doneState.csDone ? ' ✅ Done' : ''}${timer ? ` • Timer ${timer.status}` : ''}`,
    `Languages: ${ctx.doneState.langDone ? '✅ Practiced today' : 'Pending daily block (/done lang)'}`,
  ];

  if (bwEnabled) {
    lines.push(
      ctx.dayPlan.isRest
        ? `Body Forge: Rest Day (${ctx.dayPlan.dayName}) — active recovery & mobility`
        : `Body Forge (${ctx.dayPlan.dayName}): ${ctx.dayPlan.focusLabel}${ctx.doneState.workoutDone ? ' ✅ Done' : ''}\n${ctx.dayPlan.exercisesBlock}`
    );
  }

  lines.push(
    `Chess Lab: ${chess.totalCount}/${chess.requiredDays} distinct days in rolling 7d (${chess.state})${chessProf?.rating ? ` · ${chessProf.rating} Elo` : ''}`
  );
  lines.push(`Evening Rosary: ${ctx.rosary.setName} Mysteries`);
  lines.push(ctx.northStarText);

  const calBits = [
    ...(ctx.todayNotices?.birthdays || []).map((b) => `🎂 ${b.title}`),
    ...(ctx.todayNotices?.catholicEvents || []).map((c) => `⛪ ${c.title}`),
    ...(ctx.todayNotices?.otherEvents || []).map((e) => `📅 ${e.title}`),
  ];
  lines.push(`Calendar today: ${calBits.length > 0 ? calBits.join('; ') : 'No scheduled items today'}`);
  if (dayLog?.checklist) {
    lines.push(`Checklist logged today: ${Object.values(dayLog.checklist).filter(Boolean).length} items checked`);
  }

  return lines.join('\n');
}

async function buildWorkoutSummaryText(auth) {
  const bwEnabled = await isFeatureEnabledForUser(auth.userId, 'bodyweight');
  if (!bwEnabled) {
    return {
      title: 'Module Paused',
      text: 'Body Forge is currently turned off in your Room Zero Settings. Re-enable it in Settings -> Modules & Features whenever you are ready.',
      deepLinkPath: '/settings',
    };
  }

  const nowObj = getAuthoritativeNow(auth.tz);
  const todayIdx = new Date(nowObj.epochMs).getDay();
  const [prog, wellbeingCheckIn, todaySession] = await Promise.all([
    BodyweightProgram.findOne({ userId: auth.userId, isActive: true }).sort({ generatedAt: -1 }).lean(),
    WellbeingLog.findOne({ userId: auth.userId, date: nowObj.localDate }).sort({ createdAt: -1 }).lean(),
    WorkoutSession.findOne({ userId: auth.userId, date: nowObj.localDate, status: 'completed' })
      .sort({ completedAt: -1 })
      .lean(),
  ]);

  let dayPlan = prog?.schedule?.find((d) => d.dayIndex === todayIdx) || prog?.schedule?.[0] || null;
  if (!dayPlan) {
    const tmpl = WEEKLY_SPLIT_TEMPLATE.find((d) => d.dayIndex === todayIdx) || WEEKLY_SPLIT_TEMPLATE[0];
    if (tmpl.focus === 'rest') {
      dayPlan = { ...tmpl, isRest: true, exercises: [] };
    } else {
      try {
        const gen = await generateWorkoutSession({ userId: auth.userId, muscleGroup: tmpl.muscleGroup });
        dayPlan = {
          ...tmpl,
          isRest: false,
          exercises: (gen.exercises || []).map((ex) => ({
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
        dayPlan = { ...tmpl, isRest: false, exercises: [] };
      }
    }
  }

  const built = buildWorkoutPrescriptionMessage({
    dayPlan,
    wellbeingCheckIn,
    localDate: nowObj.localDate,
    todaySession,
    kind: 'morning',
  });

  return {
    title: built.title,
    text: built.text,
    deepLinkPath: '/bodyweight/workout',
  };
}

async function sendCalendarDraftProposal(auth, rawText, extraOpts = {}) {
  const nowMs = Date.now();
  for (const [k, v] of pendingCalendarDrafts.entries()) {
    if (v.expiresAt <= nowMs) pendingCalendarDrafts.delete(k);
  }

  const draft = await parseNaturalLanguageEvent(rawText, {
    timezone: auth.tz,
    llmImpl: extraOpts.llmImpl || null,
  });
  const draftId = `cd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  pendingCalendarDrafts.set(draftId, {
    userId: String(auth.userId),
    timezone: auth.tz,
    draft,
    expiresAt: nowMs + 15 * 60000,
  });

  const leads = (draft.reminders || []).map((r) => formatLeadLabel(r.unit, r.value)).join(', ');
  const text =
    `Ready to save this event to your Calendar?\n\n` +
    `Title: ${draft.title}\n` +
    `Date: ${draft.date} at ${draft.time || '09:00'} (${auth.tz})\n` +
    `Category: ${draft.category}\n` +
    `Recurrence: ${draft.recurrence?.freq || 'none'}\n` +
    `Reminders: ${leads || '1 day before'}`;

  return sendDirectBotReply(
    auth,
    {
      source: 'calendar',
      title: 'Confirm Calendar Event',
      text,
      deepLinkPath: '/calendar',
      replyMarkup: {
        inline_keyboard: [
          [
            { text: '✅ Save Event', callback_data: `cal:confirm:${draftId}` },
            { text: '🔔 Save + Ring', callback_data: `cal:confirm_ring:${draftId}` },
          ],
          [{ text: '✖ Cancel', callback_data: `cal:cancel:${draftId}` }],
        ],
      },
    },
    extraOpts
  );
}

async function handleSlashCommand(auth, rawText, extraOpts = {}) {
  const parts = rawText.trim().split(/\s+/);
  const cmd = parts[0].toLowerCase().split('@')[0];
  const argStr = parts.slice(1).join(' ').trim();

  if (cmd === '/start' || cmd === '/help') {
    if (auth.setting) {
      if (!auth.setting.coaching) auth.setting.coaching = {};
      let dirty = false;
      if (!auth.setting.coaching.enabledAt) {
        auth.setting.coaching.enabledAt = new Date();
        dirty = true;
      }
      if (!auth.setting.channels?.telegram?.enabled) {
        auth.setting.channels.telegram.enabled = true;
        dirty = true;
      }
      if (auth.chatId && auth.setting.channels?.telegram?.chatId !== String(auth.chatId)) {
        auth.setting.channels.telegram.chatId = String(auth.chatId);
        dirty = true;
      }
      if (dirty) {
        auth.setting.markModified('coaching');
        await auth.setting.save();
      }
    }
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Room Zero Bot Ready',
        text:
          `Welcome, ${auth.user.name || 'Trainee'}. Your Room Zero account is linked (Chat ID ${auth.chatId || 'saved'}).\n\n` +
          `Commands:\n` +
          `/today — Daily cross-app briefing (Body Forge, CS, Languages, Chess 7d, Rosary)\n` +
          `/status — Scheduler status, Chess rolling 7d, NORTH_STAR PBs & next 5 messages\n` +
          `/done workout|cs|lang|chess — Mark a habit done & cancel remaining nudges today\n` +
          `/chess [yesterday|YYYY-MM-DD|status] — Log Chess today or within 48h\n` +
          `/pb pushups <reps> [sec] [rounds] [restSec] — Log NORTH_STAR push-up benchmark\n` +
          `/birthday add <Name> <MM-DD> — Save recurring yearly birthday alerts\n` +
          `/pause [hours] | /resume — Pause or resume push-up & workout challenges\n` +
          `/test <TYPE> — Render any coaching template using your real DB data\n` +
          `/workout | /plan | /events | /timer start|stop|status | /encourage | /ring | /mute | /unmute\n\n` +
          `You can also text normally (or prefix with /cs, /forge, /cal, /chess <question>) to chat with your mentors.`,
        deepLinkPath: '/',
        replyMarkup: getMainKeyboard(),
      },
      extraOpts
    );
  }

  if (cmd === '/today') {
    const text = await buildTodaySummaryText(auth);
    return sendDirectBotReply(
      auth,
      { source: 'cs_track', title: "Today's Overview", text, deepLinkPath: '/' },
      extraOpts
    );
  }

  if (cmd === '/workout') {
    const w = await buildWorkoutSummaryText(auth);
    return sendDirectBotReply(
      auth,
      { source: 'body_forge', title: w.title, text: w.text, deepLinkPath: w.deepLinkPath },
      extraOpts
    );
  }

  if (cmd === '/plan') {
    const stages = await CsStageProgress.find({ userId: auth.userId }).sort({ order: 1 }).lean();
    const completed = stages.filter((s) => s.status === 'completed').length;
    const active = stages.find((s) => s.status === 'active') || stages[0];
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'CS Track Plan',
        text:
          `Progress: ${completed}/${stages.length || 14} stages completed.\n` +
          `Current stage: ${active ? `${active.title} (${active.completedTopics || 0}/${active.totalTopics || 0} topics)` : 'Stage 1 ready'}.`,
        deepLinkPath: '/cs',
      },
      extraOpts
    );
  }

  if (cmd === '/events') {
    const nowObj = getAuthoritativeNow(auth.tz);
    const toKey = addDaysToDateKey(nowObj.localDate, 365);
    const obsCutoff = addDaysToDateKey(nowObj.localDate, 45);
    const [bundle, lifeEntries] = await Promise.all([
      getCalendarBundleForRange({
        userId: auth.userId,
        fromKey: nowObj.localDate,
        toKey,
        timezone: auth.tz,
      }),
      PersonalLifeEntry.find({
        userId: auth.userId,
        date: { $gte: nowObj.localDate },
      })
        .sort({ date: 1 })
        .limit(5)
        .lean(),
    ]);

    const lines = [];
    const activeOcc = (bundle.occurrences || []).filter((e) => !e.completed);
    if (activeOcc.length) {
      lines.push('Scheduled Events:');
      for (const ev of activeOcc.slice(0, 6)) {
        lines.push(`• ${ev.occurrenceDate} — ${ev.title} (${ev.category})`);
      }
    }
    const nearObs = (bundle.observances || []).filter((o) => o.date <= obsCutoff);
    if (nearObs.length) {
      if (lines.length) lines.push('');
      lines.push('Upcoming Catholic & Muslim Observances (Next 45d):');
      for (const obs of nearObs.slice(0, 6)) {
        const tag = obs.isObligation ? 'CBCN Obligation' : obs.category === 'muslim' ? 'Muslim Festival' : 'Catholic Feast';
        lines.push(`• ${obs.date} — ${obs.title} (${tag})`);
      }
    }
    if (lifeEntries.length) {
      if (lines.length) lines.push('');
      lines.push('Life Notes:');
      for (const e of lifeEntries) {
        lines.push(`• ${e.date} — ${e.title}`);
      }
    }

    const text =
      lines.length > 0
        ? lines.join('\n')
        : 'No upcoming events found in the next 35 days. Add events inside Calendar or message "Remind me <event> on <date>".';
    return sendDirectBotReply(
      auth,
      { source: 'calendar', title: 'Upcoming Events & Observances', text, deepLinkPath: '/calendar' },
      extraOpts
    );
  }

  if (cmd === '/cal' && /^(add|remind|create)\b/i.test(argStr)) {
    return sendCalendarDraftProposal(auth, argStr, extraOpts);
  }

  if (cmd === '/status') {
    const nowObj = getAuthoritativeNow(auth.tz);
    const [snap, timer, bf, chess] = await Promise.all([
      getCoachStatusSnapshot(auth.userId),
      CsActiveTimer.findOne({ userId: auth.userId }).lean(),
      BodyForgeProfile.findOne({ userId: auth.userId }).select('weight targetWeight goal').lean(),
      ChessProfile.findOne({ userId: auth.userId }).select('rating gamesPlayed').lean(),
    ]);
    const muted = auth.setting?.schedule?.mutedUntil && new Date(auth.setting.schedule.mutedUntil).getTime() > nowObj.epochMs;
    const nextStr = (snap.nextScheduled || []).length
      ? snap.nextScheduled.map((n) => `${n.timeHHMM} ${n.type}`).join(', ')
      : 'None remaining today';
    const text =
      `Local time: ${nowObj.localTime12h} (${snap.localDate}, ${auth.tz})\n` +
      `Scheduler: ${snap.schedulerEnabled ? 'LIVE' : 'OFF (approval gate)'}${snap.lastTickAt ? ` · Last tick ${new Date(snap.lastTickAt).toISOString()}` : ''}\n` +
      `CS Timer: ${timer ? `${timer.status} (${timer.label || 'Focus'})` : 'Idle'}\n` +
      `Body Forge: ${snap.dayPlan?.focusLabel || bf?.goal || 'lean athletic'}${bf?.weight ? ` • ${bf.weight}kg` : ''}\n` +
      `Chess 7d Window: ${snap.chessHabit.totalCount}/${snap.chessHabit.requiredDays} distinct days (${snap.chessHabit.state})${chess ? ` · ${chess.rating || 400} Elo` : ''}\n` +
      `${snap.northStarSummary}\n` +
      `Coaching Pause: ${snap.isPaused ? `Paused until ${new Date(snap.pausedUntil).toISOString()}` : 'Active'}\n` +
      `Budget Today: ${snap.sentCountToday}/${snap.dailyBudget}\n` +
      `Next Scheduled: ${nextStr}\n` +
      `Proactive nudges: ${muted ? `Muted until ${new Date(auth.setting.schedule.mutedUntil).toISOString()}` : 'Active'}`;
    return sendDirectBotReply(
      auth,
      { source: 'cs_track', title: 'System Status', text, deepLinkPath: '/' },
      extraOpts
    );
  }

  if (cmd === '/timer') {
    const sub = argStr.toLowerCase();
    if (sub.startsWith('start')) {
      const execRes = await executeMentorTool({
        userId: auth.userId,
        user: auth.user,
        toolName: 'start_timer',
        rawArgs: { durationMin: 25, mode: 'learning', label: 'Telegram Focus Session' },
        timezone: auth.tz,
      });
      return sendDirectBotReply(
        auth,
        {
          source: 'cs_track',
          title: 'Focus Timer Started',
          text: execRes?.resultSummary || '25-minute CS focus timer started and synced with Room Zero.',
          deepLinkPath: '/cs',
        },
        extraOpts
      );
    }
    if (sub.startsWith('stop')) {
      const execRes = await executeMentorTool({
        userId: auth.userId,
        user: auth.user,
        toolName: 'stop_timer',
        rawArgs: { whatLearned: 'Session stopped from Telegram' },
        timezone: auth.tz,
      });
      return sendDirectBotReply(
        auth,
        {
          source: 'cs_track',
          title: 'Focus Timer Stopped',
          text: execRes?.resultSummary || 'Focus timer stopped.',
          deepLinkPath: '/cs',
        },
        extraOpts
      );
    }
    const timer = await CsActiveTimer.findOne({ userId: auth.userId }).lean();
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Timer Status',
        text: timer
          ? `Active timer (${timer.status}): "${timer.label}", target ${Math.round((timer.targetDurationSec || 1500) / 60)} min.`
          : 'No timer running right now. Send "/timer start" to start a 25-minute session.',
        deepLinkPath: '/cs',
      },
      extraOpts
    );
  }

  if (cmd === '/mute') {
    const hours = Math.max(1, Math.min(168, Number(argStr) || 4));
    const until = new Date(Date.now() + hours * 3600000);
    auth.setting.schedule.mutedUntil = until;
    await auth.setting.save();
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Alerts Muted',
        text: `Proactive Telegram reminders paused for ${hours} hour(s) until ${until.toISOString()}. Direct commands still work anytime.`,
        deepLinkPath: '/settings',
      },
      extraOpts
    );
  }

  if (cmd === '/unmute') {
    auth.setting.schedule.mutedUntil = null;
    await auth.setting.save();
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Alerts Resumed',
        text: 'Proactive Telegram reminders are active again.',
        deepLinkPath: '/settings',
      },
      extraOpts
    );
  }

  if (cmd === '/encourage') {
    return sendTelegramEncouragement({
      userId: auth.userId,
      bypassCap: true,
      fetchImpl: extraOpts.fetchImpl,
      skipRatePace: extraOpts.skipRatePace,
      tokenOverride: extraOpts.tokenOverride,
    });
  }

  if (cmd === '/ring') {
    return startRingAlert({
      userId: auth.userId,
      source: 'calendar',
      title: 'Requested Ring Alert',
      body: argStr || 'Ring test alert from Telegram. Tap Done or Stop Ring to silence.',
      deepLinkPath: '/settings',
      fetchImpl: extraOpts.fetchImpl,
      skipRatePace: extraOpts.skipRatePace,
      tokenOverride: extraOpts.tokenOverride,
    });
  }

  if (cmd === '/done') {
    const item = argStr.trim().split(/\s+/)[0] || '';
    const doneRes = await markItemDoneForDate(auth.userId, item, { timezone: auth.tz });
    return sendDirectBotReply(
      auth,
      {
        source:
          doneRes.item === 'chess'
            ? 'chess_lab'
            : doneRes.item === 'lang'
            ? 'languages'
            : doneRes.item === 'workout'
            ? 'body_forge'
            : doneRes.item === 'ai_meta'
            ? 'ventures'
            : 'cs_track',
        title: doneRes.ok ? 'Habit Logged Done' : 'Done Usage',
        text: doneRes.ok
          ? `Marked ${doneRes.item} done for ${doneRes.localDate}. Remaining reminders for it today are cancelled.`
          : doneRes.error,
        deepLinkPath:
          doneRes.item === 'workout'
            ? '/bodyweight/workout'
            : doneRes.item === 'chess'
            ? '/chess'
            : doneRes.item === 'lang'
            ? '/languages'
            : doneRes.item === 'ai_meta'
            ? '/ventures'
            : '/cs',
      },
      extraOpts
    );
  }

  if (cmd === '/chess') {
    const firstArg = (argStr.split(/\s+/)[0] || '').toLowerCase();
    const isHabitCmd =
      !argStr ||
      firstArg === 'today' ||
      firstArg === 'yesterday' ||
      firstArg === 'status' ||
      /^\d{4}-\d{2}-\d{2}$/.test(firstArg);
    if (isHabitCmd) {
      if (firstArg === 'status') {
        const snap = await getCoachStatusSnapshot(auth.userId);
        return sendDirectBotReply(
          auth,
          {
            source: 'chess_lab',
            title: 'Chess Rolling 7-Day Window',
            text: formatChessWindowStatusText(snap.chessHabit),
            deepLinkPath: '/chess',
          },
          extraOpts
        );
      }
      const chessRes = await logChessActivityForDate(auth.userId, firstArg || 'today', { timezone: auth.tz });
      return sendDirectBotReply(
        auth,
        {
          source: 'chess_lab',
          title: chessRes.ok ? 'Chess Logged' : 'Chess Backfill Check',
          text: chessRes.ok
            ? `Logged Chess for ${chessRes.loggedDate}. Pending nudges updated.\n\n${formatChessWindowStatusText(chessRes.habitState)}`
            : chessRes.error,
          deepLinkPath: '/chess',
        },
        extraOpts
      );
    }
  }

  if (cmd === '/pb') {
    const tokens = argStr.trim().split(/\s+/).filter(Boolean);
    const hasPushupsWord = tokens[0]?.toLowerCase() === 'pushups';
    const numArgs = hasPushupsWord ? tokens.slice(1) : tokens;
    const reps = Number(numArgs[0]);
    const seconds = numArgs[1] !== undefined ? Number(numArgs[1]) : 60;
    const rounds = numArgs[2] !== undefined ? Number(numArgs[2]) : 1;
    const restSec = numArgs[3] !== undefined ? Number(numArgs[3]) : 60;

    if (!numArgs.length || !Number.isFinite(reps) || reps < 0) {
      return sendDirectBotReply(
        auth,
        {
          source: 'north_star',
          title: 'NORTH_STAR Usage',
          text: 'Log a push-up benchmark set with:\n/pb pushups <reps> [seconds] [rounds] [restSec]\nExample: /pb pushups 35 55',
          deepLinkPath: '/bodyweight/workout',
        },
        extraOpts
      );
    }

    const pbRes = await recordUserPushupBenchmark(auth.userId, {
      reps,
      seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 60,
      rounds: Number.isFinite(rounds) && rounds >= 1 ? rounds : 1,
      restSec: Number.isFinite(restSec) && restSec >= 0 ? restSec : 60,
      timezone: auth.tz,
    });

    if (Array.isArray(pbRes.newMilestones) && pbRes.newMilestones.length > 0) {
      const ctx = await buildUserCoachingContext(auth.userId);
      for (const ms of pbRes.newMilestones) {
        const renderedMs = renderCoachingMessage({
          type: 'MILESTONE_CELEBRATION',
          context: {
            ...ctx.renderContext,
            northStarState: pbRes.updatedState,
            northStarText: pbRes.summaryText,
            milestoneKey: ms.key,
            milestoneLabel: ms.label,
          },
        });
        await sendDirectBotReply(auth, renderedMs, extraOpts);
      }
    }

    return sendDirectBotReply(
      auth,
      {
        source: 'north_star',
        title: 'Push-Up Benchmark Logged',
        text:
          `Recorded ${Math.floor(reps)} reps in ${Math.round(seconds)}s (${Math.floor(rounds)} round(s)).\n` +
          `${pbRes.summaryText}` +
          (pbRes.enduranceRejectionReason ? `\n\nNote: ${pbRes.enduranceRejectionReason}` : ''),
        deepLinkPath: '/bodyweight/weekly',
      },
      extraOpts
    );
  }

  if (cmd === '/birthday') {
    const match = argStr.match(/^add\s+(.+?)\s+(\d{1,2}-\d{1,2}|\d{4}-\d{2}-\d{2})$/i);
    if (!match) {
      return sendDirectBotReply(
        auth,
        {
          source: 'calendar',
          title: 'Birthday Command Usage',
          text: 'Save a recurring yearly birthday alert with:\n/birthday add <Name> <MM-DD>\nExample: /birthday add Mum 02-29',
          deepLinkPath: '/calendar',
        },
        extraOpts
      );
    }
    const personName = match[1].trim();
    const rawDate = match[2].trim();
    const mmdd = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate.slice(5) : rawDate;
    const [mRaw, dRaw] = mmdd.split('-');
    const month = Number(mRaw);
    const day = Number(dRaw);
    const isoDate =
      /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : `2024-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return sendDirectBotReply(
        auth,
        {
          source: 'calendar',
          title: 'Invalid Date',
          text: 'Use MM-DD format (e.g. /birthday add Mum 05-14).',
          deepLinkPath: '/calendar',
        },
        extraOpts
      );
    }

    await CalendarEvent.create({
      userId: auth.userId,
      title: `${personName}'s Birthday`,
      category: 'birthday',
      date: isoDate,
      allDay: true,
      timezone: auth.tz,
      recurrence: { freq: 'yearly', interval: 1 },
      reminders: [{ unit: 'days', value: 1, channel: 'both', ringMode: false }],
    });

    return sendDirectBotReply(
      auth,
      {
        source: 'calendar',
        title: 'Birthday Saved',
        text: `Saved recurring birthday for "${personName}" (${isoDate.slice(5)}). You will be reminded at 19:00 the evening before and on the morning of.`,
        deepLinkPath: '/calendar',
      },
      extraOpts
    );
  }

  if (cmd === '/pause') {
    const hours = Math.max(1, Math.min(336, Number(argStr) || 24));
    const pauseRes = await pauseCoaching(auth.userId, { hours, reason: 'Paused via Telegram /pause' });
    return sendDirectBotReply(
      auth,
      {
        source: 'body_forge',
        title: 'Coaching Paused',
        text: `Body Forge & NORTH_STAR push-up challenges paused for ${hours} hour(s) until ${pauseRes.pausedUntil.toISOString()}. Prayer, Calendar, CS & Languages stay active. Send /resume anytime.`,
        deepLinkPath: '/settings',
      },
      extraOpts
    );
  }

  if (cmd === '/resume') {
    await resumeCoaching(auth.userId);
    return sendDirectBotReply(
      auth,
      {
        source: 'body_forge',
        title: 'Coaching Resumed',
        text: 'Body Forge & NORTH_STAR push-up challenges are active again.',
        deepLinkPath: '/bodyweight/workout',
      },
      extraOpts
    );
  }

  if (cmd === '/finance' || cmd === '/mask') {
    const effectiveQuery =
      cmd === '/mask' ? `mask ${argStr || 'status'}`.trim() : argStr;
    const finRes = await handleTreasuryTelegramCommand(auth.userId, effectiveQuery, {
      fromUserId: extraOpts.fromUserId ?? auth.chatId,
      chatId: auth.chatId,
      fetchImpl: extraOpts.fetchImpl || fetch,
      tokenOverride: extraOpts.tokenOverride || null,
    });
    if (finRes?.ignored) return { ignored: true, reason: finRes.reason };
    const sent = await sendDirectBotReply(
      auth,
      {
        source: 'treasury',
        title: finRes.title || 'Treasury',
        text: finRes.text,
        deepLinkPath: finRes.deepLinkPath || '/treasury',
        replyMarkup: finRes.replyMarkup || null,
      },
      extraOpts
    );
    if (finRes.cardMeta?.pendingId && sent?.messageIds?.[0]) {
      await attachMessageIdToCard(finRes.cardMeta.pendingId, {
        chatId: auth.chatId,
        messageId: sent.messageIds[0],
      });
    }
    if (finRes.revealMeta?.revealId && sent?.messageIds?.[0]) {
      await attachMessageIdToReveal(finRes.revealMeta.revealId, {
        chatId: auth.chatId,
        messageId: sent.messageIds[0],
        autoRemask: Boolean(finRes.revealMeta.autoRemask),
        fetchImpl: extraOpts.fetchImpl || fetch,
        tokenOverride: extraOpts.tokenOverride || null,
      });
    }
    return sent;
  }

  if (cmd === '/motivate') {
    try {
      await sendTelegramMotivationForUser({
        userId: auth.userId,
        trigger: 'command',
        fetchImpl: extraOpts.fetchImpl,
        skipRatePace: extraOpts.skipRatePace,
        tokenOverride: extraOpts.tokenOverride,
        bypassCaps: true,
      });
      return { ok: true, handled: true, command: '/motivate', sentViaMotivationEngine: true };
    } catch (err) {
      return sendDirectBotReply(
        auth,
        {
          source: 'motivation',
          title: 'Motivation Error',
          text: err?.message || 'Could not send motivation.',
          deepLinkPath: '/',
        },
        extraOpts
      );
    }
  }

  if (cmd === '/test') {
    const reqType = argStr.trim().toUpperCase();
    if (!reqType || !MESSAGE_VARIANT_BANK[reqType]) {
      return sendDirectBotReply(
        auth,
        {
          source: 'cs_track',
          title: 'Coaching Test Templates',
          text: `Send /test <TYPE> using one of:\n${Object.keys(MESSAGE_VARIANT_BANK).join(', ')}`,
          deepLinkPath: '/settings',
        },
        extraOpts
      );
    }
    const ctx = await buildUserCoachingContext(auth.userId, { setting: auth.setting, user: auth.user });
    const rendered = renderCoachingMessage({ type: reqType, context: ctx.renderContext });
    return sendDirectBotReply(auth, rendered, extraOpts);
  }

  return null;
}

async function handleNaturalConversation(auth, rawText, extraOpts = {}) {
  if (DESTRUCTIVE_INTENT_REGEX.test(rawText)) {
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Safety Confirmation Required',
        text: 'Account-wide reset or deletion commands cannot run automatically from Telegram chat. Open Room Zero -> Settings -> Danger Zone and type RESET manually if you intentionally wish to wipe progress.',
        deepLinkPath: '/settings',
        replyMarkup: {
          inline_keyboard: [[{ text: '✖ Cancel Safely', callback_data: 'confirm:cancel' }]],
        },
      },
      extraOpts
    );
  }

  const routed = classifyTelegramIntent(rawText);
  const meta = getTelegramSourceMeta(routed.source);

  // M11: Wake greeting -> congratulate & send cross-module Today plan
  if (/^(?:good\s+morning|i(?:'m|\s+am)\s+(?:up|awake)|just\s+woke\s+up|morning)[!.\s]*$/i.test(rawText.trim())) {
    const brief = await buildMorningRoutineBrief(auth.userId, auth.tz, { wokenConfirmed: true });
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: brief.title,
        text: brief.text,
        deepLinkPath: brief.deepLinkPath,
      },
      extraOpts
    );
  }

  // M11: Bedtime greeting -> warm Good Night recap + tomorrow's #1 first step
  if (/^(?:good\s*night|going\s+to\s+(?:bed|sleep)|heading\s+to\s+bed|sleep\s+now)[!.\s]*$/i.test(rawText.trim())) {
    const recap = await buildGoodNightRecap(auth.userId, auth.tz);
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: recap.title,
        text: recap.text,
        deepLinkPath: recap.deepLinkPath,
      },
      extraOpts
    );
  }

  // M13: Honest impossibility handling — LinkedIn automated reading & native phone OS alarms
  if (/\blinkedin\b/i.test(rawText) && /\b(check|read|scrape|open|visit|look\s+at|auto)/i.test(rawText)) {
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'LinkedIn Check Limit (Honest Reply)',
        text: 'I cannot automatically read your logged-in LinkedIn profile because LinkedIn blocks automated access behind a login wall and its Terms of Service prohibit scraping.\n\nClosest alternative: Open CS Track -> Mentor -> Career & LinkedIn, save your profile URL as a link, and paste your Headline/About/Experience (or upload your LinkedIn "Save to PDF" export) for a full prioritized rewrite.',
        deepLinkPath: '/cs',
      },
      extraOpts
    );
  }

  if (/\b(phone\s+alarm|os\s+alarm|native\s+alarm|android\s+alarm|iphone\s+alarm|control\s+my\s+alarm|alarm\s+on\s+(?:my\s+)?phone|phone(?:'s)?\s+alarm)\b/i.test(rawText)) {
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Phone Alarm Limit (Honest Reply)',
        text: 'A Telegram bot cannot control or trigger your phone’s native OS clock alarm directly.\n\nClosest alternative: Send `/ring <label>` here for persistent Ring Mode Telegram alerts (repeats until tapped Done), or save reminders on your Calendar.',
        deepLinkPath: '/settings',
      },
      extraOpts
    );
  }

  // M4: Unified typo-tolerant exact timer execution from Telegram natural text
  const timerCmd = parseTimerCommand(rawText);
  if (timerCmd.isTimerCommand) {
    if (timerCmd.needsDurationClarification) {
      return sendDirectBotReply(
        auth,
        {
          source: 'cs_track',
          title: 'Timer Duration Needed',
          text: 'How long should I set this timer for? Reply with an exact number (for example: "Start a 45 minute timer" or "Start a 10 second timer").',
          deepLinkPath: '/cs',
        },
        extraOpts
      );
    }

    const toolRes = await executeMentorTool({
      userId: auth.userId,
      user: auth.user,
      toolName: timerCmd.action,
      rawArgs: timerCmd.args || {},
      timezone: auth.tz,
    });
    const activeTimerRow =
      toolRes?.timer ||
      toolRes?.card?.timer ||
      (await CsActiveTimer.findOne({ userId: auth.userId }).lean().catch(() => null));
    const exactReply =
      timerCmd.action === 'start_timer'
        ? buildAuthoritativeTimerConfirmation(
            activeTimerRow || { targetDurationSec: timerCmd.durationSec || timerCmd.args?.durationSec || 60, timezone: auth.tz }
          )
        : toolRes?.resultSummary || toolRes?.message || 'Timer updated on your CS Track.';
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Timer Updated',
        text: exactReply,
        deepLinkPath: '/cs',
      },
      extraOpts
    );
  }

  if (
    /\b(remind me|add event|schedule event|create event)\b/i.test(rawText) ||
    (routed.source === 'calendar' && /\b(20\d{2}-\d{2}-\d{2}|tomorrow|in \d+ (day|days|week|weeks)|on (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))\b/i.test(rawText))
  ) {
    return sendCalendarDraftProposal(auth, rawText, extraOpts);
  }

  if (meta.featureId) {
    const enabled = await isFeatureEnabledForUser(auth.userId, meta.featureId);
    if (!enabled) {
      return sendDirectBotReply(
        auth,
        {
          source: routed.source,
          title: `${meta.label} Paused`,
          text: `${meta.label} is currently switched off in Settings -> Modules & Features. Turn it back on whenever you want to resume.`,
          deepLinkPath: '/settings',
        },
        extraOpts
      );
    }
  }

  // M2 & M1: Extract durable memory + retrieve shared facts + Answer-First routing
  await extractAndSaveMemoriesFromTurn({
    userId: auth.userId,
    userMessage: rawText,
    source: 'telegram',
  }).catch(() => {});

  const [relevantMemories, intentObj, contextSummaryBase] = await Promise.all([
    retrieveRelevantMemories(auth.userId, rawText, 5).catch(() => []),
    Promise.resolve(classifyUserIntentDeterministic(rawText)),
    routed.source === 'body_forge'
      ? buildWorkoutSummaryText(auth).then((w) => w.text)
      : buildTodaySummaryText(auth),
  ]);

  let extraWorkContext = '';
  if (/\b(build|portfolio|readiness|github|repo)\b/i.test(rawText)) {
    const bStd = await getBuildStandardsAndReadiness(auth.userId, auth.tz).catch(() => null);
    if (bStd?.readinessMeter) {
      extraWorkContext += `\nCS Build Readiness: ${bStd.readinessMeter.readinessPct}% (${bStd.readinessMeter.readinessBand}), active tier: ${bStd.currentTier?.label}.`;
    }
  }
  if (/\b(opportunit|lead|ngn|xof|client|cotonou|lagos|benin|nigeria|hustle)\b/i.test(rawText)) {
    const oppsEnabled = await isFeatureEnabledForUser(auth.userId, 'cs.opportunities');
    if (oppsEnabled) {
      const hub = await getOpportunitiesHubBootstrap(auth.userId).catch(() => null);
      if (hub) {
        extraWorkContext += `\nOnline Opportunities Hub: ${hub.savedLeads?.length || 0} saved local leads, NGN/XOF packages ready, M8 11 hustles scored.`;
      }
    }
  }

  const memoryBlock =
    relevantMemories.length > 0
      ? `\nShared User Memory:\n${relevantMemories.map((m) => `- [${m.category}] ${m.fact}`).join('\n')}`
      : '';
  const contextSummary = `${contextSummaryBase}${extraWorkContext}${memoryBlock}`;
  const answerFirstDirective = buildAnswerFirstSystemDirective(intentObj);

  const systemPrompt =
    `You are the Room Zero ${meta.label} assistant replying inside Telegram.\n` +
    `${answerFirstDirective}\n` +
    `Keep your reply warm, direct, factual, and concise (2-7 short lines). Never invent data or ignore user questions.\n` +
    `Current user context:\n${contextSummary}\n` +
    `Respond ONLY in strict JSON: {"reply": "..."}`;

  let replyText = '';
  try {
    const llmRes = extraOpts.llmImpl
      ? await extraOpts.llmImpl({ systemPrompt, userPrompt: routed.query || rawText, source: routed.source })
      : await callGroqJson({
          feature: 'general_json',
          purpose: 'chat_fast',
          systemPrompt,
          userPrompt: routed.query || rawText,
          temperature: 0.4,
          maxTokens: 450,
          timeoutMs: 7000,
          skipCache: true,
        });
    const parsed = botReplySchema.safeParse(llmRes);
    if (parsed.success) {
      replyText = parsed.data.reply.trim();
    }
  } catch {
    // Fallback below
  }

  if (!replyText) {
    if (intentObj.intent === 'exercise_request') {
      replyText = buildTinyStage1VariableExercises();
    } else if (intentObj.intent === 'career_question' && /\b5\s*years?|five\s+years?|relevant\b/i.test(rawText)) {
      replyText = buildHonestFiveYearRelevanceAnswer();
    } else {
      replyText = contextSummaryBase;
    }
  }

  return sendDirectBotReply(
    auth,
    {
      source: routed.source,
      title: `${meta.label} Reply`,
      text: replyText,
      deepLinkPath: meta.defaultPath,
    },
    extraOpts
  );
}

export async function handleTelegramCallbackQuery(callbackQuery, extraOpts = {}) {
  const cbId = callbackQuery?.id;
  const chatId = callbackQuery?.message?.chat?.id;
  const fromUserId = callbackQuery?.from?.id ?? chatId;
  if (!isTelegramSenderAllowed(fromUserId)) {
    return { handled: false, authorized: false, ignored: true, code: 'user_not_allowlisted' };
  }
  const cbMessageId =
    callbackQuery?.message?.message_id !== undefined
      ? String(callbackQuery.message.message_id)
      : null;
  const data = String(callbackQuery?.data || '');
  const fetchImpl = extraOpts.fetchImpl || fetch;
  const tokenOverride = extraOpts.tokenOverride || null;

  const auth = await resolveAuthorizedUserByChatId(chatId);
  if (!auth) {
    return { handled: false, authorized: false, ignored: true, code: 'unauthorized_chat' };
  }

  if (data === 'confirm:cancel') {
    await telegramService.answerCallbackQuery(cbId, { text: 'Cancelled safely.', fetchImpl, tokenOverride });
    return { handled: true, authorized: true, action: 'confirm:cancel' };
  }

  if (data.startsWith('ring:')) {
    const [, action, alertId, snoozeMin] = data.split(':');
    const actRes = await handleRingAction({
      userId: auth.userId,
      alertId,
      action,
      snoozeMinutes: snoozeMin ? Number(snoozeMin) : 10,
    });
    await telegramService.answerCallbackQuery(cbId, {
      text: actRes.ok
        ? action === 'snooze'
          ? `Snoozed for ${snoozeMin || 10} minutes.`
          : action === 'stop'
          ? 'Ring stopped.'
          : 'Marked Done!'
        : 'Alert already closed.',
      fetchImpl,
      tokenOverride,
    });
    if (actRes.ok) {
      await sendDirectBotReply(
        auth,
        {
          source: actRes.alert?.source || 'cs_track',
          title: 'Ring Alert Updated',
          text:
            action === 'snooze'
              ? `Snoozed "${actRes.alert?.title}" for ${snoozeMin || 10} minutes.`
              : action === 'stop'
              ? `Stopped ring alert "${actRes.alert?.title}".`
              : `Completed "${actRes.alert?.title}". Nicely done.`,
          deepLinkPath: actRes.alert?.deepLinkPath || '/',
        },
        extraOpts
      );
    }
    return { handled: true, authorized: true, action: `ring:${action}`, result: actRes };
  }

  if (data.startsWith('fin:c:')) {
    const cardRes = await handleTreasuryCardCallback(auth.userId, data, {
      chatId: auth.chatId,
      messageId: cbMessageId,
      fetchImpl,
      tokenOverride,
    });
    await telegramService.answerCallbackQuery(cbId, {
      text: cardRes.text || 'OK',
      showAlert: Boolean(cardRes.showAlert),
      fetchImpl,
      tokenOverride,
    });
    return { handled: true, authorized: true, action: 'fin:c', result: { ok: cardRes.ok } };
  }

  if (data.startsWith('fin:e:')) {
    const [, , txId, flag] = data.split(':');
    const edit = await createEditCardForTransaction(auth.userId, txId, {
      chatId: auth.chatId,
      useSuggestion: flag === 's',
    });
    await telegramService.answerCallbackQuery(cbId, {
      text: edit.ok ? 'Opening edit card…' : edit.message || 'Could not open entry.',
      showAlert: !edit.ok,
      fetchImpl,
      tokenOverride,
    });
    if (edit.ok) {
      const sent = await sendDirectBotReply(
        auth,
        {
          source: 'treasury',
          title: edit.title,
          text: edit.text,
          deepLinkPath: edit.deepLinkPath,
          replyMarkup: edit.replyMarkup,
        },
        extraOpts
      );
      if (edit.cardMeta?.pendingId && sent?.messageIds?.[0]) {
        await attachMessageIdToCard(edit.cardMeta.pendingId, {
          chatId: auth.chatId,
          messageId: sent.messageIds[0],
        });
      }
    }
    return { handled: true, authorized: true, action: 'fin:e', result: { ok: Boolean(edit.ok) } };
  }

  if (data.startsWith('fin:reveal:')) {
    const [, , revealId] = data.split(':');
    const revRes = await handleTreasuryRevealCallback(auth.userId, revealId, {
      chatId: auth.chatId,
      messageId: cbMessageId,
      fromUserId,
      revealSecondsOverride: extraOpts.revealSecondsOverride ?? null,
      fetchImpl,
      tokenOverride,
    });
    await telegramService.answerCallbackQuery(cbId, {
      text: revRes.ok ? `Revealed temporarily (auto-hides in ${revRes.ttlSeconds}s).` : revRes.message || 'Could not reveal.',
      fetchImpl,
      tokenOverride,
    });
    return { handled: true, authorized: true, action: data, result: revRes };
  }

  if (data.startsWith('fin:hide:')) {
    const [, , revealId] = data.split(':');
    const hideRes = await handleTreasuryHideCallback(auth.userId, revealId, {
      chatId: auth.chatId,
      messageId: cbMessageId,
      fromUserId,
      fetchImpl,
      tokenOverride,
    });
    await telegramService.answerCallbackQuery(cbId, {
      text: hideRes.ok ? 'Amounts hidden again.' : hideRes.message || 'Could not hide.',
      fetchImpl,
      tokenOverride,
    });
    return { handled: true, authorized: true, action: data, result: hideRes };
  }

  if (data.startsWith('fin:pick:')) {
    const [, , txId, kindOrCode, catSlug] = data.split(':');
    const pickRes = await handleTreasuryPickCallback(auth.userId, txId, kindOrCode, catSlug);
    await telegramService.answerCallbackQuery(cbId, {
      text: pickRes.ok
        ? `Saved as ${pickRes.kindLabel}: ${pickRes.categoryName} (remembered)`
        : pickRes.message || 'Could not update.',
      fetchImpl,
      tokenOverride,
    });
    return { handled: true, authorized: true, action: data, result: pickRes };
  }

  if (data.startsWith('fin:cat:')) {
    const [, , txId, catSlug] = data.split(':');
    const finCb = await handleTreasuryCategoryCallback(auth.userId, txId, catSlug);
    await telegramService.answerCallbackQuery(cbId, {
      text: finCb.ok ? `Moved to ${finCb.categoryName}` : finCb.message || 'Could not update.',
      fetchImpl,
      tokenOverride,
    });
    return { handled: true, authorized: true, action: data, result: finCb };
  }

  if (data.startsWith('enc:')) {
    const [, feedback, logId] = data.split(':');
    const fbRes = await recordEncouragementFeedback({ userId: auth.userId, logId, feedback });
    await telegramService.answerCallbackQuery(cbId, {
      text: feedback === 'less' ? 'Got it — reduced encouragement frequency to 1/day.' : 'Glad that helped!',
      fetchImpl,
      tokenOverride,
    });
    return { handled: true, authorized: true, action: `enc:${feedback}`, result: fbRes };
  }

  if (data.startsWith('cal:')) {
    const [, action, draftId] = data.split(':');
    if (action === 'cancel') {
      pendingCalendarDrafts.delete(draftId);
      await telegramService.answerCallbackQuery(cbId, { text: 'Event draft cancelled.', fetchImpl, tokenOverride });
      return { handled: true, authorized: true, action: 'cal:cancel' };
    }
    const entry = pendingCalendarDrafts.get(draftId);
    if (!entry || entry.userId !== String(auth.userId) || entry.expiresAt <= Date.now()) {
      pendingCalendarDrafts.delete(draftId);
      await telegramService.answerCallbackQuery(cbId, {
        text: 'Draft expired — send your reminder request again.',
        fetchImpl,
        tokenOverride,
      });
      return { handled: true, authorized: true, action: 'cal:expired' };
    }
    const reminders = (entry.draft.reminders || [{ unit: 'days', value: 1, channel: 'both', ringMode: false }]).map(
      (r) => ({ ...r, ringMode: action === 'confirm_ring' ? true : Boolean(r.ringMode) })
    );
    const created = await createCalendarEventForUser(
      auth.userId,
      { ...entry.draft, reminders, source: 'telegram' },
      auth.user
    );
    pendingCalendarDrafts.delete(draftId);
    await telegramService.answerCallbackQuery(cbId, {
      text: action === 'confirm_ring' ? 'Saved with Ring Mode!' : 'Saved to Calendar!',
      fetchImpl,
      tokenOverride,
    });
    await sendDirectBotReply(
      auth,
      {
        source: 'calendar',
        title: 'Event Saved',
        text:
          `Added "${created.title}" on ${created.date} (${created.category}).\n` +
          `Reminders active: ${(created.reminders || []).map((r) => formatLeadLabel(r.unit, r.value)).join(', ')}` +
          (action === 'confirm_ring' ? ' (Ring Mode ON).' : '.'),
        deepLinkPath: '/calendar',
      },
      extraOpts
    );
    return { handled: true, authorized: true, action: `cal:${action}`, eventId: String(created._id) };
  }

  if (data.startsWith('bf:debrief:')) {
    const [, , rating, sessionId] = data.split(':');
    if (sessionId) {
      const sess = await WorkoutSession.findOne({ _id: sessionId, userId: auth.userId });
      if (sess) {
        const tag = `[Telegram Debrief: ${rating}]`;
        sess.notes = sess.notes ? `${sess.notes} ${tag}` : tag;
        await sess.save();
      }
    }
    if (rating === 'pain') {
      await telegramService.answerCallbackQuery(cbId, {
        text: 'Stop loading immediately & prioritize recovery.',
        fetchImpl,
        tokenOverride,
      });
      await sendDirectBotReply(
        auth,
        {
          source: 'body_forge',
          title: 'Pain Safety Protocol',
          text:
            'Never train through pain. Please rest the affected area, skip strenuous resistance sets until pain clears, and log the location inside Body Forge -> Wellbeing so your volume auto-protects.',
          deepLinkPath: '/bodyweight/wellbeing',
        },
        extraOpts
      );
      return { handled: true, authorized: true, action: 'bf:debrief:pain' };
    }
    const replyMap = {
      great: 'Glad the session felt strong! Keep hydration steady and protect tonight’s sleep for growth.',
      solid: 'Consistent work logged. Recovery + protein tonight keeps tomorrow’s progressive overload smooth.',
      tough: 'Tough days still build resilience cleanly. Keep tomorrow gentle mobility or rest if soreness stays high.',
    };
    await telegramService.answerCallbackQuery(cbId, { text: `Debrief recorded (${rating}).`, fetchImpl, tokenOverride });
    await sendDirectBotReply(
      auth,
      {
        source: 'body_forge',
        title: 'Debrief Logged',
        text: replyMap[rating] || 'Debrief recorded — recover well before your next session.',
        deepLinkPath: '/bodyweight/weekly',
      },
      extraOpts
    );
    return { handled: true, authorized: true, action: `bf:debrief:${rating}` };
  }

  if (data === 'bf:rest_today') {
    await telegramService.answerCallbackQuery(cbId, { text: 'Recovery day confirmed.', fetchImpl, tokenOverride });
    await sendDirectBotReply(
      auth,
      {
        source: 'body_forge',
        title: 'Active Recovery Confirmed',
        text: 'Taking a planned recovery day is smart training — no heavy sets expected today. Hydrate, stretch lightly, and return fresh.',
        deepLinkPath: '/bodyweight/wellbeing',
      },
      extraOpts
    );
    return { handled: true, authorized: true, action: 'bf:rest_today' };
  }

  if (data.startsWith('bf:snooze:')) {
    const mins = Math.max(5, Math.min(180, Number(data.split(':')[2]) || 30));
    await telegramService.answerCallbackQuery(cbId, { text: `Check-in paused ${mins}m.`, fetchImpl, tokenOverride });
    await sendDirectBotReply(
      auth,
      {
        source: 'body_forge',
        title: 'Session Snoozed',
        text: `Got it — take ${mins} minutes and warm up smoothly when ready.`,
        deepLinkPath: '/bodyweight/workout',
      },
      extraOpts
    );
    return { handled: true, authorized: true, action: `bf:snooze:${mins}` };
  }

  if (data.startsWith('cmd:')) {
    const cmd = `/${data.slice(4)}`;
    await telegramService.answerCallbackQuery(cbId, { text: `Running ${cmd}...`, fetchImpl, tokenOverride });
    const cmdRes = await handleSlashCommand(auth, cmd, extraOpts);
    return { handled: true, authorized: true, action: data, result: cmdRes };
  }

  if (data.startsWith('coach:done:')) {
    const item = data.split(':')[2] || '';
    const doneRes = await markItemDoneForDate(auth.userId, item, { timezone: auth.tz });
    await telegramService.answerCallbackQuery(cbId, {
      text: doneRes.ok ? `Marked ${doneRes.item} done!` : 'Could not update.',
      fetchImpl,
      tokenOverride,
    });
    if (doneRes.ok) {
      await sendDirectBotReply(
        auth,
        {
          source: doneRes.item === 'chess' ? 'chess_lab' : doneRes.item === 'lang' ? 'languages' : doneRes.item === 'workout' ? 'body_forge' : 'cs_track',
          title: 'Completed Today',
          text: `Marked ${doneRes.item} done for ${doneRes.localDate}. Remaining reminders for it today are cancelled.`,
          deepLinkPath: doneRes.item === 'workout' ? '/bodyweight/workout' : doneRes.item === 'chess' ? '/chess' : doneRes.item === 'lang' ? '/languages' : '/cs',
        },
        extraOpts
      );
    }
    return { handled: true, authorized: true, action: data, result: doneRes };
  }

  if (data.startsWith('coach:snooze:')) {
    const [, , item, minsRaw] = data.split(':');
    const mins = Math.max(5, Math.min(360, Number(minsRaw) || 60));
    const snRes = await snoozeCoachingItem(auth.userId, item, mins);
    await telegramService.answerCallbackQuery(cbId, {
      text: `Snoozed ${item} for ${mins}m.`,
      fetchImpl,
      tokenOverride,
    });
    await sendDirectBotReply(
      auth,
      {
        source: item === 'chess' ? 'chess_lab' : item === 'lang' ? 'languages' : item === 'workout' ? 'body_forge' : 'cs_track',
        title: 'Reminder Snoozed',
        text: `Got it — snoozed ${item} reminders for ${mins} minutes.`,
        deepLinkPath: '/',
      },
      extraOpts
    );
    return { handled: true, authorized: true, action: data, result: snRes };
  }

  if (data.startsWith('coach:skip:')) {
    const skipKey = data.slice('coach:skip:'.length);
    const skRes = await skipCoachingSlot(auth.userId, skipKey, { timezone: auth.tz });
    await telegramService.answerCallbackQuery(cbId, {
      text: 'Skipped for today.',
      fetchImpl,
      tokenOverride,
    });
    return { handled: true, authorized: true, action: data, result: skRes };
  }

  if (data === 'coach:benchmark:ready' || data === 'coach:benchmark:not_today') {
    const todayDate = getAuthoritativeNow(auth.tz).localDate;
    await CsNotificationSetting.updateOne(
      { userId: auth.userId },
      { $set: { 'coaching.northStar.lastBenchmarkOfferedDate': todayDate } }
    );
    const ready = data === 'coach:benchmark:ready';
    await telegramService.answerCallbackQuery(cbId, {
      text: ready ? 'Timer ready — send /pb pushups <reps> 60 after your set!' : 'Deferred — noted.',
      fetchImpl,
      tokenOverride,
    });
    await sendDirectBotReply(
      auth,
      {
        source: 'north_star',
        title: ready ? '60s Benchmark Active' : 'Benchmark Deferred',
        text: ready
          ? 'Warm up 3 minutes, set a 60s timer, hit clean full-ROM reps, and log with:\n/pb pushups <reps> 60'
          : 'No pressure — benchmark noted and deferred.',
        deepLinkPath: '/bodyweight/workout',
      },
      extraOpts
    );
    return { handled: true, authorized: true, action: data };
  }

  if (data.startsWith('p4:approve:') || data.startsWith('p4:revise:')) {
    const [, verb, idx] = data.split(':');
    const approved = verb === 'approve';
    await telegramService.answerCallbackQuery(cbId, {
      text: approved ? `Test #${idx} approved!` : `Send what you'd like changed on Test #${idx}.`,
      fetchImpl,
      tokenOverride,
    });
    await sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: `Phase 4 Review (#${idx})`,
        text: approved
          ? `Recorded approval for Test #${idx}. Say "next" or tell Room Zero in IDE chat to advance.`
          : `Tell Room Zero in chat what to tweak on Test #${idx}.`,
        deepLinkPath: '/',
      },
      extraOpts
    );
    return { handled: true, authorized: true, action: data };
  }

  await telegramService.answerCallbackQuery(cbId, { text: 'OK', fetchImpl, tokenOverride });
  return { handled: true, authorized: true, action: 'unknown' };
}

export async function processTelegramUpdate(update, extraOpts = {}) {
  if (!update || typeof update !== 'object') return { handled: false, reason: 'empty_update' };
  if (!recordProcessedUpdate(update.update_id)) {
    return { handled: false, reason: 'duplicate_update_id' };
  }

  if (update.callback_query) {
    return handleTelegramCallbackQuery(update.callback_query, extraOpts);
  }

  const msg = update.message || update.edited_message;
  const chatId = msg?.chat?.id;
  const fromUserId = msg?.from?.id ?? chatId;
  const text = String(msg?.text || '').trim();
  if (!chatId || !text) {
    return { handled: false, reason: 'no_text_message' };
  }

  if (!isTelegramSenderAllowed(fromUserId)) {
    return { handled: false, authorized: false, ignored: true, code: 'user_not_allowlisted' };
  }

  const normalizedCmd = text.trim().split(/\s+/)[0].toLowerCase().split('@')[0];
  let auth = await resolveAuthorizedUserByChatId(chatId);

  if (!auth && normalizedCmd === '/start') {
    const cleanChat = String(chatId).trim();
    const envChat = String(env.TELEGRAM_CHAT_ID || '').trim();
    const allowlistConfigured = Boolean(
      String(process.env.TELEGRAM_ALLOWED_USER_IDS ?? env.TELEGRAM_ALLOWED_USER_IDS ?? '').trim()
    );
    const singleUserMode =
      env.NODE_ENV !== 'production' && !allowlistConfigured && (await User.countDocuments()) === 1;
    if ((envChat && cleanChat === envChat) || singleUserMode || allowlistConfigured) {
      const targetUser = await User.findOne().sort({ createdAt: 1 }).lean();
      if (targetUser) {
        const existingSetting = await CsNotificationSetting.findOne({ userId: targetUser._id });
        const existingLinkedChat = String(existingSetting?.channels?.telegram?.chatId || '').trim();
        if (!existingLinkedChat || existingLinkedChat === cleanChat || (envChat && cleanChat === envChat)) {
          await CsNotificationSetting.findOneAndUpdate(
            { userId: targetUser._id },
            {
              $set: {
                'channels.telegram.enabled': true,
                'channels.telegram.chatId': cleanChat,
                timezone: existingSetting?.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo',
                'coaching.enabledAt': existingSetting?.coaching?.enabledAt || new Date(),
              },
            },
            { upsert: true, new: true }
          );
          auth = await resolveAuthorizedUserByChatId(cleanChat);
        }
      }
    }
  }

  if (!auth) {
    // Silent ignore for unauthorized chats: never leak presence or send outbound messages.
    return { handled: false, authorized: false, ignored: true, code: 'unauthorized_chat' };
  }

  if (!checkInboundRateLimit(chatId)) {
    await sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Slow Down Briefly',
        text: 'Rate limit reached (max 15 messages/minute). Wait a few seconds and try again.',
        deepLinkPath: '/',
      },
      extraOpts
    );
    return { handled: true, authorized: true, code: 'rate_limited' };
  }

  const handledCommands = new Set([
    '/start',
    '/help',
    '/today',
    '/workout',
    '/plan',
    '/events',
    '/status',
    '/timer',
    '/mute',
    '/unmute',
    '/encourage',
    '/ring',
    '/done',
    '/pb',
    '/birthday',
    '/pause',
    '/resume',
    '/motivate',
    '/finance',
    '/mask',
    '/test',
  ]);

  if (handledCommands.has(normalizedCmd)) {
    const res = await handleSlashCommand(auth, text, {
      ...extraOpts,
      fromUserId: msg?.from?.id ?? chatId,
    });
    return { handled: true, authorized: true, command: normalizedCmd, result: res };
  }

  // A Treasury card is waiting for an amount / date / note typed as a plain reply
  if (!text.startsWith('/') && (await hasAwaitingTreasuryEdit(auth.userId))) {
    const editRes = await handleTreasuryEditReply(auth.userId, text, {
      fetchImpl: extraOpts.fetchImpl || fetch,
      tokenOverride: extraOpts.tokenOverride || null,
    });
    if (editRes.handled) {
      if (editRes.text) {
        await sendDirectBotReply(
          auth,
          { source: 'treasury', title: 'Try Again', text: editRes.text, deepLinkPath: '/treasury' },
          extraOpts
        );
      }
      return { handled: true, authorized: true, command: '/finance', result: { edit: editRes.ok } };
    }
  }

  // If Treasury asked a short category clarification question within the last 30m, handle direct reply
  if (!text.startsWith('/') && (await hasPendingTreasuryClarification(auth.userId))) {
    const finRes = await handleTreasuryTelegramCommand(auth.userId, text, {
      fromUserId: msg?.from?.id ?? chatId,
    });
    if (finRes && !finRes.ignored) {
      const sent = await sendDirectBotReply(
        auth,
        {
          source: 'treasury',
          title: finRes.title || 'Treasury',
          text: finRes.text,
          deepLinkPath: finRes.deepLinkPath || '/treasury',
          replyMarkup: finRes.replyMarkup || null,
        },
        extraOpts
      );
      return { handled: true, authorized: true, command: '/finance', result: sent };
    }
  }

  if (normalizedCmd === '/chess') {
    const firstArg = text.trim().split(/\s+/)[1]?.toLowerCase() || '';
    if (!firstArg || ['today', 'yesterday', 'status'].includes(firstArg) || /^\d{4}-\d{2}-\d{2}$/.test(firstArg)) {
      const res = await handleSlashCommand(auth, text, extraOpts);
      return { handled: true, authorized: true, command: '/chess', result: res };
    }
  }

  if (normalizedCmd === '/cal' && /^\/cal\s+(add|remind|create)\b/i.test(text)) {
    const res = await handleSlashCommand(auth, text, extraOpts);
    return { handled: true, authorized: true, command: '/cal', result: res };
  }

  const replyRes = await handleNaturalConversation(auth, text, extraOpts);
  return { handled: true, authorized: true, routedSource: replyRes?.source, result: replyRes };
}

export async function pollTelegramUpdatesOnce({ fetchImpl = fetch, llmImpl = null } = {}) {
  const token = telegramService.getConfiguredBotToken();
  if (!token || env.TELEGRAM_MODE !== 'polling') {
    return { polled: false, reason: !token ? 'no_token' : 'mode_not_polling', processedCount: 0 };
  }

  const webhook = await telegramService.getWebhookInfo({ fetchImpl });
  if (webhook.ok && webhook.hasWebhook) {
    return { polled: false, reason: 'webhook_active', processedCount: 0 };
  }

  let state = await TelegramBotState.findOne({ key: 'primary' });
  if (!state) {
    state = await TelegramBotState.create({ key: 'primary', lastUpdateId: 0 });
  }

  const offset = state.lastUpdateId ? state.lastUpdateId + 1 : 0;
  const res = await telegramService.getUpdates({ offset, limit: 25, timeoutSec: 0, fetchImpl });
  state.lastPolledAt = new Date();
  if (!res.ok) {
    state.lastError = String(res.errorMessage || res.code || 'poll_failed').slice(0, 400);
    await state.save();
    return { polled: false, reason: state.lastError, processedCount: 0 };
  }

  state.lastError = '';
  let maxId = state.lastUpdateId || 0;
  let processedCount = 0;

  for (const upd of res.updates) {
    if (typeof upd.update_id === 'number' && upd.update_id > maxId) {
      maxId = upd.update_id;
    }
    try {
      await processTelegramUpdate(upd, { fetchImpl, llmImpl });
      processedCount += 1;
    } catch (err) {
      console.error('[telegramBot] Update processing error:', err?.message || err);
    }
  }

  if (maxId > (state.lastUpdateId || 0)) {
    state.lastUpdateId = maxId;
  }
  await state.save();

  return { polled: true, processedCount, lastUpdateId: state.lastUpdateId };
}

export function startTelegramBotPoller() {
  if (!pollerStopped || env.TELEGRAM_MODE !== 'polling' || !telegramService.getConfiguredBotToken()) {
    return;
  }
  pollerStopped = false;
  const intervalMs = Math.max(1000, Math.min(60000, Number(env.TELEGRAM_POLL_INTERVAL_MS || 4000)));

  const tick = async () => {
    if (pollerStopped) return;
    try {
      await pollTelegramUpdatesOnce();
    } catch (err) {
      console.error('[telegramBot] Poller tick failed:', err?.message || err);
    } finally {
      if (!pollerStopped) {
        pollerTimer = setTimeout(tick, intervalMs);
        if (typeof pollerTimer.unref === 'function') {
          pollerTimer.unref();
        }
      }
    }
  };

  pollerTimer = setTimeout(tick, 1500);
  if (typeof pollerTimer.unref === 'function') {
    pollerTimer.unref();
  }
}

export function stopTelegramBotPoller() {
  pollerStopped = true;
  if (pollerTimer) {
    clearTimeout(pollerTimer);
    pollerTimer = null;
  }
}
