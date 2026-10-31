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
} from '../services/igbo.service.js';
import { IgboItem } from '../models/IgboItem.js';
import { FrenchSentence } from '../models/FrenchSentence.js';
import { Attempt } from '../models/Attempt.js';

/**
 * GET /api/v1/languages/igbo/items
 */
export const listItems = asyncHandler(async (req, res) => {
  const { level, type, verified, search, page, limit } = req.query;
  const result = await getIgboItems({ level, type, verified, search, page, limit });

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * POST /api/v1/languages/igbo/items
 */
export const addItem = asyncHandler(async (req, res) => {
  const { igbo, english, level, type, notes, audioUrl, verified, source } = req.body;

  const item = await createIgboItem({
    igbo,
    english,
    level,
    type,
    notes,
    audioUrl,
    verified: req.user.role === 'admin' ? Boolean(verified) : false, // Trainees default to unverified
    source: source || 'user',
    userId: req.user._id,
  });

  res.status(201).json({
    success: true,
    message: 'Igbo item created successfully',
    data: item,
  });
});

/**
 * PATCH /api/v1/languages/igbo/items/:id
 */
export const editItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updated = await updateIgboItem(id, req.body);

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

  // Allow deleting user-created items or if admin
  if (item.userId && String(item.userId) !== String(req.user._id) && req.user.role !== 'admin') {
    throw ApiError.forbidden('Cannot delete items created by other trainees');
  }

  await IgboItem.findByIdAndDelete(id);

  res.status(200).json({
    success: true,
    message: 'Igbo item removed',
  });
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
  const { submitted, expected } = req.body;
  const evaluation = evaluateTypedIgboAnswer(submitted, expected);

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
