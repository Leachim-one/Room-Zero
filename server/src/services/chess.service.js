import { Chess } from 'chess.js';
import { ChessGame } from '../models/ChessGame.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { DayLog } from '../models/DayLog.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';

// ─── ELO constants ────────────────────────────────────────────────────────────
const K_FACTOR_PROVISIONAL = 40; // < 30 games
const K_FACTOR_NORMAL = 20;
const K_FACTOR_ESTABLISHED = 10; // > 100 games

/** Compute Elo K-factor based on games played */
function kFactor(gamesPlayed) {
  if (gamesPlayed < 30) return K_FACTOR_PROVISIONAL;
  if (gamesPlayed < 100) return K_FACTOR_NORMAL;
  return K_FACTOR_ESTABLISHED;
}

/**
 * Compute new Elo rating after a game.
 * result: 1 = win, 0.5 = draw, 0 = loss
 */
export function computeElo(ratingA, ratingB, result, gamesPlayed) {
  const expected = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const k = kFactor(gamesPlayed);
  const newRating = Math.round(ratingA + k * (result - expected));
  return Math.max(400, Math.min(3200, newRating));
}

/** Get or create a chess profile for a user */
export async function getOrCreateProfile(userId) {
  let profile = await ChessProfile.findOne({ userId });
  if (!profile) {
    profile = await ChessProfile.create({ userId });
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
 * Save a completed game to MongoDB, update Elo, auto-check chess habit.
 *
 * payload: {
 *   userId, pgn, fen, moves, color, opponentElo, timeControl,
 *   result, outcomeReason, opponentType
 * }
 */
export async function recordGame(payload) {
  const { userId, pgn, fen, moves, color, opponentElo, timeControl, result, outcomeReason, opponentType } = payload;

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
  const eloBefore = profile.rating;
  const eloAfter = computeElo(eloBefore, opponentElo, score, profile.gamesPlayed);
  const eloChange = eloAfter - eloBefore;

  // Save game
  const game = await ChessGame.create({
    userId,
    pgn,
    fen,
    result,
    outcomeReason,
    color,
    opponentType: opponentType || 'engine',
    opponentElo,
    timeControl,
    moves,
    userEloBefore: eloBefore,
    userEloAfter: eloAfter,
    eloChange,
  });

  // Update profile
  profile.rating = eloAfter;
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
  if (eloAfter > (profile.bestRating || 1200)) profile.bestRating = eloAfter;
  profile.lastPlayedAt = new Date();
  await profile.save();

  // Auto-check chess habit in DayLog
  const todayStr = getTodayDateString('Africa/Lagos');
  await DayLog.findOneAndUpdate(
    { userId, date: todayStr },
    { $set: { 'checklist.chess': true }, $setOnInsert: { userId, date: todayStr } },
    { upsert: true }
  );

  return { game, profile, eloChange, eloAfter };
}

/**
 * Resign or abandon a game (stores partial game).
 */
export async function resignGame(payload) {
  return recordGame({ ...payload, outcomeReason: 'resignation' });
}

/**
 * Fetch a player's chess stats + recent games.
 */
export async function getChessStats(userId) {
  const profile = await getOrCreateProfile(userId);

  const recentGames = await ChessGame.find({ userId })
    .sort({ createdAt: -1 })
    .limit(10)
    .select('result color opponentElo timeControl eloChange eloAfter outcomeReason createdAt');

  const winRate = profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;

  return {
    profile: {
      rating: profile.rating,
      bestRating: profile.bestRating,
      gamesPlayed: profile.gamesPlayed,
      wins: profile.wins,
      losses: profile.losses,
      draws: profile.draws,
      winRate,
      currentStreak: profile.currentStreak,
      lastPlayedAt: profile.lastPlayedAt,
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
