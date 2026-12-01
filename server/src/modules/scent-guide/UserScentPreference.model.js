import mongoose from 'mongoose';

const recentSearchEntrySchema = new mongoose.Schema(
  {
    query: { type: String, required: true, trim: true },
    searchedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userScentPreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    recentSearches: { type: [recentSearchEntrySchema], default: [] },
  },
  { timestamps: true, collection: 'user_scent_preferences' }
);

export const UserScentPreference = mongoose.model('UserScentPreference', userScentPreferenceSchema);
