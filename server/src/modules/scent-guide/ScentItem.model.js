import mongoose from 'mongoose';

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
      enum: ['masculine', 'unisex'],
      default: 'masculine',
      index: true,
    },
    projectionScore: { type: Number, min: 1, max: 5, default: 3 },
    longevityHours: { type: Number, min: 1, max: 18, default: 6 },
    minNgn: { type: Number, required: true, min: 3500, max: 35000 },
    maxNgn: { type: Number, required: true, min: 3500, max: 35000 },
    tier: {
      type: String,
      enum: ['3500-8000', '8000-15000', '15000-25000', '25000-35000'],
      required: true,
      index: true,
    },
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

export const ScentItem =
  mongoose.models.ScentItem || mongoose.model('ScentItem', scentItemSchema);
