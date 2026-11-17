import mongoose from 'mongoose';

const pushSubscriptionSchema = new mongoose.Schema(
  {
    endpoint: { type: String, required: true },
    expirationTime: { type: Number, default: null },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    deviceLabel: { type: String, default: 'Browser Device' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const csNotificationSettingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    timezone: { type: String, default: 'Africa/Lagos', trim: true },
    channels: {
      inApp: {
        enabled: { type: Boolean, default: true },
      },
      webPush: {
        enabled: { type: Boolean, default: false },
        subscriptions: [pushSubscriptionSchema],
      },
      email: {
        enabled: { type: Boolean, default: false },
        address: { type: String, trim: true, default: '' },
      },
      telegram: {
        enabled: { type: Boolean, default: false },
        chatId: { type: String, trim: true, default: '' },
      },
      whatsapp: {
        enabled: { type: Boolean, default: false },
        provider: {
          type: String,
          enum: ['meta_cloud', 'twilio_sandbox'],
          default: 'meta_cloud',
        },
        phoneNumber: { type: String, trim: true, default: '' },
        templateName: { type: String, trim: true, default: 'roomzero_lockin_reminder' },
        languageCode: { type: String, trim: true, default: 'en_US' },
        lastInboundReplyAt: { type: Date, default: null },
      },
    },
    schedule: {
      dailyReminderTimes: {
        type: [String],
        default: ['08:30', '19:00'],
      },
      frequency: {
        type: String,
        enum: ['once_daily', 'twice_daily', 'hourly_when_idle'],
        default: 'twice_daily',
      },
      nudgeDelayMinutes: { type: Number, min: 5, max: 120, default: 15 },
      quietHoursStart: { type: String, default: '23:00' },
      quietHoursEnd: { type: String, default: '06:30' },
      quoteWhyInMessages: { type: Boolean, default: true },
    },
    lastDispatchedSlots: {
      type: Map,
      of: String,
      default: {},
    },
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

export const CsNotificationSetting = mongoose.model(
  'CsNotificationSetting',
  csNotificationSettingSchema
);
