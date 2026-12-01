import mongoose from 'mongoose';

const userScentComboSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    firstSlug: { type: String, required: true, trim: true },
    secondSlug: { type: String, required: true, trim: true },
    sprayOrder: { type: String, required: true, trim: true },
    ratioTip: { type: String, default: '', trim: true },
    expectedVibe: { type: String, required: true, trim: true },
    blendedNotes: { type: [String], default: [] },
    occasions: { type: [String], default: [] },
    climateFit: { type: [String], default: [] },
    notes: { type: String, default: '', trim: true },
    isSuggestion: { type: Boolean, default: true },
    source: {
      type: String,
      enum: ['curated', 'ai', 'rule', 'user'],
      default: 'user',
    },
  },
  { timestamps: true, collection: 'user_scent_combos' }
);

userScentComboSchema.index({ userId: 1, firstSlug: 1, secondSlug: 1 });

export const UserScentCombo = mongoose.model('UserScentCombo', userScentComboSchema);
