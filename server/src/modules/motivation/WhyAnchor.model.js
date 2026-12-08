import mongoose from 'mongoose';

const whyAnchorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
      maxLength: 64,
    },
    title: {
      type: String,
      default: '',
      trim: true,
      maxLength: 120,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxLength: 500,
    },
    privacy: {
      type: String,
      enum: ['normal', 'private'],
      default: 'normal',
      index: true,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    isSeed: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'why_anchors',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        ret.id = String(ret._id);
        delete ret.__v;
        return ret;
      },
    },
  }
);

whyAnchorSchema.index({ userId: 1, key: 1 }, { unique: true });

export const WhyAnchor =
  mongoose.models.WhyAnchor || mongoose.model('WhyAnchor', whyAnchorSchema);
