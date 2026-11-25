import mongoose from 'mongoose';

const csFailedTestLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    stageId: { type: String, required: true, trim: true },
    stageTitle: { type: String, default: '', trim: true },
    attemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsStageTestAttempt',
      required: true,
    },
    attemptNumber: { type: Number, required: true, min: 1 },
    scorePct: { type: Number, required: true },
    passMarkPct: { type: Number, default: 75 },
    missedConceptIds: [{ type: String }],
    wrongItems: [
      {
        _id: false,
        qId: { type: String, required: true },
        conceptId: { type: String, required: true },
        questionType: { type: String, default: '' },
        promptSummary: { type: String, default: '' },
        userAnswerSummary: { type: String, default: '' },
        correctionNote: { type: String, default: '' },
      },
    ],
    resolvedByRetestAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  {
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

csFailedTestLogSchema.index({ userId: 1, stageId: 1, createdAt: -1 });

export const CsFailedTestLog = mongoose.model('CsFailedTestLog', csFailedTestLogSchema);
