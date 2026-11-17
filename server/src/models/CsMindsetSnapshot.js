import mongoose from 'mongoose';

const csMindsetSnapshotSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    score: { type: Number, min: 0, default: 0 },
    rank: { type: String, default: 'Initiate Builder' },
    nextChallenge: { type: String, default: '' },
    breakdown: {
      consistencyPoints: { type: Number, default: 0 },
      hoursPoints: { type: Number, default: 0 },
      verifiedBuildsPoints: { type: Number, default: 0 },
      questsPoints: { type: Number, default: 0 },
      incomeActionsPoints: { type: Number, default: 0 },
      wealthLadderPoints: { type: Number, default: 0 },
      booksPoints: { type: Number, default: 0 },
      skillLevelsPoints: { type: Number, default: 0 },
    },
    dailyBriefing: {
      headline: { type: String, default: '' },
      principleApplied: { type: String, default: '' },
      message: { type: String, default: '' },
      hypeMode: { type: Boolean, default: false },
      burnoutFlagged: { type: Boolean, default: false },
      burnoutAdvice: { type: String, default: '' },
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

csMindsetSnapshotSchema.index({ userId: 1, date: 1 }, { unique: true });

export const CsMindsetSnapshot = mongoose.model('CsMindsetSnapshot', csMindsetSnapshotSchema);
