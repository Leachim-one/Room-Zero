import mongoose from 'mongoose';

const topicSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    tags: [{ type: String, trim: true }],
  },
  { _id: false }
);

const requirementSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tier: { type: String, default: 'Tier 1' },
    name: { type: String, required: true },
    brief: { type: String, required: true },
    portfolio: { type: Boolean, default: false },
    reqs: [requirementSchema],
    hints: [{ type: String }],
    stretch: { type: String, default: null },
  },
  { _id: false }
);

const resourceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    url: { type: String, required: true },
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
      type: mongoose.Schema.Types.Mixed, // '00', '01', '★', etc.
      required: true,
    },
    order: {
      type: Number,
      required: true,
      index: true,
    },
    phase: {
      type: mongoose.Schema.Types.Mixed, // 1, 2, 3, 4
      default: 1,
    },
    track: {
      type: String, // 'core' | 'levelup' | 'specialize' | 'career' | 'boss'
      required: true,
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
      default: 'HIGH',
    },
    hours: {
      type: mongoose.Schema.Types.Mixed, // e.g. '40-60' or 20
      default: '20-40',
    },
    employTip: {
      type: String,
      default: '',
    },
    desc: {
      type: String,
      default: '',
    },
    isBoss: {
      type: Boolean,
      default: false,
    },
    topics: [topicSchema],
    projects: [projectSchema],
    resources: [resourceSchema],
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
