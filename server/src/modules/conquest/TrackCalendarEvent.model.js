import mongoose from 'mongoose';

export const TRACK_CALENDAR_KINDS = Object.freeze([
  'step',
  'checkpoint',
  'followup_day3',
  'followup_day7',
]);

const trackCalendarEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      default: 'Tracks',
      enum: ['Tracks'],
    },
    kind: {
      type: String,
      enum: TRACK_CALENDAR_KINDS,
      required: true,
    },
    sourceKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    trackId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConquestTrack',
      default: null,
    },
    trackName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    stepId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TrackStep',
      default: null,
    },
    checkpointId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TrackCheckpoint',
      default: null,
    },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MetaAdsLead',
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 220,
    },
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    details: {
      type: String,
      default: '',
      trim: true,
      maxlength: 600,
    },
    completed: {
      type: Boolean,
      default: false,
    },
  },
  {
    collection: 'track_calendar_events',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

trackCalendarEventSchema.index(
  { userId: 1, sourceKey: 1 },
  { unique: true, name: 'userId_1_sourceKey_1' }
);
trackCalendarEventSchema.index({ userId: 1, date: 1 }, { name: 'userId_1_date_1' });

export const TrackCalendarEvent =
  mongoose.models.TrackCalendarEvent ||
  mongoose.model('TrackCalendarEvent', trackCalendarEventSchema);
