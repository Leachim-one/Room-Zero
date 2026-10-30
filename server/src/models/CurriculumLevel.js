import mongoose from 'mongoose';

const topicSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    tags: [{ type: String, trim: true }],
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tier: { type: String, default: 'Tier 1' },
    name: { type: String, required: true },
    brief: { type: String, required: true },
    reqs: [{ type: String }],
    hints: [{ type: String }],
    stretch: [{ type: String }],
  },
  { _id: false }
);

const curriculumLevelSchema = new mongoose.Schema(
  {
    levelId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    num: {
      type: mongoose.Schema.Types.Mixed, // Supports 0, 1, '8b', etc.
      required: true,
    },
    order: {
      type: Number,
      required: true,
      index: true,
    },
    phase: {
      type: String,
      required: true,
      trim: true,
    },
    track: {
      type: String,
      default: 'cs',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    tagline: {
      type: String,
      default: '',
      trim: true,
    },
    priority: {
      type: String,
      enum: ['Critical', 'High', 'Medium', 'Low'],
      default: 'High',
    },
    hours: {
      type: Number,
      default: 20,
    },
    employTip: {
      type: String,
      default: '',
    },
    topics: [topicSchema],
    projects: [projectSchema],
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

export const CurriculumLevel = mongoose.model('CurriculumLevel', curriculumLevelSchema);
