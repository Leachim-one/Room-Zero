import mongoose from 'mongoose';

const weightEntrySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    weight: { type: Number, default: 1.0, min: 0.2, max: 4.0 },
  },
  { _id: false }
);

const motivationSettingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    intensity: {
      type: Number,
      enum: [1, 2, 3],
      default: 2,
    },
    max_per_day: {
      type: Number,
      min: 1,
      max: 12,
      default: 4,
    },
    quiet_hours: {
      enabled: { type: Boolean, default: true },
      start: { type: String, default: '23:00', trim: true },
      end: { type: String, default: '06:00', trim: true },
    },
    lockscreen_safe: {
      type: Boolean,
      default: true,
    },
    rest_aware: {
      type: Boolean,
      default: true,
    },
    channels: {
      inApp: { type: Boolean, default: true },
      webPush: { type: Boolean, default: true },
      telegram: { type: Boolean, default: false },
    },
    schedule: {
      morningTime: { type: String, default: '07:00' },
      nameReminderTime: { type: String, default: '12:30' },
      fridayCheckpointTime: { type: String, default: '17:00' },
      eveningTime: { type: String, default: '21:15' },
    },
    timezone: {
      type: String,
      default: 'Africa/Porto-Novo',
      trim: true,
    },
    moduleWeights: {
      type: [weightEntrySchema],
      default: [],
    },
    triggerWeights: {
      type: [weightEntrySchema],
      default: [],
    },
    lastHeavySupportShownDate: {
      type: String,
      default: '',
    },
  },
  {
    collection: 'motivation_settings',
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

export const MotivationSetting =
  mongoose.models.MotivationSetting ||
  mongoose.model('MotivationSetting', motivationSettingSchema);
