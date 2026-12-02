import { IgboItem } from '../../models/IgboItem.js';
import { IgboProgress } from '../../models/IgboProgress.js';
import { IgboConversation } from '../../models/IgboConversation.js';
import { Attempt } from '../../models/Attempt.js';
import { ApiError } from '../../utils/ApiError.js';
import { safeRecordProgressEvent } from '../../services/progressEvents.service.js';
import { recordMissedWord } from '../../services/missedWordSrs.service.js';
import { aiGateway } from '../../services/aiGateway.service.js';
import { normalizeIgbo, stripIgboTones, buildIgboSpellingBreakdown } from '../../services/igbo.service.js';
import { normalizeIgboNFC, stripIgboDiacritics } from './igboSpeech.service.js';
import { verifyIgboTextAgainstLexicon } from './igboDictionary.service.js';
import {
  IGBO_LADDER_META,
  IGBO_CONVERSATION_SCENARIOS,
  GRADED_IGBO_L4_DIALOGUES,
  GRADED_IGBO_L5_STORIES,
  computeGradedLevelForItem,
} from './igboLadderSeed.data.js';
import { z } from 'zod';

let ladderSeedEnsured = false;

export async function ensureGradedIgboLadderSeed() {
  if (ladderSeedEnsured) return;
  try {
    // Re-map legacy seed items that had level 6/7 or ungraded lengths into L1..L3 cleanly without touching userId != null custom items
    const ungradedSeedItems = await IgboItem.find({
      source: 'seed',
      type: { $in: ['word', 'phrase', 'sentence'] },
    }).lean();

    const bulkLevelOps = [];
    for (const item of ungradedSeedItems) {
      const targetLevel = computeGradedLevelForItem(item);
      if (item.level !== targetLevel) {
        bulkLevelOps.push({
          updateOne: {
            filter: { _id: item._id },
            update: { $set: { level: targetLevel } },
          },
        });
      }
    }
    if (bulkLevelOps.length > 0) {
      await IgboItem.bulkWrite(bulkLevelOps, { ordered: false }).catch(() => {});
    }

    // Seed L4 Dialogues and L5 Stories idempotently
    for (const doc of [...GRADED_IGBO_L4_DIALOGUES, ...GRADED_IGBO_L5_STORIES]) {
      await IgboItem.updateOne(
        { source: 'seed', type: doc.type, igbo: doc.igbo },
        { $setOnInsert: doc },
        { upsert: true }
      ).catch(() => {});
    }

    ladderSeedEnsured = true;
  } catch {
    // non-fatal
  }
}

/**
 * Computes user's 5-level graded ladder state, unlock statuses, and "what's next" guide.
 */
