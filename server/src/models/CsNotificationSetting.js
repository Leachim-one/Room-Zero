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
    timezone: { type: String, default: 'Africa/Porto-Novo', trim: true },
    channels: {
      inApp: {
        enabled: { type: Boolean, default: true },
      },
      webPush: {
        enabled: { type: Boolean, default: false },
        subscriptions: [pushSubscriptionSchema],
      },
      mobilePush: {
        enabled: { type: Boolean, default: true },
        perTypeChannel: {
          training: { type: String, enum: ['telegram', 'push', 'both'], default: 'both' },
          calendar: { type: String, enum: ['telegram', 'push', 'both'], default: 'both' },
          prayer: { type: String, enum: ['telegram', 'push', 'both'], default: 'both' },
          birthdays: { type: String, enum: ['telegram', 'push', 'both'], default: 'both' },
          motivation: { type: String, enum: ['telegram', 'push', 'both'], default: 'telegram' },
          chess: { type: String, enum: ['telegram', 'push', 'both'], default: 'telegram' },
          treasury: { type: String, enum: ['telegram', 'push', 'both'], default: 'both' },
          languages: { type: String, enum: ['telegram', 'push', 'both'], default: 'both' },
          csTrack: { type: String, enum: ['telegram', 'push', 'both'], default: 'both' },
        },
      },
      email: {
        enabled: { type: Boolean, default: false },
        address: { type: String, trim: true, default: '' },
      },
      telegram: {
        enabled: { type: Boolean, default: false },
        chatId: { type: String, trim: true, default: '' },
        lastSuccessAt: { type: Date, default: null },
        lastError: { type: String, default: '', maxLength: 300 },
        lastErrorAt: { type: Date, default: null },
        lastErrorCode: { type: String, default: '' },
        lastMessageId: { type: String, default: '' },
        sourceToggles: {
          bodyForge: { type: Boolean, default: true },
          calendar: { type: Boolean, default: true },
          chessLab: { type: Boolean, default: true },
          csTrack: { type: Boolean, default: true },
          languages: { type: Boolean, default: true },
          prayer: { type: Boolean, default: true },
          encouragement: { type: Boolean, default: true },
        },
        ringMode: {
          enabled: { type: Boolean, default: true },
          intervalMinutes: { type: Number, min: 1, max: 30, default: 2 },
          maxRings: { type: Number, min: 1, max: 10, default: 5 },
        },
        encouragement: {
          enabled: { type: Boolean, default: true },
          dailyCap: { type: Number, min: 1, max: 3, default: 2 },
          persona: {
            type: String,
            enum: ['mentor', 'trainer', 'balanced'],
            default: 'mentor',
          },
        },
        bodyForgeSchedule: {
          morningTime: { type: String, default: '07:30' },
          eveningCheckTime: { type: String, default: '19:30' },
          postWorkoutDebrief: { type: Boolean, default: true },
        },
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
      quietHoursStart: { type: String, default: '22:00' },
      quietHoursEnd: { type: String, default: '06:30' },
      quoteWhyInMessages: { type: Boolean, default: true },
      dailyCap: { type: Number, min: 1, max: 20, default: 3 },
      mutedUntil: { type: Date, default: null },
      perTypeToggles: {
        daily_plan: { type: Boolean, default: true },
        stage_overdue: { type: Boolean, default: true },
        revision_due: { type: Boolean, default: true },
        timer_checkin: { type: Boolean, default: true },
        streak_support: { type: Boolean, default: true },
      },
    },
    coaching: {
      enabled: { type: Boolean, default: false },
      enabledAt: { type: Date, default: null },
      quietHoursStart: { type: String, default: '23:00' },
      quietHoursEnd: { type: String, default: '06:00' },
      dailyBudget: { type: Number, min: 1, max: 30, default: 20 },
      graceWindowMinutes: { type: Number, min: 15, max: 720, default: 180 },
      pausedUntil: { type: Date, default: null },
      pausedReason: { type: String, default: '', maxLength: 200 },
      snoozes: {
        type: [
          {
            key: { type: String, required: true },
            until: { type: Date, required: true },
          },
        ],
        default: [],
      },
      doneFlags: {
        type: [
          {
            date: { type: String, required: true },
            workout: { type: Boolean, default: false },
            cs: { type: Boolean, default: false },
            ai_meta: { type: Boolean, default: false },
            lang: { type: Boolean, default: false },
            chess: { type: Boolean, default: false },
            skippedTypes: { type: [String], default: [] },
          },
        ],
        default: [],
      },
      northStar: {
        paceBestReps: { type: Number, default: 0, min: 0 },
        paceBestTimeSec: { type: Number, default: 60, min: 1 },
        enduranceBestRounds: { type: Number, default: 0, min: 0 },
        unlockedEndurance: { type: Boolean, default: false },
        celebratedMilestones: { type: [String], default: [] },
        lastBenchmarkDate: { type: String, default: '' },
        lastBenchmarkOfferedDate: { type: String, default: '' },
        history: {
          type: [
            {
              date: { type: String, required: true },
              reps: { type: Number, required: true },
              seconds: { type: Number, default: 60 },
              rounds: { type: Number, default: 1 },
              restSec: { type: Number, default: 60 },
              countedForEndurance: { type: Boolean, default: false },
              createdAt: { type: Date, default: Date.now },
            },
          ],
          default: [],
        },
      },
    },
    routine: {
      morningEnabled: { type: Boolean, default: true },
      nightEnabled: { type: Boolean, default: true },
      wakeTimeHHMM: { type: String, default: '06:30' },
      bedtimeHHMM: { type: String, default: '22:30' },
      internshipDays: { type: [String], default: ['Mon', 'Wed', 'Fri'] },
      internshipWindow: { type: String, default: '09:00-14:00' },
      recommendedWakeHHMM: { type: String, default: '06:30' },
      recommendedBedtimeHHMM: { type: String, default: '22:30' },
      recommendedReasoning: { type: String, default: '' },
      peakFocusWindow: { type: String, default: '19:00-21:00' },
      lastMorningSentDate: { type: String, default: '' },
      lastNightSentDate: { type: String, default: '' },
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
