import mongoose from 'mongoose';

const csQuestionFingerprintSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    stageId: { type: String, required: true, trim: true },
    conceptId: { type: String, required: true, trim: true },
    questionType: {
      type: String,
      enum: ['mcq', 'predict_output', 'fix_bug', 'short_explanation', 'coding'],
      required: true,
    },
    normalizedHash: { type: String, required: true },
    normalizedPrompt: { type: String, required: true },
    tokenTrigrams: [{ type: String }],
    attemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsStageTestAttempt',
      default: null,
    },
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

csQuestionFingerprintSchema.index({ userId: 1, normalizedHash: 1 }, { unique: true });
csQuestionFingerprintSchema.index({ userId: 1, conceptId: 1 });

export const CsQuestionFingerprint = mongoose.model(
  'CsQuestionFingerprint',
  csQuestionFingerprintSchema
);
