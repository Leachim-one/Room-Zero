import mongoose from 'mongoose';

const quizQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    fingerprint: { type: String, required: true },
    question: { type: String, required: true },
    options: { type: [String], default: [] },
    correctIndex: { type: Number, default: 0 },
    explanation: { type: String, default: '' },
    userAnswerIndex: { type: Number, default: null },
    isCorrect: { type: Boolean, default: null },
  },
  { _id: false }
);

const exerciseSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    action: { type: String, required: true },
    goalLink: { type: String, default: 'General' },
    done: { type: Boolean, default: false },
    calendarEventId: { type: String, default: null },
  },
  { _id: false }
);

const readingChapterStudySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bookId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ReadingBook',
      required: true,
      index: true,
    },
    chapterIndex: { type: Number, required: true },
    chapterTitle: { type: String, default: '' },
    mode: {
      type: String,
      enum: ['ai_study', 'manual_privacy'],
      default: 'ai_study',
    },
    aiGeneratedLabel: { type: String, default: 'AI-generated — verify' },
    stageOrder: {
      type: [String],
      default: ['quiz', 'teaching', 'exercises', 'moral'],
    },
    quiz: { type: [quizQuestionSchema], default: [] },
    quizScore: { type: Number, default: null },
    quizGradedAt: { type: Date, default: null },
    wrongReviewItems: {
      type: [
        {
          question: String,
          correctAnswer: String,
          explanation: String,
        },
      ],
      default: [],
    },
    teaching: { type: String, default: '' },
    exercises: { type: [exerciseSchema], default: [] },
    moral: { type: String, default: '' },
    manualNotes: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'reading_chapter_studies',
  }
);

readingChapterStudySchema.index({ userId: 1, bookId: 1, chapterIndex: 1 }, { unique: true });

export const ReadingChapterStudy =
  mongoose.models.ReadingChapterStudy ||
  mongoose.model('ReadingChapterStudy', readingChapterStudySchema);
