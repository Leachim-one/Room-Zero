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

export async function resolveAuthorizedUserByChatId(chatId) {
  const cleanChatId = String(chatId ?? '').trim();
  if (!cleanChatId) return null;

  const setting = await CsNotificationSetting.findOne({
    'channels.telegram.chatId': cleanChatId,
    'channels.telegram.enabled': true,
  });
  if (!setting) return null;

  const user = await User.findById(setting.userId).select('name email timezone').lean();
  if (!user) return null;

  return {
    userId: setting.userId,
    user,
    setting,
    chatId: cleanChatId,
    tz: sanitizeTimezone(setting.timezone || user.timezone || env.DEFAULT_TZ),
  };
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
    fetchImpl: extraOpts.fetchImpl || fetch,
    skipRatePace: Boolean(extraOpts.skipRatePace),
    tokenOverride: extraOpts.tokenOverride || null,
  });
}

async function buildTodaySummaryText(auth) {
  const nowObj = getAuthoritativeNow(auth.tz);
  const [dayLog, stages, timer, bfProg, lifeEntries, chessEnabled, bwEnabled] = await Promise.all([
    DayLog.findOne({ userId: auth.userId, date: nowObj.localDate }).lean(),
    CsStageProgress.find({ userId: auth.userId }).select('stageId title status completedTopics totalTopics').lean(),
    CsActiveTimer.findOne({ userId: auth.userId }).lean(),
    BodyweightProgram.findOne({ userId: auth.userId }).sort({ generatedAt: -1 }).lean(),
    PersonalLifeEntry.find({ userId: auth.userId, date: { $gte: nowObj.localDate } })
      .sort({ date: 1 })
      .limit(3)
      .lean(),
    isFeatureEnabledForUser(auth.userId, 'chess'),
    isFeatureEnabledForUser(auth.userId, 'bodyweight'),
  ]);

  const activeStage = stages.find((s) => s.status === 'active') || stages[0];
  const lines = [
    `Date: ${nowObj.weekday}, ${nowObj.formattedDate} (${nowObj.localTime12h})`,
    '',
    `CS Track: ${activeStage ? `${activeStage.title} (${activeStage.completedTopics || 0}/${activeStage.totalTopics || 0} topics)` : 'Ready on Day 1'}${timer ? ` • Timer ${timer.status}` : ''}`,
  ];

  if (bwEnabled) {
    const todayIdx = new Date(nowObj.epochMs).getDay();
    const todayPlan = bfProg?.schedule?.find((d) => d.dayIndex === todayIdx);
    if (todayPlan) {
      lines.push(
        todayPlan.isRest
          ? `Body Forge: Active Recovery / Rest day (${todayPlan.mobilityBlock?.title || 'light mobility'})`
          : `Body Forge: ${todayPlan.focus} (${todayPlan.exercises?.length || 0} exercises, ~${todayPlan.targetDurationMin} min)`
      );
    } else {
      lines.push('Body Forge: Open Body Forge Weekly Split to generate your active program.');
    }
  }

  if (chessEnabled) {
    const chessProf = await ChessProfile.findOne({ userId: auth.userId }).select('rating gamesPlayed').lean();
    lines.push(`Chess Lab: ${chessProf?.rating || 400} Elo (${chessProf?.gamesPlayed || 0} games played)`);
  }

  lines.push(
    `Calendar / Upcoming notes: ${
      lifeEntries.length > 0
        ? lifeEntries.map((e) => `${e.date}: ${e.title}`).join('; ')
        : 'No upcoming notes on file yet'
    }`
  );
  lines.push(`Checklist logged today: ${dayLog?.checklist ? Object.values(dayLog.checklist).filter(Boolean).length : 0} items checked`);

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
    return sendDirectBotReply(
      auth,
      {
        source: 'cs_track',
        title: 'Room Zero Bot Ready',
        text:
          `Welcome, ${auth.user.name || 'Trainee'}. Your Room Zero account is linked.\n\n` +
          `Commands:\n` +
          `/today — Daily cross-app briefing\n` +
          `/plan — Current CS stage & curriculum progress\n` +
          `/workout — Today's exercises, sets, reps & rest times\n` +
          `/events — Upcoming notes & reminders\n` +
          `/status — Active timer, ratings, streak & mute status\n` +
          `/timer start | stop | status — Control your CS focus timer\n` +
          `/encourage — Full personal encouragement message\n` +
          `/ring — Test Ring Mode alert (escalates until stopped)\n` +
          `/mute [hours] | /unmute — Pause or resume alerts\n\n` +
          `You can also text normally (or prefix with /cs, /forge, /cal, /chess) and I will route your question to the right trainer or mentor.`,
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
    const [timer, bf, chess] = await Promise.all([
      CsActiveTimer.findOne({ userId: auth.userId }).lean(),
      BodyForgeProfile.findOne({ userId: auth.userId }).select('weight targetWeight goal').lean(),
      ChessProfile.findOne({ userId: auth.userId }).select('rating gamesPlayed').lean(),
    ]);
    const muted = auth.setting?.schedule?.mutedUntil && new Date(auth.setting.schedule.mutedUntil).getTime() > nowObj.epochMs;
    const text =
      `Local time: ${nowObj.localTime12h} (${auth.tz})\n` +
      `CS Timer: ${timer ? `${timer.status} (${timer.label || 'Focus'})` : 'Idle'}\n` +
      `Body Forge: Goal ${bf?.goal || 'lean athletic'}${bf?.weight ? ` • ${bf.weight}kg` : ''}\n` +
      `Chess Lab: ${chess?.rating || 400} Elo (${chess?.gamesPlayed || 0} games)\n` +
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
  const data = String(callbackQuery?.data || '');
  const fetchImpl = extraOpts.fetchImpl || fetch;
  const tokenOverride = extraOpts.tokenOverride || null;

  const auth = await resolveAuthorizedUserByChatId(chatId);
  if (!auth) {
    await telegramService.answerCallbackQuery(cbId, {
      text: 'This chat is not authorized for Room Zero.',
      showAlert: false,
      fetchImpl,
      tokenOverride,
    });
    return { handled: true, authorized: false };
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
  const text = String(msg?.text || '').trim();
  if (!chatId || !text) {
    return { handled: false, reason: 'no_text_message' };
  }

  const auth = await resolveAuthorizedUserByChatId(chatId);
  if (!auth) {
    await telegramService.sendMessage(
      String(chatId),
      'This Telegram chat is not linked to an active Room Zero account. Open Room Zero -> Settings -> Telegram Hub to link your numeric Chat ID.',
      {
        title: '[Room Zero] Authorization Required',
        fetchImpl: extraOpts.fetchImpl || fetch,
        skipRatePace: Boolean(extraOpts.skipRatePace),
        tokenOverride: extraOpts.tokenOverride || null,
      }
    );
    return { handled: true, authorized: false, code: 'unauthorized_chat' };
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

  const normalizedCmd = text.trim().split(/\s+/)[0].toLowerCase().split('@')[0];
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
  ]);

  if (handledCommands.has(normalizedCmd)) {
    const res = await handleSlashCommand(auth, text, extraOpts);
    return { handled: true, authorized: true, command: normalizedCmd, result: res };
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
