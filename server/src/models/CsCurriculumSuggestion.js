import mongoose from 'mongoose';

const csCurriculumSuggestionSchema = new mongoose.Schema(
  {
    auditId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsCurriculumAudit', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actionType: {
      type: String,
      enum: ['add_topic', 'deprioritize_topic', 'add_project', 'reorder_level', 'update_level_tip'],
      required: true,
    },
    levelId: { type: String, required: true, trim: true },
    levelTitle: { type: String, default: '' },
    title: { type: String, required: true, trim: true },
    rationale: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected'],
      default: 'pending',
      index: true,
    },
    decidedAt: { type: Date, default: null },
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

const csCurriculumAuditSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    directionPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'CsDirectionPlan', default: null },
    overallVerdict: { type: String, required: true },
    fitsHorizon1Backbone: { type: Boolean, default: true },
    strengths: [{ type: String }],
    missing: [{ type: String }],
    outdated: [{ type: String }],
    wrongOrder: [{ type: String }],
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

csCurriculumAuditSchema.index({ userId: 1, createdAt: -1 });
csCurriculumSuggestionSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const CsCurriculumAudit = mongoose.model('CsCurriculumAudit', csCurriculumAuditSchema);
export const CsCurriculumSuggestion = mongoose.model('CsCurriculumSuggestion', csCurriculumSuggestionSchema);
