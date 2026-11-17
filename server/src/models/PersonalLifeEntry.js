import mongoose from 'mongoose';

export const LIFE_CATEGORIES = [
  'event',
  'commitment',
  'relationship',
  'health',
  'mood_energy',
  'exam_travel',
  'power_connectivity',
  'constraint',
  'win',
];

const personalLifeEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD in user timezone
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    category: {
      type: String,
      enum: LIFE_CATEGORIES,
      default: 'event',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxLength: 160,
    },
    notes: {
      type: String,
      trim: true,
      maxLength: 2000,
      default: '',
    },
    mood: {
      type: String,
      trim: true,
      maxLength: 60,
      default: '',
    },
    energyLevel: {
      type: Number,
      min: 1,
      max: 10,
      default: null,
    },
    impactOnStudy: {
      type: String,
      enum: ['none', 'lighter_load', 'no_study', 'deep_focus_window'],
      default: 'none',
    },
    // Privacy gate (Section 3.2): private entries are NEVER sent to any LLM/AI call
    isPrivate: {
      type: Boolean,
      default: false,
      index: true,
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

personalLifeEntrySchema.index({ userId: 1, date: -1 });

export const PersonalLifeEntry = mongoose.model('PersonalLifeEntry', personalLifeEntrySchema);
