import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import {
  validateGameMoves,
  recordGame,
  resignGame,
  getChessStats,
  getGameById,
  updateEngineSettings,
  resetChessRatingTo400,
} from '../services/chess.service.js';
import { processGameAnalysis, getTraineeLeaksProfile } from '../services/chessAnalysis.service.js';
import {
  getCurriculumLessons,
  getLessonChallenge,
  recordLessonAttempt,
  recordLessonCompletion,
  getAdaptivePuzzle,
  submitPuzzleAttempt,
} from '../services/chessLearn.service.js';
import {
  lookupOpeningPosition,
  evaluateOpeningMove,
  getBookMetadata,
} from '../services/chessOpenings.service.js';
import { getTraineeChessStyle } from '../services/chessStyle.service.js';
import { ChessGame } from '../models/ChessGame.js';
import { z } from 'zod';

// ─── Schemas ─────────────────────────────────────────────────────────────────

const submitGameSchema = z.object({
  pgn: z.string().min(1),
  fen: z.string().min(1),
  moves: z
    .array(
      z.object({
        moveNumber: z.number().int().min(1),
        san: z.string().min(1),
        from: z.string().length(2),
        to: z.string().length(2),
        piece: z.string().min(1),
        captured: z.string().nullable().default(null),
        promotion: z.enum(['q', 'r', 'b', 'n']).optional().nullable(),
        fen: z.string().min(1),
        timeSpentMs: z.number().min(0).default(0),
        clockRemainingMs: z.number().nullable().default(null),
      })
    )
    .min(1),
  color: z.enum(['white', 'black']),
  opponentElo: z.number().int().min(400).max(3200),
  timeControl: z.enum(['1+1', '3+2', '5+0', '10+0', '15+10', 'unlimited']),
  result: z.enum(['1-0', '0-1', '1/2-1/2']),
  outcomeReason: z.enum([
    'checkmate',
    'stalemate',
    'insufficient_material',
    'threefold_repetition',
    'fifty_move_rule',
    'timeout',
    'resignation',
    'draw_agreed',
    'abandoned',
  ]),
  opponentType: z.enum(['engine', 'adaptive_engine', 'character']).default('engine'),
  engineLevel: z.number().int().min(1).max(25).optional(),
  opponentId: z.string().max(64).optional(),
  opponentName: z.string().max(100).optional(),
  hintsUsed: z.number().int().min(0).default(0),
  takebacksUsed: z.number().int().min(0).default(0),
  evalAssistUsed: z.boolean().default(false),
});

const resignSchema = z.object({
  pgn: z.string().default(''),
  fen: z.string().min(1),
  moves: z.array(z.any()).default([]),
  color: z.enum(['white', 'black']),
  opponentElo: z.number().int().min(400).max(3200),
  timeControl: z.enum(['1+1', '3+2', '5+0', '10+0', '15+10', 'unlimited']),
  opponentType: z.enum(['engine', 'adaptive_engine', 'character']).default('engine'),
  opponentId: z.string().max(64).optional(),
  opponentName: z.string().max(100).optional(),
});

const updateSettingsSchema = z.object({
  engineLevel: z.number().int().min(1).max(25).optional(),
  adaptiveMode: z.boolean().optional(),
  boardTheme: z
    .enum([
      'slate_blue',
      'classic_green',
      'walnut_wood',
      'marble',
      'slate_grey',
      'royal_purple',
      'midnight',
      'ice',
      'sand',
      'high_contrast',
      'classic_brown',
    ])
    .optional(),
  applyBoardThemeToLearn: z.boolean().optional(),
});

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * GET /api/v1/chess/profile
 * Returns the player's Elo rating, record, streak, and last 10 games.
 */
export const getProfile = asyncHandler(async (req, res) => {
  const stats = await getChessStats(req.user._id);
  res.status(200).json({ success: true, data: stats });
});

/**
 * PUT /api/v1/chess/settings
 * Update engine strength level, adaptive mode, and board theme preferences.
 */
export const updateSettings = asyncHandler(async (req, res) => {
  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest('Invalid settings payload: ' + parsed.error.message);
  }
  const profile = await updateEngineSettings(req.user._id, parsed.data);
  res.status(200).json({
    success: true,
    data: {
      engineLevel: profile.engineLevel,
      savedManualStrength: profile.savedManualStrength,
      adaptiveMode: profile.adaptiveMode,
      boardTheme: profile.boardTheme || 'slate_blue',
      applyBoardThemeToLearn: Boolean(profile.applyBoardThemeToLearn),
    },
  });
});

/**
 * POST /api/v1/chess/reset-rating
 * One-time rating reset to 400 (Chess.com reset convention).
 */
export const resetRating = asyncHandler(async (req, res) => {
  const profile = await resetChessRatingTo400(req.user._id);
  res.status(200).json({
    success: true,
    data: {
      rating: profile.rating,
      rd: profile.rd,
      bullet: profile.bullet,
      blitz: profile.blitz,
      rapid: profile.rapid,
      oneTimeRatingResetUsed: profile.oneTimeRatingResetUsed,
    },
  });
});

