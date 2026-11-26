import mongoose from 'mongoose';

const telegramBotStateSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'primary',
    },
    lastUpdateId: {
      type: Number,
      default: 0,
    },
    lastPolledAt: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: '',
      maxLength: 400,
    },
    lockOwner: {
      type: String,
      default: '',
      maxLength: 120,
    },
    lockExpiresAt: {
      type: Date,
      default: null,
    },
    lastTickAt: {
      type: Date,
      default: null,
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
    },
    lastFailureAlertAt: {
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

export const TelegramBotState = mongoose.model('TelegramBotState', telegramBotStateSchema);
