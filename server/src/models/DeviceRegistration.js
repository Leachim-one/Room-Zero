import mongoose from 'mongoose';

const deviceRegistrationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    platform: {
      type: String,
      enum: ['android', 'ios'],
      default: 'android',
    },
    pushToken: {
      type: String,
      required: true,
      trim: true,
      maxLength: 512,
    },
    provider: {
      type: String,
      enum: ['expo', 'fcm'],
      default: 'expo',
    },
    appVersion: {
      type: String,
      default: '',
      trim: true,
      maxLength: 32,
    },
    deviceName: {
      type: String,
      default: 'Android Phone',
      trim: true,
      maxLength: 80,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MobileSession',
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'invalid'],
      default: 'active',
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
    invalidReason: {
      type: String,
      default: '',
      maxLength: 160,
    },
  },
  {
    collection: 'device_registrations',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

deviceRegistrationSchema.index({ userId: 1, pushToken: 1 }, { unique: true });
deviceRegistrationSchema.index({ userId: 1, status: 1 });

export const DeviceRegistration =
  mongoose.models.DeviceRegistration ||
  mongoose.model('DeviceRegistration', deviceRegistrationSchema);
