import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { DeviceRegistration } from '../models/DeviceRegistration.js';
import { PushDeliveryLog } from '../models/PushDeliveryLog.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { TreasuryChatState } from '../modules/treasury/TreasuryChatState.model.js';
import { MASKED_AMOUNT_PLACEHOLDER } from '../modules/treasury/treasuryMoneyFormatter.js';
import { sanitizeMotivationTypography } from '../modules/motivation/typographySanitizer.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';

export const DEFAULT_CHANNEL_PREFS = Object.freeze({
  training: 'both',
  calendar: 'both',
  prayer: 'both',
  birthdays: 'both',
  motivation: 'telegram',
  chess: 'telegram',
  treasury: 'both',
  languages: 'both',
  csTrack: 'both',
});

export const PUSH_TYPE_KEYS = Object.freeze(Object.keys(DEFAULT_CHANNEL_PREFS));

const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

export function isExpoPushToken(token = '') {
  return /^Expo(?:nent)?PushToken\[/i.test(String(token || '').trim());
}

export function partitionPushDevices(devices = []) {
  const expo = [];
  const fcm = [];
  for (const dev of devices || []) {
    const provider = String(dev?.provider || '').toLowerCase();
    if (provider === 'fcm' || (!isExpoPushToken(dev?.pushToken) && provider !== 'expo')) {
      fcm.push(dev);
    } else {
      expo.push(dev);
    }
  }
  return { expo, fcm };
}

export function buildFcmV1Payload({ token, title, body, channelId, deepLinkPath = '/', source = 'cs_track', typeKey = 'csTrack' }) {
  return {
    message: {
      token: String(token),
      notification: {
        title: String(title || 'Room Zero'),
        body: String(body || ''),
      },
      data: {
        deepLinkPath: String(deepLinkPath || '/'),
        source: String(source || 'cs_track'),
        typeKey: String(typeKey || 'csTrack'),
      },
      android: {
        priority: 'high',
        notification: {
          channel_id: String(channelId || 'reminders'),
          sound: 'default',
        },
      },
    },
  };
}

export function parseFirebaseServiceAccount(rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  if (!rawJson) return null;
  if (typeof rawJson === 'object' && rawJson.client_email && rawJson.private_key && rawJson.project_id) {
    return rawJson;
  }
  try {
    const parsed = JSON.parse(String(rawJson));
    if (parsed?.client_email && parsed?.private_key && parsed?.project_id) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export async function getFcmAccessToken({ serviceAccount, fetchImpl = fetch, now = new Date() }) {
  if (!serviceAccount?.client_email || !serviceAccount?.private_key) {
    throw new Error('Missing Firebase service account credentials');
  }
  const iat = Math.floor(now.getTime() / 1000);
  const exp = iat + 3600;
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claimB64 = Buffer.from(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: FCM_SCOPE,
      aud: GOOGLE_OAUTH_TOKEN_URL,
      iat,
      exp,
    })
  ).toString('base64url');
  const signingInput = `${headerB64}.${claimB64}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signatureB64 = signer.sign(serviceAccount.private_key).toString('base64url');
  const assertion = `${signingInput}.${signatureB64}`;

  const resp = await fetchImpl(GOOGLE_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.access_token) {
    throw new Error(json?.error_description || json?.error || `OAuth2 token request failed (${resp.status})`);
  }
  return json.access_token;
}

export function resolveNotificationTypeKey(source = 'cs_track', type = '', title = '') {
  const src = String(source || '').toLowerCase();
  const tp = String(type || '').toUpperCase();
  const ttl = String(title || '').toLowerCase();

  if (src === 'calendar' && (tp.includes('BIRTHDAY') || ttl.includes('birthday'))) {
    return 'birthdays';
  }
  if (src === 'body_forge' || src === 'north_star') return 'training';
  if (src === 'calendar') return 'calendar';
  if (src === 'prayer') return 'prayer';
  if (src === 'motivation' || src === 'encouragement' || src === 'ventures' || src === 'reading') {
    return 'motivation';
  }
  if (src === 'chess_lab') return 'chess';
  if (src === 'treasury') return 'treasury';
  if (src === 'languages') return 'languages';
  return 'csTrack';
}

export function resolveChannelMode(setting, typeKey = 'csTrack') {
  const fallback = DEFAULT_CHANNEL_PREFS[typeKey] || 'both';
  const configured = setting?.channels?.mobilePush?.perTypeChannel?.[typeKey];
  if (configured === 'telegram' || configured === 'push' || configured === 'both') {
    return configured;
  }
  return fallback;
}

export function resolveAndroidChannelId(typeKey = 'csTrack') {
  if (typeKey === 'training') return 'training';
  if (typeKey === 'calendar' || typeKey === 'birthdays') return 'calendar';
  if (typeKey === 'prayer') return 'prayer';
  if (typeKey === 'motivation') return 'motivation';
  return 'reminders';
}

export function redactTreasuryPushText(input = '') {
  const str = String(input || '');
  if (!str) return '';
  // Redact Naira/XOF/dollar amounts and standalone numeric amounts so lock screens never leak figures
  return str
    .replace(/(?:₦|NGN\s?|XOF\s?|CFA\s?|\$)\s*[+\-]?\d[\d,]*(?:\.\d+)?(?:\s?[kKmM])?/gi, MASKED_AMOUNT_PLACEHOLDER)
    .replace(/[+\-]?\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, MASKED_AMOUNT_PLACEHOLDER)
    .replace(/[+\-]?\b\d+(?:\.\d+)?\s?[kKmM]\b/g, MASKED_AMOUNT_PLACEHOLDER)
    .replace(/(?<=\b(?:spent|earned|invested|saved|unallocated|total|amount|balance|spent:|earned:)\s+)\d+(?:\.\d+)?/gi, MASKED_AMOUNT_PLACEHOLDER);
}

function isWithinQuietHours(setting, tz, now) {
  const start = setting?.schedule?.quietHoursStart;
  const end = setting?.schedule?.quietHoursEnd;
  if (!start || !end) return false;
  const parseMin = (hhmm) => {
    const m = String(hhmm).match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  };
  const nowObj = getAuthoritativeNow(tz, now);
  const cur = parseMin(nowObj.localTimeHHMM);
  const s = parseMin(start);
  const e = parseMin(end);
  if (cur === null || s === null || e === null || s === e) return false;
  return s > e ? cur >= s || cur < e : cur >= s && cur < e;
}

async function isTreasuryMaskedForUser(userId) {
  const chatState = await TreasuryChatState.findOne({ userId }).select('maskedTelegramAmounts').lean();
  if (typeof chatState?.maskedTelegramAmounts === 'boolean') {
    return chatState.maskedTelegramAmounts;
  }
  return Boolean(env.TELEGRAM_MASK_DEFAULT);
}

/**
 * Central Android mobile push sender. Enforces:
 * - Sanitized typography (no em/en dashes or " - ")
 * - Treasury Mask Mode redaction when treasury amounts could appear
 * - Deduplication via PushDeliveryLog (one event never rings twice)
 * - Automatic stale token invalidation on DeviceNotRegistered
 */
export async function sendMobilePushForUser(
  userId,
  {
    source = 'cs_track',
    type = 'GENERIC',
    typeKey: explicitTypeKey = null,
    title = 'Room Zero',
    text = '',
    deepLinkPath = '/',
    dedupeKey = null,
    bypassChannelPreference = false,
    bypassQuietHours = false,
    bypassMute = false,
    fetchImpl = fetch,
    now = new Date(),
  } = {}
) {
  const setting = await CsNotificationSetting.findOne({ userId }).lean();
  const mobileEnabled = setting?.channels?.mobilePush?.enabled !== false;
  if (!mobileEnabled && !bypassChannelPreference) {
    return { ok: false, skipped: true, code: 'mobile_push_disabled', sentCount: 0 };
  }

  const typeKey = explicitTypeKey || resolveNotificationTypeKey(source, type, title);
  const channelMode = resolveChannelMode(setting, typeKey);
  if (!bypassChannelPreference && channelMode === 'telegram') {
    return { ok: false, skipped: true, code: 'channel_telegram_only', typeKey, sentCount: 0 };
  }

  const tz = sanitizeTimezone(setting?.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo');
  if (!bypassMute && setting?.schedule?.mutedUntil) {
    const mutedMs = new Date(setting.schedule.mutedUntil).getTime();
    if (!Number.isNaN(mutedMs) && mutedMs > now.getTime()) {
      return { ok: false, skipped: true, code: 'muted', sentCount: 0 };
    }
  }
  if (!bypassQuietHours && isWithinQuietHours(setting, tz, now)) {
    return { ok: false, skipped: true, code: 'quiet_hours', sentCount: 0 };
  }

  let safeTitle = sanitizeMotivationTypography(String(title || 'Room Zero').trim());
  let safeBody = sanitizeMotivationTypography(String(text || '').trim());

  if (source === 'treasury' || typeKey === 'treasury') {
    const masked = await isTreasuryMaskedForUser(userId);
    if (masked) {
      safeTitle = redactTreasuryPushText(safeTitle);
      safeBody = redactTreasuryPushText(safeBody);
    }
  }

  const resolvedDedupeKey =
    dedupeKey || `push:${source}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`;

  // Atomic dedupe reservation before dispatching HTTP calls
  try {
    await PushDeliveryLog.create({
      userId,
      dedupeKey: String(resolvedDedupeKey).slice(0, 180),
      source,
      typeKey,
      title: safeTitle.slice(0, 160),
      deepLinkPath: String(deepLinkPath || '/').slice(0, 200),
      status: 'sent',
      sentAt: now,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return { ok: false, skipped: true, deduplicated: true, code: 'duplicate_dedupe_key', sentCount: 0 };
    }
    throw err;
  }

  const devices = await DeviceRegistration.find({ userId, status: 'active' }).lean();
  if (devices.length === 0) {
    await PushDeliveryLog.updateOne(
      { userId, dedupeKey: resolvedDedupeKey },
      { $set: { status: 'skipped', sentCount: 0 } }
    );
    return { ok: false, skipped: true, code: 'no_active_devices', typeKey, sentCount: 0 };
  }

  const isDryRun =
    (String(process.env.PUSH_DRY_RUN || env.PUSH_DRY_RUN || '').toLowerCase() === 'true' ||
      env.NODE_ENV === 'test') &&
    fetchImpl === fetch;

  if (isDryRun) {
    await PushDeliveryLog.updateOne(
      { userId, dedupeKey: resolvedDedupeKey },
      { $set: { status: 'dry_run', sentCount: devices.length } }
    );
    return {
      ok: true,
      dryRun: true,
      typeKey,
      title: safeTitle,
      body: safeBody,
      deepLinkPath: deepLinkPath || '/',
      sentCount: devices.length,
    };
  }

  const channelId = resolveAndroidChannelId(typeKey);
  const { expo: expoDevices, fcm: fcmDevices } = partitionPushDevices(devices);

  const staleOps = [];
  let sentCount = 0;
  let invalidTokenCount = 0;

  try {
    if (expoDevices.length > 0) {
      const messages = expoDevices.map((d) => ({
        to: d.pushToken,
        sound: 'default',
        title: safeTitle,
        body: safeBody,
        channelId,
        priority: 'high',
        data: {
          deepLinkPath: deepLinkPath || '/',
          source,
          typeKey,
        },
      }));

      const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      const expoAccessToken = String(process.env.EXPO_ACCESS_TOKEN || env.EXPO_ACCESS_TOKEN || '').trim();
      if (expoAccessToken) {
        headers.Authorization = `Bearer ${expoAccessToken}`;
      }

      const resp = await fetchImpl(EXPO_PUSH_ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify(messages),
      });
      const json = await resp.json().catch(() => ({}));
      const tickets = Array.isArray(json?.data) ? json.data : [];

      for (let i = 0; i < expoDevices.length; i += 1) {
        const dev = expoDevices[i];
        const ticket = tickets[i];
        if (!ticket || ticket.status === 'ok') {
          if (resp.ok) sentCount += 1;
        } else if (ticket.status === 'error') {
          const errCode = ticket?.details?.error || ticket?.message || 'push_error';
          if (errCode === 'DeviceNotRegistered' || errCode === 'InvalidCredentials') {
            invalidTokenCount += 1;
            staleOps.push({
              updateOne: {
                filter: { _id: dev._id },
                update: { $set: { status: 'invalid', invalidReason: String(errCode).slice(0, 160) } },
              },
            });
          }
        }
      }
      if (tickets.length === 0 && resp.ok) {
        sentCount += expoDevices.length;
      }
    }

    if (fcmDevices.length > 0) {
      const serviceAccount = parseFirebaseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      if (serviceAccount) {
        const accessToken = await getFcmAccessToken({ serviceAccount, fetchImpl, now });
        const fcmEndpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(serviceAccount.project_id)}/messages:send`;
        for (const dev of fcmDevices) {
          const payload = buildFcmV1Payload({
            token: dev.pushToken,
            title: safeTitle,
            body: safeBody,
            channelId,
            deepLinkPath: deepLinkPath || '/',
            source,
            typeKey,
          });
          const fcmResp = await fetchImpl(fcmEndpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(payload),
          });
          if (fcmResp.ok) {
            sentCount += 1;
          } else {
            const errBody = await fcmResp.json().catch(() => ({}));
            const errStatus = String(errBody?.error?.status || errBody?.error?.details?.[0]?.errorCode || '');
            if (errStatus === 'UNREGISTERED' || errStatus === 'NOT_FOUND' || errStatus === 'INVALID_ARGUMENT') {
              invalidTokenCount += 1;
              staleOps.push({
                updateOne: {
                  filter: { _id: dev._id },
                  update: { $set: { status: 'invalid', invalidReason: String(errStatus || 'fcm_invalid').slice(0, 160) } },
                },
              });
            }
          }
        }
      }
    }

    if (staleOps.length > 0) {
      await DeviceRegistration.bulkWrite(staleOps, { ordered: false }).catch(() => {});
    }

    await PushDeliveryLog.updateOne(
      { userId, dedupeKey: resolvedDedupeKey },
      {
        $set: {
          status: sentCount > 0 ? 'sent' : 'failed',
          sentCount,
          invalidTokenCount,
        },
      }
    );

    return {
      ok: sentCount > 0,
      typeKey,
      channelMode,
      title: safeTitle,
      body: safeBody,
      deepLinkPath: deepLinkPath || '/',
      sentCount,
      invalidTokenCount,
    };
  } catch (err) {
    await PushDeliveryLog.updateOne(
      { userId, dedupeKey: resolvedDedupeKey },
      { $set: { status: 'failed', sentCount: 0 } }
    );
    return {
      ok: false,
      code: 'push_network_error',
      typeKey,
      sentCount: 0,
      message: err?.message || 'Push delivery failed.',
    };
  }
}
