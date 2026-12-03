import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import {
  getIgboItems,
  createIgboItem,
  updateIgboItem,
  recordShadowingAttempt,
  generateListenPickDrill,
  generateTypedIgboDrill,
  evaluateTypedIgboAnswer,
  generatePhraseBuilderDrill,
  getIgboTelemetry,
  buildIgboSpellingBreakdown,
} from '../services/igbo.service.js';
import { safeRecordProgressEvent } from '../services/progressEvents.service.js';
import { IgboItem } from '../models/IgboItem.js';
import { IgboConversation } from '../models/IgboConversation.js';
import { MissedWord } from '../models/MissedWord.js';
import { FrenchSentence } from '../models/FrenchSentence.js';
import { Word } from '../models/Word.js';
import { EnglishWord } from '../models/EnglishWord.js';
import { DictionaryWord } from '../models/DictionaryWord.js';
import { Attempt } from '../models/Attempt.js';
import { env } from '../config/env.js';
import {
  synthesizeOrResolveIgboSpeech,
  getCachedIgboAudioByKey,
  transcribeIgboSpeech,
} from '../modules/igbo-speech/igboSpeech.service.js';
import { lookupEnglishToIgbo, buildLocalIgboLexicon } from '../modules/igbo-speech/igboDictionary.service.js';
import {
  getIgboLadderProgress,
  generateListeningPrompt,
  evaluateListeningSubmission,
  gradeIgboStoryOrDialogue,
  createOrStartConversation,
  sendConversationTurn,
  flagBadConversationReply,
} from '../modules/igbo-speech/igboLearning.service.js';
import { IGBO_CONVERSATION_SCENARIOS } from '../modules/igbo-speech/igboLadderSeed.data.js';
import {
  getDynamicWords,
  lookupMeaningAndUseCase,
  buildSpellingBreakdown,
} from '../services/dictionary.service.js';
import {
  generateFrenchStoryDictation,
  evaluateFrenchStoryDictation,
} from '../services/frenchDictationGenerator.js';
import {
  recordMissedWord,
  getMissedWordsQueue,
  reviewMissedWord,
} from '../services/missedWordSrs.service.js';

/**
 * GET /api/v1/languages/igbo/items
 */
export const listItems = asyncHandler(async (req, res) => {
  const { level, type, verified, search, page, limit } = req.query;
  const result = await getIgboItems({ level, type, verified, search, userId: req.user._id, page, limit });

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * POST /api/v1/languages/igbo/items
 */
export const addItem = asyncHandler(async (req, res) => {
  const {
    igbo,
    english,
    level,
    type,
    partOfSpeech,
    exampleIgbo,
    exampleEnglish,
    alternatives,
    uncertaintyNote,
    confidence,
    pack,
    notes,
    audioUrl,
    verified,
    source,
    addToSrs,
  } = req.body;

  const item = await createIgboItem({
    igbo,
    english,
    level,
    type,
    partOfSpeech,
    exampleIgbo,
    exampleEnglish,
    alternatives,
    uncertaintyNote,
    confidence,
    pack,
    notes,
    audioUrl,
    verified: req.user.role === 'admin' ? Boolean(verified) : Boolean(verified && source === 'dictionary'),
    source: source || 'user',
    userId: req.user._id,
    addToSrs: addToSrs !== false,
  });

  res.status(201).json({
    success: true,
    message: 'Igbo item added to Vocabulary Bank',
    data: item,
  });
});

/**
 * PATCH /api/v1/languages/igbo/items/:id
 */
export const editItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updated = await updateIgboItem(id, req.body, req.user._id, req.user.role);

  res.status(200).json({
    success: true,
    message: 'Igbo item updated',
    data: updated,
  });
});

/**
 * DELETE /api/v1/languages/igbo/items/:id
 */
export const removeItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const item = await IgboItem.findById(id);

  if (!item) {
    throw ApiError.notFound('Igbo item not found');
  }

  // Allow deleting only user's own items (never shared seed items) or if admin
  if (req.user.role !== 'admin' && (!item.userId || String(item.userId) !== String(req.user._id))) {
    throw ApiError.forbidden('Cannot delete shared seed or other trainees\' Igbo items');
  }

  await IgboItem.findByIdAndDelete(id);
  // Remove matching personal vocab_bank SRS card if the user deletes their own entry
  if (item.userId) {
    await MissedWord.deleteOne({
      userId: req.user._id,
      language: 'igbo',
      normalizedWord: String(item.igbo || '').trim().toLowerCase(),
      source: 'vocab_bank',
    }).catch(() => {});
  }

  res.status(200).json({
    success: true,
    message: 'Igbo item removed',
  });
});

