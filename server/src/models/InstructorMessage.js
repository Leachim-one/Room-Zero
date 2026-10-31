import mongoose from 'mongoose';

const instructorMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    trigger: {
      type: String,
      enum: ['drill', 'day_close', 'writing', 'manual'],
      default: 'drill',
      index: true,
    },
    track: {
      type: String,
      required: true,
    },
    facts: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    mentor: {
      type: String,
      required: true,
      trim: true,
    },
    drill: {
      type: String,
      required: true,
      trim: true,
    },
    isFallback: {
      type: Boolean,
      default: false,
      index: true,
    },
    fallbackReason: {
      type: String,
      default: null,
    },
    model: {
      type: String,
      default: 'rule-based-fallback',
    },
  },
  {
    timestamps: true,
  }
);

export const InstructorMessage = mongoose.model('InstructorMessage', instructorMessageSchema);
