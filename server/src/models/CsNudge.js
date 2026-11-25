import mongoose from 'mongoose';

const csNudgeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    nudgeType: {
      type: String,
      enum: [
        'daily_plan',
        'stage_overdue',
        'revision_due',
        'timer_checkin',
        'streak_support',
        'custom_reminder',
      ],
      default: 'daily_plan',
    },
    localDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    scheduledFor: { type: Date, required: true, default: Date.now },
    status: {
      type: String,
      enum: [
        'pending',
        'delivered',
        'snoozed',
        'acted',
        'dismissed',
        'skipped_sleeping',
        'skipped_cap',
        'skipped_muted',
        'skipped_disabled',
      ],
      default: 'pending',
    },
    snoozedUntil: { type: Date, default: null },
    title: { type: String, default: '', trim: true, maxLength: 200 },
    messageText: { type: String, required: true, trim: true, maxLength: 1000 },
    ctaAction: { type: mongoose.Schema.Types.Mixed, default: null },
    ctaLabel: { type: String, default: '', trim: true, maxLength: 120 },
    chatMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsMentorMessage',
      default: null,
    },
    channelResults: { type: mongoose.Schema.Types.Mixed, default: null },
    readAt: { type: Date, default: null },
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

csNudgeSchema.index({ userId: 1, status: 1, scheduledFor: 1 });

export const CsNudge = mongoose.model('CsNudge', csNudgeSchema);