/**
 * GET /POST /api/v1/languages/igbo/speak
 * Synthesizes or resolves cached Igbo pronunciation audio (preserving all tone marks & sub-dots).
 */
export const speakIgboPhrase = asyncHandler(async (req, res) => {
  const rawText = req.body?.text ?? req.query?.text ?? '';
  const itemId = req.body?.itemId ?? req.query?.itemId ?? null;
  if (!String(rawText || '').trim()) {
    throw ApiError.badRequest('text parameter is required');
  }
  const result = await synthesizeOrResolveIgboSpeech({ text: rawText, itemId });
  res.status(result.ok ? 200 : 200).json({
    success: Boolean(result.ok),
    data: result,
  });
});

/**
 * GET /api/v1/languages/igbo/audio/:cacheKey
 * Streams cached Igbo pronunciation audio cleanly from server disk cache.
 */
export const streamIgboCachedAudio = asyncHandler(async (req, res) => {
  const hit = await getCachedIgboAudioByKey(req.params.cacheKey);
  if (!hit) {
    throw ApiError.notFound('Cached Igbo audio not found');
  }
  const mimeMap = {
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
  };
  res.setHeader('Content-Type', mimeMap[hit.ext] || 'audio/wav');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.sendFile(hit.filePath);
});

/**
 * GET /api/v1/languages/igbo/vocab/lookup?english=...
 */
export const lookupIgboVocab = asyncHandler(async (req, res) => {
  const q = String(req.query?.english || req.query?.q || '').trim();
  if (!q) {
    throw ApiError.badRequest('english query parameter is required');
  }
  const result = await lookupEnglishToIgbo(q);
  res.status(200).json({ success: true, data: result });
});

/**
 * GET /api/v1/languages/igbo/packs
 * Exposes curated 330 tone-marked Igbo dictionary entries directly inside Vocabulary Bank.
 */
export const listIgboCuratedPacks = asyncHandler(async (req, res) => {
  const { pack = 'all', search = '' } = req.query;
  const { entries, packs } = buildLocalIgboLexicon();
  let filtered = entries;
  if (pack && pack !== 'all') {
    filtered = filtered.filter((e) => e.pack === pack);
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    filtered = filtered.filter(
      (e) =>
        e.igbo.toLowerCase().includes(q) ||
        e.english.toLowerCase().includes(q) ||
        e.exampleIgbo.toLowerCase().includes(q)
    );
  }
  res.status(200).json({
    success: true,
    data: {
      packs,
      items: filtered,
      total: filtered.length,
    },
  });
});

/**
 * GET /api/v1/languages/igbo/ladder
 */
export const getIgboLadder = asyncHandler(async (req, res) => {
  const ladder = await getIgboLadderProgress(req.user._id, req.query?.unlockAll === '1');
  res.status(200).json({ success: true, data: ladder });
});

/**
 * GET /api/v1/languages/igbo/listening/prompt?level=1..5
 */
