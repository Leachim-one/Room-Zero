import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.TELEGRAM_DRY_RUN = 'true';

import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { env, assertTelegramSchedulerEnvReady } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { TelegramDelivery } from '../src/models/TelegramDelivery.js';
import { WhyAnchor } from '../src/modules/motivation/WhyAnchor.model.js';
import { MotivationSetting } from '../src/modules/motivation/MotivationSetting.model.js';
import { MotivationLog } from '../src/modules/motivation/MotivationLog.model.js';
import {
  sanitizeMotivationTypography,
  findForbiddenDashes,
} from '../src/modules/motivation/typographySanitizer.js';
import {
  selectMotivationActivity,
  computePendingActivities,
  buildUserPendingActivitySnapshot,
} from '../src/modules/motivation/telegramMotivationSelector.service.js';
import {
  generateUniqueTelegramMotivation,
  computeTrigramOverlap,
  countSentences,
  BANNED_AI_FILLER_PHRASES,
} from '../src/modules/motivation/telegramMotivationGenerator.service.js';
import {
  sendTelegramMotivationForUser,
  runTelegramMotivationSchedulerTick,
  assertMotivationEnvConfigured,
  resetMotivationButtonDebounceForTests,
} from '../src/modules/motivation/telegramMotivation.service.js';
import { markItemDoneForDate } from '../src/services/telegramCoachingScheduler.service.js';

