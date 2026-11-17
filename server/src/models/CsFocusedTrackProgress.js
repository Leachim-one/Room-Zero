import mongoose from 'mongoose';

const csFocusedTrackProgressSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    completedLessonIds: [{ type: String }],
    lessonNotes: {
      type: Map,
      of: String,
      default: {},
    },
    stocksDisclaimerAckedAt: { type: Date, default: null },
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

export const CsFocusedTrackProgress = mongoose.model(
  'CsFocusedTrackProgress',
  csFocusedTrackProgressSchema
);