export const getIgboListeningPrompt = asyncHandler(async (req, res) => {
  const { level = 1, exclude = '' } = req.query;
  const excludeIds = String(exclude || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const prompt = await generateListeningPrompt({ userId: req.user._id, level, excludeIds });
  res.status(200).json({ success: true, data: prompt });
});

/**
 * POST /api/v1/languages/igbo/listening/check
 */
export const checkIgboListening = asyncHandler(async (req, res) => {
  const result = await evaluateListeningSubmission({
    userId: req.user._id,
    itemId: req.body?.itemId,
    expectedIgbo: req.body?.expectedIgbo,
    english: req.body?.english || '',
    submittedText: req.body?.submittedText || '',
    usedHint: Boolean(req.body?.usedHint),
    revealedAnswer: Boolean(req.body?.revealedAnswer),
    level: req.body?.level || 1,
    durationSec: req.body?.durationSec || 15,
    userTz: req.user?.timezone || 'Africa/Lagos',
  });
  res.status(200).json({ success: true, data: result });
});

/**
 * POST /api/v1/languages/igbo/shadowing/evaluate
 * Transcribes trainee speech with fine-tuned Igbo ASR and evaluates pronunciation (approximate).
 */
export const evaluateIgboShadowingSpeech = asyncHandler(async (req, res) => {
  if (!req.file?.buffer) {
    throw ApiError.badRequest('Recorded audio file is required');
  }
  const { targetIgbo = '', targetEnglish = '', itemId = null, level = 1 } = req.body || {};
  if (!String(targetIgbo).trim()) {
    throw ApiError.badRequest('targetIgbo is required');
  }

  const evaluation = await transcribeIgboSpeech({
    audioBuffer: req.file.buffer,
    mimeType: req.file.mimetype || 'audio/webm',
    targetIgbo,
    targetEnglish,
  });

  if (!evaluation.ok) {
    return res.status(200).json({
      success: false,
      data: evaluation,
    });
  }

  // Record attempt telemetry for non-silent ASR checks
  if (!evaluation.silent && req.user?._id) {
    const score = Number(evaluation.approximateScore || 0);
    await safeRecordProgressEvent(
      req.user._id,
      {
        module: 'igbo',
        page: '/languages',
        kind: 'attempt',
        durationSec: Math.max(2, Math.round(evaluation.durationSec || 4)),
        passed: Boolean(evaluation.passed),
        score,
        metrics: { approximateScore: score, asrSource: evaluation.asrSource },
        meta: { mode: 'shadowing_asr', itemId, level: Number(level) || 1, igbo: targetIgbo },
      },
      req.user?.timezone || 'Africa/Lagos'
    );
  }

  res.status(200).json({
    success: true,
    data: evaluation,
  });
});

/**
 * POST /api/v1/languages/igbo/stories/:id/submit
 */
export const submitIgboStoryQuiz = asyncHandler(async (req, res) => {
  const result = await gradeIgboStoryOrDialogue({
    userId: req.user._id,
    itemId: req.params.id,
    answers: req.body?.answers || {},
    durationSec: req.body?.durationSec || 45,
    userTz: req.user?.timezone || 'Africa/Lagos',
  });
  res.status(200).json({ success: true, data: result });
});

/**
 * GET /api/v1/languages/igbo/conversations
 */
export const listIgboConversations = asyncHandler(async (req, res) => {
  const threads = await IgboConversation.find({ userId: req.user._id })
    .sort({ updatedAt: -1 })
    .limit(20)
    .lean();
  res.status(200).json({
    success: true,
    data: {
      scenarios: IGBO_CONVERSATION_SCENARIOS,
      conversations: threads,
    },
  });
});

/**
 * POST /api/v1/languages/igbo/conversations
 */
export const startIgboConversation = asyncHandler(async (req, res) => {
  const { scenario = 'greetings', level = 2 } = req.body || {};
  const thread = await createOrStartConversation({ userId: req.user._id, scenario, level });
  res.status(201).json({ success: true, data: thread });
});

/**
 * POST /api/v1/languages/igbo/conversations/:id/message
 * Supports both typed Igbo text and voice audio upload (transcribed via Igbo ASR).
 */
export const postIgboConversationMessage = asyncHandler(async (req, res) => {
  let textToSend = String(req.body?.text || '').trim();
  let inputMode = 'text';
  let transcriptRaw = '';

  if (req.file?.buffer) {
    inputMode = 'voice';
    const asr = await transcribeIgboSpeech({
      audioBuffer: req.file.buffer,
      mimeType: req.file.mimetype || 'audio/webm',
    });
    if (!asr.ok || asr.silent || !asr.transcript) {
      return res.status(200).json({
        success: false,
        message: asr.error || 'Voice recording was too quiet or unclear to transcribe. Try speaking closer to the mic or typing.',
        data: { asr },
      });
    }
    textToSend = asr.transcript;
    transcriptRaw = asr.transcript;
  }

  if (!textToSend) {
    throw ApiError.badRequest('Either text or an audio recording is required.');
  }

  const turn = await sendConversationTurn({
    userId: req.user._id,
    conversationId: req.params.id,
    userText: textToSend,
    inputMode,
    transcriptRaw,
    level: req.body?.level,
  });
  res.status(200).json({ success: true, data: turn });
});

/**
 * POST /api/v1/languages/igbo/conversations/:id/messages/:index/flag
 */
export const flagIgboConversationMessage = asyncHandler(async (req, res) => {
  const updated = await flagBadConversationReply({
    userId: req.user._id,
    conversationId: req.params.id,
    messageIndex: req.params.index,
    reason: req.body?.reason || '',
  });
  res.status(200).json({ success: true, data: updated });
});

/**
 * POST /api/v1/languages/igbo/items/:id/audio
 * Upload reference audio for an item
 */
export const uploadItemAudio = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!req.file) {
    throw ApiError.badRequest('No audio file provided');
  }

  const relativeUrl = `/uploads/audio/${req.user._id}/${req.file.filename}`;
  const item = await updateIgboItem(id, { audioUrl: relativeUrl });

  res.status(200).json({
    success: true,
    message: 'Reference audio uploaded',
    data: {
      audioUrl: relativeUrl,
      item,
    },
  });
});

