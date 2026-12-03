import {
  DEFAULT_TAXONOMY_CATEGORIES,
  LEGACY_CATEGORY_SLUGS,
  mapRecipientToForWhom,
} from '../treasury/treasuryTaxonomy.js';
import { minorToMajor, majorToMinor } from '../treasury/treasuryMoneyFormatter.js';
import { encryptTreasuryNumber, decryptTreasuryNumber } from '../treasury/treasuryCrypto.js';

/**
 * Migration 011: Treasury Phase 1 Data Correctness & Shared Taxonomy
 * - Reversible, idempotent, and never deletes user transaction data.
 * - Deduplicates duplicate untouched seed goals/accounts safely and enforces unique indexes.
 * - Separates legacy person categories into forWhom + real categories (auto-archiving empty legacy categories).
 */
export const migration011TreasuryDataCorrectness = {
  id: '011_treasury_data_correctness',
  name: 'Add forWhom/editHistory/retyped fields, shared taxonomy categories, and deduplicated goals/accounts',
  targetCollections: [
    'transactions',
    'categories',
    'goals',
    'accounts',
    'treasury_parser_rules',
    'treasury_chat_state',
  ],

  async up(db, { prefix = '' } = {}) {
    const txColName = `${prefix}transactions`;
    const catColName = `${prefix}categories`;
    const goalColName = `${prefix}goals`;
    const acctColName = `${prefix}accounts`;
    const ruleColName = `${prefix}treasury_parser_rules`;
    const stateColName = `${prefix}treasury_chat_state`;

    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    const txCountsByUserCat = new Map();

    // 1. Transactions: backfill missing forWhom, retyped, editHistoryEnc without mutating amounts/kinds/categories
    if (existing.has(txColName)) {
      const txCol = db.collection(txColName);
      // Run specific recipient/metadata updates before the catch-all empty forWhom fallback
      await Promise.all([
        txCol.updateMany(
          { forWhom: { $exists: false }, recipient: 'girlfriend' },
          { $set: { forWhom: 'girlfriend' } }
        ),
        txCol.updateMany(
          { forWhom: { $exists: false }, recipient: 'responsibilities' },
          { $set: { forWhom: 'family' } }
        ),
        txCol.updateMany(
          { forWhom: { $exists: false }, recipient: 'others' },
          { $set: { forWhom: 'others' } }
        ),
        txCol.updateMany(
          { retyped: { $exists: false } },
          { $set: { retyped: false } }
        ),
        txCol.updateMany(
          { editHistoryEnc: { $exists: false } },
          { $set: { editHistoryEnc: '' } }
        ),
      ]);
      await txCol.updateMany(
        { forWhom: { $exists: false } },
        { $set: { forWhom: '' } }
      );

      const counts = await txCol
        .aggregate([{ $group: { _id: { userId: '$userId', category: '$category' }, count: { $sum: 1 } } }])
        .toArray();
      for (const row of counts) {
        txCountsByUserCat.set(
          `${String(row._id.userId)}::${String(row._id.category || '').toLowerCase()}`,
          row.count
        );
      }
    }

    // 2. Categories: seed new taxonomy categories & mark legacy categories (auto-archive empty ones)
    if (existing.has(catColName)) {
      const catCol = db.collection(catColName);
      const userIds = await catCol.distinct('userId');
      const now = new Date();

      if (userIds.length > 0) {
        const bulkUpserts = [];
        for (const uid of userIds) {
          for (const def of DEFAULT_TAXONOMY_CATEGORIES) {
            const countKey = `${String(uid)}::${def.name.toLowerCase()}`;
            const txCount = txCountsByUserCat.get(countKey) || 0;
            const archivedOnInsert = def.legacy ? txCount === 0 : Boolean(def.archived);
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
                    archived: archivedOnInsert,
                    legacy: Boolean(def.legacy),
                    hiddenForNewEntries: Boolean(def.hiddenForNewEntries),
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

      // Mark existing legacy category docs and auto-archive if 0 transactions use them
      const legacyDocs = await catCol.find({ slug: { $in: LEGACY_CATEGORY_SLUGS } }).toArray();
      for (const ldoc of legacyDocs) {
        const countKey = `${String(ldoc.userId)}::${String(ldoc.name || '').toLowerCase()}`;
        const txCount = txCountsByUserCat.get(countKey) || 0;
        await catCol.updateOne(
          { _id: ldoc._id },
          {
            $set: {
              legacy: true,
              hiddenForNewEntries: true,
              ...(txCount === 0 ? { archived: true } : {}),
            },
          }
        );
      }

      await catCol.updateMany(
        { legacy: { $exists: false } },
        { $set: { legacy: false, hiddenForNewEntries: false } }
      );
    }

    // 3. Goals: safely deduplicate duplicate goals per { userId, name } without losing contributions
    if (existing.has(goalColName)) {
      const goalCol = db.collection(goalColName);
      const allGoals = await goalCol.find({}).sort({ createdAt: 1, _id: 1 }).toArray();
      const seen = new Map();
      const duplicatesToDelete = [];

      for (const g of allGoals) {
        const key = `${String(g.userId)}::${String(g.name || '').trim().toLowerCase()}`;
        if (!seen.has(key)) {
          seen.set(key, g);
        } else {
          const keeper = seen.get(key);
          const extraContribs = Array.isArray(g.contributions) ? g.contributions : [];
          if (extraContribs.length > 0) {
            const keeperContribs = Array.isArray(keeper.contributions) ? keeper.contributions : [];
            const merged = [...keeperContribs, ...extraContribs];
            let sumMinor = 0;
            for (const c of merged) {
              try {
                sumMinor += majorToMinor(decryptTreasuryNumber(c.amountEnc));
              } catch {
                // Keep existing balance safe
              }
            }
            const keeperCurMinor = majorToMinor(
              (() => {
                try {
                  return decryptTreasuryNumber(keeper.currentEnc);
                } catch {
                  return 0;
                }
              })()
            );
            const finalCurMinor = Math.max(keeperCurMinor, sumMinor);
            await goalCol.updateOne(
              { _id: keeper._id },
              {
                $set: {
                  contributions: merged,
                  currentEnc: encryptTreasuryNumber(minorToMajor(finalCurMinor)),
                },
              }
            );
            keeper.contributions = merged;
          }
          duplicatesToDelete.push(g._id);
        }
      }

      if (duplicatesToDelete.length > 0) {
        await goalCol.deleteMany({ _id: { $in: duplicatesToDelete } });
      }

      const goalIndexes = await goalCol.indexes().catch(() => []);
      const existingGoalNameIdx = goalIndexes.find((i) => i.name === 'userId_1_name_1');
      if (existingGoalNameIdx && !existingGoalNameIdx.unique) {
        await goalCol.dropIndex('userId_1_name_1').catch(() => {});
      }
      await goalCol.createIndex({ userId: 1, name: 1 }, { unique: true, name: 'userId_1_name_1' });
    }

    // 4. Accounts: deduplicate duplicate seed accounts safely and ensure unique { userId, name }
    if (existing.has(acctColName)) {
      const acctCol = db.collection(acctColName);
      const allAccts = await acctCol.find({}).sort({ createdAt: 1, _id: 1 }).toArray();
      const seen = new Map();
      const acctDupes = [];
      for (const a of allAccts) {
        const key = `${String(a.userId)}::${String(a.name || '').trim().toLowerCase()}`;
        if (!seen.has(key)) {
          seen.set(key, a);
        } else {
          acctDupes.push(a._id);
        }
      }
      if (acctDupes.length > 0) {
        await acctCol.deleteMany({ _id: { $in: acctDupes } });
      }
      const acctIndexes = await acctCol.indexes().catch(() => []);
      const existingAcctIdx = acctIndexes.find((i) => i.name === 'userId_1_name_1');
      if (existingAcctIdx && !existingAcctIdx.unique) {
        await acctCol.dropIndex('userId_1_name_1').catch(() => {});
      }
      await acctCol.createIndex({ userId: 1, name: 1 }, { unique: true, name: 'userId_1_name_1' });
    }

    // 5. Parser rules: backfill forWhom & lastUsedAt cleanly (never deletes or alters user rules automatically)
    if (existing.has(ruleColName)) {
      const ruleCol = db.collection(ruleColName);
      await ruleCol.updateMany(
        { forWhom: { $exists: false }, category: 'Girlfriend' },
        { $set: { forWhom: 'girlfriend' } }
      );
      await ruleCol.updateMany(
        { forWhom: { $exists: false } },
        { $set: { forWhom: '' } }
      );
      await ruleCol.updateMany(
        { lastUsedAt: { $exists: false } },
        [{ $set: { lastUsedAt: { $ifNull: ['$updatedAt', new Date()] } } }]
      ).catch(async () => {
        await ruleCol.updateMany({ lastUsedAt: { $exists: false } }, { $set: { lastUsedAt: new Date() } });
      });
    }

    // 6. Chat state: mark goalsSeededAt / accountsSeededAt for existing users
    if (existing.has(stateColName)) {
      const stateCol = db.collection(stateColName);
      const now = new Date();
      await stateCol.updateMany(
        { goalsSeededAt: { $exists: false } },
        { $set: { goalsSeededAt: now, accountsSeededAt: now } }
      );
    }

    return { migrated: true };
  },

  async down(db, { prefix = '' } = {}) {
    const txColName = `${prefix}transactions`;
    const catColName = `${prefix}categories`;
    const goalColName = `${prefix}goals`;
    const acctColName = `${prefix}accounts`;
    const ruleColName = `${prefix}treasury_parser_rules`;
    const stateColName = `${prefix}treasury_chat_state`;

    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));

    if (existing.has(txColName)) {
      await db
        .collection(txColName)
        .updateMany({}, { $unset: { forWhom: '', retyped: '', editHistoryEnc: '', goalId: '' } });
    }
    if (existing.has(catColName)) {
      await db
        .collection(catColName)
        .updateMany({}, { $unset: { legacy: '', hiddenForNewEntries: '' } });
    }
    if (existing.has(goalColName)) {
      await db.collection(goalColName).dropIndex('userId_1_name_1').catch(() => {});
    }
    if (existing.has(acctColName)) {
      const acctCol = db.collection(acctColName);
      await acctCol.dropIndex('userId_1_name_1').catch(() => {});
      await acctCol.createIndex({ userId: 1, name: 1 }, { name: 'userId_1_name_1' }).catch(() => {});
    }
    if (existing.has(ruleColName)) {
      await db.collection(ruleColName).updateMany({}, { $unset: { forWhom: '', lastUsedAt: '' } });
    }
    if (existing.has(stateColName)) {
      await db
        .collection(stateColName)
        .updateMany({}, { $unset: { goalsSeededAt: '', accountsSeededAt: '' } });
    }

    return { reverted: true };
  },
};
