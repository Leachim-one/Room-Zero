import mongoose from 'mongoose';

const weightLogEntrySchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      trim: true,
    },
    weight: {
      type: Number,
      required: true,
      min: 20,
      max: 500,
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxLength: 300,
    },
    movingAverage7Day: {
      type: Number,
      default: null,
    },
    loggedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const bodyForgeProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    onboardingCompleted: {
      type: Boolean,
      default: false,
    },
    // Units preference ('metric' = kg/cm, 'imperial' = lbs/in)
    units: {
      type: String,
      enum: ['metric', 'imperial'],
      default: 'metric',
    },
    age: {
      type: Number,
      min: 13,
      max: 120,
      default: 25,
    },
    // Optional, used strictly for metabolic formulas & physiological benchmarks
    sex: {
      type: String,
      enum: ['male', 'female', 'prefer_not_to_say'],
      default: 'prefer_not_to_say',
    },
    // Standardized in metric (cm)
    height: {
      type: Number,
      min: 90,
      max: 250,
      default: 175,
    },
    // Baseline weight in metric (kg)
    weight: {
      type: Number,
      min: 30,
      max: 400,
      default: 72,
    },
    activityLevel: {
      type: String,
      enum: ['sedentary', 'light', 'moderate', 'very_active', 'athlete'],
      default: 'moderate',
    },
    trainingExperience: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'beginner',
    },
    daysPerWeek: {
      type: Number,
      min: 1,
      max: 7,
      default: 4,
    },
    minutesPerSession: {
      type: Number,
      min: 15,
      max: 120,
      default: 35,
    },
    // Exertion logging UX mode ('quick' = per-exercise + session; 'detailed' adds per-set effort)
    rpeMode: {
      type: String,
      enum: ['quick', 'detailed'],
      default: 'quick',
    },
    // Body limitation / injury areas used strictly to filter exercises
    injuries: [
      {
        type: String,
        enum: ['wrists', 'shoulders', 'elbows', 'lower_back', 'knees', 'ankles', 'neck', 'hips'],
      },
    ],
    injuryNotes: {
      type: String,
      default: '',
      trim: true,
      maxLength: 500,
    },
    dietaryPreferences: [
      {
        type: String,
        trim: true,
      },
    ],
    allergies: [
      {
        type: String,
        trim: true,
      },
    ],
    // Primary athletic goal
    primaryGoal: {
      type: String,
      enum: [
        'bulk',
        'lean_bulk',
        'lose_weight',
        'improve_cardio',
        'strength_calisthenics',
        'superhuman',
      ],
      default: 'superhuman',
    },
    // Focus areas for bodyweight development
    focusAreas: [
      {
        type: String,
        enum: ['chest', 'arms', 'abs', 'back', 'shoulders', 'legs', 'glutes'],
      },
    ],
    // Target weight in kg (optional)
    targetWeight: {
      type: Number,
      min: 30,
      max: 400,
      default: null,
    },
    goalNotes: {
      type: String,
      default: '',
      trim: true,
      maxLength: 500,
    },
    // Baseline Calisthenic Combine Benchmark Assessment (Max Pushups, Pullups/Inverted Rows, Squats, Plank)
    combineResults: {
      pushupsMax: { type: Number, default: 0 },
      pullupsMax: { type: Number, default: 0 },
      squatsMax: { type: Number, default: 0 },
      plankSec: { type: Number, default: 0 },
      testedAt: { type: Date, default: null },
    },
    // Historical weight records with calculated 7-day rolling average
    weightLog: [weightLogEntrySchema],
    // R8 Goal Physique Archetype ('lean_athletic' default)
    physiqueArchetype: {
      type: String,
      enum: ['lean_athletic', 'balanced_calisthenics', 'mass_builder'],
      default: 'lean_athletic',
    },
    // Latest circumference measurements stored canonically in metric (cm)
    measurements: {
      waistCm: { type: Number, min: 40, max: 200, default: null },
      chestCm: { type: Number, min: 50, max: 220, default: null },
      shouldersCm: { type: Number, min: 60, max: 240, default: null },
      upperArmCm: { type: Number, min: 15, max: 90, default: null },
      thighCm: { type: Number, min: 25, max: 130, default: null },
      updatedAt: { type: Date, default: null },
    },
    // Monthly / historical circumference measurement log (canonical cm)
    measurementLog: [
      {
        date: { type: String, required: true, trim: true },
        waistCm: { type: Number, min: 40, max: 200, default: null },
        chestCm: { type: Number, min: 50, max: 220, default: null },
        shouldersCm: { type: Number, min: 60, max: 240, default: null },
        upperArmCm: { type: Number, min: 15, max: 90, default: null },
        thighCm: { type: Number, min: 25, max: 130, default: null },
        note: { type: String, default: '', trim: true, maxLength: 300 },
        loggedAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
  }
);

export const BodyForgeProfile = mongoose.model('BodyForgeProfile', bodyForgeProfileSchema);