/**
 * POST /api/v1/languages/igbo/shadowing/upload
 * Upload trainee audio recording during shadowing practice
 */
export const uploadShadowingAudio = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest('No audio file recorded');
  }

  const relativeUrl = `/uploads/audio/${req.user._id}/${req.file.filename}`;

  res.status(200).json({
    success: true,
    message: 'Shadowing recording uploaded',
    data: {
      audioUrl: relativeUrl,
    },
  });
});

/**
 * POST /api/v1/languages/igbo/shadowing
 * Record a shadowing attempt with self-rating (1-5) and seconds spoken
 */
export const submitShadowing = asyncHandler(async (req, res) => {
  const { itemId, rating, secondsSpoken, audioUrl } = req.body;

  if (!itemId || !rating) {
    throw ApiError.badRequest('itemId and rating (1-5) are required for shadowing');
  }

  const result = await recordShadowingAttempt({
    userId: req.user._id,
    itemId,
    rating,
    secondsSpoken,
    audioUrl,
  });

  res.status(200).json({
    success: true,
    message: result.message,
    data: result,
  });
});

/**
 * GET /api/v1/languages/igbo/drills/listen-pick
 */
export const getListenPickDrill = asyncHandler(async (req, res) => {
  const { level = 1 } = req.query;
  const drill = await generateListenPickDrill({ level });

  res.status(200).json({
    success: true,
    data: drill,
  });
});

/**
 * GET /api/v1/languages/igbo/drills/typed
 */
export const getTypedDrill = asyncHandler(async (req, res) => {
  const { level = 1 } = req.query;
  const drill = await generateTypedIgboDrill({ level });

  res.status(200).json({
    success: true,
    data: drill,
  });
});

/**
 * POST /api/v1/languages/igbo/drills/typed/evaluate
 */
export const evaluateTyped = asyncHandler(async (req, res) => {
  const { submitted, expected, english = '', notes = '' } = req.body;
  const evaluation = evaluateTypedIgboAnswer(submitted, expected);

  if (req.user?._id && expected && (!evaluation.isCorrect || evaluation.tonesMissing)) {
    try {
      await recordMissedWord({
        userId: req.user._id,
        language: 'igbo',
        word: expected,
        translation: english,
        meaning: english,
        exampleSentence: notes,
        spellingBreakdown: buildIgboSpellingBreakdown(expected),
        submittedAnswer: submitted || '',
        errorType: evaluation.tonesMissing ? 'tones_missing' : 'spelling',
        source: 'typed_drill',
        enrichOnline: false,
      });
    } catch {
      // non-fatal SRS capture
    }
  }

  res.status(200).json({
    success: true,
    data: evaluation,
  });
});

/**
 * GET /api/v1/languages/igbo/drills/phrase-builder
 */
export const getPhraseBuilderDrill = asyncHandler(async (req, res) => {
  const { level = 1 } = req.query;
  const drill = await generatePhraseBuilderDrill({ level });

  res.status(200).json({
    success: true,
    data: drill,
  });
});

/**
 * POST /api/v1/languages/igbo/drills/submit
 * Records Igbo drill session in global Attempt collection
 */
