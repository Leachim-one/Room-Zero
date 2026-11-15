import mongoose from 'mongoose';
import { ENGINE_CONFIG } from '../config/engine.config.js';

const trackStateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    track: {
      type: String,
      required: true,
      enum: [
        'cs',
        'maths',
        'working_memory',
        'logic',
        'processing_speed',
        'french_spelling',
        'english_spelling',
        'chess',
        'french_writing',
        'biology',
      ],
    },
    level: {
      type: Number,
      default: ENGINE_CONFIG.ADAPTATION.INITIAL_LEVEL,
      min: 1,
    },
    currentLevelId: {
      type: String,
      default: 'l0', // Initial CS level
    },
    timeScale: {
      type: Number,
      default: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
      min: ENGINE_CONFIG.ADAPTATION.MIN_TIME_SCALE,
      max: ENGINE_CONFIG.ADAPTATION.MAX_TIME_SCALE,
    },
    csQuota: {
      type: Number,
      default: ENGINE_CONFIG.CS.INITIAL_DAILY_QUOTA,
      min: ENGINE_CONFIG.CS.MIN_DAILY_QUOTA,
    },
    csStreak: {
      type: Number,
      default: 0,
    },
    completedLevels: [
      {
        type: String,
      },
    ],
    unlocked: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

trackStateSchema.index({ userId: 1, track: 1 }, { unique: true });

export const TrackState = mongoose.model('TrackState', trackStateSchema);
