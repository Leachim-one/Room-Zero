import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../../config/db.js';
import { ModuleMigration } from './ModuleMigration.model.js';
import { createPreMigrationBackup } from './backupDb.js';
import { migration001ModulePreferences } from './001_module_preferences.migration.js';
import { migration002MotivationEngine } from './002_motivation_engine.migration.js';
import { migration003ConquestMetaAds } from './003_conquest_meta_ads.migration.js';
import { migration004TreasuryFinance } from './004_treasury_finance.migration.js';
import { migration005CardioLivePaths } from './005_cardio_live_paths.migration.js';
import { migration006IgboStudio } from './006_igbo_studio.migration.js';
import { migration007ReadingLibrary } from './007_reading_library.migration.js';
import { migration008ScentGuide } from './008_scent_guide.migration.js';
import { migration009TelegramMotivationLog } from './009_telegram_motivation_log.migration.js';
import { migration010TreasuryOverhaul } from './010_treasury_overhaul.migration.js';
import { migration011TreasuryDataCorrectness } from './011_treasury_data_correctness.migration.js';
import { migration012MobileSyncAndPush } from './012_mobile_sync_and_push.migration.js';

const __filename = fileURLToPath(import.meta.url);

export const MIGRATIONS = Object.freeze([
  migration001ModulePreferences,
  migration002MotivationEngine,
  migration003ConquestMetaAds,
  migration004TreasuryFinance,
  migration005CardioLivePaths,
  migration006IgboStudio,
  migration007ReadingLibrary,
  migration008ScentGuide,
  migration009TelegramMotivationLog,
  migration010TreasuryOverhaul,
  migration011TreasuryDataCorrectness,
  migration012MobileSyncAndPush,
]);

export async function getMigrationStatus() {
  const applied = await ModuleMigration.find({}).sort({ migrationId: 1 }).lean();
  const appliedSet = new Set(applied.map((m) => m.migrationId));
  return MIGRATIONS.map((m) => ({
    id: m.id,
    name: m.name,
    applied: appliedSet.has(m.id),
    appliedAt: applied.find((a) => a.migrationId === m.id)?.appliedAt || null,
  }));
}

export async function runMigrationsUp({ skipBackup = false, db = mongoose.connection.db } = {}) {
  const appliedDocs = await ModuleMigration.find({}).select('migrationId').lean();
  const appliedSet = new Set(appliedDocs.map((d) => d.migrationId));
  const pending = MIGRATIONS.filter((m) => !appliedSet.has(m.id));

  if (pending.length === 0) {
    return { applied: [], backupDir: null };
  }

  let backupDir = null;
  if (!skipBackup) {
    const targets = [...new Set(pending.flatMap((m) => m.targetCollections || []))];
    const backup = await createPreMigrationBackup({
      db,
      targetCollections: targets,
      label: `up_${pending[0].id}`,
    });
    backupDir = backup.backupDir;
  }

  const applied = [];
  for (const migration of pending) {
    await migration.up(db);
    await ModuleMigration.create({
      migrationId: migration.id,
      name: migration.name,
      appliedAt: new Date(),
    });
    applied.push(migration.id);
  }

  return { applied, backupDir };
}

export async function runMigrationsDown({
  steps = 1,
  targetId = null,
  skipBackup = false,
  db = mongoose.connection.db,
} = {}) {
  const appliedDocs = await ModuleMigration.find({}).sort({ migrationId: -1 }).lean();
  if (appliedDocs.length === 0) {
    return { reverted: [], backupDir: null };
  }

  const byId = new Map(MIGRATIONS.map((m) => [m.id, m]));
  const toRevert = targetId
    ? appliedDocs.filter((d) => d.migrationId === targetId)
    : appliedDocs.slice(0, Math.max(1, Number(steps) || 1));

  if (toRevert.length === 0) {
    return { reverted: [], backupDir: null };
  }

  let backupDir = null;
  if (!skipBackup) {
    const targets = [
      ...new Set(
        toRevert.flatMap((d) => byId.get(d.migrationId)?.targetCollections || [])
      ),
    ];
    const backup = await createPreMigrationBackup({
      db,
      targetCollections: targets,
      label: `down_${toRevert[0].migrationId}`,
    });
    backupDir = backup.backupDir;
  }

  const reverted = [];
  for (const doc of toRevert) {
    const migration = byId.get(doc.migrationId);
    if (!migration) continue;
    await migration.down(db);
    await ModuleMigration.deleteOne({ migrationId: doc.migrationId });
    reverted.push(doc.migrationId);
  }

  return { reverted, backupDir };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const cmd = String(process.argv[2] || 'status').toLowerCase();
  (async () => {
    try {
      await connectDB();
      if (cmd === 'up') {
        const res = await runMigrationsUp();
        console.log('[Migrations UP]', JSON.stringify(res));
      } else if (cmd === 'down') {
        const targetId = process.argv[3] || null;
        const res = await runMigrationsDown({ targetId });
        console.log('[Migrations DOWN]', JSON.stringify(res));
      } else {
        const status = await getMigrationStatus();
        console.log('[Migrations STATUS]', JSON.stringify(status, null, 2));
      }
    } finally {
      await mongoose.disconnect().catch(() => {});
    }
  })().catch((err) => {
    console.error('[Migrations] Failed:', err.message);
    process.exit(1);
  });
}
