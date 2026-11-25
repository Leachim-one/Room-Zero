import mongoose from 'mongoose';

const csFriendNoteSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    rawText: { type: String, required: true, trim: true, maxLength: 3000 },
    sourceLabel: { type: String, trim: true, default: 'Friend', maxLength: 100 },
    relevanceVerdict: {
      type: String,
      enum: ['relevant_now', 'save_for_later', 'off_track', 'red_flag_scam'],
      default: 'save_for_later',
    },
    category: {
      type: String,
      enum: [
        'legitimate_skill_aligned',
        'early_but_valid',
        'distraction',
        'get_rich_quick_scam',
        'financial_speculation',
      ],
      default: 'early_but_valid',
    },
    evaluatedAtStageId: { type: String, default: 's1_js_vars' },
    evaluatedAtStageOrder: { type: Number, default: 1 },
    unlockStageHint: { type: String, default: '', trim: true, maxLength: 300 },
    suggestedAction: { type: String, default: '', trim: true, maxLength: 500 },
    planProposalAction: {
      type: String,
      enum: ['none', 'proposed_plan', 'incorporated', 'dismissed'],
      default: 'none',
    },
    disclaimer: { type: String, default: '', trim: true, maxLength: 300 },
    redFlags: [{ type: String }],
    stageFitReasoning: { type: String, default: '', trim: true, maxLength: 1500 },
    incorporatedIntoPlanVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsPlanVersion',
      default: null,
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

csFriendNoteSchema.index({ userId: 1, createdAt: -1 });

export const CsFriendNote = mongoose.model('CsFriendNote', csFriendNoteSchema);
