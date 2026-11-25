import mongoose from 'mongoose';

const csSiteAuditCacheSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    normalizedUrl: {
      type: String,
      required: true,
      trim: true,
      maxLength: 500,
    },
    websiteUrl: {
      type: String,
      required: true,
      trim: true,
      maxLength: 500,
    },
    businessName: {
      type: String,
      default: '',
      trim: true,
      maxLength: 200,
    },
    country: {
      type: String,
      enum: ['Nigeria', 'Benin', 'Other'],
      default: 'Nigeria',
    },
    audit: { type: mongoose.Schema.Types.Mixed, default: null },
    report: { type: mongoose.Schema.Types.Mixed, default: null },
    evidenceSummary: { type: mongoose.Schema.Types.Mixed, default: null },
    verification: { type: mongoose.Schema.Types.Mixed, default: null },
    scores: { type: mongoose.Schema.Types.Mixed, default: null },
    outreachDraftEn: { type: String, default: '' },
    outreachDraftFr: { type: String, default: '' },
    markdownReport: { type: String, default: '' },
    llmUsed: { type: Boolean, default: false },
    verifierDroppedCount: { type: Number, default: 0 },
    auditedAt: { type: Date, default: Date.now },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

csSiteAuditCacheSchema.index({ userId: 1, normalizedUrl: 1 }, { unique: true });
csSiteAuditCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const CsSiteAuditCache = mongoose.model('CsSiteAuditCache', csSiteAuditCacheSchema);
export default CsSiteAuditCache;
