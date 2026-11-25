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
