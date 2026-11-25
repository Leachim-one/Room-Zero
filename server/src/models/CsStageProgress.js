import mongoose from 'mongoose';

const csStageProgressSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    stageId: { type: String, required: true, trim: true },
    order: { type: Number, required: true, default: 1 },
    title: { type: String, required: true, trim: true },
    levelId: { type: String, default: 'l0', trim: true },
    status: {
      type: String,
      enum: ['locked', 'active', 'ready_for_test', 'testing', 'revision', 'passed'],
      default: 'locked',
      index: true,
    },
    plannedDays: { type: Number, required: true, default: 4, min: 1 },
    plannedHours: { type: Number, default: 6, min: 1 },
    startedAt: { type: Date, default: null },
    startedLocalDate: { type: String, default: null },
    passedAt: { type: Date, default: null },
    hoursLogged: { type: Number, default: 0, min: 0 },
    completedTopicIds: [{ type: String }],
    unlockedByDiagnostic: { type: Boolean, default: false },
    lastTestScore: { type: Number, default: null },
    missedConcepts: [{ type: String }],
    revisionNotes: [{ type: String }],
    overdueFlag: { type: Boolean, default: false },
    overdueNotifiedDate: { type: String, default: null },
    readyForTestAt: { type: Date, default: null },
    testAttemptsCount: { type: Number, default: 0, min: 0 },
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

csStageProgressSchema.index({ userId: 1, stageId: 1 }, { unique: true });

export const CsStageProgress = mongoose.model('CsStageProgress', csStageProgressSchema);
