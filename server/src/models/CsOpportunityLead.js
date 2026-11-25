import mongoose from 'mongoose';

const csOpportunityLeadSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['osm_overpass', 'manual', 'job_post'],
      default: 'osm_overpass',
    },
    leadType: {
      type: String,
      enum: ['business', 'job'],
      default: 'business',
    },
    jobPostText: {
      type: String,
      default: '',
      maxLength: 8000,
    },
    externalOsmId: {
      type: String,
      default: '',
      trim: true,
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
      maxLength: 200,
    },
    category: {
      type: String,
      default: 'business',
      trim: true,
      maxLength: 80,
    },
    country: {
      type: String,
      enum: ['Nigeria', 'Benin', 'Other'],
      default: 'Nigeria',
    },
    city: {
      type: String,
      default: '',
      trim: true,
      maxLength: 100,
    },
    websiteUrl: {
      type: String,
      default: '',
      trim: true,
      maxLength: 500,
    },
    publicPhone: {
      type: String,
      default: '',
      trim: true,
      maxLength: 80,
    },
    publicEmail: {
      type: String,
      default: '',
      trim: true,
      maxLength: 160,
    },
    audit: {
      auditedAt: { type: Date, default: null },
      reachable: { type: Boolean, default: null },
      statusCode: { type: Number, default: null },
      isHttps: { type: Boolean, default: false },
      hasMobileViewport: { type: Boolean, default: false },
      hasTitle: { type: Boolean, default: false },
      hasMetaDescription: { type: Boolean, default: false },
      hasH1: { type: Boolean, default: false },
      hasWhatsappCta: { type: Boolean, default: false },
      hasContactLink: { type: Boolean, default: false },
      hasRobotsTxt: { type: Boolean, default: null },
      hasSitemap: { type: Boolean, default: null },
      detectedLang: { type: String, default: '' },
      titleText: { type: String, default: '' },
      whatIsWrong: { type: [String], default: [] },
      whatToFix: { type: [String], default: [] },
      suggestedPackageKey: { type: String, default: 'sme_refresh' },
      auditError: { type: String, default: '' },
    },
    outreachDraftEn: { type: String, default: '', maxLength: 6000 },
    outreachDraftFr: { type: String, default: '', maxLength: 6000 },
    auditReport: { type: mongoose.Schema.Types.Mixed, default: null },
    evidenceSummary: { type: mongoose.Schema.Types.Mixed, default: null },
    verification: { type: mongoose.Schema.Types.Mixed, default: null },
    scores: {
      need: { type: Number, default: null },
      fit: { type: Number, default: null },
      trust: { type: Number, default: null },
      composite: { type: Number, default: null },
      formula: { type: String, default: 'need × fit × trust' },
      manualOverride: { type: Number, default: null },
      overrideReason: { type: String, default: '', maxLength: 400 },
      effectiveScore: { type: Number, default: null },
    },
    markdownReport: { type: String, default: '', maxLength: 40000 },
    status: {
      type: String,
      enum: ['new', 'audited', 'draft_ready', 'contacted_by_user', 'archived'],
      default: 'new',
    },
  },
  { timestamps: true }
);

csOpportunityLeadSchema.index({ userId: 1, createdAt: -1 });
csOpportunityLeadSchema.index({ userId: 1, websiteUrl: 1 });

export const CsOpportunityLead = mongoose.model('CsOpportunityLead', csOpportunityLeadSchema);
export default CsOpportunityLead;