export async function getIgboLadderProgress(userId, unlockAllOverride = false) {
  await ensureGradedIgboLadderSeed();

  const [itemCountsAgg, attempts, progressDocs] = await Promise.all([
    IgboItem.aggregate([
      { $match: { $or: [{ userId: null }, { userId }] } },
      { $group: { _id: '$level', count: { $sum: 1 } } },
    ]),
    Attempt.find({
      userId,
      track: { $in: ['igbo_drill', 'igbo_shadowing', 'igbo_listening', 'igbo_story', 'igbo_conversation'] },
      status: 'completed',
    })
      .select('track level accuracy shadowingData submittedAt')
      .lean(),
    IgboProgress.find({ userId }).select('level mastered lastRating').lean(),
  ]);

  const countMap = new Map(itemCountsAgg.map((r) => [Number(r._id), r.count]));
  const statsByLevel = new Map();
  for (let l = 1; l <= 5; l += 1) {
    statsByLevel.set(l, { passedCount: 0, totalCount: 0, accSum: 0 });
  }

  for (const att of attempts) {
    const lvl = Math.min(5, Math.max(1, Number(att.level) || 1));
    const bucket = statsByLevel.get(lvl);
    bucket.totalCount += 1;
    const acc = typeof att.accuracy === 'number' ? att.accuracy : 0;
    bucket.accSum += acc;
    if (acc >= 0.6) {
      bucket.passedCount += 1;
    }
  }

  // Count distinct practiced/mastered items in IgboProgress too if not already counted via Attempt
  for (const p of progressDocs) {
    const lvl = Math.min(5, Math.max(1, Number(p.level) || 1));
    const bucket = statsByLevel.get(lvl);
    if ((p.lastRating || 0) >= 3 || p.mastered) {
      bucket.passedCount = Math.max(bucket.passedCount, 1);
    }
  }

  const levels = [];
  let maxUnlockedLevel = 1;

  for (let i = 0; i < IGBO_LADDER_META.length; i += 1) {
    const meta = IGBO_LADDER_META[i];
    const lvl = meta.level;
    const stat = statsByLevel.get(lvl);
    const prevLvlStat = i > 0 ? statsByLevel.get(IGBO_LADDER_META[i - 1].level) : null;
    const prevDone = prevLvlStat ? prevLvlStat.passedCount : 0;
    const unlocked =
      lvl === 1 ||
      Boolean(unlockAllOverride) ||
      (prevDone >= meta.requiredCount && (i === 1 ? true : levels[i - 1]?.unlocked));

    if (unlocked) {
      maxUnlockedLevel = Math.max(maxUnlockedLevel, lvl);
    }

    const avgAccPct =
      stat.totalCount > 0 ? Math.round((stat.accSum / stat.totalCount) * 100) : null;

    levels.push({
      ...meta,
      unlocked,
      itemCount: countMap.get(lvl) || 0,
      completedCount: stat.passedCount,
      prevCompletedCount: prevDone,
      attemptsCount: stat.totalCount,
      accuracyPct: avgAccPct,
    });
  }

  const nextLocked = levels.find((l) => !l.unlocked) || null;
  const currentLevel = maxUnlockedLevel;
  const activeLevelObj = levels.find((l) => l.level === currentLevel) || levels[0];
  const prevReq = nextLocked ? nextLocked.requiredCount : 0;
  const curPrevDone = nextLocked ? levels[nextLocked.level - 2]?.completedCount || 0 : 0;

  return {
    currentLevel,
    currentLevelTitle: activeLevelObj.title,
    maxUnlockedLevel,
    levels,
    whatsNext: nextLocked
      ? {
          nextLevel: nextLocked.level,
          nextTitle: nextLocked.title,
          remainingToUnlock: Math.max(0, prevReq - curPrevDone),
          unlockRuleText: nextLocked.unlockRuleText,
          summary: `${Math.max(0, prevReq - curPrevDone)} more passed ${
            levels[nextLocked.level - 2].title.toLowerCase()
          } session(s) to unlock Level ${nextLocked.level}: ${nextLocked.title}.`,
        }
      : {
          nextLevel: null,
          nextTitle: 'All 5 Levels Unlocked',
          remainingToUnlock: 0,
          unlockRuleText: 'Maintain mastery across stories & live Igbo conversation.',
          summary: 'All 5 Igbo mastery levels are unlocked! Practice L5 Stories and Live Conversation.',
        },
  };
}

/**
 * Picks a Listening exercise item at the chosen level (excluding dialogue/story containers by expanding turns if L4/L5).
 */
export async function generateListeningPrompt({ userId, level = 1, excludeIds = [] }) {
  await ensureGradedIgboLadderSeed();
  const safeLevel = Math.min(5, Math.max(1, Number(level) || 1));

  const baseQuery = {
    $or: [{ userId: null }, { userId }],
    level: safeLevel,
    type: { $in: ['word', 'phrase', 'sentence'] },
  };
  if (Array.isArray(excludeIds) && excludeIds.length > 0) {
    baseQuery._id = { $nin: excludeIds };
  }

  let items = await IgboItem.find(baseQuery).lean();
  if (items.length === 0) {
    // For Level 4/5 pull individual dialogue turns or story sentences so audio dictation works at all levels!
    const richDocs = await IgboItem.find({
      $or: [{ userId: null }, { userId }],
      level: safeLevel,
      type: { $in: ['dialogue', 'story'] },
    }).lean();

    items = richDocs.flatMap((d) =>
      (d.dialogueTurns || []).map((t, idx) => ({
        _id: d._id,
        turnIndex: idx,
        igbo: t.igbo,
        english: t.english,
        level: safeLevel,
        type: 'sentence',
        notes: `${d.igbo} (${t.speaker || 'Line'})`,
        verified: true,
      }))
    );
  }

  if (items.length === 0) {
    items = await IgboItem.find({
      $or: [{ userId: null }, { userId }],
      type: { $in: ['word', 'phrase', 'sentence'] },
    })
      .limit(20)
      .lean();
  }

  if (items.length === 0) {
    throw ApiError.notFound('No Igbo listening items available.');
  }

  const picked = items[Math.floor(Math.random() * items.length)];
  return {
    itemId: picked._id,
    level: safeLevel,
    type: picked.type,
    igbo: normalizeIgboNFC(picked.igbo),
    english: picked.english,
    notes: picked.notes || '',
    partOfSpeech: picked.partOfSpeech || '',
    wordCount: normalizeIgboNFC(picked.igbo).split(/\s+/).filter(Boolean).length,
    verified: Boolean(picked.verified),
  };
}

