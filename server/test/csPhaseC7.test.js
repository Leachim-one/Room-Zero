import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import { User } from '../src/models/User.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { CsNotificationLog } from '../src/models/CsNotificationLog.js';
import { CsNudge } from '../src/models/CsNudge.js';
import { CsMentorMessage } from '../src/models/CsMentorMessage.js';
import { CsStageProgress } from '../src/models/CsStageProgress.js';
import { CsRevisionTask } from '../src/models/CsRevisionTask.js';
import { CsActiveTimer } from '../src/models/CsActiveTimer.js';
import { CsDayLedger } from '../src/models/CsDayLedger.js';
import { getCsShellBootstrap } from '../src/services/csMentorChat.service.js';
import {
  getWebPushCapabilityReport,
  composeContextAwareNudge,
  deliverProactiveNudge,
  deliverDueScheduledNudgesForUser,
  runProactiveNudgeSweep,
  handleNudgeUserAction,
} from '../src/services/csProactiveNudges.service.js';

describe('CS-C7: Proactive Nudges, Scheduler, Controls & Web Push Capabilities', () => {
  const createdUserIds = [];
  let server = null;
  let rootApiUrl = '';
  let csBaseUrl = '';

  async function makeUser(tag) {
    const u = await User.create({
      name: `C7 ${tag}`,
      email: `cs_c7_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    createdUserIds.push(u._id);
    return u;
  }

  function makeToken(userId) {
    return jwt.sign({ userId: String(userId) }, env.JWT_SECRET, { expiresIn: '2h' });
  }

  async function apiJson(token, method, path, body = null, base = csBaseUrl) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
    return { status: res.status, data: parsed };
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    rootApiUrl = `http://127.0.0.1:${addr.port}/api/v1`;
    csBaseUrl = `${rootApiUrl}/cs-mentor`;
  });

  after(async () => {
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.cs.reset(uid);
      await User.deleteOne({ _id: uid });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('C7-01: Context-aware composition covers all nudge types & reports honest Web Push / alarm limits', async () => {
    const cap = getWebPushCapabilityReport();
    assert.equal(cap.requiresHttpsInProduction, true);
    assert.match(cap.iosPwaRequirement, /Add to Home Screen/i);
    assert.match(cap.alarmHonestyNote, /OS Alarm Clock/i);

    const user = await makeUser('context');
    const awakeNow = {
      utcIso: '2026-11-20T13:00:00.000Z',
      epochMs: Date.parse('2026-11-20T13:00:00.000Z'),
      timezone: 'Africa/Lagos',
      localDate: '2026-11-20',
      localTimeHHMM: '14:00',
    };

    const dailyNudge = await composeContextAwareNudge({
      userId: user._id,
      nudgeType: 'daily_plan',
      nowObj: awakeNow,
    });
    assert.equal(dailyNudge.nudgeType, 'daily_plan');
    assert.equal(dailyNudge.ctaAction?.type, 'start_timer');
    assert.match(dailyNudge.messageText, /Variables|Stage 1|CS/i);

    await CsRevisionTask.create({
      userId: user._id,
      stageId: 's1_js_vars',
      conceptId: 'const_let',
      title: 'Const vs Let Scope',
      microLesson: 'Use const by default and let when reassigning.',
      practicePrompt: 'Rewrite var x = 1 with let/const.',
      status: 'pending',
    });

    const revNudge = await composeContextAwareNudge({
      userId: user._id,
      nudgeType: 'revision_due',
      nowObj: awakeNow,
    });
    assert.equal(revNudge.nudgeType, 'revision_due');
    assert.equal(revNudge.ctaAction?.type, 'open_revisions');
    assert.match(revNudge.messageText, /Const vs Let Scope/i);

    await CsActiveTimer.create({
      userId: user._id,
      status: 'paused',
      mode: 'learning',
      stageId: 's1_js_vars',
      label: 'Paused Loops Session',
      startedAt: new Date(awakeNow.epochMs - 1200000),
      pausedAt: new Date(awakeNow.epochMs - 300000),
      targetDurationSec: 1500,
    });

    const timerNudge = await composeContextAwareNudge({
      userId: user._id,
      nudgeType: 'timer_checkin',
      nowObj: awakeNow,
    });
    assert.equal(timerNudge.nudgeType, 'timer_checkin');
    assert.match(timerNudge.messageText, /Paused Loops Session/i);

    await CsStageProgress.updateOne(
      { userId: user._id, stageId: 's1_js_vars' },
      { $set: { startedLocalDate: '2026-11-10', plannedDays: 4 } }
    );
    const overdueNudge = await composeContextAwareNudge({
      userId: user._id,
      nudgeType: 'stage_overdue',
      nowObj: awakeNow,
    });
    assert.equal(overdueNudge.nudgeType, 'stage_overdue');
    assert.match(overdueNudge.messageText, /past its/i);

    await CsDayLedger.create({
      userId: user._id,
      date: '2026-11-16',
      secondsLearned: 1800,
    });
    const streakNudge = await composeContextAwareNudge({
      userId: user._id,
      nudgeType: 'streak_support',
      nowObj: awakeNow,
    });
    assert.equal(streakNudge.nudgeType, 'streak_support');
    assert.match(streakNudge.messageText, /4 days/i);

    const customNudge = await composeContextAwareNudge({
      userId: user._id,
      nudgeType: 'custom_reminder',
      nowObj: awakeNow,
      triggerReason: 'Finish evening loop drill',
    });
    assert.equal(customNudge.nudgeType, 'custom_reminder');
    assert.match(customNudge.messageText, /Finish evening loop drill/i);
  });

  test('C7-02: Sleeping Hours & timezone gate suppresses night nudges and delivers awake nudges', async () => {
    const user = await makeUser('sleeping');
    const token = makeToken(user._id);

    const prefRes = await apiJson(token, 'PATCH', '/preferences', {
      timezone: 'Africa/Lagos',
      sleepingHoursStart: '22:00',
      sleepingHoursEnd: '06:30',
      dailyCap: 3,
    });
    assert.equal(prefRes.status, 200);

    // 22:30Z is 23:30 Africa/Lagos (inside 22:00-06:30 sleeping hours)
    const nightRes = await deliverProactiveNudge({
      userId: user._id,
      user,
      nudgeType: 'daily_plan',
      explicitNow: '2026-11-20T22:30:00.000Z',
    });
    assert.equal(nightRes.delivered, false);
    assert.equal(nightRes.skipped, true);
    assert.equal(nightRes.skipStatus, 'skipped_sleeping');

    const msgCountAfterSleep = await CsMentorMessage.countDocuments({ userId: user._id });
    assert.equal(msgCountAfterSleep, 0);

    // 13:00Z is 14:00 Africa/Lagos (awake)
    const dayRes = await deliverProactiveNudge({
      userId: user._id,
      user,
      nudgeType: 'daily_plan',
      explicitNow: '2026-11-20T13:00:00.000Z',
    });
    assert.equal(dayRes.delivered, true);
    assert.equal(dayRes.nudge.status, 'delivered');
    assert.ok(dayRes.chatMessage?._id);
    assert.equal(dayRes.chatMessage.cards?.[0]?.type, 'nudge');
  });

  test('C7-03: Preferences persist dailyCap, perTypeToggles & mute window and gates enforce them strictly', async () => {
    const user = await makeUser('controls');
    const token = makeToken(user._id);
    const futureMuteIso = new Date(Date.now() + 2 * 3600000).toISOString();

    const patchRes = await apiJson(token, 'PATCH', '/preferences', {
      dailyCap: 1,
      mutedUntil: futureMuteIso,
      dailyReminderTimes: ['09:00', '18:30'],
      perTypeToggles: {
        daily_plan: true,
        stage_overdue: true,
        revision_due: false,
        timer_checkin: true,
        streak_support: false,
      },
    });
    assert.equal(patchRes.status, 200);

    const savedSetting = await CsNotificationSetting.findOne({ userId: user._id }).lean();
    assert.equal(savedSetting.schedule.dailyCap, 1);
    assert.equal(savedSetting.schedule.perTypeToggles.revision_due, false);
    assert.equal(savedSetting.schedule.perTypeToggles.streak_support, false);
    assert.deepEqual(savedSetting.schedule.dailyReminderTimes, ['09:00', '18:30']);
    assert.ok(savedSetting.schedule.mutedUntil);

    const awakeTime = '2026-11-20T13:00:00.000Z';

    // Disabled type blocked
    const disabledRes = await deliverProactiveNudge({
      userId: user._id,
      user,
      nudgeType: 'revision_due',
      explicitNow: awakeTime,
    });
    assert.equal(disabledRes.delivered, false);
    assert.equal(disabledRes.skipStatus, 'skipped_disabled');

    // Enabled type blocked while muted
    const mutedRes = await deliverProactiveNudge({
      userId: user._id,
      user,
      nudgeType: 'daily_plan',
      explicitNow: awakeTime,
    });
    assert.equal(mutedRes.delivered, false);
    assert.equal(mutedRes.skipStatus, 'skipped_muted');

    // Unmute, then test dailyCap = 1
    await apiJson(token, 'PATCH', '/preferences', { mutedUntil: null });
    const firstOk = await deliverProactiveNudge({
      userId: user._id,
      user,
      nudgeType: 'daily_plan',
      explicitNow: awakeTime,
    });
    assert.equal(firstOk.delivered, true);

    const capBlocked = await deliverProactiveNudge({
      userId: user._id,
      user,
      nudgeType: 'timer_checkin',
      explicitNow: awakeTime,
    });
    assert.equal(capBlocked.delivered, false);
    assert.equal(capBlocked.skipStatus, 'skipped_cap');
  });

  test('C7-04: Bootstrap emits zero stray nudges; Snooze wakeup, Mute, Act & Read-All sync unread count cleanly', async () => {
    const user = await makeUser('actions');
    const token = makeToken(user._id);

    // Brand new user bootstrap must never auto-emit proactive nudges
    const bootFresh = await getCsShellBootstrap(user._id, user);
    assert.equal(bootFresh.unreadNudgeCount, 0);
    assert.equal(bootFresh.nudges.length, 0);
    assert.ok(bootFresh.webPushStatus);

    // Deliver one nudge outside sleeping hours (10:00 Lagos = 09:00Z)
    const delivered = await deliverProactiveNudge({
      userId: user._id,
      user,
      nudgeType: 'daily_plan',
      explicitNow: '2026-11-20T09:00:00.000Z',
    });
    assert.equal(delivered.delivered, true);
    const nudgeId = String(delivered.nudge._id);

    const bootWithUnread = await getCsShellBootstrap(user._id, user);
    assert.equal(bootWithUnread.unreadNudgeCount, 1);

    // Snooze 1h
    const snoozeRes = await apiJson(token, 'POST', `/nudges/${nudgeId}/action`, {
      action: 'snooze',
      snoozeHours: 1,
    });
    assert.equal(snoozeRes.status, 200);
    assert.equal(snoozeRes.data.data.nudge.status, 'snoozed');
    assert.equal(snoozeRes.data.data.unreadNudgeCount, 0);

    // Force snoozedUntil into past of simulated clock & wake it up
    await CsNudge.updateOne(
      { _id: nudgeId },
      { $set: { snoozedUntil: new Date('2026-11-20T10:30:00.000Z') } }
    );
    const wakeRes = await deliverDueScheduledNudgesForUser(user._id, user, {
      explicitNow: '2026-11-20T11:00:00.000Z',
    });
    assert.equal(wakeRes.deliveredCount, 1);

    const inboxAfterWake = await apiJson(token, 'GET', '/nudges');
    assert.equal(inboxAfterWake.status, 200);
    assert.equal(inboxAfterWake.data.data.unreadNudgeCount, 1);

    // Read-all clears unread count cleanly
    const readAllRes = await apiJson(token, 'POST', '/nudges/read-all', {});
    assert.equal(readAllRes.status, 200);
    assert.equal(readAllRes.data.data.unreadNudgeCount, 0);

    // Mute 24h via card action sets setting.schedule.mutedUntil
    const muteRes = await apiJson(token, 'POST', `/nudges/${nudgeId}/action`, {
      action: 'mute',
      muteHours: 24,
    });
    assert.equal(muteRes.status, 200);
    assert.ok(muteRes.data.data.mutedUntil);

    const updatedSetting = await CsNotificationSetting.findOne({ userId: user._id }).lean();
    assert.ok(new Date(updatedSetting.schedule.mutedUntil).getTime() > Date.now());
  });

  test('C7-05: Scheduler sweep slot idempotency, account export includes nudges & reset deletes cleanly', async () => {
    const user = await makeUser('sweep');
    const token = makeToken(user._id);

    await getCsShellBootstrap(user._id, user);
    await apiJson(token, 'PATCH', '/preferences', {
      timezone: 'Africa/Lagos',
      dailyReminderTimes: ['14:00'],
      sleepingHoursStart: '22:00',
      sleepingHoursEnd: '06:30',
      dailyCap: 3,
    });

    // 14:02 Lagos = 13:02Z
    const sweep1 = await runProactiveNudgeSweep({
      userId: user._id,
      nowDate: '2026-11-20T13:02:00.000Z',
    });
    assert.equal(sweep1.scheduledDelivered, 1);

    // Repeat inside same window -> idempotent, 0 duplicates
    const sweep2 = await runProactiveNudgeSweep({
      userId: user._id,
      nowDate: '2026-11-20T13:05:00.000Z',
    });
    assert.equal(sweep2.scheduledDelivered, 0);

    const exportRes = await apiJson(token, 'GET', '/account/export', null, rootApiUrl);
    assert.equal(exportRes.status, 200);
    assert.equal(exportRes.data.data.schemaVersion, '1.0');
    assert.ok(Array.isArray(exportRes.data.data.csMentor.nudges));
    assert.ok(exportRes.data.data.csMentor.nudges.length >= 1);

    const modReset = await MODULE_REGISTRY.cs.reset(user._id);
    assert.ok(modReset);
    const [remainingNudges, remainingSettings, remainingLogs] = await Promise.all([
      CsNudge.countDocuments({ userId: user._id }),
      CsNotificationSetting.countDocuments({ userId: user._id }),
      CsNotificationLog.countDocuments({ userId: user._id }),
    ]);
    assert.equal(remainingNudges, 0);
    assert.equal(remainingSettings, 0);
    assert.equal(remainingLogs, 0);
  });
});
