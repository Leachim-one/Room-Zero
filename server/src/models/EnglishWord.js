import mongoose from 'mongoose';

const englishWordSchema = new mongoose.Schema(
  {
    word: {
      type: String,
      required: [true, 'English word is required'],
      trim: true,
      unique: true,
      index: true,
    },
    definition: {
      type: String,
      required: [true, 'Definition/clue is required'],
      trim: true,
    },
    level: {
      type: Number,
      required: true,
      min: 1,
      max: 6,
      index: true,
    },
    category: {
      type: String,
      required: true,
      enum: [
        'common',
        'silent_letters',
        'double_letters',
        'frequently_misspelled',
        'academic',
        'advanced',
      ],
      index: true,
    },
    phonetic: {
      type: String,
      default: '',
      trim: true,
    },
    exampleSentence: {
      type: String,
      default: '',
      trim: true,
    },
    partOfSpeech: {
      type: String,
      enum: ['noun', 'verb', 'adjective', 'adverb', 'preposition', 'conjunction'],
      default: 'noun',
      index: true,
    },
    theme: {
      type: String,
      default: 'daily_life',
      index: true,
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
    irregularPlural: {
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

englishWordSchema.index({ level: 1, category: 1 });

export const EnglishWord = mongoose.model('EnglishWord', englishWordSchema);
