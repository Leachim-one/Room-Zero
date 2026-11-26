import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { MODULE_REGISTRY, resetUserAccountScope } from '../src/config/modules.js';
import { User } from '../src/models/User.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { CalendarEvent } from '../src/models/CalendarEvent.js';
import { CalendarReminder } from '../src/models/CalendarReminder.js';
import { CalendarSubscription } from '../src/models/CalendarSubscription.js';
import { BodyweightProgram } from '../src/models/BodyweightProgram.js';
import { WorkoutSession } from '../src/models/WorkoutSession.js';
import { WellbeingLog } from '../src/models/WellbeingLog.js';
import { resetTelegramServiceState } from '../src/services/telegram.service.js';
import {
  computeEasterSunday,
  getCatholicObservancesForYear,
  getMuslimObservancesForYear,
  getSubscribedObservancesInRange,
  isNoveltyObservance,
  addDaysToDateKey,
} from '../src/services/calendarObservances.service.js';
import {
  computeReminderTriggerDate,
  formatLeadLabel,
  createCalendarEventForUser,
  processDueCalendarReminders,
  parseNaturalLanguageEvent,
} from '../src/services/calendar.service.js';
import {
  detectMissedExercises,
  buildWorkoutPrescriptionMessage,
  sendBodyForgeWorkoutBrief,
  sendBodyForgePostWorkoutDebrief,
  runBodyForgeTelegramSweep,
} from '../src/services/bodyForgeTelegram.service.js';
import {
  processTelegramUpdate,
  resetTelegramBotStateForTests,
} from '../src/services/telegramBot.service.js';

