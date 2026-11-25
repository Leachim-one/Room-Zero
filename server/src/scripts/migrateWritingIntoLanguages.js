import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Word } from '../models/Word.js';
import { WritingPrompt } from '../models/WritingPrompt.js';
import { UserFeaturePreference } from '../models/UserFeaturePreference.js';
import { Attempt } from '../models/Attempt.js';
import { TrackState } from '../models/TrackState.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { INITIAL_WORDS } from '../seeds/seedWords.js';
import { INITIAL_PROMPTS } from '../seeds/seedPrompts.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_BACKUP_DIR = path.resolve(__dirname, '../../backups');

const TARGET_NARRATION_PROMPT_KEYS = INITIAL_PROMPTS.filter(
  (p) => p.category === 'daily_narration'
).map((p) => p.promptKey);

/**
 * Inspects current MongoDB state and computes the reversible migration plan.
 */
export async function planWritingMergeMigration() {
  const seedWordMap = new Map(INITIAL_WORDS.map((w) => [w.french.toLowerCase(), w]));
  const existingWords = await Word.find({
    french: { $in: Array.from(seedWordMap.keys()) },
  }).lean();
  const existingWordMap = new Map(existingWords.map((w) => [w.french.toLowerCase(), w]));

  const wordUpdates = [];
  const wordInserts = [];
  for (const [frenchKey, seedWord] of seedWordMap.entries()) {
    const cur = existingWordMap.get(frenchKey);
    if (!cur) {
      wordInserts.push({ french: frenchKey, level: seedWord.level, partOfSpeech: seedWord.partOfSpeech });
      continue;
    }
    const curAccepted = JSON.stringify((cur.acceptedForms || []).map((f) => String(f).toLowerCase()));
    const nextAccepted = JSON.stringify((seedWord.acceptedForms || []).map((f) => String(f).toLowerCase()));
    if (
      cur.partOfSpeech !== seedWord.partOfSpeech ||
      cur.gender !== seedWord.gender ||
      cur.irregularPlural !== (seedWord.irregularPlural || '') ||
      curAccepted !== nextAccepted
    ) {
      wordUpdates.push({
        french: frenchKey,
        from: {
          partOfSpeech: cur.partOfSpeech,
          gender: cur.gender,
          irregularPlural: cur.irregularPlural || '',
          acceptedForms: cur.acceptedForms || [],
        },
        to: {
          partOfSpeech: seedWord.partOfSpeech,
          gender: seedWord.gender,
          irregularPlural: seedWord.irregularPlural || '',
          acceptedForms: seedWord.acceptedForms || [],
        },
      });
    }
  }

  const narrationPrompts = INITIAL_PROMPTS.filter((p) =>
    TARGET_NARRATION_PROMPT_KEYS.includes(p.promptKey)
  );
  const existingPrompts = await WritingPrompt.find({
    promptKey: { $in: TARGET_NARRATION_PROMPT_KEYS },
  }).lean();
  const existingPromptMap = new Map(existingPrompts.map((p) => [p.promptKey, p]));

  const promptUpserts = [];
  for (const p of narrationPrompts) {
    const cur = existingPromptMap.get(p.promptKey);
    if (
      !cur ||
      cur.title !== p.title ||
      cur.promptText !== p.promptText ||
      cur.minWords !== p.minWords ||
      cur.category !== p.category ||
      cur.isActive !== true
    ) {
      promptUpserts.push({
        promptKey: p.promptKey,
        action: cur ? 'update' : 'insert',
        level: p.level,
      });
    }
  }

  const prefsWithWriting = await UserFeaturePreference.find({
    $or: [
      { disabledFeatureIds: 'writing' },
      { 'featureTimestamps.featureId': 'writing' },
    ],
  }).lean();

  const [attemptCount, trackStateCount, progressEventCount] = await Promise.all([
    Attempt.countDocuments({ track: 'french_writing' }),
    TrackState.countDocuments({ track: 'french_writing' }),
    ProgressEvent.countDocuments({ module: 'writing' }),
  ]);

  return {
    wordUpdates,
    wordInserts,
    promptUpserts,
    userFeaturePrefMigrations: prefsWithWriting.map((p) => ({
      userId: String(p.userId),
      disabledFeatureIds: p.disabledFeatureIds || [],
    })),
    preservedHistory: {
      attemptsFrenchWriting: attemptCount,
      trackStatesFrenchWriting: trackStateCount,
      progressEventsWriting: progressEventCount,
    },
  };
}

/**
 * Exports JSON backup snapshot of all documents about to be mutated, then applies updates.
 */
