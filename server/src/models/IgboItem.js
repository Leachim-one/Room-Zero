import mongoose from 'mongoose';

const dialogueTurnSchema = new mongoose.Schema(
  {
    speaker: { type: String, default: 'Speaker A', trim: true },
    igbo: { type: String, required: true, trim: true },
    english: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const comprehensionQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    question: { type: String, required: true, trim: true },
    options: { type: [String], default: [] },
    correctIndex: { type: Number, default: 0 },
    explanation: { type: String, default: '' },
  },
  { _id: false }
);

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
      required: [true, 'Level (1-5) is required'],
      min: 1,
      max: 7,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: ['word', 'phrase', 'sentence', 'dialogue', 'story'],
      default: 'phrase',
    },
    partOfSpeech: {
      type: String,
      default: '',
      trim: true,
    },
    exampleIgbo: {
      type: String,
      default: '',
      trim: true,
    },
    exampleEnglish: {
      type: String,
      default: '',
      trim: true,
    },
    alternatives: {
      type: [String],
      default: [],
    },
    uncertaintyNote: {
      type: String,
      default: '',
      trim: true,
    },
    confidence: {
      type: String,
      enum: ['curated', 'verified_dictionary', 'user_edited', 'ai_estimated'],
      default: 'curated',
    },
    pack: {
      type: String,
      default: 'general',
      trim: true,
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
    dialogueTurns: {
      type: [dialogueTurnSchema],
      default: [],
    },
    comprehensionQuestions: {
      type: [comprehensionQuestionSchema],
      default: [],
    },
    verified: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      enum: ['seed', 'user', 'ai', 'dictionary'],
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
igboItemSchema.index({ userId: 1, level: 1, type: 1 });

export const IgboItem = mongoose.model('IgboItem', igboItemSchema);
