import mongoose from 'mongoose';

const channelAttemptSchema = new mongoose.Schema(
  {
    channel: { type: String, required: true },
    status: { type: String, required: true },
    detail: { type: String, default: '' },
  },
  { _id: false }
);

const motivationDeliverySchema = new mongoose.Schema(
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
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MotivationMessage',
      default: null,
    },
    trigger: {
      type: String,
      required: true,
      trim: true,
    },
    module: {
      type: String,
      default: 'all',
      trim: true,
    },
    intensity: {
      type: Number,
      enum: [1, 2, 3],
      default: 2,
    },
    inAppTitle: {
      type: String,
      required: true,
      trim: true,
      maxLength: 200,
    },
    inAppBody: {
      type: String,
      required: true,
      maxLength: 1000,
    },
    lockScreenTitle: {
      type: String,
      required: true,
      trim: true,
      maxLength: 200,
    },
    lockScreenBody: {
      type: String,
      required: true,
      maxLength: 300,
    },
    targetUrl: {
      type: String,
      default: '/',
      trim: true,
    },
    isPrivate: {
      type: Boolean,
      default: false,
    },
    isRecoveryMode: {
      type: Boolean,
      default: false,
    },
    isHeavySupport: {
      type: Boolean,
      default: false,
    },
    channelsAttempted: {
      type: [channelAttemptSchema],
      default: [],
    },
    readAt: {
      type: Date,
      default: null,
    },
    feedback: {
      type: String,
      enum: ['none', 'up', 'down', 'more_like_this'],
      default: 'none',
    },
    idempotencyKey: {
      type: String,
      default: undefined,
      trim: true,
      maxLength: 160,
    },
  },
  {
    collection: 'motivation_deliveries',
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

motivationDeliverySchema.index({ userId: 1, localDate: -1 });
motivationDeliverySchema.index({ userId: 1, createdAt: -1 });
motivationDeliverySchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

export const MotivationDelivery =
  mongoose.models.MotivationDelivery ||
  mongoose.model('MotivationDelivery', motivationDeliverySchema);
