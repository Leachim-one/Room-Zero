import mongoose from 'mongoose';

export const LEAD_SOURCES = [
  'osm_overpass',
  'remotive',
  'remoteok',
  'jobicy',
  'hn_whoishiring',
  'manual',
  'csv_import',
  'paste_url',
  'job_post',
];

export const PIPELINE_STATUSES = [
  'new',
  'verified',
  'drafted',
  'contacted',
  'replied',
  'won',
  'lost',
  // Legacy A5 compatibility statuses
  'audited',
  'draft_ready',
  'contacted_by_user',
  'archived',
];

export function normalizeLeadStatus(rawStatus = 'new') {
  const s = String(rawStatus || 'new').trim().toLowerCase();
  if (s === 'audited') return 'verified';
  if (s === 'draft_ready') return 'drafted';
  if (s === 'contacted_by_user') return 'contacted';
  if (s === 'archived') return 'lost';
  if (['new', 'verified', 'drafted', 'contacted', 'replied', 'won', 'lost'].includes(s)) return s;
  return 'new';
}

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
      enum: LEAD_SOURCES,
      default: 'osm_overpass',
    },
    leadType: {
      type: String,
      enum: ['business', 'job'],
      default: 'business',
    },
    externalId: {
      type: String,
      default: '',
      trim: true,
      maxLength: 240,
    },
    externalOsmId: {
      type: String,
      default: '',
      trim: true,
      maxLength: 160,
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
      maxLength: 200,
    },
    roleOrNeed: {
      type: String,
      default: '',
      trim: true,
      maxLength: 300,
    },
    category: {
      type: String,
      default: 'business',
      trim: true,
      maxLength: 80,
    },
    country: {
      type: String,
      default: 'Nigeria',
      trim: true,
      maxLength: 80,
    },
    city: {
      type: String,
      default: '',
      trim: true,
      maxLength: 100,
    },
    language: {
      type: String,
      enum: ['EN', 'FR', 'Other'],
      default: 'EN',
    },
    websiteUrl: {
      type: String,
      default: '',
      trim: true,
      maxLength: 500,
    },
    publicContactUrl: {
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
    description: {
      type: String,
      default: '',
      trim: true,
      maxLength: 4000,
    },
    postedAt: {
      type: Date,
      default: null,
    },
    jobPostText: {
      type: String,
      default: '',
      maxLength: 8000,
    },
    evidence: {
      type: [
        {
          url: { type: String, default: '', maxLength: 500 },
          snippet: { type: String, default: '', maxLength: 500 },
        },
      ],
      default: [],
    },
    rawSourceAttribution: {
      type: String,
      default: '',
      trim: true,
      maxLength: 300,
    },
    offers: {
      type: [
        {
          title: { type: String, default: '', maxLength: 200 },
          effort: { type: String, enum: ['S', 'M', 'L'], default: 'M' },
          currency: { type: String, enum: ['USD', 'NGN', 'XOF'], default: 'NGN' },
          priceLabel: { type: String, default: '', maxLength: 100 },
          why: { type: String, default: '', maxLength: 500 },
          evidenceRef: { type: String, default: '', maxLength: 500 },
          firstStep: { type: String, default: '', maxLength: 400 },
        },
      ],
      default: [],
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
    notes: {
      type: String,
      default: '',
      maxLength: 3000,
    },
    followUpDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: PIPELINE_STATUSES,
      default: 'new',
    },
  },
  { timestamps: true }
);

csOpportunityLeadSchema.index({ userId: 1, createdAt: -1 });
csOpportunityLeadSchema.index({ userId: 1, websiteUrl: 1 });
csOpportunityLeadSchema.index({ userId: 1, source: 1, externalId: 1 });

export const CsOpportunityLead = mongoose.model('CsOpportunityLead', csOpportunityLeadSchema);
export default CsOpportunityLead;
