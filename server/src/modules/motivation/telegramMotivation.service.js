import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { TELEGRAM_COACHING_CONFIG } from '../../config/telegramCoaching.config.js';
import { CsNotificationSetting } from '../../models/CsNotificationSetting.js';
import { TelegramDelivery } from '../../models/TelegramDelivery.js';
import { MotivationLog } from './MotivationLog.model.js';
import {
  buildUserPendingActivitySnapshot,
  selectMotivationActivity,
} from './telegramMotivationSelector.service.js';
import {
  loadPreservedMotivationPool,
  generateUniqueTelegramMotivation,
} from './telegramMotivationGenerator.service.js';
import * as telegramService from '../../services/telegram.service.js';
import { isLocalTimeWithinQuietHours } from '../../services/telegramComposer.service.js';
import { getAuthoritativeNow, formatLocalDateKey, sanitizeTimezone } from '../../services/csClock.service.js';
import { ApiError } from '../../utils/ApiError.js';

const TRAINING_NUDGE_TYPES = new Set([
  'MORNING_GREETING',
  'TRAINING_OR_REST',
  'TRAINING_NUDGE_1',
  'TRAINING_NUDGE_2',
  'TRAINING_NUDGE_3',
  'DAILY_CHALLENGE',
]);

// In-process last button click map to protect rapid concurrent double-clicks immediately
const inMemoryButtonLock = new Map();

export function resetMotivationButtonDebounceForTests() {
  inMemoryButtonLock.clear();
}

export function getMotivationScheduleSlots() {
  const raw = String(process.env.MOTIVATION_SLOTS || env.MOTIVATION_SLOTS || '09:30,14:30,18:30');
  const slots = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s));
  return slots.length > 0 ? slots.slice(0, 3) : ['09:30', '14:30', '18:30'];
}

export function parseSlotMinutes(hhmm = '00:00') {
  const m = String(hhmm).match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function assertMotivationEnvConfigured({ requireChatId = true, chatIdOverride = '' } = {}) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) {
    throw ApiError.internal('TELEGRAM_BOT_TOKEN is missing on the server.');
  }
  if (requireChatId) {
    const cid = String(chatIdOverride || process.env.TELEGRAM_CHAT_ID || env.TELEGRAM_CHAT_ID || '').trim();
    if (!cid) {
      throw ApiError.badRequest(
        'Telegram Chat ID is not linked yet. Open your Telegram bot, press Start, or set TELEGRAM_CHAT_ID in Settings.'
      );
    }
  }
}

/**
 * Resolves the user's configured Chat ID strictly on the server.
 */
export async function resolveUserTelegramChatId(userId) {
  const setting = await CsNotificationSetting.findOne({ userId }).lean();
  const dbChatId = String(setting?.channels?.telegram?.chatId || '').trim();
  const envChatId = String(process.env.TELEGRAM_CHAT_ID || env.TELEGRAM_CHAT_ID || '').trim();
  return {
    setting,
    chatId: dbChatId || envChatId,
    telegramEnabled: setting?.channels?.telegram?.enabled !== false && Boolean(dbChatId || envChatId),
  };
}

/**
 * Sends a unique, pending-aware motivation message strictly to Telegram.
 * Returns only delivery metadata (NEVER returns the generated message body to UI trigger callers).
 */
