import mongoose from 'mongoose';

const userScentShelfSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    scentSlug: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ['wishlist', 'owned', 'tested'],
      default: 'wishlist',
    },
    rating: { type: Number, min: 1, max: 5, default: null },
    complimentsCount: { type: Number, min: 0, default: 0 },
    complimentNotes: { type: [String], default: [] },
    couldSellInVenture: { type: Boolean, default: false, index: true },
    purchasedNgn: { type: Number, default: null },
    treasuryTxId: { type: String, default: null },
    lastWornAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'user_scent_shelf',
  }
);

userScentShelfSchema.index({ userId: 1, scentSlug: 1 }, { unique: true });

export const UserScentShelf =
  mongoose.models.UserScentShelf || mongoose.model('UserScentShelf', userScentShelfSchema);
