import mongoose from 'mongoose';

const syncTombstoneSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      maxLength: 64,
    },
    entityId: {
      type: String,
      required: true,
      trim: true,
      maxLength: 64,
    },
    deletedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    collection: 'sync_tombstones',
    timestamps: false,
  }
);

syncTombstoneSchema.index({ userId: 1, entityType: 1, deletedAt: 1 });
syncTombstoneSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SyncTombstone =
  mongoose.models.SyncTombstone || mongoose.model('SyncTombstone', syncTombstoneSchema);

export async function recordSyncTombstone(userId, entityType, entityId, now = new Date()) {
  if (!userId || !entityType || !entityId) return null;
  const expiresAt = new Date(now.getTime() + 90 * 86400 * 1000);
  return SyncTombstone.create({
    userId,
    entityType: String(entityType),
    entityId: String(entityId),
    deletedAt: now,
    expiresAt,
  }).catch(() => null);
}