/**
 * POST /api/v1/chess/game
 * Submit a completed game. Server re-validates moves then saves it.
 */
export const submitGame = asyncHandler(async (req, res) => {
  const parsed = submitGameSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest('Invalid game payload: ' + parsed.error.message);
  }

  const {
    pgn,
    fen,
    moves,
    color,
    opponentElo,
    timeControl,
    result,
    outcomeReason,
    opponentType,
    engineLevel,
    opponentId,
    opponentName,
    hintsUsed,
    takebacksUsed,
    evalAssistUsed,
  } = parsed.data;

  // Re-validate move list server-side
  const validation = validateGameMoves(
    moves.map((m) => {
      let promo = m.promotion;
      if (!promo && m.san && m.san.includes('=')) {
        promo = m.san.split('=')[1]?.[0]?.toLowerCase();
      }
      return {
        from: m.from,
        to: m.to,
        promotion: promo || undefined,
      };
    })
  );
  if (!validation.valid) {
    throw ApiError.badRequest('Move validation failed: ' + validation.error);
  }

  const savedData = await recordGame({
    userId: req.user._id,
    pgn,
    fen,
    moves,
    color,
    opponentElo,
    timeControl,
    result,
    outcomeReason,
    opponentType,
    engineLevel,
    opponentId,
    opponentName,
    hintsUsed,
    takebacksUsed,
    evalAssistUsed,
  });

  res.status(201).json({
    success: true,
    data: {
      gameId: savedData.game._id,
      eloChange: savedData.eloChange,
      eloBefore: savedData.eloBefore,
      eloAfter: savedData.eloAfter,
      newRating: savedData.profile.rating,
      category: savedData.category,
      isProvisional: (savedData.profile.rd || 350) > 110,
      starsEarned: savedData.starsEarned ?? 0,
      totalStars: savedData.totalStars ?? savedData.profile.totalStars ?? 0,
    },
  });
});

/**
 * POST /api/v1/chess/resign
 * Resign mid-game. Partial game is saved as a loss.
 */
export const resignHandler = asyncHandler(async (req, res) => {
  const parsed = resignSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest('Invalid resign payload: ' + parsed.error.message);
  }

  const { pgn, fen, moves, color, opponentElo, timeControl, opponentType, opponentId, opponentName } = parsed.data;

  // Determine result from player's perspective: resignation = player loses
  const result = color === 'white' ? '0-1' : '1-0';

  const savedData = await resignGame({
    userId: req.user._id,
    pgn,
    fen,
    moves,
    color,
    opponentElo,
    timeControl,
    result,
    outcomeReason: 'resignation',
    opponentType,
    opponentId,
    opponentName,
  });

  res.status(200).json({
    success: true,
    data: {
      gameId: savedData.game._id,
      eloChange: savedData.eloChange,
      eloBefore: savedData.eloBefore,
      eloAfter: savedData.eloAfter,
      newRating: savedData.profile.rating,
      category: savedData.category,
      isProvisional: (savedData.profile.rd || 350) > 110,
    },
  });
});

/**
 * GET /api/v1/chess/games
 * Paginated game history. ?page=1&limit=20
 */
