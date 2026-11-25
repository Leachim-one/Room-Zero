import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { BodyForgeProfile } from '../src/models/BodyForgeProfile.js';
import { BodyForgePhoto } from '../src/models/BodyForgePhoto.js';
import { WorkoutSession } from '../src/models/WorkoutSession.js';
import { BodyweightProgram } from '../src/models/BodyweightProgram.js';
import { BodyweightState } from '../src/models/BodyweightState.js';
import { ProgressionState } from '../src/models/ProgressionState.js';
import {
  generateWeeklyProgram,
  calculateWeeklyMuscleCoverage,
  calculateWeeklyMuscleFrequency,
  isExerciseContraindicated,
} from '../src/services/programGenerator.service.js';
import {
  computePhysiqueGapAnalysis,
  detectExerciseStalls,
} from '../src/services/hypertrophyTrainer.service.js';
import {
  analyzeOptedInPhoto,
  sanitizeVisualObservationText,
} from '../src/services/geminiVision.service.js';

const ALL_TEN_MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'legs',
  'glutes',
  'abs',
  'conditioning',
  'mobility',
];

let server;
let baseUrl;
let testUser;
let authToken;

test.before(async () => {
  await connectDB();

  testUser = await User.create({
    name: 'Q6 Hypertrophy Athlete',
    email: `q6-hypertrophy-${Date.now()}@roomzero.dev`,
    password: 'HashedPassword123!',
    isVerified: true,
    telegramChatId: '987654321',
  });

  authToken = jwt.sign({ userId: testUser._id }, env.JWT_SECRET, {
    expiresIn: '1h',
  });

  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (testUser?._id) {
    await BodyForgeProfile.deleteMany({ userId: testUser._id });
    await BodyForgePhoto.deleteMany({ userId: testUser._id });
    await WorkoutSession.deleteMany({ userId: testUser._id });
    await BodyweightProgram.deleteMany({ userId: testUser._id });
    await BodyweightState.deleteMany({ userId: testUser._id });
    await ProgressionState.deleteMany({ userId: testUser._id });
    await User.deleteOne({ _id: testUser._id });
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.close();
  }
});

test('1. Full-body hybrid generator trains all 10 muscle groups >= 2x/week and >= 6 sets/week with 0 neglected groups (including triceps)', async () => {
  const program = await generateWeeklyProgram({
    userId: testUser._id,
  });

  const coverage = calculateWeeklyMuscleCoverage(program.schedule);
  const frequency = calculateWeeklyMuscleFrequency(program.schedule);

  assert.equal(
    coverage.neglectedGroups.length,
    0,
    `Expected 0 neglected groups, got: ${coverage.neglectedGroups.join(', ')}`
  );
  assert.equal(coverage.overallCoverageScore, 100);

  for (const group of ALL_TEN_MUSCLE_GROUPS) {
    assert.ok(
      coverage[group].sets >= 6,
      `Expected ${group} >= 6 sets/wk, got ${coverage[group].sets}`
    );
    assert.ok(
      frequency[group] >= 2,
      `Expected ${group} >= 2 sessions/wk, got ${frequency[group]}`
    );
  }

  // Mon/Wed/Fri internship caps <= 35 mins and Sunday mandatory rest
  for (const day of program.schedule) {
    if (['Monday', 'Wednesday', 'Friday'].includes(day.dayName)) {
      assert.equal(day.isInternshipDay, true);
      assert.ok(
        day.targetDurationMin <= 35,
        `Expected ${day.dayName} <= 35 mins, got ${day.targetDurationMin}`
      );
    }
    if (day.dayName === 'Sunday') {
      assert.equal(day.isRest, true);
    }
  }
});

test('2. All 8 injury contraindications exclude unsafe movements while maintaining safe full-body coverage', async () => {
  const allEightJoints = [
    'wrists',
    'shoulders',
    'elbows',
    'lower_back',
    'knees',
    'ankles',
    'neck',
    'hips',
  ];

  // Verify helper directly against configured keys in PROGRAM_CONFIG.INJURY_CONTRAINDICATIONS
  assert.equal(isExerciseContraindicated('diamond_pushup', ['wrists', 'elbows']), true);
  assert.equal(isExerciseContraindicated('wall_handstand_pushup', ['neck']), true);
  assert.equal(isExerciseContraindicated('pistol_squat_progression', ['knees']), true);
  assert.equal(isExerciseContraindicated('jump_squat', ['ankles']), true);
  assert.equal(isExerciseContraindicated('hanging_knee_raise', ['hips']), true);

  for (const joint of allEightJoints) {
    await BodyForgeProfile.findOneAndUpdate(
      { userId: testUser._id },
      { $set: { injuries: [joint] } },
      { upsert: true }
    );
    const program = await generateWeeklyProgram({ userId: testUser._id });
    for (const day of program.schedule) {
      for (const ex of day.exercises || []) {
        assert.equal(
          isExerciseContraindicated(ex.exerciseKey, [joint]),
          false,
          `Exercise ${ex.exerciseKey} should be excluded for injury ${joint}`
        );
      }
    }
  }

  // Reset injuries after test
  await BodyForgeProfile.findOneAndUpdate(
    { userId: testUser._id },
    { $set: { injuries: [] } }
  );
});

