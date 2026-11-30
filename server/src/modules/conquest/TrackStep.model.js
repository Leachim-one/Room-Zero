import mongoose from 'mongoose';

const trackStepSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    track_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConquestTrack',
      required: true,
      index: true,
    },
    seedKey: {
      type: String,
      trim: true,
      maxlength: 96,
      default: undefined,
    },
    phase: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
    },
    phaseTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    phaseWindow: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    position: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 220,
    },
    details: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1200,
    },
    due_date: {
      type: String,
      default: null,
      trim: true,
    },
    offsetDays: {
      type: Number,
      default: null,
    },
    required: {
      type: Boolean,
      default: true,
    },
    done_at: {
      type: Date,
      default: null,
    },
    evidence_note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
  },
  {
    collection: 'track_steps',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

trackStepSchema.index(
  { userId: 1, track_id: 1, phase: 1, position: 1 },
  { name: 'userId_1_track_id_1_phase_1_position_1' }
);
trackStepSchema.index({ userId: 1, due_date: 1 }, { name: 'userId_1_due_date_1' });
trackStepSchema.index(
  { userId: 1, track_id: 1, seedKey: 1 },
  {
    unique: true,
    partialFilterExpression: { seedKey: { $type: 'string' } },
    name: 'userId_1_track_id_1_seedKey_1',
  }
);

export const TrackStep =
  mongoose.models.TrackStep || mongoose.model('TrackStep', trackStepSchema);
