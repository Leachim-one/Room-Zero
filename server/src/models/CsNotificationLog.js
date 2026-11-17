import mongoose from 'mongoose';

const csNotificationLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    localDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    triggerType: {
      type: String,
      enum: ['daily_lockin', 'not_started_nudge', 'switch_to_build', 'standby_revisit', 'test'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    whyQuoteIncluded: { type: Boolean, default: false },
    isTest: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    channelsAttempted: [
      {
        channel: String,
        status: String, // 'sent' | 'queued_in_app' | 'skipped_quiet_hours' | 'skipped_disabled' | 'unconfigured' | 'failed'
        detail: String,
        _id: false,
      },
    ],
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

csNotificationLogSchema.index({ userId: 1, createdAt: -1 });

export const CsNotificationLog = mongoose.model('CsNotificationLog', csNotificationLogSchema);
