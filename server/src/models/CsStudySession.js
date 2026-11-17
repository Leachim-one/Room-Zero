import mongoose from 'mongoose';

const csStudySessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    localDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    type: {
      type: String,
      enum: ['learning', 'building', 'reading', 'review'],
      required: true,
      index: true,
    },
    startAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    endAt: {
      type: Date,
      default: Date.now,
    },
    durationSec: {
      type: Number,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: ['completed', 'abandoned', 'in_progress'],
      default: 'completed',
    },
    abandonReason: {
      type: String,
      trim: true,
      default: null,
    },
    abandonNote: {
      type: String,
      trim: true,
      maxLength: 500,
      default: '',
    },
    topicId: { type: String, trim: true, default: null },
    topicName: { type: String, trim: true, default: '' },
    levelId: { type: String, trim: true, default: null },
    projectId: { type: String, trim: true, default: null },
    projectName: { type: String, trim: true, default: '' },
    milestone: { type: String, trim: true, default: '' },
    whatLearned: { type: String, trim: true, maxLength: 1500, default: '' },
    mentorSummary: { type: String, trim: true, maxLength: 1000, default: '' },
    confidence: { type: Number, min: 1, max: 5, default: null },
    blockers: { type: String, trim: true, maxLength: 600, default: '' },
    wrapUpSkipped: { type: Boolean, default: false },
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

csStudySessionSchema.index({ userId: 1, localDate: -1, createdAt: -1 });
csStudySessionSchema.index({ userId: 1, topicName: 'text', whatLearned: 'text', projectName: 'text' });

export const CsStudySession = mongoose.model('CsStudySession', csStudySessionSchema);
