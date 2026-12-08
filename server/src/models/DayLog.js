import mongoose from 'mongoose';
import { ENGINE_CONFIG } from '../config/engine.config.js';

const dayLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String, // 'YYYY-MM-DD' in user's timezone
      required: true,
      index: true,
    },
    dayNumber: {
      type: Number,
      required: true,
      default: 1,
    },
    topicsCompleted: [
      {
        type: String,
      },
    ],
    projectsCompleted: [
      {
        type: String,
      },
    ],
    csQuota: {
      type: Number,
      default: ENGINE_CONFIG.CS.INITIAL_DAILY_QUOTA,
    },
    csQuotaMet: {
      type: Boolean,
      default: false,
    },
    closed: {
      type: Boolean,
      default: false,
      index: true,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    checklist: {
      bodyweight: {
        type: Boolean,
        default: false,
      },
      chess: {
        type: Boolean,
        default: false,
      },
      biology: {
        type: Boolean,
        default: false,
      },
    },
    debriefSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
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

dayLogSchema.index({ userId: 1, date: 1 }, { unique: true });

export const DayLog = mongoose.model('DayLog', dayLogSchema);
