import mongoose from 'mongoose';

const workoutSetSchema = new mongoose.Schema(
  {
    setNumber: { type: Number, required: true },
    targetReps: { type: Number, default: 10 },
    actualReps: { type: Number, default: 0 },
    targetHoldSec: { type: Number, default: 0 },
    actualHoldSec: { type: Number, default: 0 },
    rpe: { type: Number, min: 1, max: 10, default: 7 },
    completed: { type: Boolean, default: true },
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
    swappedFrom: { type: String, default: null },
    skipped: { type: Boolean, default: false },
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
  },
  {
    timestamps: true,
  }
);

workoutSessionSchema.index({ userId: 1, date: -1 });

export const WorkoutSession = mongoose.model('WorkoutSession', workoutSessionSchema);
