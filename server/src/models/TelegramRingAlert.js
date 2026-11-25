import mongoose from 'mongoose';

const telegramRingAlertSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['body_forge', 'calendar', 'chess_lab', 'cs_track', 'encouragement'],
      default: 'cs_track',
    },
    title: { type: String, required: true, trim: true, maxLength: 160 },
    body: { type: String, required: true, trim: true, maxLength: 2000 },
    chatId: { type: String, required: true, trim: true },
    deepLinkPath: { type: String, default: '/', trim: true },
    referenceKey: { type: String, default: '', trim: true, maxLength: 160 },
    intervalMinutes: { type: Number, min: 1, max: 30, default: 2 },
    maxRings: { type: Number, min: 1, max: 10, default: 5 },
    ringsSent: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: ['active', 'acknowledged', 'snoozed', 'completed', 'cancelled'],
      default: 'active',
      index: true,
    },
    nextRingAt: { type: Date, default: null },
    snoozedUntil: { type: Date, default: null },
    lastMessageId: { type: String, default: '' },
    acknowledgedAt: { type: Date, default: null },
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

telegramRingAlertSchema.index({ status: 1, nextRingAt: 1 });
telegramRingAlertSchema.index({ userId: 1, createdAt: -1 });

export const TelegramRingAlert = mongoose.model('TelegramRingAlert', telegramRingAlertSchema);
