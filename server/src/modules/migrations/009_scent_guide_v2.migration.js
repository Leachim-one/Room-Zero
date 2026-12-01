import { CURATED_SCENT_CATALOG } from '../scent-guide/scentCatalog.data.js';

export const migration009ScentGuideV2 = {
  id: '009_scent_guide_v2',
  async up(db) {
    const catalog = db.collection('scent_catalog');
    await catalog.createIndex({ house: 1 });
    await catalog.createIndex({ minNgn: 1, maxNgn: 1 });
    await catalog.createIndex({ createdByUserId: 1 });

    const combos = db.collection('user_scent_combos');
    await combos.createIndex({ userId: 1, firstSlug: 1, secondSlug: 1 });

    const prefs = db.collection('user_scent_preferences');
    await prefs.createIndex({ userId: 1 }, { unique: true });

    const seedBySlug = new Map(CURATED_SCENT_CATALOG.map((item) => [item.slug, item]));
    const existingDocs = await catalog.find({}).toArray();

    for (const doc of existingDocs) {
      const seed = seedBySlug.get(doc.slug);
      const setPayload = {};

      if (!Array.isArray(doc.variants) || doc.variants.length === 0) {
        if (seed && Array.isArray(seed.variants) && seed.variants.length > 0) {
          setPayload.variants = seed.variants;
        } else {
          const sizeMl = Number(doc.sizeMl) || 100;
          const minNgn = Number(doc.minNgn) || 5000;
          const maxNgn = Number(doc.maxNgn) || minNgn;
          setPayload.variants = [
            {
              id: `${doc.slug}-${sizeMl}ml`,
              label: `${sizeMl}ml ${doc.type === 'oil_attar' ? 'Oil' : 'Bottle'}`,
              sizeBucket: sizeMl <= 35 ? 'small' : 'big',
              sizeMl,
              priceNgn: Math.round((minNgn + maxNgn) / 2),
              minNgn,
              maxNgn,
              isEstimate: true,
            },
          ];
        }
      }

      if (!Array.isArray(doc.images)) {
        setPayload.images = [];
      }

      if (typeof doc.priceIsEstimate !== 'boolean') {
        setPayload.priceIsEstimate = true;
      }

      if (typeof doc.isCustom !== 'boolean') {
        setPayload.isCustom = false;
      }

      if (Object.keys(setPayload).length > 0) {
        await catalog.updateOne({ _id: doc._id }, { $set: setPayload });
      }
    }
  },
  async down(db) {
    await db.collection('user_scent_combos').drop().catch(() => {});
    await db.collection('user_scent_preferences').drop().catch(() => {});
  },
};
