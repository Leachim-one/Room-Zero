import mongoose from 'mongoose';

const milestoneSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
  },
  { _id: false }
);

const criteriaSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true, trim: true },
    met: { type: Boolean, default: false },
  },
  { _id: false }
);

const timelineEntrySchema = new mongoose.Schema(
  {
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    summary: { type: String, required: true, trim: true, maxLength: 1000 },
    milestoneCompleted: { type: String, default: '' },
    hoursSpent: { type: Number, min: 0, default: 0 },
    proofUrl: { type: String, default: '' },
    source: { type: String, enum: ['manual', 'build_review', 'timer'], default: 'manual' },
    reviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsBuildReview', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const csRichProjectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceTopicId: { type: String, default: null },
    sourceTopicName: { type: String, default: '' },
    combinedTopics: [{ type: String }],
    isCombinedMultiTopic: { type: Boolean, default: false },
    linkedOpportunityId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsOpportunity', default: null },
    title: { type: String, required: true, trim: true, maxLength: 200 },
    description: { type: String, required: true },
    purpose: { type: String, required: true },
    features: [{ type: String }],
    userStories: [{ type: String }],
    techStack: [{ type: String }],
    dataModel: [{ type: String }],
    folderStructure: { type: String, default: '' },
    milestones: [milestoneSchema],
    acceptanceCriteria: [criteriaSchema],
    stretchGoals: [{ type: String }],
    estimatedHours: { type: Number, min: 1, default: 12 },
    portfolioValue: { type: String, default: '' },
    incomeValueEstimate: { type: String, default: '' },
    wealthLadderRung: { type: String, default: 'Rung 0: Proof of Work' },
    status: {
      type: String,
      enum: ['not_started', 'in_progress', 'in_review', 'done'],
      default: 'not_started',
      index: true,
    },
    githubRepoUrl: { type: String, trim: true, default: '' },
    liveUrl: { type: String, trim: true, default: '' },
    latestVerificationStatus: {
      type: String,
      enum: ['unverified', 'verified', 'needs_work'],
      default: 'unverified',
    },
    dailyTimeline: [timelineEntrySchema],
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

csRichProjectSchema.index({ userId: 1, createdAt: -1 });

export const CsRichProject = mongoose.model('CsRichProject', csRichProjectSchema);
