import mongoose from 'mongoose';

const wordSchema = new mongoose.Schema(
  {
    french: {
      type: String,
      required: [true, 'French word is required'],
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
      required: [true, 'Word level (1-6) is required'],
      min: 1,
      max: 6,
      index: true,
    },
    category: {
      type: String,
      required: true,
      enum: [
        'common',
        'accents',
        'double_and_silent_letters',
        'long_professional',
        'tricky_words',
        'advanced',
      ],
      index: true,
    },
    phonetic: {
      type: String,
      default: '',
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

// Unique compound index preventing duplicate words in the same level
wordSchema.index({ french: 1, level: 1 }, { unique: true });

export const Word = mongoose.model('Word', wordSchema);
