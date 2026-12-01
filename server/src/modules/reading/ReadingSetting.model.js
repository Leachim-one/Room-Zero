import mongoose from 'mongoose';

const readingSettingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    allowAiReadBookText: { type: Boolean, default: false },
    sendTelegramMoral: { type: Boolean, default: false },
    fontSizePx: { type: Number, min: 13, max: 26, default: 17 },
    lineHeight: { type: Number, min: 1.3, max: 2.2, default: 1.7 },
    readerTheme: {
      type: String,
      enum: ['paper', 'sepia', 'night'],
      default: 'paper',
    },
    streakDays: { type: Number, default: 0 },
    lastReadDateKey: { type: String, default: null },
    totalMinutesRead: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    collection: 'reading_settings',
  }
);

export const ReadingSetting =
  mongoose.models.ReadingSetting || mongoose.model('ReadingSetting', readingSettingSchema);
