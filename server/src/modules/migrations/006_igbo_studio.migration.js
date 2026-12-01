export const migration006IgboStudio = {
  id: '006_igbo_studio',
  name: 'Create Igbo Studio vocab, shadowing sentences, and shadowing history collections',
  targetCollections: ['igbo_studio_vocab', 'igbo_shadow_sentences', 'igbo_shadow_history'],

  async up(db) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    for (const col of this.targetCollections) {
      if (!existing.has(col)) {
        await db.createCollection(col);
      }
    }

    await db.collection('igbo_studio_vocab').createIndex({ userId: 1, fingerprint: 1 }, { unique: true });
    await db.collection('igbo_studio_vocab').createIndex({ userId: 1, pack: 1, reviewStatus: 1 });
    await db.collection('igbo_shadow_sentences').createIndex({ userId: 1, fingerprint: 1 }, { unique: true });
    await db.collection('igbo_shadow_sentences').createIndex({ userId: 1, pack: 1, level: 1 });
    await db.collection('igbo_shadow_history').createIndex({ userId: 1, fingerprint: 1 });
    await db.collection('igbo_shadow_history').createIndex({ userId: 1, streakDateKey: 1 });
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
