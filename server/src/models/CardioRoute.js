import mongoose from 'mongoose';

const cardioRouteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    distanceMeters: {
      type: Number,
      required: true,
    },
    geometry: {
      type: {
        type: String,
        enum: ['LineString'],
        default: 'LineString',
      },
      coordinates: {
        type: [[Number]],
        required: true,
      },
    },
    start: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    mode: {
      type: String,
      enum: ['loop', 'out-and-back', 'custom', 'free'],
      default: 'loop',
    },
    seed: {
      type: Number,
      default: 0,
    },
    bbox: {
      type: [Number],
      default: [],
    },
    provider: {
      type: String,
      default: 'saved-route',
    },
    attribution: {
      type: String,
      default: 'Saved Road Work Route | © OpenStreetMap contributors',
    },
    turnaroundPoint: {
      type: [Number],
      default: null,
    },
    turnaroundIndex: {
      type: Number,
      default: null,
    },
    metrics: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const CardioRoute = mongoose.model('CardioRoute', cardioRouteSchema);
export default CardioRoute;
