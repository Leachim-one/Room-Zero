import mongoose from 'mongoose';

/**
 * DictionaryWord
 * Persistent MongoDB runtime cache of words fetched online from free dictionary APIs
 * (Datamuse, DictionaryAPI.dev, Wiktionary REST/MediaWiki, FreeDictionaryAPI).
 * Eliminates reliance on hard-coded static word lists and supports offline degradation.
 */
const definitionEntrySchema = new mongoose.Schema(
  {
    partOfSpeech: { type: String, default: 'noun' },
    definition: { type: String, required: true },
    example: { type: String, default: '' },
  },
  { _id: false }
);

const dictionaryWordSchema = new mongoose.Schema(
  {
    language: {
      type: String,
      enum: ['en', 'fr'],
      required: true,
      index: true,
    },
    word: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    displayWord: {
      type: String,
      required: true,
      trim: true,
    },
    translationEn: {
      type: String,
      default: '',
      trim: true,
    },
    definitions: {
      type: [definitionEntrySchema],
      default: [],
    },
    partOfSpeech: {
      type: String,
      default: 'noun',
      index: true,
    },
    theme: {
      type: String,
      default: 'general',
    },
    ipa: {
      type: String,
      default: '',
    },
    audioUrl: {
      type: String,
      default: '',
    },
    spellingBreakdown: {
      type: String,
      default: '',
    },
    useCaseNote: {
      type: String,
      default: '',
    },
    frequencyScore: {
      type: Number,
      default: 0,
      index: true,
    },
    frequencyRank: {
      type: Number,
      default: null,
      index: true,
    },
    difficultyLevel: {
      type: Number,
      min: 1,
      max: 6,
      default: 1,
      index: true,
    },
    source: {
      type: String,
      default: 'wiktionary',
    },
    license: {
      type: String,
      default: 'CC BY-SA 4.0',
    },
    fetchedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

dictionaryWordSchema.index({ language: 1, word: 1 }, { unique: true });

export const DictionaryWord = mongoose.model('DictionaryWord', dictionaryWordSchema);
