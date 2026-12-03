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
    why: { type: String, default: null },
    errorCategory: { type: String, default: null },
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
      enum: [
        'maths',
        'working_memory',
        'logic',
        'processing_speed',
        'french_spelling',
        'english_spelling',
        'french_writing',
        'igbo_drill',
        'igbo_shadowing',
        'igbo_listening',
        'igbo_story',
        'igbo_conversation',
      ],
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
    dictationMode: {
      type: Boolean,
      default: false,
    },
    errorPatterns: {
      accents: { type: Number, default: 0 },
      agreement: { type: Number, default: 0 },
      verb_forms: { type: Number, default: 0 },
      spelling: { type: Number, default: 0 },
      double_letter: { type: Number, default: 0 },
      silent_letter: { type: Number, default: 0 },
    },
    shadowingData: {
      itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'IgboItem' },
      selfRating: { type: Number, min: 1, max: 5 },
      audioUrl: { type: String, default: null },
      secondsSpoken: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

attemptSchema.index({ userId: 1, track: 1, status: 1, submittedAt: -1 });

export const Attempt = mongoose.model('Attempt', attemptSchema);
