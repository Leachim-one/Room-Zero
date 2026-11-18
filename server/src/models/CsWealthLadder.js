import mongoose from 'mongoose';

const rungSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    key: { type: String, required: true },
    title: { type: String, required: true },
    horizon: { type: String, default: 'H1 Earn' },
    customTargetForPath: { type: String, default: '' },
    targetNairaMin: { type: Number, min: 0, default: null },
    targetCurrencyNote: { type: String, default: '' },
    exactRequirementsToClear: [{ type: String }],
    achieved: { type: Boolean, default: false },
    achievedAt: { type: Date, default: null },
    confirmedActuallyReceived: { type: Boolean, default: false },
    celebrationProof: { type: String, default: '' },
    proofUrl: { type: String, default: '' },
  },
  { _id: false }
);

const csWealthLadderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    customizedForPath: { type: String, default: 'AI-Enabled Full-Stack & Fintech Engineer' },
    currentRungIndex: { type: Number, default: 0, min: 0, max: 10 },
    lastFxRateUsed: { type: Number, default: null },
    lastFxRateDate: { type: String, default: '' },
    quarterlyRecheckDueAt: { type: String, default: '' },
    rungs: [rungSchema],
    milestonesCelebrated: [
      {
        rungIndex: Number,
        title: String,
        celebrationMessage: String,
        proofSummary: String,
        confirmedActuallyReceived: { type: Boolean, default: true },
        celebratedAt: { type: Date, default: Date.now },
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

export const CsWealthLadder = mongoose.model('CsWealthLadder', csWealthLadderSchema);
