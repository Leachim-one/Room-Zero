import crypto from 'node:crypto';
import { z } from 'zod';
import { IgboStudioVocab } from './IgboStudioVocab.model.js';
import { IgboShadowSentence } from './IgboShadowSentence.model.js';
import { IgboShadowHistory } from './IgboShadowHistory.model.js';
import {
  IGBO_PACKS,
  CURATED_IGBO_VOCAB,
  CURATED_IGBO_SHADOW_SENTENCES,
} from './igboSeedBank.data.js';
import { getVoiceProviderStatus } from './igboVoiceProvider.service.js';
import { aiGateway } from '../../services/aiGateway.service.js';

let seededOnce = false;

export function normalizeIgboText(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,!?;:'"’“”()\-—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeIgbo(text) {
  const norm = normalizeIgboText(text);
  if (!norm) return [];
  return [...new Set(norm.split(' ').filter((w) => w.length > 0))];
}

export function computeIgboFingerprint(text) {
  const norm = normalizeIgboText(text);
  return crypto.createHash('sha256').update(norm).digest('hex');
}

export function jaccardSimilarity(tokensA = [], tokensB = []) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export async function ensureSeededIgboBank() {
  if (seededOnce) return;
  const vocabCount = await IgboStudioVocab.countDocuments({ userId: null });
  if (vocabCount < CURATED_IGBO_VOCAB.length) {
    const ops = CURATED_IGBO_VOCAB.map((item) => {
      const fingerprint = computeIgboFingerprint(`${item.igbo}|${item.english}`);
      return {
        updateOne: {
          filter: { userId: null, fingerprint },
          update: {
            $setOnInsert: {
              userId: null,
              ...item,
              fingerprint,
            },
          },
          upsert: true,
        },
      };
    });
    if (ops.length) {
      await IgboStudioVocab.bulkWrite(ops, { ordered: false }).catch(() => {});
    }
  }

  const shadowCount = await IgboShadowSentence.countDocuments({ userId: null });
  if (shadowCount < CURATED_IGBO_SHADOW_SENTENCES.length) {
    const ops = CURATED_IGBO_SHADOW_SENTENCES.map((s) => {
      const fingerprint = computeIgboFingerprint(s.igbo);
      return {
        updateOne: {
          filter: { userId: null, fingerprint },
          update: {
            $setOnInsert: {
              userId: null,
              igbo: s.igbo,
              english: s.english,
              pack: s.pack,
              level: s.level,
              fingerprint,
              tokens: tokenizeIgbo(s.igbo),
              reviewStatus: 'curated',
              source: 'seed',
            },
          },
          upsert: true,
        },
      };
    });
    if (ops.length) {
      await IgboShadowSentence.bulkWrite(ops, { ordered: false }).catch(() => {});
    }
  }
  seededOnce = true;
}

function getDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export async function getIgboStudioOverview(userId) {
  await ensureSeededIgboBank();

  const scopeFilter = { $or: [{ userId: null }, { userId }] };
  const [packAgg, totalShadow, unverifiedVocab, unverifiedShadow, seenHistory] = await Promise.all([
    IgboStudioVocab.aggregate([
      { $match: scopeFilter },
      { $group: { _id: '$pack', count: { $sum: 1 } } },
    ]),
    IgboShadowSentence.countDocuments(scopeFilter),
    IgboStudioVocab.countDocuments({ ...scopeFilter, reviewStatus: 'needs_native_review' }),
    IgboShadowSentence.countDocuments({ ...scopeFilter, reviewStatus: 'needs_native_review' }),
    IgboShadowHistory.find({ userId }).sort({ practicedAt: -1 }).limit(365).lean(),
  ]);

  const packCountMap = new Map(packAgg.map((p) => [p._id, p.count]));
  const packs = IGBO_PACKS.map((p) => ({
    ...p,
    count: packCountMap.get(p.id) || 0,
  }));
  const totalVocab = packs.reduce((sum, p) => sum + p.count, 0);

  const todayKey = getDateKey();
  const todayCount = seenHistory.filter((h) => h.streakDateKey === todayKey).length;
  const uniqueDays = [...new Set(seenHistory.map((h) => h.streakDateKey))].sort().reverse();
  let streakDays = 0;
  let cursor = new Date();
  for (let i = 0; i < 365; i += 1) {
    const key = getDateKey(cursor);
    if (uniqueDays.includes(key)) {
      streakDays += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    } else if (i === 0) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    } else {
      break;
    }
  }

  return {
    packs,
    totalVocab,
    totalShadow,
    seenShadowCount: seenHistory.length,
    unverifiedCount: unverifiedVocab + unverifiedShadow,
    dailyGoal: {
      target: 10,
      completedToday: todayCount,
      streakDays,
    },
    voiceProvider: getVoiceProviderStatus(),
  };
}

