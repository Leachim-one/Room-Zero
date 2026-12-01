import mongoose from 'mongoose';

export const TRANSACTION_DIRECTIONS = Object.freeze(['expense', 'income', 'transfer']);
export const TRANSACTION_KINDS = Object.freeze(['expense', 'income', 'investment', 'savings']);
export const TRANSACTION_SOURCES = Object.freeze([
  'manual',
  'telegram',
  'parsed',
  'import',
  'conquest',
]);
export const TRANSACTION_RECIPIENTS = Object.freeze([
  'me',
  'girlfriend',
  'others',
  'responsibilities',
  'general',
]);
export const TRANSACTION_REASON_TAGS = Object.freeze([
  'planned',
  'responsibility',
  'craving',
  'generosity',
  'other',
]);
export const TREASURY_CURRENCIES = Object.freeze(['NGN', 'XOF']);

const treasuryTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TreasuryAccount',
      default: null,
    },
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    // Field-level AES-256-GCM encrypted numeric amount (NGN) — NEVER stored in plaintext
    amountEnc: {
      type: String,
      required: true,
    },
    direction: {
      type: String,
      enum: TRANSACTION_DIRECTIONS,
      required: true,
      default: 'expense',
    },
    kind: {
      type: String,
      enum: TRANSACTION_KINDS,
      required: true,
      default: 'expense',
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    subcategory: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    recipient: {
      type: String,
      enum: TRANSACTION_RECIPIENTS,
      default: 'me',
    },
    reasonTag: {
      type: String,
      enum: TRANSACTION_REASON_TAGS,
      default: 'planned',
    },
    currency: {
      type: String,
      enum: TREASURY_CURRENCIES,
      default: 'NGN',
    },
    // Field-level AES-256-GCM encrypted personal note and merchant string
    noteEnc: {
      type: String,
      default: '',
    },
    merchantEnc: {
      type: String,
      default: '',
    },
    source: {
      type: String,
      enum: TRANSACTION_SOURCES,
      default: 'manual',
    },
    confidence: {
      type: Number,
      default: 1,
      min: 0,
      max: 1,
    },
    needsClarification: {
      type: Boolean,
      default: false,
    },
    sourceRef: {
      type: String,
      default: undefined,
      trim: true,
      maxlength: 120,
    },
    idempotencyKey: {
      type: String,
      default: undefined,
      trim: true,
      maxlength: 128,
    },
  },
  {
    collection: 'transactions',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryTransactionSchema.index({ userId: 1, date: -1 }, { name: 'userId_1_date_-1' });
treasuryTransactionSchema.index({ userId: 1, kind: 1, date: -1 }, { name: 'userId_1_kind_1_date_-1' });
treasuryTransactionSchema.index(
  { userId: 1, category: 1, date: -1 },
  { name: 'userId_1_category_1_date_-1' }
);
treasuryTransactionSchema.index(
  { userId: 1, recipient: 1, date: -1 },
  { name: 'userId_1_recipient_1_date_-1' }
);
treasuryTransactionSchema.index(
  { userId: 1, sourceRef: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceRef: { $type: 'string' } },
    name: 'userId_1_sourceRef_1',
  }
);
treasuryTransactionSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
    name: 'userId_1_idempotencyKey_1',
  }
);

export const TreasuryTransaction =
  mongoose.models.TreasuryTransaction ||
  mongoose.model('TreasuryTransaction', treasuryTransactionSchema);
