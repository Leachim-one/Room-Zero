import mongoose from 'mongoose';

export const TEMPLATE_CATEGORIES = Object.freeze([
  'message',
  'script',
  'shot_list',
  'brief',
]);

const metaAdsTemplateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    seedKey: {
      type: String,
      trim: true,
      maxlength: 96,
      default: undefined,
    },
    category: {
      type: String,
      enum: TEMPLATE_CATEGORIES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    placeholderHint: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
    content: {
      type: String,
      default: '',
      maxlength: 8000,
    },
    isSeed: {
      type: Boolean,
      default: false,
    },
  },
  {
    collection: 'meta_ads_templates',
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

metaAdsTemplateSchema.index({ userId: 1, category: 1 }, { name: 'userId_1_category_1' });
metaAdsTemplateSchema.index(
  { userId: 1, seedKey: 1 },
  {
    unique: true,
    partialFilterExpression: { seedKey: { $type: 'string' } },
    name: 'userId_1_seedKey_1',
  }
);

export const MetaAdsTemplate =
  mongoose.models.MetaAdsTemplate || mongoose.model('MetaAdsTemplate', metaAdsTemplateSchema);
