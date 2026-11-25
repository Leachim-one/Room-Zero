import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import { User } from '../src/models/User.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { CsStageProgress } from '../src/models/CsStageProgress.js';
import { CsNudge } from '../src/models/CsNudge.js';
import { TelegramDelivery } from '../src/models/TelegramDelivery.js';
import {
  TELEGRAM_MAX_MESSAGE_LENGTH,
  validateTelegramChatId,
  sanitizeTelegramError,
  buildTelegramChunks,
  sendMessage,
  detectRecentChatId,
  resetTelegramServiceState,
} from '../src/services/telegram.service.js';
import {
  deliverProactiveNudge,
  runProactiveNudgeSweep,
} from '../src/services/csProactiveNudges.service.js';
import { setClockOverride, resetClockOverride } from '../src/services/csClock.service.js';

describe('Phase P2: Telegram Service, Error Taxonomy, Gating & Scheduled Sweep', () => {
  const createdUserIds = [];
  let server = null;
  let rootApiUrl = '';

  async function makeUser(tag) {
    const u = await User.create({
      name: `P2 ${tag}`,
      email: `p2_tg_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    createdUserIds.push(u._id);
    return u;
  }

  function makeToken(userId) {
    return jwt.sign({ userId: String(userId) }, env.JWT_SECRET, { expiresIn: '2h' });
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    rootApiUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  });

  afterEach(() => {
    resetClockOverride();
    resetTelegramServiceState();
  });

  after(async () => {
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.cs.reset(uid).catch(() => {});
      await User.deleteOne({ _id: uid }).catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  test('P2-01: Validates Chat ID formats, redacts tokens, and chunks long HTML-escaped messages <= 4096 chars with deep link', () => {
    assert.equal(validateTelegramChatId('7097312951').valid, true);
    assert.equal(validateTelegramChatId('-987654321').valid, true);
    assert.equal(validateTelegramChatId('-1001234567890').valid, true);
    assert.equal(validateTelegramChatId('@myhandle').valid, false);
    assert.equal(validateTelegramChatId('not_digits').valid, false);
    assert.equal(validateTelegramChatId('9276198151', { botId: '9276198151' }).valid, false);

    const leaked = sanitizeTelegramError(
      'request failed at https://api.telegram.org/bot12345:AAFakeSecretToken_XYZ/sendMessage',
      '12345:AAFakeSecretToken_XYZ'
    );
    assert.ok(!leaked.includes('AAFakeSecretToken_XYZ'));
    assert.match(leaked, /\[REDACTED\]/);

    const longBody = Array.from(
      { length: 220 },
      (_, i) => `Line ${i}: Practice <b>array.map</b> & "closures" in Stage 1.`
    ).join('\n');
    const chunks = buildTelegramChunks({
      title: 'Daily Mentor <Check>',
      text: longBody,
      deepLinkPath: '/cs',
      parseMode: 'HTML',
    });

    assert.ok(chunks.length >= 2);
    for (const ch of chunks) {
      assert.ok(ch.length <= TELEGRAM_MAX_MESSAGE_LENGTH);
    }
    assert.match(chunks[0], /^<b>Daily Mentor &lt;Check&gt;<\/b>/);
    assert.ok(chunks[0].includes('&lt;b&gt;array.map&lt;/b&gt; &amp; &quot;closures&quot;'));
    assert.ok(chunks[chunks.length - 1].includes('/cs'));
  });

  test('P2-02: sendMessage handles 200 success, 401, 400 (chat not found & bot not started), and 403', async () => {
    const user = await makeUser('errors');
    await CsNotificationSetting.create({
      userId: user._id,
      timezone: 'Africa/Lagos',
      channels: { telegram: { enabled: true, chatId: '7097312951' } },
    });

    const mock200Fetch = async () => ({
      status: 200,
      ok: true,
      json: async () => ({ ok: true, result: { message_id: 901 } }),
    });
    const okRes = await sendMessage('7097312951', 'Hello from test', {
      userId: user._id,
      configuredChatId: '7097312951',
      title: 'Test Title',
      deepLinkPath: '/cs',
      tokenOverride: '999:MockToken123456',
      fetchImpl: mock200Fetch,
      skipRatePace: true,
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.code, 'sent');
    assert.deepEqual(okRes.messageIds, ['901']);

    let settingAfterOk = await CsNotificationSetting.findOne({ userId: user._id }).lean();
    assert.ok(settingAfterOk.channels.telegram.lastSuccessAt);
    assert.equal(settingAfterOk.channels.telegram.lastMessageId, '901');
    assert.equal(settingAfterOk.channels.telegram.lastError, '');

    const errorCases = [
      { status: 401, description: 'Unauthorized', expectedCode: 'token_invalid' },
      { status: 400, description: 'Bad Request: chat not found', expectedCode: 'chat_not_found' },
      {
        status: 400,
        description: "Forbidden: bot can't initiate conversation with a user",
        expectedCode: 'bot_not_started',
      },
      { status: 403, description: 'Forbidden: bot was blocked by the user', expectedCode: 'bot_blocked' },
    ];

    for (const c of errorCases) {
      let calls = 0;
      const errRes = await sendMessage('7097312951', 'Ping', {
        userId: user._id,
        configuredChatId: '7097312951',
        tokenOverride: '999:MockToken123456',
        skipRatePace: true,
        fetchImpl: async () => {
          calls += 1;
          return {
            status: c.status,
            ok: false,
            json: async () => ({ ok: false, error_code: c.status, description: c.description }),
          };
        },
      });
      assert.equal(errRes.ok, false);
      assert.equal(errRes.code, c.expectedCode);
      assert.equal(calls, 1); // Non-retryable terminal errors do not retry
    }

    const settingAfterErr = await CsNotificationSetting.findOne({ userId: user._id }).lean();
    assert.equal(settingAfterErr.channels.telegram.lastErrorCode, 'bot_blocked');
  });

  test('P2-03: sendMessage honors 429 retry_after, retries timeouts with backoff, and deduplicates per nudge id', async () => {
    const user = await makeUser('retry');
    await CsNotificationSetting.create({
      userId: user._id,
      timezone: 'Africa/Lagos',
      channels: { telegram: { enabled: true, chatId: '123456789' } },
    });

    const sleepCalls429 = [];
    let attempt429 = 0;
    const res429 = await sendMessage('123456789', 'Nudge body', {
      userId: user._id,
      configuredChatId: '123456789',
      idempotencyKey: 'nudge:test_429_1',
      tokenOverride: '999:MockToken123456',
      skipRatePace: true,
      sleepFn: async (ms) => {
        sleepCalls429.push(ms);
      },
      fetchImpl: async () => {
        attempt429 += 1;
        if (attempt429 === 1) {
          return {
            status: 429,
            ok: false,
            json: async () => ({
              ok: false,
              error_code: 429,
              description: 'Too Many Requests: retry after 2',
              parameters: { retry_after: 2 },
            }),
          };
        }
        return {
          status: 200,
          ok: true,
          json: async () => ({ ok: true, result: { message_id: 55 } }),
        };
      },
    });
    assert.equal(res429.ok, true);
    assert.equal(attempt429, 2);
    assert.deepEqual(sleepCalls429, [2000]);

    // Duplicate prevention on identical idempotencyKey
    let dupFetchCount = 0;
    const dupRes = await sendMessage('123456789', 'Nudge body', {
      userId: user._id,
      configuredChatId: '123456789',
      idempotencyKey: 'nudge:test_429_1',
      tokenOverride: '999:MockToken123456',
      skipRatePace: true,
      fetchImpl: async () => {
        dupFetchCount += 1;
        return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 56 } }) };
      },
    });
    assert.equal(dupRes.ok, true);
    assert.equal(dupRes.deduplicated, true);
    assert.equal(dupFetchCount, 0);

    // Timeout retries with exponential backoff
    const timeoutSleeps = [];
    let timeoutAttempts = 0;
    const timeoutRes = await sendMessage('123456789', 'Timeout test', {
      userId: user._id,
      configuredChatId: '123456789',
      idempotencyKey: 'nudge:test_timeout_1',
      tokenOverride: '999:MockToken123456',
      baseBackoffMs: 200,
      skipRatePace: true,
      sleepFn: async (ms) => {
        timeoutSleeps.push(ms);
      },
      fetchImpl: async () => {
        timeoutAttempts += 1;
        if (timeoutAttempts <= 2) {
          const err = new Error('The operation was aborted due to timeout');
          err.name = 'AbortError';
          throw err;
        }
        return {
          status: 200,
          ok: true,
          json: async () => ({ ok: true, result: { message_id: 77 } }),
        };
      },
    });
    assert.equal(timeoutRes.ok, true);
    assert.equal(timeoutAttempts, 3);
    assert.deepEqual(timeoutSleeps, [200, 400]);

    // Configured-chat-only guard rejects mismatched target
    const mismatchRes = await sendMessage('999888777', 'Should block', {
      configuredChatId: '123456789',
      tokenOverride: '999:MockToken123456',
      skipRatePace: true,
    });
    assert.equal(mismatchRes.ok, false);
    assert.equal(mismatchRes.code, 'chat_id_mismatch');
  });

  test('P2-04: detectRecentChatId avoids webhook conflicts and picks newest private chat', async () => {
    let calledGetUpdates = false;
    const webhookRes = await detectRecentChatId({
      tokenOverride: '999:MockToken123456',
      fetchImpl: async (url) => {
        if (url.includes('getUpdates')) calledGetUpdates = true;
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, result: { url: 'https://example.com/hook', pending_update_count: 0 } }),
        };
      },
    });
    assert.equal(webhookRes.ok, false);
    assert.equal(webhookRes.code, 'webhook_conflict');
    assert.equal(calledGetUpdates, false);

    const foundRes = await detectRecentChatId({
      tokenOverride: '999:MockToken123456',
      fetchImpl: async (url) => {
        if (url.includes('getWebhookInfo')) {
          return { ok: true, status: 200, json: async () => ({ ok: true, result: { url: '' } }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            result: [
              { update_id: 1, message: { chat: { id: 111222333, type: 'private', first_name: 'Old' } } },
              { update_id: 2, message: { chat: { id: 7097312951, type: 'private', first_name: 'Michael' } } },
            ],
          }),
        };
      },
    });
    assert.equal(foundRes.ok, true);
    assert.equal(foundRes.chatId, '7097312951');
  });

  test('P2-05: GET /api/v1/telegram/status never leaks token; quiet hours, disabled feature, fake-clock sweep & Reset Registry', async () => {
    const user = await makeUser('integration');
    const token = makeToken(user._id);

    await CsNotificationSetting.create({
      userId: user._id,
      timezone: 'Africa/Lagos',
      channels: { telegram: { enabled: true, chatId: '7097312951' } },
      schedule: {
        quietHoursStart: '22:00',
        quietHoursEnd: '06:30',
        dailyReminderTimes: ['08:30', '19:00'],
        dailyCap: 5,
      },
    });

    await CsStageProgress.create({
      userId: user._id,
      stageId: 's1_js_vars',
      order: 1,
      title: 'JavaScript Basics I',
      levelId: 'l0',
      status: 'active',
      plannedDays: 4,
      startedLocalDate: '2026-11-20',
    });

    // 1. /api/v1/telegram/status never leaks secret token
    const statusResp = await fetch(`${rootApiUrl}/telegram/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(statusResp.status, 200);
    const statusText = await statusResp.text();
    if (process.env.TELEGRAM_BOT_TOKEN) {
      assert.ok(!statusText.includes(process.env.TELEGRAM_BOT_TOKEN));
    }
    const statusJson = JSON.parse(statusText);
    assert.equal(statusJson.data.chatLinked, true);
    assert.equal(statusJson.data.chatId, '7097312951');

    // 2. Quiet hours suppresses telegram delivery (22:30Z = 23:30 Africa/Lagos)
    const sentPayloads = [];
    const mockTransports = {
      sendTelegram: async (p) => sentPayloads.push(p),
    };
    const quietRes = await deliverProactiveNudge({
      userId: user._id,
      user,
      nudgeType: 'daily_plan',
      explicitNow: '2026-11-21T22:30:00.000Z',
      transports: mockTransports,
    });
    assert.equal(quietRes.delivered, false);
    assert.equal(quietRes.skipStatus, 'skipped_sleeping');
    assert.equal(sentPayloads.length, 0);

    // 3. Disabled toggleable feature suppresses nudge + Telegram
    const disabledRes = await deliverProactiveNudge({
      userId: user._id,
      user,
      featureId: 'drills',
      nudgeType: 'daily_plan',
      explicitNow: '2026-11-21T07:32:00.000Z',
      disabledFeatures: ['drills'],
      transports: mockTransports,
    });
    assert.equal(disabledRes.delivered, false);
    assert.equal(disabledRes.skipStatus, 'skipped_disabled');
    assert.equal(sentPayloads.length, 0);

    // 4. Fake clock scheduled sweep at 07:32Z (08:32 Africa/Lagos -> hits 08:30 reminder slot!)
    setClockOverride('2026-11-21T07:32:00.000Z');
    const sweep1 = await runProactiveNudgeSweep({
      userId: user._id,
      transports: mockTransports,
    });
    assert.equal(sweep1.scheduledDelivered, 1);
    assert.equal(sentPayloads.length, 1);

    // Second sweep inside same window deduplicates
    const sweep2 = await runProactiveNudgeSweep({
      userId: user._id,
      transports: mockTransports,
    });
    assert.equal(sweep2.scheduledDelivered, 0);
    assert.equal(sentPayloads.length, 1);

    // 5. Reset Registry wipes TelegramDelivery cleanly
    await TelegramDelivery.create({
      userId: user._id,
      idempotencyKey: 'reset_check_1',
      chatId: '7097312951',
      status: 'sent',
      telegramMessageIds: ['777'],
    });
    assert.equal(await TelegramDelivery.countDocuments({ userId: user._id }), 1);
    await MODULE_REGISTRY.cs.reset(user._id);
    assert.equal(await TelegramDelivery.countDocuments({ userId: user._id }), 0);
  });
});
