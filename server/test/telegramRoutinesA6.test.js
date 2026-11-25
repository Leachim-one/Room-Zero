import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { CsActiveTimer } from '../src/models/CsActiveTimer.js';
import { CsMentorMemory } from '../src/models/CsMentorMemory.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import {
  computeRecommendedSleepAndActivitySchedule,
  computeSleepDurationMinutes,
  parseHHMMToMinutes,
  updateTelegramRoutines,
} from '../src/services/telegramRoutines.service.js';
import { processTelegramUpdate } from '../src/services/telegramBot.service.js';

let server;
let baseUrl;
let testUser;
let authToken;
const authorizedChatId = '9988776655';

before(async () => {
  await connectDB();
  testUser = await User.create({
    email: `tg-a6-${Date.now()}@roomzero.local`,
    password: 'HashedPassword123!',
    name: 'Michael A6',
    role: 'admin',
    timezone: 'Africa/Lagos',
    isVerified: true,
  });
  authToken = jwt.sign({ userId: testUser._id.toString() }, env.JWT_SECRET, { expiresIn: '2h' });

  await CsNotificationSetting.deleteMany({ 'channels.telegram.chatId': authorizedChatId });
  await CsNotificationSetting.findOneAndUpdate(
    { userId: testUser._id },
    {
      $set: {
        timezone: 'Africa/Lagos',
        'channels.telegram.enabled': true,
        'channels.telegram.chatId': authorizedChatId,
        'schedule.quietHoursStart': '22:30',
        'schedule.quietHoursEnd': '06:30',
      },
    },
    { upsert: true, new: true }
  );

  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (testUser?._id) {
    await CsActiveTimer.deleteMany({ userId: testUser._id }).catch(() => {});
    await CsMentorMemory.deleteMany({ userId: testUser._id }).catch(() => {});
    await CsNotificationSetting.deleteMany({ userId: testUser._id }).catch(() => {});
    await MODULE_REGISTRY.cs.reset(testUser._id).catch(() => {});
    await User.deleteOne({ _id: testUser._id }).catch(() => {});
  }
  await mongoose.disconnect().catch(() => {});
});

test('1. Sleep scheduler enforces >= 7 hours (420 min) minimum even if short sleep window is requested and avoids internship hours', async () => {
  const rec = computeRecommendedSleepAndActivitySchedule({
    firstActivityMinutes: [430, 440, 425], // ~07:10
    lastActivityMinutes: [1300, 1320], // ~21:50
    completionMinutes: [660, 1140], // 11:00 vs 19:00
    internshipDays: ['Mon', 'Wed', 'Fri'],
    internshipWindow: '09:00-14:00',
    preferredWakeHHMM: '06:00',
    preferredBedtimeHHMM: '02:00', // only 4h sleep -> must be moved earlier to 23:00!
  });

  assert.equal(rec.sleepAdjusted, true);
  assert.equal(rec.recommendedWakeHHMM, '06:00');
  assert.equal(rec.recommendedBedtimeHHMM, '23:00');
  assert.ok(rec.sleepDurationHours >= 7);
  const sleepMin = computeSleepDurationMinutes(
    parseHHMMToMinutes(rec.recommendedBedtimeHHMM),
    parseHHMMToMinutes(rec.recommendedWakeHHMM)
  );
  assert.ok(sleepMin >= 420);

  // HTTP GET/PATCH /api/v1/telegram/routines
  const patchRes = await fetch(`${baseUrl}/telegram/routines`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ wakeTimeHHMM: '06:30', bedtimeHHMM: '23:00' }),
  });
  assert.equal(patchRes.status, 200);
  const patchJson = await patchRes.json();
  assert.equal(patchJson.data.routine.wakeTimeHHMM, '06:30');
  assert.equal(patchJson.data.routine.bedtimeHHMM, '23:00');

  const getRes = await fetch(`${baseUrl}/telegram/routines`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(getRes.status, 200);
  const getJson = await getRes.json();
  assert.ok(getJson.data.recommendation.reasoning.includes('Sleep protected'));
});

