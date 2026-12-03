import mongoose from 'mongoose';

const bookmarkSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    label: { type: String, default: 'Bookmark' },
    location: { type: String, required: true },
    chapterIndex: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const highlightSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true, maxlength: 1200 },
    note: { type: String, default: '', maxlength: 500 },
    chapterIndex: { type: Number, default: 0 },
    location: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const chapterMetaSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    title: { type: String, required: true },
    href: { type: String, default: '' },
    wordCount: { type: Number, default: 0 },
    textPreview: { type: String, default: '' },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const readingBookSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 240 },
    author: { type: String, default: 'Unknown Author', trim: true, maxlength: 160 },
    format: {
      type: String,
      enum: ['epub', 'pdf', 'txt'],
      required: true,
    },
    originalFilename: { type: String, required: true },
    storageKey: { type: String, required: true }, // relative inside private_storage/books/<userId>/
    sizeBytes: { type: Number, default: 0 },
    coverKey: { type: String, default: '' },
    coverMime: { type: String, default: '' },
    coverAccent: { type: String, default: '#6366f1' },
    status: {
      type: String,
      enum: ['to_read', 'reading', 'done'],
      default: 'to_read',
      index: true,
    },
    positionLocation: { type: String, default: '' }, // CFI for epub, page number for pdf, chapter:offset for txt
    currentChapterIndex: { type: Number, default: 0 },
    currentPage: { type: Number, default: 1 },
    totalPages: { type: Number, default: 1 },
    progressPct: { type: Number, min: 0, max: 100, default: 0 },
    zoomLevel: { type: Number, min: 0.6, max: 2.5, default: 1.0 },
    fontSizePx: { type: Number, min: 13, max: 28, default: null },
    allowAiReadBookText: { type: Boolean, default: null },
    totalReadSec: { type: Number, default: 0 },
    lastOpenedAt: { type: Date, default: null },
    chapters: { type: [chapterMetaSchema], default: [] },
    bookmarks: { type: [bookmarkSchema], default: [] },
    highlights: { type: [highlightSchema], default: [] },
    usedQuestionFingerprints: { type: [String], default: [] },
  },
  {
    timestamps: true,
    collection: 'reading_books',
  }
);

readingBookSchema.index({ userId: 1, status: 1, updatedAt: -1 });
readingBookSchema.index({ userId: 1, lastOpenedAt: -1, updatedAt: -1 });

export const ReadingBook =
  mongoose.models.ReadingBook || mongoose.model('ReadingBook', readingBookSchema);
