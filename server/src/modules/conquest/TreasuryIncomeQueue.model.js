import mongoose from 'mongoose';

export const TREASURY_QUEUE_STATUSES = Object.freeze(['queued', 'synced']);
export const TREASURY_PAYMENT_KINDS = Object.freeze(['deposit', 'balance']);

const treasuryIncomeQueueSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceModule: {
      type: String,
      default: 'conquest',
      trim: true,
      maxlength: 40,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MetaAdsJob',
      required: true,
    },
    paymentKind: {
      type: String,
      enum: TREASURY_PAYMENT_KINDS,
      required: true,
    },
    client: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    category: {
      type: String,
      default: 'Meta Ads',
      trim: true,
      maxlength: 60,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      enum: ['NGN', 'USD'],
      default: 'NGN',
    },
    nairaAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    fxRateUsed: {
      type: Number,
      default: 1400,
      min: 1,
    },
    status: {
      type: String,
      enum: TREASURY_QUEUE_STATUSES,
      default: 'queued',
    },
    treasuryWasEnabled: {
      type: Boolean,
      default: false,
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
  },
  {
    collection: 'treasury_income_queue',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryIncomeQueueSchema.index(
  { userId: 1, jobId: 1, paymentKind: 1 },
  { unique: true, name: 'userId_1_jobId_1_paymentKind_1' }
);
treasuryIncomeQueueSchema.index({ userId: 1, paidAt: -1 }, { name: 'userId_1_paidAt_-1' });

export const TreasuryIncomeQueue =
  mongoose.models.TreasuryIncomeQueue ||
  mongoose.model('TreasuryIncomeQueue', treasuryIncomeQueueSchema);
