import mongoose from 'mongoose';

export const MOTIVATION_MODULES = Object.freeze([
  'all',
  'meta_ads',
  'cs',
  'bodyforge',
  'igbo',
  'library',
  'treasury',
  'scent_lab',
]);

export const MOTIVATION_TRIGGERS = Object.freeze([
  'morning',
  'pre_block',
  'track_step',
  'bf_start',
  'bf_mid',
  'bf_finish',
  'bf_missed',
  'comeback',
  'checkpoint_hit',
  'checkpoint_missed',
  'friday_checkpoint',
  'deposit',
  'evening',
  'igbo',
  'saving_win',
  'spend_log',
  'chapter_done',
  'name',
  'why_dad',
  'why_mom',
  'identity',
  'recovery',
  'heavy_check',
]);

const motivationMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    seedKey: {
      type: String,
      default: null,
      trim: true,
      maxLength: 80,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxLength: 600,
    },
    triggers: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one trigger is required',
      },
      index: true,
    },
    module: {
      type: String,
      enum: MOTIVATION_MODULES,
      default: 'all',
      index: true,
    },
    intensity: {
      type: Number,
      enum: [1, 2, 3],
      default: 2,
      index: true,
    },
    privacy: {
      type: String,
      enum: ['normal', 'private'],
      default: 'normal',
    },
    enabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    weight: {
      type: Number,
      default: 1.0,
      min: 0.1,
      max: 5.0,
    },
    last_shown_at: {
      type: Date,
      default: null,
      index: true,
    },
    thumbs_up: {
      type: Number,
      default: 0,
      min: 0,
    },
    thumbs_down: {
      type: Number,
      default: 0,
      min: 0,
    },
    more_like_this_count: {
      type: Number,
      default: 0,
      min: 0,
    },
    isSeed: {
      type: Boolean,
      default: false,
    },
  },
  {
    collection: 'motivation_messages',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        ret.id = String(ret._id);
        delete ret.__v;
        return ret;
      },
    },
  }
);

motivationMessageSchema.index({ userId: 1, module: 1, enabled: 1 });
motivationMessageSchema.index(
  { userId: 1, seedKey: 1 },
  { unique: true, partialFilterExpression: { seedKey: { $type: 'string' } } }
);

export const MotivationMessage =
  mongoose.models.MotivationMessage ||
  mongoose.model('MotivationMessage', motivationMessageSchema);