export const submitIgboDrill = asyncHandler(async (req, res) => {
  const { level = 1, drillType, questions = [], durationMs = 0 } = req.body;

  let correctCount = 0;
  const processedQuestions = questions.map((q) => {
    if (q.isCorrect) correctCount++;
    return {
      id: q.id || String(q.itemId),
      prompt: q.prompt || q.igboText || q.english || 'Drill query',
      expectedAnswer: q.expectedAnswer || q.expectedIgbo || q.correctEnglish,
      submittedAnswer: q.submittedAnswer,
      isCorrect: Boolean(q.isCorrect),
      clientElapsedMs: q.clientElapsedMs || 0,
      questionTimeLimitMs: q.questionTimeLimitMs || 15000,
    };
  });

  const accuracy = processedQuestions.length > 0 ? correctCount / processedQuestions.length : 0;

  const attempt = await Attempt.create({
    userId: req.user._id,
    track: 'igbo_drill',
    level: Number(level),
    timeScale: 1.0,
    questions: processedQuestions,
    accuracy: Number(accuracy.toFixed(4)),
    serverElapsedMs: durationMs,
    submittedAt: new Date(),
    status: 'completed',
  });

  await safeRecordProgressEvent(
    req.user._id,
    {
      module: 'igbo',
      page: '/languages',
      kind: 'session_completed',
      durationSec: Math.round((Number(durationMs) || 0) / 1000) || undefined,
      passed: accuracy >= 0.7,
      score: Math.round(accuracy * 100),
      metrics: {
        accuracy: Number(accuracy.toFixed(4)),
        correctCount,
        totalQuestions: processedQuestions.length,
      },
      meta: {
        drillType: drillType || 'igbo_drill',
        level: Number(level),
      },
      dedupeKey: `igbo_drill:${attempt._id}`,
    },
    req.user?.timezone || 'Africa/Lagos'
  );

  for (const q of questions) {
    if (!q.isCorrect || q.tonesMissing) {
      const targetIgbo = q.expectedIgbo || q.expectedSentence || q.igboText || q.expectedAnswer || '';
      const targetEnglish = q.correctEnglish || q.promptEnglish || q.english || '';
      if (targetIgbo) {
        try {
          await recordMissedWord({
            userId: req.user._id,
            language: 'igbo',
            word: targetIgbo,
            translation: targetEnglish,
            meaning: targetEnglish,
            exampleSentence: q.notes || '',
            spellingBreakdown: buildIgboSpellingBreakdown(targetIgbo),
            submittedAnswer: q.submittedAnswer || '',
            errorType: q.tonesMissing ? 'tones_missing' : drillType || 'drill',
            source: drillType || 'igbo_drill',
            enrichOnline: false,
          });
        } catch {
          // non-fatal
        }
      }
    }
  }

  res.status(200).json({
    success: true,
    message: `Igbo ${drillType} completed with ${Math.round(accuracy * 100)}% accuracy.`,
    data: {
      sessionId: attempt._id,
      accuracy,
      correctCount,
      totalQuestions: processedQuestions.length,
    },
  });
});

/**
 * GET /api/v1/languages/igbo/stats
 */
export const getIgboStats = asyncHandler(async (req, res) => {
  const telemetry = await getIgboTelemetry(req.user._id);

  res.status(200).json({
    success: true,
    data: telemetry,
  });
});

/**
 * GET /api/v1/languages/french/dictation/sentences
 */
export const getDictationSentences = asyncHandler(async (req, res) => {
  const { level } = req.query;
  const query = level ? { level: Number(level) } : {};
  const sentences = await FrenchSentence.find(query).sort({ level: 1 });

  res.status(200).json({
    success: true,
    data: sentences,
  });
});

/**
 * GET /api/v1/languages/french/dictation/stories?level=2&refresh=false
 */
export const getDictationStories = asyncHandler(async (req, res) => {
  const { level = 2, refresh = 'false' } = req.query;
  const stories = await generateFrenchStoryDictation({
    level: Number(level) || 2,
    refresh: String(refresh) === 'true',
  });

  res.status(200).json({
    success: true,
    data: stories,
  });
});

/**
 * POST /api/v1/languages/french/dictation/evaluate
 * Evaluates sentence or long story French dictation with word-by-word diff & accent flagging,
 * auto-queues missed words to SM-2 SRS, and emits TG0 ProgressEvent.
 */
export const evaluateFrenchDictation = asyncHandler(async (req, res) => {
  const {
    submittedText = '',
    expectedText = '',
    title = 'French Dictation',
    mode = 'story_dictation',
    level = 2,
    durationSec,
  } = req.body || {};

  if (!expectedText || !String(expectedText).trim()) {
    throw ApiError.badRequest('expectedText is required');
  }

  const evaluation = evaluateFrenchStoryDictation(submittedText, expectedText);

  // Auto-save missed & accent-error words (cap at 15 per submission to keep latency snappy)
  let queuedCount = 0;
  for (const missed of evaluation.missedWords.slice(0, 15)) {
    try {
      await recordMissedWord({
        userId: req.user._id,
        language: 'french',
        word: missed.word,
        spellingBreakdown: buildSpellingBreakdown(missed.word, 'fr'),
        exampleSentence: String(expectedText).slice(0, 180),
        submittedAnswer: missed.submitted || '',
        errorType: missed.errorType || 'spelling',
        source: mode,
        enrichOnline: false,
      });
      queuedCount += 1;
    } catch {
      // non-fatal
    }
  }

  await safeRecordProgressEvent(
    req.user._id,
    {
      module: 'languages',
      page: '/languages',
      kind: 'session_completed',
      durationSec: durationSec ? Math.max(1, Math.round(Number(durationSec))) : undefined,
      passed: evaluation.passed,
      score: Math.round(evaluation.accuracy * 100),
      metrics: {
        totalWords: evaluation.totalWords,
        accentErrors: evaluation.accentErrorCount,
        wrongWords: evaluation.wrongCount,
        accuracy: evaluation.accuracy,
      },
      meta: {
        mode,
        title,
        level: Number(level) || 2,
      },
    },
    req.user?.timezone || 'Africa/Lagos'
  );

  res.status(200).json({
    success: true,
    data: {
      ...evaluation,
      queuedToSrsCount: queuedCount,
    },
  });
});

