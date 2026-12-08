import mongoose from 'mongoose';

const pushDeliveryLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dedupeKey: {
      type: String,
      required: true,
      trim: true,
      maxLength: 180,
    },
    source: {
      type: String,
      default: 'cs_track',
      trim: true,
    },
    typeKey: {
      type: String,
      default: 'csTrack',
      trim: true,
    },
    title: {
      type: String,
      default: '',
      maxLength: 160,
    },
    deepLinkPath: {
      type: String,
      default: '/',
      maxLength: 200,
    },
    status: {
      type: String,
      enum: ['sent', 'dry_run', 'failed', 'skipped'],
      default: 'sent',
    },
    sentCount: {
      type: Number,
      default: 0,
    },
    invalidTokenCount: {
      type: Number,
      default: 0,
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'push_delivery_logs',
    timestamps: true,
  }
);

pushDeliveryLogSchema.index({ userId: 1, dedupeKey: 1 }, { unique: true });
pushDeliveryLogSchema.index({ sentAt: 1 }, { expireAfterSeconds: 60 * 86400 });

export const PushDeliveryLog =
  mongoose.models.PushDeliveryLog || mongoose.model('PushDeliveryLog', pushDeliveryLogSchema);