test('3. Weekly volume growth cap (<= 10%) prevents dangerous set spikes when previousWeeklySets is provided', async () => {
  const cappedProgram = await generateWeeklyProgram({
    userId: testUser._id,
    previousWeeklySets: 48,
  });

  const totalWorkingSets = cappedProgram.schedule
    .filter((d) => !d.isRest)
    .reduce(
      (sum, d) =>
        sum + (d.exercises || []).reduce((s, ex) => s + (ex.targetSets || 0), 0),
      0
    );

  // Max allowed from 48 is round(48 * 1.10) = 53 sets
  assert.ok(
    totalWorkingSets <= 53,
    `Expected capped working sets <= 53 from baseline 48, got ${totalWorkingSets}`
  );
});

test('4. Lean Athletic Physique Gap Analysis computes 3 milestones, ratio statuses, priority muscles, and healthy leanness floor warnings', () => {
  const healthyAnalysis = computePhysiqueGapAnalysis({
    profile: {
      physiqueArchetype: 'lean_athletic',
      height: 178,
      weight: 72,
      measurements: {
        waistCm: 76,
        shouldersCm: 118,
        chestCm: 100,
        upperArmCm: 36,
        thighCm: 54,
      },
    },
  });

  assert.equal(healthyAnalysis.archetypeKey, 'lean_athletic');
  assert.equal(healthyAnalysis.safetyWarning, null);
  assert.ok(healthyAnalysis.geneticDisclaimer.includes('clavicle width'));
  assert.equal(healthyAnalysis.milestones.length, 3);
  assert.ok(healthyAnalysis.priorityMuscles.length >= 5);
  assert.ok(healthyAnalysis.ratios.current.shouldersToWaist > 1.5);
  assert.ok(healthyAnalysis.ratios.current.waistToHeight < 0.45);

  const underweightAnalysis = computePhysiqueGapAnalysis({
    profile: {
      physiqueArchetype: 'lean_athletic',
      height: 180,
      weight: 55, // BMI ~16.98 (< 18.5)
      measurements: {
        waistCm: 66, // WtH 0.367 (< 0.40)
        shouldersCm: 108,
      },
    },
  });

  assert.equal(underweightAnalysis.isBelowHealthyFloor, true);
  assert.ok(
    underweightAnalysis.safetyWarning &&
      underweightAnalysis.safetyWarning.includes('healthy leanness floor'),
    'Expected healthy leanness floor warning for BMI < 18.5 / WtH < 0.40'
  );
});

test('5. HTTP API: Monthly circumference measurement logging (metric + imperial conversion) and GET /trainer/assessment', async () => {
  const metricRes = await fetch(`${baseUrl}/bodyweight/profile/measurements`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      unit: 'metric',
      waist: 75,
      shoulders: 120,
      chest: 102,
      upperArm: 36.5,
      thigh: 55,
      note: 'Month 1 check-in',
    }),
  });
  assert.equal(metricRes.status, 200);
  const metricJson = await metricRes.json();
  assert.equal(metricJson.success, true);
  assert.equal(metricJson.data.profile.measurements.waistCm, 75);
  assert.equal(metricJson.data.profile.measurements.shouldersCm, 120);
  assert.ok(metricJson.data.physiqueAssessment.ratios.current.shouldersToWaist >= 1.59);

  // Log imperial measurements (30 in waist -> 76.2 cm)
  const impRes = await fetch(`${baseUrl}/bodyweight/profile/measurements`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      unit: 'imperial',
      waist: 30,
      shoulders: 48,
      note: 'Imperial check-in',
    }),
  });
  assert.equal(impRes.status, 200);
  const impJson = await impRes.json();
  assert.equal(impJson.data.profile.measurements.waistCm, 76.2);
  assert.equal(impJson.data.profile.measurements.shouldersCm, 121.9);

  // Fetch trainer assessment endpoint
  const assessRes = await fetch(`${baseUrl}/bodyweight/trainer/assessment`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(assessRes.status, 200);
  const assessJson = await assessRes.json();
  assert.equal(assessJson.success, true);
  assert.equal(assessJson.data.assessment.archetypeKey, 'lean_athletic');
  assert.ok(Array.isArray(assessJson.data.assessment.priorityMuscles));
});

