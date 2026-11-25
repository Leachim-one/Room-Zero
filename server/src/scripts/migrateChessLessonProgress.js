import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { ChessProfile } from '../models/ChessProfile.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const BACKUP_DIR = path.join(SERVER_ROOT, 'backups');

function computeMigratedEntry(entry, lessonId, completedSet, masteredSet) {
  const prev = entry || {};
  const isCompleted = Boolean(prev.boardSolved || completedSet.has(lessonId));
  const isMastered = Boolean(prev.mastered || (prev.boardSolved && prev.quizPassed) || masteredSet.has(lessonId));
  const targetChallenges = isMastered ? Math.max(2, Number(prev.challengesCompleted || 0)) : isCompleted ? Math.max(1, Number(prev.challengesCompleted || 0)) : Number(prev.challengesCompleted || 0);
  const targetPoints = isMastered ? Math.max(2, Number(prev.masteryPoints || 0)) : isCompleted ? Math.max(1, Number(prev.masteryPoints || 0)) : Number(prev.masteryPoints || 0);

  return {
    boardSolved: isCompleted,
    quizPassed: Boolean(prev.quizPassed || isMastered),
    mastered: isMastered,
    attempts: Number(prev.attempts || (isCompleted ? 1 : 0)),
    challengesCompleted: targetChallenges,
    masteryPoints: targetPoints,
    bestEfficiency: Number(prev.bestEfficiency || (isMastered ? 100 : isCompleted ? 80 : 0)),
    hintsUsedTotal: Number(prev.hintsUsedTotal || 0),
    lastPlayedAt: prev.lastPlayedAt || (isCompleted || isMastered ? new Date() : null),
    completedVariants: Array.isArray(prev.completedVariants) ? prev.completedVariants : [],
  };
}

async function runDryRun() {
  const profiles = await ChessProfile.find({}).lean();
  let changedProfiles = 0;
  let updatedLessons = 0;

  for (const p of profiles) {
    const completedSet = new Set(p.completedLessons || []);
    const masteredSet = new Set(p.masteredLessons || []);
    const existingMap = p.lessonProgress || {};
    const allIds = new Set([...Object.keys(existingMap), ...completedSet, ...masteredSet]);

    let profileChanges = 0;
    for (const lid of allIds) {
      const cur = existingMap[lid];
      const next = computeMigratedEntry(cur, lid, completedSet, masteredSet);
      if (
        !cur ||
        cur.masteryPoints !== next.masteryPoints ||
        cur.challengesCompleted !== next.challengesCompleted ||
        cur.mastered !== next.mastered ||
        cur.boardSolved !== next.boardSolved
      ) {
        profileChanges += 1;
        updatedLessons += 1;
      }
    }

    if (profileChanges > 0) {
      changedProfiles += 1;
      console.log(`[DRY-RUN] user=${p.userId} would update ${profileChanges} lessonProgress entries`);
    }
  }

  console.log(`[DRY-RUN] Summary: ${profiles.length} total ChessProfiles, ${changedProfiles} profiles to migrate, ${updatedLessons} lesson entries.`);
}

async function runApply() {
  const profiles = await ChessProfile.find({});
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(BACKUP_DIR, `p5_chess_lessons_backup_${stamp}.json`);

  const snapshot = profiles.map((p) => ({
    _id: String(p._id),
    userId: String(p.userId),
    completedLessons: p.completedLessons,
    masteredLessons: p.masteredLessons,
    lessonProgress: p.lessonProgress ? Object.fromEntries(p.lessonProgress.entries()) : {},
  }));
  fs.writeFileSync(backupPath, JSON.stringify({ createdAt: new Date().toISOString(), count: snapshot.length, profiles: snapshot }, null, 2));
  console.log(`[BACKUP] Exported ${snapshot.length} ChessProfiles -> ${backupPath}`);

  let updatedProfiles = 0;
  for (const p of profiles) {
    const completedSet = new Set(p.completedLessons || []);
    const masteredSet = new Set(p.masteredLessons || []);
    const map = p.lessonProgress || new Map();
    const allIds = new Set([...Array.from(map.keys()), ...completedSet, ...masteredSet]);

    let dirty = false;
    for (const lid of allIds) {
      const prev = map.get(lid);
      const next = computeMigratedEntry(prev ? (typeof prev.toObject === 'function' ? prev.toObject() : prev) : null, lid, completedSet, masteredSet);
      if (
        !prev ||
        prev.masteryPoints !== next.masteryPoints ||
        prev.challengesCompleted !== next.challengesCompleted ||
        prev.mastered !== next.mastered ||
        prev.boardSolved !== next.boardSolved
      ) {
        map.set(lid, next);
        if (next.boardSolved) completedSet.add(lid);
        if (next.mastered) masteredSet.add(lid);
        dirty = true;
      }
    }

    if (dirty) {
      p.lessonProgress = map;
      p.completedLessons = Array.from(completedSet);
      p.masteredLessons = Array.from(masteredSet);
      await p.save();
      updatedProfiles += 1;
    }
  }

  console.log(`[APPLY] Migrated ${updatedProfiles} ChessProfiles. Backup saved at ${backupPath}`);
}

async function runRollback(backupFile) {
  if (!backupFile || !fs.existsSync(backupFile)) {
    throw new Error(`Backup file not found: ${backupFile}`);
  }
  const payload = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  let restored = 0;
  for (const rec of payload.profiles || []) {
    await ChessProfile.updateOne(
      { _id: rec._id },
      {
        $set: {
          completedLessons: rec.completedLessons || [],
          masteredLessons: rec.masteredLessons || [],
          lessonProgress: rec.lessonProgress || {},
        },
      }
    );
    restored += 1;
  }
  console.log(`[ROLLBACK] Restored ${restored} ChessProfiles from ${backupFile}`);
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args.includes('--apply') ? 'apply' : args.includes('--rollback') ? 'rollback' : 'dry-run';
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('Missing MONGO_URI in server/.env');
  }

  await mongoose.connect(mongoUri);
  try {
    if (mode === 'apply') {
      await runApply();
    } else if (mode === 'rollback') {
      const idx = args.indexOf('--rollback');
      await runRollback(args[idx + 1]);
    } else {
      await runDryRun();
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('migrateChessLessonProgress failed:', err);
  process.exit(1);
});
