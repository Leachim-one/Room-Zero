import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { TelegramDelivery } from '../models/TelegramDelivery.js';
import { TelegramRingAlert } from '../models/TelegramRingAlert.js';
import { sanitizeMotivationTypography } from '../modules/motivation/typographySanitizer.js';

export const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;
// Official Telegram Bots FAQ thresholds:
// - <= 1 msg/sec per individual chat
// - <= 20 msg/min per group/channel chat
// - < 30 msg/sec globally across chats
export const MIN_PRIVATE_CHAT_INTERVAL_MS = 1050;
export const MIN_GROUP_CHAT_INTERVAL_MS = 3100;
export const MIN_GLOBAL_INTERVAL_MS = 45;

const BOT_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedBotMeta = null;
let lastGlobalSentAtMs = 0;
const lastChatSentAtMs = new Map();

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

export function resetTelegramServiceState() {
  cachedBotMeta = null;
  lastGlobalSentAtMs = 0;
  lastChatSentAtMs.clear();
}

export function getConfiguredBotToken(tokenOverride = null) {
  if (typeof tokenOverride === 'string') return tokenOverride.trim();
  return String(process.env.TELEGRAM_BOT_TOKEN || env.TELEGRAM_BOT_TOKEN || '').trim();
}

export function getAppBaseUrl() {
  const raw = String(
    process.env.APP_BASE_URL || env.APP_BASE_URL || process.env.CLIENT_URL || env.CLIENT_URL || 'http://localhost:5174'
  ).trim();
  return raw.replace(/\/+$/, '') || 'http://localhost:5174';
}

export function sanitizeTelegramError(input = '', extraSecret = '') {
  let msg = String(input || '');
  msg = msg.replace(/bot\d+:[A-Za-z0-9_-]{10,}/gi, 'bot[REDACTED]');
  const activeTok = getConfiguredBotToken();
  if (activeTok && activeTok.length > 6) {
    msg = msg.split(activeTok).join('[REDACTED]');
  }
  if (extraSecret && String(extraSecret).length > 6) {
    msg = msg.split(String(extraSecret)).join('[REDACTED]');
  }
  return msg.slice(0, 300);
}

