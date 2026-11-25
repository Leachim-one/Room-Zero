import mongoose from 'mongoose';

const calendarSubscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    cbcnHolyDays: {
      type: Boolean,
      default: true,
    },
    catholicMajorFeasts: {
      type: Boolean,
      default: true,
    },
    muslimFestivals: {
      type: Boolean,
      default: true,
    },
    nigerianPublicHolidays: {
      type: Boolean,
      default: false,
    },
    showInCalendarGrid: {
      type: Boolean,
      default: true,
    },
    notifyOnSubscribed: {
      type: Boolean,
      default: true,
    },
    defaultLeadDays: {
      type: Number,
      default: 1,
      min: 0,
      max: 30,
    },
    mutedObservanceKeys: {
      type: [String],
      default: [],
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

export const CalendarSubscription = mongoose.model('CalendarSubscription', calendarSubscriptionSchema);
