import mongoose from 'mongoose';

const attemptQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    prompt: { type: String, required: true },
    expectedAnswer: { type: mongoose.Schema.Types.Mixed, required: true },
    submittedAnswer: { type: mongoose.Schema.Types.Mixed, default: null },
    isCorrect: { type: Boolean, default: null },
    clientElapsedMs: { type: Number, default: 0 },
    questionTimeLimitMs: { type: Number, required: true },
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    track: {
      type: String,
      required: true,
      enum: ['maths', 'french_spelling', 'french_writing'],
      index: true,
    },
    level: {
      type: Number,
      required: true,
    },
    timeScale: {
      type: Number,
      required: true,
    },
    questions: [attemptQuestionSchema],
    startedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    serverElapsedMs: {
      type: Number,
      default: null,
    },
    accuracy: {
      type: Number,
      default: null,
    },
    avgSeconds: {
      type: Number,
      default: null,
    },
    targetSeconds: {
      type: Number,
      default: null,
    },
    outcome: {
      type: String,
      enum: ['up', 'hold-tight', 'down', 'hold', null],
      default: null,
    },
    newLevel: {
      type: Number,
      default: null,
    },
    newTimeScale: {
      type: Number,
      default: null,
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

export const Attempt = mongoose.model('Attempt', attemptSchema);
