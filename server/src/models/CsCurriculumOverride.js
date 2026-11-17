import mongoose from 'mongoose';

/**
 * Per-user accepted curriculum customizations applied ONLY when the user
 * explicitly clicks "Accept Suggestion" (Ground Rule 0.b & Section 3.4).
 * Leaves the shared global CurriculumLevel collection intact and clean.
 */
const csCurriculumOverrideSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    addedTopics: [
      {
        levelId: { type: String, required: true },
        id: { type: String, required: true },
        text: { type: String, required: true },
        tags: [{ type: String }],
        suggestionId: { type: mongoose.Schema.Types.ObjectId, default: null },
        _id: false,
      },
    ],
    removedTopicIds: [{ type: String }],
    addedProjects: [
      {
        levelId: { type: String, required: true },
        id: { type: String, required: true },
        tier: { type: String, default: 'Mentor Adopted' },
        name: { type: String, required: true },
        brief: { type: String, required: true },
        portfolio: { type: Boolean, default: true },
        reqs: [{ id: String, text: String, _id: false }],
        hints: [{ type: String }],
        stretch: { type: String, default: null },
        suggestionId: { type: mongoose.Schema.Types.ObjectId, default: null },
        _id: false,
      },
    ],
    levelOrderOverrides: {
      type: mongoose.Schema.Types.Mixed, // { [levelId]: newOrderNumber }
      default: () => ({}),
    },
    levelNoteOverrides: {
      type: mongoose.Schema.Types.Mixed, // { [levelId]: customEmployTip }
      default: () => ({}),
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

export const CsCurriculumOverride = mongoose.model('CsCurriculumOverride', csCurriculumOverrideSchema);
