import mongoose from 'mongoose';

export const CHAPTER_SOURCE_STATUSES = Object.freeze([
  'imported_from_source',
  'not_in_source_pdf',
  'user_imported',
  'ai_drafted_needs_review',
]);

const ventureChapterSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    trackSlug: {
      type: String,
      required: true,
      default: 'meta_ai_ads',
      trim: true,
    },
    chapterNumber: {
      type: Number,
      required: true,
      min: 1,
      max: 30,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    sourceStatus: {
      type: String,
      enum: CHAPTER_SOURCE_STATUSES,
      default: 'not_in_source_pdf',
    },
    content: {
      type: String,
      default: '',
      maxlength: 15000,
    },
    aiDisclaimer: {
      type: String,
      default: '',
      maxlength: 300,
    },
    reviewedByUser: {
      type: Boolean,
      default: false,
    },
  },
  {
    collection: 'venture_chapters',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

ventureChapterSchema.index(
  { userId: 1, trackSlug: 1, chapterNumber: 1 },
  { unique: true, name: 'userId_1_trackSlug_1_chapterNumber_1' }
);

export const VentureChapter =
  mongoose.models.VentureChapter || mongoose.model('VentureChapter', ventureChapterSchema);
