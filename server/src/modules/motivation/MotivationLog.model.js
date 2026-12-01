import mongoose from 'mongoose';

export const MOTIVATION_ACTIVITY_TYPES = Object.freeze([
  'EXERCISE',
  'CS_TRACK',
  'AI_META',
  'LANGUAGES',
  'CHESS',
  'ALL_DONE',
]);

export const MOTIVATION_TONES = Object.freeze([
  'calm',
  'fired-up',
  'playful',
  'reflective',
]);

export const MOTIVATION_OPENING_STYLES = Object.freeze([
  'question',
  'statement',
  'small_challenge',
  'observation',
]);

const motivationLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    activity_type: {
      type: String,
      enum: MOTIVATION_ACTIVITY_TYPES,
      required: true,
      index: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    text_hash: {
      type: String,
      required: true,
      index: true,
    },
    opening_key: {
      type: String,
      required: true,
      index: true,
    },
    tone: {
      type: String,
      enum: MOTIVATION_TONES,
      required: true,
    },
    opening_style: {
      type: String,
      enum: MOTIVATION_OPENING_STYLES,
      default: 'statement',
    },
    trigger: {
      type: String,
      enum: ['button', 'schedule', 'command'],
      required: true,
      index: true,
    },
    slot: {
      type: String,
      default: '',
    },
    localDate: {
      type: String,
      required: true,
      index: true,
    },
    sent_at: {
      type: Date,
      default: Date.now,
      index: true,
    },
    telegram_message_id: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['sent', 'failed', 'dry_run'],
      default: 'sent',
      index: true,
    },
    error: {
      type: String,
      default: '',
      maxLength: 400,
    },
  },
  {
    timestamps: true,
    collection: 'motivation_log',
  }
);

motivationLogSchema.index({ userId: 1, sent_at: -1 });
motivationLogSchema.index({ userId: 1, text_hash: 1, sent_at: -1 });
motivationLogSchema.index({ userId: 1, trigger: 1, localDate: 1 });

export const MotivationLog =
  mongoose.models.MotivationLog || mongoose.model('MotivationLog', motivationLogSchema);
