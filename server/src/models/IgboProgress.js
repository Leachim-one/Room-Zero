import mongoose from 'mongoose';

const igboProgressSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'IgboItem',
      required: true,
      index: true,
    },
    level: {
      type: Number,
      required: true,
      index: true,
    },
    // SuperMemo-2 spaced repetition fields
    repetition: {
      type: Number,
      default: 0,
    },
    interval: {
      type: Number,
      default: 1, // review interval in days
    },
    efactor: {
      type: Number,
      default: 2.5, // easiness factor (minimum 1.3)
    },
    nextReviewDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastRating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },
    ratingsHistory: [
      {
        rating: { type: Number, required: true },
        ratedAt: { type: Date, default: Date.now },
        type: { type: String, enum: ['shadowing', 'drill'], default: 'shadowing' },
        secondsSpoken: { type: Number, default: 0 },
      },
    ],
    userAudioUrl: {
      type: String,
      default: null,
    },
    mastered: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

igboProgressSchema.index({ userId: 1, itemId: 1 }, { unique: true });

export const IgboProgress = mongoose.model('IgboProgress', igboProgressSchema);
