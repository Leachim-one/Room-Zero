import mongoose from 'mongoose';

const conversationTurnSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    igboText: { type: String, required: true, trim: true },
    englishMeaning: { type: String, default: '', trim: true },
    inputMode: { type: String, enum: ['text', 'voice', 'system'], default: 'text' },
    transcriptRaw: { type: String, default: '' },
    correction: { type: String, default: '' },
    struggledWords: {
      type: [
        new mongoose.Schema(
          {
            igbo: { type: String, default: '' },
            english: { type: String, default: '' },
            reason: { type: String, default: '' },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    dictionaryCheck: {
      verifiedTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
      coveragePct: { type: Number, default: 0 },
      unverifiedTokens: { type: [String], default: [] },
      badgeLabel: { type: String, default: '' },
    },
    flaggedBadReply: { type: Boolean, default: false },
    flagReason: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const igboConversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    scenario: {
      type: String,
      enum: ['greetings', 'market', 'family', 'food', 'travel'],
      default: 'greetings',
      index: true,
    },
    level: {
      type: Number,
      min: 1,
      max: 5,
      default: 2,
    },
    title: {
      type: String,
      default: 'Igbo Conversation',
      trim: true,
    },
    messages: {
      type: [conversationTurnSchema],
      default: [],
    },
  },
  { timestamps: true }
);

igboConversationSchema.index({ userId: 1, updatedAt: -1 });

export const IgboConversation =
  mongoose.models.IgboConversation || mongoose.model('IgboConversation', igboConversationSchema);
