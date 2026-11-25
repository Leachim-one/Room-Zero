import { z } from 'zod';
import { User } from '../models/User.js';
import { DayLog } from '../models/DayLog.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { WellbeingLog } from '../models/WellbeingLog.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { TelegramEncouragementLog } from '../models/TelegramEncouragementLog.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import { callGroqJson } from './groqService.js';
import { sendModuleTelegramNotification } from './telegramComposer.service.js';

const encouragementSchema = z.object({
  message: z.string().min(350).max(2200),
});

const LOW_MOOD_PATTERNS = [
  /hopeless/i,
  /worthless/i,
  /give up/i,
  /giving up/i,
  /no point/i,
  /pointless/i,
  /empty/i,
  /tired of living/i,
  /can'?t go on/i,
  /exhausted inside/i,
  /nobody cares/i,
];

const GUILT_SHAME_PATTERNS = [
  /lazy/i,
  /pathetic/i,
  /ashamed/i,
  /failure/i,
  /you failed/i,
  /disappointing/i,
  /pathetic excuse/i,
];

export function countWords(text = '') {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Deterministic safety detector for persistent low mood or hopelessness across recent Wellbeing logs.
 * When triggered, Room Zero MUST NOT invoke an LLM and must respond with grounded human-safe support.
 */
export function detectPersistentLowMood(wellbeingLogs = []) {
  if (!Array.isArray(wellbeingLogs) || wellbeingLogs.length === 0) {
    return { detected: false, reason: '' };
  }

  const recent = wellbeingLogs.slice(0, 3);
  const lowMoodDays = recent.filter((log) => Number(log?.mood) <= 2).length;
  if (lowMoodDays >= 2) {
    return {
      detected: true,
      reason: `${lowMoodDays} of last ${recent.length} wellbeing check-ins recorded low mood (<= 2/5).`,
    };
  }

  for (const log of recent) {
    const notes = String(log?.notes || '');
    if (LOW_MOOD_PATTERNS.some((rx) => rx.test(notes))) {
      return {
        detected: true,
        reason: 'Recent wellbeing notes indicate persistent distress or hopelessness.',
      };
    }
  }

  return { detected: false, reason: '' };
}

export function buildDeterministicSupportiveMessage({ name = 'Friend' } = {}) {
  const firstName = String(name || 'Friend').trim().split(/\s+/)[0] || 'Friend';
  return (
    `Hey ${firstName}, I noticed your recent check-ins show things have been feeling heavy lately, so let us take all scoreboards, streaks, and numbers off your shoulders right now.\n\n` +
    `You do not have to push through heavy days alone or prove anything with another study block or workout set tonight. Your worth is never measured by productivity, completed stages, or numbers on a chart. Right now the only thing that matters is taking small, gentle care of yourself: drink a glass of water, step away from screens for a quiet breath, and let yourself rest without guilt.\n\n` +
    `When a weight lingers across more than a couple of days, talking honestly with someone you trust—a close friend, a family member, a mentor in your corner, or a qualified healthcare or counseling professional—makes a real difference. Please reach out to someone you trust today, even just to say things feel heavy right now. Room Zero will still be here quietly whenever you feel ready.`
  );
}

export function buildDeterministicPersonalizedEncouragement({
  name = 'Champion',
  persona = 'mentor',
  localTime12h = 'today',
  completedStages = 0,
  totalStages = 14,
  activeDaysLogged = 0,
  chessRating = 400,
  chessGames = 0,
  bodyGoal = 'lean athletic physique',
} = {}) {
  const firstName = String(name || 'Champion').trim().split(/\s+/)[0] || 'Champion';
  const greeting =
    persona === 'trainer'
      ? `Hey ${firstName}, checking in with you at ${localTime12h} before the noise of the day takes over.`
      : `Hey ${firstName}, taking a quiet moment with you at ${localTime12h} to step back and look at what you are building.`;

  const midParagraph =
    `So far in Room Zero you have logged ${activeDaysLogged} active training day${activeDaysLogged === 1 ? '' : 's'}, ` +
    `progressed across ${completedStages} of ${totalStages} CS stages, and kept sharpening your mind on the board (${chessGames} recorded game${chessGames === 1 ? '' : 's'} at ${chessRating} Elo) while working steadily toward your ${bodyGoal} goal. Progress in real life rarely looks like a straight vertical line—most of the real strength is built on the ordinary days when nobody is clapping, when you still show up cleanly for one honest session, one clean meal, and proper sleep.`;

  const closing =
    persona === 'trainer'
      ? `You do not need perfection today; you only need your next steady rep, your next focused block, and patience with the process. Keep your standards high and your self-talk respectful. One step at a time—you have everything required inside you already.`
      : `Give yourself credit for the discipline it takes to build quietly over months. Stay patient, protect your recovery just as seriously as your effort, and trust that today's quiet brick belongs in the foundation. Keep going gently and deliberately.`;

  return `${greeting}\n\n${midParagraph}\n\n${closing}`;
}

async function gatherUserTelemetry(userId) {
  const [user, setting, recentDayLogs, stages, bfProfile, chessProfile, wellbeingLogs] =
    await Promise.all([
      User.findById(userId).select('name timezone').lean(),
      CsNotificationSetting.findOne({ userId }).lean(),
      DayLog.find({ userId }).sort({ date: -1 }).limit(14).lean(),
      CsStageProgress.find({ userId }).select('status').lean(),
      BodyForgeProfile.findOne({ userId }).select('goal weight targetWeight').lean(),
      ChessProfile.findOne({ userId }).select('rating gamesPlayed puzzleRating').lean(),
      WellbeingLog.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(3).lean(),
    ]);

  const tz = sanitizeTimezone(setting?.timezone || user?.timezone || 'Africa/Lagos');
  const nowObj = getAuthoritativeNow(tz);
  const completedStages = stages.filter((s) => s.status === 'completed').length;
  const totalStages = Math.max(14, stages.length || 14);
  const activeDaysLogged = recentDayLogs.length;

  return {
    name: user?.name || 'Trainee',
    tz,
    nowObj,
    setting,
    completedStages,
    totalStages,
    activeDaysLogged,
    chessRating: chessProfile?.rating || 400,
    chessGames: chessProfile?.gamesPlayed || 0,
    bodyGoal: bfProfile?.goal || 'lean athletic build',
    wellbeingLogs,
  };
}

export async function generateEncouragementDraft(
  userId,
  { persona = null, llmImpl = null } = {}
) {
  const telemetry = await gatherUserTelemetry(userId);
  const chosenPersona =
    persona || telemetry.setting?.channels?.telegram?.encouragement?.persona || 'mentor';

  const lowMoodCheck = detectPersistentLowMood(telemetry.wellbeingLogs);
  if (lowMoodCheck.detected) {
    const safeText = buildDeterministicSupportiveMessage({ name: telemetry.name });
    return {
      text: safeText,
      wordCount: countWords(safeText),
      persona: chosenPersona,
      mode: 'deterministic_support',
      lowMoodTriggered: true,
      telemetry,
    };
  }

  const systemPrompt =
    `You write full-format, emotionally genuine personal encouragement messages from the user's Room Zero mentor/trainer.\n` +
    `Tone: ${chosenPersona === 'trainer' ? 'calm, warm, grounded athletic coach who believes deeply in their potential' : chosenPersona === 'balanced' ? 'steady blend of wise mentor and grounded coach' : 'deeply thoughtful, emotionally observant personal mentor'}.\n` +
    `Requirements:\n` +
    `- Write 130 to 195 words across 2 or 3 sincere paragraphs.\n` +
    `- Reference their actual context naturally (${telemetry.completedStages}/${telemetry.totalStages} CS stages completed, ${telemetry.activeDaysLogged} recent active days logged, Chess ${telemetry.chessRating} Elo across ${telemetry.chessGames} games, working toward ${telemetry.bodyGoal}, local time ${telemetry.nowObj.localTime12h}).\n` +
    `- Zero guilt-tripping, zero shaming, zero body comparisons, zero hollow generic clichés.\n` +
    `Respond ONLY in strict JSON: {"message": "..."}`;

  const userPrompt = `Write today's encouragement message for ${telemetry.name.split(/\s+/)[0]}.`;

  try {
    const raw = llmImpl
      ? await llmImpl({ systemPrompt, userPrompt, telemetry })
      : await callGroqJson({
          feature: 'instructor_debrief',
          systemPrompt,
          userPrompt,
          temperature: 0.65,
          maxTokens: 500,
          timeoutMs: 8000,
          skipCache: true,
        });

    const parsed = encouragementSchema.safeParse(raw);
    if (parsed.success) {
      const candidate = parsed.data.message.trim();
      const wc = countWords(candidate);
      const hasGuilt = GUILT_SHAME_PATTERNS.some((rx) => rx.test(candidate));
      if (wc >= 110 && wc <= 230 && !hasGuilt) {
        return {
          text: candidate,
          wordCount: wc,
          persona: chosenPersona,
          mode: 'llm',
          lowMoodTriggered: false,
          telemetry,
        };
      }
    }
  } catch {
    // Graceful rule-based fallback
  }

  const fallbackText = buildDeterministicPersonalizedEncouragement({
    name: telemetry.name,
    persona: chosenPersona,
    localTime12h: telemetry.nowObj.localTime12h,
    completedStages: telemetry.completedStages,
    totalStages: telemetry.totalStages,
    activeDaysLogged: telemetry.activeDaysLogged,
    chessRating: telemetry.chessRating,
    chessGames: telemetry.chessGames,
    bodyGoal: telemetry.bodyGoal,
  });

  return {
    text: fallbackText,
    wordCount: countWords(fallbackText),
    persona: chosenPersona,
    mode: 'deterministic_fallback',
    lowMoodTriggered: false,
    telemetry,
  };
}

export async function sendTelegramEncouragement({
  userId,
  persona = null,
  previewOnly = false,
  bypassCap = false,
  llmImpl = null,
  fetchImpl = fetch,
  skipRatePace = false,
  tokenOverride = null,
  now = new Date(),
} = {}) {
  const draft = await generateEncouragementDraft(userId, { persona, llmImpl });
  const localDate = draft.telemetry.nowObj.localDate;
  const encCfg = draft.telemetry.setting?.channels?.telegram?.encouragement || {};
  const dailyCap = Math.max(1, Math.min(3, Number(encCfg.dailyCap ?? 2)));

  if (!previewOnly && !bypassCap) {
    if (encCfg.enabled === false) {
      return {
        ok: false,
        skipped: true,
        code: 'encouragement_disabled',
        reason: 'Encouragement messages are paused in your Telegram preferences.',
        draft,
      };
    }

    const sentToday = await TelegramEncouragementLog.countDocuments({ userId, localDate });
    if (sentToday >= dailyCap) {
      return {
        ok: false,
        skipped: true,
        code: 'encouragement_cap_reached',
        reason: `Daily encouragement cap (${dailyCap}/day) reached for ${localDate}.`,
        draft,
      };
    }
  }

  if (previewOnly) {
    return {
      ok: true,
      preview: true,
      mode: draft.mode,
      persona: draft.persona,
      wordCount: draft.wordCount,
      lowMoodTriggered: draft.lowMoodTriggered,
      text: draft.text,
    };
  }

  const log = await TelegramEncouragementLog.create({
    userId,
    localDate,
    source: 'encouragement',
    persona: draft.persona,
    text: draft.text,
    wordCount: draft.wordCount,
    mode: draft.mode,
  });

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '❤️ Helpful', callback_data: `enc:helpful:${String(log._id)}` },
        { text: '🔕 Fewer like this', callback_data: `enc:less:${String(log._id)}` },
      ],
    ],
  };

  const sendRes = await sendModuleTelegramNotification({
    userId,
    source: 'encouragement',
    title: draft.lowMoodTriggered ? 'Checking In With You' : 'Daily Encouragement',
    text: draft.text,
    deepLinkPath: '/',
    replyMarkup,
    disableNotification: false,
    bypassQuietHours: false,
    bypassCap: true,
    bypassSourceToggle: false,
    fetchImpl,
    skipRatePace,
    tokenOverride,
    now,
  });

  if (sendRes.ok && sendRes.messageIds?.[0]) {
    log.messageId = sendRes.messageIds[0];
    await log.save();
  }

  return {
    ...sendRes,
    logId: String(log._id),
    mode: draft.mode,
    persona: draft.persona,
    wordCount: draft.wordCount,
    lowMoodTriggered: draft.lowMoodTriggered,
    text: draft.text,
  };
}

export async function recordEncouragementFeedback({ userId, logId, feedback = 'helpful' } = {}) {
  const validFeedback = feedback === 'less' ? 'less' : 'helpful';
  const doc = await TelegramEncouragementLog.findOneAndUpdate(
    { _id: logId, userId },
    { $set: { feedback: validFeedback } },
    { new: true }
  );

  if (validFeedback === 'less' && doc) {
    await CsNotificationSetting.updateOne(
      { userId },
      { $set: { 'channels.telegram.encouragement.dailyCap': 1 } }
    );
  }

  return { ok: Boolean(doc), log: doc ? doc.toObject() : null, feedback: validFeedback };
}
