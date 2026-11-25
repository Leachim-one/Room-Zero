import { Chess } from 'chess.js';
import { ChessGame } from '../models/ChessGame.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { DayLog } from '../models/DayLog.js';
import { User } from '../models/User.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';
import {
  computeGlicko,
  categorizeTimeControl,
  computeElo,
  computeBotStars,
  CHESS_RATING_CONSTANTS,
} from './chessRating.service.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';
import { CHESS_LESSONS } from '../config/chessLessons.js';

export { computeGlicko, categorizeTimeControl, computeElo, computeBotStars };
const MAX_BOT_LEVEL = 25;
export const ALLOWED_BOARD_THEMES = new Set([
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
]);

/** Get or create a chess profile for a user with category structure */
export async function getOrCreateProfile(userId) {
  let profile = await ChessProfile.findOne({ userId });
  if (!profile) {
    profile = await ChessProfile.create({ userId });
  }

  // Ensure default category objects exist for older profiles
  let modified = false;
  const defaultCat = { rating: 400, rd: 350, gamesPlayed: 0, wins: 0, losses: 0, draws: 0, bestRating: 400 };
  if (!profile.bullet || typeof profile.bullet.rating !== 'number') {
    profile.bullet = { ...defaultCat };
    modified = true;
  }
  if (!profile.blitz || typeof profile.blitz.rating !== 'number') {
    profile.blitz = { ...defaultCat };
    modified = true;
  }
  if (!profile.rapid || typeof profile.rapid.rating !== 'number') {
    profile.rapid = { ...defaultCat, rating: profile.rating || 400 };
    modified = true;
  }
  if (typeof profile.rd !== 'number') {
    profile.rd = 350;
    modified = true;
  }
  if (typeof profile.engineLevel !== 'number') {
    profile.engineLevel = 1;
    modified = true;
  }
  if (typeof profile.savedManualStrength !== 'number') {
    profile.savedManualStrength = 1;
    modified = true;
  }
  if (typeof profile.adaptiveMode !== 'boolean') {
    profile.adaptiveMode = false;
    modified = true;
  }
  if (profile.rating < 100) {
    profile.rating = 100;
    modified = true;
  }

  // Self-heal legacy inflated bestRating (e.g. legacy 1200 artifact)
  if (profile.bestRating > 400) {
    const highestGame = await ChessGame.findOne({ userId, userEloAfter: { $exists: true } })
      .sort({ userEloAfter: -1 })
      .select('userEloAfter');
    const peakFromGames = highestGame?.userEloAfter || profile.rating || 400;
    if (profile.bestRating > peakFromGames) {
      profile.bestRating = Math.max(profile.rating || 400, peakFromGames);
      modified = true;
    }
  }

  if (modified) {
    await profile.save();
  }
  return profile;
}

/**
 * Validate a move string against the current FEN.
 * Returns the move object with SAN if legal, null otherwise.
 */
export function validateMove(fen, moveObj) {
  try {
    const chess = new Chess(fen);
    const result = chess.move(moveObj);
    if (!result) return null;
    return { move: result, fen: chess.fen() };
  } catch {
    return null;
  }
}

/**
 * Validate a sequence of moves from the initial position.
 * Used to sanitise moves array from a finished game.
 * Returns { valid, finalFen, pgn } or { valid: false, error }.
 */
