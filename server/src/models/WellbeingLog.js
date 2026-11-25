import mongoose from 'mongoose';

const wellbeingLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String, // 'YYYY-MM-DD' in trainee local timezone (e.g. Africa/Lagos)
      required: true,
      index: true,
    },
    mood: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    energy: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    sleepHours: {
      type: Number,
      required: true,
      min: 0,
      max: 24,
      default: 7,
    },
    sorenessAreas: [
      {
        type: String,
        enum: [
          'none',
          'wrists',
          'shoulders',
          'elbows',
          'chest',
          'back',
          'lower_back',
          'core',
          'legs',
          'knees',
          'ankles',
          'neck',
          'hips',
        ],
      },
    ],
    sorenessSeverity: {
      type: String,
      enum: ['none', 'mild', 'moderate', 'severe'],
      default: 'none',
    },
    painReported: {
      type: Boolean,
      default: false,
    },
    painLocation: {
      type: String,
      enum: [
        'none',
        'wrists',
        'shoulders',
        'elbows',
        'upper_back',
        'lower_back',
        'core',
        'legs',
        'knees',
        'ankles',
        'neck',
        'hips',
        'chest',
      ],
      default: 'none',
    },
    painSeverity: {
      type: String,
      enum: ['none', 'mild', 'sharp'],
      default: 'none',
    },
    stress: {
      type: Number,
      min: 1,
      max: 5,
      default: 3,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxLength: 1000,
    },
    intensityReduction: {
      type: Number,
      default: 0.0, // e.g. 0.20 for 20% reduction
    },
    sessionAdjustment: {
      type: String,
      enum: ['normal', 'lighter_volume', 'mobility_only', 'mandatory_rest'],
      default: 'normal',
    },
    drillInstructorSilenced: {
      type: Boolean,
      default: false,
    },
    mentorMessage: {
      type: String,
      default: '',
    },
    drillMessage: {
      type: String,
      default: '',
    },
    safetyEscalation: {
      type: Boolean,
      default: false,
    },
    tinyAction: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Ensure one check-in per user per date
wellbeingLogSchema.index({ userId: 1, date: 1 }, { unique: true });

export const WellbeingLog = mongoose.model('WellbeingLog', wellbeingLogSchema);
