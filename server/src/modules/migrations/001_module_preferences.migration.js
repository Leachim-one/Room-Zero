export const migration001ModulePreferences = Object.freeze({
  id: '001_module_preferences',
  name: 'Create module_preferences collection with unique userId index',
  targetCollections: ['module_preferences'],

  async up(db, { collectionName = 'module_preferences' } = {}) {
    const existing = await db.listCollections({ name: collectionName }, { nameOnly: true }).toArray();
    if (existing.length === 0) {
      await db.createCollection(collectionName);
    }
    const col = db.collection(collectionName);
    const indexes = await col.indexes().catch(() => []);
    const hasUniqueUserIdx = indexes.some(
      (idx) => idx?.key?.userId === 1 && Object.keys(idx.key).length === 1 && idx.unique === true
    );
    if (!hasUniqueUserIdx) {
      await col.createIndex({ userId: 1 }, { unique: true, name: 'userId_1' });
    }
    return { collectionName, created: existing.length === 0, indexCreated: !hasUniqueUserIdx };
  },

  async down(db, { collectionName = 'module_preferences' } = {}) {
    const existing = await db.listCollections({ name: collectionName }, { nameOnly: true }).toArray();
    if (existing.length > 0) {
      await db.dropCollection(collectionName);
      return { collectionName, dropped: true };
    }
    return { collectionName, dropped: false };
  },
});

export default migration001ModulePreferences;