export function escapeTelegramHtml(str = '') {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function validateTelegramChatId(chatId, { botId = null } = {}) {
  const clean = String(chatId ?? '').trim();
  if (!clean) {
    return {
      valid: false,
      chatType: null,
      error: 'Enter your Telegram Chat ID (a plain number such as 123456789).',
    };
  }
  if (clean.startsWith('@')) {
    return {
      valid: false,
      chatType: null,
      error: 'A Telegram @username cannot be used as a Chat ID. Paste your numeric Chat ID or click "Find my Chat ID".',
    };
  }
  if (!/^-?\d{5,20}$/.test(clean)) {
    return {
      valid: false,
      chatType: null,
      error: 'Invalid Telegram Chat ID format. Private IDs are digits (e.g. 7097312951); groups start with - and supergroups with -100.',
    };
  }
  if (botId && clean === String(botId)) {
    return {
      valid: false,
      chatType: null,
      error: "That is your bot's own ID, not your personal Chat ID. Message the bot first and click \"Find my Chat ID\".",
    };
  }
  if (clean.startsWith('-100')) {
    return { valid: true, chatType: 'supergroup_or_channel', error: null };
  }
  if (clean.startsWith('-')) {
    return { valid: true, chatType: 'group', error: null };
  }
  return { valid: true, chatType: 'private', error: null };
}

export function classifyTelegramError(httpStatus, description = '', rawError = '', retryAfterSec = null) {
  const desc = sanitizeTelegramError(description || rawError || '');
  const lower = desc.toLowerCase();

  if (httpStatus === 401 || lower.includes('unauthorized') || lower.includes('not found') && lower.includes('method')) {
    return {
      code: 'token_invalid',
      retryable: false,
      message: 'Telegram bot token was rejected (401 Unauthorized). Double-check TELEGRAM_BOT_TOKEN in server/.env.',
    };
  }
  if (httpStatus === 400 && (lower.includes("can't initiate") || lower.includes('bot was stopped'))) {
    return {
      code: 'bot_not_started',
      retryable: false,
      message: 'Open your Telegram bot and press Start first — a bot cannot message you before you initiate chat.',
    };
  }
  if (httpStatus === 400 && lower.includes('chat not found')) {
    return {
      code: 'chat_not_found',
      retryable: false,
      message: 'Telegram returned "chat not found". Open your bot, press Start, or verify your numeric Chat ID.',
    };
  }
  if (httpStatus === 403 || lower.includes('blocked by the user') || lower.includes('kicked')) {
    return {
      code: 'bot_blocked',
      retryable: false,
      message: 'Your Telegram bot is blocked or removed from that chat (403). Unblock the bot in Telegram and press Start.',
    };
  }
  if (httpStatus === 429 || lower.includes('too many requests')) {
    const sec = Number.isFinite(Number(retryAfterSec)) ? Number(retryAfterSec) : null;
    return {
      code: 'rate_limited',
      retryable: true,
      retryAfterSec: sec,
      message: sec
        ? `Telegram rate limit reached (429). Retry after ${sec}s.`
        : 'Telegram rate limit reached (429 Too Many Requests).',
    };
  }
  if (lower.includes('aborted') || lower.includes('timeout')) {
    return {
      code: 'network_timeout',
      retryable: true,
      message: 'Telegram API request timed out.',
    };
  }
  if (httpStatus >= 500 || !httpStatus) {
    return {
      code: httpStatus ? `telegram_${httpStatus}` : 'network_error',
      retryable: true,
      message: desc || `Telegram network/server error (${httpStatus || 'offline'}).`,
    };
  }
  return {
    code: `telegram_${httpStatus}`,
    retryable: false,
    message: desc || `Telegram API rejected request (HTTP ${httpStatus}).`,
  };
}

function splitRawTextCleanly(text, budget) {
  const clean = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [''];
  if (clean.length <= budget) return [clean];

  const chunks = [];
  let remaining = clean;
  while (remaining.length > 0) {
    if (remaining.length <= budget) {
      chunks.push(remaining);
      break;
    }
    let splitIdx = remaining.lastIndexOf('\n\n', budget);
    if (splitIdx < Math.floor(budget * 0.4)) {
      splitIdx = remaining.lastIndexOf('\n', budget);
    }
    if (splitIdx < Math.floor(budget * 0.4)) {
      splitIdx = remaining.lastIndexOf(' ', budget);
    }
    if (splitIdx <= 0) {
      splitIdx = budget;
    }
    chunks.push(remaining.slice(0, splitIdx).trimEnd());
    remaining = remaining.slice(splitIdx).trimStart();
  }
  return chunks.filter(Boolean);
}

export function buildTelegramChunks({
  title = '',
  text = '',
  deepLinkPath = '',
  parseMode = 'HTML',
  maxLength = TELEGRAM_MAX_MESSAGE_LENGTH,
} = {}) {
  const cleanTitle = sanitizeMotivationTypography(String(title || '').trim());
  const cleanBody = sanitizeMotivationTypography(String(text || '').trim());
  const cleanPath = String(deepLinkPath || '').trim();
  const fullUrl = cleanPath
    ? /^https?:\/\//i.test(cleanPath)
      ? cleanPath
      : `${getAppBaseUrl()}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`
    : '';

  const isHtml = parseMode === 'HTML';
  const headerStr = cleanTitle
    ? isHtml
      ? `<b>${escapeTelegramHtml(cleanTitle)}</b>\n\n`
      : `${cleanTitle}\n\n`
    : '';
  const footerStr = fullUrl
    ? isHtml
      ? `\n\nOpen Room Zero: <a href="${escapeTelegramHtml(fullUrl)}">${escapeTelegramHtml(fullUrl)}</a>`
      : `\n\nOpen Room Zero: ${fullUrl}`
    : '';

  let chunkBudget = Math.max(120, maxLength - headerStr.length - footerStr.length - 64);

  // Dynamically shrink budget if heavy HTML entity escaping causes rendered chunk to exceed maxLength
  for (let pass = 0; pass < 4; pass += 1) {
    const rawParts = splitRawTextCleanly(cleanBody || cleanTitle || 'Room Zero update', chunkBudget);
    const renderedParts = rawParts.map((part, idx) => {
      const head = idx === 0 ? headerStr : '';
      const tail = idx === rawParts.length - 1 ? footerStr : '';
      const escapedBody = isHtml ? escapeTelegramHtml(part) : part;
      return `${head}${escapedBody}${tail}`;
    });

    if (renderedParts.every((p) => p.length <= maxLength)) {
      return renderedParts;
    }
    chunkBudget = Math.max(80, Math.floor(chunkBudget * 0.65));
  }

  // Final hard-safe slice guaranteeing Telegram 4096 limit is never exceeded
  const fallbackRaw = splitRawTextCleanly(cleanBody || cleanTitle || 'Room Zero update', Math.floor(maxLength / 2));
  return fallbackRaw.map((p) => (isHtml ? escapeTelegramHtml(p) : p).slice(0, maxLength));
}

async function fetchTelegramApi(method, { token, body = null, fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const isDryRun =
    String(process.env.TELEGRAM_DRY_RUN || env.TELEGRAM_DRY_RUN || '').toLowerCase() === 'true';
  if (
    isDryRun &&
    fetchImpl === fetch &&
    [
      'sendMessage',
      'sendVoice',
      'sendPhoto',
      'answerCallbackQuery',
      'editMessageReplyMarkup',
      'editMessageText',
    ].includes(method)
  ) {
    return {
      httpStatus: 200,
      okHttp: true,
      json: {
        ok: true,
        dryRun: true,
        result: {
          message_id: Math.floor(Date.now() % 100000000),
          chat: { id: body?.chat_id || null },
          text: body?.text || '',
        },
      },
    };
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const resp = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller ? controller.signal : undefined,
    });
    const json = await resp.json().catch(() => null);
    return { httpStatus: resp.status, okHttp: resp.ok, json };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function getBotInfo({
  fetchImpl = fetch,
  forceRefresh = false,
  tokenOverride = null,
  timeoutMs = 8000,
} = {}) {
  const token = getConfiguredBotToken(tokenOverride);
  if (!token) {
    return {
      configured: false,
      ok: false,
      botId: null,
      username: null,
      firstName: null,
      botUrl: null,
      errorCode: 'unconfigured',
      errorMessage: 'TELEGRAM_BOT_TOKEN is not set in server/.env.',
    };
  }

  const fingerprint = `${token.length}:${token.slice(-4)}`;
  if (
    !forceRefresh &&
    cachedBotMeta &&
    cachedBotMeta.fingerprint === fingerprint &&
    Date.now() - cachedBotMeta.fetchedAtMs < BOT_CACHE_TTL_MS
  ) {
    return cachedBotMeta.value;
  }

  try {
    const { httpStatus, okHttp, json } = await fetchTelegramApi('getMe', {
      token,
      fetchImpl,
      timeoutMs,
    });
    if (!okHttp || !json?.ok) {
      const classified = classifyTelegramError(httpStatus, json?.description);
      return {
        configured: true,
        ok: false,
        botId: null,
        username: null,
        firstName: null,
        botUrl: null,
        errorCode: classified.code,
        errorMessage: classified.message,
      };
    }

    const res = {
      configured: true,
      ok: true,
      botId: json.result?.id ? String(json.result.id) : null,
      username: json.result?.username || null,
      firstName: json.result?.first_name || null,
      botUrl: json.result?.username ? `https://t.me/${json.result.username}` : null,
      errorCode: null,
      errorMessage: null,
    };
    cachedBotMeta = { fingerprint, fetchedAtMs: Date.now(), value: res };
    return res;
  } catch (err) {
    const classified = classifyTelegramError(0, '', err?.message || err?.name);
    return {
      configured: true,
      ok: false,
      botId: null,
      username: null,
      firstName: null,
      botUrl: null,
      errorCode: classified.code,
      errorMessage: sanitizeTelegramError(classified.message, token),
    };
  }
}

export async function getWebhookInfo({
  fetchImpl = fetch,
  tokenOverride = null,
  timeoutMs = 8000,
} = {}) {
  const token = getConfiguredBotToken(tokenOverride);
  if (!token) return { ok: false, hasWebhook: false, pendingUpdateCount: 0 };

  try {
    const { okHttp, json } = await fetchTelegramApi('getWebhookInfo', {
      token,
      fetchImpl,
      timeoutMs,
    });
    if (!okHttp || !json?.ok) {
      return { ok: false, hasWebhook: false, pendingUpdateCount: 0 };
    }
    return {
      ok: true,
      hasWebhook: Boolean(json.result?.url),
      pendingUpdateCount: Number(json.result?.pending_update_count || 0),
    };
  } catch {
    return { ok: false, hasWebhook: false, pendingUpdateCount: 0 };
  }
}

export async function detectRecentChatId({
  fetchImpl = fetch,
  tokenOverride = null,
  timeoutMs = 8000,
} = {}) {
  const token = getConfiguredBotToken(tokenOverride);
  if (!token) {
    return {
      ok: false,
      code: 'unconfigured',
      message: 'TELEGRAM_BOT_TOKEN is not configured on the server.',
    };
  }

  const webhook = await getWebhookInfo({ fetchImpl, tokenOverride: token, timeoutMs });
  if (webhook.ok && webhook.hasWebhook) {
    return {
      ok: false,
      code: 'webhook_conflict',
      message:
        'A Telegram webhook is active on this bot, so automatic Chat ID lookup via getUpdates is skipped to avoid conflicts.',
    };
  }

  try {
    const { httpStatus, okHttp, json } = await fetchTelegramApi(
      'getUpdates?limit=25&allowed_updates=%5B%22message%22%5D',
      { token, fetchImpl, timeoutMs }
    );
    if (!okHttp || !json?.ok) {
      const classified = classifyTelegramError(httpStatus, json?.description);
      return {
        ok: false,
        code: classified.code,
        message: classified.message,
      };
    }

    const updates = Array.isArray(json.result) ? [...json.result].reverse() : [];
    const candidates = updates
      .map((u) => u?.message || u?.edited_message || u?.my_chat_member || null)
      .filter((m) => m?.chat?.id !== undefined);

    const picked = candidates.find((m) => m.chat.type === 'private') || candidates[0] || null;
    if (!picked) {
      return {
        ok: false,
        code: 'no_updates',
        message:
          'No recent Telegram messages found yet. Open your bot, press Start (or send "hi"), then click Find my Chat ID again.',
      };
    }

    return {
      ok: true,
      code: 'found',
      chatId: String(picked.chat.id),
      chatType: picked.chat.type || 'private',
      fromUsername: picked.chat.username || picked.from?.username || null,
      fromName:
        [picked.chat.first_name || picked.from?.first_name, picked.chat.last_name || picked.from?.last_name]
          .filter(Boolean)
          .join(' ') || null,
      message: `Found Chat ID ${picked.chat.id} (${picked.chat.type || 'private'}).`,
    };
  } catch (err) {
    const classified = classifyTelegramError(0, '', err?.message);
    return {
      ok: false,
      code: classified.code,
      message: sanitizeTelegramError(classified.message, token),
    };
  }
}

async function paceOutgoingMessage(chatId, { sleepFn = defaultSleep, skipRatePace = false } = {}) {
  if (skipRatePace) return;

  const isGroup = String(chatId).startsWith('-');
  const chatMinMs = isGroup ? MIN_GROUP_CHAT_INTERVAL_MS : MIN_PRIVATE_CHAT_INTERVAL_MS;

  const now = Date.now();
  const globalWait = lastGlobalSentAtMs > 0 ? Math.max(0, lastGlobalSentAtMs + MIN_GLOBAL_INTERVAL_MS - now) : 0;
  const lastChatAt = lastChatSentAtMs.get(String(chatId)) || 0;
  const chatWait = lastChatAt > 0 ? Math.max(0, lastChatAt + chatMinMs - now) : 0;
  const waitMs = Math.max(globalWait, chatWait);

  if (waitMs > 0) {
    await sleepFn(waitMs);
  }
}

async function recordUserTelemetry({ userId, status, code = '', message = '', messageId = '', now = new Date() }) {
  if (!userId || !mongoose.isValidObjectId(String(userId))) return;
  try {
    if (status === 'sent') {
      await CsNotificationSetting.updateOne(
        { userId },
        {
          $set: {
            'channels.telegram.lastSuccessAt': now,
            'channels.telegram.lastMessageId': String(messageId || ''),
            'channels.telegram.lastError': '',
            'channels.telegram.lastErrorCode': '',
            'channels.telegram.lastErrorAt': null,
          },
        }
      );
    } else if (status === 'failed') {
      await CsNotificationSetting.updateOne(
        { userId },
        {
          $set: {
            'channels.telegram.lastError': sanitizeTelegramError(message).slice(0, 300),
            'channels.telegram.lastErrorCode': String(code || '').slice(0, 60),
            'channels.telegram.lastErrorAt': now,
          },
        }
      );
    }
  } catch {
    // Telemetry update is best-effort
  }
}

export async function sendMessage(chatId, text, options = {}) {
  const {
    userId = null,
    configuredChatId = null,
    nudgeId = null,
    idempotencyKey = null,
    type = 'GENERIC',
    variantIndex = null,
    scheduledFor = null,
    isLateCatchUp = false,
    priority = 50,
    title = '',
    deepLinkPath = '',
    parseMode = 'HTML',
    disableWebPagePreview = true,
    disableNotification = false,
    replyMarkup = null,
    maxRetries = 3,
    baseBackoffMs = 400,
    timeoutMs = 10000,
    fetchImpl = fetch,
    sleepFn = defaultSleep,
    tokenOverride = null,
    skipRatePace = false,
    now = new Date(),
  } = options;
  const effectiveNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();

  const token = getConfiguredBotToken(tokenOverride);
  if (!token) {
    return {
      ok: false,
      code: 'unconfigured',
      message: 'Set TELEGRAM_BOT_TOKEN in server/.env and restart the server.',
      messageIds: [],
      chunksSent: 0,
      attempts: 0,
      deduplicated: false,
    };
  }

  const cleanChatId = String(chatId ?? process.env.TELEGRAM_CHAT_ID ?? env.TELEGRAM_CHAT_ID ?? '').trim();
  const validation = validateTelegramChatId(cleanChatId);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'invalid_chat_id',
      message: validation.error,
      messageIds: [],
      chunksSent: 0,
      attempts: 0,
      deduplicated: false,
    };
  }

  if (configuredChatId && cleanChatId !== String(configuredChatId).trim()) {
    return {
      ok: false,
      code: 'chat_id_mismatch',
      message: 'Blocked Telegram send to a chat ID different from your saved configured Chat ID.',
      messageIds: [],
      chunksSent: 0,
      attempts: 0,
      deduplicated: false,
    };
  }

  const resolvedIdempotencyKey =
    idempotencyKey || (nudgeId ? `nudge:${String(nudgeId)}` : null);

  if (userId && resolvedIdempotencyKey && mongoose.isValidObjectId(String(userId))) {
    const existing = await TelegramDelivery.findOne({
      userId,
      idempotencyKey: resolvedIdempotencyKey,
    }).lean();
    if (existing?.status === 'sent' && !existing?.isDryRun) {
      return {
        ok: true,
        code: 'deduplicated',
        message: 'Already sent for this notification.',
        messageIds: existing.telegramMessageIds || [],
        chunksSent: 0,
        attempts: 0,
        deduplicated: true,
      };
    }
  }

  const chunks = buildTelegramChunks({
    title,
    text,
    deepLinkPath,
    parseMode,
    maxLength: TELEGRAM_MAX_MESSAGE_LENGTH,
  });

  const isDryRun =
    String(process.env.TELEGRAM_DRY_RUN || env.TELEGRAM_DRY_RUN || '').toLowerCase() === 'true' &&
    fetchImpl === fetch;
  if (isDryRun) {
    return {
      ok: true,
      dryRun: true,
      code: 'dry_run',
      message: `DRY RUN (${type}): suppressed live Telegram HTTP call.`,
      messageIds: [],
      chunksSent: chunks.length,
      attempts: 0,
      deduplicated: false,
    };
  }

  const messageIds = [];
  let totalAttempts = 0;
  let failureResult = null;

  for (let idx = 0; idx < chunks.length; idx += 1) {
    const chunkText = chunks[idx];
    const isLastChunk = idx === chunks.length - 1;
    let chunkSent = false;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      totalAttempts += 1;
      await paceOutgoingMessage(cleanChatId, { sleepFn, skipRatePace });

      try {
        const payload = {
          chat_id: cleanChatId,
          text: chunkText,
          disable_web_page_preview: Boolean(disableWebPagePreview),
        };
        if (disableNotification) {
          payload.disable_notification = true;
        }
        if (isLastChunk && replyMarkup) {
          payload.reply_markup = replyMarkup;
        }
        if (parseMode) {
          payload.parse_mode = parseMode;
        }

        const { httpStatus, okHttp, json } = await fetchTelegramApi('sendMessage', {
          token,
          body: payload,
          fetchImpl,
          timeoutMs,
        });

        lastGlobalSentAtMs = Date.now();
        lastChatSentAtMs.set(cleanChatId, lastGlobalSentAtMs);

        if (okHttp && json?.ok) {
          if (json.result?.message_id !== undefined) {
            messageIds.push(String(json.result.message_id));
          }
          chunkSent = true;
          break;
        }

        const retryAfter = json?.parameters?.retry_after ?? null;
        const classified = classifyTelegramError(httpStatus, json?.description, '', retryAfter);

        if (classified.retryable && attempt < maxRetries) {
          const waitMs =
            classified.code === 'rate_limited' && retryAfter
              ? Math.max(250, Number(retryAfter) * 1000)
              : baseBackoffMs * 2 ** attempt;
          await sleepFn(waitMs);
          continue;
        }

        failureResult = {
          ok: false,
          code: classified.code,
          message: sanitizeTelegramError(classified.message, token),
          retryAfterSec: classified.retryAfterSec ?? null,
        };
        break;
      } catch (err) {
        const classified = classifyTelegramError(0, '', err?.message || err?.name);
        if (classified.retryable && attempt < maxRetries) {
          await sleepFn(baseBackoffMs * 2 ** attempt);
          continue;
        }
        failureResult = {
          ok: false,
          code: classified.code,
          message: sanitizeTelegramError(classified.message, token),
        };
        break;
      }
    }

    if (!chunkSent) break;
  }

  const finalStatus = failureResult ? 'failed' : 'sent';
  const finalCode = failureResult ? failureResult.code : 'sent';
  const finalMsg = failureResult
    ? failureResult.message
    : `Sent to Telegram${messageIds[0] ? ` (message #${messageIds[0]})` : ''}`;

  if (userId && resolvedIdempotencyKey && mongoose.isValidObjectId(String(userId))) {
    try {
      await TelegramDelivery.findOneAndUpdate(
        { userId, idempotencyKey: resolvedIdempotencyKey },
        {
          $set: {
            nudgeId: nudgeId && mongoose.isValidObjectId(String(nudgeId)) ? nudgeId : null,
            chatId: cleanChatId,
            type: String(type || 'GENERIC').slice(0, 60),
            variantIndex: Number.isInteger(variantIndex) ? variantIndex : null,
            scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
            isLateCatchUp: Boolean(isLateCatchUp),
            isDryRun: false,
            priority: Number.isFinite(Number(priority)) ? Number(priority) : 50,
            status: finalStatus,
            telegramMessageIds: messageIds,
            errorCode: failureResult ? finalCode : '',
            errorMessage: failureResult ? finalMsg.slice(0, 300) : '',
            attempts: totalAttempts,
            sentAt: failureResult ? null : effectiveNow,
          },
        },
        { upsert: true, new: true }
      );
    } catch {
      // Avoid crashing delivery flow on telemetry write race
    }
  }

  await recordUserTelemetry({
    userId,
    status: finalStatus,
    code: finalCode,
    message: finalMsg,
    messageId: messageIds[0] || '',
    now: effectiveNow,
  });

  return {
    ok: !failureResult,
    code: finalCode,
    message: finalMsg,
    retryAfterSec: failureResult?.retryAfterSec ?? null,
    messageIds,
    chunksSent: messageIds.length,
    attempts: totalAttempts,
    deduplicated: false,
  };
}

