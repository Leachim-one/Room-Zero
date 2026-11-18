import mongoose from 'mongoose';

const csFounderBookSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bookKey: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    authorOrHost: { type: String, required: true, trim: true },
    mediaType: { type: String, enum: ['book', 'essay', 'podcast_episode'], default: 'book' },
    stageTag: {
      type: String,
      enum: ['foundation', 'earn_validate', 'own_build', 'greats', 'money', 'africa_founders'],
      default: 'foundation',
    },
    minRungRequired: { type: Number, default: 0, min: 0 },
    orderPriority: { type: Number, default: 10 },
    whyThisBookWhyNow: { type: String, required: true },
    summaryInMentorWords: { type: String, required: true },
    applyThisChapterAction: { type: String, required: true },
    verifiedSourceNote: { type: String, default: '' },
    status: {
      type: String,
      enum: ['queued', 'reading', 'completed'],
      default: 'queued',
      index: true,
    },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    minutesLogged: { type: Number, default: 0, min: 0 },
    notes: [
      {
        chapterOrTopic: { type: String, default: 'Reading Note' },
        note: { type: String, required: true },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    quizPrompt: { type: String, default: '' },
    quizUserAnswer: { type: String, default: '' },
    quizMentorFeedback: { type: String, default: '' },
    appliedCompleted: { type: Boolean, default: false },
    appliedProof: { type: String, default: '' },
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

csFounderBookSchema.index({ userId: 1, bookKey: 1 }, { unique: true });

export const CsFounderBook = mongoose.model('CsFounderBook', csFounderBookSchema);
