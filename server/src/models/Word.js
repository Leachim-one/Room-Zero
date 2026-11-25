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
    partOfSpeech: {
      type: String,
      enum: [
        'noun',
        'verb',
        'adjective',
        'adverb',
        'preposition',
        'conjunction',
        'interjection',
        'pronoun',
        'determiner',
        'expression',
      ],
      default: 'noun',
      index: true,
    },
    gender: {
      type: String,
      enum: ['masculine', 'feminine', 'both', 'n/a'],
      default: 'n/a',
    },
    theme: {
      type: String,
      default: 'daily_life',
      index: true,
    },
    irregularPlural: {
      type: String,
      default: '',
      trim: true,
    },
    etymology: {
      type: String,
      default: '',
      trim: true,
    },
    memoryHook: {
      type: String,
      default: '',
      trim: true,
    },
    exampleSentence: {
      type: String,
      default: '',
      trim: true,
    },
    exampleSentenceEn: {
      type: String,
      default: '',
      trim: true,
    },
    acceptedForms: [
      {
        type: String,
        trim: true,
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Unique compound index preventing duplicate words in the same level
wordSchema.index({ french: 1, level: 1 }, { unique: true });

export const Word = mongoose.model('Word', wordSchema);