export async function answerCallbackQuery(
  callbackQueryId,
  { text = '', showAlert = false, fetchImpl = fetch, tokenOverride = null, timeoutMs = 8000 } = {}
) {
  const token = getConfiguredBotToken(tokenOverride);
  if (!token || !callbackQueryId) return { ok: false };
  try {
    const { okHttp, json } = await fetchTelegramApi('answerCallbackQuery', {
      token,
      body: {
        callback_query_id: String(callbackQueryId),
        text: String(text || '').slice(0, 200),
        show_alert: Boolean(showAlert),
      },
      fetchImpl,
      timeoutMs,
    });
    return { ok: Boolean(okHttp && json?.ok) };
  } catch {
    return { ok: false };
  }
}

export async function editMessageReplyMarkup(
  chatId,
  messageId,
  replyMarkup = null,
  { fetchImpl = fetch, tokenOverride = null, timeoutMs = 8000 } = {}
) {
  const token = getConfiguredBotToken(tokenOverride);
  if (!token || !chatId || !messageId) return { ok: false };
  try {
    const { okHttp, json } = await fetchTelegramApi('editMessageReplyMarkup', {
      token,
      body: {
        chat_id: String(chatId),
        message_id: Number(messageId) || messageId,
        reply_markup: replyMarkup || { inline_keyboard: [] },
      },
      fetchImpl,
      timeoutMs,
    });
    return { ok: Boolean(okHttp && json?.ok) };
  } catch {
    return { ok: false };
  }
}

