import mongoose from 'mongoose';

const treasuryBudgetSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    period: {
      type: String,
      enum: ['weekly', 'monthly'],
      default: 'monthly',
    },
    // Field-level AES-256-GCM encrypted NGN limit
    limitEnc: {
      type: String,
      required: true,
    },
    envelopeMode: {
      type: Boolean,
      default: false,
    },
    waitRule24h: {
      type: Boolean,
      default: false,
    },
    active: {
      type: Boolean,
      default: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'budgets',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryBudgetSchema.index(
  { userId: 1, category: 1, period: 1 },
  { unique: true, name: 'userId_1_category_1_period_1' }
);

export const TreasuryBudget =
  mongoose.models.TreasuryBudget || mongoose.model('TreasuryBudget', treasuryBudgetSchema);