describe('Phase Q5 (R10 + R7): Calendar Reminders, Observances & Body Forge Telegram', () => {
  const createdUserIds = [];
  let server = null;
  let apiUrl = '';

  async function makeUser(tag, chatId = '9997312951') {
    const u = await User.create({
      name: `Q5 ${tag}`,
      email: `q5_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    createdUserIds.push(u._id);
    if (chatId) {
      await CsNotificationSetting.deleteMany({ 'channels.telegram.chatId': String(chatId) });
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
            ringMode: { enabled: true, intervalMinutes: 2, maxRings: 4 },
            encouragement: { enabled: true, dailyCap: 2, persona: 'mentor' },
            bodyForgeSchedule: {
              morningTime: '07:30',
              eveningCheckTime: '19:30',
              postWorkoutDebrief: true,
            },
          },
        },
        schedule: {
          quietHoursStart: '22:00',
          quietHoursEnd: '06:30',
          dailyCap: 6,
        },
      });
    }
    const token = jwt.sign({ userId: u._id }, env.JWT_SECRET, { expiresIn: '2h' });
    return { user: u, token };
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
          result: method === 'sendMessage' ? { message_id: 900 + calls.length } : true,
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
    apiUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  });

  afterEach(() => {
    resetTelegramServiceState();
    resetTelegramBotStateForTests();
  });

  after(async () => {
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.calendar.reset(uid).catch(() => {});
      await MODULE_REGISTRY.cs.reset(uid).catch(() => {});
      await BodyweightProgram.deleteMany({ userId: uid }).catch(() => {});
      await WorkoutSession.deleteMany({ userId: uid }).catch(() => {});
      await WellbeingLog.deleteMany({ userId: uid }).catch(() => {});
      await User.deleteOne({ _id: uid }).catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  test('Computus Easter accuracy, CBCN 4 Holy Days, Muslim festivals & strict novelty exclusion', () => {
    assert.equal(computeEasterSunday(2025).dateKey, '2025-04-20');
    assert.equal(computeEasterSunday(2026).dateKey, '2026-04-05');
    assert.equal(computeEasterSunday(2027).dateKey, '2027-03-28');
    assert.equal(computeEasterSunday(2028).dateKey, '2028-04-16');

    const catholic2026 = getCatholicObservancesForYear(2026);
    const cbcnObligations = catholic2026.filter((c) => c.group === 'cbcn_holy_day' && c.isObligation);
    assert.equal(cbcnObligations.length, 4);
    assert.equal(
      cbcnObligations.find((o) => o.observanceKey === 'cbcn_ascension')?.date,
      '2026-05-14'
    );
    assert.equal(
      catholic2026.find((o) => o.observanceKey === 'catholic_ash_wednesday')?.date,
      '2026-02-18'
    );
    assert.equal(
      catholic2026.find((o) => o.observanceKey === 'catholic_pentecost')?.date,
      '2026-05-24'
    );

    const muslim2026 = getMuslimObservancesForYear(2026);
    assert.ok(muslim2026.some((m) => m.observanceKey === 'muslim_eid_fitr'));
    assert.ok(muslim2026.some((m) => m.observanceKey === 'muslim_eid_adha'));
    assert.ok(muslim2026.some((m) => m.observanceKey === 'muslim_ramadan_start'));

    assert.equal(isNoveltyObservance('National Dog Day'), true);
    assert.equal(isNoveltyObservance('International Cat Day'), true);
    assert.equal(isNoveltyObservance('Pizza Day'), true);
    assert.equal(isNoveltyObservance('Christmas Day'), false);
    assert.equal(isNoveltyObservance('Eid al-Fitr'), false);

    const subbed = getSubscribedObservancesInRange({
      fromKey: '2026-01-01',
      toKey: '2026-12-31',
      subscription: { cbcnHolyDays: true, catholicMajorFeasts: false, muslimFestivals: true },
    });
    assert.equal(subbed.some((x) => isNoveltyObservance(x.title)), false);
    assert.ok(subbed.some((x) => x.observanceKey === 'cbcn_christmas'));
    assert.equal(subbed.some((x) => x.observanceKey === 'catholic_ash_wednesday'), false);
  });

  test('Reminder lead math clamps month boundaries & scheduler delivers [Calendar] + Ring Mode idempotently', async () => {
    // 2026-03-31 minus 1 month clamps cleanly to 2026-02-28 (non-leap) and 2028-02-29 (leap)
    const marNonLeap = computeReminderTriggerDate({
      eventDate: '2026-03-31',
      eventTime: '09:00',
      timezone: 'Africa/Lagos',
      unit: 'months',
      value: 1,
    });
    assert.equal(marNonLeap.toISOString(), '2026-02-28T08:00:00.000Z'); // 09:00 Africa/Lagos (UTC+1)

    const marLeap = computeReminderTriggerDate({
      eventDate: '2028-03-31',
      eventTime: '09:00',
      timezone: 'Africa/Lagos',
      unit: 'months',
      value: 1,
    });
    assert.equal(marLeap.toISOString(), '2028-02-29T08:00:00.000Z');

    assert.equal(formatLeadLabel('days', 1), '1 day before');
    assert.equal(formatLeadLabel('weeks', 2), '2 weeks before');
    assert.equal(formatLeadLabel('months', 3), '3 months before');
    assert.equal(formatLeadLabel('hours', 4), '4 hours before');

    const { user, token } = await makeUser('cal_api', '711222333');
    const mock = makeMockFetchRecorder();

    const evDate = addDaysToDateKey(new Date().toISOString().slice(0, 10), 2);
    const prevDate = addDaysToDateKey(evDate, -1);

    // API CRUD lifecycle
    const createRes = await fetch(`${apiUrl}/calendar/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: 'Nigerian Passport Expiry',
        category: 'document_expiry',
        date: evDate,
        time: '14:00',
        allDay: false,
        reminders: [
          { unit: 'days', value: 1, channel: 'both', ringMode: false },
          { unit: 'hours', value: 2, channel: 'both', ringMode: true },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = await createRes.json();
    const evId = createdJson.data.event.id;

    // Trigger catch-up 30m after the 1-day-before reminder (14:00 Lagos -> 13:00 UTC), before the 2h-before reminder on evDate
    const sweep1 = await processDueCalendarReminders({
      userId: user._id,
      now: new Date(`${prevDate}T13:30:00.000Z`),
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken',
      skipRatePace: true,
    });
    assert.ok(sweep1.sentCount >= 1);
    assert.ok(mock.calls.some((c) => /\[Calendar\].*Passport Expiry/i.test(c.body.text)));

    // Second sweep at same time is strictly idempotent (zero duplicate sends for this event)
    const countBefore = mock.calls.length;
    await processDueCalendarReminders({
      userId: user._id,
      now: new Date(`${prevDate}T13:35:00.000Z`),
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken',
      skipRatePace: true,
    });
    assert.equal(mock.calls.length, countBefore);

    // Calendar reset scope cleans up events & reminders
    const resetRes = await resetUserAccountScope({ userId: user._id, scope: 'calendar' });
    assert.equal(resetRes.scope, 'calendar');
    assert.equal(await CalendarEvent.countDocuments({ userId: user._id }), 0);
    assert.equal(await CalendarReminder.countDocuments({ userId: user._id }), 0);
    assert.ok(evId);
  });

  test('Telegram NL calendar event flow creates pending confirmation card & saves on inline confirmation', async () => {
    const { user } = await makeUser('nl_cal', '711333444');
    const mock = makeMockFetchRecorder();

    const parsed = await parseNaturalLanguageEvent('Remind me Nigerian Visa renewal on 2027-05-15 at 10am', {
      timezone: 'Africa/Lagos',
    });
    assert.equal(parsed.date, '2027-05-15');
    assert.equal(parsed.time, '10:00');
    assert.equal(parsed.category, 'document_expiry');

    // Step 1: User sends NL message to bot
    const msgRes = await processTelegramUpdate(
      {
        update_id: 9501,
        message: { chat: { id: 711333444 }, text: 'Remind me Emeka birthday on 2027-02-14' },
      },
      { fetchImpl: mock.fetchImpl, tokenOverride: '999:MockToken', skipRatePace: true }
    );
    assert.equal(msgRes.authorized, true);
    const confirmMsg = mock.calls.find((c) => c.method === 'sendMessage');
    assert.match(confirmMsg.body.text, /\[Calendar\] Confirm Calendar Event/);
    const confirmCbData = confirmMsg.body.reply_markup.inline_keyboard[0][0].callback_data;
    assert.ok(confirmCbData.startsWith('cal:confirm:'));

    // Event is NOT yet saved before confirmation
    assert.equal(await CalendarEvent.countDocuments({ userId: user._id }), 0);

    // Step 2: User clicks Confirm button
    const cbRes = await processTelegramUpdate(
      {
        update_id: 9502,
        callback_query: {
          id: 'cb_cal_save',
          data: confirmCbData,
          message: { chat: { id: 711333444 } },
        },
      },
      { fetchImpl: mock.fetchImpl, tokenOverride: '999:MockToken', skipRatePace: true }
    );
    assert.equal(cbRes.action, 'cal:confirm');
    const savedEvents = await CalendarEvent.find({ userId: user._id }).lean();
    assert.equal(savedEvents.length, 1);
    assert.equal(savedEvents[0].date, '2027-02-14');
    assert.equal(savedEvents[0].category, 'birthday');

    // /events includes saved event & observances
    await processTelegramUpdate(
      { update_id: 9503, message: { chat: { id: 711333444 }, text: '/events' } },
      { fetchImpl: mock.fetchImpl, tokenOverride: '999:MockToken', skipRatePace: true }
    );
    const eventsMsg = mock.calls[mock.calls.length - 1];
    assert.match(eventsMsg.body.text, /\[Calendar\] Upcoming Events &amp; Observances/);
    assert.match(eventsMsg.body.text, /2027-02-14/);
  });

  test('Body Forge Telegram: exercises, rest timers, missed detection, sharp-pain block & post-workout 2-tap debrief', async () => {
    const { user } = await makeUser('bf_tg', '711444555');
    const mock = makeMockFetchRecorder();

    // Create active program covering every weekday (0..6) cleanly with explicit restSec
    const schedule = [0, 1, 2, 3, 4, 5, 6].map((dayIndex) => ({
      dayIndex,
      dayName: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayIndex],
      muscleGroup: 'full_body',
      sessionType: 'Upper Push & Pull',
      targetDurationMin: 35,
      focus: 'upper_body',
      isRest: false,
      exercises: [
        {
          exerciseKey: 'incline_pushup',
          name: 'Incline Push-Up',
          muscleGroup: 'chest',
          isIsometric: false,
          targetSets: 3,
          targetReps: 12,
          restSec: 75,
        },
        {
          exerciseKey: 'inverted_row',
          name: 'Inverted Row',
          muscleGroup: 'back',
          isIsometric: false,
          targetSets: 3,
          targetReps: 10,
          restSec: 90,
        },
      ],
    }));

    await BodyweightProgram.create({ userId: user._id, goal: 'lean_athletic', isActive: true, schedule });

    // 1. Morning workout brief contains exercises & exact rest durations
    const morningNow = new Date('2026-11-23T07:00:00.000Z'); // 08:00 Lagos (past 07:30 morningTime)
    const sweepMorning = await runBodyForgeTelegramSweep({
      userId: user._id,
      now: morningNow,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken',
      skipRatePace: true,
    });
    assert.equal(sweepMorning.dispatched, 1);
    const morningMsg = mock.calls[0].body.text;
    assert.match(morningMsg, /\[Body Forge\]/);
    assert.match(morningMsg, /Incline Push-Up.*Rest 75s/);
    assert.match(morningMsg, /Inverted Row.*Rest 90s/);

    // 2. Missed exercise detection + post-workout debrief with 2-tap buttons
    const session = await WorkoutSession.create({
      userId: user._id,
      muscleGroup: 'chest',
      programName: 'Upper Push & Pull',
      date: '2026-11-23',
      durationMin: 30,
      overallRPE: 8,
      status: 'completed',
      completedAt: new Date('2026-11-23T17:00:00.000Z'),
      exercises: [
        {
          exerciseKey: 'incline_pushup',
          name: 'Incline Push-Up',
          muscleGroup: 'chest',
          sets: [
            { setNumber: 1, targetReps: 12, actualReps: 12, completed: true },
            { setNumber: 2, targetReps: 12, actualReps: 12, completed: true },
            { setNumber: 3, targetReps: 12, actualReps: 12, completed: true },
          ],
        },
        // Inverted Row intentionally skipped!
      ],
    });

    const missedSummary = detectMissedExercises({ plannedDay: schedule[1], session });
    assert.equal(missedSummary.completedExercises.length, 1);
    assert.equal(missedSummary.missedExercises.length, 1);
    assert.equal(missedSummary.missedExercises[0].name, 'Inverted Row');

    const debriefRes = await sendBodyForgePostWorkoutDebrief({
      userId: user._id,
      session,
      now: new Date('2026-11-23T17:05:00.000Z'),
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken',
      skipRatePace: true,
    });
    assert.equal(debriefRes.ok, true);
    const debriefCall = mock.calls[mock.calls.length - 1];
    assert.match(debriefCall.body.text, /\[Body Forge\] Post-Workout Debrief/);
    assert.match(debriefCall.body.text, /Inverted Row/);
    assert.ok(
      debriefCall.body.reply_markup.inline_keyboard.flat().some((b) => b.callback_data.startsWith('bf:debrief:pain:'))
    );

    // 3. Tapping "Felt Pain" debrief triggers deterministic non-shaming safety protocol
    const painCb = await processTelegramUpdate(
      {
        update_id: 9510,
        callback_query: {
          id: 'cb_bf_pain',
          data: `bf:debrief:pain:${String(session._id)}`,
          message: { chat: { id: 711444555 } },
        },
      },
      { fetchImpl: mock.fetchImpl, tokenOverride: '999:MockToken', skipRatePace: true }
    );
    assert.equal(painCb.action, 'bf:debrief:pain');
    assert.match(mock.calls[mock.calls.length - 1].body.text, /Never train through pain/);

    // 4. Logged mandatory_rest sharp pain NEVER prescribes heavy workouts
    await WellbeingLog.create({
      userId: user._id,
      date: '2026-11-24',
      mood: 3,
      energy: 2,
      sleepHours: 6,
      painReported: true,
      painSeverity: 'sharp',
      painLocation: 'shoulders',
      sessionAdjustment: 'mandatory_rest',
      intensityReduction: 1,
    });
    await sendBodyForgeWorkoutBrief({
      userId: user._id,
      kind: 'morning',
      now: new Date('2026-11-24T08:00:00.000Z'),
      bypassScheduleDedup: true,
      fetchImpl: mock.fetchImpl,
      tokenOverride: '999:MockToken',
      skipRatePace: true,
    });
    const painBrief = mock.calls[mock.calls.length - 1].body.text;
    assert.match(painBrief, /Never train through pain/i);
    assert.equal(/12 reps/.test(painBrief), false);

    // Unit check for pure helper
    const unitMsg = buildWorkoutPrescriptionMessage({
      dayPlan: schedule[1],
      wellbeingCheckIn: { sessionAdjustment: 'mandatory_rest' },
      localDate: '2026-11-24',
    });
    assert.equal(unitMsg.isMandatoryRest, true);
  });
});
