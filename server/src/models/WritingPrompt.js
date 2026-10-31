import mongoose from 'mongoose';

const writingPromptSchema = new mongoose.Schema(
  {
    promptKey: {
      type: String,
      required: [true, 'Prompt unique key is required'],
      unique: true,
      trim: true,
      index: true,
    },
    level: {
      type: Number,
      required: [true, 'Writing prompt level (1-5) is required'],
      min: 1,
      max: 5,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Prompt title is required'],
      trim: true,
    },
    promptText: {
      type: String,
      required: [true, 'French prompt text is required'],
      trim: true,
    },
    promptEn: {
      type: String,
      default: '',
      trim: true,
    },
    minWords: {
      type: Number,
      required: [true, 'Minimum word count requirement is required'],
      min: 5,
    },
    requiredWords: [
      {
        type: String,
        trim: true,
      },
    ],
    category: {
      type: String,
      required: [true, 'Prompt category is required'],
      trim: true,
      index: true,
    },
    sampleAnswer: {
      type: String,
      default: '',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for querying active prompts by level
writingPromptSchema.index({ level: 1, isActive: 1 });

export const WritingPrompt = mongoose.model('WritingPrompt', writingPromptSchema);
