import mongoose from 'mongoose';

const progressSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    levelId: {
      type: String,
      required: true,
      index: true,
    },
    itemId: {
      type: String,
      required: true,
      index: true,
    },
    itemType: {
      type: String,
      enum: ['topic', 'project', 'requirement'],
      required: true,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    completedDate: {
      type: String, // 'YYYY-MM-DD' in user's timezone for daily quota calculations
      default: null,
      index: true,
    },
    hintsUsed: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Compound unique index ensuring idempotency per user per item
progressSchema.index({ userId: 1, itemId: 1 }, { unique: true });

export const Progress = mongoose.model('Progress', progressSchema);
