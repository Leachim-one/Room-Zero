import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema(
  {
    qId: { type: String, required: true },
    type: {
      type: String,
      enum: ['mcq', 'predict_output', 'fix_bug', 'short_explanation', 'coding'],
      required: true,
    },
    conceptId: { type: String, required: true },
    prompt: { type: String, required: true },
    codeSnippet: { type: String, default: '' },
    starterCode: { type: String, default: '' },
    functionName: { type: String, default: '' },
    choices: [{ type: String }],
    correctIndex: { type: Number, default: null },
    expectedOutput: { type: String, default: null },
    publicTestCases: [
      {
        _id: false,
        label: { type: String, default: '' },
        inputArgs: [{ type: mongoose.Schema.Types.Mixed }],
        expected: { type: mongoose.Schema.Types.Mixed },
        description: { type: String, default: '' },
      },
    ],
    hiddenTestCases: [
      {
        _id: false,
        label: { type: String, default: '' },
        inputArgs: [{ type: mongoose.Schema.Types.Mixed }],
        expected: { type: mongoose.Schema.Types.Mixed },
      },
    ],
    rubricCriteria: [
      {
        _id: false,
        id: { type: String, required: true },
        description: { type: String, required: true },
        keywords: [{ type: String }],
        weight: { type: Number, default: 10 },
      },
    ],
    explanation: { type: String, default: '' },
    maxPoints: { type: Number, default: 20 },
    fingerprintHash: { type: String, default: '' },
  },
  { _id: false }
);

const answerSchema = new mongoose.Schema(
  {
    qId: { type: String, required: true },
    response: { type: mongoose.Schema.Types.Mixed, default: null },
    sandboxResult: { type: mongoose.Schema.Types.Mixed, default: null },
    deterministicPassed: { type: Boolean, default: false },
    earnedPoints: { type: Number, default: 0 },
    maxPoints: { type: Number, default: 20 },
    rubricScores: [
      {
        _id: false,
        criterionId: { type: String, required: true },
        met: { type: Boolean, default: false },
        reason: { type: String, default: '' },
      },
    ],
    graderReason: { type: String, default: '' },
    correctAnswerHint: { type: String, default: '' },
  },
  { _id: false }
);

const csStageTestAttemptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    stageId: { type: String, required: true, trim: true },
    stageTitle: { type: String, default: '', trim: true },
    attemptNumber: { type: Number, required: true, min: 1, default: 1 },
    status: {
      type: String,
      enum: ['in_progress', 'graded'],
      default: 'in_progress',
    },
    passMarkPct: { type: Number, default: 75, min: 1, max: 100 },
    scorePct: { type: Number, default: null },
    passed: { type: Boolean, default: null },
    startedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date, default: null },
    questions: [questionSchema],
    answers: [answerSchema],
    missedConceptIds: [{ type: String }],
    fingerprintIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CsQuestionFingerprint' }],
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

csStageTestAttemptSchema.index({ userId: 1, stageId: 1, attemptNumber: 1 });

export const CsStageTestAttempt = mongoose.model(
  'CsStageTestAttempt',
  csStageTestAttemptSchema
);
