import mongoose from 'mongoose';

const csStageDefinitionSchema = new mongoose.Schema(
  {
    stageId: { type: String, required: true, unique: true, trim: true },
    order: { type: Number, required: true, index: true },
    phase: {
      type: String,
      enum: ['beginner', 'core', 'levelup', 'specialize', 'career', 'boss'],
      default: 'core',
      index: true,
    },
    title: { type: String, required: true, trim: true },
    plainSummary: { type: String, default: '', trim: true },
    plannedDays: { type: Number, required: true, default: 4, min: 1 },
    plannedHours: { type: Number, required: true, default: 6, min: 1 },
    levelId: { type: String, required: true, trim: true },
    topicIds: [{ type: String }],
    conceptTags: [{ type: String }],
    allowedProjectIds: [{ type: String }],
    prerequisiteStageIds: [{ type: String }],
    objectives: [{ type: String }],
    testSpec: {
      passMarkPct: { type: Number, default: 75 },
      questionCount: { type: Number, default: 6 },
      timeoutMin: { type: Number, default: 25 },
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

export const CsStageDefinition = mongoose.model('CsStageDefinition', csStageDefinitionSchema);
