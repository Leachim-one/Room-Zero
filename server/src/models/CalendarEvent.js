import mongoose from 'mongoose';

const reminderRuleSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      enum: ['minutes', 'hours', 'days', 'weeks', 'months'],
      default: 'days',
    },
    value: {
      type: Number,
      default: 1,
      min: 0,
      max: 365,
    },
    channel: {
      type: String,
      enum: ['in_app', 'telegram', 'both'],
      default: 'both',
    },
    ringMode: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const calendarEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxLength: 140,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxLength: 1000,
    },
    category: {
      type: String,
      enum: [
        'custom',
        'document_expiry',
        'birthday',
        'catholic',
        'muslim',
        'milestone',
        'appointment',
      ],
      default: 'custom',
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    time: {
      type: String, // HH:MM
      default: '09:00',
    },
    allDay: {
      type: Boolean,
      default: true,
    },
    timezone: {
      type: String,
      default: 'Africa/Lagos',
    },
    recurrence: {
      freq: {
        type: String,
        enum: ['none', 'yearly', 'monthly', 'weekly'],
        default: 'none',
      },
      interval: {
        type: Number,
        default: 1,
        min: 1,
        max: 52,
      },
      endDate: {
        type: String,
        default: null,
      },
    },
    reminders: {
      type: [reminderRuleSchema],
      default: () => [{ unit: 'days', value: 1, channel: 'both', ringMode: false }],
    },
    completed: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    source: {
      type: String,
      enum: ['user', 'telegram', 'template'],
      default: 'user',
    },
    templateKey: {
      type: String,
      default: '',
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        ret.id = ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

calendarEventSchema.index({ userId: 1, date: 1 });

export const CalendarEvent = mongoose.model('CalendarEvent', calendarEventSchema);
