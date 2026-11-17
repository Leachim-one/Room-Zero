import mongoose from 'mongoose';

const csDayLedgerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String, // 'YYYY-MM-DD' localDate in user timezone
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    sessionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CsStudySession' }],
    topicsStudied: [
      {
        topicId: { type: String, default: null },
        topicName: { type: String, required: true, trim: true },
        levelId: { type: String, default: null },
        userNote: { type: String, default: '' },
        mentorSummary: { type: String, default: '' },
        confidence: { type: Number, min: 1, max: 5, default: null },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    projectWork: [
      {
        projectId: { type: String, default: null },
        projectName: { type: String, required: true, trim: true },
        milestone: { type: String, default: '' },
        whatBuilt: { type: String, default: '' },
        durationSec: { type: Number, min: 0, default: 0 },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    proofOfWork: [
      {
        kind: { type: String, enum: ['commit', 'screenshot', 'video', 'link', 'build_review'], default: 'link' },
        title: { type: String, trim: true, default: '' },
        url: { type: String, trim: true, default: '' },
        status: { type: String, default: 'logged' },
        notes: { type: String, default: '' },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    wealthRungsReached: [{ type: String, trim: true }],
    decisionJournalIds: [{ type: String, trim: true }],
    moodEnergy: {
      mood: { type: String, default: null },
      energy: { type: Number, min: 1, max: 10, default: null },
      focus: { type: Number, min: 1, max: 10, default: null },
      isPrivate: { type: Boolean, default: false },
    },
    personalLifeRefIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'PersonalLifeEntry' }],
    mentorDayVerdict: {
      verdict: { type: String, default: null }, // 'solid_day' | 'mixed_day' | 'recovery_day' | 'slump_alert' | null
      summary: { type: String, default: '' },
      nextStep: { type: String, default: '' },
      generatedAt: { type: Date, default: null },
    },
    secondsLearned: { type: Number, min: 0, default: 0 },
    secondsBuilt: { type: Number, min: 0, default: 0 },
    secondsRead: { type: Number, min: 0, default: 0 },
    migratedLegacyDayLog: { type: Boolean, default: false },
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

csDayLedgerSchema.index({ userId: 1, date: 1 }, { unique: true });

export const CsDayLedger = mongoose.model('CsDayLedger', csDayLedgerSchema);