/**
 * Evaluates Listening dictation:
 * - Exact diacritics & tones match -> exact
 * - Base letters match without diacritics -> accepted with specific missing diacritic/tone feedback!
 * - Records Attempt + ProgressEvent + missed words in SRS.
 */
export async function evaluateListeningSubmission({
  userId,
  itemId,
  expectedIgbo,
  english = '',
  submittedText = '',
  usedHint = false,
  revealedAnswer = false,
  level = 1,
  durationSec = 15,
  userTz = 'Africa/Lagos',
}) {
  const expected = normalizeIgboNFC(expectedIgbo || '');
  const submitted = normalizeIgboNFC(submittedText || '');
  if (!expected) {
    throw ApiError.badRequest('expectedIgbo is required');
  }

  const cleanSub = normalizeIgbo(submitted).toLowerCase();
  const cleanExp = normalizeIgbo(expected).toLowerCase();
  const baseSub = stripIgboTones(cleanSub).replace(/[.,?!]/g, '').trim();
  const baseExp = stripIgboTones(cleanExp).replace(/[.,?!]/g, '').trim();

  // Detect missing sub-dots or tone marks explicitly
  const expectedSubDots = Array.from(new Set(expected.match(/[ịọụṅỊỌỤṄ]/g) || []));
  const submittedSubDots = new Set(submitted.match(/[ịọụṅỊỌỤṄ]/g) || []);
  const missingSubDots = expectedSubDots.filter(
    (ch) => !submittedSubDots.has(ch) && !submittedSubDots.has(ch.toLowerCase()) && !submittedSubDots.has(ch.toUpperCase())
  );

  let isCorrect = false;
  let exactDiacritics = false;
  let tonesOrDotsMissing = false;
  let score = 0;
  let feedback = '';

  if (revealedAnswer) {
    isCorrect = false;
    score = 0;
    feedback = `Answer revealed: "${expected}". Try listening once more at 0.75x slow speed before moving on.`;
  } else if (!baseSub) {
    isCorrect = false;
    score = 0;
    feedback = `No answer submitted. The phrase was "${expected}".`;
  } else if (cleanSub.replace(/[.,?!]/g, '') === cleanExp.replace(/[.,?!]/g, '')) {
    isCorrect = true;
    exactDiacritics = true;
    score = usedHint ? 85 : 100;
    feedback = usedHint
      ? 'Exact Igbo spelling and tone marks! (English hint used)'
      : 'Flawless listening! Exact Igbo spelling, sub-dots, and tone marks.';
  } else if (baseSub === baseExp) {
    isCorrect = true;
    tonesOrDotsMissing = true;
    score = usedHint ? 75 : 85;
    const detail =
      missingSubDots.length > 0
        ? `Notice the dotted letters (${missingSubDots.join(', ')}) and tone marks in "${expected}".`
        : `Notice the tone accents in "${expected}".`;
    feedback = `Correct words heard! Diacritics differed slightly — ${detail}`;
  } else {
    isCorrect = false;
    score = 20;
    feedback = `You typed "${submitted}", expected "${expected}" ("${english}"). Replay slow (0.75x) and notice each syllable.`;
  }

  const safeLevel = Math.min(5, Math.max(1, Number(level) || 1));
  const cleanDur = Math.max(3, Math.min(600, Number(durationSec) || 15));

  const attempt = await Attempt.create({
    userId,
    track: 'igbo_listening',
    level: safeLevel,
    timeScale: 1.0,
    questions: [
      {
        id: String(itemId || 'listen'),
        prompt: expected,
        expectedAnswer: expected,
        submittedAnswer: revealedAnswer ? '[revealed]' : submitted,
        isCorrect,
        clientElapsedMs: cleanDur * 1000,
        questionTimeLimitMs: 60000,
      },
    ],
    accuracy: score / 100,
    serverElapsedMs: cleanDur * 1000,
    submittedAt: new Date(),
    status: 'completed',
  });

  await safeRecordProgressEvent(
    userId,
    {
      module: 'igbo',
      page: '/languages',
      kind: 'session_completed',
      durationSec: cleanDur,
      passed: isCorrect,
      score,
      metrics: {
        accuracy: score / 100,
        usedHint,
        revealedAnswer,
        tonesOrDotsMissing,
      },
      meta: {
        mode: 'listening',
        level: safeLevel,
        igbo: expected,
      },
      dedupeKey: `igbo_listen:${attempt._id}`,
    },
    userTz
  );

  if (!isCorrect || tonesOrDotsMissing) {
    await recordMissedWord({
      userId,
      language: 'igbo',
      word: expected,
      translation: english,
      meaning: english,
      spellingBreakdown: buildIgboSpellingBreakdown(expected),
      submittedAnswer: submitted,
      errorType: tonesOrDotsMissing ? 'tones_missing' : 'listening',
      source: 'igbo_listening',
      enrichOnline: false,
    }).catch(() => {});
  }

  return {
    isCorrect,
    exactDiacritics,
    tonesOrDotsMissing,
    usedHint: Boolean(usedHint),
    revealedAnswer: Boolean(revealedAnswer),
    score,
    expectedIgbo: expected,
    english,
    submittedText: submitted,
    missingSubDots,
    feedback,
  };
}

