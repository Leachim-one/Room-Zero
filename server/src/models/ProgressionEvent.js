import mongoose from 'mongoose';

const progressionEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkoutSession',
      default: null,
    },
    date: { type: String, required: true, index: true },
    patternId: { type: String, required: true, index: true },
    exerciseKey: { type: String, required: true },
    exerciseName: { type: String, default: '' },
    eventType: {
      type: String,
      enum: [
        'CALIBRATED',
        'EVALUATED',
        'PROMOTED',
        'DELOADED',
        'UNVERIFIED_HELD',
        'PREREQUISITE_BLOCKED',
        'REGRESSED',
      ],
      required: true,
    },
    fromLevel: { type: Number, required: true },
    toLevel: { type: Number, required: true },
    earnedXp: { type: Number, default: 0 },
    verified: { type: Boolean, default: true },
    reason: { type: String, required: true },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

progressionEventSchema.index({ userId: 1, createdAt: -1 });

export const ProgressionEvent = mongoose.model('ProgressionEvent', progressionEventSchema);
export default ProgressionEvent;
