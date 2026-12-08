/**
 * Migration 012: Mobile Sync, Device Registry, Push Delivery, Idempotency & Token Versioning
 * - Additive, idempotent, and reversible without deleting user data.
 */
const SYNCED_SOFT_DELETE_COLLECTIONS = [
  'transactions',
  'goals',
  'budgets',
  'calendarevents',
  'daylogs',
  'workoutsessions',
  'cardioruns',
  'why_anchors',
];

async function ensureCollection(db, existingSet, name) {
  if (!existingSet.has(name)) {
    await db.createCollection(name).catch(() => {});
    existingSet.add(name);
  }
  return db.collection(name);
}

export const migration012MobileSyncAndPush = {
  id: '012_mobile_sync_and_push',
  name: 'Add user tokenVersion, soft-delete fields, sync indexes, and mobile push/session/idempotency collections',
  targetCollections: [
    'users',
    ...SYNCED_SOFT_DELETE_COLLECTIONS,
    'mobile_sessions',
    'device_registrations',
    'push_delivery_logs',
    'idempotency_records',
    'sync_tombstones',
  ],

  async up(db, { prefix = '' } = {}) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));

    // 1. User tokenVersion for logout-all revocation
    const usersColName = `${prefix}users`;
    if (existing.has(usersColName)) {
      await db
        .collection(usersColName)
        .updateMany({ tokenVersion: { $exists: false } }, { $set: { tokenVersion: 0 } });
    }

    // 2. Soft-delete timestamp & fast sync cursor indexes on existing synced collections
    for (const baseName of SYNCED_SOFT_DELETE_COLLECTIONS) {
      const colName = `${prefix}${baseName}`;
      if (!existing.has(colName)) continue;
      const col = db.collection(colName);
      await col.updateMany({ deletedAt: { $exists: false } }, { $set: { deletedAt: null } });
      await col
        .createIndex({ userId: 1, updatedAt: 1 }, { name: 'userId_1_updatedAt_1_sync' })
        .catch(() => {});
    }

    // 3. New mobile infrastructure collections & indexes matching Mongoose schemas
    const mobileSessions = await ensureCollection(db, existing, `${prefix}mobile_sessions`);
    await mobileSessions.createIndex({ userId: 1 }).catch(() => {});
    await mobileSessions.createIndex({ familyId: 1 }).catch(() => {});
    await mobileSessions.createIndex({ refreshTokenHash: 1 }, { unique: true }).catch(() => {});
    await mobileSessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 86400 }).catch(() => {});
    await mobileSessions.createIndex({ userId: 1, revokedAt: 1, expiresAt: -1 }).catch(() => {});

    const devices = await ensureCollection(db, existing, `${prefix}device_registrations`);
    await devices.createIndex({ userId: 1, pushToken: 1 }, { unique: true }).catch(() => {});
    await devices.createIndex({ userId: 1, status: 1 }).catch(() => {});

    const pushLogs = await ensureCollection(db, existing, `${prefix}push_delivery_logs`);
    await pushLogs.createIndex({ userId: 1, dedupeKey: 1 }, { unique: true }).catch(() => {});
    await pushLogs.createIndex({ sentAt: 1 }, { expireAfterSeconds: 60 * 86400 }).catch(() => {});

    const idempotency = await ensureCollection(db, existing, `${prefix}idempotency_records`);
    await idempotency.createIndex({ scopeKey: 1 }, { unique: true }).catch(() => {});
    await idempotency.createIndex({ userId: 1 }).catch(() => {});
    await idempotency.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {});

    const tombstones = await ensureCollection(db, existing, `${prefix}sync_tombstones`);
    await tombstones.createIndex({ userId: 1, entityType: 1, deletedAt: 1 }).catch(() => {});
    await tombstones.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {});

    return { migrated: true };
  },

  async down(db, { prefix = '' } = {}) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));

    const usersColName = `${prefix}users`;
    if (existing.has(usersColName)) {
      await db.collection(usersColName).updateMany({}, { $unset: { tokenVersion: '' } });
    }

    for (const baseName of SYNCED_SOFT_DELETE_COLLECTIONS) {
      const colName = `${prefix}${baseName}`;
      if (!existing.has(colName)) continue;
      const col = db.collection(colName);
      await col.updateMany({ deletedAt: null }, { $unset: { deletedAt: '' } });
      await col.dropIndex('userId_1_updatedAt_1_sync').catch(() => {});
    }

    return { reverted: true };
  },
};
