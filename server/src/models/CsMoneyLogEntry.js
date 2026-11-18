import mongoose from 'mongoose';

const csMoneyLogEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['income', 'cost'],
      required: true,
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    monthKey: {
      type: String, // YYYY-MM
      required: true,
      match: /^\d{4}-\d{2}$/,
      index: true,
    },
    source: {
      type: String,
      trim: true,
      required: true,
      maxLength: 100,
    },
    category: {
      type: String,
      enum: [
        'client_work',
        'freelance',
        'product_saas',
        'remote_contract',
        'gift_grant',
        'hosting',
        'domain',
        'ai_api',
        'data_internet',
        'power_generator',
        'tools',
        'other',
      ],
      default: 'other',
    },
    client: { type: String, trim: true, maxLength: 140, default: '' },
    project: { type: String, trim: true, maxLength: 160, default: '' },
    notes: { type: String, trim: true, maxLength: 600, default: '' },
    // Section 2C.B FX & Naira storage fields
    originalAmount: { type: Number, required: true, min: 0 },
    originalCurrency: {
      type: String,
      enum: ['NGN', 'USD', 'EUR', 'GBP'],
      default: 'NGN',
    },
    rateTier: {
      type: String,
      enum: ['official', 'parallel', 'custom_platform', 'manual_override', 'local_ngn'],
      default: 'local_ngn',
    },
    exchangeRateUsed: { type: Number, required: true, min: 0.01, default: 1 },
    rateDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    rateSourceNote: { type: String, default: '' },
    nairaValue: { type: Number, required: true, min: 0 },
    // Section 2C.D: counts toward ladder/income ONLY when settlementStatus === 'received'
    settlementStatus: {
      type: String,
      enum: ['received', 'invoiced', 'promised'],
      default: 'received',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

csMoneyLogEntrySchema.index({ userId: 1, date: -1 });
csMoneyLogEntrySchema.index({ userId: 1, monthKey: -1, type: 1 });

export const CsMoneyLogEntry = mongoose.model('CsMoneyLogEntry', csMoneyLogEntrySchema);
