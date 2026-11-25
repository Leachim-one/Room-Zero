import mongoose from 'mongoose';

const csMentorThreadSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      default: 'New Mentor Session',
      maxLength: 140,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    messageCount: {
      type: Number,
      default: 0,
    },
    archived: {
      type: Boolean,
      default: false,
    },
    isPrimary: {
      type: Boolean,
      default: false,
    },
    rollingSummary: {
      type: String,
      default: '',
    },
    summarizedMessageCount: {
      type: Number,
      default: 0,
    },
    lastSummarizedAt: {
      type: Date,
      default: null,
    },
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

csMentorThreadSchema.index({ userId: 1, lastMessageAt: -1 });

export const CsMentorThread = mongoose.model('CsMentorThread', csMentorThreadSchema);
