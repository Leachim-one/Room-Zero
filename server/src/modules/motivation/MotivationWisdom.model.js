import mongoose from 'mongoose';

export const WISDOM_SOURCES = Object.freeze([
  'vault',
  'original',
  'public_domain',
  'athlete_paraphrase',
  'chess_metaphor',
  'channel_note',
]);

const motivationWisdomSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    seedKey: {
      type: String,
      trim: true,
      maxlength: 80,
      default: undefined,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    source: {
      type: String,
      enum: WISDOM_SOURCES,
      default: 'original',
    },
    attribution: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    sourceUrl: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
    tags: {
      type: [String],
      default: [],
    },
    useCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'wisdom_entries',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

motivationWisdomSchema.index(
  { userId: 1, seedKey: 1 },
  {
    unique: true,
    partialFilterExpression: { seedKey: { $type: 'string' } },
    name: 'userId_1_seedKey_1',
  }
);
motivationWisdomSchema.index({ userId: 1, source: 1 }, { name: 'userId_1_source_1' });

export const MotivationWisdom =
  mongoose.models.MotivationWisdom || mongoose.model('MotivationWisdom', motivationWisdomSchema);
