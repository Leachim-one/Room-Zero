import mongoose from 'mongoose';

const quarterlyReviewSchema = new mongoose.Schema(
  {
    periodLabel: { type: String, required: true }, // e.g. '2026-Q4'
    reviewedAt: { type: Date, default: Date.now },
    verdict: { type: String, enum: ['on_track', 'behind', 'ahead'], required: true },
    reasoning: { type: String, required: true },
    metricsSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
    adjustments: [{ type: String }],
  },
  { _id: true }
);

const csDirectionPlanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['proposed', 'active', 'superseded'],
      default: 'proposed',
      index: true,
    },
    userConfirmedAt: { type: Date, default: null },
    primaryPath: {
      name: { type: String, required: true },
      thesis: { type: String, required: true },
      whyItFitsYou: { type: String, required: true },
      remoteGlobalFit: { type: String, required: true },
      nigeriaAfricaContext: { type: String, required: true },
      aiEraDurability: { type: String, required: true },
      marketDemandByRegion: {
        nigeriaAfrica: { type: String, default: '' },
        us: { type: String, default: '' },
        france: { type: String, default: '' },
        canada: { type: String, default: '' },
        china: { type: String, default: '' },
      },
      estimatedIncomeRanges: [
        {
          stage: String,
          estimateNote: String,
          _id: false,
        },
      ],
    },
    backupPath: {
      name: { type: String, required: true },
      thesis: { type: String, required: true },
      whenToPivot: { type: String, required: true },
    },
    aiAgentsDirectAnswer: { type: String, required: true },
    comparisonTable: [
      {
        option: String,
        demandGlobal: String,
        demandNigeriaAfrica: String,
        aiEraDurability: String,
        speedToFirstNaira: String,
        ownableAssetCeiling: String,
        honestVerdict: String,
        _id: false,
      },
    ],
    threeHorizons: {
      horizon1Earn: {
        window: { type: String, default: '0-12 months' },
        objective: String,
        concreteRoutes: [String],
        firstIncomeMilestones: [String],
      },
      horizon2Own: {
        window: { type: String, default: '1-4 years' },
        objective: String,
        equityAssetsToBuild: [String],
        moatStrategy: String,
      },
      horizon3Scale: {
        window: { type: String, default: '5-15 years' },
        objective: String,
        distributionCapitalHiring: [String],
        africanGlobalExpansion: String,
      },
    },
    nigeriaAfricaOpportunities: [
      {
        sector: String,
        opportunity: String,
        whyFromNigeria: String,
        estimateNote: String,
        _id: false,
      },
    ],
    curriculumBackboneVerdict: {
      fitsHorizon1: { type: Boolean, default: true },
      honestVerdict: { type: String, required: true },
      keepAsBackboneReason: { type: String, default: '' },
      proposedChangesSummary: { type: String, default: '' },
    },
    roadmap: {
      firstIncomeSteps: [
        {
          stepNumber: Number,
          title: String,
          targetOutcome: String,
          estHours: Number,
          completed: { type: Boolean, default: false },
          _id: false,
        },
      ],
      oneYearMap: [String],
      fiveYearMap: [String],
      tenYearMap: [String],
    },
    quarterlyReviews: [quarterlyReviewSchema],
    sources: [
      {
        title: String,
        url: String,
        snippet: String,
        provider: String,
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

csDirectionPlanSchema.index({ userId: 1, createdAt: -1 });

export const CsDirectionPlan = mongoose.model('CsDirectionPlan', csDirectionPlanSchema);
