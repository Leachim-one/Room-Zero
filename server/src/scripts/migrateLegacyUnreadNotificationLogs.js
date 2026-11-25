/**
 * Reversible migration for clearing stale legacy CsNotificationLog rows (readAt: null)
 * created by the deprecated startNotificationScheduler loop.
 *
 * Usage:
 *   node src/scripts/migrateLegacyUnreadNotificationLogs.js --dry-run
 *   node src/scripts/migrateLegacyUnreadNotificationLogs.js --apply
 *   node src/scripts/migrateLegacyUnreadNotificationLogs.js --rollback ./backups/<file>.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { CsNotificationLog } from '../models/CsNotificationLog.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKUP_DIR = path.resolve(__dirname, '../../backups');

function parseCliArgs(argv) {
  const args = argv.slice(2);
  if (args.includes('--apply')) return { mode: 'apply' };
  const rbIdx = args.indexOf('--rollback');
  if (rbIdx >= 0) {
    const target = args[rbIdx + 1];
    if (!target) {
      throw new Error('Missing backup JSON file path after --rollback');
    }
    return { mode: 'rollback', backupPath: path.resolve(process.cwd(), target) };
  }
  return { mode: 'dry-run' };
}

async function run() {
  const cli = parseCliArgs(process.argv);
  await mongoose.connect(env.MONGODB_URI);

  try {
    if (cli.mode === 'rollback') {
      if (!fs.existsSync(cli.backupPath)) {
        throw new Error(`Backup file not found: ${cli.backupPath}`);
      }
      const backup = JSON.parse(fs.readFileSync(cli.backupPath, 'utf8'));
      const ids = (backup.docs || []).map((d) => d._id).filter(Boolean);
      if (ids.length === 0) {
        console.log('Rollback: 0 document IDs in backup file.');
        return;
      }
      const res = await CsNotificationLog.updateMany(
        { _id: { $in: ids } },
        { $set: { readAt: null } }
      );
      console.log(`Rollback complete: restored readAt=null on ${res.modifiedCount} CsNotificationLog doc(s).`);
      return;
    }

    const legacyUnreadDocs = await CsNotificationLog.find({ readAt: null })
      .sort({ createdAt: -1 })
      .lean();

    console.log(`Found ${legacyUnreadDocs.length} unread CsNotificationLog doc(s) (readAt: null).`);
    for (const d of legacyUnreadDocs) {
      console.log(
        `  - _id=${d._id} userId=${d.userId} localDate=${d.localDate} triggerType=${d.triggerType} createdAt=${d.createdAt?.toISOString?.() || d.createdAt}`
      );
    }

    if (cli.mode === 'dry-run') {
      console.log('Dry run only — no database changes written.');
      return;
    }

    if (legacyUnreadDocs.length === 0) {
      console.log('Nothing to migrate.');
      return;
    }

    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `legacy_unread_notification_logs_${stamp}.json`);
    const payload = {
      exportedAt: new Date().toISOString(),
      collection: 'CsNotificationLog',
      filter: { readAt: null },
      count: legacyUnreadDocs.length,
      docs: legacyUnreadDocs,
    };
    fs.writeFileSync(backupFile, JSON.stringify(payload, null, 2));
    console.log(`Backup exported -> ${backupFile}`);

    const ids = legacyUnreadDocs.map((d) => d._id);
    const updateRes = await CsNotificationLog.updateMany(
      { _id: { $in: ids } },
      { $set: { readAt: new Date() } }
    );
    console.log(
      `Migration applied: marked ${updateRes.modifiedCount} legacy CsNotificationLog doc(s) as read.`
    );
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
