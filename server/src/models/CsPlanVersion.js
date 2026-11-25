import mongoose from 'mongoose';

const planStageSnapshotSchema = new mongoose.Schema(
  {
    stageId: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    plannedDays: { type: Number, required: true, min: 1, max: 180 },
    plannedHours: { type: Number, default: 6, min: 1 },
    startLocalDate: { type: String, default: null },
    targetEndLocalDate: { type: String, default: null },
  },
  { _id: false }
);

const csPlanVersionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    version: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: ['proposed', 'accepted', 'superseded', 'rejected'],
      default: 'proposed',
      index: true,
    },
    summary: { type: String, required: true, trim: true, maxLength: 1500 },
    dailyHours: { type: Number, default: 2, min: 0.5, max: 16 },
    scheduleConstraints: { type: String, default: '', trim: true, maxLength: 500 },
    stagesSnapshot: [planStageSnapshotSchema],
    nextAction: { type: String, default: '', trim: true, maxLength: 400 },
    changeReason: { type: String, default: '', trim: true, maxLength: 500 },
    sourceThreadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsMentorThread',
      default: null,
    },
    acceptedAt: { type: Date, default: null },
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

csPlanVersionSchema.index({ userId: 1, version: 1 }, { unique: true });

export const CsPlanVersion = mongoose.model('CsPlanVersion', csPlanVersionSchema);
