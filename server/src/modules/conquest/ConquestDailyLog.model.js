import mongoose from 'mongoose';

const countersSchema = new mongoose.Schema(
  {
    messages: { type: Number, default: 0, min: 0 },
    replies: { type: Number, default: 0, min: 0 },
    previews: { type: Number, default: 0, min: 0 },
    quotes: { type: Number, default: 0, min: 0 },
    deposits: { type: Number, default: 0, min: 0 },
    income: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const conquestDailyLogSchema = new mongoose.Schema(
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
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    hours: {
      type: Number,
      default: 0,
      min: 0,
      max: 24,
    },
    counters: {
      type: countersSchema,
      default: () => ({
        messages: 0,
        replies: 0,
        previews: 0,
        quotes: 0,
        deposits: 0,
        income: 0,
      }),
    },
    lesson: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
  },
  {
    collection: 'daily_log',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

conquestDailyLogSchema.index(
  { userId: 1, track_id: 1, date: 1 },
  { unique: true, name: 'userId_1_track_id_1_date_1' }
);
conquestDailyLogSchema.index({ userId: 1, date: -1 }, { name: 'userId_1_date_-1' });

export const ConquestDailyLog =
  mongoose.models.ConquestDailyLog || mongoose.model('ConquestDailyLog', conquestDailyLogSchema);