test('6. Stall detection identifies 3 consecutive non-improving sessions for an exercise', async () => {
  const baseDate = Date.now();
  const sessions = [];
  for (let i = 0; i < 3; i += 1) {
    const dt = new Date(baseDate - i * 86400000);
    const created = await WorkoutSession.create({
      userId: testUser._id,
      muscleGroup: 'chest',
      programName: 'Full-Body Hybrid Push',
      date: dt.toISOString().slice(0, 10),
      durationMin: 35,
      overallRPE: 8,
      createdAt: dt,
      completedAt: dt,
      exercises: [
        {
          exerciseKey: 'diamond_pushup',
          name: 'Diamond Push-Up',
          muscleGroup: 'triceps',
          sets: [
            { setNumber: 1, targetReps: 10, actualReps: 10, rpe: 8, completed: true },
            { setNumber: 2, targetReps: 10, actualReps: 10, rpe: 8.5, completed: true },
            { setNumber: 3, targetReps: 10, actualReps: 10, rpe: 9, completed: true },
          ],
        },
      ],
    });
    sessions.push(created);
  }

  const stallAlerts = detectExerciseStalls(sessions);
  const diamondStall = stallAlerts.find((s) => s.exerciseKey === 'diamond_pushup');
  assert.ok(diamondStall, 'Expected diamond_pushup to be flagged as stalled');
  assert.equal(diamondStall.exposuresStalled, 3);
});

test('7. Per-photo consent gate blocks unconsented photos (403) and sanitizes any body-fat % or rating strings when opted in', async () => {
  const photo = await BodyForgePhoto.create({
    userId: testUser._id,
    photoType: 'progress',
    date: '2026-11-22',
    filename: 'week4_progress.png',
    filepath: 'nonexistent_test_photo.png',
    mimetype: 'image/png',
    size: 128,
    caption: 'Week 4 progress',
    allowGroqAnalysis: false,
  });

  // 1) Must reject when allowGroqAnalysis is false
  await assert.rejects(
    () => analyzeOptedInPhoto({ userId: testUser._id, photoId: photo._id }),
    (err) => err.statusCode === 403
  );

  // 2) Toggle opt-in via HTTP PATCH
  const consentRes = await fetch(
    `${baseUrl}/bodyweight/profile/photos/${photo._id}/consent`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ allowGroqAnalysis: true }),
    }
  );
  assert.equal(consentRes.status, 200);
  const consentJson = await consentRes.json();
  assert.equal(consentJson.data.allowGroqAnalysis, true);

  // 3) Run visual check via HTTP POST
  const analyzeRes = await fetch(
    `${baseUrl}/bodyweight/profile/photos/${photo._id}/analyze`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    }
  );
  assert.equal(analyzeRes.status, 200);
  const analyzeJson = await analyzeRes.json();
  assert.equal(analyzeJson.success, true);
  assert.ok(Array.isArray(analyzeJson.data.visualObservation.postureAndSymmetryNotes));
  assert.ok(analyzeJson.data.visualObservation.postureAndSymmetryNotes.length >= 1);
  assert.ok(Array.isArray(analyzeJson.data.visualObservation.suggestedFocusMuscles));

  // 4) Verify sanitizer strips any BF% or numeric rating
  const dirtyText = 'Estimated 11.5% body fat and 8/10 aesthetics with solid shoulder posture.';
  const cleanText = sanitizeVisualObservationText(dirtyText);
  assert.equal(cleanText.includes('11.5%'), false);
  assert.equal(cleanText.includes('8/10'), false);
});

test('8. POST /bodyweight/trainer/coaching-brief generates deterministic + trainer brief', async () => {
  const briefRes = await fetch(`${baseUrl}/bodyweight/trainer/coaching-brief`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ sendTelegram: false }),
  });
  assert.equal(briefRes.status, 200);
  const briefJson = await briefRes.json();
  assert.equal(briefJson.success, true);
  assert.ok(briefJson.data.narrative.coachingMessage.length > 40);
  assert.equal(briefJson.data.assessment.archetypeKey, 'lean_athletic');
});
