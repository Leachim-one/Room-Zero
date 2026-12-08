import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { MobileSession } from '../src/models/MobileSession.js';
import { DeviceRegistration } from '../src/models/DeviceRegistration.js';
import { PushDeliveryLog } from '../src/models/PushDeliveryLog.js';
import { IdempotencyRecord } from '../src/models/IdempotencyRecord.js';
import { SyncTombstone } from '../src/models/SyncTombstone.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { TelegramDelivery } from '../src/models/TelegramDelivery.js';
import { CalendarEvent } from '../src/models/CalendarEvent.js';
import { ModulePreference } from '../src/modules/navigation/ModulePreference.model.js';
import { updateUserModuleFlag } from '../src/modules/navigation/moduleFlags.service.js';
import { TreasuryAccount } from '../src/modules/treasury/TreasuryAccount.model.js';
import { TreasuryTransaction } from '../src/modules/treasury/TreasuryTransaction.model.js';
import { TreasuryCategory } from '../src/modules/treasury/TreasuryCategory.model.js';
import { TreasuryBudget } from '../src/modules/treasury/TreasuryBudget.model.js';
import { TreasuryGoal } from '../src/modules/treasury/TreasuryGoal.model.js';
import { TreasuryAdviceLog } from '../src/modules/treasury/TreasuryAdviceLog.model.js';
import { TreasuryChatState } from '../src/modules/treasury/TreasuryChatState.model.js';
import { TreasuryParserRule } from '../src/modules/treasury/TreasuryParserRule.model.js';
import { sendMobilePushForUser } from '../src/services/pushNotification.service.js';
import { sendModuleTelegramNotification } from '../src/services/telegramComposer.service.js';
import { migration012MobileSyncAndPush } from '../src/modules/migrations/012_mobile_sync_and_push.migration.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_DIR = path.resolve(__dirname, '..');

let server;
let baseUrl;
let testUser;
let testEmail;
const testPassword = 'MobilePhase1Password!99';
let createdMigrationPrefixes = [];

