import mongoose from 'mongoose';

const calendarReminderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CalendarEvent',
      default: null,
      index: true,
    },
    occurrenceKey: {
      type: String,
      required: true,
      trim: true,
      maxLength: 200,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxLength: 160,
    },
    category: {
      type: String,
      default: 'custom',
      trim: true,
    },
    eventDate: {
      type: String, // YYYY-MM-DD
      required: true,
    },
    eventTime: {
      type: String, // HH:MM
      default: '09:00',
    },
    leadLabel: {
      type: String,
      default: '1 day before',
    },
    scheduledFor: {
      type: Date,
      required: true,
      index: true,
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
    status: {
      type: String,
      enum: ['pending', 'sent', 'dismissed', 'failed', 'skipped'],
      default: 'pending',
    },
    sentAt: {
      type: Date,
      default: null,
    },
    readAt: {
      type: Date,
      default: null,
    },
    errorMessage: {
      type: String,
      default: '',
      maxLength: 300,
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

calendarReminderSchema.index({ userId: 1, occurrenceKey: 1 }, { unique: true });
calendarReminderSchema.index({ status: 1, scheduledFor: 1 });

export const CalendarReminder = mongoose.model('CalendarReminder', calendarReminderSchema);
