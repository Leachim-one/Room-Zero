import mongoose from 'mongoose';

const igboItemSchema = new mongoose.Schema(
  {
    igbo: {
      type: String,
      required: [true, 'Igbo text is required'],
      trim: true,
    },
    english: {
      type: String,
      required: [true, 'English translation is required'],
      trim: true,
    },
    level: {
      type: Number,
      required: [true, 'Level (1-7) is required'],
      min: 1,
      max: 7,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: ['word', 'phrase', 'sentence'],
      default: 'phrase',
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    audioUrl: {
      type: String,
      default: null,
    },
    verified: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      enum: ['seed', 'user', 'ai'],
      default: 'seed',
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

igboItemSchema.index({ igbo: 1, level: 1 });

export const IgboItem = mongoose.model('IgboItem', igboItemSchema);