export async function listIgboVocab(userId, { pack = null, reviewStatus = null, search = '', dueOnly = false, limit = 100 } = {}) {
  await ensureSeededIgboBank();
  const query = { $or: [{ userId: null }, { userId }] };
  if (pack && pack !== 'all') query.pack = pack;
  if (reviewStatus && reviewStatus !== 'all') query.reviewStatus = reviewStatus;
  if (dueOnly) {
    query.$and = [
      {
        $or: [
          { 'srs.nextReviewAt': null },
          { 'srs.nextReviewAt': { $lte: new Date() } },
        ],
      },
    ];
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$and = [
      ...(query.$and || []),
      { $or: [{ igbo: regex }, { english: regex }, { exampleIgbo: regex }] },
    ];
  }

  return IgboStudioVocab.find(query).sort({ pack: 1, difficulty: 1, createdAt: 1 }).limit(Math.min(350, Number(limit) || 100)).lean();
}

export async function rateIgboVocabSrs(userId, vocabId, rating) {
  const safeRating = Math.max(1, Math.min(5, Number(rating) || 3));
  const item = await IgboStudioVocab.findOne({
    _id: vocabId,
    $or: [{ userId: null }, { userId }],
  }).lean();
  if (!item) return null;

  // Store SRS state per-user via MissedWord instead of mutating shared seed docs (userId: null)
  const { recordMissedWord, reviewMissedWord } = await import('../../services/missedWordSrs.service.js');
  const { buildIgboSpellingBreakdown } = await import('../../services/igbo.service.js');
  const card = await recordMissedWord({
    userId,
    language: 'igbo',
    word: item.igbo,
    translation: item.english,
    meaning: item.english,
    exampleSentence: item.exampleIgbo ? `${item.exampleIgbo}${item.exampleEnglish ? ` — ${item.exampleEnglish}` : ''}` : '',
    spellingBreakdown: buildIgboSpellingBreakdown(item.igbo),
    errorType: 'studio_vocab',
    source: 'igbo_studio_pack',
    enrichOnline: false,
  });

  const reviewed = card
    ? await reviewMissedWord({
        userId,
        missedWordId: card._id,
        passed: safeRating >= 3,
        quality: safeRating,
      })
    : null;

  return {
    ...item,
    srs: reviewed
      ? {
          intervalDays: reviewed.intervalDays,
          easeFactor: reviewed.easeFactor,
          repetitions: reviewed.repetitions,
          nextReviewAt: reviewed.nextReviewAt,
          lastRatedAt: reviewed.lastReviewedAt,
        }
      : item.srs,
  };
}

const batchSentenceSchema = z.object({
  sentences: z
    .array(
      z.object({
        igbo: z.string().min(4),
        english: z.string().min(4),
      })
    )
    .min(1),
});

/**
 * Deterministic recombination fallback when Groq is offline/unavailable:
 * Combines verified curated Igbo vocabulary & framing templates into new, never-seen practice sentences
 * and marks EVERY generated item `needs_native_review` so the user is never misled.
 */
function buildDeterministicShadowFallback({ pack = 'greetings', level = 2, count = 20, existingFingerprints }) {
  const pool = CURATED_IGBO_VOCAB.filter((v) => v.pack === pack);
  const backupPool = pool.length ? pool : CURATED_IGBO_VOCAB.slice(0, 30);
  const frames = [
    (w) => ({ igbo: `Á nà m̀ àmụ́ ókwú "${w.igbo}" tàá.`, english: `I am practicing the word "${w.english}" today.` }),
    (w) => ({ igbo: `Bíkó kụ́zírí m̀ òtú é sì èkwú "${w.igbo}" ǹkè ọ́má.`, english: `Please teach me how to pronounce "${w.english}" properly.` }),
    (w) => ({ igbo: `Ányị́ hụ̀rụ̀ "${w.igbo}" n’ụ̀tụ̀tụ̀ à.`, english: `We noticed "${w.english}" this morning.` }),
    (w) => ({ igbo: `Gèé ńtị̀ n’ólú "${w.igbo}" m̀gbè ị́ nà-èkwú yá.`, english: `Listen to the tone of "${w.english}" when you say it.` }),
    (w) => ({ igbo: `Kwà ụ́bọ̀chị̀, á nà m̀ èchéta "${w.igbo}" nà ǹkọ́wá yá.`, english: `Every day, I remember "${w.english}" and its meaning.` }),
    (w) => ({ igbo: `Ọ́ dị̀ m̀kpà ị́márá "${w.igbo}" n’ásụ́sụ́ Ị̀gbò.`, english: `It is important to know "${w.english}" in Igbo.` }),
  ];

  const out = [];
  for (let fIdx = 0; fIdx < frames.length && out.length < count; fIdx += 1) {
    for (let i = 0; i < backupPool.length && out.length < count; i += 1) {
      const candidate = frames[fIdx](backupPool[i]);
      const fp = computeIgboFingerprint(candidate.igbo);
      if (!existingFingerprints.has(fp)) {
        existingFingerprints.add(fp);
        out.push({
          ...candidate,
          pack,
          level,
        });
      }
    }
  }
  return out;
}

