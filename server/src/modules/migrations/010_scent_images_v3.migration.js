export const migration010ScentImagesV3 = {
  id: '010_scent_images_v3',
  async up(db) {
    const catalog = db.collection('scent_catalog');
    const docs = await catalog.find({ 'images.0': { $exists: true } }).toArray();

    for (const doc of docs) {
      const normalized = (doc.images || []).map((img, idx) => ({
        ...img,
        thumbUrl: img.thumbUrl || img.url || '',
        cardUrl: img.cardUrl || img.url || '',
        detailUrl: img.detailUrl || img.url || '',
        fallbackUrl: img.fallbackUrl || img.url || '',
        localPath: img.localPath || '',
        sourceUrl: img.sourceUrl || '',
        sourceSite: img.sourceSite || '',
        license: img.license || '',
        attribution: img.attribution || '',
        width: Number(img.width) || 0,
        height: Number(img.height) || 0,
        sha256: img.sha256 || '',
        order: typeof img.order === 'number' ? img.order : idx,
      }));
      await catalog.updateOne({ _id: doc._id }, { $set: { images: normalized } });
    }
  },
  async down() {
    // Non-destructive backfill migration; nothing to drop on rollback.
  },
};