export async function editMessageText(
  chatId,
  messageId,
  text,
  {
    title = '',
    deepLinkPath = '',
    replyMarkup = null,
    parseMode = 'HTML',
    disableWebPagePreview = true,
    fetchImpl = fetch,
    tokenOverride = null,
    timeoutMs = 15000,
    maxRetries = 2,
    baseBackoffMs = 300,
    sleepFn = defaultSleep,
  } = {}
) {
  const token = getConfiguredBotToken(tokenOverride);
  if (!token) {
    return {
      ok: false,
      code: 'unconfigured',
      message: 'Set TELEGRAM_BOT_TOKEN in server/.env and restart the server.',
      messageId: String(messageId || ''),
      attempts: 0,
    };
  }
  const cleanChatId = String(chatId ?? '').trim();
  const cleanMsgId = Number(messageId) || messageId;
  if (!cleanChatId || !cleanMsgId) {
    return {
      ok: false,
      code: 'invalid_target',
      message: 'Missing chatId or messageId for editMessageText.',
      messageId: String(messageId || ''),
      attempts: 0,
    };
  }

  const rendered =
    buildTelegramChunks({
      title,
      text,
      deepLinkPath,
      parseMode,
      maxLength: TELEGRAM_MAX_MESSAGE_LENGTH,
    })[0] || String(text || '').slice(0, TELEGRAM_MAX_MESSAGE_LENGTH);

  const isDryRun =
    String(process.env.TELEGRAM_DRY_RUN || env.TELEGRAM_DRY_RUN || '').toLowerCase() === 'true' &&
    fetchImpl === fetch;
  if (isDryRun) {
    return {
      ok: true,
      dryRun: true,
      code: 'dry_run',
      message: 'DRY RUN (editMessageText): suppressed live Telegram HTTP call.',
      messageId: String(messageId),
      attempts: 0,
    };
  }

  let attempts = 0;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    attempts += 1;
    try {
      const payload = {
        chat_id: cleanChatId,
        message_id: cleanMsgId,
        text: rendered,
        disable_web_page_preview: Boolean(disableWebPagePreview),
      };
      if (parseMode) payload.parse_mode = parseMode;
      if (replyMarkup) payload.reply_markup = replyMarkup;

      const { httpStatus, okHttp, json } = await fetchTelegramApi('editMessageText', {
        token,
        body: payload,
        fetchImpl,
        timeoutMs,
      });

      if (okHttp && json?.ok) {
        return {
          ok: true,
          code: 'edited',
          message: 'Message updated in Telegram.',
          messageId: String(json.result?.message_id ?? messageId),
          attempts,
        };
      }

      const rawDesc = String(json?.description || '');
      if (httpStatus === 400 && rawDesc.toLowerCase().includes('message is not modified')) {
        return {
          ok: true,
          code: 'not_modified',
          message: 'Message already matches target content.',
          messageId: String(messageId),
          attempts,
        };
      }

      const retryAfter = json?.parameters?.retry_after ?? null;
      const classified = classifyTelegramError(httpStatus, rawDesc, '', retryAfter);
      if (classified.retryable && attempt < maxRetries) {
        const waitMs =
          classified.code === 'rate_limited' && retryAfter
            ? Math.max(200, Number(retryAfter) * 1000)
            : baseBackoffMs * 2 ** attempt;
        await sleepFn(waitMs);
        continue;
      }

      return {
        ok: false,
        code: classified.code,
        message: sanitizeTelegramError(classified.message, token),
        messageId: String(messageId),
        attempts,
      };
    } catch (err) {
      const classified = classifyTelegramError(0, '', err?.message || err?.name);
      if (classified.retryable && attempt < maxRetries) {
        await sleepFn(baseBackoffMs * 2 ** attempt);
        continue;
      }
      return {
        ok: false,
        code: classified.code,
        message: sanitizeTelegramError(classified.message, token),
        messageId: String(messageId),
        attempts,
      };
    }
  }

  return {
    ok: false,
    code: 'unknown_error',
    message: 'Could not update Telegram message.',
    messageId: String(messageId),
    attempts,
  };
}

