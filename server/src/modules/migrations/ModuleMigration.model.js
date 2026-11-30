import mongoose from 'mongoose';

const moduleMigrationSchema = new mongoose.Schema(
  {
    migrationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    appliedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'module_migrations',
    timestamps: false,
  }
);

export const ModuleMigration =
  mongoose.models.ModuleMigration ||
  mongoose.model('ModuleMigration', moduleMigrationSchema);