describe('Dashboard Cleanup, Today’s Why Rework & Telegram-Only Motivation Suite', () => {
  const createdUserIds = [];
  let server = null;
  let rootApiUrl = '';

  async function makeUser(tag) {
    const u = await User.create({
      name: `Michael ${tag}`,
      email: `dash_mot_${tag}_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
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

  async function apiCall(token, pathSuffix, { method = 'GET', body } = {}) {
    const res = await fetch(`${rootApiUrl}/api/v1${pathSuffix}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  }

  before(async () => {
    await connectDB();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    rootApiUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    resetMotivationButtonDebounceForTests();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (createdUserIds.length > 0) {
      await Promise.all([
        WhyAnchor.deleteMany({ userId: { $in: createdUserIds } }),
        MotivationSetting.deleteMany({ userId: { $in: createdUserIds } }),
        MotivationLog.deleteMany({ userId: { $in: createdUserIds } }),
        CsNotificationSetting.deleteMany({ userId: { $in: createdUserIds } }),
        TelegramDelivery.deleteMany({ userId: { $in: createdUserIds } }),
        User.deleteMany({ _id: { $in: createdUserIds } }),
      ]);
    }
    await mongoose.disconnect();
  });

  test('D5 Typography Sanitizer strips all forbidden dashes across 500 strings while keeping in-word hyphens', () => {
    const samplePrefixes = [
      'Start today — not later',
      'Focus now – clean reps',
      'CS Track - one commit today',
      'Well-being and day-to-day push-ups -- build strength',
      '5-minute block — protect your 10x100 push-ups standard – step by step',
    ];

    for (let i = 0; i < 500; i += 1) {
      const raw = `${samplePrefixes[i % samplePrefixes.length]} — iteration ${i} – day-to-day -- well-being - push-ups`;
      const cleaned = sanitizeMotivationTypography(raw);
      assert.equal(findForbiddenDashes(cleaned).length, 0, `Forbidden dash survived: ${cleaned}`);
      if (raw.includes('day-to-day')) assert.ok(cleaned.includes('day-to-day'));
      if (raw.includes('push-ups')) assert.ok(cleaned.includes('push-ups'));
      if (raw.includes('well-being')) assert.ok(cleaned.includes('well-being'));
      if (raw.includes('5-minute')) assert.ok(cleaned.includes('5-minute'));
    }
  });

  test('D7 Uniqueness: 300 sequential messages (single-activity CS_TRACK & mixed) have zero duplicate hashes, zero repeated 3-word openings in last 30, <0.40 overlap & zero banned filler', async () => {
    const logsSingle = [];
    const seenHashesSingle = new Set();

    for (let i = 0; i < 300; i += 1) {
      const res = await generateUniqueTelegramMotivation({
        activityType: 'CS_TRACK',
        secondaryPending: i % 2 === 0 ? 'EXERCISE' : 'AI_META',
        timeWindow: ['morning', 'afternoon', 'evening', 'late_evening'][i % 4],
        recent90DayLogs: logsSingle.slice(0, 500),
        userPool: {
          personalWhys: [{ key: 'family', title: 'Family', text: 'Build comfort and stability for home.', privacy: 'normal' }],
          wisdomLines: [],
        },
        useAi: false,
        seedOffset: i,
      });

      assert.equal(seenHashesSingle.has(res.textHash), false, `Duplicate hash at single-activity #${i}`);
      seenHashesSingle.add(res.textHash);

      const recent30 = logsSingle.slice(0, 30);
      assert.equal(
        recent30.some((prev) => prev.opening_key === res.openingKey),
        false,
        `Repeated 3-word opening "${res.openingKey}" at #${i}`
      );
      for (const prev of recent30) {
        const sim = computeTrigramOverlap(res.text, prev.text);
        assert.ok(sim < 0.4, `Trigram overlap ${sim.toFixed(2)} >= 0.40 at #${i}`);
      }

      assert.equal(findForbiddenDashes(res.text).length, 0);
      const sentences = countSentences(res.text);
      assert.ok(sentences >= 2 && sentences <= 4, `Unexpected sentence count ${sentences}: ${res.text}`);
      assert.ok(res.text.length < 450, `Message too long (${res.text.length})`);
      const lower = res.text.toLowerCase();
      for (const filler of BANNED_AI_FILLER_PHRASES) {
        assert.equal(lower.includes(filler), false, `Banned filler "${filler}" in: ${res.text}`);
      }

      logsSingle.unshift({
        text: res.text,
        text_hash: res.textHash,
        opening_key: res.openingKey,
        tone: res.tone,
        opening_style: res.openingStyle,
      });
    }

    // Verify 30 EXERCISE messages include dad's 10x100 push-ups standard roughly ~30% (and never 100%)
    let dadCount = 0;
    const exerciseLogs = [];
    for (let i = 0; i < 30; i += 1) {
      const exRes = await generateUniqueTelegramMotivation({
        activityType: 'EXERCISE',
        recent90DayLogs: exerciseLogs,
        useAi: false,
        seedOffset: i,
      });
      if (/100 push-ups|dad/i.test(exRes.text)) dadCount += 1;
      exerciseLogs.unshift({
        text: exRes.text,
        text_hash: exRes.textHash,
        opening_key: exRes.openingKey,
        tone: exRes.tone,
        opening_style: exRes.openingStyle,
      });
    }
    assert.ok(dadCount >= 4 && dadCount <= 16, `Expected dad standard in ~30% of EXERCISE msgs, got ${dadCount}/30`);
  });

  test('D10 Selection Matrix: Exercise vs Rest Day, CS Track, AI Meta Ads, Igbo, Chess AT_RISK, ALL_DONE, rotation & /done ai_meta', async () => {
    // 1. Training day with undone exercise
    const exPick = selectMotivationActivity({
      pendingSnapshot: { isRestDay: false, workoutDone: false, csDone: false, aiMetaDone: false },
      localHHMM: '09:30',
    });
    assert.equal(exPick.activityType, 'EXERCISE');

    // 2. Rest day (Sunday) skips EXERCISE cleanly
    const restPick = selectMotivationActivity({
      pendingSnapshot: { isRestDay: true, workoutDone: false, csDone: false, aiMetaDone: false },
      localHHMM: '09:30',
    });
    assert.equal(restPick.activityType, 'CS_TRACK');

    // 3. Exercise + CS done, AI Meta Ads pending
    const metaPick = selectMotivationActivity({
      pendingSnapshot: { isRestDay: false, workoutDone: true, csDone: true, aiMetaDone: false, langDone: false },
      localHHMM: '14:30',
    });
    assert.equal(metaPick.activityType, 'AI_META');

    // 4. Exercise + CS + AI Meta done, Igbo pending
    const langPick = selectMotivationActivity({
      pendingSnapshot: { isRestDay: false, workoutDone: true, csDone: true, aiMetaDone: true, langDone: false },
      localHHMM: '16:00',
    });
    assert.equal(langPick.activityType, 'LANGUAGES');

    // 5. Chess ONLY included when AT_RISK or BEHIND
    const noChessList = computePendingActivities({
      isRestDay: true,
      workoutDone: true,
      csDone: true,
      aiMetaDone: true,
      langDone: true,
      chessStatus: 'ON_TRACK',
    });
    assert.deepEqual(noChessList, []);

    const chessPick = selectMotivationActivity({
      pendingSnapshot: {
        isRestDay: true,
        workoutDone: true,
        csDone: true,
        aiMetaDone: true,
        langDone: true,
        chessStatus: 'AT_RISK',
      },
      localHHMM: '18:30',
    });
    assert.equal(chessPick.activityType, 'CHESS');

    // 6. All done -> ALL_DONE
    const donePick = selectMotivationActivity({
      pendingSnapshot: { isRestDay: true, workoutDone: true, csDone: true, aiMetaDone: true, langDone: true, chessStatus: 'ON_TRACK' },
      localHHMM: '21:45',
    });
    assert.equal(donePick.activityType, 'ALL_DONE');
    assert.equal(donePick.timeWindow, 'late_evening');

    // 7. Never same activity 3 clicks in a row when multiple pending
    const rotPick = selectMotivationActivity({
      pendingSnapshot: { isRestDay: false, workoutDone: false, csDone: false, aiMetaDone: false },
      recentActivityTypes: ['EXERCISE', 'EXERCISE'],
      localHHMM: '11:00',
    });
    assert.notEqual(rotPick.activityType, 'EXERCISE');

    // 8. /done ai_meta marks AI Meta Ads done for that date
    const user = await makeUser('done_meta');
    const marked = await markItemDoneForDate(user._id, 'ai_meta', { timezone: 'Africa/Porto-Novo' });
    assert.equal(marked.ok, true);
    assert.equal(marked.item, 'ai_meta');
    const snap = await buildUserPendingActivitySnapshot(user._id, { timezone: 'Africa/Porto-Novo' });
    assert.equal(snap.pendingSnapshot.aiMetaDone, true);
  });

  test('HTTP /why, /send debounce + hourly cap + zero body leak, removed routes 404 & /motivation redirect', async () => {
    const user = await makeUser('http_api');
    const token = makeToken(user._id);
    await CsNotificationSetting.create({
      userId: user._id,
      timezone: 'Africa/Porto-Novo',
      channels: { telegram: { enabled: true, chatId: '111222333' } },
    });

    const whyRes = await apiCall(token, '/motivation/why');
    assert.equal(whyRes.status, 200);
    assert.equal(whyRes.json.data.enabled, true);
    assert.ok(Array.isArray(whyRes.json.data.whys));
    for (const w of whyRes.json.data.whys) {
      assert.equal(findForbiddenDashes(w.text).length, 0);
    }

    // First send succeeds and NEVER exposes generated body in HTTP response
    const send1 = await apiCall(token, '/motivation/send', { method: 'POST', body: { trigger: 'button' } });
    assert.equal(send1.status, 200);
    assert.equal(send1.json.data.ok, true);
    for (const forbidden of ['text', 'body', 'message', 'generatedText', 'inAppBody']) {
      assert.equal(Object.hasOwn(send1.json.data, forbidden), false, `Response leaked ${forbidden}`);
    }

    // Immediate second click hits debounce (429)
    const sendDebounced = await apiCall(token, '/motivation/send', { method: 'POST', body: { trigger: 'button' } });
    assert.equal(sendDebounced.status, 429);

    // Clear debounce + simulate 6 sent button logs in last hour -> 7th hits hourly cap (429)
    resetMotivationButtonDebounceForTests();
    await MotivationLog.updateMany({ userId: user._id }, { $set: { sent_at: new Date(Date.now() - 60000) } });
    for (let i = 0; i < 5; i += 1) {
      await MotivationLog.create({
        userId: user._id,
        activity_type: 'CS_TRACK',
        text: `Sample message ${i}. Next step clean.`,
        text_hash: `cap_hash_${i}_${Date.now()}`,
        opening_key: `sample message ${i}`,
        tone: 'calm',
        opening_style: 'statement',
        trigger: 'button',
        localDate: '2026-12-01',
        sent_at: new Date(Date.now() - 30000),
        status: 'sent',
      });
    }
    const sendCap = await apiCall(token, '/motivation/send', { method: 'POST', body: { trigger: 'button' } });
    assert.equal(sendCap.status, 429);

    // Removed endpoints return 404
    for (const dead of [
      '/motivation/inbox',
      '/motivation/vault',
      '/motivation/wisdom',
      '/motivation/anchors',
      '/motivation/messages',
      '/motivation/preview',
      '/motivation/trigger',
      '/motivation/today',
    ]) {
      const r = await apiCall(token, dead);
      assert.equal(r.status, 404, `Expected 404 for ${dead}, got ${r.status}`);
    }

    // App.jsx redirects /motivation -> / and drops bell
    const appJsx = fs.readFileSync(path.resolve(process.cwd(), 'client/src/App.jsx'), 'utf8');
    assert.match(appJsx, /path="motivation"\s+element=\{<Navigate to="\/" replace \/>\}/);
    assert.equal(appJsx.includes('MotivationAdminPage'), false);
  });

  test('Telegram API failures (401/400/403/429/timeout/5xx) & env validation never leak secrets', async () => {
    const user = await makeUser('tg_errors');
    const chatId = '444555666';
    await CsNotificationSetting.create({
      userId: user._id,
      timezone: 'Africa/Porto-Novo',
      channels: { telegram: { enabled: true, chatId } },
    });

    // Env validation fails cleanly
    assert.throws(
      () => assertTelegramSchedulerEnvReady({ TELEGRAM_SCHEDULER_ENABLED: true, TELEGRAM_BOT_TOKEN: '', DEFAULT_TZ: 'Africa/Porto-Novo' }),
      /TELEGRAM_BOT_TOKEN/
    );
    assert.throws(() => assertMotivationEnvConfigured({ requireChatId: true, chatIdOverride: '' }), /Chat ID/i);

    const prevDry = process.env.TELEGRAM_DRY_RUN;
    process.env.TELEGRAM_DRY_RUN = 'false';
    const fakeSecretToken = '999999:SECRET_BOT_TOKEN_DO_NOT_LEAK';

    try {
      const errorCases = [
        { status: 401, body: { ok: false, description: 'Unauthorized' }, expectedHttp: 502 },
        { status: 400, body: { ok: false, description: 'Bad Request: chat not found' }, expectedHttp: 400 },
        { status: 403, body: { ok: false, description: 'Forbidden: bot was blocked by the user' }, expectedHttp: 403 },
        { status: 429, body: { ok: false, description: 'Too Many Requests', parameters: { retry_after: 12 } }, expectedHttp: 429 },
        { status: 503, body: { ok: false, description: 'Service Unavailable' }, expectedHttp: 502 },
      ];

      for (const ec of errorCases) {
        resetMotivationButtonDebounceForTests();
        const mockFetch = async () => ({
          ok: false,
          status: ec.status,
          json: async () => ec.body,
        });
        await assert.rejects(
          () =>
            sendTelegramMotivationForUser({
              userId: user._id,
              trigger: 'button',
              fetchImpl: mockFetch,
              skipRatePace: true,
              tokenOverride: fakeSecretToken,
            }),
          (err) => {
            assert.equal(err.statusCode, ec.expectedHttp, `Expected HTTP ${ec.expectedHttp}, got ${err.statusCode}`);
            assert.equal(String(err.message).includes(fakeSecretToken), false, 'Token leaked in error message!');
            return true;
          }
        );
      }

      // Network timeout abort
      resetMotivationButtonDebounceForTests();
      await assert.rejects(
        () =>
          sendTelegramMotivationForUser({
            userId: user._id,
            trigger: 'button',
            fetchImpl: async () => {
              const e = new Error('The operation was aborted');
              e.name = 'AbortError';
              throw e;
            },
            skipRatePace: true,
            tokenOverride: fakeSecretToken,
          }),
        (err) => {
          assert.equal(err.statusCode, 504);
          assert.equal(String(err.message).includes(fakeSecretToken), false);
          return true;
        }
      );

      // Verify DB failed logs never contain secret token
      const failedLogs = await MotivationLog.find({ userId: user._id, status: 'failed' }).lean();
      assert.ok(failedLogs.length >= 6);
      assert.equal(JSON.stringify(failedLogs).includes(fakeSecretToken), false);
    } finally {
      process.env.TELEGRAM_DRY_RUN = prevDry;
    }
  });

  test('Scheduler (Africa/Porto-Novo): respects disable flag, quiet hours 23:00-06:00 (incl 00:30 rollover), 09:30/14:30/18:30 slots & 45m training spacing', async () => {
    const user = await makeUser('sched_user');
    await CsNotificationSetting.create({
      userId: user._id,
      timezone: 'Africa/Porto-Novo',
      channels: { telegram: { enabled: true, chatId: '777888999' } },
    });

    // 1. Disabled by default
    const offRes = await runTelegramMotivationSchedulerTick({
      now: new Date('2026-12-01T08:30:00Z'), // 09:30 Porto-Novo
      forceScheduleEnabled: false,
    });
    assert.equal(offRes.skippedReason, 'schedule_disabled');

    // 2. Quiet hours: 23:30 Porto-Novo (= 22:30Z) and 00:30 rollover (= 23:30Z prev day)
    for (const utcIso of ['2026-12-01T22:30:00Z', '2026-12-01T23:30:00Z']) {
      const qRes = await runTelegramMotivationSchedulerTick({
        now: new Date(utcIso),
        forceScheduleEnabled: true,
      });
      assert.equal(qRes.skippedReason, 'quiet_hours', `Expected quiet_hours at ${utcIso}`);
    }

    // 3. 45-min training nudge spacing check at 09:30 Porto-Novo (= 08:30Z)
    await TelegramDelivery.create({
      userId: user._id,
      type: 'TRAINING_NUDGE_1',
      localDate: '2026-12-01',
      channel: 'telegram',
      chatId: '777888999',
      idempotencyKey: `sched_test_${Date.now()}`,
      status: 'sent',
      isDryRun: false,
      sentAt: new Date('2026-12-01T08:15:00Z'), // 15m before 08:30Z
      messageHash: `tr_${Date.now()}`,
      payloadPreview: 'Training nudge',
    });

    const spacedRes = await runTelegramMotivationSchedulerTick({
      now: new Date('2026-12-01T08:30:00Z'),
      forceScheduleEnabled: true,
      skipRatePace: true,
    });
    assert.equal(
      spacedRes.details.find((d) => d.userId === String(user._id))?.status,
      'skipped_45m_training_spacing'
    );

    // Move training nudge > 45m away -> slot 09:30 fires cleanly and won't double-send
    await TelegramDelivery.deleteMany({ userId: user._id });
    const fired1 = await runTelegramMotivationSchedulerTick({
      now: new Date('2026-12-01T08:35:00Z'), // 09:35 Porto-Novo (inside 09:30 window)
      forceScheduleEnabled: true,
      skipRatePace: true,
    });
    assert.equal(fired1.dueSlot, '09:30');
    assert.equal(fired1.details.find((d) => d.userId === String(user._id))?.status, 'sent');

    const dupCheck = await runTelegramMotivationSchedulerTick({
      now: new Date('2026-12-01T08:40:00Z'),
      forceScheduleEnabled: true,
      skipRatePace: true,
    });
    assert.equal(dupCheck.details.find((d) => d.userId === String(user._id))?.status, 'skipped_slot_or_cap');
  });
});