function mapDictionaryDocToFrenchCatalogue(doc) {
  return {
    _id: doc._id,
    french: doc.word,
    english: doc.translationEn || doc.definitions?.[0]?.definition || '',
    level: doc.difficultyLevel || 2,
    category: doc.frequencyRank && doc.frequencyRank <= 1000 ? 'common' : 'advanced',
    partOfSpeech: doc.partOfSpeech || 'noun',
    gender: 'n/a',
    theme: doc.theme || 'general',
    phonetic: doc.ipa || '',
    audioUrl: doc.audioUrl || '',
    spellingBreakdown: doc.spellingBreakdown || '',
    exampleSentence: doc.definitions?.[0]?.example || '',
    notes: doc.useCaseNote || '',
    source: doc.source || 'wiktionary',
  };
}

function mapDictionaryDocToEnglishCatalogue(doc) {
  return {
    _id: doc._id,
    word: doc.word,
    definition: doc.definitions?.[0]?.definition || '',
    level: doc.difficultyLevel || 2,
    category: 'common',
    partOfSpeech: doc.partOfSpeech || 'noun',
    theme: doc.theme || 'general',
    phonetic: doc.ipa || '',
    audioUrl: doc.audioUrl || '',
    spellingBreakdown: doc.spellingBreakdown || '',
    exampleSentence: doc.definitions?.[0]?.example || '',
    memoryHook: doc.useCaseNote || '',
    source: doc.source || 'datamuse',
  };
}

/**
 * GET /api/v1/languages/french/words
 * Browse French dictionary catalogue with runtime online hydration fallback.
 */
export const getFrenchCatalogueWords = asyncHandler(async (req, res) => {
  const { level, category, theme, partOfSpeech, search, page = 1, limit = 50 } = req.query;
  const filter = {};
  const dictFilter = { language: 'fr' };

  if (level) {
    filter.level = Number(level);
    dictFilter.difficultyLevel = Number(level);
  }
  if (category) filter.category = category;
  if (theme) {
    filter.theme = theme;
    dictFilter.theme = theme;
  }
  if (partOfSpeech) {
    filter.partOfSpeech = partOfSpeech;
    dictFilter.partOfSpeech = partOfSpeech;
  }
  if (search) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [
      { french: regex },
      { english: regex },
      { etymology: regex },
      { memoryHook: regex },
      { notes: regex },
    ];
    dictFilter.$or = [{ word: regex }, { translationEn: regex }, { 'definitions.definition': regex }];
  }

  const lim = Number(limit);
  const skip = (Math.max(1, Number(page)) - 1) * lim;
  let [legacyWords, legacyTotal, dictWords, dictTotal] = await Promise.all([
    Word.find(filter).sort({ level: 1, french: 1 }).skip(skip).limit(lim).lean(),
    Word.countDocuments(filter),
    DictionaryWord.find(dictFilter).sort({ difficultyLevel: 1, frequencyScore: -1, word: 1 }).skip(skip).limit(lim).lean(),
    DictionaryWord.countDocuments(dictFilter),
  ]);

  let offlineFallback = false;
  if (!search && legacyTotal + dictTotal < 8) {
    const dyn = await getDynamicWords({
      language: 'fr',
      level: level ? Number(level) : 2,
      count: 16,
      forceOnline: true,
    });
    offlineFallback = Boolean(dyn.offlineFallback);
    dictWords = await DictionaryWord.find(dictFilter)
      .sort({ difficultyLevel: 1, frequencyScore: -1, word: 1 })
      .skip(skip)
      .limit(lim)
      .lean();
    dictTotal = await DictionaryWord.countDocuments(dictFilter);
  }

  const seen = new Set();
  const merged = [];
  for (const w of legacyWords) {
    const key = String(w.french || '').toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(w);
    }
  }
  for (const dw of dictWords) {
    const key = String(dw.word || '').toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(mapDictionaryDocToFrenchCatalogue(dw));
    }
  }

  const total = Math.max(merged.length, legacyTotal + dictTotal);

  res.status(200).json({
    success: true,
    data: {
      words: merged.slice(0, lim),
      total,
      page: Number(page),
      totalPages: Math.max(1, Math.ceil(total / lim)),
      offlineFallback,
    },
  });
});

/**
 * GET /api/v1/languages/french/dictionary/random
 * Draw random words dynamically (online word engine first -> local cache fallback).
 */
