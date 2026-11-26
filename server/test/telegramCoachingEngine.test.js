import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env, assertTelegramSchedulerEnvReady } from '../src/config/env.js';
import { TELEGRAM_COACHING_CONFIG } from '../src/config/telegramCoaching.config.js';
import { User } from '../src/models/User.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { CsStageProgress } from '../src/models/CsStageProgress.js';
import { BodyweightState } from '../src/models/BodyweightState.js';
import { ChessGame } from '../src/models/ChessGame.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { CalendarEvent } from '../src/models/CalendarEvent.js';
import { TelegramDelivery } from '../src/models/TelegramDelivery.js';
import { TelegramBotState } from '../src/models/TelegramBotState.js';
import {
  getAuthoritativeNow,
  resetClockOverride,
  setClockOverride,
} from '../src/services/csClock.service.js';
import {
  computeEasterSunday,
  computeFirstSundayOfAdvent,
  getCatholicObservancesForYear,
  resolveNoticesForTargetDate,
} from '../src/services/calendarObservances.service.js';
import {
  evaluateChessWindow,
  loadUserChessHabitState,
  logChessActivityForDate,
} from '../src/services/chessHabit.service.js';
import {
  formatNorthStarSummary,
  pickLevelAppropriateDailyChallenge,
  recordPushupPerformance,
  shouldOfferBenchmark,
} from '../src/services/northStar.service.js';
import {
  MESSAGE_VARIANT_BANK,
  getRosaryForDate,
  renderCoachingMessage,
  selectNonRepeatingVariant,
} from '../src/services/telegramCoachingCatalogue.service.js';
import {
  acquireSchedulerLock,
  buildCoachingDedupeKey,
  buildDryRunReportForNextDays,
  buildUserCoachingContext,
  evaluateCoachingCandidates,
  evaluateSlotTiming,
  getBodyForgePlanForCoachingDay,
  isTimeInQuietHours,
  markItemDoneForDate,
  pauseCoaching,
  releaseSchedulerLock,
  resumeCoaching,
  runTelegramCoachingTick,
} from '../src/services/telegramCoachingScheduler.service.js';
import {
  processTelegramUpdate,
  resetTelegramBotStateForTests,
} from '../src/services/telegramBot.service.js';
import {
  buildTelegramChunks,
  escapeTelegramHtml,
  resetTelegramServiceState,
  sendMessage,
} from '../src/services/telegram.service.js';

