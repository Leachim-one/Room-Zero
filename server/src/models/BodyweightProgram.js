import mongoose from 'mongoose';

const plannedExerciseSchema = new mongoose.Schema(
  {
    exerciseKey: { type: String, required: true },
    name: { type: String, required: true },
    muscleGroup: { type: String, required: true },
    tier: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'elite'],
      default: 'beginner',
    },
    isIsometric: { type: Boolean, default: false },
    targetSets: { type: Number, required: true, default: 3 },
    targetReps: { type: Number, default: 10 },
    targetHoldSec: { type: Number, default: 0 },
    restSec: { type: Number, default: 60 },
    tempo: { type: String, default: '2-0-2-0' },
    notes: { type: String, default: '' },
    isOptionalImprovised: { type: Boolean, default: false },
  },
  { _id: false }
);

const dailyProgramDaySchema = new mongoose.Schema(
  {
    dayIndex: { type: Number, required: true, min: 0, max: 6 }, // 0 = Sun, 1 = Mon ... 6 = Sat
    dayName: { type: String, required: true },
    muscleGroup: { type: String, required: true },
    secondaryMuscle: { type: String, default: null },
    sessionType: { type: String, required: true },
    targetDurationMin: { type: Number, required: true },
    isInternshipDay: { type: Boolean, default: false },
    focus: { type: String, required: true },
    tagline: { type: String, default: '' },
    isRest: { type: Boolean, default: false },
    exercises: [plannedExerciseSchema],
    cardioBlock: {
      title: { type: String, default: '' },
      type: { type: String, default: 'none' },
      durationMin: { type: Number, default: 0 },
      intensity: { type: String, default: 'moderate' },
      description: { type: String, default: '' },
    },
    mobilityBlock: {
      title: { type: String, default: '' },
      durationMin: { type: Number, default: 10 },
      drills: [{ type: String }],
    },
  },
  { _id: false }
);

const muscleGroupCoverageItemSchema = new mongoose.Schema(
  {
    sets: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['optimal', 'adequate', 'neglected'],
      default: 'adequate',
    },
  },
  { _id: false }
);

const planChangeSchema = new mongoose.Schema(
  {
    exerciseKey: { type: String, required: true },
    exerciseName: { type: String, required: true },
    action: {
      type: String,
      enum: ['progressed', 'regressed', 'swapped', 'rest_adjusted', 'deload', 'held'],
      required: true,
    },
    reason: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const bodyweightProgramSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    goal: {
      type: String,
      required: true,
      default: 'superhuman',
    },
    focusAreas: [{ type: String }],
    daysPerWeek: {
      type: Number,
      default: 4,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
    schedule: [dailyProgramDaySchema],
    muscleCoverage: {
      chest: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      back: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      shoulders: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      biceps: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      triceps: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      legs: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      glutes: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      abs: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      conditioning: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      mobility: { type: muscleGroupCoverageItemSchema, default: () => ({ sets: 0, status: 'adequate' }) },
      neglectedGroups: [{ type: String }],
      overallCoverageScore: { type: Number, default: 100 },
    },
    consistency: {
      scorePercent: { type: Number, default: 100 },
      completedSessionsCount: { type: Number, default: 0 },
      plannedSessionsCount: { type: Number, default: 0 },
      missedSessionsCount: { type: Number, default: 0 },
      status: { type: String, default: 'consistent' },
    },
    weeklyReview: {
      summary: { type: String, default: 'Baseline weekly plan active.' },
      changesApplied: [planChangeSchema],
      mentorComment: { type: String, default: '' },
      drillInstructorComment: { type: String, default: '' },
      drillInstructorSilent: { type: Boolean, default: false },
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

bodyweightProgramSchema.index({ userId: 1, isActive: 1 });

export const BodyweightProgram = mongoose.model('BodyweightProgram', bodyweightProgramSchema);
