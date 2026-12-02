import path from 'node:path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import mongoose from 'mongoose';
import { IgboItem } from '../models/IgboItem.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { ReadingBook } from '../modules/reading/ReadingBook.model.js';
import { ReadingSetting } from '../modules/reading/ReadingSetting.model.js';
import { User } from '../models/User.js';
import { CURATED_IGBO_VOCAB } from '../modules/igbo-studio/igboSeedBank.data.js';
import { computeGradedLevelForItem } from '../modules/igbo-speech/igboLadderSeed.data.js';
import { ensureGradedIgboLadderSeed } from '../modules/igbo-speech/igboLearning.service.js';
import { stripIgboDiacritics, normalizeIgboNFC } from '../modules/igbo-speech/igboSpeech.service.js';
import { toLocalDateString } from '../services/progressEvents.service.js';

export async function runIgboCalendarSettingsMigration() {
  // 1. Seed & re-grade Igbo L1..L5 ladder items cleanly without touching user custom IDs or IgboProgress
  await ensureGradedIgboLadderSeed();

  // Enrich existing seed IgboItems with POS & examples where curated lexicon has a match
  const curatedMap = new Map();
  for (const row of CURATED_IGBO_VOCAB) {
    curatedMap.set(stripIgboDiacritics(row.igbo), row);
  }

  const allItems = await IgboItem.find({ type: { $in: ['word', 'phrase', 'sentence'] } }).lean();
  let enrichedCount = 0;
  let regradedCount = 0;

  for (const item of allItems) {
    const patch = {};
    if (item.source === 'seed') {
      const graded = computeGradedLevelForItem(item);
      if (item.level !== graded) {
        patch.level = graded;
        regradedCount += 1;
      }
    }
    const curatedHit = curatedMap.get(stripIgboDiacritics(item.igbo));
    if (curatedHit && !item.exampleIgbo && curatedHit.exampleIgbo) {
      patch.exampleIgbo = normalizeIgboNFC(curatedHit.exampleIgbo);
      patch.exampleEnglish = curatedHit.exampleEnglish || '';
      patch.partOfSpeech =
        item.partOfSpeech ||
        (curatedHit.pack === 'common_verbs' ? 'verb' : item.type === 'word' ? 'noun' : 'phrase');
      enrichedCount += 1;
    }
    if (Object.keys(patch).length > 0) {
      await IgboItem.updateOne({ _id: item._id }, { $set: patch });
    }
  }

  // 2. Backfill historical ReadingBook activity into Calendar ProgressEvent ('reading')
  const booksWithActivity = await ReadingBook.find({
    $or: [{ totalReadSec: { $gt: 0 } }, { progressPct: { $gt: 0 } }, { status: 'reading' }, { status: 'done' }],
  }).lean();

  const settingsDocs = await ReadingSetting.find({}).lean();
  const settingsByUser = new Map(settingsDocs.map((s) => [String(s.userId), s]));
  const users = await User.find({}).select('_id timezone').lean();
  const tzByUser = new Map(users.map((u) => [String(u._id), u.timezone || 'Africa/Lagos']));

  let backfilledReadingEvents = 0;
  for (const book of booksWithActivity) {
    const uid = String(book.userId);
    const tz = tzByUser.get(uid) || 'Africa/Lagos';
    const userSetting = settingsByUser.get(uid);
    const evtDate = book.lastOpenedAt ? new Date(book.lastOpenedAt) : new Date(book.updatedAt || Date.now());
    const localDate = toLocalDateString(evtDate, tz) || userSetting?.lastReadDateKey;
    if (!localDate) continue;

    const dedupeKey = `reading:${uid}:${localDate}:${String(book._id)}`;
    const sec = Math.max(60, Math.round(book.totalReadSec || 60));
    const mins = Math.max(1, Math.round(sec / 60));

    const res = await ProgressEvent.updateOne(
      { userId: book.userId, dedupeKey },
      {
        $setOnInsert: {
          userId: book.userId,
          module: 'reading',
          page: '/reading',
          kind: 'session_completed',
          date: evtDate,
          localDate,
          timezone: tz,
          durationSec: sec,
          passed: true,
          metrics: {
            minutesRead: mins,
            pagesRead: book.currentPage || 1,
            currentPage: book.currentPage || 1,
            totalPages: book.totalPages || 1,
            progressPct: Math.round(book.progressPct || 0),
          },
          meta: {
            bookId: String(book._id),
            bookTitle: book.title,
            author: book.author || 'Unknown Author',
            format: book.format,
            backfilled: true,
          },
          dedupeKey,
        },
      },
      { upsert: true }
    );
    if (res.upsertedCount > 0) backfilledReadingEvents += 1;
  }

  return {
    totalIgboItems: allItems.length,
    regradedCount,
    enrichedCount,
    backfilledReadingEvents,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  await mongoose.connect(process.env.MONGODB_URI);
  const summary = await runIgboCalendarSettingsMigration();
  console.log('Migration complete:', JSON.stringify(summary));
  await mongoose.disconnect();
}
