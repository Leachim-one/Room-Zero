import mongoose from 'mongoose';

const cardioLivePathSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    cardioRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CardioRun',
      default: null,
    },
    targetDistanceMeters: {
      type: Number,
      default: 0,
      min: 0,
    },
    distanceMeters: {
      type: Number,
      required: true,
      min: 0,
    },
    durationSec: {
      type: Number,
      required: true,
      min: 0,
    },
    paceSecPerKm: {
      type: Number,
      default: null,
    },
    rerouteCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Array of [lng, lat, epochMs] filtered coordinates
    filteredPath: {
      type: [[Number]],
      default: [],
    },
  },
  {
    collection: 'cardio_live_paths',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

cardioLivePathSchema.index({ userId: 1, createdAt: -1 }, { name: 'userId_1_createdAt_-1' });

export const CardioLivePath =
  mongoose.models.CardioLivePath || mongoose.model('CardioLivePath', cardioLivePathSchema);