export const getRandomFrenchWord = asyncHandler(async (req, res) => {
  const { level, theme, partOfSpeech, count = 1 } = req.query;
  const sampleSize = Math.min(10, Math.max(1, Number(count)));

  const dyn = await getDynamicWords({
    language: 'fr',
    level: level ? Number(level) : 2,
    count: Math.max(8, sampleSize),
    forceOnline: true,
  });

  if (dyn.words?.length) {
    const picked = [...dyn.words].sort(() => 0.5 - Math.random()).slice(0, sampleSize);
    return res.status(200).json({
      success: true,
      data: picked.map(mapDictionaryDocToFrenchCatalogue),
      offlineFallback: Boolean(dyn.offlineFallback),
    });
  }

  const match = {};
  if (level) match.level = Number(level);
  if (theme) match.theme = theme;
  if (partOfSpeech) match.partOfSpeech = partOfSpeech;

  const randomWords = await Word.aggregate([{ $match: match }, { $sample: { size: sampleSize } }]);
  res.status(200).json({
    success: true,
    data: randomWords,
    offlineFallback: true,
  });
});

/**
 * POST /api/v1/languages/french/words
 * Add custom word to French catalogue
 */
export const addFrenchWord = asyncHandler(async (req, res) => {
  const {
    french,
    english,
    level = 1,
    category = 'common',
    partOfSpeech = 'noun',
    gender = 'n/a',
    theme = 'daily_life',
    phonetic = '',
    irregularPlural = '',
    etymology = '',
    memoryHook = '',
    exampleSentence = '',
    exampleSentenceEn = '',
    acceptedForms = [],
    notes = '',
  } = req.body;

  if (!french || !english) {
    throw ApiError.badRequest('Both French word and English translation are required');
  }

  const word = await Word.create({
    french: french.trim().toLowerCase(),
    english: english.trim(),
    level: Number(level),
    category,
    partOfSpeech,
    gender,
    theme,
    phonetic: phonetic.trim(),
    irregularPlural: irregularPlural.trim(),
    etymology: etymology.trim(),
    memoryHook: memoryHook.trim(),
    exampleSentence: exampleSentence.trim(),
    exampleSentenceEn: exampleSentenceEn.trim(),
    acceptedForms: Array.isArray(acceptedForms) ? acceptedForms : [french.trim().toLowerCase()],
    notes: notes.trim(),
  });

  res.status(201).json({
    success: true,
    message: 'Word added to dictionary catalogue',
    data: word,
  });
});

/**
 * GET /api/v1/languages/english/words
 * Browse English spelling catalogue with runtime online hydration fallback.
 */
export const getEnglishWordsCatalogue = asyncHandler(async (req, res) => {
  const { level, category, theme, partOfSpeech, search, page = 1, limit = 50 } = req.query;
  const filter = {};
  const dictFilter = { language: 'en' };

  if (level) {
    filter.level = Number(level);
    dictFilter.difficultyLevel = Number(level);
  }
  if (category) filter.category = category;
  if (theme) {
    filter.theme = theme;
    dictFilter.theme = theme;
  }
  if (partOfSpeech) {
    filter.partOfSpeech = partOfSpeech;
    dictFilter.partOfSpeech = partOfSpeech;
  }
  if (search) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [
      { word: regex },
      { definition: regex },
      { etymology: regex },
      { memoryHook: regex },
    ];
    dictFilter.$or = [{ word: regex }, { 'definitions.definition': regex }];
  }

  const lim = Number(limit);
  const skip = (Math.max(1, Number(page)) - 1) * lim;
  let [legacyWords, legacyTotal, dictWords, dictTotal] = await Promise.all([
    EnglishWord.find(filter).sort({ level: 1, word: 1 }).skip(skip).limit(lim).lean(),
    EnglishWord.countDocuments(filter),
    DictionaryWord.find(dictFilter).sort({ difficultyLevel: 1, frequencyScore: -1, word: 1 }).skip(skip).limit(lim).lean(),
    DictionaryWord.countDocuments(dictFilter),
  ]);

  let offlineFallback = false;
  if (!search && legacyTotal + dictTotal < 8) {
    const dyn = await getDynamicWords({
      language: 'en',
      level: level ? Number(level) : 2,
      count: 16,
      forceOnline: true,
    });
    offlineFallback = Boolean(dyn.offlineFallback);
    dictWords = await DictionaryWord.find(dictFilter)
      .sort({ difficultyLevel: 1, frequencyScore: -1, word: 1 })
      .skip(skip)
      .limit(lim)
      .lean();
    dictTotal = await DictionaryWord.countDocuments(dictFilter);
  }

  const seen = new Set();
  const merged = [];
  for (const w of legacyWords) {
    const key = String(w.word || '').toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(w);
    }
  }
  for (const dw of dictWords) {
    const key = String(dw.word || '').toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(mapDictionaryDocToEnglishCatalogue(dw));
    }
  }

  const total = Math.max(merged.length, legacyTotal + dictTotal);

  res.status(200).json({
    success: true,
    data: {
      words: merged.slice(0, lim),
      total,
      page: Number(page),
      totalPages: Math.max(1, Math.ceil(total / lim)),
      offlineFallback,
    },
  });
});

