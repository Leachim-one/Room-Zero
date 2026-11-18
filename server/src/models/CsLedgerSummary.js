import mongoose from 'mongoose';

const csLedgerSummarySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    periodType: {
      type: String,
      enum: ['weekly', 'monthly'],
      required: true,
    },
    periodKey: {
      type: String, // e.g. '2026-W47' or '2026-11'
      required: true,
    },
    startDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    endDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    metrics: {
      hoursLearned: { type: Number, default: 0 },
      hoursBuilt: { type: Number, default: 0 },
      hoursRead: { type: Number, default: 0 },
      sessionsCompleted: { type: Number, default: 0 },
      sessionsAbandoned: { type: Number, default: 0 },
      topicsCount: { type: Number, default: 0 },
      projectsTouchedCount: { type: Number, default: 0 },
    },
    moneyMetrics: {
      incomeNaira: { type: Number, default: 0 },
      costsNaira: { type: Number, default: 0 },
      netNaira: { type: Number, default: 0 },
      runwayMonths: { type: Number, default: null },
      fxRateSummary: { type: String, default: '' },
    },
    whatLearned: [{ type: String }],
    whatBuilt: [{ type: String }],
    patterns: [{ type: String }],
    wins: [{ type: String }],
    gaps: [{ type: String }],
    nextFocus: { type: String, default: '' },
    narrativeSummary: { type: String, default: '' },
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

csLedgerSummarySchema.index({ userId: 1, periodType: 1, periodKey: 1 }, { unique: true });

export const CsLedgerSummary = mongoose.model('CsLedgerSummary', csLedgerSummarySchema);