export async function getUpdates({
  offset = 0,
  limit = 25,
  timeoutSec = 0,
  allowedUpdates = ['message', 'callback_query'],
  fetchImpl = fetch,
  tokenOverride = null,
  timeoutMs = 12000,
} = {}) {
  const token = getConfiguredBotToken(tokenOverride);
  if (!token) return { ok: false, updates: [] };
  try {
    const { httpStatus, okHttp, json } = await fetchTelegramApi('getUpdates', {
      token,
      body: {
        offset: Number(offset) || 0,
        limit: Math.max(1, Math.min(100, Number(limit) || 25)),
        timeout: Math.max(0, Math.min(25, Number(timeoutSec) || 0)),
        allowed_updates: allowedUpdates,
      },
      fetchImpl,
      timeoutMs,
    });
    if (!okHttp || !json?.ok) {
      const classified = classifyTelegramError(httpStatus, json?.description);
      return { ok: false, code: classified.code, errorMessage: classified.message, updates: [] };
    }
    return { ok: true, updates: Array.isArray(json.result) ? json.result : [] };
  } catch (err) {
    const classified = classifyTelegramError(0, '', err?.message || err?.name);
    return {
      ok: false,
      code: classified.code,
      errorMessage: sanitizeTelegramError(classified.message, token),
      updates: [],
    };
  }
}

