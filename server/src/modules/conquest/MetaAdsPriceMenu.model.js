import mongoose from 'mongoose';

const priceTierSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    label: { type: String, required: true, trim: true, maxlength: 140 },
    minNgn: { type: Number, required: true, min: 0 },
    maxNgn: { type: Number, required: true, min: 0 },
    unit: { type: String, default: 'per video', trim: true, maxlength: 60 },
    notes: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { _id: false }
);

const metaAdsPriceMenuSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    fxRateNgnPerUsd: {
      type: Number,
      default: 1400,
      min: 1,
    },
    fxReminderNote: {
      type: String,
      default: 'Planning rate: NGN 1,400 per USD. Check the live FX rate before quoting any client.',
      trim: true,
      maxlength: 300,
    },
    tiers: {
      type: [priceTierSchema],
      default: [],
    },
  },
  {
    collection: 'meta_ads_price_menu',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const MetaAdsPriceMenu =
  mongoose.models.MetaAdsPriceMenu || mongoose.model('MetaAdsPriceMenu', metaAdsPriceMenuSchema);
