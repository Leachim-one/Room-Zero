export const migration004TreasuryFinance = Object.freeze({
  id: '004_treasury_finance',
  name: 'Create encrypted Treasury collections: accounts, transactions, categories, budgets, goals, advice_log, and treasury_chat_state',
  targetCollections: [
    'accounts',
    'transactions',
    'categories',
    'budgets',
    'goals',
    'advice_log',
    'treasury_chat_state',
  ],

  async up(db, { prefix = '' } = {}) {
    const names = {
      accounts: `${prefix}accounts`,
      transactions: `${prefix}transactions`,
      categories: `${prefix}categories`,
      budgets: `${prefix}budgets`,
      goals: `${prefix}goals`,
      adviceLog: `${prefix}advice_log`,
      chatState: `${prefix}treasury_chat_state`,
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

    await ensureIndex(names.accounts, { userId: 1, name: 1 }, { name: 'userId_1_name_1' });
    await ensureIndex(names.transactions, { userId: 1, date: -1 }, { name: 'userId_1_date_-1' });
    await ensureIndex(
      names.transactions,
      { userId: 1, category: 1, date: -1 },
      { name: 'userId_1_category_1_date_-1' }
    );
    await ensureIndex(
      names.transactions,
      { userId: 1, recipient: 1, date: -1 },
      { name: 'userId_1_recipient_1_date_-1' }
    );
    await ensureIndex(
      names.transactions,
      { userId: 1, sourceRef: 1 },
      {
        unique: true,
        partialFilterExpression: { sourceRef: { $type: 'string' } },
        name: 'userId_1_sourceRef_1',
      }
    );
    await ensureIndex(
      names.categories,
      { userId: 1, slug: 1 },
      { unique: true, name: 'userId_1_slug_1' }
    );
    await ensureIndex(
      names.budgets,
      { userId: 1, category: 1, period: 1 },
      { unique: true, name: 'userId_1_category_1_period_1' }
    );
    await ensureIndex(names.goals, { userId: 1, status: 1 }, { name: 'userId_1_status_1' });
    await ensureIndex(names.adviceLog, { userId: 1, date: -1 }, { name: 'userId_1_date_-1' });
    await ensureIndex(
      names.adviceLog,
      { userId: 1, topicKey: 1, createdAt: -1 },
      { name: 'userId_1_topicKey_1_createdAt_-1' }
    );
    await ensureIndex(names.chatState, { userId: 1 }, { unique: true, name: 'userId_1' });

    return { created, collections: Object.values(names) };
  },

  async down(db, { prefix = '' } = {}) {
    const colNames = [
      `${prefix}accounts`,
      `${prefix}transactions`,
      `${prefix}categories`,
      `${prefix}budgets`,
      `${prefix}goals`,
      `${prefix}advice_log`,
      `${prefix}treasury_chat_state`,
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

export default migration004TreasuryFinance;