test('2. Telegram wake ("good morning" / "I am up"), good night recap, typo-tolerant timer ("Stat an hour timer"), & honest impossible refusals (mocked Telegram API)', async () => {
  const sentMessages = [];
  const mockTelegramFetch = async (url, init) => {
    const body = JSON.parse(init?.body || '{}');
    sentMessages.push({ url, text: body.text || '' });
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true, result: { message_id: sentMessages.length } }),
    };
  };

  // Unauthorized chat id must be blocked
  const unauthOutcome = await processTelegramUpdate(
    { update_id: 1001, message: { chat: { id: '0000000' }, text: 'good morning' } },
    { fetchImpl: mockTelegramFetch, tokenOverride: 'mock-token', skipRatePace: true }
  );
  assert.equal(unauthOutcome.authorized, false);

  // Authorized wake greeting -> congratulations + Today cross-module plan
  await processTelegramUpdate(
    { update_id: 1002, message: { chat: { id: authorizedChatId }, text: 'I am up' } },
    { fetchImpl: mockTelegramFetch, tokenOverride: 'mock-token', skipRatePace: true }
  );
  const wakeReply = sentMessages.at(-1)?.text || '';
  assert.match(wakeReply, /Good morning|Congrats on being up/i);
  assert.match(wakeReply, /CS Focus|Stage/i);

  // Bedtime greeting -> Good night recap
  await processTelegramUpdate(
    { update_id: 1003, message: { chat: { id: authorizedChatId }, text: 'good night' } },
    { fetchImpl: mockTelegramFetch, tokenOverride: 'mock-token', skipRatePace: true }
  );
  const nightReply = sentMessages.at(-1)?.text || '';
  assert.match(nightReply, /Good night/i);
  assert.match(nightReply, /Tomorrow's #1/i);

  // M4 typo-tolerant timer via Telegram -> 3600s DB timer & authoritative confirmation
  await processTelegramUpdate(
    { update_id: 1004, message: { chat: { id: authorizedChatId }, text: 'Stat an hour timer' } },
    { fetchImpl: mockTelegramFetch, tokenOverride: 'mock-token', skipRatePace: true }
  );
  const timerReply = sentMessages.at(-1)?.text || '';
  assert.match(timerReply, /60 minutes|1 hour/i);
  const dbTimer = await CsActiveTimer.findOne({ userId: testUser._id }).lean();
  assert.equal(dbTimer?.targetDurationSec, 3600);

  // M13 Honest impossibility: LinkedIn auto-reading + phone OS alarm
  await processTelegramUpdate(
    { update_id: 1005, message: { chat: { id: authorizedChatId }, text: 'please check my linkedin profile automatically' } },
    { fetchImpl: mockTelegramFetch, tokenOverride: 'mock-token', skipRatePace: true }
  );
  assert.match(sentMessages.at(-1)?.text || '', /cannot automatically read|login wall|Terms of Service/i);

  await processTelegramUpdate(
    { update_id: 1006, message: { chat: { id: authorizedChatId }, text: 'set my phone alarm for 5am' } },
    { fetchImpl: mockTelegramFetch, tokenOverride: 'mock-token', skipRatePace: true }
  );
  assert.match(sentMessages.at(-1)?.text || '', /cannot control|native OS clock alarm|\/ring/i);

  // M2 Shared memory extraction from Telegram conversation -> queryable across channels
  await processTelegramUpdate(
    {
      update_id: 1007,
      message: {
        chat: { id: authorizedChatId },
        text: 'Remember that I want to repay my dad and build dependable backend APIs.',
      },
    },
    {
      fetchImpl: mockTelegramFetch,
      tokenOverride: 'mock-token',
      skipRatePace: true,
      llmImpl: async () => ({ reply: 'Understood — noted in shared mentor memory.' }),
    }
  );
  const memories = await CsMentorMemory.find({ userId: testUser._id }).lean();
  assert.ok(memories.some((m) => m.source === 'telegram' && /dad|repay/i.test(m.fact)));
});
