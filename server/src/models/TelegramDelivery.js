import mongoose from 'mongoose';

const telegramDeliverySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
      maxLength: 160,
    },
    type: {
      type: String,
      default: 'GENERIC',
      trim: true,
      maxLength: 60,
    },
    variantIndex: {
      type: Number,
      default: null,
    },
    scheduledFor: {
      type: Date,
      default: null,
    },
    isLateCatchUp: {
      type: Boolean,
      default: false,
    },
    isDryRun: {
      type: Boolean,
      default: false,
    },
    priority: {
      type: Number,
      default: 50,
    },
    suppressedReason: {
      type: String,
      default: '',
      maxLength: 200,
    },
    nudgeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsNudge',
      default: null,
    },
    chatId: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['sent', 'failed', 'skipped'],
      required: true,
      default: 'sent',
    },
    telegramMessageIds: {
      type: [String],
      default: [],
    },
    errorCode: {
      type: String,
      default: '',
      trim: true,
    },
    errorMessage: {
      type: String,
      default: '',
      maxLength: 300,
    },
    attempts: {
      type: Number,
      default: 1,
      min: 0,
    },
    sentAt: {
      type: Date,
      default: null,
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

telegramDeliverySchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
telegramDeliverySchema.index({ userId: 1, type: 1, sentAt: -1 });
telegramDeliverySchema.virtual('dedupeKey').get(function getDedupeKey() {
  return this.idempotencyKey;
});

export const TelegramDelivery = mongoose.model('TelegramDelivery', telegramDeliverySchema);
