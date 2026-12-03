import mongoose from 'mongoose';
import { TRANSACTION_KINDS, TRANSACTION_FOR_WHOM } from './TreasuryTransaction.model.js';

const treasuryParserRuleSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    keyword: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    normalizedKeyword: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 80,
    },
    kind: {
      type: String,
      enum: TRANSACTION_KINDS,
      required: true,
      default: 'expense',
    },
    category: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    forWhom: {
      type: String,
      enum: TRANSACTION_FOR_WHOM,
      default: '',
    },
    hitCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'treasury_parser_rules',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryParserRuleSchema.index(
  { userId: 1, normalizedKeyword: 1 },
  { unique: true, name: 'userId_1_normalizedKeyword_1' }
);

export const TreasuryParserRule =
  mongoose.models.TreasuryParserRule ||
  mongoose.model('TreasuryParserRule', treasuryParserRuleSchema);