export async function generateShadowBatch(userId, { pack = 'greetings', level = 2, count = 25 } = {}) {
  await ensureSeededIgboBank();
  const safeCount = Math.max(5, Math.min(50, Number(count) || 25));
  const safeLevel = Math.max(1, Math.min(7, Number(level) || 2));

  const existingDocs = await IgboShadowSentence.find({ $or: [{ userId: null }, { userId }] })
    .select('fingerprint tokens')
    .lean();
  const existingFingerprints = new Set(existingDocs.map((d) => d.fingerprint));
  const existingTokenLists = existingDocs.map((d) => d.tokens || []);

  let rawCandidates = [];
  let usedAi = false;

  try {
    const prompt = `Generate ${safeCount} unique Standard Igbo practice sentences for shadowing at level ${safeLevel}/7 on topic "${pack}". Use Standard Igbo orthography with sub-dots (ị, ọ, ụ, ṅ) and tone marks. Return strict JSON: {"sentences":[{"igbo":"...","english":"..."}]}. Do not repeat phrasing.`;
    const res = await aiGateway.chatJson({
      systemPrompt: 'You are an Igbo language curriculum assistant. Output strict JSON only.',
      userPrompt: prompt,
      schema: batchSentenceSchema,
      timeoutMs: 12000,
    });
    if (res?.sentences?.length) {
      rawCandidates = res.sentences.map((s) => ({
        igbo: s.igbo.trim(),
        english: s.english.trim(),
        pack,
        level: safeLevel,
      }));
      usedAi = true;
    }
  } catch {
    // Graceful fallback below
  }

  if (rawCandidates.length < safeCount) {
    const fallback = buildDeterministicShadowFallback({
      pack,
      level: safeLevel,
      count: safeCount - rawCandidates.length,
      existingFingerprints: new Set(existingFingerprints),
    });
    rawCandidates.push(...fallback);
  }

  // Exact fingerprint + Jaccard near-duplicate filter (>= 0.80 rejected)
  const accepted = [];
  const droppedDuplicates = [];
  for (const cand of rawCandidates) {
    const fp = computeIgboFingerprint(cand.igbo);
    const tokens = tokenizeIgbo(cand.igbo);
    if (existingFingerprints.has(fp)) {
      droppedDuplicates.push({ igbo: cand.igbo, reason: 'exact_fingerprint' });
      continue;
    }
    const tooSimilar = existingTokenLists.some((prevTokens) => jaccardSimilarity(tokens, prevTokens) >= 0.8);
    if (tooSimilar) {
      droppedDuplicates.push({ igbo: cand.igbo, reason: 'near_duplicate_jaccard' });
      continue;
    }
    existingFingerprints.add(fp);
    existingTokenLists.push(tokens);
    accepted.push({
      userId,
      igbo: cand.igbo,
      english: cand.english,
      pack: cand.pack || pack,
      level: cand.level || safeLevel,
      fingerprint: fp,
      tokens,
      reviewStatus: 'needs_native_review',
      source: 'ai_batch',
    });
    if (accepted.length >= safeCount) break;
  }

  let created = [];
  if (accepted.length) {
    created = await IgboShadowSentence.insertMany(accepted, { ordered: false }).catch(() => accepted);
  }

  return {
    createdCount: created.length,
    droppedDuplicatesCount: droppedDuplicates.length,
    usedAi,
    reviewStatus: 'needs_native_review',
    items: created,
  };
}

