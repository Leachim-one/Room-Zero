import mongoose from 'mongoose';

const csEntrepreneurIdeaSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxLength: 200 },
    rawPitch: { type: String, default: '' },
    problemSolved: { type: String, default: '' },
    targetCustomer: { type: String, default: '' },
    upfrontCapitalNeeded: { type: String, default: 'Zero / Minimal (Service-funded)' },
    zeroCapitalLaunchStrategy: { type: String, default: '' },
    cheapValidationSteps: [{ type: String }],
    firstExecutionSteps: [{ type: String }],
    mentorPickRank: { type: Number, default: 1 },
    isSelectedTopPick: { type: Boolean, default: false },
    mentorVerdict: { type: String, default: '' },
    status: {
      type: String,
      enum: ['dumped', 'shortlisted', 'validating', 'building', 'parked'],
      default: 'dumped',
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

csEntrepreneurIdeaSchema.index({ userId: 1, createdAt: -1 });

export const CsEntrepreneurIdea = mongoose.model('CsEntrepreneurIdea', csEntrepreneurIdeaSchema);
