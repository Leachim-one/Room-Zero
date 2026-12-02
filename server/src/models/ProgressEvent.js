import mongoose from 'mongoose';

export const PROGRESS_MODULES = [
  'cs',
  'chess',
  'languages',
  'igbo',
  'writing',
  'drills',
  'bodyweight',
  'cardio',
  'reading',
];

export const PROGRESS_KINDS = [
  'session_completed',
  'attempt',
  'level_change',
  'metric',
];

const progressEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    module: {
      type: String,
      required: true,
      enum: PROGRESS_MODULES,
      index: true,
    },
    page: {
      type: String,
      required: true,
      trim: true,
      maxLength: 120,
    },
    kind: {
      type: String,
      required: true,
      enum: PROGRESS_KINDS,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    localDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    timezone: {
      type: String,
      default: 'Africa/Lagos',
    },
    durationSec: {
      type: Number,
      min: 0,
      default: undefined,
    },
    passed: {
      type: Boolean,
      default: undefined,
    },
    score: {
      type: Number,
      default: undefined,
    },
    metrics: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    meta: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    dedupeKey: {
      type: String,
      trim: true,
      maxLength: 180,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

progressEventSchema.index({ userId: 1, date: -1 });
progressEventSchema.index({ userId: 1, module: 1, localDate: -1 });
progressEventSchema.index(
  { userId: 1, dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: 'string' } },
  }
);

export const ProgressEvent = mongoose.model('ProgressEvent', progressEventSchema);
