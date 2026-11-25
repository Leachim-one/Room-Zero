import mongoose from 'mongoose';

const csConceptMasterySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    conceptId: { type: String, required: true, trim: true },
    stageId: { type: String, required: true, trim: true },
    masteryScore: { type: Number, min: 0, max: 100, default: 0 },
    attemptsCount: { type: Number, default: 0, min: 0 },
    passesCount: { type: Number, default: 0, min: 0 },
    lastEvaluatedAt: { type: Date, default: Date.now },
    sources: [{ type: String }],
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

csConceptMasterySchema.index({ userId: 1, conceptId: 1 }, { unique: true });

export const CsConceptMastery = mongoose.model('CsConceptMastery', csConceptMasterySchema);
