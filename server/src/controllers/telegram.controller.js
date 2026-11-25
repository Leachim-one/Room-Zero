import crypto from 'crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function sendOk(res, status, data, message = '') {
  return res.status(status).json({ success: true, message, data });
}
import {
  getTelegramStatusForUser,
  detectRecentChatId,
  sendMessage as sendTelegramMessage,
  validateTelegramChatId,
} from '../services/telegram.service.js';
import {
  getOrCreateNotificationSetting,
  updateNotificationSettings,
} from '../services/csNotifications.service.js';
import { deliverProactiveNudge } from '../services/csProactiveNudges.service.js';
import { formatSourceTitle } from '../services/telegramComposer.service.js';
import {
  RING_HONESTY_DISCLOSURE,
  startRingAlert,
  handleRingAction,
  listActiveRingAlerts,
} from '../services/telegramRing.service.js';
import { sendTelegramEncouragement } from '../services/telegramEncouragement.service.js';
import { processTelegramUpdate } from '../services/telegramBot.service.js';
import {
  getTelegramRoutinesOverview,
  updateTelegramRoutines,
} from '../services/telegramRoutines.service.js';

export const testTelegramSchema = z.object({
  body: z
    .object({
      chatId: z.string().max(40).optional(),
      enableChannel: z.boolean().optional(),
      message: z.string().max(1000).optional(),
    })
    .optional(),
});

export const devTriggerNudgeSchema = z.object({
  body: z
    .object({
      nudgeType: z
        .enum([
          'daily_plan',
          'stage_overdue',
          'revision_due',
          'timer_checkin',
          'streak_support',
          'custom_reminder',
        ])
        .optional(),
      title: z.string().max(190).optional(),
      messageText: z.string().max(900).optional(),
      triggerReason: z.string().max(200).optional(),
      bypassSleepingHours: z.boolean().optional(),
      bypassCap: z.boolean().optional(),
      bypassMute: z.boolean().optional(),
      bypassTypeToggle: z.boolean().optional(),
    })
    .optional(),
});

export const getTelegramStatus = asyncHandler(async (req, res) => {
  const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
  const status = await getTelegramStatusForUser(req.user._id, { forceRefresh });
  return sendOk(res, 200, status, 'Telegram status retrieved');
});

export const postTestTelegram = asyncHandler(async (req, res) => {
  const { chatId, enableChannel = true, message = '' } = req.body || {};

  let setting = await getOrCreateNotificationSetting(req.user._id, req.user);
  const incomingChatId = typeof chatId === 'string' ? chatId.trim() : '';

  if (incomingChatId) {
    const check = validateTelegramChatId(incomingChatId);
    if (!check.valid) {
      throw ApiError.badRequest(check.error);
    }
    const updatedState = await updateNotificationSettings(
      req.user._id,
      {
        channels: {
          telegram: {
            enabled: Boolean(enableChannel),
            chatId: incomingChatId,
          },
        },
      },
      req.user
    );
    setting = updatedState?.settings || (await getOrCreateNotificationSetting(req.user._id, req.user));
  }

  const savedChatId = String(setting?.channels?.telegram?.chatId || '').trim();
  if (!savedChatId) {
    throw ApiError.badRequest(
      'No Telegram Chat ID saved yet. Enter your Chat ID or click "Find my Chat ID" first.'
    );
  }

  const testBody =
    String(message || '').trim() ||
    'Connected! Your Room Zero CS Mentor can now send study nudges and timer check-ins right here.';

  const sendResult = await sendTelegramMessage(savedChatId, testBody, {
    userId: req.user._id,
    configuredChatId: savedChatId,
    title: formatSourceTitle('cs_track', 'Telegram Connected'),
    deepLinkPath: '/settings',
    idempotencyKey: null,
  });

  const updatedStatus = await getTelegramStatusForUser(req.user._id);
  return sendOk(
    res,
    200,
    {
      ...sendResult,
      status: updatedStatus,
    },
    sendResult.message
  );
});