export function validateGameMoves(movesArray) {
  try {
    const chess = new Chess();
    for (const m of movesArray) {
      const result = chess.move(m);
      if (!result) return { valid: false, error: `Illegal move: ${JSON.stringify(m)}` };
    }
    return { valid: true, finalFen: chess.fen(), pgn: chess.pgn() };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

/**
 * Determine game result from a finished chess.js instance.
 * Returns { result, outcomeReason }.
 */
export function determineResult(fen) {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? '0-1' : '1-0';
    return { result: winner, outcomeReason: 'checkmate' };
  }
  if (chess.isStalemate()) return { result: '1/2-1/2', outcomeReason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', outcomeReason: 'insufficient_material' };
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', outcomeReason: 'threefold_repetition' };
  if (chess.isDraw()) return { result: '1/2-1/2', outcomeReason: 'fifty_move_rule' };
  return null; // game not over
}

/**
 * Save a completed game to MongoDB, update Elo (Glicko-style per time control), auto-check habit.
 *
 * payload: {
 *   userId, pgn, fen, moves, color, opponentElo, timeControl,
 *   result, outcomeReason, opponentType
 * }
 */
export async function recordGame(payload) {
  const {
    userId,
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
    hintsUsed = 0,
    takebacksUsed = 0,
    evalAssistUsed = false,
  } = payload;

  // Determine score from player's perspective
  let score;
  if (result === '1/2-1/2') {
    score = 0.5;
  } else if ((result === '1-0' && color === 'white') || (result === '0-1' && color === 'black')) {
    score = 1;
  } else {
    score = 0;
  }

  const profile = await getOrCreateProfile(userId);
  const category = categorizeTimeControl(timeControl);

  let eloBefore, eloAfter, eloChange, rdBefore, rdAfter, isProvisional;

  if (category === 'unrated') {
    // Unlimited games are unrated
    eloBefore = profile.rating || 400;
    eloAfter = eloBefore;
    eloChange = 0;
    rdBefore = profile.rd || 350;
    rdAfter = rdBefore;
    isProvisional = rdAfter > 110;
  } else {
    const catData = profile[category] || {
      rating: 400,
      rd: 350,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      bestRating: 400,
    };

    eloBefore = catData.rating || 400;
    rdBefore = catData.rd || 350;

    const glickoResult = computeGlicko({
      rating: eloBefore,
      rd: rdBefore,
      opponentRating: opponentElo || 400,
      opponentRd: CHESS_RATING_CONSTANTS.CALIBRATED_BOT_OPPONENT_RD,
      score,
    });

    eloAfter = glickoResult.newRating;
    rdAfter = glickoResult.newRd;
    eloChange = glickoResult.ratingChange;
    isProvisional = glickoResult.isProvisional;

    // Update category-specific metrics
    catData.rating = eloAfter;
    catData.rd = rdAfter;
    catData.gamesPlayed += 1;
    if (score === 1) catData.wins += 1;
    else if (score === 0) catData.losses += 1;
    else catData.draws += 1;
    if (eloAfter > (catData.bestRating || 400)) catData.bestRating = eloAfter;

    profile[category] = catData;
    profile.rating = eloAfter;
    profile.rd = rdAfter;
  }

  const starsEarned = computeBotStars({
    result,
    color,
    hintsUsed,
    takebacksUsed,
    evalAssistUsed,
  });
  const assistsUsed =
    Math.max(0, Number(hintsUsed) || 0) +
    Math.max(0, Number(takebacksUsed) || 0) +
    (evalAssistUsed ? 1 : 0);
  const clampedBotLevel =
    typeof engineLevel === 'number' ? Math.max(1, Math.min(MAX_BOT_LEVEL, engineLevel)) : null;
  const resolvedOpponentId =
    opponentId ||
    (opponentType !== 'character' && clampedBotLevel ? `bot_${clampedBotLevel}` : null);

  // Save game
  const game = await ChessGame.create({
    userId,
    pgn,
    fen,
    result,
    outcomeReason,
    color,
    opponentType: opponentType || 'engine',
    opponentId: resolvedOpponentId,
    opponentName: opponentName || null,
    opponentElo,
    starsEarned,
    assistsUsed,
    timeControl,
    category,
    moves,
    userEloBefore: eloBefore,
    userEloAfter: eloAfter,
    eloChange,
    userRdBefore: rdBefore,
    userRdAfter: rdAfter,
  });

  // Update profile global counts & stars
  profile.gamesPlayed += 1;
  if (score === 1) {
    profile.wins += 1;
    profile.currentStreak = (profile.currentStreak || 0) + 1;
  } else if (score === 0) {
    profile.losses += 1;
    profile.currentStreak = 0;
  } else {
    profile.draws += 1;
  }
  if (eloAfter > (profile.bestRating || 400)) profile.bestRating = eloAfter;
  if (clampedBotLevel !== null && opponentType !== 'adaptive_engine' && opponentType !== 'character') {
    profile.engineLevel = clampedBotLevel;
    profile.savedManualStrength = clampedBotLevel;
  }

  // Persist bot / character stars
  if (!profile.botStars) profile.botStars = new Map();
  const starKey =
    opponentType === 'character' && opponentId
      ? `char_${opponentId}`
      : resolvedOpponentId;
  if (starKey && starsEarned > 0) {
    const prevStars = Number(profile.botStars.get(starKey) || 0);
    if (starsEarned > prevStars) {
      profile.botStars.set(starKey, starsEarned);
    }
  }
  let totalStars = 0;
  for (const val of profile.botStars.values()) {
    totalStars += Number(val || 0);
  }
  profile.totalStars = totalStars;

  if (opponentType === 'character' && opponentId) {
    if (!profile.characterStats) profile.characterStats = new Map();
    const prevStat = profile.characterStats.get(opponentId) || {
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      bestStars: 0,
    };
    prevStat.gamesPlayed += 1;
    if (score === 1) prevStat.wins += 1;
    else if (score === 0) prevStat.losses += 1;
    else prevStat.draws += 1;
    prevStat.bestStars = Math.max(prevStat.bestStars || 0, starsEarned);
    profile.characterStats.set(opponentId, prevStat);
  }

  profile.lastPlayedAt = new Date();
  await profile.save();

  // Auto-check chess habit in DayLog & emit unified ProgressEvent
  const userDoc = await User.findById(userId).select('timezone').lean();
  const userTz = userDoc?.timezone || 'Africa/Lagos';
  const todayStr = getTodayDateString(userTz);
  await DayLog.findOneAndUpdate(
    { userId, date: todayStr },
    { $set: { 'checklist.chess': true }, $setOnInsert: { userId, date: todayStr } },
    { upsert: true }
  );

  await safeRecordProgressEvent(
    userId,
    {
      module: 'chess',
      page: '/chess',
      kind: 'session_completed',
      date: game.createdAt ? new Date(game.createdAt).toISOString() : new Date().toISOString(),
      passed: score === 1,
      score: score === 1 ? 100 : score === 0.5 ? 50 : 0,
      metrics: {
        elo: eloAfter,
        eloDelta: eloChange,
        rd: rdAfter,
        opponentElo: opponentElo || 400,
        stars: starsEarned,
        category,
        result,
      },
      meta: {
        gameId: String(game._id),
        opponentType: opponentType || 'engine',
        opponentId: resolvedOpponentId,
        opponentName: opponentName || null,
        outcomeReason,
      },
      dedupeKey: `chess-game-${String(game._id)}`,
    },
    userTz
  );

  return {
    game,
    profile,
    eloChange,
    eloAfter,
    eloBefore,
    newRating: eloAfter,
    gameId: game._id,
    category,
    isProvisional,
    starsEarned,
    totalStars: profile.totalStars,
  };
}

/**
 * Resign or abandon a game (stores partial game).
 */
export async function resignGame(payload) {
  return recordGame({ ...payload, outcomeReason: 'resignation' });
}

/**
 * Persist engine settings and board theme preferences per user in database (WP-R3 / Q3).
 */
export async function updateEngineSettings(
  userId,
  { engineLevel, adaptiveMode, boardTheme, applyBoardThemeToLearn }
) {
  const profile = await getOrCreateProfile(userId);
  if (typeof engineLevel === 'number') {
    const clamped = Math.max(1, Math.min(MAX_BOT_LEVEL, engineLevel));
    profile.engineLevel = clamped;
    profile.savedManualStrength = clamped;
  }
  if (typeof adaptiveMode === 'boolean') {
    profile.adaptiveMode = adaptiveMode;
  }
  if (typeof boardTheme === 'string') {
    if (!ALLOWED_BOARD_THEMES.has(boardTheme)) {
      throw ApiError.badRequest(`Unsupported board theme: ${boardTheme}`);
    }
    profile.boardTheme = boardTheme;
  }
  if (typeof applyBoardThemeToLearn === 'boolean') {
    profile.applyBoardThemeToLearn = applyBoardThemeToLearn;
  }
  await profile.save();
  return profile;
}

/**
 * One-time rating reset to 400 in Settings & Danger Zone (WP-R3).
 */
export async function resetChessRatingTo400(userId) {
  const profile = await getOrCreateProfile(userId);
  const defaultCat = { rating: 400, rd: 350, gamesPlayed: 0, wins: 0, losses: 0, draws: 0, bestRating: 400 };

  profile.bullet = { ...defaultCat };
  profile.blitz = { ...defaultCat };
  profile.rapid = { ...defaultCat };
  profile.rating = 400;
  profile.rd = 350;
  profile.bestRating = 400;
  profile.gamesPlayed = 0;
  profile.wins = 0;
  profile.losses = 0;
  profile.draws = 0;
  profile.currentStreak = 0;
  profile.puzzleStreak = 0;
  profile.bestPuzzleStreak = 0;
  profile.completedLessons = [];
  profile.masteredLessons = [];
  profile.lessonProgress = new Map();
  profile.oneTimeRatingResetUsed = true;
  profile.adaptiveMode = false;
  profile.engineLevel = 1;
  profile.savedManualStrength = 1;
  profile.botStars = new Map();
  profile.totalStars = 0;
  profile.characterStats = new Map();

  await profile.save();
  return profile;
}

/**
 * Fetch a player's chess stats + recent games.
 */
export async function getChessStats(userId) {
  const profile = await getOrCreateProfile(userId);

  const recentGames = await ChessGame.find({ userId })
    .sort({ createdAt: -1 })
    .limit(10)
    .select('result color opponentElo opponentType opponentId opponentName starsEarned timeControl category eloChange userEloBefore userEloAfter outcomeReason createdAt');

  const winRate = profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;

  return {
    profile: {
      rating: profile.rating,
      rd: profile.rd || 350,
      isProvisional: (profile.rd || 350) > 110,
      bestRating: profile.bestRating,
      gamesPlayed: profile.gamesPlayed,
      wins: profile.wins,
      losses: profile.losses,
      draws: profile.draws,
      winRate,
      currentStreak: profile.currentStreak,
      lastPlayedAt: profile.lastPlayedAt,
      bullet: profile.bullet,
      blitz: profile.blitz,
      rapid: profile.rapid,
      puzzleRating: profile.puzzleRating ?? 400,
      bestPuzzleRating: profile.bestPuzzleRating ?? 400,
      puzzleStreak: profile.puzzleStreak ?? 0,
      bestPuzzleStreak: profile.bestPuzzleStreak ?? 0,
      puzzlesSolved: profile.puzzlesSolved ?? 0,
      puzzlesAttempted: profile.puzzlesAttempted ?? 0,
      completedLessonsCount: profile.completedLessons?.length ?? 0,
      masteredLessonsCount: profile.masteredLessons?.length ?? 0,
      totalLessonsCount: CHESS_LESSONS.length,
      engineLevel: profile.engineLevel || 1,
      savedManualStrength: profile.savedManualStrength || profile.engineLevel || 1,
      adaptiveMode: profile.adaptiveMode || false,
      boardTheme: profile.boardTheme || 'slate_blue',
      applyBoardThemeToLearn: Boolean(profile.applyBoardThemeToLearn),
      oneTimeRatingResetUsed: profile.oneTimeRatingResetUsed || false,
      botStars: profile.botStars ? Object.fromEntries(profile.botStars) : {},
      totalStars: profile.totalStars || 0,
      characterStats: profile.characterStats ? Object.fromEntries(profile.characterStats) : {},
    },
    recentGames,
  };
}

/**
 * Get a single game by ID for analysis (WP5B).
 */
export async function getGameById(gameId, userId) {
  const game = await ChessGame.findOne({ _id: gameId, userId });
  if (!game) throw ApiError.notFound('Game not found');
  return game;
}
