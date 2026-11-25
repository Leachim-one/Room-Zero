import mongoose from 'mongoose';

const csRevisionTaskSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    stageId: { type: String, required: true, trim: true },
    failedTestLogId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsFailedTestLog',
      default: null,
    },
    conceptId: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    microLesson: { type: String, required: true },
    practicePrompt: { type: String, required: true },
    checkQuestion: {
      prompt: { type: String, default: '' },
      choices: [{ type: String }],
      correctIndex: { type: Number, default: 0 },
      explanation: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: ['pending', 'completed'],
      default: 'pending',
    },
    learnerNote: { type: String, default: '' },
    completedAt: { type: Date, default: null },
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

csRevisionTaskSchema.index({ userId: 1, stageId: 1, status: 1 });

export const CsRevisionTask = mongoose.model('CsRevisionTask', csRevisionTaskSchema);