async function httpJson(method, reqPath, { body = null, token = null, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (body !== null) reqHeaders['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers: reqHeaders,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, body: json, text };
}

async function waitForCondition(fn, { timeoutMs = 4000, intervalMs = 150 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return fn();
}

before(async () => {
  await connectDB();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  testEmail = `mobile.p1.${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`;
  const hashedPassword = await bcrypt.hash(testPassword, 10);
  testUser = await User.create({
    name: 'Mobile Phase 1 QA',
    email: testEmail,
    password: hashedPassword,
    timezone: 'Africa/Porto-Novo',
    signupDate: new Date(),
  });

  await Promise.all([
    updateUserModuleFlag(testUser._id, { flagKey: 'treasury', enabled: true }),
    updateUserModuleFlag(testUser._id, { flagKey: 'bodyweight', enabled: true }),
    updateUserModuleFlag(testUser._id, { flagKey: 'chess', enabled: true }),
  ]);
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (testUser?._id) {
    const uid = testUser._id;
    await Promise.all([
      MobileSession.deleteMany({ userId: uid }),
      DeviceRegistration.deleteMany({ userId: uid }),
      PushDeliveryLog.deleteMany({ userId: uid }),
      IdempotencyRecord.deleteMany({ userId: uid }),
      SyncTombstone.deleteMany({ userId: uid }),
      CsNotificationSetting.deleteMany({ userId: uid }),
      TelegramDelivery.deleteMany({ userId: uid }),
      CalendarEvent.deleteMany({ userId: uid }),
      TreasuryAccount.deleteMany({ userId: uid }),
      TreasuryTransaction.deleteMany({ userId: uid }),
      TreasuryCategory.deleteMany({ userId: uid }),
      TreasuryBudget.deleteMany({ userId: uid }),
      TreasuryGoal.deleteMany({ userId: uid }),
      TreasuryAdviceLog.deleteMany({ userId: uid }),
      TreasuryChatState.deleteMany({ userId: uid }),
      TreasuryParserRule.deleteMany({ userId: uid }),
      ModulePreference.deleteMany({ userId: uid }),
      User.deleteOne({ _id: uid }),
    ]);
  }
  if (createdMigrationPrefixes.length > 0 && mongoose.connection.readyState === 1) {
    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    for (const c of cols) {
      if (createdMigrationPrefixes.some((p) => c.name.startsWith(p))) {
        await db.dropCollection(c.name).catch(() => {});
      }
    }
  }
  await mongoose.disconnect();
});

describe('Phase 1: Backend Readiness for Room Zero Android App', () => {
  let activeAccessToken;
  let activeRefreshToken;

  test('1. Health endpoints report healthy database & Africa/Porto-Novo timezone', async () => {
    const [rootRes, apiRes] = await Promise.all([
      httpJson('GET', '/health'),
      httpJson('GET', '/api/v1/health'),
    ]);

    for (const r of [rootRes, apiRes]) {
      assert.equal(r.status, 200);
      assert.equal(r.body?.success, true);
      assert.equal(r.body?.status, 'operational');
      assert.equal(r.body?.database, 'connected');
      assert.equal(r.body?.timezone, 'Africa/Porto-Novo');
    }
  });

  test('2. Mobile login, JWT validation, refresh rotation, reuse family revocation, sessions, and logout-all', async () => {
    // Login on mobile
    const loginRes = await httpJson('POST', '/api/v1/auth/mobile/login', {
      body: {
        email: testEmail,
        password: testPassword,
        deviceName: 'Pixel QA',
        platform: 'android',
        appVersion: '1.0.0',
      },
    });
    assert.equal(loginRes.status, 200);
    const loginData = loginRes.body?.data;
    assert.ok(loginData?.accessToken);
    assert.ok(loginData?.refreshToken);
    assert.ok(loginData?.sessionId);
    assert.ok(loginData?.familyId);

    // Bearer access token works on /auth/me
    const meRes = await httpJson('GET', '/api/v1/auth/me', { token: loginData.accessToken });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body?.data?.user?.email, testEmail);

    // Wrong-secret JWT is rejected with 401
    const forgedJwt = jwt.sign({ userId: String(testUser._id) }, 'wrong-secret-key', { expiresIn: '10m' });
    const forgedRes = await httpJson('GET', '/api/v1/auth/me', { token: forgedJwt });
    assert.equal(forgedRes.status, 401);

    // Expired JWT is rejected with 401
    const expiredJwt = jwt.sign({ userId: String(testUser._id), exp: Math.floor(Date.now() / 1000) - 60 }, env.JWT_SECRET);
    const expiredRes = await httpJson('GET', '/api/v1/auth/me', { token: expiredJwt });
    assert.equal(expiredRes.status, 401);

    // Refresh token rotation
    const refreshRes = await httpJson('POST', '/api/v1/auth/mobile/refresh', {
      body: { refreshToken: loginData.refreshToken, deviceName: 'Pixel QA' },
    });
    assert.equal(refreshRes.status, 200);
    const rotated = refreshRes.body?.data;
    assert.ok(rotated?.accessToken);
    assert.ok(rotated?.refreshToken);
    assert.notEqual(rotated.refreshToken, loginData.refreshToken);
    assert.equal(rotated.familyId, loginData.familyId);

    // Reusing old refresh token triggers reuse detection & revokes the whole family
    const reuseRes = await httpJson('POST', '/api/v1/auth/mobile/refresh', {
      body: { refreshToken: loginData.refreshToken },
    });
    assert.equal(reuseRes.status, 401);

    const familyAfterReuseRes = await httpJson('POST', '/api/v1/auth/mobile/refresh', {
      body: { refreshToken: rotated.refreshToken },
    });
    assert.equal(familyAfterReuseRes.status, 401);

    // Fresh login for session list + single logout + logout-all checks
    const login2Res = await httpJson('POST', '/api/v1/auth/mobile/login', {
      body: { email: testEmail, password: testPassword, deviceName: 'Android Primary' },
    });
    assert.equal(login2Res.status, 200);
    const login3Res = await httpJson('POST', '/api/v1/auth/mobile/login', {
      body: { email: testEmail, password: testPassword, deviceName: 'Android Backup' },
    });
    assert.equal(login3Res.status, 200);

    // Register a push device before single logout so we verify pushToken removal on logout
    const regPush = await httpJson('POST', '/api/v1/devices', {
      token: login3Res.body.data.accessToken,
      body: {
        platform: 'android',
        pushToken: 'ExponentPushToken[logout-test-token-1]',
        deviceName: 'Android Backup',
      },
    });
    assert.equal(regPush.status, 201);

    const sessRes = await httpJson('GET', '/api/v1/auth/sessions', {
      token: login2Res.body.data.accessToken,
    });
    assert.equal(sessRes.status, 200);
    assert.ok(sessRes.body.data.sessions.length >= 2);

    // Single-device logout revokes login3 only and deletes its pushToken
    const logoutSingleRes = await httpJson('POST', '/api/v1/auth/mobile/logout', {
      token: login3Res.body.data.accessToken,
      body: {
        refreshToken: login3Res.body.data.refreshToken,
        pushToken: 'ExponentPushToken[logout-test-token-1]',
      },
    });
    assert.equal(logoutSingleRes.status, 200);
    assert.equal(
      (await httpJson('GET', '/api/v1/auth/me', { token: login3Res.body.data.accessToken })).status,
      401
    );
    assert.equal(
      (await httpJson('GET', '/api/v1/auth/me', { token: login2Res.body.data.accessToken })).status,
      200
    );

    // Prepare web token + another mobile device then call logout-all
    const priorWebToken = jwt.sign({ userId: String(testUser._id), tv: 0 }, env.JWT_SECRET, {
      expiresIn: '1h',
    });
    await httpJson('POST', '/api/v1/devices', {
      token: login2Res.body.data.accessToken,
      body: {
        platform: 'android',
        pushToken: 'ExponentPushToken[logout-all-token-2]',
        deviceName: 'Android Primary',
      },
    });

    const logoutAllRes = await httpJson('POST', '/api/v1/auth/logout-all', {
      token: login2Res.body.data.accessToken,
    });
    assert.equal(logoutAllRes.status, 200);
    assert.ok(logoutAllRes.body.data.tokenVersion >= 1);

    // Both prior mobile access token and prior web token are now rejected immediately
    assert.equal(
      (await httpJson('GET', '/api/v1/auth/me', { token: login2Res.body.data.accessToken })).status,
      401
    );
    assert.equal((await httpJson('GET', '/api/v1/auth/me', { token: priorWebToken })).status, 401);
    assert.equal(await DeviceRegistration.countDocuments({ userId: testUser._id }), 0);

    // Re-login to hold fresh tokens for remaining tests
    const reloginRes = await httpJson('POST', '/api/v1/auth/mobile/login', {
      body: { email: testEmail, password: testPassword, deviceName: 'Android Active' },
    });
    assert.equal(reloginRes.status, 200);
    activeAccessToken = reloginRes.body.data.accessToken;
    activeRefreshToken = reloginRes.body.data.refreshToken;
  });

  test('3. Device registry CRUD, per-type channel prefs, push dedupe, invalid token marking, and Treasury mask privacy', async () => {
    // Validation rejects invalid pushToken
    const badReg = await httpJson('POST', '/api/v1/devices', {
      token: activeAccessToken,
      body: { pushToken: 'short' },
    });
    assert.equal(badReg.status, 400);

    const reg1 = await httpJson('POST', '/api/v1/devices', {
      token: activeAccessToken,
      body: {
        platform: 'android',
        pushToken: 'ExponentPushToken[active-device-001]',
        provider: 'expo',
        appVersion: '1.0.1',
        deviceName: 'Pixel Active',
      },
    });
    assert.equal(reg1.status, 201);
    const deviceId1 = reg1.body.data.device._id;

    const reg2 = await httpJson('POST', '/api/v1/devices', {
      token: activeAccessToken,
      body: {
        platform: 'android',
        pushToken: 'ExponentPushToken[stale-device-002]',
        provider: 'expo',
        appVersion: '1.0.1',
        deviceName: 'Pixel Stale',
      },
    });
    assert.equal(reg2.status, 201);
    const deviceId2 = reg2.body.data.device._id;

    // Update channel preferences
    const putPrefs = await httpJson('PUT', '/api/v1/devices/preferences', {
      token: activeAccessToken,
      body: {
        mobilePushEnabled: true,
        quietHoursStart: '23:30',
        quietHoursEnd: '05:30',
        perTypeChannel: {
          training: 'both',
          calendar: 'push',
          chess: 'telegram',
        },
      },
    });
    assert.equal(putPrefs.status, 200);
    assert.equal(putPrefs.body.data.perTypeChannel.training, 'both');
    assert.equal(putPrefs.body.data.perTypeChannel.calendar, 'push');
    assert.equal(putPrefs.body.data.perTypeChannel.chess, 'telegram');

    // Configure Telegram chatId so sendModuleTelegramNotification can exercise 'both' vs 'telegram' vs 'push'
    await CsNotificationSetting.updateOne(
      { userId: testUser._id },
      {
        $set: {
          'channels.telegram.enabled': true,
          'channels.telegram.chatId': '123456789',
        },
      },
      { upsert: true }
    );

    // Enable Treasury Mask Mode and test amount redaction + typography sanitization + invalid token marking
    await TreasuryChatState.findOneAndUpdate(
      { userId: testUser._id },
      { $set: { maskedTelegramAmounts: true } },
      { upsert: true }
    );

    const capturedPushPayloads = [];
    const mockPushFetch = async (_url, opts) => {
      const parsed = JSON.parse(opts.body);
      capturedPushPayloads.push(parsed);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: parsed.map((msg) =>
            msg.to.includes('stale-device-002')
              ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
              : { status: 'ok', id: 'ticket-1' }
          ),
        }),
      };
    };

    const pushRes = await sendMobilePushForUser(testUser._id, {
      source: 'treasury',
      type: 'SPEND_ALERT',
      typeKey: 'treasury',
      title: 'Treasury Daily \u2014 Summary',
      text: 'You spent ₦45,000 today - balance is 120,000',
      deepLinkPath: '/treasury',
      dedupeKey: 'phase1-test-treasury-mask-1',
      bypassQuietHours: true,
      fetchImpl: mockPushFetch,
      now: new Date('2026-12-08T12:00:00Z'),
    });

    assert.equal(pushRes.ok, true);
    assert.equal(pushRes.sentCount, 1);
    assert.equal(pushRes.invalidTokenCount, 1);
    assert.equal(capturedPushPayloads.length, 1);
    const firstMsg = capturedPushPayloads[0][0];
    assert.equal(firstMsg.data.deepLinkPath, '/treasury');
    // Typography rule: no em dash or en dash or " - "
    assert.ok(!firstMsg.title.includes('\u2014') && !firstMsg.title.includes('\u2013'));
    assert.ok(!firstMsg.body.includes(' - '));
    // Mask mode privacy: raw figures never appear in push payload
    assert.ok(!firstMsg.body.includes('45,000') && !firstMsg.body.includes('45000'));
    assert.ok(!firstMsg.body.includes('120,000'));

    // Stale token was automatically marked invalid
    const staleDoc = await DeviceRegistration.findById(deviceId2).lean();
    assert.equal(staleDoc.status, 'invalid');
    assert.equal(staleDoc.invalidReason, 'DeviceNotRegistered');

    // Duplicate dedupeKey does NOT fire a second push
    const dupPush = await sendMobilePushForUser(testUser._id, {
      source: 'treasury',
      typeKey: 'treasury',
      title: 'Treasury Daily',
      text: 'Duplicate check',
      dedupeKey: 'phase1-test-treasury-mask-1',
      bypassQuietHours: true,
      fetchImpl: mockPushFetch,
    });
    assert.equal(dupPush.skipped, true);
    assert.equal(dupPush.code, 'duplicate_dedupe_key');
    assert.equal(capturedPushPayloads.length, 1);

    // Channel routing via sendModuleTelegramNotification:
    // 1) chess = 'telegram' -> Telegram fires, Push skipped
    let tgCalls = 0;
    const mockTgFetch = async () => {
      tgCalls += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: { message_id: 990 + tgCalls } }),
      };
    };
    const fixedNoon = new Date('2026-12-08T12:00:00Z');
    const chessNotify = await sendModuleTelegramNotification({
      userId: testUser._id,
      source: 'chess_lab',
      title: 'Chess Day',
      text: 'Play one rapid game today.',
      idempotencyKey: 'p1-chess-1',
      bypassQuietHours: true,
      bypassCap: true,
      fetchImpl: mockTgFetch,
      pushFetchImpl: mockPushFetch,
      tokenOverride: 'test_token_123456',
      now: fixedNoon,
    });
    assert.equal(chessNotify.ok, true);
    assert.equal(chessNotify.mobilePush, null);
    assert.equal(tgCalls, 1);
    assert.equal(capturedPushPayloads.length, 1);

    // 2) calendar = 'push' -> Push fires, Telegram skipped
    const calNotify = await sendModuleTelegramNotification({
      userId: testUser._id,
      source: 'calendar',
      title: 'Evening Review',
      text: 'Review tomorrow schedule.',
      idempotencyKey: 'p1-cal-1',
      bypassQuietHours: true,
      bypassCap: true,
      fetchImpl: mockTgFetch,
      pushFetchImpl: mockPushFetch,
      tokenOverride: 'test_token_123456',
      now: fixedNoon,
    });
    assert.equal(calNotify.ok, true);
    assert.equal(calNotify.skippedTelegram, true);
    assert.equal(tgCalls, 1);
    assert.equal(capturedPushPayloads.length, 2);

    // 3) body_forge ('training') = 'both' -> BOTH fire once cleanly
    const trainNotify = await sendModuleTelegramNotification({
      userId: testUser._id,
      source: 'body_forge',
      title: 'Body Forge Ready',
      text: 'Today session is unlocked.',
      idempotencyKey: 'p1-train-1',
      bypassQuietHours: true,
      bypassCap: true,
      fetchImpl: mockTgFetch,
      pushFetchImpl: mockPushFetch,
      tokenOverride: 'test_token_123456',
      now: fixedNoon,
    });
    assert.equal(trainNotify.ok, true);
    assert.equal(trainNotify.mobilePush?.ok, true);
    assert.equal(tgCalls, 2);
    assert.equal(capturedPushPayloads.length, 3);

    // Delete device via REST
    const delRes = await httpJson('DELETE', `/api/v1/devices/${deviceId1}`, {
      token: activeAccessToken,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.data.removed, 1);
  });

  test('4. Idempotency-Key prevents duplicate creates even after access token refresh, and sync delta + schedule work', async () => {
    const syncCursorBefore = new Date(Date.now() - 1000).toISOString();
    const idemKey = `mobile-offline-tx-${Date.now()}`;

    const create1 = await httpJson('POST', '/api/v1/treasury/transactions', {
      token: activeAccessToken,
      headers: { 'Idempotency-Key': idemKey },
      body: {
        amount: 2500,
        currency: 'NGN',
        date: '2026-12-08',
        direction: 'expense',
        kind: 'expense',
        category: 'Food & Dining',
        note: 'Phase 1 idempotency coffee check',
      },
    });
    assert.equal(create1.status, 201);
    const txId = create1.body?.data?.transaction?.id || create1.body?.data?.transaction?._id;
    assert.ok(txId);

    // Wait briefly until async IdempotencyRecord write commits to MongoDB Atlas
    const storedRecord = await waitForCondition(() =>
      IdempotencyRecord.findOne({ userId: testUser._id, path: '/api/v1/treasury/transactions' }).lean()
    );
    assert.ok(storedRecord, 'IdempotencyRecord should persist after 201 response');

    // Rotate access token to simulate offline queue retrying after token refresh
    const refreshRes = await httpJson('POST', '/api/v1/auth/mobile/refresh', {
      body: { refreshToken: activeRefreshToken },
    });
    assert.equal(refreshRes.status, 200);
    activeAccessToken = refreshRes.body.data.accessToken;
    activeRefreshToken = refreshRes.body.data.refreshToken;

    const createReplay = await httpJson('POST', '/api/v1/treasury/transactions', {
      token: activeAccessToken,
      headers: { 'Idempotency-Key': idemKey },
      body: {
        amount: 2500,
        currency: 'NGN',
        date: '2026-12-08',
        direction: 'expense',
        kind: 'expense',
        category: 'Food & Dining',
        note: 'Phase 1 idempotency coffee check',
      },
    });
    assert.equal(createReplay.status, 201);
    assert.equal(createReplay.headers.get('x-idempotency-replayed'), 'true');
    assert.equal(
      createReplay.body?.data?.transaction?.id || createReplay.body?.data?.transaction?._id,
      txId
    );
    assert.equal(
      await TreasuryTransaction.countDocuments({ userId: testUser._id, deletedAt: null }),
      1
    );

    // Sync delta shows created decrypted transaction
    const syncCreateRes = await httpJson(
      'GET',
      `/api/v1/sync/changes?since=${encodeURIComponent(syncCursorBefore)}`,
      { token: activeAccessToken }
    );
    assert.equal(syncCreateRes.status, 200);
    const createdTxs = syncCreateRes.body?.data?.changes?.treasuryTransactions?.created || [];
    const foundTx = createdTxs.find((t) => String(t.id || t._id) === String(txId));
    assert.ok(foundTx, 'Created transaction should appear in sync/changes');
    assert.equal(foundTx.amount, 2500);

    const cursorAfterCreate = syncCreateRes.body.data.serverTime;

    // Delete transaction -> tombstone emitted -> sync/changes deleted array includes txId
    const delTxRes = await httpJson('DELETE', `/api/v1/treasury/transactions/${txId}`, {
      token: activeAccessToken,
    });
    assert.equal(delTxRes.status, 200);

    const syncDeleteRes = await httpJson(
      'GET',
      `/api/v1/sync/changes?since=${encodeURIComponent(cursorAfterCreate)}`,
      { token: activeAccessToken }
    );
    assert.equal(syncDeleteRes.status, 200);
    const deletedIds = syncDeleteRes.body?.data?.changes?.treasuryTransactions?.deleted || [];
    assert.ok(deletedIds.includes(String(txId)), 'Deleted ID should propagate via SyncTombstone');

    // Notification schedule endpoint returns 3-day horizon in Africa/Porto-Novo
    const schedRes = await httpJson('GET', '/api/v1/sync/schedule?days=3', {
      token: activeAccessToken,
    });
    assert.equal(schedRes.status, 200);
    assert.equal(schedRes.body.data.timezone, 'Africa/Porto-Novo');
    assert.ok(Array.isArray(schedRes.body.data.dailySlots));
    assert.equal(schedRes.body.data.dailySlots.length, 12);

    // CardioRun delta sync create + delete tombstone regression
    const cardioSyncBefore = new Date(Date.now() - 1000).toISOString();
    const runCreateRes = await httpJson('POST', '/api/v1/cardio/runs', {
      token: activeAccessToken,
      body: {
        movingTimeSec: 320,
        elapsedTimeSec: 340,
        distanceMeters: 1050,
        avgPaceSecPerKm: 305,
        mode: 'free',
        track: [
          { lat: 6.4969, lng: 2.6289, timestamp: Date.now() - 340000 },
          { lat: 6.5064, lng: 2.6289, timestamp: Date.now() },
        ],
        completed: true,
      },
    });
    assert.equal(runCreateRes.status, 201);
    const createdRunId = String(
      runCreateRes.body?.data?.run?._id || runCreateRes.body?.data?.run?.id || ''
    );
    assert.ok(createdRunId);

    const cardioSyncCreateRes = await httpJson(
      'GET',
      `/api/v1/sync/changes?since=${encodeURIComponent(cardioSyncBefore)}`,
      { token: activeAccessToken }
    );
    assert.equal(cardioSyncCreateRes.status, 200);
    const syncedRuns = cardioSyncCreateRes.body?.data?.changes?.cardioRuns?.created || [];
    assert.ok(syncedRuns.some((r) => String(r._id || r.id) === createdRunId));

    const cursorAfterRunCreate = cardioSyncCreateRes.body.data.serverTime;
    const delRunRes = await httpJson('DELETE', `/api/v1/cardio/runs/${createdRunId}`, {
      token: activeAccessToken,
    });
    assert.equal(delRunRes.status, 200);

    const cardioSyncDelRes = await httpJson(
      'GET',
      `/api/v1/sync/changes?since=${encodeURIComponent(cursorAfterRunCreate)}`,
      { token: activeAccessToken }
    );
    assert.equal(cardioSyncDelRes.status, 200);
    const deletedRunIds = cardioSyncDelRes.body?.data?.changes?.cardioRuns?.deleted || [];
    assert.ok(deletedRunIds.includes(createdRunId));
  });

  test('5. Migration 012 up/down/up reversibility & idempotency on isolated collection prefix', async () => {
    const db = mongoose.connection.db;
    const prefix = `mig012_test_${Date.now()}_`;
    createdMigrationPrefixes.push(prefix);

    await db.collection(`${prefix}users`).insertOne({ email: 'mig@roomzero.test', name: 'Mig Test' });
    await db.collection(`${prefix}transactions`).insertOne({
      userId: new mongoose.Types.ObjectId(),
      updatedAt: new Date(),
    });

    await migration012MobileSyncAndPush.up(db, { prefix });
    // Second up() must stay idempotent
    await migration012MobileSyncAndPush.up(db, { prefix });

    const userAfterUp = await db.collection(`${prefix}users`).findOne({ email: 'mig@roomzero.test' });
    assert.equal(userAfterUp.tokenVersion, 0);
    const txAfterUp = await db.collection(`${prefix}transactions`).findOne({});
    assert.equal(txAfterUp.deletedAt, null);

    // down() cleanly removes additive fields without deleting data
    await migration012MobileSyncAndPush.down(db, { prefix });
    const userAfterDown = await db.collection(`${prefix}users`).findOne({ email: 'mig@roomzero.test' });
    assert.equal(userAfterDown.email, 'mig@roomzero.test');
    assert.equal('tokenVersion' in userAfterDown, false);
    const txAfterDown = await db.collection(`${prefix}transactions`).findOne({});
    assert.equal('deletedAt' in txAfterDown, false);

    // up() again succeeds cleanly
    await migration012MobileSyncAndPush.up(db, { prefix });
    const txReapplied = await db.collection(`${prefix}transactions`).findOne({});
    assert.equal(txReapplied.deletedAt, null);
  });

  test('6. Missing required env var (JWT_SECRET) fails loudly at boot with non-zero exit', () => {
    const child = spawnSync(
      process.execPath,
      ['-e', "import('./src/config/env.js').then(() => process.exit(0))"],
      {
        cwd: SERVER_DIR,
        env: { ...process.env, JWT_SECRET: '' },
        encoding: 'utf8',
      }
    );
    assert.notEqual(child.status, 0);
    assert.ok(
      `${child.stdout || ''}${child.stderr || ''}`.includes('Invalid Environment Configuration')
    );
  });
});