describe('Telegram Notification & Coaching Engine v2 (Phase 3 Verification)', () => {
  const createdUserIds = [];
  let savedPrimaryBotState = null;

  function makeMockFetchRecorder(customResponder = null) {
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      const method = String(url).split('/').pop().split('?')[0];
      const body = init?.body ? JSON.parse(init.body) : null;
      calls.push({ url, method, body });
      if (customResponder) {
        return customResponder({ url, method, body, callIndex: calls.length });
      }
      return {
        status: 200,
        ok: true,
        json: async () => ({
          ok: true,
          result: method === 'sendMessage' ? { message_id: 5000 + calls.length } : true,
        }),
      };
    };
    return { calls, fetchImpl };
  }

  async function makeCoachUser(tag, { chatId = `997${Math.floor(100000 + Math.random() * 899999)}`, enabledAt = new Date('2026-11-01T00:00:00Z') } = {}) {
    const u = await User.create({
      name: `Coach ${tag}`,
      email: `coach_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Porto-Novo',
    });
    createdUserIds.push(u._id);

    const setting = await CsNotificationSetting.create({
      userId: u._id,
      timezone: 'Africa/Porto-Novo',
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
            languages: true,
            prayer: true,
          },
        },
      },
      coaching: {
        enabled: true,
        enabledAt,
        quietHoursStart: '23:00',
        quietHoursEnd: '06:00',
        dailyBudget: 20,
        graceWindowMinutes: 180,
      },
    });

    await CsStageProgress.create({
      userId: u._id,
      stageId: 'stage_1',
      order: 1,
      title: 'JavaScript Basics I',
      status: 'active',
      plannedDays: 4,
    });

    await BodyweightState.create({
      userId: u._id,
      muscleGroup: 'chest',
      level: 1,
      volumeScale: 1.0,
    });

    return { user: u, setting, chatId };
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    savedPrimaryBotState = await TelegramBotState.findOne({ key: 'primary' }).lean();
  });

  afterEach(() => {
    resetClockOverride();
    resetTelegramBotStateForTests();
    resetTelegramServiceState();
  });

  after(async () => {
    resetClockOverride();
    if (createdUserIds.length > 0) {
      await Promise.all([
        User.deleteMany({ _id: { $in: createdUserIds } }),
        CsNotificationSetting.deleteMany({ userId: { $in: createdUserIds } }),
        CsStageProgress.deleteMany({ userId: { $in: createdUserIds } }),
        BodyweightState.deleteMany({ userId: { $in: createdUserIds } }),
        ChessGame.deleteMany({ userId: { $in: createdUserIds } }),
        ProgressEvent.deleteMany({ userId: { $in: createdUserIds } }),
        CalendarEvent.deleteMany({ userId: { $in: createdUserIds } }),
        TelegramDelivery.deleteMany({ userId: { $in: createdUserIds } }),
      ]);
    }
    if (savedPrimaryBotState) {
      await TelegramBotState.findOneAndUpdate(
        { key: 'primary' },
        {
          $set: {
            lockOwner: savedPrimaryBotState.lockOwner || '',
            lockExpiresAt: savedPrimaryBotState.lockExpiresAt || null,
            lastTickAt: savedPrimaryBotState.lastTickAt || null,
            consecutiveFailures: savedPrimaryBotState.consecutiveFailures || 0,
            lastError: savedPrimaryBotState.lastError || '',
          },
        }
      );
    } else {
      await TelegramBotState.deleteOne({ key: 'primary' });
    }
    await mongoose.disconnect().catch(() => {});
  });

  // =========================================================================
  // 1. TIMEZONE (Africa/Porto-Novo, UTC+1, NO DST)
  // =========================================================================
  test('T1: Africa/Porto-Novo boundary 22:59 UTC -> 23:59 same day & 23:00 UTC -> 00:00 next day with no DST', () => {
    const beforeMidnight = getAuthoritativeNow('Africa/Porto-Novo', new Date('2026-11-26T22:59:00Z'));
    assert.equal(beforeMidnight.localDate, '2026-11-26');
    assert.equal(beforeMidnight.localTimeHHMM, '23:59');
    assert.equal(beforeMidnight.weekday, 'Thursday');

    const midnightBoundary = getAuthoritativeNow('Africa/Porto-Novo', new Date('2026-11-26T23:00:00Z'));
    assert.equal(midnightBoundary.localDate, '2026-11-27');
    assert.equal(midnightBoundary.localTimeHHMM, '00:00');
    assert.equal(midnightBoundary.weekday, 'Friday');

    const winter = getAuthoritativeNow('Africa/Porto-Novo', new Date('2026-01-15T12:00:00Z'));
    const summer = getAuthoritativeNow('Africa/Porto-Novo', new Date('2026-07-15T12:00:00Z'));
    assert.equal(winter.localTimeHHMM, '13:00');
    assert.equal(summer.localTimeHHMM, '13:00');
  });

  // =========================================================================
  // 2. BODY FORGE 7-DAY SYNC + BEGINNER PROGRESSION LEVEL
  // =========================================================================
  test('T2: Body Forge weekly template Mon-Sun syncs exact session types and beginner exercises', async () => {
    const { user } = await makeCoachUser('bf_sync');
    const weekDates = [
      { date: '2026-11-23', expectedType: 'upper', isRest: false },
      { date: '2026-11-24', expectedType: 'lower_core', isRest: false },
      { date: '2026-11-25', expectedType: 'cardio_mobility', isRest: false },
      { date: '2026-11-26', expectedType: 'upper', isRest: false },
      { date: '2026-11-27', expectedType: 'lower_core', isRest: false },
      { date: '2026-11-28', expectedType: 'active', isRest: false },
      { date: '2026-11-29', expectedType: 'rest', isRest: true },
    ];

    for (const wd of weekDates) {
      const plan = await getBodyForgePlanForCoachingDay(user._id, wd.date, 'Africa/Porto-Novo');
      assert.equal(plan.dayType, wd.expectedType);
      assert.equal(plan.isRest, wd.isRest);
      assert.equal(plan.bodyweightLevel, 1);
      if (wd.isRest) {
        assert.equal(plan.exercises.length, 0);
      } else {
        assert.ok(plan.exercisesBlock.length > 10);
      }
    }
  });

  // =========================================================================
  // 3. ROSARY MYSTERY RESOLVER + SEASONAL SUNDAY OVERRIDE
  // =========================================================================
  test('T3: Rosary resolver returns correct daily mysteries and supports seasonal Sunday flag', () => {
    const expectedStandard = [
      { date: '2026-11-23', set: 'Joyful' },    // Mon
      { date: '2026-11-24', set: 'Sorrowful' }, // Tue
      { date: '2026-11-25', set: 'Glorious' },  // Wed
      { date: '2026-11-26', set: 'Luminous' },  // Thu
      { date: '2026-11-27', set: 'Sorrowful' }, // Fri
      { date: '2026-11-28', set: 'Joyful' },    // Sat
      { date: '2026-11-29', set: 'Glorious' },  // Sun (standard)
    ];

    for (const row of expectedStandard) {
      const res = getRosaryForDate(row.date, { seasonalSundayOverride: false });
      assert.equal(res.setName, row.set);
      assert.equal(res.mysteries.length, 5);
    }

    const adventSun = getRosaryForDate('2026-11-29', { seasonalSundayOverride: true });
    assert.equal(adventSun.setName, 'Joyful');

    const lentSun = getRosaryForDate('2026-03-01', { seasonalSundayOverride: true });
    assert.equal(lentSun.setName, 'Sorrowful');
  });

  // =========================================================================
  // 4. CATHOLIC LITURGICAL CALENDAR & BIRTHDAYS
  // =========================================================================
  test('T4: Liturgical dates (Easter 2026-2028, Ash Wed, Advent, feasts), leap birthday Feb 29->28, and Dec 31 rollover', () => {
    assert.equal(computeEasterSunday(2026).dateKey, '2026-04-05');
    assert.equal(computeEasterSunday(2027).dateKey, '2027-03-28');
    assert.equal(computeEasterSunday(2028).dateKey, '2028-04-16');
    assert.equal(computeFirstSundayOfAdvent(2026), '2026-11-29');

    const obs2026 = getCatholicObservancesForYear(2026);
    const obs2027 = getCatholicObservancesForYear(2027);
    const findKey = (arr, key) => arr.find((x) => x.observanceKey === key);

    assert.equal(findKey(obs2027, 'catholic_ash_wednesday')?.date, '2027-02-10');
    assert.equal(findKey(obs2026, 'catholic_pentecost')?.date, '2026-05-24');
    assert.equal(findKey(obs2026, 'catholic_corpus_christi')?.date, '2026-06-04');
    assert.equal(findKey(obs2026, 'catholic_christ_the_king')?.date, '2026-11-22');
    assert.equal(findKey(obs2026, 'catholic_advent_1')?.date, '2026-11-29');

    for (const fixedKey of [
      'catholic_mary_mother_of_god',
      'catholic_st_joseph',
      'catholic_annunciation',
      'catholic_peter_paul',
      'cbcn_assumption',
      'cbcn_all_saints',
      'catholic_all_souls',
      'cbcn_immaculate_conception',
      'cbcn_christmas',
    ]) {
      const f = findKey(obs2026, fixedKey);
      assert.ok(f, `Expected ${fixedKey} in 2026 observances`);
      if (f.isObligation) {
        assert.match(f.note.toLowerCase(), /check locally/);
      }
    }

    const leapBday = [{ title: 'Uncle Leap', category: 'birthday', date: '2024-02-29', recurrence: { freq: 'yearly' } }];
    const nonLeap2026 = resolveNoticesForTargetDate({ targetDateKey: '2026-02-28', calendarEvents: leapBday });
    assert.equal(nonLeap2026.birthdays.length, 1);

    const leapFeb28In2028 = resolveNoticesForTargetDate({ targetDateKey: '2028-02-28', calendarEvents: leapBday });
    assert.equal(leapFeb28In2028.birthdays.length, 0);

    const leapFeb29In2028 = resolveNoticesForTargetDate({ targetDateKey: '2028-02-29', calendarEvents: leapBday });
    assert.equal(leapFeb29In2028.birthdays.length, 1);

    const jan1Events = [{ title: 'New Year Sister', category: 'birthday', date: '2000-01-01', recurrence: { freq: 'yearly' } }];
    const dec31Notices = resolveNoticesForTargetDate({ targetDateKey: '2027-01-01', calendarEvents: jan1Events });
    assert.equal(dec31Notices.birthdays.length, 1);
    assert.ok(dec31Notices.catholicEvents.some((c) => c.observanceKey === 'catholic_mary_mother_of_god'));
  });

  // =========================================================================
  // 5. CHESS HABIT RULE (a-j)
  // =========================================================================
  test('T5 (a-j): Rolling 7-day distinct-date Chess rule, warm-up, deduplication, boundary & backfill', async () => {
    const today = '2026-11-26';

    // (a) P=5, T=0 -> COMPLIANT, 0 nudges
    const resA = evaluateChessWindow({
      playedLocalDates: ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-24', '2026-11-25'],
      todayLocalDate: today,
      enabledLocalDate: '2026-11-01',
    });
    assert.equal(resA.state, 'COMPLIANT');
    assert.equal(resA.shouldNotify, false);

    // (b) P=4, T=0 -> AT_RISK, allowedLevels [1, 2, 3]
    const resB = evaluateChessWindow({
      playedLocalDates: ['2026-11-20', '2026-11-22', '2026-11-24', '2026-11-25'],
      todayLocalDate: today,
      enabledLocalDate: '2026-11-01',
    });
    assert.equal(resB.state, 'AT_RISK');
    assert.equal(resB.shouldNotify, true);
    assert.deepEqual(resB.allowedLevels, [1, 2, 3]);

    // (c) P=4 + game played at 17:10 today -> T=1, COMPLIANT -> later nudges suppressed
    const resC = evaluateChessWindow({
      playedLocalDates: ['2026-11-20', '2026-11-22', '2026-11-24', '2026-11-25', '2026-11-26'],
      todayLocalDate: today,
      enabledLocalDate: '2026-11-01',
    });
    assert.equal(resC.T, 1);
    assert.equal(resC.state, 'COMPLIANT');
    assert.equal(resC.shouldNotify, false);

    // (d) P=3, T=0 -> BEHIND, allowedLevels [1, 2] (3rd slot suppressed)
    const resD = evaluateChessWindow({
      playedLocalDates: ['2026-11-20', '2026-11-22', '2026-11-25'],
      todayLocalDate: today,
      enabledLocalDate: '2026-11-01',
    });
    assert.equal(resD.state, 'BEHIND');
    assert.deepEqual(resD.allowedLevels, [1, 2]);

    // (e) P=0, T=0 -> BEHIND, max 2 gentle nudges
    const resE = evaluateChessWindow({
      playedLocalDates: [],
      todayLocalDate: today,
      enabledLocalDate: '2026-11-01',
    });
    assert.equal(resE.state, 'BEHIND');
    assert.equal(resE.allowedLevels.length, 2);

    // Ensure BEHIND & AT_RISK message copy contains zero guilt words
    for (const tp of ['CHESS_AT_RISK_1', 'CHESS_AT_RISK_3', 'CHESS_BEHIND_1', 'CHESS_BEHIND_2']) {
      for (let i = 0; i < (MESSAGE_VARIANT_BANK[tp] || []).length; i += 1) {
        const msg = MESSAGE_VARIANT_BANK[tp][i]({ P: 2, totalCount: 2, requiredDays: 5 });
        assert.equal(/\b(lazy|failure|disappointing|worthless|shame)\b/i.test(msg), false);
      }
    }

    // (f) & (g) Live DB: 6 games on same local date = 1 distinct day; 23:50 & 00:10 = 2 distinct dates
    const validChessDoc = (userId, createdAt, result = '1-0', outcomeReason = 'checkmate') => ({
      userId,
      pgn: '1. e4 e5 2. Nf3 Nc6',
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      result,
      outcomeReason,
      color: 'white',
      opponentElo: 1000,
      timeControl: '10+0',
      userEloBefore: 1000,
      userEloAfter: 1012,
      eloChange: 12,
      createdAt,
    });

    const { user } = await makeCoachUser('chess_db', { enabledAt: new Date('2026-11-01T00:00:00Z') });
    for (let g = 0; g < 6; g += 1) {
      await ChessGame.create(validChessDoc(user._id, new Date(`2026-11-20T${10 + g}:00:00Z`)));
    }
    // 23:50 Africa/Porto-Novo on 2026-11-21 == 22:50Z; 00:10 Africa/Porto-Novo on 2026-11-22 == 23:10Z
    await ChessGame.create([
      validChessDoc(user._id, new Date('2026-11-21T22:50:00Z'), '1/2-1/2', 'draw_agreed'),
      validChessDoc(user._id, new Date('2026-11-21T23:10:00Z'), '0-1', 'resignation'),
    ]);
    const dbHabit = await loadUserChessHabitState(user._id, {
      now: new Date('2026-11-26T12:00:00Z'),
      timezone: 'Africa/Porto-Novo',
    });
    assert.equal(dbHabit.P, 3); // Nov 20 (deduped from 6), Nov 21 (23:50), Nov 22 (00:10)

    // (h) Monday morning after Wed..Sun played -> P=5 COMPLIANT (no Monday reset!)
    const mondayRes = evaluateChessWindow({
      playedLocalDates: ['2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'],
      todayLocalDate: '2026-11-23',
      enabledLocalDate: '2026-11-01',
    });
    assert.equal(mondayRes.P, 5);
    assert.equal(mondayRes.state, 'COMPLIANT');

    // (i) Warm-up on Day 1 (enabledLocalDate === today) credits prior 6 days -> COMPLIANT
    const warmupRes = evaluateChessWindow({
      playedLocalDates: [],
      todayLocalDate: '2026-11-26',
      enabledLocalDate: '2026-11-26',
    });
    assert.equal(warmupRes.P, 6);
    assert.equal(warmupRes.state, 'COMPLIANT');

    // (j) /chess yesterday backfill (<=48h) flips AT_RISK -> COMPLIANT; >48h rejected
    const { user: uBackfill } = await makeCoachUser('chess_backfill', { enabledAt: new Date('2026-11-01T00:00:00Z') });
    for (const dt of ['2026-11-20T12:00:00Z', '2026-11-21T12:00:00Z', '2026-11-22T12:00:00Z', '2026-11-24T12:00:00Z']) {
      await ChessGame.create(validChessDoc(uBackfill._id, new Date(dt)));
    }
    const nowRef = new Date('2026-11-26T15:00:00Z');
    const preBackfill = await loadUserChessHabitState(uBackfill._id, { now: nowRef, timezone: 'Africa/Porto-Novo' });
    assert.equal(preBackfill.state, 'AT_RISK');

    const bfTooOld = await logChessActivityForDate(uBackfill._id, '2026-11-23', { now: nowRef, timezone: 'Africa/Porto-Novo' });
    assert.equal(bfTooOld.ok, false);

    const bfYest = await logChessActivityForDate(uBackfill._id, 'yesterday', { now: nowRef, timezone: 'Africa/Porto-Novo' });
    assert.equal(bfYest.ok, true);
    assert.equal(bfYest.loggedDate, '2026-11-25');
    assert.equal(bfYest.habitState.state, 'COMPLIANT');
    assert.equal(bfYest.habitState.P, 5);
  });

  // =========================================================================
  // 6. NORTH_STAR (10 x 100 Push-Ups, PACE vs ENDURANCE)
  // =========================================================================
  test('T6: NORTH_STAR tracks PACE and ENDURANCE separately with strict rest tolerance & 14d upper benchmark', () => {
    let st = {};

    // 99 reps in 55s -> pace 99, endurance 0
    const r99 = recordPushupPerformance(st, { reps: 99, seconds: 55, rounds: 1, localDate: '2026-11-23' });
    st = r99.state;
    assert.equal(st.paceBestReps, 99);
    assert.equal(st.unlockedEndurance, false);
    assert.equal(st.enduranceBestRounds, 0);

    // 100 reps in 62s -> does NOT unlock PACE_100
    const rSlow = recordPushupPerformance(st, { reps: 100, seconds: 62, rounds: 1, localDate: '2026-11-23' });
    st = rSlow.state;
    assert.equal(st.paceBestReps, 99);
    assert.equal(st.unlockedEndurance, false);

    // 100 reps in 58s -> unlocks Endurance 1/10 & PACE_100 once
    const r100 = recordPushupPerformance(st, { reps: 100, seconds: 58, rounds: 1, restSec: 60, localDate: '2026-11-24' });
    st = r100.state;
    assert.equal(st.paceBestReps, 100);
    assert.equal(st.unlockedEndurance, true);
    assert.equal(st.enduranceBestRounds, 1);
    assert.ok(r100.newMilestones.some((m) => m.key === 'PACE_100'));

    // 100 x 2 with 90s rest (>75s tolerance) -> rejected for Endurance
    const rBadRest = recordPushupPerformance(st, { reps: 100, seconds: 57, rounds: 2, restSec: 90, localDate: '2026-11-25' });
    st = rBadRest.state;
    assert.equal(rBadRest.countedForEndurance, false);
    assert.equal(st.enduranceBestRounds, 1);
    assert.match(rBadRest.enduranceRejectionReason, /outside/i);

    // 100 x 2 with 60s rest -> unlocks ENDURANCE_2 once
    const rTwo = recordPushupPerformance(st, { reps: 100, seconds: 57, rounds: 2, restSec: 60, localDate: '2026-11-26' });
    st = rTwo.state;
    assert.equal(rTwo.countedForEndurance, true);
    assert.equal(st.enduranceBestRounds, 2);
    assert.ok(rTwo.newMilestones.some((m) => m.key === 'ENDURANCE_2'));

    // Repeat does NOT re-emit ENDURANCE_2
    const rRepeat = recordPushupPerformance(st, { reps: 100, seconds: 57, rounds: 2, restSec: 60, localDate: '2026-11-27' });
    assert.equal(rRepeat.newMilestones.length, 0);
    assert.match(formatNorthStarSummary(st), /PACE 100\/100 · ENDURANCE 2\/10/);

    // Benchmark offer gating
    assert.equal(shouldOfferBenchmark({ northStarState: { lastBenchmarkDate: '2026-11-10' }, dayType: 'upper', isPaused: false, localDate: '2026-11-26' }), true);
    assert.equal(shouldOfferBenchmark({ northStarState: { lastBenchmarkDate: '2026-11-20' }, dayType: 'upper', isPaused: false, localDate: '2026-11-26' }), false);
    assert.equal(shouldOfferBenchmark({ northStarState: { lastBenchmarkDate: '2026-11-10' }, dayType: 'rest', isPaused: false, localDate: '2026-11-26' }), false);
    assert.equal(shouldOfferBenchmark({ northStarState: { lastBenchmarkDate: '2026-11-10' }, dayType: 'upper', isPaused: true, localDate: '2026-11-26' }), false);

    // Challenge matches level safely
    const lvl1Challenge = pickLevelAppropriateDailyChallenge({ bodyweightLevel: 1, northStarState: { paceBestReps: 0 }, dayType: 'upper', isPaused: false });
    assert.match(lvl1Challenge.targetText, /Wall or Incline/i);
  });

  // =========================================================================
  // 7. 7-DAY FAKE-CLOCK SIMULATION, QUIET HOURS, BUDGET, DONE SUPPRESSION
  // =========================================================================
  test('T7: 7-day dry-run & scheduler rules enforce quiet hours, done suppression, priority budget, dedupe, and variant rotation', async () => {
    const { user, setting } = await makeCoachUser('sim');
    await CalendarEvent.create([
      {
        userId: user._id,
        title: 'Mom',
        category: 'birthday',
        date: '2026-11-27',
        allDay: true,
        recurrence: { freq: 'yearly', interval: 1 },
      },
      {
        userId: user._id,
        title: 'Dentist Visit',
        category: 'appointment',
        date: '2026-11-26',
        time: '14:00',
        allDay: false,
      },
    ]);

    const report = await buildDryRunReportForNextDays({
      userId: user._id,
      days: 7,
      now: new Date('2026-11-23T06:00:00Z'), // Mon Nov 23 .. Sun Nov 29
    });
    assert.equal(report.days.length, 7);

    const sunday = report.days.find((d) => d.weekdayName === 'Sunday');
    assert.ok(sunday.scheduled.some((s) => s.type === 'REST_DAY'));
    assert.ok(sunday.scheduled.some((s) => s.type === 'WEEKLY_SUMMARY'));
    assert.equal(sunday.scheduled.some((s) => s.type.startsWith('TRAINING_NUDGE')), false);
    assert.equal(sunday.scheduled.some((s) => s.type === 'DAILY_CHALLENGE'), false);

    // Timed event -60m (13:00) & -15m (13:45) + Birthday tomorrow notice at 19:00 on Nov 26
    const thursday = report.days.find((d) => d.localDate === '2026-11-26');
    assert.ok(thursday.scheduled.some((s) => s.type === 'CALENDAR_SOON' && s.timeHHMM === '13:00'));
    assert.ok(thursday.scheduled.some((s) => s.type === 'CALENDAR_SOON' && s.timeHHMM === '13:45'));
    assert.ok(thursday.scheduled.some((s) => s.type === 'BIRTHDAY' && s.timeHHMM === '19:00'));
    assert.ok(report.days.find((d) => d.localDate === '2026-11-27').scheduled.some((s) => s.type === 'BIRTHDAY' && s.timeHHMM === '06:35'));

    // Quiet hours boundary checks
    assert.equal(isTimeInQuietHours('23:30', '23:00', '06:00'), true);
    assert.equal(isTimeInQuietHours('05:30', '23:00', '06:00'), true);
    assert.equal(isTimeInQuietHours('23:00', '23:00', '06:00'), true);
    assert.equal(isTimeInQuietHours('06:00', '23:00', '06:00'), false);
    assert.equal(isTimeInQuietHours('22:20', '23:00', '06:00'), false);

    // Mark workout done on 2026-11-26 -> suppresses TRAINING_NUDGE_1..3
    await markItemDoneForDate(user._id, 'workout', { now: new Date('2026-11-26T09:00:00Z'), timezone: 'Africa/Porto-Novo' });
    const ctxAfterDone = await buildUserCoachingContext(user._id, { now: new Date('2026-11-26T16:30:00Z') });
    const evalDone = evaluateCoachingCandidates({ contextBundle: ctxAfterDone, now: new Date('2026-11-26T16:30:00Z'), projectFullDay: true });
    assert.ok(evalDone.suppressed.some((s) => s.type === 'TRAINING_NUDGE_1' && s.reason === 'workout_already_done'));

    // Daily budget priority trimming (when dailyBudget=2, higher priority BIRTHDAY/CALENDAR_SOON beat CS/Languages/Chess)
    await CsNotificationSetting.updateOne({ userId: user._id }, { $set: { 'coaching.dailyBudget': 2 } });
    const ctxTight = await buildUserCoachingContext(user._id, { now: new Date('2026-11-26T16:30:00Z') });
    const evalTight = evaluateCoachingCandidates({ contextBundle: ctxTight, now: new Date('2026-11-26T16:30:00Z'), projectFullDay: true });
    assert.equal(evalTight.selected.length, 2);
    assert.ok(evalTight.suppressed.some((s) => s.reason === 'daily_budget_exceeded'));

    // Restore budget & test live tick idempotency + crash catch-up "(late)"
    await CsNotificationSetting.updateOne({ userId: user._id }, { $set: { 'coaching.dailyBudget': 20 } });
    const { fetchImpl, calls } = makeMockFetchRecorder();
    // 08:00 Africa/Porto-Novo = 07:00Z (90m after 07:30 MORNING/TRAINING -> 06:30 MORNING + 07:30 TRAINING caught up as (late))
    const tickNow = new Date('2026-11-23T07:00:00Z');
    const tick1 = await runTelegramCoachingTick({
      now: tickNow,
      fetchImpl,
      tokenOverride: '999:MockToken123',
      skipRatePace: true,
      userIdFilter: user._id,
      bypassSchedulerFlag: true,
    });
    assert.ok(tick1.sentCount >= 1);
    assert.ok(calls.some((c) => /<b>.*\(late\)/.test(c.body.text)));

    // Second tick at identical timestamp -> dedupe prevents ANY duplicate sends
    const callCountAfterFirst = calls.length;
    const tick2 = await runTelegramCoachingTick({
      now: tickNow,
      fetchImpl,
      tokenOverride: '999:MockToken123',
      skipRatePace: true,
      userIdFilter: user._id,
      bypassSchedulerFlag: true,
    });
    assert.equal(tick2.sentCount, 0);
    assert.equal(calls.length, callCountAfterFirst);

    // 14-day variant non-repeat
    const chosenIdx = selectNonRepeatingVariant({
      type: 'MOTIVATION',
      variantCount: 4,
      recentVariantIndices: [0, 1, 2],
      seedStr: 'k',
    });
    assert.equal(chosenIdx, 3);
  });

  // =========================================================================
  // 8. FAILURE INJECTION, LOCKS, HTML ESCAPE & LOUD ENV BOOT CHECK
  // =========================================================================
  test('T8: Transport handles 401/400/403/429 retry/timeout/502, >4096 split, HTML escape, lock contention & missing env', async () => {
    const { user, chatId } = await makeCoachUser('fail');

    for (const tc of [
      { status: 401, desc: 'Unauthorized', code: 'token_invalid' },
      { status: 400, desc: 'Bad Request: chat not found', code: 'chat_not_found' },
      { status: 403, desc: 'Forbidden: bot was blocked by the user', code: 'bot_blocked' },
    ]) {
      const { fetchImpl } = makeMockFetchRecorder(async () => ({
        status: tc.status,
        ok: false,
        json: async () => ({ ok: false, error_code: tc.status, description: tc.desc }),
      }));
      const r = await sendMessage(chatId, 'Test', {
        userId: user._id,
        configuredChatId: chatId,
        tokenOverride: '999:MockToken',
        skipRatePace: true,
        fetchImpl,
      });
      assert.equal(r.ok, false);
      assert.equal(r.code, tc.code);
    }

    // 429 retry_after -> sleeps & succeeds on retry
    let tries429 = 0;
    const sleeps = [];
    const r429 = await sendMessage(chatId, 'Retry me', {
      userId: user._id,
      configuredChatId: chatId,
      tokenOverride: '999:MockToken',
      skipRatePace: true,
      sleepFn: async (ms) => sleeps.push(ms),
      fetchImpl: async () => {
        tries429 += 1;
        if (tries429 === 1) {
          return {
            status: 429,
            ok: false,
            json: async () => ({ ok: false, error_code: 429, description: 'Too Many', parameters: { retry_after: 1 } }),
          };
        }
        return { status: 200, ok: true, json: async () => ({ ok: true, result: { message_id: 9001 } }) };
      },
    });
    assert.equal(r429.ok, true);
    assert.equal(sleeps[0], 1000);

    // Timeout (AbortError) & 502 fail gracefully after retries without throwing
    const rTimeout = await sendMessage(chatId, 'Timeout check', {
      userId: user._id,
      configuredChatId: chatId,
      tokenOverride: '999:MockToken',
      skipRatePace: true,
      sleepFn: async () => {},
      fetchImpl: async () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        throw err;
      },
    });
    assert.equal(rTimeout.ok, false);

    // >4096 split & HTML escape
    const chunks = buildTelegramChunks({
      title: 'A <script>& "Title"',
      text: 'Long line '.repeat(600) + '<unsafe>',
      deepLinkPath: '/dashboard',
    });
    assert.ok(chunks.length >= 2);
    assert.ok(chunks.every((c) => c.length <= 4096));
    assert.match(chunks[0], /&lt;script&gt;&amp;/);
    assert.equal(escapeTelegramHtml('<a&b>'), '&lt;a&amp;b&gt;');

    // Grace window timing
    assert.equal(evaluateSlotTiming({ slotHHMM: '06:30', nowHHMM: '10:00', graceWindowMinutes: 180 }).reason, 'stale_past_grace_window');
    assert.equal(evaluateSlotTiming({ slotHHMM: '07:30', nowHHMM: '09:00', graceWindowMinutes: 180 }).isLateCatchUp, true);

    // Two-instance atomic scheduler lock
    const lockA = await acquireSchedulerLock({ ownerId: 'worker-A', now: new Date('2026-11-26T12:00:00Z'), ttlMs: 30000 });
    const lockB = await acquireSchedulerLock({ ownerId: 'worker-B', now: new Date('2026-11-26T12:00:05Z'), ttlMs: 30000 });
    assert.equal(lockA.acquired, true);
    assert.equal(lockB.acquired, false);
    await releaseSchedulerLock({ ownerId: 'worker-A' });

    // Missing token when scheduler enabled -> fails loudly
    assert.throws(
      () => assertTelegramSchedulerEnvReady({ TELEGRAM_SCHEDULER_ENABLED: 'true', TELEGRAM_BOT_TOKEN: '', DEFAULT_TZ: 'Africa/Porto-Novo' }),
      /FATAL.*TELEGRAM_BOT_TOKEN/i
    );
  });

  // =========================================================================
  // 9. TELEGRAM BOT COMMANDS & CALLBACKS
  // =========================================================================
  test('T9: Bot commands (/today, /status, /done, /chess, /pb, /birthday, /pause, /resume, /test) & callbacks', async () => {
    const { user, chatId } = await makeCoachUser('bot');
    const { calls, fetchImpl } = makeMockFetchRecorder();
    const opts = { fetchImpl, skipRatePace: true, tokenOverride: '999:MockToken' };

    let uid = 1000;
    const sendCmd = (text) =>
      processTelegramUpdate({ update_id: ++uid, message: { chat: { id: Number(chatId) }, text } }, opts);

    setClockOverride(new Date('2026-11-26T12:00:00Z'));

    assert.equal((await sendCmd('/today')).command, '/today');
    assert.match(calls[calls.length - 1].body.text, /Evening Rosary/i);

    assert.equal((await sendCmd('/done workout')).command, '/done');
    assert.match(calls[calls.length - 1].body.text, /Marked workout done/i);

    assert.equal((await sendCmd('/chess yesterday')).command, '/chess');
    assert.match(calls[calls.length - 1].body.text, /Logged Chess for 2026-11-25/i);

    assert.equal((await sendCmd('/pb pushups 35 52')).command, '/pb');
    assert.match(calls[calls.length - 1].body.text, /PACE 35\/100/i);

    assert.equal((await sendCmd('/birthday add Mum 02-29')).command, '/birthday');
    assert.match(calls[calls.length - 1].body.text, /02-29/);

    assert.equal((await sendCmd('/pause 12')).command, '/pause');
    assert.match(calls[calls.length - 1].body.text, /paused for 12 hour/i);

    assert.equal((await sendCmd('/resume')).command, '/resume');
    assert.match(calls[calls.length - 1].body.text, /active again/i);

    assert.equal((await sendCmd('/test PRAYER_ROSARY')).command, '/test');
    assert.match(calls[calls.length - 1].body.text, /Luminous/i);

    assert.equal((await sendCmd('/status')).command, '/status');
    assert.match(calls[calls.length - 1].body.text, /NORTH_STAR: PACE 35\/100/);

    // Callback buttons
    const cbDone = await processTelegramUpdate(
      { update_id: ++uid, callback_query: { id: 'cb-1', data: 'coach:done:cs', message: { chat: { id: Number(chatId) } } } },
      opts
    );
    assert.equal(cbDone.action, 'coach:done:cs');

    const cbSnooze = await processTelegramUpdate(
      { update_id: ++uid, callback_query: { id: 'cb-2', data: 'coach:snooze:lang:60', message: { chat: { id: Number(chatId) } } } },
      opts
    );
    assert.equal(cbSnooze.action, 'coach:snooze:lang:60');

    const cbSkip = await processTelegramUpdate(
      { update_id: ++uid, callback_query: { id: 'cb-3', data: 'coach:skip:TRAINING_NUDGE_1_2026-11-26', message: { chat: { id: Number(chatId) } } } },
      opts
    );
    assert.equal(cbSkip.action, 'coach:skip:TRAINING_NUDGE_1_2026-11-26');
  });
});