/**
 * GET /api/v1/languages/english/dictionary/random
 */
export const getRandomEnglishWord = asyncHandler(async (req, res) => {
  const { level, theme, partOfSpeech, count = 1 } = req.query;
  const sampleSize = Math.min(10, Math.max(1, Number(count)));

  const dyn = await getDynamicWords({
    language: 'en',
    level: level ? Number(level) : 2,
    count: Math.max(8, sampleSize),
    forceOnline: true,
  });

  if (dyn.words?.length) {
    const picked = [...dyn.words].sort(() => 0.5 - Math.random()).slice(0, sampleSize);
    return res.status(200).json({
      success: true,
      data: picked.map(mapDictionaryDocToEnglishCatalogue),
      offlineFallback: Boolean(dyn.offlineFallback),
    });
  }

  const match = {};
  if (level) match.level = Number(level);
  if (theme) match.theme = theme;
  if (partOfSpeech) match.partOfSpeech = partOfSpeech;

  const randomWords = await EnglishWord.aggregate([{ $match: match }, { $sample: { size: sampleSize } }]);
  res.status(200).json({
    success: true,
    data: randomWords,
    offlineFallback: true,
  });
});

/**
 * GET /api/v1/languages/words/lookup?word=...&language=french|english
 * Returns online dictionary definition + practical use case via TG1 Groq layer + IPA/audio/spelling breakdown.
 */
export const lookupWordUsage = asyncHandler(async (req, res) => {
  const { word, language = 'english' } = req.query;
  if (!word || !String(word).trim()) {
    throw ApiError.badRequest('word query parameter is required');
  }

  const result = await lookupMeaningAndUseCase(String(word).trim(), String(language));
  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * GET /api/v1/languages/words/dynamic?language=fr|en&level=1..6&count=12
 */
export const fetchDynamicLanguageWords = asyncHandler(async (req, res) => {
  const { language = 'en', level = 2, count = 12 } = req.query;
  const resDyn = await getDynamicWords({
    language: String(language),
    level: Number(level) || 2,
    count: Math.min(30, Math.max(1, Number(count) || 12)),
    forceOnline: true,
  });

  res.status(200).json({
    success: true,
    data: resDyn,
  });
});

/**
 * GET /api/v1/languages/srs/due?language=french|english|igbo
 */
export const getSrsQueue = asyncHandler(async (req, res) => {
  const { language } = req.query;
  const queue = await getMissedWordsQueue(req.user._id, language || null);
  res.status(200).json({
    success: true,
    data: queue,
  });
});

/**
 * POST /api/v1/languages/srs/missed
 */
export const createMissedWordEntry = asyncHandler(async (req, res) => {
  const {
    language = 'english',
    word,
    translation,
    meaning,
    exampleSentence,
    spellingBreakdown,
    submittedAnswer,
    errorType,
    source,
  } = req.body;
  if (!word || !String(word).trim()) {
    throw ApiError.badRequest('word is required');
  }

  const doc = await recordMissedWord({
    userId: req.user._id,
    language,
    word: String(word).trim(),
    translation: translation || '',
    meaning: meaning || '',
    exampleSentence: exampleSentence || '',
    spellingBreakdown:
      spellingBreakdown || (language === 'igbo' ? buildIgboSpellingBreakdown(String(word).trim()) : ''),
    submittedAnswer: submittedAnswer || '',
    errorType: errorType || 'manual',
    source: source || 'manual',
    enrichOnline: language !== 'igbo',
  });

  res.status(201).json({
    success: true,
    data: doc,
  });
});

/**
 * POST /api/v1/languages/srs/:id/review
 */
export const gradeSrsReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { passed, quality } = req.body || {};

  const doc = await reviewMissedWord({
    userId: req.user._id,
    missedWordId: id,
    passed: Boolean(passed),
    quality: typeof quality === 'number' ? quality : undefined,
    userTz: req.user?.timezone || 'Africa/Lagos',
  });

  if (!doc) {
    throw ApiError.notFound('Missed word card not found');
  }

  res.status(200).json({
    success: true,
    data: doc,
  });
});
