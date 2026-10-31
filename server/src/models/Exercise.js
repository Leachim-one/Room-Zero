import mongoose from 'mongoose';

const exerciseSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    muscleGroups: [
      {
        type: String,
        required: true,
        enum: [
          'abs',
          'chest',
          'shoulders',
          'triceps',
          'biceps',
          'back',
          'legs',
          'glutes',
          'full_body',
          'conditioning',
        ],
        index: true,
      },
    ],
    primaryMuscle: {
      type: String,
      required: true,
      enum: [
        'abs',
        'chest',
        'shoulders',
        'triceps',
        'biceps',
        'back',
        'legs',
        'glutes',
        'full_body',
        'conditioning',
      ],
      index: true,
    },
    equipment: {
      type: String,
      required: true,
      enum: ['none', 'optional'],
      default: 'none',
    },
    tier: {
      type: String,
      required: true,
      enum: ['beginner', 'intermediate', 'advanced', 'elite'],
      index: true,
    },
    progressionChain: {
      type: String,
      required: true,
      index: true,
    },
    progressionOrder: {
      type: Number,
      required: true,
      default: 1,
    },
    isIsometric: {
      type: Boolean,
      default: false,
    },
    defaultSets: {
      type: Number,
      default: 3,
    },
    defaultReps: {
      type: Number,
      default: 10,
    },
    defaultHoldSec: {
      type: Number,
      default: 0,
    },
    defaultRestSec: {
      type: Number,
      default: 60,
    },
    cues: [
      {
        type: String,
        trim: true,
      },
    ],
    commonMistakes: [
      {
        type: String,
        trim: true,
      },
    ],
    safety: {
      type: String,
      default: 'Maintain solid core tension and stop immediately if sharp joint pain occurs.',
      trim: true,
    },
    videoUrl: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

exerciseSchema.index({ primaryMuscle: 1, tier: 1 });
exerciseSchema.index({ progressionChain: 1, progressionOrder: 1 });

export const Exercise = mongoose.model('Exercise', exerciseSchema);
