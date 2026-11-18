import mongoose from 'mongoose';

const csOpportunitySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxLength: 180 },
    normalizedTitle: { type: String, trim: true, index: true },
    description: { type: String, trim: true, maxLength: 2000, default: '' },
    suggestedBy: { type: String, trim: true, maxLength: 120, default: 'Self / Friend' },
    claimedIncome: { type: String, trim: true, maxLength: 200, default: 'Unspecified' },
    estimatedCost: { type: String, trim: true, maxLength: 160, default: 'Minimal' },
    claimedIncomeOriginalAmount: { type: Number, min: 0, default: null },
    claimedIncomeCurrency: { type: String, default: 'NGN' },
    claimedIncomeNaira: { type: Number, min: 0, default: null },
    estimatedCostOriginalAmount: { type: Number, min: 0, default: 0 },
    estimatedCostCurrency: { type: String, default: 'NGN' },
    estimatedCostNaira: { type: Number, min: 0, default: 0 },
    exchangeRateUsed: { type: Number, default: null },
    rateDate: { type: String, default: '' },
    rateTier: { type: String, default: 'parallel' },
    timeNeeded: { type: String, trim: true, maxLength: 160, default: 'Unspecified' },
    status: {
      type: String,
      enum: ['adopted', 'standby', 'dropped'],
      required: true,
      index: true,
    },
    verdictReasoning: { type: String, required: true },
    ethicalScamCheck: {
      isIllegalOrScam: { type: Boolean, default: false },
      flags: [{ type: String }],
      explanation: { type: String, default: '' },
    },
    horizonFit: { type: String, default: '' },
    wealthLadderRung: { type: String, default: 'Rung 1: First Online Naira' },
    standbyTrigger: { type: String, default: '' },
    standbyRevisitDate: { type: String, default: null }, // YYYY-MM-DD
    standbyLastRemindedAt: { type: Date, default: null },
    dropReason: { type: String, default: '' },
    adoptedActionSteps: [{ type: String }],
    linkedPriorDropRef: {
      opportunityId: { type: mongoose.Schema.Types.ObjectId, default: null },
      title: { type: String, default: null },
      droppedOn: { type: String, default: null },
      dropReason: { type: String, default: null },
    },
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

csOpportunitySchema.index({ userId: 1, status: 1, createdAt: -1 });

export const CsOpportunity = mongoose.model('CsOpportunity', csOpportunitySchema);
