import mongoose from 'mongoose';

const personalRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    exerciseKey: {
      type: String,
      required: true,
      index: true,
    },
    exerciseName: {
      type: String,
      required: true,
    },
    muscleGroup: {
      type: String,
      required: true,
      index: true,
    },
    metricType: {
      type: String,
      enum: ['reps', 'holdSec'],
      required: true,
    },
    value: {
      type: Number,
      required: true,
    },
    achievedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

personalRecordSchema.index({ userId: 1, exerciseKey: 1, metricType: 1 }, { unique: true });

export const PersonalRecord = mongoose.model('PersonalRecord', personalRecordSchema);
