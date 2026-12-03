import { DEFAULT_TREASURY_CATEGORIES } from '../treasury/treasurySeed.data.js';

/**
 * Migration 010: Treasury Overhaul (T1-T10)
 * Uses fast batch bulkWrite / updateMany operations so any number of users migrates cleanly in seconds.
 */
export const migration010TreasuryOverhaul = {
  id: '010_treasury_overhaul',
  name: 'Add kind/idempotency fields, parser rules, Telegram reveal persistence, and merged seed categories',
  targetCollections: [
    'transactions',
    'categories',
    'treasury_parser_rules',
    'treasury_telegram_reveals',
  ],

  async up(db, { prefix = '' } = {}) {
    const txColName = `${prefix}transactions`;
    const catColName = `${prefix}categories`;
    const ruleColName = `${prefix}treasury_parser_rules`;
    const revealColName = `${prefix}treasury_telegram_reveals`;

    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    const created = [];

    for (const col of [ruleColName, revealColName]) {
      if (!existing.has(col)) {
        await db.createCollection(col);
        created.push(col);
      }
    }

    await db
      .collection(ruleColName)
      .createIndex({ userId: 1, normalizedKeyword: 1 }, { unique: true, name: 'userId_1_normalizedKeyword_1' });
    await db
      .collection(revealColName)
      .createIndex({ status: 1, expiresAt: 1 }, { name: 'status_1_expiresAt_1' });
    await db
      .collection(revealColName)
      .createIndex({ chatId: 1, messageId: 1 }, { name: 'chatId_1_messageId_1' });

    if (existing.has(txColName)) {
      const txCol = db.collection(txColName);
      await txCol.createIndex({ userId: 1, kind: 1, date: -1 }, { name: 'userId_1_kind_1_date_-1' });
      await txCol.createIndex(
        { userId: 1, idempotencyKey: 1 },
        {
          unique: true,
          partialFilterExpression: { idempotencyKey: { $type: 'string' } },
          name: 'userId_1_idempotencyKey_1',
        }
      );

      // Fast batch kind backfill without touching amounts or categories
      // Run specific rules before the catch-all expense fallback to avoid race conditions
      await Promise.all([
        txCol.updateMany(
          { kind: { $exists: false }, $or: [{ direction: 'income' }, { category: 'Income' }] },
          { $set: { kind: 'income' } }
        ),
        txCol.updateMany(
          { kind: { $exists: false }, category: { $in: ['Investment', 'Investments'] } },
          { $set: { kind: 'investment' } }
        ),
        txCol.updateMany(
          { kind: { $exists: false }, category: 'Savings' },
          { $set: { kind: 'savings' } }
        ),
      ]);
      await txCol.updateMany(
        { kind: { $exists: false } },
        { $set: { kind: 'expense' } }
      );
    }

    if (existing.has(catColName)) {
      const catCol = db.collection(catColName);
      const userIds = await catCol.distinct('userId');
      const now = new Date();

      if (userIds.length > 0) {
        const bulkUpserts = [];
        for (const uid of userIds) {
          for (const def of DEFAULT_TREASURY_CATEGORIES) {
            bulkUpserts.push({
              updateOne: {
                filter: { userId: uid, slug: def.slug },
                update: {
                  $setOnInsert: {
                    userId: uid,
                    slug: def.slug,
                    name: def.name,
                    direction: def.direction,
                    defaultKind: def.defaultKind,
                    icon: def.icon,
                    color: def.color,
                    archived: Boolean(def.archived),
                    defaultRecipient: def.defaultRecipient,
                    subcategories: def.subcategories,
                    isDefault: true,
                    sortOrder: def.sortOrder,
                    createdAt: now,
                    updatedAt: now,
                  },
                },
                upsert: true,
              },
            });
          }
        }
        for (let i = 0; i < bulkUpserts.length; i += 500) {
          await catCol.bulkWrite(bulkUpserts.slice(i, i + 500), { ordered: false }).catch(() => {});
        }
      }

      // Backfill metadata across existing categories in 1 batch per default slug
      await Promise.all(
        DEFAULT_TREASURY_CATEGORIES.map((def) =>
          catCol.updateMany(
            { slug: def.slug, defaultKind: { $exists: false } },
            {
              $set: {
                defaultKind: def.defaultKind,
                icon: def.icon,
                color: def.color,
                archived: Boolean(def.archived),
                sortOrder: def.sortOrder,
              },
            }
          )
        )
      );

      await catCol.updateMany(
        { slug: 'investment' },
        {
          $set: {
            defaultKind: 'investment',
            icon: 'trending-up',
            color: '#2563EB',
            archived: true,
          },
        }
      );
    }

    return { created };
  },

  async down(db, { prefix = '' } = {}) {
    const txColName = `${prefix}transactions`;
    const ruleColName = `${prefix}treasury_parser_rules`;
    const revealColName = `${prefix}treasury_telegram_reveals`;

    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    const dropped = [];

    for (const col of [ruleColName, revealColName]) {
      if (existing.has(col)) {
        await db.collection(col).drop();
        dropped.push(col);
      }
    }

    if (existing.has(txColName)) {
      const txCol = db.collection(txColName);
      await txCol.updateMany({}, { $unset: { kind: '', idempotencyKey: '' } });
    }

    return { dropped };
  },
};
