import mongoose from 'mongoose';
import { DEFAULT_PRICING_PACKAGES } from '../config/csPricingTable.js';

export const DEFAULT_TARGET_SKILLS = [
  'MERN stack',
  'Node.js/Express',
  'MongoDB',
  'React',
  'REST APIs',
  'Authentication',
  'Payment integration',
  'Deployment',
];

export const DEFAULT_RATE_CARD = DEFAULT_PRICING_PACKAGES.map((pkg, idx) => {
  const usdDefaults = [
    { min: 150, max: 350, currency: 'USD', label: '$150 – $350', effort: 'S' },
    { min: 450, max: 1200, currency: 'USD', label: '$450 – $1,200', effort: 'M' },
    { min: 1200, max: 3500, currency: 'USD', label: '$1,200 – $3,500', effort: 'L' },
  ][idx] || { min: 250, max: 750, currency: 'USD', label: '$250 – $750', effort: 'M' };

  return {
    key: pkg.key,
    title: pkg.title,
    effort: usdDefaults.effort,
    usdRange: { min: usdDefaults.min, max: usdDefaults.max, currency: 'USD', label: usdDefaults.label },
    ngnRange: { ...pkg.ngnRange },
    xofRange: { ...pkg.xofRange },
    typicalTurnaround: pkg.typicalTurnaround,
    scopeBullets: [...pkg.scopeBullets],
    valueReasoning: pkg.valueReasoning,
  };
});

const rateRangeSchema = new mongoose.Schema(
  {
    min: { type: Number, default: 0 },
    max: { type: Number, default: 0 },
    currency: { type: String, default: 'USD', trim: true, maxLength: 10 },
    label: { type: String, default: '', trim: true, maxLength: 80 },
  },
  { _id: false }
);

const ratePackageSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxLength: 60 },
    title: { type: String, required: true, trim: true, maxLength: 200 },
    effort: { type: String, enum: ['S', 'M', 'L'], default: 'M' },
    usdRange: { type: rateRangeSchema, default: () => ({ min: 150, max: 350, currency: 'USD', label: '$150 – $350' }) },
    ngnRange: { type: rateRangeSchema, default: () => ({ min: 45000, max: 120000, currency: 'NGN', label: '₦45,000 – ₦120,000' }) },
    xofRange: { type: rateRangeSchema, default: () => ({ min: 25000, max: 75000, currency: 'XOF', label: '25,000 – 75,000 FCFA' }) },
    typicalTurnaround: { type: String, default: '3–7 days', trim: true, maxLength: 60 },
    scopeBullets: { type: [String], default: [] },
    valueReasoning: { type: String, default: '', trim: true, maxLength: 500 },
  },
  { _id: false }
);

const csOpportunityProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    skills: {
      type: [String],
      default: () => [...DEFAULT_TARGET_SKILLS],
    },
    countriesAndRegions: {
      type: [String],
      default: () => ['Nigeria', 'Benin', 'West Africa', 'Africa', 'Global Remote'],
    },
    languages: {
      type: [String],
      default: () => ['EN', 'FR'],
    },
    contractOrFreelanceOnly: {
      type: Boolean,
      default: false,
    },
    remoteFriendlyForWestAfrica: {
      type: Boolean,
      default: true,
    },
    rateCard: {
      type: [ratePackageSchema],
      default: () => DEFAULT_RATE_CARD.map((p) => ({ ...p })),
    },
    manualFxNote: {
      type: String,
      default: '',
      trim: true,
      maxLength: 300,
    },
  },
  { timestamps: true }
);

export const CsOpportunityProfile = mongoose.model('CsOpportunityProfile', csOpportunityProfileSchema);
export default CsOpportunityProfile;
