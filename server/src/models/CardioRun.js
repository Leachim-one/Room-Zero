import mongoose from 'mongoose';

const splitSchema = new mongoose.Schema(
  {
    km: { type: Number, required: true },
    splitTimeSec: { type: Number, required: true },
    splitPaceSecPerKm: { type: Number, required: true },
  },
  { _id: false }
);

const trackPointSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    timestamp: { type: Number, required: true },
  },
  { _id: false }
);

const cardioRunSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    routeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CardioRoute',
      default: null,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    endedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    movingTimeSec: {
      type: Number,
      required: true,
      default: 0,
    },
    elapsedTimeSec: {
      type: Number,
      required: true,
      default: 0,
    },
    distanceMeters: {
      type: Number,
      required: true,
      default: 0,
    },
    avgPaceSecPerKm: {
      type: Number,
      required: true,
      default: 0,
    },
    splits: [splitSchema],
    track: [trackPointSchema],
    plannedDistanceMeters: {
      type: Number,
      default: 0,
    },
    mode: {
      type: String,
      enum: ['loop', 'out-and-back', 'custom', 'free'],
      default: 'loop',
    },
    completed: {
      type: Boolean,
      default: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const CardioRun = mongoose.model('CardioRun', cardioRunSchema);
export default CardioRun;
