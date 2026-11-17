import mongoose from 'mongoose';

const scheduleBlockSchema = new mongoose.Schema(
  {
    blockId: { type: String, required: true },
    type: {
      type: String,
      enum: ['learning', 'building', 'review'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    startTime: { type: String, required: true }, // HH:mm (user local timezone)
    endTime: { type: String, required: true },
    durationMin: { type: Number, required: true, min: 5 },
    topicId: { type: String, default: null },
    topicName: { type: String, default: '' },
    levelId: { type: String, default: null },
    projectId: { type: String, default: null },
    projectName: { type: String, default: '' },
    milestone: { type: String, default: '' },
    status: {
      type: String,
      enum: ['planned', 'in_progress', 'completed', 'missed', 'replanned'],
      default: 'planned',
    },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsStudySession', default: null },
    nudgeDismissedAt: { type: Date, default: null },
  },
  { _id: false }
);

const csDailyScheduleSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    isFreeToday: { type: Boolean, default: true },
    plannedHours: { type: Number, min: 0, max: 16, default: 3 },
    energyRating: { type: Number, min: 1, max: 10, default: 7 },
    startTimePreference: { type: String, default: '' },
    learnMinutesPerBlock: { type: Number, min: 15, max: 180, default: 60 },
    buildMinutesPerBlock: { type: Number, min: 15, max: 300, default: 120 },
    coachNote: { type: String, default: '' },
    lifeConstraintsApplied: [{ type: String }],
    blocks: [scheduleBlockSchema],
    replanProposal: {
      hasProposal: { type: Boolean, default: false },
      reason: { type: String, default: '' },
      suggestedHours: { type: Number, default: 0 },
      suggestedLearnMin: { type: Number, default: 60 },
      suggestedBuildMin: { type: Number, default: 120 },
      proposedBlocks: [scheduleBlockSchema],
      createdAt: { type: Date, default: null },
    },
    nudgeResponses: [
      {
        blockId: String,
        action: String,
        respondedAt: { type: Date, default: Date.now },
        _id: false,
      },
    ],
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

csDailyScheduleSchema.index({ userId: 1, date: 1 }, { unique: true });

export const CsDailySchedule = mongoose.model('CsDailySchedule', csDailyScheduleSchema);
