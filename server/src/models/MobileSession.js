import mongoose from 'mongoose';

const mobileSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    familyId: {
      type: String,
      required: true,
      index: true,
    },
    refreshTokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    deviceName: {
      type: String,
      default: 'Android Device',
      trim: true,
      maxLength: 80,
    },
    platform: {
      type: String,
      enum: ['android', 'ios', 'web'],
      default: 'android',
    },
    appVersion: {
      type: String,
      default: '',
      trim: true,
      maxLength: 32,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      default: '',
      maxLength: 64,
    },
  },
  {
    collection: 'mobile_sessions',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.refreshTokenHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

mobileSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });
mobileSessionSchema.index({ userId: 1, revokedAt: 1, expiresAt: -1 });

export const MobileSession =
  mongoose.models.MobileSession || mongoose.model('MobileSession', mobileSessionSchema);
