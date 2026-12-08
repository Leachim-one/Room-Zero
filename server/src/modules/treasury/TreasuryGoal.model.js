import mongoose from 'mongoose';

export const GOAL_KINDS = Object.freeze([
  'savings',
  'investment',
  'good_deeds',
  'family',
  'custom',
]);

const treasuryGoalSchema = new mongoose.Schema(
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
      maxlength: 140,
    },
    kind: {
      type: String,
      enum: GOAL_KINDS,
      default: 'savings',
    },
    // Field-level AES-256-GCM encrypted amounts and notes
    targetEnc: {
      type: String,
      required: true,
    },
    currentEnc: {
      type: String,
      default: '',
    },
    savingsPctOfIncome: {
      type: Number,
      default: 0,
      min: 0,
      max: 90,
    },
    targetDate: {
      type: String,
      default: null,
      trim: true,
    },
    contributions: {
      type: [
        new mongoose.Schema(
          {
            amountEnc: { type: String, required: true },
            date: { type: String, required: true, trim: true },
            noteEnc: { type: String, default: '' },
            transactionId: {
              type: mongoose.Schema.Types.ObjectId,
              ref: 'TreasuryTransaction',
              default: null,
            },
            createdAt: { type: Date, default: Date.now },
          },
          { _id: true }
        ),
      ],
      default: [],
    },
    noteEnc: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['active', 'done'],
      default: 'active',
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'goals',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

treasuryGoalSchema.index({ userId: 1, status: 1 }, { name: 'userId_1_status_1' });
treasuryGoalSchema.index({ userId: 1, name: 1 }, { unique: true, name: 'userId_1_name_1' });

export const TreasuryGoal =
  mongoose.models.TreasuryGoal || mongoose.model('TreasuryGoal', treasuryGoalSchema);