export async function applyWritingMergeMigration({ backupDir = DEFAULT_BACKUP_DIR } = {}) {
  const seedWordMap = new Map(INITIAL_WORDS.map((w) => [w.french.toLowerCase(), w]));
  const beforeWords = await Word.find({
    french: { $in: Array.from(seedWordMap.keys()) },
  }).lean();
  const beforePrompts = await WritingPrompt.find({
    promptKey: { $in: TARGET_NARRATION_PROMPT_KEYS },
  }).lean();
  const beforePrefs = await UserFeaturePreference.find({
    $or: [
      { disabledFeatureIds: 'writing' },
      { 'featureTimestamps.featureId': 'writing' },
    ],
  }).lean();

  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `p4_writing_merge_backup_${stamp}.json`);
  const backupPayload = {
    version: 'p4-v1',
    createdAt: new Date().toISOString(),
    targetPromptKeys: TARGET_NARRATION_PROMPT_KEYS,
    seedWordKeys: Array.from(seedWordMap.keys()),
    beforeWords,
    beforePrompts,
    beforePrefs,
  };
  fs.writeFileSync(backupPath, JSON.stringify(backupPayload, null, 2));

  // 1. Update/insert seed words (fixes bonjour POS/forms and adds daily narration verbs/nouns)
  const wordOps = INITIAL_WORDS.map((w) => ({
    updateOne: {
      filter: { french: w.french.toLowerCase() },
      update: { $set: { ...w, french: w.french.toLowerCase() } },
      upsert: true,
    },
  }));
  const wordRes = wordOps.length > 0 ? await Word.bulkWrite(wordOps) : { matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };

  // 2. Upsert "Raconte ta journée" prompts across levels 1–5
  const promptOps = INITIAL_PROMPTS.filter((p) =>
    TARGET_NARRATION_PROMPT_KEYS.includes(p.promptKey)
  ).map((p) => ({
    updateOne: {
      filter: { promptKey: p.promptKey },
      update: { $set: { ...p, isActive: true } },
      upsert: true,
    },
  }));
  const promptRes = promptOps.length > 0 ? await WritingPrompt.bulkWrite(promptOps) : { matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };

  // 3. Migrate UserFeaturePreference entries from 'writing' -> 'languages.write'
  let migratedPrefsCount = 0;
  for (const doc of beforePrefs) {
    const nextDisabled = Array.from(
      new Set(
        (doc.disabledFeatureIds || []).map((id) => (id === 'writing' ? 'languages.write' : id))
      )
    ).sort();

    const tsMap = new Map();
    for (const entry of doc.featureTimestamps || []) {
      const fid = entry?.featureId === 'writing' ? 'languages.write' : entry?.featureId;
      if (fid) tsMap.set(fid, entry.updatedAt || new Date());
    }
    const nextTimestamps = Array.from(tsMap.entries()).map(([featureId, updatedAt]) => ({
      featureId,
      updatedAt,
    }));

    await UserFeaturePreference.updateOne(
      { _id: doc._id },
      { $set: { disabledFeatureIds: nextDisabled, featureTimestamps: nextTimestamps } }
    );
    migratedPrefsCount += 1;
  }

  return {
    backupPath,
    words: {
      matched: wordRes.matchedCount || 0,
      modified: wordRes.modifiedCount || 0,
      upserted: wordRes.upsertedCount || 0,
    },
    prompts: {
      matched: promptRes.matchedCount || 0,
      modified: promptRes.modifiedCount || 0,
      upserted: promptRes.upsertedCount || 0,
    },
    migratedPrefsCount,
  };
}

/**
 * Reverses applyWritingMergeMigration() from an exported backup file.
 */
export async function rollbackWritingMergeMigration(backupPath) {
  if (!backupPath || !fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${backupPath}`);
  }
  const snapshot = JSON.parse(fs.readFileSync(backupPath, 'utf8'));

  const beforeWordMap = new Map((snapshot.beforeWords || []).map((w) => [w.french.toLowerCase(), w]));
  const insertedWordKeys = (snapshot.seedWordKeys || []).filter((k) => !beforeWordMap.has(k));
  if (insertedWordKeys.length > 0) {
    await Word.deleteMany({ french: { $in: insertedWordKeys } });
  }
  for (const w of snapshot.beforeWords || []) {
    const { _id, __v, ...rest } = w;
    await Word.updateOne({ french: w.french }, { $set: rest }, { upsert: true });
  }

  const beforePromptMap = new Map((snapshot.beforePrompts || []).map((p) => [p.promptKey, p]));
  const insertedPromptKeys = (snapshot.targetPromptKeys || []).filter(
    (k) => !beforePromptMap.has(k)
  );
  if (insertedPromptKeys.length > 0) {
    await WritingPrompt.deleteMany({ promptKey: { $in: insertedPromptKeys } });
  }
  for (const p of snapshot.beforePrompts || []) {
    const { _id, __v, ...rest } = p;
    await WritingPrompt.updateOne({ promptKey: p.promptKey }, { $set: rest }, { upsert: true });
  }

  for (const pref of snapshot.beforePrefs || []) {
    await UserFeaturePreference.updateOne(
      { _id: pref._id },
      {
        $set: {
          disabledFeatureIds: pref.disabledFeatureIds || [],
          featureTimestamps: pref.featureTimestamps || [],
        },
      }
    );
  }

  return {
    restoredFrom: backupPath,
    restoredWordsCount: (snapshot.beforeWords || []).length,
    removedInsertedWordsCount: insertedWordKeys.length,
    restoredPromptsCount: (snapshot.beforePrompts || []).length,
    removedInsertedPromptsCount: insertedPromptKeys.length,
    restoredPrefsCount: (snapshot.beforePrefs || []).length,
  };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isCli) {
  const args = process.argv.slice(2);
  const isApply = args.includes('--apply');
  const rollbackIdx = args.indexOf('--rollback');
  const rollbackFile = rollbackIdx >= 0 ? args[rollbackIdx + 1] : null;

  (async () => {
    try {
      await connectDB();
      if (rollbackFile) {
        const res = await rollbackWritingMergeMigration(path.resolve(rollbackFile));
        console.log('⏪ P4 Writing -> Languages migration rolled back:', JSON.stringify(res, null, 2));
      } else if (isApply) {
        const plan = await planWritingMergeMigration();
        console.log('📋 Pre-apply dry-run plan:', JSON.stringify(plan, null, 2));
        const res = await applyWritingMergeMigration();
        console.log('✅ P4 Writing -> Languages migration applied:', JSON.stringify(res, null, 2));
      } else {
        const plan = await planWritingMergeMigration();
        console.log('🔍 DRY RUN (no writes performed):', JSON.stringify(plan, null, 2));
      }
      await mongoose.disconnect();
      process.exit(0);
    } catch (err) {
      console.error('❌ P4 migration failed:', err.message);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    }
  })();
}
