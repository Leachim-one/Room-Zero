import mongoose from 'mongoose';

const featureTimestampSchema = new mongoose.Schema(
  {
    featureId: { type: String, required: true },
    updatedAt: { type: Date, required: true },
  },
  { _id: false }
);

const userFeaturePreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    disabledFeatureIds: {
      type: [String],
      default: [],
    },
    featureTimestamps: {
      type: [featureTimestampSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export const UserFeaturePreference = mongoose.model(
  'UserFeaturePreference',
  userFeaturePreferenceSchema
);
