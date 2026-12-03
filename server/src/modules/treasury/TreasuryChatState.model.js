import mongoose from 'mongoose';

const pendingClarificationSchema = new mongoose.Schema(
  {
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'TreasuryTransaction', default: null },
    askedAt: { type: Date, default: null },
    question: { type: String, default: '' },
  },
  { _id: false }
);

const treasuryChatStateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    savingsRatePct: {
      type: Number,
      default: 25,
      min: 0,
      max: 90,
    },
    investmentShareOfSavingsPct: {
      type: Number,
      default: 60,
      min: 0,
      max: 100,
    },
    goodDeedsShareOfSavingsPct: {
      type: Number,
      default: 20,
      min: 0,
      max: 100,
    },
    nightlySummaryTime: {
      type: String,
      default: '21:00',
    },
    missingEntriesPromptTime: {
      type: String,
      default: '20:30',
    },
    maskedTelegramAmounts: {
      type: Boolean,
      default: true,
    },
    neverSendToAi: {
      type: Boolean,
      default: false,
    },
    defaultCurrency: {
      type: String,
      enum: ['NGN', 'XOF'],
      default: 'NGN',
    },
    lastMissingPromptDate: {
      type: String,
      default: null,
    },
    lastNightlySummaryDate: {
      type: String,
      default: null,
    },
    lastWeeklyReviewKey: {
      type: String,
      default: null,
    },
    pendingClarification: {
      type: pendingClarificationSchema,
      default: () => ({ transactionId: null, askedAt: null, question: '' }),
    },
    // Encrypted JSON array of recent /finance chat turns (no plaintext amounts in DB)
    recentTurnsEnc: {
      type: String,
      default: '',
    },
    goalsSeededAt: {
      type: Date,
      default: null,
    },
    accountsSeededAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'treasury_chat_state',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const TreasuryChatState =
  mongoose.models.TreasuryChatState ||
  mongoose.model('TreasuryChatState', treasuryChatStateSchema);
