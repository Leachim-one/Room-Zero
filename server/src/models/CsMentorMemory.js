import mongoose from 'mongoose';

export const MENTOR_MEMORY_CATEGORIES = Object.freeze([
  'goal',
  'constraint',
  'preference',
  'decision',
  'commitment',
  'struggle',
  'skill',
  'education',
]);

const csMentorMemorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: MENTOR_MEMORY_CATEGORIES,
      default: 'goal',
      index: true,
    },
    fact: {
      type: String,
      required: true,
      trim: true,
      maxLength: 500,
    },
    normalizedFact: {
      type: String,
      required: true,
      trim: true,
      maxLength: 500,
    },
    tags: [{ type: String, trim: true, lowercase: true }],
    source: {
      type: String,
      enum: ['app', 'telegram', 'manual', 'seed'],
      default: 'app',
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.9,
    },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

csMentorMemorySchema.index({ userId: 1, normalizedFact: 1 }, { unique: true });

export const CsMentorMemory = mongoose.model('CsMentorMemory', csMentorMemorySchema);