export async function sendTelegramMotivationForUser({
  userId,
  trigger = 'button', // 'button' | 'schedule' | 'command'
  slot = '',
  forcedPendingSnapshot = null,
  forcedLocalTimeHHMM = null,
  forcedLocalDate = null,
  now = new Date(),
  fetchImpl = fetch,
  skipRatePace = false,
  tokenOverride = null,
  bypassCaps = false,
} = {}) {
  const nowDate = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const { chatId } = await resolveUserTelegramChatId(userId);
  assertMotivationEnvConfigured({ requireChatId: true, chatIdOverride: chatId });

  const tz = sanitizeTimezone(env.DEFAULT_TZ || TELEGRAM_COACHING_CONFIG.TIMEZONE || 'Africa/Porto-Novo');
  const nowObj = getAuthoritativeNow(tz, nowDate);
  const localDate = forcedLocalDate || formatLocalDateKey(nowObj.epochMs, tz);
  const localHHMM = forcedLocalTimeHHMM || nowObj.localTimeHHMM;

  const debounceSec = Math.max(
    1,
    Number(process.env.MOTIVATION_BUTTON_DEBOUNCE_SEC || env.MOTIVATION_BUTTON_DEBOUNCE_SEC || 8)
  );
  const hourlyCap = Math.max(
    1,
    Number(process.env.MOTIVATION_HOURLY_CAP || env.MOTIVATION_HOURLY_CAP || 6)
  );

  // Enforce button debounce (8s default) + hourly cap (6 default)
  if (trigger === 'button' && !bypassCaps) {
    const key = String(userId);
    const prevMemMs = inMemoryButtonLock.get(key) || 0;
    if (nowDate.getTime() - prevMemMs < debounceSec * 1000) {
      throw new ApiError(429, `Please wait ${debounceSec}s between clicks so Telegram is not flooded.`, {
        code: 'button_debounced',
      });
    }

    const oneHourAgo = new Date(nowDate.getTime() - 3600 * 1000);
    const [lastButtonLog, sentLastHour] = await Promise.all([
      MotivationLog.findOne({ userId, trigger: 'button', status: { $in: ['sent', 'dry_run'] } })
        .sort({ sent_at: -1 })
        .lean(),
      MotivationLog.countDocuments({
        userId,
        trigger: 'button',
        status: { $in: ['sent', 'dry_run'] },
        sent_at: { $gte: oneHourAgo },
      }),
    ]);

    if (lastButtonLog?.sent_at && nowDate.getTime() - new Date(lastButtonLog.sent_at).getTime() < debounceSec * 1000) {
      throw new ApiError(429, `Please wait ${debounceSec}s before requesting another message.`, {
        code: 'button_debounced',
      });
    }
    if (sentLastHour >= hourlyCap) {
      throw new ApiError(
        429,
        `Hourly limit (${hourlyCap} button messages/hour) reached. Take action on the last message first!`,
        { code: 'hourly_cap_reached' }
      );
    }
    inMemoryButtonLock.set(key, nowDate.getTime());
  }

  // Gather snapshot & recent 90-day logs in parallel
  const ninetyDaysAgo = new Date(nowDate.getTime() - 90 * 24 * 3600 * 1000);
  const [snapshotRes, recent90DayLogs, userPool] = await Promise.all([
    forcedPendingSnapshot
      ? Promise.resolve({ pendingSnapshot: forcedPendingSnapshot, localTimeHHMM: localHHMM, localDate })
      : buildUserPendingActivitySnapshot(userId, { now: nowDate, timezone: tz }),
    MotivationLog.find({
      userId,
      status: { $in: ['sent', 'dry_run'] },
      sent_at: { $gte: ninetyDaysAgo },
    })
      .sort({ sent_at: -1 })
      .limit(500)
      .lean(),
    loadPreservedMotivationPool(userId),
  ]);

  const recentTypes = recent90DayLogs.map((l) => l.activity_type).filter(Boolean);
  const selection = selectMotivationActivity({
    pendingSnapshot: snapshotRes.pendingSnapshot,
    recentActivityTypes: recentTypes,
    localHHMM,
  });

  // For scheduled sends, skip when ALL_DONE (nothing pending)
  if (trigger === 'schedule' && selection.activityType === 'ALL_DONE') {
    return { ok: true, skipped: true, reason: 'all_done_nothing_pending' };
  }

  const generated = await generateUniqueTelegramMotivation({
    activityType: selection.activityType,
    secondaryPending: selection.secondaryPending,
    timeWindow: selection.timeWindow,
    isRestDay: selection.isRestDay,
    recent90DayLogs,
    userPool,
    useAi: env.NODE_ENV !== 'test',
    seedOffset: recent90DayLogs.length,
  });

  const sendRes = await telegramService.sendMessage(chatId, generated.text, {
    userId,
    configuredChatId: chatId,
    title: 'Room Zero Motivation',
    type: `MOTIVATION_${selection.activityType}`,
    parseMode: 'HTML',
    disableWebPagePreview: true,
    idempotencyKey:
      trigger === 'schedule' && slot ? `motiv:${localDate}:${slot}` : `motiv:${trigger}:${nowDate.getTime()}:${Math.random().toString(36).slice(2, 7)}`,
    fetchImpl,
    skipRatePace,
    tokenOverride,
    now: nowDate,
  });

  const logStatus = !sendRes.ok ? 'failed' : sendRes.dryRun ? 'dry_run' : 'sent';
  await MotivationLog.create({
    userId,
    activity_type: selection.activityType,
    text: generated.text,
    text_hash: generated.textHash,
    opening_key: generated.openingKey,
    tone: generated.tone,
    opening_style: generated.openingStyle,
    trigger,
    slot: slot || '',
    localDate,
    sent_at: nowDate,
    telegram_message_id: sendRes.messageIds?.[0] || '',
    status: logStatus,
    error: sendRes.ok ? '' : String(sendRes.message || sendRes.code || 'send_failed').slice(0, 400),
  });

  if (!sendRes.ok) {
    // Release debounce lock on error so user can fix issue and retry immediately
    if (trigger === 'button') inMemoryButtonLock.delete(String(userId));
    const statusMap = {
      rate_limited: 429,
      bot_not_started: 400,
      chat_not_found: 400,
      invalid_chat_id: 400,
      bot_blocked: 403,
      token_invalid: 502,
      unconfigured: 500,
      network_timeout: 504,
    };
    throw new ApiError(statusMap[sendRes.code] || 502, sendRes.message || 'Telegram delivery failed.', {
      code: sendRes.code,
      retryAfterSec: sendRes.retryAfterSec ?? null,
    });
  }

  return {
    ok: true,
    skipped: false,
    activityType: selection.activityType,
    telegramMessageId: sendRes.messageIds?.[0] || (sendRes.dryRun ? 'dry-run' : ''),
    sentAt: nowDate.toISOString(),
    dryRun: Boolean(sendRes.dryRun),
    _debugGeneratedText: process.env.NODE_ENV === 'test' ? generated.text : undefined,
  };
}

