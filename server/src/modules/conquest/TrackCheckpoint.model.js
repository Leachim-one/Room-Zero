import mongoose from 'mongoose';

export const CHECKPOINT_STATUSES = Object.freeze(['pending', 'hit', 'missed']);

const trackCheckpointSchema = new mongoose.Schema(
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
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    date: {
      type: String,
      default: null,
      trim: true,
    },
    offsetDays: {
      type: Number,
      default: null,
    },
    target: {
      type: String,
      required: true,
      trim: true,
      maxlength: 800,
    },
    actual: {
      type: String,
      default: '',
      trim: true,
      maxlength: 800,
    },
    status: {
      type: String,
      enum: CHECKPOINT_STATUSES,
      default: 'pending',
    },
    action_if_missed: {
      type: String,
      required: true,
      trim: true,
      maxlength: 800,
    },
    evaluated_at: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'track_checkpoints',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

trackCheckpointSchema.index(
  { userId: 1, track_id: 1, date: 1 },
  { name: 'userId_1_track_id_1_date_1' }
);
trackCheckpointSchema.index(
  { userId: 1, track_id: 1, seedKey: 1 },
  {
    unique: true,
    partialFilterExpression: { seedKey: { $type: 'string' } },
    name: 'userId_1_track_id_1_seedKey_1',
  }
);

export const TrackCheckpoint =
  mongoose.models.TrackCheckpoint || mongoose.model('TrackCheckpoint', trackCheckpointSchema);
