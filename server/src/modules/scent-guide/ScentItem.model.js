import mongoose from 'mongoose';

const variantSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    sizeBucket: {
      type: String,
      enum: ['small', 'big'],
      required: true,
    },
    sizeMl: { type: Number, required: true, min: 1, max: 500 },
    priceNgn: { type: Number, required: true, min: 500, max: 500000 },
    minNgn: { type: Number, min: 500, max: 500000 },
    maxNgn: { type: Number, min: 500, max: 500000 },
    isEstimate: { type: Boolean, default: true },
  },
  { _id: false }
);

const imageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    url: { type: String, required: true },
    thumbUrl: { type: String, default: '' },
    cardUrl: { type: String, default: '' },
    detailUrl: { type: String, default: '' },
    fallbackUrl: { type: String, default: '' },
    localPath: { type: String, default: '' },
    label: {
      type: String,
      enum: ['in_carton', 'out_of_carton', 'other'],
      default: 'other',
    },
    caption: { type: String, default: '', trim: true },
    sourceUrl: { type: String, default: '' },
    sourceSite: { type: String, default: '' },
    license: { type: String, default: '' },
    attribution: { type: String, default: '' },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    sha256: { type: String, default: '' },
    order: { type: Number, default: 0 },
    isUploaded: { type: Boolean, default: false },
    filename: { type: String, default: '' },
  },
  { _id: false }
);

const scentItemSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    house: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['edp', 'edt', 'oil_attar', 'decant', 'body_mist'],
      default: 'edp',
    },
    sizeMl: { type: Number, default: 100 },
    notes: {
      top: { type: [String], default: [] },
      heart: { type: [String], default: [] },
      base: { type: [String], default: [] },
    },
    family: {
      type: String,
      enum: ['fresh_citrus', 'woody_spicy', 'amber_sweet', 'aquatic_clean', 'oud_oriental', 'aromatic_fougere'],
      required: true,
      index: true,
    },
    occasions: { type: [String], default: [] },
    climateFit: { type: [String], default: ['heat'] }, // 'heat' | 'harmattan' | 'humid' | 'evening'
    genderStyle: {
      type: String,
      enum: ['masculine', 'unisex', 'feminine'],
      default: 'masculine',
      index: true,
    },
    projectionScore: { type: Number, min: 1, max: 5, default: 3 },
    longevityHours: { type: Number, min: 1, max: 24, default: 6 },
    minNgn: { type: Number, required: true, min: 500, max: 500000 },
    maxNgn: { type: Number, required: true, min: 500, max: 500000 },
    tier: {
      type: String,
      enum: ['3500-8000', '8000-15000', '15000-25000', '25000-35000', 'custom'],
      required: true,
      index: true,
    },
    variants: { type: [variantSchema], default: [] },
    images: { type: [imageSchema], default: [] },
    priceIsEstimate: { type: Boolean, default: true },
    isCustom: { type: Boolean, default: false, index: true },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    similarInSpiritTo: { type: String, default: '' },
    sourceName: { type: String, required: true },
    sourceUrl: { type: String, required: true },
    lastVerifiedDate: { type: String, required: true },
    authenticityNotes: { type: String, default: '' },
    decantTip: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'scent_catalog',
  }
);

scentItemSchema.index({ house: 1 });
scentItemSchema.index({ minNgn: 1, maxNgn: 1 });
scentItemSchema.index({ createdByUserId: 1 });

export const ScentItem =
  mongoose.models.ScentItem || mongoose.model('ScentItem', scentItemSchema);
