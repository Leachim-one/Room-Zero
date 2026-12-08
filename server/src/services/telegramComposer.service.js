import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { TelegramDelivery } from '../models/TelegramDelivery.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import { isFeatureEnabledForUser } from './featureToggleGuard.service.js';
import * as telegramService from './telegram.service.js';
import {
  resolveNotificationTypeKey,
  resolveChannelMode,
  sendMobilePushForUser,
} from './pushNotification.service.js';

export const TELEGRAM_SOURCES = Object.freeze({
  body_forge: Object.freeze({
    key: 'body_forge',
    label: 'Body Forge',
    bracket: '[Body Forge]',
    toggleKey: 'bodyForge',
    featureId: 'bodyweight',
    defaultPath: '/bodyweight',
  }),
  calendar: Object.freeze({
    key: 'calendar',
    label: 'Calendar',
    bracket: '[Calendar]',
    toggleKey: 'calendar',
    featureId: null,
    defaultPath: '/calendar',
  }),
  chess_lab: Object.freeze({
    key: 'chess_lab',
    label: 'Chess Lab',
    bracket: '[Chess Lab]',
    toggleKey: 'chessLab',
    featureId: 'chess',
    defaultPath: '/chess',
  }),
  cs_track: Object.freeze({
    key: 'cs_track',
    label: 'CS Track',
    bracket: '[CS Track]',
    toggleKey: 'csTrack',
    featureId: 'cs',
    defaultPath: '/cs',
  }),
  languages: Object.freeze({
    key: 'languages',
    label: 'Languages',
    bracket: '[Languages]',
    toggleKey: 'languages',
    featureId: 'languages',
    defaultPath: '/languages',
  }),
  prayer: Object.freeze({
    key: 'prayer',
    label: 'Prayer & Rosary',
    bracket: '[Prayer]',
    toggleKey: 'prayer',
    featureId: null,
    defaultPath: '/calendar',
  }),
  north_star: Object.freeze({
    key: 'north_star',
    label: 'North Star',
    bracket: '[North Star]',
    toggleKey: 'bodyForge',
    featureId: 'bodyweight',
    defaultPath: '/bodyweight/workout',
  }),
  encouragement: Object.freeze({
    key: 'encouragement',
    label: 'Room Zero',
    bracket: '[Room Zero Coaching]',
    toggleKey: 'encouragement',
    featureId: null,
    defaultPath: '/',
  }),
  motivation: Object.freeze({
    key: 'motivation',
    label: 'Motivation',
    bracket: '[Motivation]',
    toggleKey: 'encouragement',
    featureId: null,
    defaultPath: '/',
  }),
  ventures: Object.freeze({
    key: 'ventures',
    label: 'Ventures',
    bracket: '[Ventures]',
    toggleKey: 'encouragement',
    featureId: null,
    defaultPath: '/ventures',
  }),
  treasury: Object.freeze({
    key: 'treasury',
    label: 'Treasury',
    bracket: '[Treasury]',
    toggleKey: 'encouragement',
    featureId: null,
    defaultPath: '/treasury',
  }),
  reading: Object.freeze({
    key: 'reading',
    label: 'Reading',
    bracket: '[Reading]',
    toggleKey: 'encouragement',
    featureId: null,
    defaultPath: '/reading',
  }),
});

export function getTelegramSourceMeta(source = 'cs_track') {
  return TELEGRAM_SOURCES[source] || TELEGRAM_SOURCES.cs_track;
}

export function formatSourceTitle(source = 'cs_track', title = '') {
  const meta = getTelegramSourceMeta(source);
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return meta.bracket;
  if (/^\[(Body Forge|Calendar|Chess Lab|CS Track|Languages|Prayer|North Star|Motivation|Ventures|Treasury|Reading|Room Zero[^\]]*)\]/i.test(cleanTitle)) {
    return cleanTitle;
  }
  return `${meta.bracket} ${cleanTitle}`;
}

