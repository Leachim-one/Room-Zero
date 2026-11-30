import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { WellbeingLog } from '../src/models/WellbeingLog.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { WhyAnchor } from '../src/modules/motivation/WhyAnchor.model.js';
import { MotivationMessage } from '../src/modules/motivation/MotivationMessage.model.js';
import { MotivationSetting } from '../src/modules/motivation/MotivationSetting.model.js';
import { MotivationDelivery } from '../src/modules/motivation/MotivationDelivery.model.js';
import { SEED_WHY_ANCHORS, SEED_MOTIVATION_MESSAGES } from '../src/modules/motivation/motivationSeed.data.js';
import {
  REPEAT_AVOIDANCE_MS,
  NEUTRAL_LOCKSCREEN_BODY,
  HEAVY_SUPPORT_MESSAGE,
  isMotivationQuietHours,
  interpolateMotivationTokens,
  buildMotivationDeliveryPayloads,
  evaluateRestAndHeavyState,
  selectMotivationMessage,
  computeMessageSelectionWeight,
  triggerMotivationEvent,
} from '../src/modules/motivation/motivationEngine.service.js';
import { dispatchThroughProviders } from '../src/services/csNotifications.service.js';
import { migration002MotivationEngine } from '../src/modules/migrations/002_motivation_engine.migration.js';

