import mongoose from 'mongoose';

/**
 * Munger Decision Journal (Section 3.19 + Section 3.5 integration).
 * Logs Adopt/Standby/Drop decisions in Phase 2 and expands with weekly mental models in Phase 7.
 */
const csDecisionJournalSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    localDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    category: {
      type: String,
      enum: ['opportunity_gatekeeper', 'direction_choice', 'curriculum_change', 'mental_model', 'build_pivot'],
      default: 'opportunity_gatekeeper',
    },
    decisionTitle: { type: String, required: true, trim: true },
    verdict: { type: String, trim: true, default: '' }, // e.g. 'ADOPT' | 'STANDBY' | 'DROP'
    reasoning: { type: String, required: true },
    expectedOutcome: { type: String, default: '' },
    mentalModelApplied: { type: String, default: 'Opportunity Cost & Circle of Competence' },
    relatedOpportunityId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsOpportunity', default: null },
    retrospectiveNote: { type: String, default: '' },
    retrospectiveJudgmentScore: { type: Number, min: 1, max: 5, default: null },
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

csDecisionJournalSchema.index({ userId: 1, localDate: -1, createdAt: -1 });

export const CsDecisionJournal = mongoose.model('CsDecisionJournal', csDecisionJournalSchema);
