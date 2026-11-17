import mongoose from 'mongoose';

const csTopicBreakdownSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    topicKey: { type: String, required: true, trim: true },
    topicId: { type: String, default: null },
    levelId: { type: String, default: null },
    topicTitle: { type: String, required: true, trim: true },
    howItWorks: { type: String, required: true },
    whyItExists: { type: String, required: true },
    whatItDoes: { type: String, default: '' },
    whenToUse: [{ type: String }],
    whenNotToUse: [{ type: String }],
    modernRelevanceToday: { type: String, required: true },
    bestPractices: [{ type: String }],
    commonMistakes: [{ type: String }],
    connectionsToOtherTopics: [{ type: String }],
    exampleCode: { type: String, default: '' },
    practiceExercises: [
      {
        title: String,
        prompt: String,
        starterHint: String,
        solutionApproach: String,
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

csTopicBreakdownSchema.index({ userId: 1, topicKey: 1 }, { unique: true });

export const CsTopicBreakdown = mongoose.model('CsTopicBreakdown', csTopicBreakdownSchema);
