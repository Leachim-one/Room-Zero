export const migration007ReadingLibrary = {
  id: '007_reading_library',
  name: 'Create Reading books, chapter studies, and settings collections',
  targetCollections: ['reading_books', 'reading_chapter_studies', 'reading_settings'],

  async up(db) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    for (const col of this.targetCollections) {
      if (!existing.has(col)) {
        await db.createCollection(col);
      }
    }

    await db.collection('reading_books').createIndex({ userId: 1, status: 1, updatedAt: -1 });
    await db
      .collection('reading_chapter_studies')
      .createIndex({ userId: 1, bookId: 1, chapterIndex: 1 }, { unique: true });
    await db.collection('reading_settings').createIndex({ userId: 1 }, { unique: true });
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
