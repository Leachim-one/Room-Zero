import mongoose from 'mongoose';

const bodyForgePhotoSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Photo category ('current' baseline, 'goal' inspiration reference, 'progress' check-in)
    photoType: {
      type: String,
      enum: ['current', 'goal', 'progress'],
      required: true,
      index: true,
    },
    filename: {
      type: String,
      required: true,
      trim: true,
    },
    filepath: {
      type: String,
      required: true,
      trim: true,
    },
    mimetype: {
      type: String,
      required: true,
      default: 'image/jpeg',
    },
    size: {
      type: Number,
      required: true,
    },
    caption: {
      type: String,
      default: '',
      trim: true,
      maxLength: 300,
    },
    date: {
      type: String,
      required: true, // YYYY-MM-DD
      trim: true,
    },
    // Privacy safeguard: strictly default false; never send without per-photo opt-in
    allowGroqAnalysis: {
      type: Boolean,
      default: false,
    },
    // Optional Gemini Free-Tier / deterministic visual posture & focus observation (only populated when allowGroqAnalysis === true)
    visualObservation: {
      analyzedAt: { type: Date, default: null },
      provider: { type: String, default: '' },
      postureAndSymmetryNotes: [{ type: String }],
      suggestedFocusMuscles: [{ type: String }],
      coachingTip: { type: String, default: '' },
      disclaimer: { type: String, default: '' },
    },
  },
  {
    timestamps: true,
  }
);

bodyForgePhotoSchema.index({ userId: 1, photoType: 1, createdAt: -1 });

export const BodyForgePhoto = mongoose.model('BodyForgePhoto', bodyForgePhotoSchema);
