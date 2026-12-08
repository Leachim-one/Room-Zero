import mongoose from 'mongoose';

const workoutSetSchema = new mongoose.Schema(
  {
    setNumber: { type: Number, required: true },
    targetReps: { type: Number, default: 10, min: 0 },
    actualReps: { type: Number, default: 0, min: 0 },
    targetHoldSec: { type: Number, default: 0, min: 0 },
    actualHoldSec: { type: Number, default: 0, min: 0 },
    rpe: { type: Number, min: 1, max: 10, default: null },
    completed: { type: Boolean, default: true },
    restSkipped: { type: Boolean, default: false },
    shortenedRest: { type: Boolean, default: false },
    actualRestSec: { type: Number, default: null },
  },
  { _id: false }
);

const sessionExerciseSchema = new mongoose.Schema(
  {
    exerciseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exercise' },
    exerciseKey: { type: String, required: true },
    name: { type: String, required: true },
    muscleGroup: { type: String, required: true },
    isIsometric: { type: Boolean, default: false },
    sets: [workoutSetSchema],
    exerciseEffort: { type: Number, min: 1, max: 10, default: null },
    formBrokeDown: { type: Boolean, default: false },
    verificationStatus: {
      type: String,
      enum: ['verified', 'unverified_as_prescribed'],
      default: 'verified',
    },
    swappedFrom: { type: String, default: null },
    skipped: { type: Boolean, default: false },
    feedback: {
      difficulty: {
        type: String,
        enum: ['too_easy', 'right', 'too_hard'],
        default: 'right',
      },
      enjoyment: {
        type: Number,
        min: 1,
        max: 5,
        default: 4,
      },
      discomfort: {
        type: String,
        enum: ['none', 'mild', 'sharp'],
        default: 'none',
      },
      discomfortArea: {
        type: String,
        default: null,
      },
      completedReps: {
        type: String,
        enum: ['yes', 'mostly', 'no'],
        default: 'yes',
      },
    },
  },
  { _id: false }
);

const workoutSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    muscleGroup: {
      type: String,
      required: true,
      index: true,
    },
    programName: {
      type: String,
      required: true,
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    durationMin: {
      type: Number,
      default: 30,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    exercises: [sessionExerciseSchema],
    overallRPE: {
      type: Number,
      min: 1,
      max: 10,
      default: 7,
    },
    sessionLoad: {
      type: Number,
      default: 0,
    },
    rpeMode: {
      type: String,
      enum: ['quick', 'detailed'],
      default: 'quick',
    },
    shortenedRestSetsCount: {
      type: Number,
      default: 0,
    },
    hasUnverifiedAsPrescribed: {
      type: Boolean,
      default: false,
    },
    overallEnergy: {
      type: Number,
      min: 1,
      max: 5,
      default: 3,
    },
    feedbacksApplied: [
      {
        exerciseKey: String,
        action: String,
        reason: String,
      },
    ],
    adaptationResult: {
      previousLevel: Number,
      newLevel: Number,
      volumeAdjustmentPct: Number,
      recommendation: String,
      deloadRecommended: Boolean,
    },
    notes: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['in-progress', 'completed', 'abandoned'],
      default: 'in-progress',
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

workoutSessionSchema.index({ userId: 1, date: -1 });

export const WorkoutSession = mongoose.model('WorkoutSession', workoutSessionSchema);
