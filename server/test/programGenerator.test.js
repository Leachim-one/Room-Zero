import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { Exercise } from '../src/models/Exercise.js';
import { BodyForgeProfile } from '../src/models/BodyForgeProfile.js';
import { BodyweightState } from '../src/models/BodyweightState.js';
import { WorkoutSession } from '../src/models/WorkoutSession.js';
import { BodyweightProgram } from '../src/models/BodyweightProgram.js';
import { INITIAL_EXERCISES } from '../src/seeds/seedExercises.js';
import {
  generateWeeklyProgram,
  getActiveProgram,
  calculateConsistencyScore,
  calculateWeeklyMuscleCoverage,
  applyPostWorkoutFeedback,
  updateCombineBenchmark,
  generateDevImprovementReport,
} from '../src/services/programGenerator.service.js';
import { resetUserAccountScope } from '../src/config/modules.js';
import { PROGRAM_CONFIG } from '../src/config/programGeneratorConfig.js';
import { getTodayDateString } from '../src/utils/dates.js';

describe('BF-5: Program Generator, Auto-Difficulty, Post-Workout Feedback & Dev Notes', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    // Seed exercises if empty
    const count = await Exercise.countDocuments();
    if (count === 0) {
      await Exercise.insertMany(INITIAL_EXERCISES);
    }

    testUser = await User.findOne({ email: 'trainee_bf5_suite@roomzero.local' });

    if (!testUser) {
      testUser = await User.create({
        name: 'BF5 Program Trainee',
        email: 'trainee_bf5_suite@roomzero.local',
        password: 'Password123!',
        timezone: 'Africa/Lagos',
      });
    }

    await BodyweightProgram.deleteMany({ userId: testUser._id });
    await WorkoutSession.deleteMany({ userId: testUser._id });
    await BodyweightState.deleteMany({ userId: testUser._id });
    await BodyForgeProfile.deleteMany({ userId: testUser._id });
  });

  after(async () => {
    if (testUser) {
      await BodyweightProgram.deleteMany({ userId: testUser._id });
      await WorkoutSession.deleteMany({ userId: testUser._id });
      await BodyweightState.deleteMany({ userId: testUser._id });
      await BodyForgeProfile.deleteMany({ userId: testUser._id });
    }
    await mongoose.disconnect();
  });

  test('1. Program Generator inputs & output structure: Respects internship schedule Mon/Wed/Fri', async () => {
    // Configure trainee profile
    await BodyForgeProfile.create({
      userId: testUser._id,
      primaryGoal: 'superhuman',
      focusAreas: ['chest', 'back'],
      daysPerWeek: 4,
      injuries: ['wrists'], // Should filter out diamond pushups
    });

    const program = await generateWeeklyProgram({ userId: testUser._id });

    assert.ok(program);
    assert.equal(program.schedule.length, 7);
    assert.equal(program.goal, 'superhuman');

    // Verify Mon/Wed/Fri internship constraints
    const mon = program.schedule.find((d) => d.dayName === 'Monday');
    const wed = program.schedule.find((d) => d.dayName === 'Wednesday');
    const fri = program.schedule.find((d) => d.dayName === 'Friday');
    const sun = program.schedule.find((d) => d.dayName === 'Sunday');

    assert.equal(mon.isInternshipDay, true);
    assert.ok(mon.targetDurationMin <= 35, 'Monday must be 30-35 min for internship');
    assert.equal(wed.isInternshipDay, true);
    assert.ok(wed.targetDurationMin <= 35, 'Wednesday must be 30-35 min for internship');
    assert.equal(fri.isInternshipDay, true);
    assert.ok(fri.targetDurationMin <= 35, 'Friday must be 30-35 min for internship');

    // Sunday mandatory rest
    assert.equal(sun.isRest, true);
    assert.equal(sun.muscleGroup, 'rest');
    assert.equal(sun.exercises.length, 0);
    assert.ok(sun.mobilityBlock.drills.length > 0);

    // Verify injury filter: wrist injury must exclude diamond pushup
    const allExKeys = mon.exercises.map((e) => e.exerciseKey);
    assert.equal(allExKeys.includes('diamond_pushup'), false, 'Diamond pushup must be excluded due to wrist limitation');
  });

  test('2. Goal-Specific Blueprints: Bulk vs Lose Weight conditioning and volume allocations', async () => {
    // Test Lose Weight goal (high conditioning)
    await BodyForgeProfile.findOneAndUpdate(
      { userId: testUser._id },
      { primaryGoal: 'lose_weight' },
      { new: true }
    );

    const loseWeightProg = await generateWeeklyProgram({ userId: testUser._id });
    const monLose = loseWeightProg.schedule.find((d) => d.dayName === 'Monday');
    assert.ok(monLose.cardioBlock.durationMin >= 10);
    assert.equal(monLose.cardioBlock.intensity, 'high');

    // Test Bulk goal (low cardio, higher volume)
    await BodyForgeProfile.findOneAndUpdate(
      { userId: testUser._id },
      { primaryGoal: 'bulk' },
      { new: true }
    );

    const bulkProg = await generateWeeklyProgram({ userId: testUser._id });
    const monBulk = bulkProg.schedule.find((d) => d.dayName === 'Monday');
    assert.equal(monBulk.cardioBlock.intensity, 'low');
  });

  test('3. Weekly Muscle-Coverage Tracker: Evaluates coverage and flags neglected groups', () => {
    // Create mock schedule with only chest exercises
    const mockSchedule = [
      {
        dayIndex: 1,
        dayName: 'Monday',
        isRest: false,
        exercises: [
          { exerciseKey: 'standard_pushup', muscleGroup: 'chest', targetSets: 4 },
          { exerciseKey: 'wide_pushup', muscleGroup: 'chest', targetSets: 3 },
        ],
        cardioBlock: { type: 'intervals' },
        mobilityBlock: { drills: ['stretch'] },
      },
      {
        dayIndex: 0,
        dayName: 'Sunday',
        isRest: true,
        exercises: [],
        cardioBlock: { type: 'none' },
        mobilityBlock: { drills: ['rest'] },
      },
    ];

    const coverage = calculateWeeklyMuscleCoverage(mockSchedule);

    assert.ok(coverage.chest.sets >= 7);
    assert.equal(coverage.chest.status, 'optimal');
    // Legs were never trained in this mock schedule, so legs must be flagged neglected
    assert.equal(coverage.legs.status, 'neglected');
    assert.ok(coverage.neglectedGroups.includes('legs'));
    assert.ok(coverage.overallCoverageScore < 100);
  });

  test('4. Consistency Score: Evaluates planned vs completed sessions over 4 weeks', async () => {
    // 0 sessions completed -> score 0
    const initialConsistency = await calculateConsistencyScore(testUser._id, 4);
    assert.equal(initialConsistency.completedSessionsCount, 0);
    assert.equal(initialConsistency.scorePercent, 0);

    // Create 3 completed sessions
    for (let i = 0; i < 3; i++) {
      await WorkoutSession.create({
        userId: testUser._id,
        muscleGroup: 'chest',
        programName: 'Body Forge // CHEST',
        date: `2026-11-0${i + 1}`,
        durationMin: 30,
        status: 'completed',
        completedAt: new Date(),
      });
    }

    const updatedConsistency = await calculateConsistencyScore(testUser._id, 4);
    assert.equal(updatedConsistency.completedSessionsCount, 3);
    assert.ok(updatedConsistency.scorePercent > 0);
  });

  test('5. Post-Workout Feedback - Sharp Pain: Regresses exercise, suggests rest, silences Drill Instructor', async () => {
    const todayStr = getTodayDateString('Africa/Lagos');

    const session = await WorkoutSession.create({
      userId: testUser._id,
      muscleGroup: 'chest',
      programName: 'Body Forge // CHEST',
      date: todayStr,
      durationMin: 30,
      exercises: [
        {
          exerciseKey: 'standard_pushup',
          name: 'Standard Push-Up',
          muscleGroup: 'chest',
          sets: [{ setNumber: 1, targetReps: 10, actualReps: 10, completed: true }],
        },
      ],
      status: 'completed',
    });

    const feedbackResult = await applyPostWorkoutFeedback(testUser._id, {
      sessionId: session._id,
      overallRPE: 8,
      overallEnergy: 3,
      exerciseFeedbacks: [
        {
          exerciseKey: 'standard_pushup',
          difficulty: 'right',
          enjoyment: 4,
          discomfort: 'sharp',
          discomfortArea: 'shoulders',
          completedReps: 'yes',
        },
      ],
      notes: 'Felt a sharp pinch in right front shoulder on rep 8.',
    });

    assert.equal(feedbackResult.hasSharpPain, true);
    assert.equal(feedbackResult.painArea, 'shoulders');
    assert.ok(feedbackResult.appliedChanges.length >= 1);
    assert.equal(feedbackResult.appliedChanges[0].action, 'regressed');

    // Confirm Drill Instructor is SILENCED due to pain
    assert.equal(feedbackResult.program.weeklyReview.drillInstructorSilent, true);
    assert.match(feedbackResult.program.weeklyReview.mentorComment, /never through pain/i);
  });

  test('6. Post-Workout Feedback - 2x Too Easy: Progresses exercise along progression chain', async () => {
    const todayStr = getTodayDateString('Africa/Lagos');

    // Prior session had wall_pushup rated too_easy
    await WorkoutSession.create({
      userId: testUser._id,
      muscleGroup: 'chest',
      programName: 'Body Forge // CHEST PREV',
      date: '2026-11-06',
      durationMin: 30,
      exercises: [
        {
          exerciseKey: 'wall_pushup',
          name: 'Wall Push-Up',
          muscleGroup: 'chest',
          feedback: { difficulty: 'too_easy', enjoyment: 4, discomfort: 'none', completedReps: 'yes' },
          sets: [{ setNumber: 1, targetReps: 12, actualReps: 12, completed: true }],
        },
      ],
      status: 'completed',
      completedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });

    // Current session also has wall_pushup rated too_easy
    const currentSession = await WorkoutSession.create({
      userId: testUser._id,
      muscleGroup: 'chest',
      programName: 'Body Forge // CHEST CURRENT',
      date: todayStr,
      durationMin: 30,
      exercises: [
        {
          exerciseKey: 'wall_pushup',
          name: 'Wall Push-Up',
          muscleGroup: 'chest',
          sets: [{ setNumber: 1, targetReps: 12, actualReps: 12, completed: true }],
        },
      ],
      status: 'completed',
    });

    const feedbackResult = await applyPostWorkoutFeedback(testUser._id, {
      sessionId: currentSession._id,
      overallRPE: 6,
      overallEnergy: 4,
      exerciseFeedbacks: [
        {
          exerciseKey: 'wall_pushup',
          difficulty: 'too_easy',
          enjoyment: 5,
          discomfort: 'none',
          completedReps: 'yes',
        },
      ],
    });

    const progressedChange = feedbackResult.appliedChanges.find((c) => c.action === 'progressed');
    assert.ok(progressedChange, 'Expected exercise to progress after 2x consecutive too_easy');
    assert.match(progressedChange.reason, /progression chain/i);
  });

  test('7. Post-Workout Feedback - Low Enjoyment: Swaps exercise for alternative at same tier', async () => {
    const todayStr = getTodayDateString('Africa/Lagos');

    const session = await WorkoutSession.create({
      userId: testUser._id,
      muscleGroup: 'chest',
      programName: 'Body Forge // CHEST',
      date: todayStr,
      durationMin: 30,
      exercises: [
        {
          exerciseKey: 'standard_pushup',
          name: 'Standard Push-Up',
          muscleGroup: 'chest',
          sets: [{ setNumber: 1, targetReps: 10, actualReps: 10, completed: true }],
        },
      ],
      status: 'completed',
    });

    const feedbackResult = await applyPostWorkoutFeedback(testUser._id, {
      sessionId: session._id,
      overallRPE: 7,
      overallEnergy: 4,
      exerciseFeedbacks: [
        {
          exerciseKey: 'standard_pushup',
          difficulty: 'right',
          enjoyment: 2, // Low enjoyment <= 2 triggers swap
          discomfort: 'none',
          completedReps: 'yes',
        },
      ],
    });

    const swapChange = feedbackResult.appliedChanges.find((c) => c.action === 'swapped');
    assert.ok(swapChange, 'Expected low enjoyment to trigger alternative exercise swap');
    assert.match(swapChange.reason, /Low enjoyment reported/i);
  });

  test('8. Combine Benchmark Assessment: Updates pushups, rows, squats, plank and recalculates program', async () => {
    const { profile, program } = await updateCombineBenchmark(testUser._id, {
      pushupsMax: 25,
      pullupsMax: 8,
      squatsMax: 40,
      plankSec: 90,
    });

    assert.equal(profile.combineResults.pushupsMax, 25);
    assert.equal(profile.combineResults.pullupsMax, 8);
    assert.equal(profile.combineResults.squatsMax, 40);
    assert.equal(profile.combineResults.plankSec, 90);
    assert.ok(program);
  });

  test('9. Dev Feedback Report: Generates structured Markdown prompt for Antigravity with problem counts', async () => {
    const report = await generateDevImprovementReport(testUser._id);

    assert.ok(report.markdown);
    assert.match(report.markdown, /# Body Forge Dev Feedback & Progression Tuning Report/i);
    assert.match(report.markdown, /Observed Patterns & Feedback Counts/i);
    assert.match(report.markdown, /Suggested Acceptance Criteria for Antigravity/i);
    assert.ok(report.metrics.sessionsCount >= 1);
  });

  test('10. Danger Zone Reset: Scoped bodyweight reset wipes all BodyweightProgram records', async () => {
    const countBefore = await BodyweightProgram.countDocuments({ userId: testUser._id });
    assert.ok(countBefore >= 1);

    const resetResult = await resetUserAccountScope({
      userId: testUser._id,
      scope: 'bodyweight',
    });

    assert.ok(resetResult.deletedCounts['Workout Programs'] >= 1);

    const countAfter = await BodyweightProgram.countDocuments({ userId: testUser._id });
    assert.equal(countAfter, 0);
  });
});
