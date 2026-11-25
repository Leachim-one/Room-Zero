import mongoose from 'mongoose';

/**
 * Shared non-PII public API cache & persistent rate-limit tracker for Online Opportunities.
 * Deliberately does NOT attach a MongoDB TTL drop index so expired entries remain readable
 * as stale fallback with an explicit age warning when upstream public APIs fail.
 */
const csLeadSourceCacheSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ['osm_overpass', 'remotive', 'remoteok', 'jobicy', 'hn_whoishiring'],
      required: true,
      index: true,
    },
    cacheKey: {
      type: String,
      required: true,
      trim: true,
      maxLength: 240,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    endpointUsed: {
      type: String,
      default: '',
      maxLength: 400,
    },
    attribution: {
      type: String,
      default: '',
      maxLength: 300,
    },
    fetchedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    // Sliding log of live upstream fetch timestamps used for strict source rate limits (e.g. Remotive 4/day & 2/min)
    fetchTimestamps: {
      type: [Date],
      default: [],
    },
  },
  { timestamps: true }
);

csLeadSourceCacheSchema.index({ source: 1, cacheKey: 1 }, { unique: true });

export const CsLeadSourceCache = mongoose.model('CsLeadSourceCache', csLeadSourceCacheSchema);
export default CsLeadSourceCache;
