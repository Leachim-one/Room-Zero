import mongoose from 'mongoose';

const treasuryTelegramRevealSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    chatId: {
      type: String,
      required: true,
      trim: true,
    },
    messageId: {
      type: String,
      required: true,
      trim: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    // Masked fallback content encrypted at rest so startup/timer re-mask works without storing amounts in plaintext
    maskedTitle: {
      type: String,
      default: 'Treasury Overview',
    },
    maskedTextEnc: {
      type: String,
      required: true,
    },
    maskedReplyMarkup: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    revealedTitle: {
      type: String,
      default: '',
    },
    revealedTextEnc: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['active', 'remasked', 'failed'],
      default: 'active',
      index: true,
    },
    remaskedAt: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: '',
      maxlength: 240,
    },
  },
  {
    collection: 'treasury_telegram_reveals',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryTelegramRevealSchema.index(
  { status: 1, expiresAt: 1 },
  { name: 'status_1_expiresAt_1' }
);
treasuryTelegramRevealSchema.index(
  { chatId: 1, messageId: 1 },
  { name: 'chatId_1_messageId_1' }
);

export const TreasuryTelegramReveal =
  mongoose.models.TreasuryTelegramReveal ||
  mongoose.model('TreasuryTelegramReveal', treasuryTelegramRevealSchema);