/**
 * Grades a Level 4 Dialogue or Level 5 Story comprehension quiz.
 */
export async function gradeIgboStoryOrDialogue({
  userId,
  itemId,
  answers = {},
  durationSec = 45,
  userTz = 'Africa/Lagos',
}) {
  const item = await IgboItem.findOne({
    _id: itemId,
    $or: [{ userId: null }, { userId }],
  }).lean();
  if (!item) {
    throw ApiError.notFound('Igbo dialogue or story not found.');
  }

  const questions = item.comprehensionQuestions || [];
  let correctCount = 0;
  const gradedQuestions = questions.map((q) => {
    const selected = answers[q.id] !== undefined ? Number(answers[q.id]) : null;
    const isCorrect = selected !== null && selected === Number(q.correctIndex);
    if (isCorrect) correctCount += 1;
    return {
      id: q.id,
      question: q.question,
      selectedIndex: selected,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const total = questions.length;
  const accuracy = total > 0 ? correctCount / total : 1;
  const passed = accuracy >= 0.6;
  const cleanDur = Math.max(5, Math.min(1200, Number(durationSec) || 45));

  const attempt = await Attempt.create({
    userId,
    track: 'igbo_story',
    level: Number(item.level) || 5,
    timeScale: 1.0,
    questions: gradedQuestions.map((g) => ({
      id: g.id,
      prompt: g.question,
      expectedAnswer: g.correctIndex,
      submittedAnswer: g.selectedIndex,
      isCorrect: g.isCorrect,
      clientElapsedMs: cleanDur * 1000,
      questionTimeLimitMs: 120000,
    })),
    accuracy: Number(accuracy.toFixed(4)),
    serverElapsedMs: cleanDur * 1000,
    submittedAt: new Date(),
    status: 'completed',
  });

  await safeRecordProgressEvent(
    userId,
    {
      module: 'igbo',
      page: '/languages',
      kind: 'session_completed',
      durationSec: cleanDur,
      passed,
      score: Math.round(accuracy * 100),
      metrics: {
        correctCount,
        totalQuestions: total,
        accuracy: Number(accuracy.toFixed(4)),
      },
      meta: {
        mode: item.type,
        title: item.igbo,
        level: item.level,
      },
      dedupeKey: `igbo_story:${attempt._id}`,
    },
    userTz
  );

  return {
    itemId: item._id,
    title: item.igbo,
    level: item.level,
    type: item.type,
    correctCount,
    totalQuestions: total,
    accuracyPct: Math.round(accuracy * 100),
    passed,
    gradedQuestions,
  };
}

// ---------- Live Igbo Conversation Engine ----------

const aiConversationTurnSchema = z.object({
  replyIgbo: z.string().min(2),
  replyEnglish: z.string().min(2),
  userCorrection: z.string().default(''),
  struggledWords: z
    .array(
      z.object({
        igbo: z.string().min(1),
        english: z.string().min(1),
        reason: z.string().default('Review word/tone'),
      })
    )
    .default([]),
});

function buildDeterministicConversationReply({ scenario = 'greetings', level = 2, userText = '' }) {
  const s = stripIgboDiacritics(userText);
  const byScenario = {
    greetings: [
      {
        igbo: 'Ndēwō! Òbí dị̀ m̀ ụtọ́ ị́nụ́ ólú gị́. Kèdụ̀ ńdị́ ụ́lọ̀ gị́?',
        english: 'Hello! I am happy to hear from you. How is your family?',
      },
      {
        igbo: 'Ọ́ dị̀ mmá ǹkè úkwú! Gịnị́ kà ị́ nà-èmé tàá?',
        english: 'Very good! What are you doing today?',
      },
    ],
    market: [
      {
        igbo: 'Ọ́ dị̀ mmá! Ányị́ nwèrè jí ọ́hụ́rụ́, ósè, nà m̀kpụ́rụ́ ósísí. Égō òlé kà ị́ jì?',
        english: 'Okay! We have fresh yam, pepper, and fruit. How much money do you have?',
      },
      {
        igbo: 'Í mèèlà! Bíkó wèrè íhé ị́ zụ̀rụ̀, jèé ǹkè ọ́má.',
        english: 'Thank you! Please take what you bought and go well.',
      },
    ],
    family: [
      {
        igbo: 'Ńnē m̀ nà ńnà m̀ dị̀ mmā, í mèèlà! Gịnị́ bụ́ áhà ńwánné gị́?',
        english: 'My mother and father are well, thank you! What is your sibling’s name?',
      },
    ],
    food: [
      {
        igbo: 'Òfè ègúsì tọ̀rọ̀ ụtọ́ ǹkè úkwú! Ị́ chọ̀rọ̀ íkó mmírī óyí?',
        english: 'Egusi soup is very tasty! Do you want a cup of cool water?',
      },
    ],
    travel: [
      {
        igbo: 'Gáá n’íhú rùó ámá úkwú, tụ̀ghárị́á n’àkà ǹrí. Jèé ǹkè ọ́má!',
        english: 'Go straight to the main junction and turn right. Travel safely!',
      },
    ],
  };

  const pool = byScenario[scenario] || byScenario.greetings;
  const pick = s.includes('mma') || s.includes('daalu') ? pool[pool.length - 1] : pool[0];
  return {
    replyIgbo: level <= 1 ? 'Ndēwō! Dāalụ́.' : pick.igbo,
    replyEnglish: level <= 1 ? 'Hello! Thank you.' : pick.english,
    userCorrection:
      s.length > 0 && !/[ịọụṅáàéèíìóòúù]/i.test(userText)
        ? 'Tip: Try adding Igbo sub-dots (ị, ọ, ụ) or tone marks where you can.'
        : '',
    struggledWords: [],
  };
}

export async function createOrStartConversation({ userId, scenario = 'greetings', level = 2 }) {
  const cleanScenario = IGBO_CONVERSATION_SCENARIOS.some((s) => s.id === scenario) ? scenario : 'greetings';
  const scenarioMeta = IGBO_CONVERSATION_SCENARIOS.find((s) => s.id === cleanScenario);
  const safeLevel = Math.min(5, Math.max(1, Number(level) || 2));
  const check = await verifyIgboTextAgainstLexicon(scenarioMeta.starterIgbo);

  const thread = await IgboConversation.create({
    userId,
    scenario: cleanScenario,
    level: safeLevel,
    title: `${scenarioMeta.label} (L${safeLevel})`,
    messages: [
      {
        role: 'assistant',
        igboText: scenarioMeta.starterIgbo,
        englishMeaning: scenarioMeta.starterEnglish,
        inputMode: 'system',
        dictionaryCheck: check,
      },
    ],
  });

  return thread.toObject();
}

export async function sendConversationTurn({
  userId,
  conversationId,
  userText = '',
  inputMode = 'text',
  transcriptRaw = '',
  level = null,
}) {
  const thread = await IgboConversation.findOne({ _id: conversationId, userId });
  if (!thread) {
    throw ApiError.notFound('Igbo conversation not found.');
  }

  const cleanUserText = normalizeIgboNFC(userText);
  if (!cleanUserText) {
    throw ApiError.badRequest('Message text is required.');
  }

  const effectiveLevel = Math.min(5, Math.max(1, Number(level || thread.level || 2)));
  const scenarioMeta =
    IGBO_CONVERSATION_SCENARIOS.find((s) => s.id === thread.scenario) || IGBO_CONVERSATION_SCENARIOS[0];

  const recentHistory = thread.messages
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${m.igboText} (${m.englishMeaning || ''})`)
    .join('\n');

  let aiTurn = null;
  try {
    const levelGuidance =
      effectiveLevel === 1
        ? 'Use 3-5 very simple Level 1 Igbo words only.'
        : effectiveLevel === 2
        ? 'Use short 4-8 word simple phrases.'
        : effectiveLevel === 3
        ? 'Use clear everyday sentences.'
        : 'Use natural multi-clause conversational Igbo.';

    aiTurn = await aiGateway.chatJson({
      systemPrompt:
        'You are a patient Standard Igbo conversation partner. Stay strictly on the chosen scenario topic, write Standard Igbo WITH tone marks and sub-dots (ị, ọ, ụ, ṅ), gently correct any learner Igbo mistakes in English/Igbo, list 0-3 struggledWords worth saving to vocab, and return strict JSON.',
      userPrompt: `Scenario: ${scenarioMeta.label}. Level: ${effectiveLevel}/5 (${levelGuidance}).
Recent chat:
${recentHistory}

Learner just wrote (${inputMode}): "${cleanUserText}"

Return JSON: {"replyIgbo":"...","replyEnglish":"...","userCorrection":"gentle short note or empty string if natural","struggledWords":[{"igbo":"tone-marked word","english":"meaning","reason":"short reason"}]}.`,
      schema: aiConversationTurnSchema,
      timeoutMs: 11000,
    });
  } catch {
    aiTurn = null;
  }

  if (!aiTurn || !aiTurn.replyIgbo) {
    aiTurn = buildDeterministicConversationReply({
      scenario: thread.scenario,
      level: effectiveLevel,
      userText: cleanUserText,
    });
  }

  const cleanReplyIgbo = normalizeIgboNFC(aiTurn.replyIgbo);
  const dictCheck = await verifyIgboTextAgainstLexicon(cleanReplyIgbo);

  const userTurn = {
    role: 'user',
    igboText: cleanUserText,
    englishMeaning: '',
    inputMode: inputMode === 'voice' ? 'voice' : 'text',
    transcriptRaw: transcriptRaw || (inputMode === 'voice' ? cleanUserText : ''),
    correction: aiTurn.userCorrection || '',
    struggledWords: (aiTurn.struggledWords || []).slice(0, 3),
    createdAt: new Date(),
  };

  const assistantTurn = {
    role: 'assistant',
    igboText: cleanReplyIgbo,
    englishMeaning: aiTurn.replyEnglish || '',
    inputMode: 'system',
    dictionaryCheck: dictCheck,
    flaggedBadReply: false,
    createdAt: new Date(),
  };

  thread.level = effectiveLevel;
  thread.messages.push(userTurn, assistantTurn);
  await thread.save();

  await safeRecordProgressEvent(userId, {
    module: 'igbo',
    page: '/languages',
    kind: 'attempt',
    durationSec: 20,
    passed: true,
    score: 100,
    metrics: { scenario: thread.scenario, inputMode },
    meta: { mode: 'conversation', level: effectiveLevel },
  });

  return {
    conversation: thread.toObject(),
    userTurn,
    assistantTurn,
  };
}

export async function flagBadConversationReply({ userId, conversationId, messageIndex, reason = '' }) {
  const thread = await IgboConversation.findOne({ _id: conversationId, userId });
  if (!thread) {
    throw ApiError.notFound('Igbo conversation not found.');
  }
  const idx = Number(messageIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= thread.messages.length) {
    throw ApiError.badRequest('Valid messageIndex is required.');
  }
  thread.messages[idx].flaggedBadReply = true;
  thread.messages[idx].flagReason = String(reason || 'User flagged AI Igbo reply as unnatural or inaccurate').slice(0, 300);
  await thread.save();
  return thread.toObject();
}
