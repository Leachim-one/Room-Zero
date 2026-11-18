import mongoose from 'mongoose';

const rungSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    key: { type: String, required: true },
    title: { type: String, required: true },
    horizon: { type: String, default: 'H1 Earn' },
    customTargetForPath: { type: String, default: '' },
    exactRequirementsToClear: [{ type: String }],
    achieved: { type: Boolean, default: false },
    achievedAt: { type: Date, default: null },
    celebrationProof: { type: String, default: '' },
    proofUrl: { type: String, default: '' },
  },
  { _id: false }
);

const csWealthLadderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    customizedForPath: { type: String, default: 'AI-Enabled Full-Stack & Fintech Engineer' },
    currentRungIndex: { type: Number, default: 0, min: 0, max: 10 },
    rungs: [rungSchema],
    milestonesCelebrated: [
      {
        rungIndex: Number,
        title: String,
        celebrationMessage: String,
        proofSummary: String,
        celebratedAt: { type: Date, default: Date.now },
        _id: false,
      },
    ],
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

export const CsWealthLadder = mongoose.model('CsWealthLadder', csWealthLadderSchema);