export const telegramPreferencesSchema = z.object({
  body: z.object({
    enabled: z.boolean().optional(),
    chatId: z.string().max(40).optional(),
    sourceToggles: z
      .object({
        bodyForge: z.boolean().optional(),
        calendar: z.boolean().optional(),
        chessLab: z.boolean().optional(),
        csTrack: z.boolean().optional(),
        encouragement: z.boolean().optional(),
      })
      .optional(),
    ringMode: z
      .object({
        enabled: z.boolean().optional(),
        intervalMinutes: z.number().int().min(1).max(30).optional(),
        maxRings: z.number().int().min(1).max(10).optional(),
      })
      .optional(),
    encouragement: z
      .object({
        enabled: z.boolean().optional(),
        dailyCap: z.number().int().min(1).max(3).optional(),
        persona: z.enum(['mentor', 'trainer', 'balanced']).optional(),
      })
      .optional(),
    bodyForgeSchedule: z
      .object({
        morningTime: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
        eveningCheckTime: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
        postWorkoutDebrief: z.boolean().optional(),
      })
      .optional(),
    quietHoursStart: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
    quietHoursEnd: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
    dailyCap: z.number().int().min(1).max(12).optional(),
    mutedUntil: z.string().nullable().optional(),
  }),
});

export const testRingAlertSchema = z.object({
  body: z
    .object({
      source: z.enum(['body_forge', 'calendar', 'chess_lab', 'cs_track', 'encouragement']).optional(),
      title: z.string().max(150).optional(),
      body: z.string().max(1000).optional(),
      intervalMinutes: z.number().int().min(1).max(30).optional(),
      maxRings: z.number().int().min(1).max(10).optional(),
    })
    .optional(),
});

export const ringActionSchema = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
  body: z.object({
    action: z.enum(['done', 'snooze', 'stop']),
    snoozeMinutes: z.number().int().min(1).max(120).optional(),
  }),
});

export const sendEncouragementSchema = z.object({
  body: z
    .object({
      previewOnly: z.boolean().optional(),
      persona: z.enum(['mentor', 'trainer', 'balanced']).optional(),
      bypassCap: z.boolean().optional(),
    })
    .optional(),
});

export const putTelegramPreferences = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const tgPatch = {};
  if (typeof b.enabled === 'boolean') tgPatch.enabled = b.enabled;
  if (b.chatId !== undefined) tgPatch.chatId = b.chatId;
  if (b.sourceToggles) tgPatch.sourceToggles = b.sourceToggles;
  if (b.ringMode) tgPatch.ringMode = b.ringMode;
  if (b.encouragement) tgPatch.encouragement = b.encouragement;
  if (b.bodyForgeSchedule) tgPatch.bodyForgeSchedule = b.bodyForgeSchedule;

  const schedulePatch = {};
  if (b.quietHoursStart !== undefined) schedulePatch.quietHoursStart = b.quietHoursStart;
  if (b.quietHoursEnd !== undefined) schedulePatch.quietHoursEnd = b.quietHoursEnd;
  if (b.dailyCap !== undefined) schedulePatch.dailyCap = b.dailyCap;
  if (b.mutedUntil !== undefined) schedulePatch.mutedUntil = b.mutedUntil;

  await updateNotificationSettings(
    req.user._id,
    {
      channels: Object.keys(tgPatch).length > 0 ? { telegram: tgPatch } : undefined,
      schedule: Object.keys(schedulePatch).length > 0 ? schedulePatch : undefined,
    },
    req.user
  );

  const updatedStatus = await getTelegramStatusForUser(req.user._id);
  return sendOk(res, 200, updatedStatus, 'Telegram preferences saved');
});

export const getActiveRingAlerts = asyncHandler(async (req, res) => {
  const alerts = await listActiveRingAlerts(req.user._id);
  return sendOk(
    res,
    200,
    {
      alerts,
      disclosure: RING_HONESTY_DISCLOSURE,
    },
    'Active ring alerts retrieved'
  );
});

