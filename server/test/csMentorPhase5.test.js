import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { CsNotificationLog } from '../src/models/CsNotificationLog.js';
import { CsDailySchedule } from '../src/models/CsDailySchedule.js';
import {
  isWithinQuietHours,
  isWhatsappFreeformWindowOpen,
  composePersonalizedLockInMessage,
  getWhatsappAndTelegramSetupGuide,
  dispatchThroughProviders,
  updateNotificationSettings,
  recordWhatsappInboundReply,
  markNotificationRead,
  runScheduledNotificationSweep,
} from '../src/services/csNotifications.service.js';
import { toLocalDateString, toLocalTimeString } from '../src/services/progressEvents.service.js';

describe('CS-P5: Lock-In Notifications Engine & Provider Abstraction', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    testUser = await User.create({
      name: 'CS P5 Tester',
      email: `tg16_p5_unit_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
  });

  after(async () => {
    if (testUser?._id) {
      await Promise.all([
        CsNotificationSetting.deleteMany({ userId: testUser._id }),
        CsNotificationLog.deleteMany({ userId: testUser._id }),
        CsDailySchedule.deleteMany({ userId: testUser._id }),
        CsMentorProfile.deleteMany({ userId: testUser._id }),
        User.deleteOne({ _id: testUser._id }),
      ]);
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('CS-P5-01: Quiet hours wrap-around, WhatsApp 24h window check, personalization & Telegram/WA setup guide', () => {
    // Overnight quiet hours 23:00 -> 06:30
    assert.equal(isWithinQuietHours('23:30', '23:00', '06:30'), true);
    assert.equal(isWithinQuietHours('02:15', '23:00', '06:30'), true);
    assert.equal(isWithinQuietHours('08:30', '23:00', '06:30'), false);
    assert.equal(isWithinQuietHours('14:00', '13:00', '15:00'), true);
    assert.equal(isWithinQuietHours('16:00', '13:00', '15:00'), false);

    // 24h WhatsApp customer-service window
    const now = new Date('2026-11-18T12:00:00.000Z');
    const within = isWhatsappFreeformWindowOpen(new Date('2026-11-18T06:00:00.000Z'), now);
    assert.equal(within.open, true);
    assert.equal(within.hoursRemaining, 18);

    const expired = isWhatsappFreeformWindowOpen(new Date('2026-11-17T08:00:00.000Z'), now);
    assert.equal(expired.open, false);

    // Personalized Lock-In message quotes tasks, streak, Wealth Ladder & verbatim "Why"
    const msg = composePersonalizedLockInMessage({
      profile: {
        preferredName: 'Tunde',
        wealthLadder: {
          currentRungLabel: 'Rung 0: Foundation',
          nextRungLabel: 'Rung 1: First Online Naira',
        },
      },
      curriculumState: {
        quota: { topicsDoneToday: 1, dailyQuota: 2, csStreak: 2 },
        todaysMission: {
          topics: [{ text: 'Async/Await Error Handling' }],
          nextRequirement: { projectName: 'Paystack Webhook Demo' },
        },
      },
      activeQuests: [{ title: 'Send 3 Specific Outreach Messages' }],
      triggerType: 'daily_lockin',
      quoteWhy: true,
    });
    assert.match(msg.title, /Tunde/);
    assert.match(msg.body, /Async\/Await Error Handling/);
    assert.match(msg.body, /Paystack Webhook Demo/);
    assert.match(msg.body, /Streak: 2\/3 days/);
    assert.match(msg.body, /Rung 1: First Online Naira/);
    assert.match(msg.body, /Your Why \(2B\.A\): "I am aiming extremely high/i);

    const guide = getWhatsappAndTelegramSetupGuide();
    assert.match(guide.honestRecommendation, /Telegram/i);
    assert.ok(guide.guides.telegram.steps.length >= 4);
    assert.ok(guide.guides.whatsappMetaCloud.rulesNote.includes('24 hours'));
  });

  test('CS-P5-02: Provider Dispatcher honors Quiet Hours vs Bypass, switches WA template mode, and Cron Sweep dispatches', async () => {
    const saved = await updateNotificationSettings(
      testUser._id,
      {
        timezone: 'Africa/Lagos',
        channels: {
          inApp: { enabled: true },
          email: { enabled: true, address: 'builder@example.com' },
          telegram: { enabled: true, chatId: '987654321' },
          whatsapp: {
            enabled: true,
            provider: 'meta_cloud',
            phoneNumber: '+2348000000000',
            templateName: 'roomzero_lockin_reminder',
          },
        },
        schedule: {
          quietHoursStart: '00:00',
          quietHoursEnd: '23:59', // All day quiet for first test assertion
        },
      },
      testUser
    );

    const calls = [];
    const mockTransports = {
      sendEmail: async (p) => calls.push({ ch: 'email', ...p }),
      sendTelegram: async (p) => calls.push({ ch: 'telegram', ...p }),
      sendWhatsapp: async (p) => calls.push({ ch: 'whatsapp', ...p }),
    };

    const settingDoc = await CsNotificationSetting.findOne({ userId: testUser._id });
    const today = toLocalDateString(new Date(), 'Africa/Lagos');

    // 1. Quiet hours skips external pings while logging inApp cleanly
    const quietRes = await dispatchThroughProviders({
      userId: testUser._id,
      setting: settingDoc,
      localDate: today,
      triggerType: 'daily_lockin',
      messagePayload: { title: 'Test Quiet', body: 'Should skip external', whyQuoteIncluded: false },
      bypassQuietHours: false,
      transports: mockTransports,
    });
    assert.equal(calls.length, 0);
    assert.equal(quietRes.results.find((r) => r.channel === 'email').status, 'skipped_quiet_hours');

    // 2. Bypass quiet hours outside 24h WhatsApp window -> sends WA in template mode
    const bypassRes = await dispatchThroughProviders({
      userId: testUser._id,
      setting: settingDoc,
      localDate: today,
      triggerType: 'test',
      messagePayload: { title: 'Test Active', body: 'Lock in now', whyQuoteIncluded: true },
      bypassQuietHours: true,
      transports: mockTransports,
    });
    assert.equal(calls.length, 3);
    assert.equal(calls.find((c) => c.ch === 'whatsapp').mode, 'template');
    assert.equal(bypassRes.results.find((r) => r.channel === 'telegram').status, 'sent');

    // 3. Record WhatsApp inbound reply -> opens 24h free-form window
    const ack = await recordWhatsappInboundReply(testUser._id);
    assert.equal(ack.whatsappWindow.open, true);

    const refreshedDoc = await CsNotificationSetting.findOne({ userId: testUser._id });
    calls.length = 0;
    await dispatchThroughProviders({
      userId: testUser._id,
      setting: refreshedDoc,
      localDate: today,
      triggerType: 'test',
      messagePayload: { title: 'Window Open', body: 'Free-form text allowed', whyQuoteIncluded: false },
      bypassQuietHours: true,
      transports: mockTransports,
    });
    assert.equal(calls.find((c) => c.ch === 'whatsapp').mode, 'text');

    // 4. Mark log read
    const readRes = await markNotificationRead(testUser._id, bypassRes.log._id);
    assert.ok(readRes.log.readAt);

    // 5. Cron sweep fires overdue block nudge (when outside quiet hours)
    const nowTime = toLocalTimeString(new Date(), 'Africa/Lagos');
    await updateNotificationSettings(testUser._id, {
      schedule: { quietHoursStart: '04:00', quietHoursEnd: '04:05', dailyReminderTimes: [nowTime] },
    });
    const sweep = await runScheduledNotificationSweep(testUser._id);
    assert.ok(sweep.sweptCount >= 1);
  });
});
