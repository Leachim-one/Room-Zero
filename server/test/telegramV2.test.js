import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import { User } from '../src/models/User.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { WellbeingLog } from '../src/models/WellbeingLog.js';
import { BodyweightProgram } from '../src/models/BodyweightProgram.js';
import { TelegramRingAlert } from '../src/models/TelegramRingAlert.js';
import { TelegramEncouragementLog } from '../src/models/TelegramEncouragementLog.js';
import { resetTelegramServiceState } from '../src/services/telegram.service.js';
import {
  formatSourceTitle,
  sendModuleTelegramNotification,
} from '../src/services/telegramComposer.service.js';
import {
  startRingAlert,
  processDueRingAlerts,
  handleRingAction,
} from '../src/services/telegramRing.service.js';
import {
  detectPersistentLowMood,
  sendTelegramEncouragement,
  countWords,
} from '../src/services/telegramEncouragement.service.js';
import {
  classifyTelegramIntent,
  processTelegramUpdate,
  resetTelegramBotStateForTests,
} from '../src/services/telegramBot.service.js';
import { isValidWebhookSecretHeader } from '../src/controllers/telegram.controller.js';

describe('Phase Q4 (R11): Unified Telegram Platform V2', () => {
  const createdUserIds = [];
  let server = null;
  let rootApiUrl = '';

  async function makeUser(tag, chatId = '9987312951') {
    const u = await User.create({
      name: `Q4 ${tag}`,
      email: `q4_tg_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    createdUserIds.push(u._id);
    if (chatId) {
      await CsNotificationSetting.create({
        userId: u._id,
        timezone: 'Africa/Lagos',
        channels: {
          telegram: {
            enabled: true,
            chatId,
            sourceToggles: {
              bodyForge: true,
              calendar: true,
              chessLab: true,
              csTrack: true,
              encouragement: true,
            },
            ringMode: { enabled: true, intervalMinutes: 2, maxRings: 3 },
            encouragement: { enabled: true, dailyCap: 2, persona: 'mentor' },
          },
        },
        schedule: {
          quietHoursStart: '22:00',
          quietHoursEnd: '06:30',
          dailyCap: 3,
        },
      });
    }
    return u;
  }

  function makeMockFetchRecorder() {
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      const method = String(url).split('/').pop().split('?')[0];
      const body = init?.body ? JSON.parse(init.body) : null;
      calls.push({ url, method, body });
      return {
        status: 200,
        ok: true,
        json: async () => ({
          ok: true,
          result:
            method === 'sendMessage'
              ? { message_id: 500 + calls.length }
              : method === 'getUpdates'
              ? []
              : true,
        }),
      };
    };
    return { calls, fetchImpl };
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    rootApiUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  });

  afterEach(() => {
    resetTelegramServiceState();
    resetTelegramBotStateForTests();
  });

  after(async () => {
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.cs.reset(uid).catch(() => {});
      await BodyweightProgram.deleteMany({ userId: uid }).catch(() => {});
      await WellbeingLog.deleteMany({ userId: uid }).catch(() => {});
      await User.deleteOne({ _id: uid }).catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  test('Composer prefixes every source module and respects source toggles, feature toggles, quiet hours & caps', async () => {
    assert.equal(formatSourceTitle('body_forge', 'Leg Session'), '[Body Forge] Leg Session');
    assert.equal(formatSourceTitle('calendar', 'Passport Expiry'), '[Calendar] Passport Expiry');
    assert.equal(formatSourceTitle('chess_lab', 'Match Saved'), '[Chess Lab] Match Saved');
    assert.equal(formatSourceTitle('cs_track', 'Stage 2 Due'), '[CS Track] Stage 2 Due');
    assert.equal(formatSourceTitle('calendar', '[Calendar] Already Prefixed'), '[Calendar] Already Prefixed');

    const user = await makeUser('composer', '700111222');
    const mock = makeMockFetchRecorder();
    // 14:00 UTC+1 (Lagos) -> 13:00 UTC
    const daytime = new Date('2026-11-22T13:00:00.000Z');
    const quietTime = new Date('2026-11-22T22:30:00.000Z'); // 23:30 Lagos

    // Feature disabled blocks module
    const featBlocked = await sendModuleTelegramNotification({
      userId: user._id,
      source: 'chess_lab',
      title: 'Puzzle Streak',
      text: 'Nice streak!',
      disabledFeaturesOverride: ['chess'],
      now: daytime,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(featBlocked.skipped, true);
    assert.equal(featBlocked.code, 'feature_disabled');

    // Quiet hours blocks non-urgent message
    const quietBlocked = await sendModuleTelegramNotification({
      userId: user._id,
      source: 'calendar',
      title: 'Reminder',
      text: 'Event tomorrow',
      now: quietTime,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(quietBlocked.skipped, true);
    assert.equal(quietBlocked.code, 'quiet_hours');

    // Per-source toggle off blocks source
    await CsNotificationSetting.updateOne(
      { userId: user._id },
      { $set: { 'channels.telegram.sourceToggles.chessLab': false, 'schedule.dailyCap': 1 } }
    );
    const srcBlocked = await sendModuleTelegramNotification({
      userId: user._id,
      source: 'chess_lab',
      title: 'Tactics',
      text: 'Solve 3 puzzles',
      now: daytime,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(srcBlocked.skipped, true);
    assert.equal(srcBlocked.code, 'source_disabled');

    // Allowed daytime message sends with source header, then hits dailyCap=1
    const okRes = await sendModuleTelegramNotification({
      userId: user._id,
      source: 'body_forge',
      title: 'Push Session',
      text: '3 sets of incline pushups today.',
      now: daytime,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(okRes.ok, true);
    assert.match(mock.calls[0].body.text, /\[Body Forge\] Push Session/);

    const capBlocked = await sendModuleTelegramNotification({
      userId: user._id,
      source: 'calendar',
      title: 'Second Ping',
      text: 'Should hit cap=1',
      now: daytime,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(capBlocked.skipped, true);
    assert.equal(capBlocked.code, 'daily_cap_reached');
  });

  test('Ring Mode escalates repeatedly until Done or Stop Ring halts further rings', async () => {
    const user = await makeUser('ring', '700222333');
    const mock = makeMockFetchRecorder();
    const t0 = new Date('2026-11-22T10:00:00.000Z');

    const startRes = await startRingAlert({
      userId: user._id,
      source: 'calendar',
      title: 'Passport Renewal',
      body: 'Renew passport today.',
      intervalMinutes: 2,
      maxRings: 3,
      now: t0,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(startRes.ok, true);
    assert.equal(startRes.alert.ringsSent, 1);
    assert.equal(startRes.alert.status, 'active');
    assert.ok(mock.calls[0].body.reply_markup?.inline_keyboard?.length >= 1);

    // 2 minutes later -> Ring 2/3 fires
    const t1 = new Date(t0.getTime() + 2 * 60000);
    await processDueRingAlerts({
      now: t1,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    const afterTick = await TelegramRingAlert.findById(startRes.alert._id).lean();
    assert.equal(afterTick.ringsSent, 2);
    assert.match(mock.calls[1].body.text, /RING 2\/3/);

    // Mark Done -> halts escalation permanently
    const doneRes = await handleRingAction({
      userId: user._id,
      alertId: startRes.alert._id,
      action: 'done',
    });
    assert.equal(doneRes.ok, true);
    assert.equal(doneRes.alert.status, 'acknowledged');
    assert.equal(doneRes.alert.nextRingAt, null);

    const t2 = new Date(t1.getTime() + 10 * 60000);
    const prevCallCount = mock.calls.length;
    await processDueRingAlerts({
      now: t2,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(mock.calls.length, prevCallCount);
  });

  test('Encouragement Composer uses strict deterministic path on persistent low mood (zero LLM) & enforces daily cap', async () => {
    const user = await makeUser('encourage', '700333444');
    const mock = makeMockFetchRecorder();

    await WellbeingLog.create([
      { userId: user._id, date: '2026-11-22', mood: 1, energy: 2, sleepHours: 5, notes: 'Feeling hopeless lately' },
      { userId: user._id, date: '2026-11-21', mood: 2, energy: 2, sleepHours: 5, notes: 'Still low' },
    ]);

    const logs = await WellbeingLog.find({ userId: user._id }).sort({ date: -1 }).lean();
    assert.equal(detectPersistentLowMood(logs).detected, true);

    let llmWasCalled = false;
    const lowMoodRes = await sendTelegramEncouragement({
      userId: user._id,
      llmImpl: async () => {
        llmWasCalled = true;
        return { message: 'x'.repeat(500) };
      },
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });

    assert.equal(llmWasCalled, false, 'Must NEVER call LLM during persistent low mood');
    assert.equal(lowMoodRes.mode, 'deterministic_support');
    assert.equal(lowMoodRes.lowMoodTriggered, true);
    assert.ok(lowMoodRes.wordCount >= 120 && lowMoodRes.wordCount <= 220);
    assert.match(lowMoodRes.text, /someone you trust|professional/i);

    // Clear low-mood logs & test normal LLM + daily cap=2
    await WellbeingLog.deleteMany({ userId: user._id });
    const mockWords = Array.from({ length: 145 }, (_, i) => `step${i}`).join(' ');
    const secondRes = await sendTelegramEncouragement({
      userId: user._id,
      llmImpl: async () => ({ message: mockWords }),
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(secondRes.mode, 'llm');
    assert.equal(secondRes.wordCount, 145);

    // Third same-day send hits dailyCap=2
    const thirdRes = await sendTelegramEncouragement({
      userId: user._id,
      llmImpl: async () => ({ message: mockWords }),
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    assert.equal(thirdRes.skipped, true);
    assert.equal(thirdRes.code, 'encouragement_cap_reached');
    assert.ok((await TelegramEncouragementLog.countDocuments({ userId: user._id })) === 2);
  });

  test('Two-way bot enforces chatId auth, webhook secret, commands, callbacks, intent routing & safety gate', async () => {
    const user = await makeUser('bot', '700444555');
    await BodyweightProgram.create({
      userId: user._id,
      goal: 'lean athletic',
      daysPerWeek: 4,
      schedule: Array.from({ length: 7 }, (_, idx) => ({
        dayIndex: idx,
        dayName: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][idx],
        muscleGroup: 'full_body',
        sessionType: 'Strength',
        targetDurationMin: 40,
        focus: 'Full Body Hypertrophy',
        isRest: false,
        exercises: [
          { exerciseKey: 'pushup', name: 'Incline Push-Up', muscleGroup: 'chest', targetSets: 3, targetReps: 12, restSec: 60 },
        ],
      })),
    });

    assert.equal(classifyTelegramIntent('/forge what should I train').source, 'body_forge');
    assert.equal(classifyTelegramIntent('when does my passport expire?').source, 'calendar');
    assert.equal(classifyTelegramIntent('start my cs study session').source, 'cs_track');

    const mock = makeMockFetchRecorder();

    // Unauthorized chat rejected silently (zero outbound messages)
    const unauth = await processTelegramUpdate(
      { update_id: 9001, message: { chat: { id: 999888777 }, text: '/status' } },
      { fetchImpl: mock.fetchImpl, tokenOverride: '999:MockToken12345', skipRatePace: true }
    );
    assert.equal(unauth.authorized, false);
    assert.equal(unauth.ignored, true);
    assert.equal(mock.calls.length, 0);

    // Authorized /workout command returns Body Forge source header & exercises
    const workoutRes = await processTelegramUpdate(
      { update_id: 9002, message: { chat: { id: 700444555 }, text: '/workout' } },
      { fetchImpl: mock.fetchImpl, tokenOverride: '999:MockToken12345', skipRatePace: true }
    );
    assert.equal(workoutRes.authorized, true);
    assert.equal(workoutRes.command, '/workout');
    assert.match(mock.calls[0].body.text, /\[Body Forge\]/);
    assert.match(mock.calls[0].body.text, /Incline Push-Up/);

    // Destructive text triggers safe confirmation, does NOT delete data
    const destructiveRes = await processTelegramUpdate(
      { update_id: 9003, message: { chat: { id: 700444555 }, text: 'delete everything in my account' } },
      { fetchImpl: mock.fetchImpl, tokenOverride: '999:MockToken12345', skipRatePace: true }
    );
    assert.equal(destructiveRes.authorized, true);
    assert.match(mock.calls[1].body.text, /Settings (?:-&gt;|->) Danger Zone/i);

    // Callback query on active ring stops it cleanly
    const ringStart = await startRingAlert({
      userId: user._id,
      source: 'calendar',
      title: 'Cb Test',
      body: 'Check',
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken12345',
      skipRatePace: true,
    });
    const cbRes = await processTelegramUpdate(
      {
        update_id: 9004,
        callback_query: {
          id: 'cb_123',
          data: `ring:stop:${String(ringStart.alert._id)}`,
          message: { chat: { id: 700444555 } },
        },
      },
      { fetchImpl: mock.fetchImpl, tokenOverride: '999:MockToken12345', skipRatePace: true }
    );
    assert.equal(cbRes.action, 'ring:stop');
    const updatedAlert = await TelegramRingAlert.findById(ringStart.alert._id).lean();
    assert.equal(updatedAlert.status, 'cancelled');

    // Webhook HTTP secret check
    assert.equal(isValidWebhookSecretHeader('abc', 'abc'), true);
    assert.equal(isValidWebhookSecretHeader('wrong', 'abc'), false);
    assert.equal(isValidWebhookSecretHeader('', 'abc'), false);

    const webhookResp = await fetch(`${rootApiUrl}/telegram/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ update_id: 9099 }),
    });
    assert.equal(webhookResp.status, 403);
  });
});
