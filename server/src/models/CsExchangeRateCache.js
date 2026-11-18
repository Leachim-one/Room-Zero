import mongoose from 'mongoose';

const csExchangeRateCacheSchema = new mongoose.Schema(
  {
    pair: {
      type: String,
      required: true,
      unique: true,
      default: 'USD_NGN',
    },
    officialRate: { type: Number, required: true, min: 1 },
    parallelRate: { type: Number, required: true, min: 1 },
    eurNgnRate: { type: Number, min: 1, default: null },
    gbpNgnRate: { type: Number, min: 1, default: null },
    rateDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    fetchedAt: { type: Date, default: Date.now },
    sourceUrl: { type: String, default: '' },
    provider: { type: String, default: 'live_api' },
    parallelNote: {
      type: String,
      default: 'Official spot rate queried live; parallel/payout spread estimated or user-specified.',
    },
  },
  { timestamps: true }
);

export const CsExchangeRateCache = mongoose.model('CsExchangeRateCache', csExchangeRateCacheSchema);
