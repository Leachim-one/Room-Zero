export const migration005CardioLivePaths = Object.freeze({
  id: '005_cardio_live_paths',
  name: 'Create cardio_live_paths collection for opt-in Live Route GPS tracking paths',
  targetCollections: ['cardio_live_paths'],

  async up(db, { prefix = '' } = {}) {
    const colName = `${prefix}cardio_live_paths`;
    const existing = await db.listCollections({}, { nameOnly: true }).toArray();
    const created = [];
    if (!existing.some((c) => c.name === colName)) {
      await db.createCollection(colName);
      created.push(colName);
    }
    const col = db.collection(colName);
    const indexes = await col.indexes().catch(() => []);
    if (!indexes.some((i) => JSON.stringify(i.key) === JSON.stringify({ userId: 1, createdAt: -1 }))) {
      await col.createIndex({ userId: 1, createdAt: -1 }, { name: 'userId_1_createdAt_-1' });
    }
    return { created, collections: [colName] };
  },

  async down(db, { prefix = '' } = {}) {
    const colName = `${prefix}cardio_live_paths`;
    const existing = await db.listCollections({}, { nameOnly: true }).toArray();
    const dropped = [];
    if (existing.some((c) => c.name === colName)) {
      await db.dropCollection(colName);
      dropped.push(colName);
    }
    return { dropped };
  },
});

export default migration005CardioLivePaths;
