import mongoose from 'mongoose';

const bodyweightStateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    muscleGroup: {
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
    // Level: 1 = beginner, 2 = intermediate, 3 = advanced, 4 = elite
    level: {
      type: Number,
      required: true,
      min: 1,
      max: 4,
      default: 1,
    },
    // Volume Scale (multiplier for target reps/sets)
    volumeScale: {
      type: Number,
      default: 1.0,
      min: 0.7,
      max: 1.8,
    },
    progressionIndex: {
      type: Number,
      default: 1,
    },
    consecutiveHitCount: {
      type: Number,
      default: 0,
    },
    sessionsCompleted: {
      type: Number,
      default: 0,
    },
    totalRepsCompleted: {
      type: Number,
      default: 0,
    },
    totalHoldSecCompleted: {
      type: Number,
      default: 0,
    },
    lastTrainedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

bodyweightStateSchema.index({ userId: 1, muscleGroup: 1 }, { unique: true });

export const BodyweightState = mongoose.model('BodyweightState', bodyweightStateSchema);
