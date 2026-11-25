import mongoose from 'mongoose';

const telegramEncouragementLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    localDate: {
      type: String, // YYYY-MM-DD in user timezone
      required: true,
      index: true,
    },
    source: {
      type: String,
      default: 'encouragement',
      trim: true,
    },
    persona: {
      type: String,
      enum: ['mentor', 'trainer', 'balanced'],
      default: 'mentor',
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxLength: 3000,
    },
    wordCount: {
      type: Number,
      default: 0,
    },
    mode: {
      type: String,
      enum: ['llm', 'deterministic_support', 'deterministic_fallback'],
      default: 'llm',
    },
    feedback: {
      type: String,
      enum: ['none', 'helpful', 'less'],
      default: 'none',
    },
    messageId: {
      type: String,
      default: '',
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

telegramEncouragementLogSchema.index({ userId: 1, localDate: 1 });

export const TelegramEncouragementLog = mongoose.model(
  'TelegramEncouragementLog',
  telegramEncouragementLogSchema
);
