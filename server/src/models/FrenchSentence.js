import mongoose from 'mongoose';

const frenchSentenceSchema = new mongoose.Schema(
  {
    french: {
      type: String,
      required: [true, 'French sentence is required'],
      trim: true,
      index: true,
    },
    english: {
      type: String,
      required: [true, 'English translation is required'],
      trim: true,
    },
    level: {
      type: Number,
      required: [true, 'Level (1-5) is required'],
      min: 1,
      max: 5,
      index: true,
    },
    category: {
      type: String,
      default: 'general',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

frenchSentenceSchema.index({ french: 1, level: 1 }, { unique: true });

export const FrenchSentence = mongoose.model('FrenchSentence', frenchSentenceSchema);