describe('Phase 2: Motivation Engine (Selection, Privacy, Rest-Aware, Quiet Hours & API)', () => {
  const createdUserIds = [];
  let server = null;
  let rootApiUrl = '';

  async function makeUser(tag) {
    const u = await User.create({
      name: `Michael ${tag}`,
      email: `phase2_mot_${tag}_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Porto-Novo',
      signupDate: new Date(),
    });
    createdUserIds.push(u._id);
    return u;
  }

  function makeToken(userId) {
    return jwt.sign({ userId: String(userId) }, env.JWT_SECRET, { expiresIn: '2h' });
  }

  async function apiCall(token, endpoint, { method = 'GET', body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${rootApiUrl}${endpoint}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, json: JSON.parse(text) };
  }

  async function cleanupUsers(ids) {
    if (!ids.length) return;
    await Promise.all([
      WhyAnchor.deleteMany({ userId: { $in: ids } }).catch(() => {}),
      MotivationMessage.deleteMany({ userId: { $in: ids } }).catch(() => {}),
      MotivationSetting.deleteMany({ userId: { $in: ids } }).catch(() => {}),
      MotivationDelivery.deleteMany({ userId: { $in: ids } }).catch(() => {}),
      WellbeingLog.deleteMany({ userId: { $in: ids } }).catch(() => {}),
      CsNotificationSetting.deleteMany({ userId: { $in: ids } }).catch(() => {}),
    ]);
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

  afterEach(async () => {
    await cleanupUsers(createdUserIds);
  });

  after(async () => {
    await cleanupUsers(createdUserIds);
    if (createdUserIds.length) {
      await User.deleteMany({ _id: { $in: createdUserIds } }).catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  test('P2-01: Token interpolation & strict 14-day repeat avoidance', () => {
    const rendered = interpolateMotivationTokens(
      'Hi {name}, remember {dad}, {mom}, goal {goal}, streak {streak}, next {next_step}.',
      {
        name: 'Michael',
        dad: 'retiring the old car',
        mom: 'her strength',
        goal: 'First client',
        streak: 14,
        next_step: 'Send 15 DMs',
      }
    );
    assert.equal(
      rendered,
      'Hi Michael, remember retiring the old car, her strength, goal First client, streak 14, next Send 15 DMs.'
    );

    const now = new Date('2026-12-15T10:00:00Z');
    const thirteenDaysAgo = new Date(now.getTime() - (REPEAT_AVOIDANCE_MS - 3600000));
    const fifteenDaysAgo = new Date(now.getTime() - (REPEAT_AVOIDANCE_MS + 3600000));

    const pool = [
      { _id: 'm1', triggers: ['morning'], module: 'all', intensity: 2, enabled: true, last_shown_at: thirteenDaysAgo, weight: 1 },
      { _id: 'm2', triggers: ['morning'], module: 'all', intensity: 2, enabled: true, last_shown_at: fifteenDaysAgo, weight: 1 },
    ];

    const picked = selectMotivationMessage({
      messages: pool,
      trigger: 'morning',
      module: 'all',
      intensity: 2,
      now,
      rng: () => 0.1,
    });
    assert.equal(picked._id, 'm2', 'Must skip message shown 13 days ago and pick message shown 15 days ago');

    // If all matching messages were shown within 14 days, return null (never repeat within 14 days)
    const allRecent = pool.map((m) => ({ ...m, last_shown_at: thirteenDaysAgo }));
    const none = selectMotivationMessage({
      messages: allRecent,
      trigger: 'morning',
      module: 'all',
      intensity: 2,
      now,
    });
    assert.equal(none, null);
  });

  test('P2-02: Quiet hours enforcement (overnight, same-day, disabled) & delivery suppression', async () => {
    assert.equal(isMotivationQuietHours('23:15', { enabled: true, start: '23:00', end: '06:00' }), true);
    assert.equal(isMotivationQuietHours('05:59', { enabled: true, start: '23:00', end: '06:00' }), true);
    assert.equal(isMotivationQuietHours('06:00', { enabled: true, start: '23:00', end: '06:00' }), false);
    assert.equal(isMotivationQuietHours('22:59', { enabled: true, start: '23:00', end: '06:00' }), false);
    assert.equal(isMotivationQuietHours('14:00', { enabled: true, start: '13:00', end: '15:00' }), true);
    assert.equal(isMotivationQuietHours('23:30', { enabled: false, start: '23:00', end: '06:00' }), false);

    const user = await makeUser('quiet');
    // 23:30 WAT (Africa/Porto-Novo UTC+1) = 22:30 UTC
    const quietResult = await triggerMotivationEvent({
      userId: user._id,
      trigger: 'morning',
      module: 'all',
      now: new Date('2026-12-01T22:30:00Z'),
    });
    assert.equal(quietResult.delivered, false);
    assert.equal(quietResult.reason, 'quiet_hours');
  });

  test('P2-03: Lock-screen-safe rendering masks external push/Telegram while keeping full detail inside app', async () => {
    const privateMsg = SEED_MOTIVATION_MESSAGES.find((m) => m.seedKey === 'seed_27_why_dad_fire');
    const publicMsg = SEED_MOTIVATION_MESSAGES.find((m) => m.seedKey === 'seed_31_name_fire');

    // Lockscreen safe ON -> even public messages show neutral copy externally
    const safePublic = buildMotivationDeliveryPayloads({
      message: publicMsg,
      renderedText: publicMsg.text,
      trigger: 'name',
      module: 'all',
      lockscreenSafe: true,
    });
    assert.equal(safePublic.lockScreenBody, NEUTRAL_LOCKSCREEN_BODY);
    assert.equal(safePublic.inAppBody, publicMsg.text);

    // Lockscreen safe OFF -> private family/illness messages STILL NEVER appear on lock screen
    const forcedSafePrivate = buildMotivationDeliveryPayloads({
      message: privateMsg,
      renderedText: privateMsg.text,
      trigger: 'why_dad',
      module: 'all',
      lockscreenSafe: false,
    });
    assert.equal(forcedSafePrivate.isPrivate, true);
    assert.equal(forcedSafePrivate.lockScreenBody, NEUTRAL_LOCKSCREEN_BODY);
    assert.doesNotMatch(forcedSafePrivate.lockScreenBody, /car|fridge|plates|dad|mom|illness/i);
    assert.match(forcedSafePrivate.inAppBody, /old car/i);

    // End-to-end mocked Web Push + Telegram transport verifies neutral lock-screen text leaves server
    const user = await makeUser('lockscreen');
    await CsNotificationSetting.create({
      userId: user._id,
      timezone: 'Africa/Porto-Novo',
      channels: {
        webPush: {
          enabled: true,
          subscriptions: [{ endpoint: 'https://push.test/sub1', keys: { p256dh: 'k1', auth: 'a1' } }],
        },
      },
    });
    const pushSent = [];
    const tgSent = [];

    const delivered = await triggerMotivationEvent({
      userId: user._id,
      trigger: 'why_dad',
      module: 'all',
      now: new Date('2026-12-01T10:00:00Z'), // 11:00 WAT (outside quiet hours)
      requestedChannels: ['inApp', 'webPush', 'telegram'],
      transports: {
        sendWebPush: async (sub, jsonStr) => pushSent.push(JSON.parse(jsonStr)),
        sendTelegram: async (payload) => tgSent.push(payload),
      },
    });

    assert.equal(delivered.delivered, true);
    assert.equal(pushSent.length, 1);
    assert.equal(pushSent[0].body, NEUTRAL_LOCKSCREEN_BODY);
    assert.equal(tgSent.length, 1);
    assert.equal(tgSent[0].body, NEUTRAL_LOCKSCREEN_BODY);
    assert.match(delivered.delivery.inAppBody, /dad|car|rest/i);
  });

  test('P2-04: Rest-aware recovery switching & 3-consecutive-heavy gentle support (no spam)', async () => {
    const threeHeavyDays = [
      { date: '2026-12-03', mood: 2, energy: 2, sleepHours: 5.0 },
      { date: '2026-12-02', mood: 1, energy: 2, sleepHours: 5.5 },
      { date: '2026-12-01', mood: 2, energy: 3, sleepHours: 5.0 },
    ];
    const state = evaluateRestAndHeavyState(threeHeavyDays, { restAware: true, maxPerDay: 4 });
    assert.equal(state.recoveryMode, true);
    assert.equal(state.effectiveMaxPerDay, 2, 'Frequency must be halved from 4 to 2 in recovery mode');
    assert.equal(state.shouldSuggestTrustedPerson, true);
    assert.equal(state.consecutiveHeavyDays, 3);

    // Gap breaks 3-in-a-row streak
    const nonConsecutive = [
      { date: '2026-12-04', mood: 2, energy: 2, sleepHours: 5.0 },
      { date: '2026-12-02', mood: 2, energy: 2, sleepHours: 5.0 },
      { date: '2026-12-01', mood: 2, energy: 2, sleepHours: 5.0 },
    ];
    const nonConsecState = evaluateRestAndHeavyState(nonConsecutive, { restAware: true, maxPerDay: 4 });
    assert.equal(nonConsecState.recoveryMode, false);
    assert.equal(nonConsecState.shouldSuggestTrustedPerson, false);

    // Live DB trigger with 3 consecutive heavy WellbeingLogs:
    // 1st trigger emits ONE gentle heavy_check support message;
    // 2nd trigger switches to recovery pool (never fire/guilt);
    // 3rd trigger hits halved daily cap (2)!
    const user = await makeUser('restaware');
    await WellbeingLog.insertMany(
      threeHeavyDays.map((d) => ({ userId: user._id, ...d }))
    );

    const t1 = await triggerMotivationEvent({
      userId: user._id,
      trigger: 'morning',
      module: 'all',
      now: new Date('2026-12-03T09:00:00Z'),
      requestedChannels: ['inApp'],
    });
    assert.equal(t1.delivered, true);
    assert.equal(t1.delivery.isHeavySupport, true);
    assert.equal(t1.delivery.inAppBody, HEAVY_SUPPORT_MESSAGE);

    const t2 = await triggerMotivationEvent({
      userId: user._id,
      trigger: 'morning',
      module: 'all',
      now: new Date('2026-12-03T12:00:00Z'),
      requestedChannels: ['inApp'],
    });
    assert.equal(t2.delivered, true);
    assert.equal(t2.delivery.isHeavySupport, false);
    assert.equal(t2.delivery.isRecoveryMode, true);
    assert.equal(t2.delivery.trigger, 'recovery');
    assert.equal(t2.delivery.intensity, 1);

    const t3 = await triggerMotivationEvent({
      userId: user._id,
      trigger: 'evening',
      module: 'all',
      now: new Date('2026-12-03T15:00:00Z'),
      requestedChannels: ['inApp'],
    });
    assert.equal(t3.delivered, false);
    assert.equal(t3.reason, 'daily_cap_reached');
    assert.equal(t3.effectiveMaxPerDay, 2);
  });

  test('P2-05: Turning engine OFF stops all motivation messages while existing CS notifications behave unchanged', async () => {
    const user = await makeUser('toggleoff');
    const token = makeToken(user._id);

    // Turn Motivation Engine OFF via API
    const offRes = await apiCall(token, '/motivation/settings', {
      method: 'PUT',
      body: { enabled: false },
    });
    assert.equal(offRes.status, 200);
    assert.equal(offRes.json.data.settings.enabled, false);

    // Triggers immediately stop
    const blocked = await triggerMotivationEvent({
      userId: user._id,
      trigger: 'morning',
      module: 'all',
      now: new Date('2026-12-01T10:00:00Z'),
    });
    assert.equal(blocked.delivered, false);
    assert.equal(blocked.reason, 'engine_disabled');

    const todayOff = await apiCall(token, '/motivation/today');
    assert.equal(todayOff.status, 200);
    assert.equal(todayOff.json.data.enabled, false);
    assert.equal(todayOff.json.data.todayWhy, null);

    // Existing CS notification dispatch still uses '/cs' and exact title/body unchanged
    const csPush = [];
    await dispatchThroughProviders({
      userId: user._id,
      setting: {
        timezone: 'Africa/Porto-Novo',
        channels: {
          webPush: {
            enabled: true,
            subscriptions: [{ endpoint: 'https://push.test/cs', keys: { p256dh: 'k', auth: 'a' } }],
          },
        },
        schedule: { quietHoursStart: '23:00', quietHoursEnd: '06:00' },
      },
      localDate: '2026-12-01',
      triggerType: 'daily_lockin',
      requestedChannels: ['webPush'],
      explicitNow: new Date('2026-12-01T10:00:00Z'),
      messagePayload: { title: 'Lock In CS', body: 'Execute Stage 1' },
      transports: {
        sendWebPush: async (sub, jsonStr) => csPush.push(JSON.parse(jsonStr)),
      },
    });
    assert.equal(csPush.length, 1);
    assert.equal(csPush[0].title, 'Lock In CS');
    assert.equal(csPush[0].body, 'Execute Stage 1');
    assert.equal(csPush[0].url, '/cs');
  });

  test('P2-06: Seed library (6 anchors + 40 messages), feedback weights, CRUD isolation & reversible migration 002', async () => {
    assert.equal(SEED_WHY_ANCHORS.length, 6);
    assert.equal(SEED_MOTIVATION_MESSAGES.length, 40);

    const userA = await makeUser('crudA');
    const userB = await makeUser('crudB');
    const tokenA = makeToken(userA._id);
    const tokenB = makeToken(userB._id);

    const anchorsRes = await apiCall(tokenA, '/motivation/anchors');
    assert.equal(anchorsRes.status, 200);
    assert.equal(anchorsRes.json.data.anchors.length, 6);

    const msgsRes = await apiCall(tokenA, '/motivation/messages');
    assert.equal(msgsRes.status, 200);
    assert.equal(msgsRes.json.data.messages.length, 40);

    // Create custom message & test thumbs up/down/more_like_this weight changes
    const createdMsg = await apiCall(tokenA, '/motivation/messages', {
      method: 'POST',
      body: {
        text: 'Ship clean code today, {name}.',
        triggers: ['track_step'],
        module: 'cs',
        intensity: 2,
        privacy: 'normal',
      },
    });
    assert.equal(createdMsg.status, 201);
    const msgId = createdMsg.json.data.message.id;
    const baseWeight = computeMessageSelectionWeight(createdMsg.json.data.message);

    const fbUp = await apiCall(tokenA, `/motivation/messages/${msgId}/feedback`, {
      method: 'POST',
      body: { action: 'up' },
    });
    assert.equal(fbUp.status, 200);
    assert.equal(fbUp.json.data.message.thumbs_up, 1);
    assert.ok(computeMessageSelectionWeight(fbUp.json.data.message) > baseWeight);

    const fbMore = await apiCall(tokenA, `/motivation/messages/${msgId}/feedback`, {
      method: 'POST',
      body: { action: 'more_like_this' },
    });
    assert.equal(fbMore.status, 200);
    assert.ok(fbMore.json.data.moduleWeights.some((w) => w.key === 'cs' && w.weight > 1));

    // User B cannot edit or delete User A's message (tenant isolation)
    const crossEdit = await apiCall(tokenB, `/motivation/messages/${msgId}`, {
      method: 'PUT',
      body: { enabled: false },
    });
    assert.equal(crossEdit.status, 404);

    // Reversible migration 002 test on isolated prefixed test collections
    const prefix = `test_p2_${Date.now()}_`;
    const db = mongoose.connection.db;
    try {
      const up = await migration002MotivationEngine.up(db, { prefix });
      assert.equal(up.created.length, 4);
      const down = await migration002MotivationEngine.down(db, { prefix });
      assert.equal(down.dropped.length, 4);
    } finally {
      await migration002MotivationEngine.down(db, { prefix }).catch(() => {});
    }
  });
});
