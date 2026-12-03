import mongoose from 'mongoose';

export const ACCOUNT_TYPES = Object.freeze([
  'bank',
  'cash',
  'savings',
  'mobile_money',
  'investment',
]);

const treasuryAccountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    type: {
      type: String,
      enum: ACCOUNT_TYPES,
      default: 'bank',
    },
    currency: {
      type: String,
      default: 'NGN',
      trim: true,
      maxlength: 8,
    },
    // Field-level AES-256-GCM encrypted starting balance
    balanceEnc: {
      type: String,
      default: '',
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    archived: {
      type: Boolean,
      default: false,
    },
  },
  {
    collection: 'accounts',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryAccountSchema.index({ userId: 1, name: 1 }, { unique: true, name: 'userId_1_name_1' });

export const TreasuryAccount =
  mongoose.models.TreasuryAccount || mongoose.model('TreasuryAccount', treasuryAccountSchema);
