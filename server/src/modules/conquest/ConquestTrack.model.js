import mongoose from 'mongoose';

export const TRACK_KINDS = Object.freeze(['primary', 'exclusive']);
export const TRACK_STATUSES = Object.freeze(['locked', 'ready', 'active', 'done']);

const alertPendingSchema = new mongoose.Schema(
  {
    active: { type: Boolean, default: false },
    message: { type: String, default: '', trim: true, maxlength: 300 },
    createdAt: { type: Date, default: null },
    dismissedAt: { type: Date, default: null },
  },
  { _id: false }
);

const conquestTrackSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    kind: {
      type: String,
      enum: TRACK_KINDS,
      required: true,
      default: 'exclusive',
    },
    status: {
      type: String,
      enum: TRACK_STATUSES,
      required: true,
      default: 'locked',
    },
    sequenceOrder: {
      type: Number,
      default: 0,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 600,
    },
    offerText: {
      type: String,
      default: '',
      trim: true,
      maxlength: 800,
    },
    timeBudget: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
    realisticTarget: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
    started_at: {
      type: Date,
      default: null,
    },
    done_at: {
      type: Date,
      default: null,
    },
    alertPending: {
      type: alertPendingSchema,
      default: () => ({ active: false, message: '', createdAt: null, dismissedAt: null }),
    },
  },
  {
    collection: 'tracks',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

conquestTrackSchema.index({ userId: 1, slug: 1 }, { unique: true, name: 'userId_1_slug_1' });
conquestTrackSchema.index(
  { userId: 1, kind: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { kind: 'exclusive', status: 'active' },
    name: 'one_active_exclusive_track_per_user',
  }
);

export const ConquestTrack =
  mongoose.models.ConquestTrack || mongoose.model('ConquestTrack', conquestTrackSchema);
