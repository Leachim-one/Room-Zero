import mongoose from 'mongoose';

const csBuildReviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    richProjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CsRichProject',
      default: null,
      index: true,
    },
    curriculumProjectId: { type: String, default: null },
    projectTitle: { type: String, required: true, trim: true },
    localDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    submittedInputs: {
      githubRepoUrl: { type: String, default: '' },
      liveUrl: { type: String, default: '' },
      screenshotCount: { type: Number, default: 0 },
      screenshotUrls: [{ type: String }],
      videoUrl: { type: String, default: '' },
      videoUploaded: { type: Boolean, default: false },
      videoWrittenSummary: { type: String, default: '' },
      notes: { type: String, default: '' },
    },
    checksExecuted: {
      github: { type: mongoose.Schema.Types.Mixed, default: {} },
      screenshots: { type: mongoose.Schema.Types.Mixed, default: {} },
      video: { type: mongoose.Schema.Types.Mixed, default: {} },
      liveUrl: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    verdict: {
      status: { type: String, enum: ['verified', 'needs_work'], required: true },
      score: { type: Number, min: 0, max: 100, default: 0 },
      whatsGood: [{ type: String }],
      whatsBroken: [{ type: String }],
      whatToImproveNext: [{ type: String }],
      verifiedCapabilities: [{ type: String }],
      unverifiableLimitations: [{ type: String }],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

csBuildReviewSchema.index({ userId: 1, createdAt: -1 });

export const CsBuildReview = mongoose.model('CsBuildReview', csBuildReviewSchema);