function parseMinutesHHMM(hhmm = '00:00') {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function isLocalTimeWithinQuietHours(localHHMM, startHHMM = '23:00', endHHMM = '06:00') {
  const cur = parseMinutesHHMM(localHHMM);
  const start = parseMinutesHHMM(startHHMM);
  const end = parseMinutesHHMM(endHHMM);
  if (cur === null || start === null || end === null || start === end) return false;
  if (start > end) {
    return cur >= start || cur < end;
  }
  return cur >= start && cur < end;
}

/**
 * Central composer enforcing source headers, per-source toggles, feature toggles,
 * quiet hours, mute status, and daily caps for ALL Room Zero Telegram messages.
 */
export async function sendModuleTelegramNotification({
  userId,
  source = 'cs_track',
  type = 'GENERIC',
  variantIndex = null,
  scheduledFor = null,
  isLateCatchUp = false,
  priority = 50,
  title = '',
  text = '',
  deepLinkPath = '',
  replyMarkup = null,
  idempotencyKey = null,
  nudgeId = null,
  disableNotification = false,
  bypassQuietHours = false,
  bypassCap = false,
  bypassMute = false,
  bypassSourceToggle = false,
  quietStartOverride = null,
  quietEndOverride = null,
  dailyCapOverride = null,
  fetchImpl = fetch,
  sleepFn,
  tokenOverride = null,
  skipRatePace = false,
  skipMobilePush = false,
  pushFetchImpl = fetch,
  now = new Date(),
  disabledFeaturesOverride = null,
} = {}) {
  const meta = getTelegramSourceMeta(source);
  const setting = await CsNotificationSetting.findOne({ userId });
  const tg = setting?.channels?.telegram || {};
  const chatId = String(tg.chatId || process.env.TELEGRAM_CHAT_ID || '').trim();
  const typeKey = resolveNotificationTypeKey(source, type, title);
  const channelMode = resolveChannelMode(setting, typeKey);
  const wantsTelegram = channelMode === 'telegram' || channelMode === 'both';
  const wantsPush = !skipMobilePush && (channelMode === 'push' || channelMode === 'both');

  if (meta.featureId) {
    const enabled = await isFeatureEnabledForUser(userId, meta.featureId, {
      disabledFeaturesOverride,
    });
    if (!enabled) {
      return {
        ok: false,
        skipped: true,
        code: 'feature_disabled',
        source: meta.key,
        reason: `Module "${meta.label}" is turned off in Settings.`,
      };
    }
  }

  const tz = sanitizeTimezone(setting?.timezone || 'Africa/Porto-Novo');
  const nowObj = getAuthoritativeNow(tz, now);

  if (!bypassMute && setting?.schedule?.mutedUntil) {
    const mutedMs = new Date(setting.schedule.mutedUntil).getTime();
    if (!Number.isNaN(mutedMs) && mutedMs > nowObj.epochMs) {
      return {
        ok: false,
        skipped: true,
        code: 'muted',
        source: meta.key,
        reason: `Telegram notifications are muted until ${new Date(mutedMs).toISOString()}.`,
      };
    }
  }

  const quietStart = quietStartOverride || setting?.schedule?.quietHoursStart || '23:00';
  const quietEnd = quietEndOverride || setting?.schedule?.quietHoursEnd || '06:00';
  if (!bypassQuietHours && isLocalTimeWithinQuietHours(nowObj.localTimeHHMM, quietStart, quietEnd)) {
    return {
      ok: false,
      skipped: true,
      code: 'quiet_hours',
      source: meta.key,
      reason: `Suppressed during quiet hours (${quietStart}-${quietEnd} ${tz}).`,
    };
  }

  const resolvedDeliveryKey =
    idempotencyKey ||
    (nudgeId ? null : `composer:${meta.key}:${nowObj.epochMs}:${Math.random().toString(36).slice(2, 10)}`);

  let mobilePush = null;
  if (wantsPush) {
    mobilePush = await sendMobilePushForUser(userId, {
      source: meta.key,
      type,
      typeKey,
      title: formatSourceTitle(meta.key, title),
      text,
      deepLinkPath: deepLinkPath || meta.defaultPath,
      dedupeKey: resolvedDeliveryKey,
      bypassQuietHours,
      bypassMute,
      fetchImpl: pushFetchImpl,
      now: new Date(nowObj.epochMs),
    }).catch((err) => ({ ok: false, skipped: false, code: 'push_error', message: err?.message }));

    if (!wantsTelegram) {
      return {
        ...mobilePush,
        skippedTelegram: true,
        source: meta.key,
        typeKey,
      };
    }
  }

  if (!tg.enabled && !chatId) {
    return {
      ok: false,
      skipped: true,
      code: 'telegram_unconfigured',
      source: meta.key,
      reason: 'Telegram Chat ID is not configured.',
      mobilePush,
    };
  }
  if (!tg.enabled || !chatId) {
    return {
      ok: false,
      skipped: true,
      code: 'telegram_unconfigured',
      source: meta.key,
      reason: !chatId ? 'Telegram Chat ID is not configured.' : 'Telegram channel is disabled.',
      mobilePush,
    };
  }

  const checkChat = telegramService.validateTelegramChatId(chatId);
  if (!checkChat.valid) {
    return {
      ok: false,
      skipped: true,
      code: 'invalid_chat_id',
      source: meta.key,
      reason: checkChat.error,
      mobilePush,
    };
  }

  const srcToggles = tg.sourceToggles || {};
  if (!bypassSourceToggle && srcToggles[meta.toggleKey] === false) {
    return {
      ok: false,
      skipped: true,
      code: 'source_disabled',
      source: meta.key,
      reason: `Telegram notifications for "${meta.label}" are muted in Telegram preferences.`,
      mobilePush,
    };
  }

  const dailyCap = Math.max(1, Math.min(30, Number(dailyCapOverride ?? setting?.schedule?.dailyCap ?? 3)));
  if (!bypassCap) {
    const windowStart = new Date(nowObj.epochMs - 24 * 3600000);
    const deliveryQuery = {
      userId,
      status: 'sent',
      isDryRun: { $ne: true },
      sentAt: { $gte: windowStart },
    };
    if (String(idempotencyKey || '').startsWith('coach:')) {
      deliveryQuery.idempotencyKey = /^coach:/;
    }
    const recentDeliveries = await TelegramDelivery.find(deliveryQuery)
      .select('sentAt')
      .lean();

    const sentTodayCount = recentDeliveries.filter((d) => {
      if (!d.sentAt) return false;
      const dObj = getAuthoritativeNow(tz, d.sentAt);
      return dObj.localDate === nowObj.localDate;
    }).length;

    if (sentTodayCount >= dailyCap) {
      return {
        ok: false,
        skipped: true,
        code: 'daily_cap_reached',
        source: meta.key,
        reason: `Daily Telegram notification cap (${dailyCap}) already reached for ${nowObj.localDate}.`,
        mobilePush,
      };
    }
  }

  const formattedTitle = formatSourceTitle(meta.key, title);

  const sendOpts = {
    userId,
    configuredChatId: chatId,
    title: formattedTitle,
    deepLinkPath: deepLinkPath || meta.defaultPath,
    idempotencyKey: resolvedDeliveryKey,
    type,
    variantIndex,
    scheduledFor,
    isLateCatchUp,
    priority,
    nudgeId,
    disableNotification: Boolean(disableNotification),
    replyMarkup: replyMarkup || null,
    fetchImpl,
    tokenOverride,
    skipRatePace,
    now: new Date(nowObj.epochMs),
  };
  if (typeof sleepFn === 'function') {
    sendOpts.sleepFn = sleepFn;
  }

  const result = await telegramService.sendMessage(chatId, text, sendOpts);
  return {
    ...result,
    source: meta.key,
    formattedTitle,
    mobilePush,
  };
}
