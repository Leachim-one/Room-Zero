import mongoose from 'mongoose';

export const JOB_OFFERS = Object.freeze([
  'Pilot',
  'Starter',
  '3-pack',
  'Monthly',
  'tracking check',
]);

export const JOB_CURRENCIES = Object.freeze(['NGN', 'USD']);

const metaAdsJobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MetaAdsLead',
      default: null,
    },
    client: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    offer: {
      type: String,
      enum: JOB_OFFERS,
      required: true,
      default: 'Starter',
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      enum: JOB_CURRENCIES,
      default: 'NGN',
    },
    fxRateUsed: {
      type: Number,
      default: 1400,
      min: 1,
    },
    depositDue: {
      type: Number,
      required: true,
      min: 0,
    },
    depositReceived: {
      type: Boolean,
      default: false,
    },
    depositReceivedAt: {
      type: Date,
      default: null,
    },
    balancePaid: {
      type: Boolean,
      default: false,
    },
    balancePaidAt: {
      type: Date,
      default: null,
    },
    cleanFilesReleased: {
      type: Boolean,
      default: false,
    },
    cleanFilesReleasedAt: {
      type: Date,
      default: null,
    },
    revisionRoundUsed: {
      type: Number,
      default: 0,
      min: 0,
      max: 20,
    },
    deliveryDate: {
      type: String,
      default: null,
      trim: true,
    },
    testimonialReceived: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1500,
    },
  },
  {
    collection: 'meta_ads_jobs',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

metaAdsJobSchema.index({ userId: 1, createdAt: -1 }, { name: 'userId_1_createdAt_-1' });

export const MetaAdsJob =
  mongoose.models.MetaAdsJob || mongoose.model('MetaAdsJob', metaAdsJobSchema);