export async function getTelegramStatusForUser(userId, { fetchImpl = fetch, forceRefresh = false } = {}) {
  const setting = await CsNotificationSetting.findOne({ userId }).lean();
  const tg = setting?.channels?.telegram || {};
  const chatId = String(tg.chatId || '').trim();
  const token = getConfiguredBotToken();
  const configured = Boolean(token);

  let botInfo = {
    configured,
    ok: false,
    botId: null,
    username: null,
    firstName: null,
    botUrl: null,
    errorCode: configured ? null : 'unconfigured',
    errorMessage: configured ? null : 'TELEGRAM_BOT_TOKEN is not configured in server/.env.',
  };
  let webhook = { ok: false, hasWebhook: false, pendingUpdateCount: 0 };

  if (configured) {
    [botInfo, webhook] = await Promise.all([
      getBotInfo({ fetchImpl, forceRefresh }),
      getWebhookInfo({ fetchImpl }),
    ]);
  }

  const chatValidation = chatId
    ? validateTelegramChatId(chatId, { botId: botInfo.botId })
    : { valid: false, chatType: null, error: null };

  const chatLinked = Boolean(tg.enabled && chatValidation.valid);
  const activeRingCount = userId
    ? await TelegramRingAlert.countDocuments({
        userId,
        status: { $in: ['active', 'snoozed'] },
      })
    : 0;

  return {
    configured,
    tokenValid: Boolean(botInfo.ok),
    botUsername: botInfo.username,
    botName: botInfo.firstName,
    botUrl: botInfo.botUrl,
    botError: botInfo.errorMessage,
    mode: env.TELEGRAM_MODE || 'polling',
    webhookActive: Boolean(webhook.hasWebhook),
    webhookSecretConfigured: Boolean(env.TELEGRAM_WEBHOOK_SECRET),
    telegramEnabled: Boolean(tg.enabled),
    chatId,
    chatIdValid: chatValidation.valid,
    chatType: chatValidation.chatType,
    chatIdError: chatValidation.error,
    chatLinked,
    lastSuccessAt: tg.lastSuccessAt || null,
    lastMessageId: tg.lastMessageId || '',
    lastError: tg.lastError || '',
    lastErrorCode: tg.lastErrorCode || '',
    lastErrorAt: tg.lastErrorAt || null,
    sourceToggles: {
      bodyForge: tg.sourceToggles?.bodyForge ?? true,
      calendar: tg.sourceToggles?.calendar ?? true,
      chessLab: tg.sourceToggles?.chessLab ?? true,
      csTrack: tg.sourceToggles?.csTrack ?? true,
      encouragement: tg.sourceToggles?.encouragement ?? true,
    },
    ringMode: {
      enabled: tg.ringMode?.enabled ?? true,
      intervalMinutes: tg.ringMode?.intervalMinutes ?? 2,
      maxRings: tg.ringMode?.maxRings ?? 5,
    },
    encouragement: {
      enabled: tg.encouragement?.enabled ?? true,
      dailyCap: tg.encouragement?.dailyCap ?? 2,
      persona: tg.encouragement?.persona || 'mentor',
    },
    bodyForgeSchedule: {
      morningTime: tg.bodyForgeSchedule?.morningTime || '07:30',
      eveningCheckTime: tg.bodyForgeSchedule?.eveningCheckTime || '19:30',
      postWorkoutDebrief: tg.bodyForgeSchedule?.postWorkoutDebrief ?? true,
    },
    quietHours: {
      start: setting?.schedule?.quietHoursStart || '22:00',
      end: setting?.schedule?.quietHoursEnd || '06:30',
      dailyCap: setting?.schedule?.dailyCap ?? 3,
      mutedUntil: setting?.schedule?.mutedUntil || null,
    },
    activeRingCount,
  };
}