/**
 * Scheduled Motivation Tick (09:30, 14:30, 18:30 Africa/Porto-Novo):
 * - Strictly gated by MOTIVATION_SCHEDULE_ENABLED (must be approved first in Phase 6).
 * - Respects quiet hours 23:00–06:00.
 * - Max 3 scheduled motivation messages per local day.
 * - Skips if ALL_DONE (nothing pending).
 * - Shares daily Telegram budget and keeps >= 45 min spacing from training nudges.
 */
export async function runTelegramMotivationSchedulerTick({
  now = new Date(),
  fetchImpl = fetch,
  skipRatePace = false,
  forceScheduleEnabled = null,
} = {}) {
  const scheduleEnabled =
    typeof forceScheduleEnabled === 'boolean'
      ? forceScheduleEnabled
      : String(process.env.MOTIVATION_SCHEDULE_ENABLED || env.MOTIVATION_SCHEDULE_ENABLED)
          .toLowerCase() === 'true';

  if (!scheduleEnabled) {
    return { checked: 0, sent: 0, skippedReason: 'schedule_disabled' };
  }

  const tz = sanitizeTimezone(env.DEFAULT_TZ || TELEGRAM_COACHING_CONFIG.TIMEZONE || 'Africa/Porto-Novo');
  const nowObj = getAuthoritativeNow(tz, now);
  const quietStart = TELEGRAM_COACHING_CONFIG.QUIET_HOURS.start || '23:00';
  const quietEnd = TELEGRAM_COACHING_CONFIG.QUIET_HOURS.end || '06:00';

  if (isLocalTimeWithinQuietHours(nowObj.localTimeHHMM, quietStart, quietEnd)) {
    return { checked: 0, sent: 0, skippedReason: 'quiet_hours' };
  }

  const slots = getMotivationScheduleSlots();
  const nowMin = parseSlotMinutes(nowObj.localTimeHHMM);
  const dueSlot = slots.find((s) => {
    const sm = parseSlotMinutes(s);
    if (sm === null || nowMin === null) return false;
    return nowMin >= sm && nowMin - sm < 25;
  });

  if (!dueSlot) {
    return { checked: 0, sent: 0, skippedReason: 'outside_slot_window' };
  }

  const settingsList = await CsNotificationSetting.find({
    'channels.telegram.enabled': true,
    'channels.telegram.chatId': { $ne: '' },
  }).lean();

  let sentCount = 0;
  const details = [];

  for (const setting of settingsList) {
    const userId = setting.userId;

    // Max 3 scheduled motivation messages per local day, and never repeat same slot
    const [todaySchedLogs, recentDeliveries] = await Promise.all([
      MotivationLog.find({
        userId,
        trigger: 'schedule',
        localDate: nowObj.localDate,
        status: { $in: ['sent', 'dry_run'] },
      }).lean(),
      TelegramDelivery.find({
        userId,
        status: 'sent',
        isDryRun: { $ne: true },
        sentAt: { $gte: new Date(nowObj.epochMs - 24 * 3600000) },
      })
        .select('type sentAt')
        .lean(),
    ]);

    if (todaySchedLogs.length >= 3 || todaySchedLogs.some((l) => l.slot === dueSlot)) {
      details.push({ userId: String(userId), status: 'skipped_slot_or_cap' });
      continue;
    }

    // Shared daily Telegram message budget check
    const sharedDailyBudget = Number(setting?.coaching?.dailyBudget || setting?.schedule?.dailyCap || 20);
    const deliveriesToday = recentDeliveries.filter(
      (d) => d.sentAt && formatLocalDateKey(d.sentAt, tz) === nowObj.localDate
    );
    if (deliveriesToday.length >= sharedDailyBudget) {
      details.push({ userId: String(userId), status: 'skipped_shared_budget' });
      continue;
    }

    // Enforce 45-minute minimum spacing from training nudges
    const fortyFiveMinsMs = 45 * 60 * 1000;
    const tooCloseToTraining = deliveriesToday.some(
      (d) =>
        TRAINING_NUDGE_TYPES.has(d.type) &&
        Math.abs(nowObj.epochMs - new Date(d.sentAt).getTime()) < fortyFiveMinsMs
    );
    if (tooCloseToTraining) {
      details.push({ userId: String(userId), status: 'skipped_45m_training_spacing' });
      continue;
    }

    try {
      const res = await sendTelegramMotivationForUser({
        userId,
        trigger: 'schedule',
        slot: dueSlot,
        now: new Date(nowObj.epochMs),
        fetchImpl,
        skipRatePace,
      });
      if (!res.skipped && res.ok) sentCount += 1;
      details.push({ userId: String(userId), status: res.skipped ? 'skipped_all_done' : 'sent' });
    } catch (err) {
      details.push({ userId: String(userId), status: 'error', reason: err.message });
    }
  }

  return {
    checked: settingsList.length,
    sent: sentCount,
    dueSlot,
    localDate: nowObj.localDate,
    details,
  };
}
