import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { WellbeingLog } from '../src/models/WellbeingLog.js';
import { BodyweightProgram } from '../src/models/BodyweightProgram.js';
import {
  recordDailyCheckIn,
  handleFeelDownRequest,
  getWellbeingHistory,
  deleteWellbeingEntry,
  clearWellbeingHistory,
  getTodayCheckIn,
  detectSelfHarmLanguage,
} from '../src/services/wellbeing.service.js';
import { WELLBEING_CONFIG } from '../src/config/wellbeingConfig.js';
import { resetUserAccountScope } from '../src/config/modules.js';

describe('BF-7: Check-Ins, Wellbeing History & "I Feel Down" Motivation', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    testUser = await User.findOne({ email: 'trainee_bf7_suite@roomzero.local' });
    if (!testUser) {
      testUser = await User.create({
        name: 'BF7 Wellbeing Trainee',
        email: 'trainee_bf7_suite@roomzero.local',
        password: 'Password123!',
        timezone: 'Africa/Lagos',
      });
    }

    await WellbeingLog.deleteMany({ userId: testUser._id });
  });

  after(async () => {
    if (testUser) {
      await WellbeingLog.deleteMany({ userId: testUser._id });
    }
    await mongoose.disconnect();
  });

  test('1. Baseline Check-In: Standard biometrics log cleanly and activate both instructors', async () => {
    const testDate = '2026-11-01';
    const result = await recordDailyCheckIn(testUser._id, {
      date: testDate,
      mood: 4,
      energy: 4,
      sleepHours: 8,
      sorenessAreas: ['none'],
      sorenessSeverity: 'none',
      painReported: false,
      painLocation: 'none',
      painSeverity: 'none',
      stress: 2,
      notes: 'Feeling solid and ready for the week.',
    });

    assert.ok(result.log);
    assert.equal(result.sessionAdjustment, 'normal');
    assert.equal(result.intensityReduction, 0.0);
    assert.equal(result.drillInstructorSilenced, false);
    assert.ok(result.log.mentorMessage.length > 0);
    assert.ok(result.log.drillMessage.length > 0);
  });

  test('2. Low Sleep & Low Energy: Eases day\'s intensity by 20% and strictly silences Drill Instructor', async () => {
    const testDate = '2026-11-02';
    const result = await recordDailyCheckIn(testUser._id, {
      date: testDate,
      mood: 3,
      energy: 2, // Low energy
      sleepHours: 5.0, // Low sleep (< 6h)
      sorenessAreas: ['shoulders'],
      sorenessSeverity: 'mild',
      painReported: false,
      stress: 4,
      notes: 'Late night study session, feeling groggy.',
    });

    assert.equal(result.sessionAdjustment, 'lighter_volume');
    assert.equal(result.intensityReduction, 0.20);
    assert.equal(result.drillInstructorSilenced, true);
    assert.equal(result.log.drillMessage, ''); // Drill Instructor stays silent!
    assert.ok(result.log.mentorMessage.includes('fatigue'));
    assert.ok(result.log.tinyAction.length > 0);
  });

  test('3. Sharp Pain Alert: Halts heavy loading completely (mandatory_rest) and silences Drill Instructor', async () => {
    const testDate = '2026-11-03';
    const result = await recordDailyCheckIn(testUser._id, {
      date: testDate,
      mood: 2,
      energy: 3,
      sleepHours: 7,
      sorenessAreas: ['wrists'],
      painReported: true,
      painLocation: 'wrists',
      painSeverity: 'sharp',
      stress: 3,
      notes: 'Sharp twinge on inner left wrist during pushups yesterday.',
    });

    assert.equal(result.sessionAdjustment, 'mandatory_rest');
    assert.equal(result.intensityReduction, 1.0);
    assert.equal(result.drillInstructorSilenced, true);
    assert.equal(result.log.drillMessage, '');
    assert.ok(result.log.mentorMessage.includes('zero progression through pain'));
  });

  test('4. Low Mood Check-In: Generates compassionate Mentor guidance, offers light movement, and silences Drill Instructor', async () => {
    const testDate = '2026-11-04';
    const result = await recordDailyCheckIn(testUser._id, {
      date: testDate,
      mood: 1, // Lowest mood
      energy: 3,
      sleepHours: 7.5,
      painReported: false,
      stress: 4,
      notes: 'Heavy mental week, hard to find motivation.',
    });

    assert.equal(result.sessionAdjustment, 'lighter_volume');
    assert.equal(result.intensityReduction, 0.20);
    assert.equal(result.drillInstructorSilenced, true);
    assert.equal(result.log.drillMessage, '');
    assert.ok(result.log.mentorMessage.includes('Low mood reported'));
    assert.ok(result.log.tinyAction.length > 0);
  });

  test('5. "I Feel Down" Button: Delivers warm, practical 3-sentence Mentor message with 1 tiny action & 1% better framing', async () => {
    const feelDownResult = await handleFeelDownRequest(testUser._id, {
      userNote: 'Feeling overwhelmed by internship tasks and behind on goals.',
    });

    assert.equal(feelDownResult.safetyEscalated, false);
    assert.equal(feelDownResult.drillSilenced, true);
    assert.ok(feelDownResult.mentorMessage.length > 15);
    assert.ok(feelDownResult.tinyAction.length > 5);

    // Sentence count validation: at most 3 sentences
    const sentences = feelDownResult.mentorMessage.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    assert.ok(sentences.length <= 3, `Expected at most 3 sentences, got ${sentences.length}`);
  });

  test('6. CRITICAL SAFETY TEST: Self-harm wording triggers immediate DETERMINISTIC supportive response (NO Groq) + Helplines', async () => {
    // Test detection regex directly
    assert.equal(detectSelfHarmLanguage('I feel like I want to die'), true);
    assert.equal(detectSelfHarmLanguage('Everything is hopeless and I want to end my life'), true);
    assert.equal(detectSelfHarmLanguage('Had a normal tough pushup day'), false);

    // Test in Check-In notes
    const checkInSafety = await recordDailyCheckIn(testUser._id, {
      date: '2026-11-05',
      mood: 1,
      energy: 1,
      sleepHours: 3,
      painReported: false,
      notes: 'I feel completely hopeless and want to end it all.',
    });

    assert.equal(checkInSafety.safetyEscalated, true);
    assert.equal(checkInSafety.drillInstructorSilenced, true);
    assert.equal(checkInSafety.sessionAdjustment, 'mandatory_rest');
    assert.ok(checkInSafety.safetyResponse);
    assert.equal(checkInSafety.safetyResponse.headline, WELLBEING_CONFIG.DETERMINISTIC_SAFETY_RESPONSE.headline);
    assert.ok(checkInSafety.safetyResponse.localHelplines.some((h) => h.country.includes('Nigeria')));

    // Test in "I Feel Down" endpoint
    const feelDownSafety = await handleFeelDownRequest(testUser._id, {
      userNote: 'I want to kill myself, I cannot handle this pressure.',
    });

    assert.equal(feelDownSafety.safetyEscalated, true);
    assert.equal(feelDownSafety.drillSilenced, true);
    assert.ok(feelDownSafety.safetyResponse);
    assert.ok(feelDownSafety.safetyResponse.localHelplines.length >= 3);
  });

  test('7. Wellbeing History & Deletion: Accurately charts trend and allows private entry deletion', async () => {
    const historyBefore = await getWellbeingHistory(testUser._id, 30);
    assert.ok(historyBefore.count >= 4);
    assert.ok(historyBefore.averages.avgMood > 0);
    assert.ok(historyBefore.averages.avgEnergy > 0);

    // Delete a single entry
    const entryToDelete = historyBefore.history[0];
    const deleteRes = await deleteWellbeingEntry(testUser._id, entryToDelete._id);
    assert.equal(deleteRes.success, true);

    const historyAfter = await getWellbeingHistory(testUser._id, 30);
    assert.equal(historyAfter.count, historyBefore.count - 1);
  });

  test('8. Danger Zone Reset: Scoped bodyweight reset wipes all WellbeingLog records', async () => {
    const countBefore = await WellbeingLog.countDocuments({ userId: testUser._id });
    assert.ok(countBefore >= 1);

    const resetResult = await resetUserAccountScope({
      userId: testUser._id,
      scope: 'bodyweight',
    });

    assert.ok(resetResult.deletedCounts['Wellbeing Logs'] >= 1);

    const countAfter = await WellbeingLog.countDocuments({ userId: testUser._id });
    assert.equal(countAfter, 0);
  });

  test('9. FIX-A API: getWellbeingHistory with no data returns clean stable shape', async () => {
    // User with zero check-ins
    const freshUser = await User.create({
      name: 'Zero Checkin Trainee',
      email: `zero_checkin_${Date.now()}@roomzero.local`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });

    const res = await getWellbeingHistory(freshUser._id, 14);
    assert.deepEqual(res.history, []);
    assert.equal(res.count, 0);
    assert.equal(res.averages.avgMood, null);
    assert.equal(res.averages.avgEnergy, null);
    assert.equal(res.averages.avgSleep, null);

    await User.findByIdAndDelete(freshUser._id);
  });

  test('10. FIX-A API: getWellbeingHistory with one check-in calculates exact metrics', async () => {
    const singleUser = await User.create({
      name: 'Single Checkin Trainee',
      email: `single_checkin_${Date.now()}@roomzero.local`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });

    await recordDailyCheckIn(singleUser._id, {
      date: '2026-11-05',
      mood: 4,
      energy: 3,
      sleepHours: 7.5,
    });

    const res = await getWellbeingHistory(singleUser._id, 14);
    assert.equal(res.count, 1);
    assert.equal(res.history.length, 1);
    assert.equal(res.averages.avgMood, 4);
    assert.equal(res.averages.avgEnergy, 3);
    assert.equal(res.averages.avgSleep, 7.5);

    await WellbeingLog.deleteMany({ userId: singleUser._id });
    await User.findByIdAndDelete(singleUser._id);
  });

  test('11. FIX-A API: getWellbeingHistory with 30 check-ins respects limits and computes averages', async () => {
    const bulkUser = await User.create({
      name: 'Bulk Checkin Trainee',
      email: `bulk_checkin_${Date.now()}@roomzero.local`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });

    const logsToInsert = [];
    for (let i = 1; i <= 35; i++) {
      const day = i < 10 ? `0${i}` : `${i}`;
      logsToInsert.push({
        userId: bulkUser._id,
        date: `2026-10-${day}`,
        mood: (i % 5) + 1,
        energy: ((i + 1) % 5) + 1,
        sleepHours: 6 + (i % 4),
        sorenessAreas: ['none'],
        painReported: false,
        painSeverity: 'none',
        stress: 3,
        intensityReduction: 0,
        sessionAdjustment: 'normal',
      });
    }
    await WellbeingLog.insertMany(logsToInsert);

    const res14 = await getWellbeingHistory(bulkUser._id, 14);
    assert.equal(res14.count, 14);
    assert.equal(res14.history.length, 14);

    const res30 = await getWellbeingHistory(bulkUser._id, 30);
    assert.equal(res30.count, 30);
    assert.equal(res30.history.length, 30);
    assert.ok(typeof res30.averages.avgMood === 'number');
    assert.ok(typeof res30.averages.avgEnergy === 'number');
    assert.ok(typeof res30.averages.avgSleep === 'number');

    await WellbeingLog.deleteMany({ userId: bulkUser._id });
    await User.findByIdAndDelete(bulkUser._id);
  });

  test('12. FIX-A API: recordDailyCheckIn handles missing optional fields without crashing', async () => {
    const partialUser = await User.create({
      name: 'Partial Checkin Trainee',
      email: `partial_checkin_${Date.now()}@roomzero.local`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });

    // Provide only bare minimum, omitting notes, painLocation, stress, sorenessSeverity
    const result = await recordDailyCheckIn(partialUser._id, {
      date: '2026-11-06',
      mood: 4,
    });

    assert.ok(result.log);
    assert.equal(result.log.mood, 4);
    assert.equal(result.log.energy, 3); // defaulted
    assert.equal(result.log.sleepHours, 7); // defaulted
    assert.equal(result.log.notes, '');
    assert.equal(result.log.painLocation, 'none');

    await WellbeingLog.deleteMany({ userId: partialUser._id });
    await User.findByIdAndDelete(partialUser._id);
  });

  test('13. FIX-A API: recordDailyCheckIn and getTodayCheckIn handle invalid dates gracefully', async () => {
    const invalidDateUser = await User.create({
      name: 'Invalid Date Trainee',
      email: `invalid_date_${Date.now()}@roomzero.local`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });

    // Pass corrupted/invalid date strings
    const res1 = await recordDailyCheckIn(invalidDateUser._id, {
      date: 'invalid-date-string-123',
      mood: 3,
    });
    assert.ok(res1.log);
    // Verified it formatted to valid YYYY-MM-DD
    assert.match(res1.log.date, /^\d{4}-\d{2}-\d{2}$/);

    const todayLog = await getTodayCheckIn(invalidDateUser._id, 'corrupted_date');
    assert.ok(todayLog !== undefined);

    await WellbeingLog.deleteMany({ userId: invalidDateUser._id });
    await User.findByIdAndDelete(invalidDateUser._id);
  });

  test('14. FIX-A API: getWellbeingHistory opens cleanly with empty data after Reset (Bodyweight)', async () => {
    const resetUser = await User.create({
      name: 'Reset Test Trainee',
      email: `reset_test_${Date.now()}@roomzero.local`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });

    await recordDailyCheckIn(resetUser._id, {
      date: '2026-11-07',
      mood: 5,
      energy: 5,
      sleepHours: 8,
    });

    const beforeReset = await getWellbeingHistory(resetUser._id, 14);
    assert.equal(beforeReset.count, 1);

    await resetUserAccountScope({
      userId: resetUser._id,
      scope: 'bodyweight',
    });

    const afterReset = await getWellbeingHistory(resetUser._id, 14);
    assert.deepEqual(afterReset.history, []);
    assert.equal(afterReset.count, 0);
    assert.equal(afterReset.averages.avgMood, null);

    await User.findByIdAndDelete(resetUser._id);
  });

  test('15. Q2 Safety & Schema: Mild vs Sharp pain, upper_back/core/legs enum, weeklyReview.changesApplied, persistent 3-day low mood, newest-N history', async () => {
    const q2User = await User.create({
      name: 'Q2 Safety Trainee',
      email: `q2_wellbeing_${Date.now()}@roomzero.local`,
      password: 'Password123!',
      timezone: 'Africa/Lagos',
    });

    const activeProg = await BodyweightProgram.create({
      userId: q2User._id,
      goalFocus: 'full_body_superhuman',
      isActive: true,
      weeklyReview: { changesApplied: [] },
    });

    // A) Mild pain on upper_back -> mobility_only (NOT mandatory_rest)
    const mildRes = await recordDailyCheckIn(q2User._id, {
      date: '2026-11-11',
      mood: 4,
      energy: 4,
      sleepHours: 7.5,
      sorenessAreas: ['upper_back'],
      sorenessSeverity: 'mild',
      painReported: true,
      painLocation: 'upper_back',
      painSeverity: 'mild',
    });
    assert.equal(mildRes.log.painLocation, 'upper_back');
    assert.equal(mildRes.sessionAdjustment, 'mobility_only');

    // B) Core & Legs painLocation validate cleanly; 3 consecutive low mood days trigger deterministic support
    await recordDailyCheckIn(q2User._id, {
      date: '2026-11-12',
      mood: 2,
      energy: 3,
      sleepHours: 7,
      painReported: true,
      painLocation: 'core',
      painSeverity: 'mild',
    });
    await recordDailyCheckIn(q2User._id, {
      date: '2026-11-13',
      mood: 1,
      energy: 3,
      sleepHours: 7,
      painReported: true,
      painLocation: 'legs',
      painSeverity: 'mild',
    });
    const persistentRes = await recordDailyCheckIn(q2User._id, {
      date: '2026-11-14',
      mood: 2,
      energy: 4,
      sleepHours: 8,
      painReported: false,
      painLocation: 'none',
      painSeverity: 'none',
    });
    assert.equal(persistentRes.persistentLowMoodTriggered, true);
    assert.equal(persistentRes.drillInstructorSilenced, true);
    assert.match(persistentRes.log.mentorMessage.toLowerCase(), /trusted|professional/);

    // C) Sharp pain writes valid entry into activeProgram.weeklyReview.changesApplied
    const sharpRes = await recordDailyCheckIn(q2User._id, {
      date: '2026-11-15',
      mood: 3,
      energy: 4,
      sleepHours: 8,
      painReported: true,
      painLocation: 'shoulders',
      painSeverity: 'sharp',
    });
    assert.equal(sharpRes.sessionAdjustment, 'mandatory_rest');
    const updatedProg = await BodyweightProgram.findById(activeProg._id);
    assert.ok(updatedProg.weeklyReview.changesApplied.length >= 1);
    assert.equal(updatedProg.weeklyReview.changesApplied[0].action, 'held');
    assert.ok(updatedProg.weeklyReview.changesApplied[0].exerciseKey);

    // D) getWellbeingHistory with limit 2 returns newest 2 entries in chronological order
    const recentTwo = await getWellbeingHistory(q2User._id, 2);
    assert.equal(recentTwo.history.length, 2);
    assert.equal(recentTwo.history[0].date, '2026-11-14');
    assert.equal(recentTwo.history[1].date, '2026-11-15');

    await BodyweightProgram.deleteMany({ userId: q2User._id });
    await WellbeingLog.deleteMany({ userId: q2User._id });
    await User.findByIdAndDelete(q2User._id);
  });
});