export async function getNextShadowSentence(userId, { pack = 'all', level = null } = {}) {
  await ensureSeededIgboBank();

  const seenDocs = await IgboShadowHistory.find({ userId }).select('fingerprint').lean();
  const seenFingerprints = seenDocs.map((d) => d.fingerprint);

  const query = {
    $or: [{ userId: null }, { userId }],
    fingerprint: { $nin: seenFingerprints },
    reviewStatus: { $ne: 'flagged' },
  };
  if (pack && pack !== 'all') query.pack = pack;
  if (level && Number(level) >= 1 && Number(level) <= 7) query.level = Number(level);

  let next = await IgboShadowSentence.findOne(query).sort({ reviewStatus: 1, createdAt: 1 }).lean();

  if (!next) {
    // Pool exhausted for this user -> generate a fresh deduplicated batch automatically
    const targetPack = pack && pack !== 'all' ? pack : 'greetings';
    const targetLevel = level && Number(level) >= 1 ? Number(level) : 2;
    await generateShadowBatch(userId, { pack: targetPack, level: targetLevel, count: 20 });
    next = await IgboShadowSentence.findOne(query).sort({ createdAt: -1 }).lean();
  }

  const remainingUnseen = await IgboShadowSentence.countDocuments(query);
  return {
    sentence: next || null,
    remainingUnseen,
    seenCount: seenFingerprints.length,
  };
}

export async function recordShadowAttempt(userId, { sentenceId, selfRating = 3, playbackSpeed = 1.0, pronunciationFeedback = '' }) {
  const sentence = await IgboShadowSentence.findOne({
    _id: sentenceId,
    $or: [{ userId: null }, { userId }],
  }).lean();
  if (!sentence) return null;

  const todayKey = getDateKey();
  const entry = await IgboShadowHistory.create({
    userId,
    sentenceId: sentence._id,
    fingerprint: sentence.fingerprint,
    selfRating: Math.max(1, Math.min(5, Number(selfRating) || 3)),
    playbackSpeed: Number(playbackSpeed) || 1.0,
    pronunciationFeedback: String(pronunciationFeedback || '').slice(0, 500),
    streakDateKey: todayKey,
    practicedAt: new Date(),
  });

  const todayCount = await IgboShadowHistory.countDocuments({ userId, streakDateKey: todayKey });
  let motivationTriggered = false;
  if (todayCount === 10) {
    try {
      const { dispatchMotivationTrigger } = await import('../motivation/motivation.service.js');
      if (typeof dispatchMotivationTrigger === 'function') {
        await dispatchMotivationTrigger({ userId, trigger: 'igbo_streak', module: 'igbo' });
        motivationTriggered = true;
      }
    } catch {
      // Non-fatal if motivation trigger helper differs
    }
  }

  return {
    historyEntry: entry.toObject(),
    completedToday: todayCount,
    dailyTargetReached: todayCount >= 10,
    motivationTriggered,
  };
}

export async function reportIgboMistake(userId, { itemType, itemId, note, fixedIgbo = null, fixedEnglish = null }) {
  const cleanNote = String(note || '').trim();
  if (!cleanNote && !fixedIgbo && !fixedEnglish) {
    throw new Error('Provide either a mistake note or a corrected Igbo/English text.');
  }

  if (itemType === 'vocab') {
    const doc = await IgboStudioVocab.findOne({ _id: itemId, $or: [{ userId: null }, { userId }] });
    if (!doc) return null;
    doc.mistakesCount = (doc.mistakesCount || 0) + 1;
    doc.lastMistakeNote = cleanNote;
    if (fixedIgbo && fixedIgbo.trim()) {
      doc.igbo = fixedIgbo.trim();
      doc.fingerprint = computeIgboFingerprint(`${doc.igbo}|${fixedEnglish?.trim() || doc.english}`);
      doc.reviewStatus = 'verified';
    } else {
      doc.reviewStatus = 'flagged';
    }
    if (fixedEnglish && fixedEnglish.trim()) {
      doc.english = fixedEnglish.trim();
    }
    await doc.save();
    return { itemType: 'vocab', updated: doc.toObject(), propagated: true };
  }

  const doc = await IgboShadowSentence.findOne({ _id: itemId, $or: [{ userId: null }, { userId }] });
  if (!doc) return null;
  doc.mistakeReports.push({
    note: cleanNote || 'Correction applied',
    fixedIgbo: fixedIgbo?.trim() || null,
    fixedEnglish: fixedEnglish?.trim() || null,
    reportedAt: new Date(),
  });
  if (fixedIgbo && fixedIgbo.trim()) {
    doc.igbo = fixedIgbo.trim();
    doc.fingerprint = computeIgboFingerprint(doc.igbo);
    doc.tokens = tokenizeIgbo(doc.igbo);
    doc.reviewStatus = 'verified';
  } else {
    doc.reviewStatus = 'flagged';
  }
  if (fixedEnglish && fixedEnglish.trim()) {
    doc.english = fixedEnglish.trim();
  }
  await doc.save();
  return { itemType: 'shadow', updated: doc.toObject(), propagated: true };
}
