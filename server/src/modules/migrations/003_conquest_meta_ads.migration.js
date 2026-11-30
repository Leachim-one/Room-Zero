export const migration003ConquestMetaAds = Object.freeze({
  id: '003_conquest_meta_ads',
  name: 'Create Conquest goal track, Meta AI Ads pipeline, track calendar events, and Treasury income queue collections',
  targetCollections: [
    'tracks',
    'track_steps',
    'track_checkpoints',
    'daily_log',
    'meta_ads_leads',
    'meta_ads_templates',
    'meta_ads_jobs',
    'meta_ads_price_menu',
    'track_calendar_events',
    'treasury_income_queue',
  ],

  async up(db, { prefix = '' } = {}) {
    const names = {
      tracks: `${prefix}tracks`,
      steps: `${prefix}track_steps`,
      checkpoints: `${prefix}track_checkpoints`,
      dailyLog: `${prefix}daily_log`,
      leads: `${prefix}meta_ads_leads`,
      templates: `${prefix}meta_ads_templates`,
      jobs: `${prefix}meta_ads_jobs`,
      priceMenu: `${prefix}meta_ads_price_menu`,
      calEvents: `${prefix}track_calendar_events`,
      treasuryQueue: `${prefix}treasury_income_queue`,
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

    // tracks: unique slug per user + DB-enforced exclusive active track invariant
    await ensureIndex(names.tracks, { userId: 1, slug: 1 }, { unique: true, name: 'userId_1_slug_1' });
    await ensureIndex(
      names.tracks,
      { userId: 1, kind: 1, status: 1 },
      {
        unique: true,
        partialFilterExpression: { kind: 'exclusive', status: 'active' },
        name: 'one_active_exclusive_track_per_user',
      }
    );

    // track_steps
    await ensureIndex(
      names.steps,
      { userId: 1, track_id: 1, phase: 1, position: 1 },
      { name: 'userId_1_track_id_1_phase_1_position_1' }
    );
    await ensureIndex(names.steps, { userId: 1, due_date: 1 }, { name: 'userId_1_due_date_1' });
    await ensureIndex(
      names.steps,
      { userId: 1, track_id: 1, seedKey: 1 },
      {
        unique: true,
        partialFilterExpression: { seedKey: { $type: 'string' } },
        name: 'userId_1_track_id_1_seedKey_1',
      }
    );

    // track_checkpoints
    await ensureIndex(
      names.checkpoints,
      { userId: 1, track_id: 1, date: 1 },
      { name: 'userId_1_track_id_1_date_1' }
    );
    await ensureIndex(
      names.checkpoints,
      { userId: 1, track_id: 1, seedKey: 1 },
      {
        unique: true,
        partialFilterExpression: { seedKey: { $type: 'string' } },
        name: 'userId_1_track_id_1_seedKey_1',
      }
    );

    // daily_log
    await ensureIndex(
      names.dailyLog,
      { userId: 1, track_id: 1, date: 1 },
      { unique: true, name: 'userId_1_track_id_1_date_1' }
    );
    await ensureIndex(names.dailyLog, { userId: 1, date: -1 }, { name: 'userId_1_date_-1' });

    // meta_ads_leads
    await ensureIndex(
      names.leads,
      { userId: 1, status: 1, updatedAt: -1 },
      { name: 'userId_1_status_1_updatedAt_-1' }
    );
    await ensureIndex(
      names.leads,
      { userId: 1, date_messaged: -1 },
      { name: 'userId_1_date_messaged_-1' }
    );

    // meta_ads_templates
    await ensureIndex(names.templates, { userId: 1, category: 1 }, { name: 'userId_1_category_1' });
    await ensureIndex(
      names.templates,
      { userId: 1, seedKey: 1 },
      {
        unique: true,
        partialFilterExpression: { seedKey: { $type: 'string' } },
        name: 'userId_1_seedKey_1',
      }
    );

    // meta_ads_jobs
    await ensureIndex(names.jobs, { userId: 1, createdAt: -1 }, { name: 'userId_1_createdAt_-1' });

    // meta_ads_price_menu
    await ensureIndex(names.priceMenu, { userId: 1 }, { unique: true, name: 'userId_1' });

    // track_calendar_events
    await ensureIndex(
      names.calEvents,
      { userId: 1, sourceKey: 1 },
      { unique: true, name: 'userId_1_sourceKey_1' }
    );
    await ensureIndex(names.calEvents, { userId: 1, date: 1 }, { name: 'userId_1_date_1' });

    // treasury_income_queue
    await ensureIndex(
      names.treasuryQueue,
      { userId: 1, jobId: 1, paymentKind: 1 },
      { unique: true, name: 'userId_1_jobId_1_paymentKind_1' }
    );
    await ensureIndex(names.treasuryQueue, { userId: 1, paidAt: -1 }, { name: 'userId_1_paidAt_-1' });

    return { created, collections: Object.values(names) };
  },

  async down(db, { prefix = '' } = {}) {
    const colNames = [
      `${prefix}tracks`,
      `${prefix}track_steps`,
      `${prefix}track_checkpoints`,
      `${prefix}daily_log`,
      `${prefix}meta_ads_leads`,
      `${prefix}meta_ads_templates`,
      `${prefix}meta_ads_jobs`,
      `${prefix}meta_ads_price_menu`,
      `${prefix}track_calendar_events`,
      `${prefix}treasury_income_queue`,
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

export default migration003ConquestMetaAds;
