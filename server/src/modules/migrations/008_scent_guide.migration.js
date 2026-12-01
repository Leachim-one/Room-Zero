export const migration008ScentGuide = {
  id: '008_scent_guide',
  name: 'Create Scent Guide catalog and personal shelf collections',
  targetCollections: ['scent_catalog', 'user_scent_shelf'],

  async up(db) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    for (const col of this.targetCollections) {
      if (!existing.has(col)) {
        await db.createCollection(col);
      }
    }

    await db.collection('scent_catalog').createIndex({ slug: 1 }, { unique: true });
    await db.collection('scent_catalog').createIndex({ tier: 1, family: 1 });
    await db.collection('user_scent_shelf').createIndex({ userId: 1, scentSlug: 1 }, { unique: true });
  },

  async down(db) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    for (const col of this.targetCollections) {
      if (existing.has(col)) {
        await db.collection(col).drop();
      }
    }
  },
};
