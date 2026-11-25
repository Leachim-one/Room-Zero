import mongoose from 'mongoose';

const csActiveTimerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['running', 'paused'],
      default: 'running',
    },
    mode: {
      type: String,
      enum: ['learning', 'building', 'review', 'rest'],
      default: 'learning',
    },
    stageId: { type: String, trim: true, default: 's1_js_vars' },
    topicId: { type: String, trim: true, default: null },
    projectId: { type: String, trim: true, default: null },
    label: { type: String, trim: true, default: 'Focused CS Session', maxLength: 200 },
    startedAt: { type: Date, required: true, default: Date.now },
    pausedAt: { type: Date, default: null },
    pausedAccumMs: { type: Number, default: 0, min: 0 },
    targetDurationSec: { type: Number, required: true, default: 2700, min: 1, max: 43200 },
    maxAutoEndSec: { type: Number, default: 14400, min: 60 },
    source: {
      type: String,
      enum: ['chat_tool', 'today_strip', 'manual', 'telegram'],
      default: 'today_strip',
    },
    autoEnded: { type: Boolean, default: false },
    autoEndedAt: { type: Date, default: null },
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

export const CsActiveTimer = mongoose.model('CsActiveTimer', csActiveTimerSchema);
