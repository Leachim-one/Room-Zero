import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKUPS_ROOT = path.resolve(__dirname, '../../../backups');

// Never dump password hashes or sensitive tokens into backup logs; backup files are gitignored.
const SENSITIVE_COLLECTIONS_METADATA_ONLY = new Set(['users']);

/**
 * Creates a timestamped pre-migration backup snapshot under server/backups/pre-migration-<ts>/.
 * Records collection inventory, index definitions, and documents for target collections.
 */
export async function createPreMigrationBackup({
  db = mongoose.connection.db,
  targetCollections = [],
  label = 'migration',
  includeInventory = true,
  filter = {},
} = {}) {
  if (!db) {
    throw new Error('Database connection is required before running pre-migration backup.');
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeLabel = String(label || 'migration').replace(/[^a-zA-Z0-9_-]/g, '_');
  const backupDir = path.join(BACKUPS_ROOT, `pre-migration-${stamp}-${safeLabel}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const existingCols = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existingCols.map((c) => c.name));

  const inventory = includeInventory
    ? await Promise.all(
        [...existingNames].sort().map(async (name) => {
          const col = db.collection(name);
          const [count, indexes] = await Promise.all([
            col.estimatedDocumentCount().catch(() => 0),
            col.indexes().catch(() => []),
          ]);
          return { name, count, indexCount: indexes.length };
        })
      )
    : [];

  const dumped = await Promise.all(
    targetCollections.map(async (colName) => {
      if (!existingNames.has(colName)) {
        return { collection: colName, status: 'not_present_yet', documents: 0 };
      }
      if (SENSITIVE_COLLECTIONS_METADATA_ONLY.has(colName)) {
        return { collection: colName, status: 'metadata_only', documents: 0 };
      }
      const docs = await db.collection(colName).find(filter).toArray();
      const outFile = path.join(backupDir, `${colName}.json`);
      fs.writeFileSync(outFile, JSON.stringify(docs, null, 2), 'utf8');
      return { collection: colName, status: 'backed_up', documents: docs.length };
    })
  );

  const manifest = {
    createdAt: new Date().toISOString(),
    label: safeLabel,
    databaseName: db.databaseName,
    totalCollections: includeInventory ? inventory.length : existingNames.size,
    inventory,
    dumped,
  };

  fs.writeFileSync(
    path.join(backupDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );

  return { backupDir, manifest };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  (async () => {
    try {
      await connectDB();
      const targetArgs = process.argv.slice(2).filter((a) => !a.startsWith('-'));
      const { backupDir, manifest } = await createPreMigrationBackup({
        targetCollections: targetArgs,
        label: 'manual',
      });
      console.log(
        `[Backup] Snapshot written to ${backupDir} (${manifest.totalCollections} collections inventoried).`
      );
    } finally {
      await mongoose.disconnect().catch(() => {});
    }
  })().catch((err) => {
    console.error('[Backup] Failed:', err.message);
    process.exit(1);
  });
}