export const postTestRingAlert = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const result = await startRingAlert({
    userId: req.user._id,
    source: b.source || 'calendar',
    title: b.title || 'Room Zero Ring Alert Test',
    body:
      b.body ||
      'Ring Mode escalation check: repeated Telegram alerts run on your interval until you tap Done, Snooze, or Stop Ring.',
    deepLinkPath: '/settings',
    intervalMinutes: b.intervalMinutes,
    maxRings: b.maxRings,
  });

  return sendOk(
    res,
    200,
    {
      ...result,
      disclosure: RING_HONESTY_DISCLOSURE,
    },
    result.ok ? 'Ring alert started' : result.message
  );
});

export const postRingAlertAction = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { action, snoozeMinutes } = req.body || {};
  const result = await handleRingAction({
    userId: req.user._id,
    alertId: id,
    action,
    snoozeMinutes,
  });
  if (!result.ok) {
    throw ApiError.notFound(result.reason || 'Ring alert not found');
  }
  return sendOk(res, 200, result, 'Ring alert updated');
});

export const postSendEncouragement = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const result = await sendTelegramEncouragement({
    userId: req.user._id,
    persona: b.persona || null,
    previewOnly: Boolean(b.previewOnly),
    bypassCap: Boolean(b.bypassCap),
  });
  return sendOk(
    res,
    200,
    result,
    b.previewOnly ? 'Encouragement preview generated' : 'Encouragement processed'
  );
});

export function isValidWebhookSecretHeader(headerVal = '', expectedSecret = env.TELEGRAM_WEBHOOK_SECRET) {
  const expected = String(expectedSecret || '').trim();
  const actual = String(headerVal || '').trim();
  if (!expected || !actual) return false;
  const bufA = Buffer.from(expected, 'utf8');
  const bufB = Buffer.from(actual, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export const postTelegramWebhook = asyncHandler(async (req, res) => {
  const secretHeader = req.get('X-Telegram-Bot-Api-Secret-Token') || '';
  if (!isValidWebhookSecretHeader(secretHeader)) {
    throw ApiError.forbidden('Invalid or missing Telegram webhook secret token.');
  }
  const outcome = await processTelegramUpdate(req.body);
  return sendOk(res, 200, outcome, 'Webhook update processed');
});

export const postDetectTelegramChatId = asyncHandler(async (req, res) => {
  const result = await detectRecentChatId();
  return sendOk(res, 200, result, result.message);
});

export const postDevTriggerNudge = asyncHandler(async (req, res) => {
  if (env.NODE_ENV === 'production') {
    throw ApiError.forbidden('Dev trigger endpoint is disabled in production.');
  }

  const body = req.body || {};
  const result = await deliverProactiveNudge({
    userId: req.user._id,
    user: req.user,
    nudgeType: body.nudgeType || 'daily_plan',
    title: body.title || '',
    messageText: body.messageText || '',
    triggerReason: body.triggerReason || 'Manual Telegram test trigger',
    requestedChannels: ['telegram'],
    bypassSleepingHours: body.bypassSleepingHours ?? true,
    bypassCap: body.bypassCap ?? true,
    bypassMute: body.bypassMute ?? true,
    bypassTypeToggle: body.bypassTypeToggle ?? true,
  });

  return sendOk(res, 200, result, 'Proactive nudge delivery executed');
});

export const routinePatchSchema = z.object({
  body: z.object({
    morningEnabled: z.boolean().optional(),
    nightEnabled: z.boolean().optional(),
    wakeTimeHHMM: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
    bedtimeHHMM: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
    internshipDays: z.array(z.string().max(16)).max(7).optional(),
    internshipWindow: z.string().max(24).optional(),
    peakFocusWindow: z.string().max(24).optional(),
  }),
});

export const getTelegramRoutines = asyncHandler(async (req, res) => {
  const data = await getTelegramRoutinesOverview(req.user._id, req.user.timezone);
  return sendOk(res, 200, data);
});

export const patchTelegramRoutines = asyncHandler(async (req, res) => {
  const data = await updateTelegramRoutines(req.user._id, req.body || {}, req.user.timezone);
  return sendOk(
    res,
    200,
    data,
    data.sleepAdjusted ? data.sleepGuardNote : 'Morning/night routine schedule saved'
  );
});
