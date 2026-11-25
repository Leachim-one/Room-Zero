import mongoose from 'mongoose';

const patternNodeStateSchema = new mongoose.Schema(
  {
    patternId: { type: String, required: true },
    currentLevel: { type: Number, default: 1, min: 1 },
    exerciseKey: { type: String, required: true },
    exerciseName: { type: String, default: '' },
    prescriptionReps: { type: Number, default: 0 },
    prescriptionHoldSec: { type: Number, default: 0 },
    prescriptionTotalVolume: { type: Number, default: 0 },
    preDeloadTotalVolume: { type: Number, default: 0 },
    volumeScale: { type: Number, default: 1.0, min: 0.7, max: 1.6 },
    enteredAt: { type: Date, default: Date.now },
    verifiedExposuresOnRung: { type: Number, default: 0, min: 0 },
    cleanMasteryHitsOnRung: { type: Number, default: 0, min: 0 },
    struggleCount: { type: Number, default: 0, min: 0 },
    weeklyVolumeBaseline: { type: Number, default: 0, min: 0 },
    currentWeekVolume: { type: Number, default: 0, min: 0 },
    weekStartDate: { type: String, default: '' },
    lastMicroProgressWeek: { type: String, default: '' },
    lastMicroProgressAt: { type: Date, default: null },
    preDeloadTarget: { type: Number, default: 0, min: 0 },
    sessionsSinceDeload: { type: Number, default: 0, min: 0 },
    deloadActive: { type: Boolean, default: false },
    lastTrainedAt: { type: Date, default: null },
  },
  { _id: false }
);

const progressionStateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    totalXp: { type: Number, default: 0, min: 0 },
    overallLevel: { type: Number, default: 1, min: 1 },
    rating: { type: Number, default: 860, min: 0 },
    tier: { type: String, default: 'Novice Initiate' },
    calibration: {
      completed: { type: Boolean, default: false },
      method: {
        type: String,
        enum: ['fresh_default', 'verified_history', 'manual_combine'],
        default: 'fresh_default',
      },
      calibratedAt: { type: Date, default: null },
      summary: { type: String, default: 'Unverified start — initialized at Level 1 baseline.' },
    },
    patterns: {
      type: Map,
      of: patternNodeStateSchema,
      default: {},
    },
    masteredExerciseKeys: {
      type: [String],
      default: [],
    },
    totalVerifiedSessions: { type: Number, default: 0, min: 0 },
    totalUnverifiedSessions: { type: Number, default: 0, min: 0 },
    lastEvaluatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const ProgressionState = mongoose.model('ProgressionState', progressionStateSchema);
export default ProgressionState;
