import mongoose from 'mongoose';

const csMentalModelEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    modelKey: { type: String, required: true, trim: true },
    weekKey: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    quickLesson: { type: String, required: true },
    nigeriaBuilderExample: { type: String, default: '' },
    appliedPrompt: { type: String, default: '' },
    userDecisionInput: { type: String, default: '' },
    mentorFeedback: { type: String, default: '' },
    linkedJournalId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsDecisionJournal', default: null },
    status: {
      type: String,
      enum: ['active', 'applied'],
      default: 'active',
    },
    appliedAt: { type: Date, default: null },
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

csMentalModelEntrySchema.index({ userId: 1, modelKey: 1 }, { unique: true });

export const CsMentalModelEntry = mongoose.model('CsMentalModelEntry', csMentalModelEntrySchema);
