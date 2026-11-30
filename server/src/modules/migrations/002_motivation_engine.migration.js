export const migration002MotivationEngine = Object.freeze({
  id: '002_motivation_engine',
  name: 'Create why_anchors, motivation_messages, motivation_settings, and motivation_deliveries collections',
  targetCollections: [
    'why_anchors',
    'motivation_messages',
    'motivation_settings',
    'motivation_deliveries',
  ],

  async up(db, { prefix = '' } = {}) {
    const names = {
      anchors: `${prefix}why_anchors`,
      messages: `${prefix}motivation_messages`,
      settings: `${prefix}motivation_settings`,
      deliveries: `${prefix}motivation_deliveries`,
    };

    const existingCols = await db.listCollections({}, { nameOnly: true }).toArray();
    const existingSet = new Set(existingCols.map((c) => c.name));
    const created = [];

    for (const colName of Object.values(names)) {
      if (!existingSet.has(colName)) {
        await db.createCollection(colName);
        created.push(colName);
      }
    }

    const ensureIndex = async (colName, spec, options = {}) => {
      const col = db.collection(colName);
      const indexes = await col.indexes().catch(() => []);
      const specJson = JSON.stringify(spec);
      const exists = indexes.some((idx) => JSON.stringify(idx.key) === specJson);
      if (!exists) {
        await col.createIndex(spec, options);
      }
    };

    await ensureIndex(names.anchors, { userId: 1, key: 1 }, { unique: true, name: 'userId_1_key_1' });
    await ensureIndex(names.messages, { userId: 1, module: 1, enabled: 1 }, { name: 'userId_1_module_1_enabled_1' });
    await ensureIndex(
      names.messages,
      { userId: 1, seedKey: 1 },
      {
        unique: true,
        partialFilterExpression: { seedKey: { $type: 'string' } },
        name: 'userId_1_seedKey_1',
      }
    );
    await ensureIndex(names.settings, { userId: 1 }, { unique: true, name: 'userId_1' });
    await ensureIndex(names.deliveries, { userId: 1, localDate: -1 }, { name: 'userId_1_localDate_-1' });
    await ensureIndex(names.deliveries, { userId: 1, createdAt: -1 }, { name: 'userId_1_createdAt_-1' });
    await ensureIndex(
      names.deliveries,
      { userId: 1, idempotencyKey: 1 },
      {
        unique: true,
        partialFilterExpression: { idempotencyKey: { $type: 'string' } },
        name: 'userId_1_idempotencyKey_1',
      }
    );

    return { created, collections: Object.values(names) };
  },

  async down(db, { prefix = '' } = {}) {
    const colNames = [
      `${prefix}why_anchors`,
      `${prefix}motivation_messages`,
      `${prefix}motivation_settings`,
      `${prefix}motivation_deliveries`,
    ];
    const existingCols = await db.listCollections({}, { nameOnly: true }).toArray();
    const existingSet = new Set(existingCols.map((c) => c.name));
    const dropped = [];
    for (const colName of colNames) {
      if (existingSet.has(colName)) {
        await db.dropCollection(colName);
        dropped.push(colName);
      }
    }
    return { dropped };
  },
});

export default migration002MotivationEngine;
