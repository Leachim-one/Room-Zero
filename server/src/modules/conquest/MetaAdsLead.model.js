import mongoose from 'mongoose';

export const LEAD_CHANNELS = Object.freeze([
  'Instagram',
  'WhatsApp',
  'email',
  'Upwork',
  'Fiverr',
]);

export const LEAD_STATUSES = Object.freeze([
  'found',
  'messaged',
  'replied',
  'preview sent',
  'quoted',
  'deposit paid',
  'delivered',
  'balance paid',
  'lost',
]);

const followupSchema = new mongoose.Schema(
  {
    dayOffset: { type: Number, enum: [3, 7], required: true },
    dueDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    doneAt: { type: Date, default: null },
  },
  { _id: false }
);

const metaAdsLeadSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    business: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    niche: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    channel: {
      type: String,
      enum: LEAD_CHANNELS,
      default: 'Instagram',
    },
    observation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 600,
    },
    status: {
      type: String,
      enum: LEAD_STATUSES,
      default: 'found',
    },
    date_messaged: {
      type: String,
      default: null,
      trim: true,
    },
    followups: {
      type: [followupSchema],
      default: [],
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1500,
    },
  },
  {
    collection: 'meta_ads_leads',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

metaAdsLeadSchema.index(
  { userId: 1, status: 1, updatedAt: -1 },
  { name: 'userId_1_status_1_updatedAt_-1' }
);
metaAdsLeadSchema.index(
  { userId: 1, date_messaged: -1 },
  { name: 'userId_1_date_messaged_-1' }
);

export const MetaAdsLead =
  mongoose.models.MetaAdsLead || mongoose.model('MetaAdsLead', metaAdsLeadSchema);
