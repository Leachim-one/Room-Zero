import mongoose from 'mongoose';

const sourceCitationSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: '' },
    url: { type: String, trim: true, default: '' },
    snippet: { type: String, trim: true, default: '' },
    provider: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const csMentorMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    threadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsMentorThread',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    quickAction: {
      type: String,
      default: null,
    },
    sources: [sourceCitationSchema],
    targetedForm: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    modelUsed: {
      type: String,
      default: null,
    },
    cards: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    toolCalls: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    nudgeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsNudge',
      default: null,
    },
    voiceUsed: {
      type: String,
      default: 'mentor',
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

csMentorMessageSchema.index({ threadId: 1, createdAt: 1 });

export const CsMentorMessage = mongoose.model('CsMentorMessage', csMentorMessageSchema);
