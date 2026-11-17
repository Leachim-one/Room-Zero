import mongoose from 'mongoose';

const csQuestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    questKey: { type: String, default: null, index: true },
    cadence: {
      type: String,
      enum: ['daily', 'weekly', 'milestone', 'opportunity'],
      default: 'daily',
      index: true,
    },
    category: {
      type: String,
      enum: [
        'portfolio',
        'cv',
        'linkedin',
        'twitter_x',
        'networking',
        'selling',
        'coding',
        'adopted_opportunity',
      ],
      default: 'coding',
    },
    title: { type: String, required: true, trim: true, maxLength: 200 },
    fullDetails: { type: String, required: true },
    stepByStepGuide: [{ type: String }],
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard', 'menace'],
      default: 'medium',
    },
    dueDate: { type: String, default: null },
    xpReward: { type: Number, min: 5, default: 50 },
    streakPoints: { type: Number, min: 1, default: 5 },
    wealthLadderRung: { type: String, default: 'Rung 1: First Online Naira Earned' },
    status: {
      type: String,
      enum: ['active', 'completed', 'skipped'],
      default: 'active',
      index: true,
    },
    completedAt: { type: Date, default: null },
    skippedAt: { type: Date, default: null },
    skipReason: { type: String, default: '' },
    proofNote: { type: String, default: '' },
    linkedProjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsRichProject', default: null },
    linkedOpportunityId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsOpportunity', default: null },
    mentorHelpThread: [
      {
        role: { type: String, enum: ['user', 'mentor'], required: true },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
        _id: false,
      },
    ],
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

csQuestSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const CsQuest = mongoose.model('CsQuest', csQuestSchema);
