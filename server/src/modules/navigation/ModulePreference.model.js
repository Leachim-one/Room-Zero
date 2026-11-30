import mongoose from 'mongoose';

const moduleFlagEntrySchema = new mongoose.Schema(
  {
    flagKey: { type: String, required: true, trim: true },
    enabled: { type: Boolean, required: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const modulePreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    entries: {
      type: [moduleFlagEntrySchema],
      default: [],
    },
  },
  {
    collection: 'module_preferences',
    timestamps: true,
  }
);

export const ModulePreference =
  mongoose.models.ModulePreference ||
  mongoose.model('ModulePreference', modulePreferenceSchema);
