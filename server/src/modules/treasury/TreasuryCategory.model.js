import mongoose from 'mongoose';
import { TRANSACTION_KINDS, TRANSACTION_RECIPIENTS } from './TreasuryTransaction.model.js';

const treasuryCategorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    direction: {
      type: String,
      enum: ['expense', 'income', 'both'],
      default: 'expense',
    },
    defaultKind: {
      type: String,
      enum: TRANSACTION_KINDS,
      default: 'expense',
    },
    icon: {
      type: String,
      default: 'tag',
      trim: true,
      maxlength: 40,
    },
    color: {
      type: String,
      default: '#C2410C',
      trim: true,
      maxlength: 32,
    },
    archived: {
      type: Boolean,
      default: false,
    },
    legacy: {
      type: Boolean,
      default: false,
    },
    hiddenForNewEntries: {
      type: Boolean,
      default: false,
    },
    defaultRecipient: {
      type: String,
      enum: TRANSACTION_RECIPIENTS,
      default: 'me',
    },
    subcategories: {
      type: [String],
      default: [],
    },
    isDefault: {
      type: Boolean,
      default: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    collection: 'categories',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryCategorySchema.index({ userId: 1, slug: 1 }, { unique: true, name: 'userId_1_slug_1' });

export const TreasuryCategory =
  mongoose.models.TreasuryCategory || mongoose.model('TreasuryCategory', treasuryCategorySchema);
