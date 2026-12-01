export const migration009TelegramMotivationLog = {
  id: '009_telegram_motivation_log',
  name: 'Create motivation_log collection for Telegram-only motivation uniqueness & scheduling',
  targetCollections: ['motivation_log'],

  async up(db) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    if (!existing.has('motivation_log')) {
      await db.createCollection('motivation_log');
    }

    await db.collection('motivation_log').createIndex({ userId: 1, sent_at: -1 });
    await db.collection('motivation_log').createIndex({ userId: 1, text_hash: 1, sent_at: -1 });
    await db.collection('motivation_log').createIndex({ userId: 1, trigger: 1, localDate: 1 });
  },

  async down(db) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    if (existing.has('motivation_log')) {
      await db.collection('motivation_log').drop();
    }
  },
};