export const getGames = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, parseInt(req.query.limit) || 20);
  const skip = (page - 1) * limit;

  const [games, total] = await Promise.all([
    ChessGame.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('-moves'), // moves loaded separately for analysis
    ChessGame.countDocuments({ userId: req.user._id }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      games,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
});

/**
 * GET /api/v1/chess/games/:gameId
 * Retrieve a single full game (with moves) for analysis.
 */
export const getGame = asyncHandler(async (req, res) => {
  const game = await getGameById(req.params.gameId, req.user._id);
  res.status(200).json({ success: true, data: game });
});

/**
 * POST /api/v1/chess/games/:gameId/analyze
 * Processes client-provided engine evaluations at depth 14, tags leaks,
 * generates Groq AI explanations, and updates user leak profile.
 */
export const analyzeGame = asyncHandler(async (req, res) => {
  const { evaluations = [], depth = 14 } = req.body;

  const analysis = await processGameAnalysis({
    gameId: req.params.gameId,
    userId: req.user._id,
    evaluations,
    depth,
  });

  res.status(200).json({
    success: true,
    data: analysis,
  });
});

/**
 * GET /api/v1/chess/leaks
 * Retrieves the trainee's aggregated "Your Leaks" profile across all games.
 */
export const getLeaks = asyncHandler(async (req, res) => {
  const leaksProfile = await getTraineeLeaksProfile(req.user._id);
  res.status(200).json({
    success: true,
    data: leaksProfile,
  });
});

/**
 * GET /api/v1/chess/lessons
 * Returns the interactive lesson curriculum annotated with trainee progress.
 */
export const getLessons = asyncHandler(async (req, res) => {
  const data = await getCurriculumLessons(req.user._id);
  res.status(200).json({ success: true, data });
});

/**
 * POST /api/v1/chess/lessons/:lessonId/complete
 * Marks an interactive lesson completed.
 */
export const completeLesson = asyncHandler(async (req, res) => {
  const data = await recordLessonCompletion(req.user._id, req.params.lessonId, req.body);
  res.status(200).json({ success: true, data });
});

const lessonAttemptSchema = z.object({
  passed: z.boolean(),
  goal: z.string().min(1).max(40).optional(),
  movesPlayed: z.array(z.string()).max(120).default([]),
  userMovesCount: z.number().int().min(0).max(120).optional(),
  efficiencyScore: z.number().min(0).max(100).default(0),
  hintsUsed: z.number().int().min(0).max(20).default(0),
  variantIndex: z.number().int().min(0).max(100).optional(),
  finalEvalCp: z.number().nullable().optional(),
  mateIn: z.number().int().nullable().optional(),
  idealLineUci: z.array(z.string()).max(20).optional(),
  reason: z.string().max(300).optional(),
});

const evaluateOpeningSchema = z.object({
  fen: z.string().min(10).max(120),
  move: z.union([
    z.string().min(2).max(10),
    z.object({
      from: z.string().length(2),
      to: z.string().length(2),
      promotion: z.enum(['q', 'r', 'b', 'n']).optional().nullable(),
    }),
  ]),
  lessonId: z.string().max(80).optional(),
  expectedCategory: z.string().max(40).optional().nullable(),
  expectedMoves: z.array(z.string()).max(20).optional(),
  replySeed: z.number().int().min(0).max(1000).optional(),
});

/**
 * GET /api/v1/chess/lessons/:lessonId/challenge
 * Returns a deterministic or varied challenge board for Do mode.
 */
export const getLessonChallengeHandler = asyncHandler(async (req, res) => {
  const rawVariant = req.query.variantIndex;
  const variantIndex = rawVariant !== undefined ? Number.parseInt(String(rawVariant), 10) : undefined;
  const data = await getLessonChallenge(req.user._id, req.params.lessonId, {
    variantIndex: Number.isFinite(variantIndex) ? variantIndex : undefined,
  });
  res.status(200).json({ success: true, data });
});

/**
 * POST /api/v1/chess/lessons/:lessonId/attempt
 * Records a completed/failed challenge attempt and updates unified ChessProfile mastery.
 */
export const submitLessonAttemptHandler = asyncHandler(async (req, res) => {
  const parsed = lessonAttemptSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest(parsed.error.issues[0]?.message || 'Invalid lesson attempt payload');
  }
  const data = await recordLessonAttempt(req.user._id, req.params.lessonId, parsed.data, {
    timezone: req.user.timezone,
  });
  res.status(200).json({ success: true, data });
});

/**
 * GET /api/v1/chess/openings/lookup
 * Looks up CC0-1.0 opening book continuations for a FEN.
 */
export const lookupOpeningHandler = asyncHandler(async (req, res) => {
  const fen = req.query.fen ? String(req.query.fen) : undefined;
  const category = req.query.category ? String(req.query.category) : null;
  const lookup = lookupOpeningPosition({ fen, category });
  res.status(200).json({
    success: true,
    data: {
      book: getBookMetadata(),
      ...lookup,
    },
  });
});

/**
 * POST /api/v1/chess/openings/evaluate
 * Validates an opening move against CC0 book theory or explains deviations.
 */
export const evaluateOpeningHandler = asyncHandler(async (req, res) => {
  const parsed = evaluateOpeningSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest(parsed.error.issues[0]?.message || 'Invalid opening evaluation payload');
  }
  const data = evaluateOpeningMove(parsed.data);
  res.status(200).json({ success: true, data });
});

/**
 * GET /api/v1/chess/puzzles/next
 * Retrieves the next adaptive puzzle matched to trainee's rating, spaced repetition, or weak themes.
 * Accepts ?exclude=id1,id2 to guarantee client-seen puzzles (including current puzzle) are not repeated.
 */
export const getNextPuzzle = asyncHandler(async (req, res) => {
  const excludeParam = req.query.exclude;
  const clientExcludes = typeof excludeParam === 'string'
    ? excludeParam.split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  const puzzle = await getAdaptivePuzzle(req.user._id, clientExcludes);
  res.status(200).json({ success: true, data: puzzle });
});

/**
 * POST /api/v1/chess/puzzles/:puzzleId/attempt
 * Submits trainee's attempt, updates puzzle Elo, logs SM-2 interval and feeds weak themes.
 * Supports idempotent submission via client-supplied attemptId.
 */
export const submitAttempt = asyncHandler(async (req, res) => {
  const { solved, timeSpentMs, attemptId } = req.body;
  const result = await submitPuzzleAttempt({
    userId: req.user._id,
    puzzleId: req.params.puzzleId,
    solved: Boolean(solved),
    timeSpentMs: Number(timeSpentMs) || 0,
    attemptId: attemptId ? String(attemptId).trim() : undefined,
  });

  res.status(200).json({ success: true, data: result });
});

/**
 * GET /api/v1/chess/style
 * Retrieves trainee tendencies, openings, trade/aggression metrics, top leaks, recommended study path, and dual commentary (WP-R4).
 */
export const getMyStyle = asyncHandler(async (req, res) => {
  const styleProfile = await getTraineeChessStyle(req.user._id);
  res.status(200).json({
    success: true,
    data: styleProfile,
  });
});
