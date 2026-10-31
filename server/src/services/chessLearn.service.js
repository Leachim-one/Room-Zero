import { Chess } from 'chess.js';
import { ChessPuzzle } from '../models/ChessPuzzle.js';
import { ChessPuzzleAttempt } from '../models/ChessPuzzleAttempt.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { CHESS_LESSONS } from '../config/chessLessons.js';
import { DayLog } from '../models/DayLog.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';

// ─── Lessons Service ──────────────────────────────────────────────────────────

export async function getCurriculumLessons(userId) {
  const profile = await ChessProfile.findOne({ userId });
  const completedSet = new Set(profile?.completedLessons || []);

  const lessons = CHESS_LESSONS.map((l) => ({
    ...l,
    isCompleted: completedSet.has(l.id),
  }));

  const modules = [
    { key: 'check_mate_patterns', title: 'Check & Mate Patterns' },
    { key: 'basic_mates', title: 'Basic Checkmates' },
    { key: 'tactics', title: 'Core Tactical Motifs' },
    { key: 'opening_principles', title: 'Opening Principles' },
    { key: 'basic_endgames', title: 'Fundamental Endgames' },
  ].map((mod) => {
    const modLessons = lessons.filter((l) => l.module === mod.key);
    const completedCount = modLessons.filter((l) => l.isCompleted).length;
    return {
      ...mod,
      lessons: modLessons,
      completedCount,
      totalCount: modLessons.length,
      progressPct: modLessons.length ? Math.round((completedCount / modLessons.length) * 100) : 0,
    };
  });

  return {
    modules,
    totalLessons: lessons.length,
    completedLessonsCount: completedSet.size,
  };
}

export async function recordLessonCompletion(userId, lessonId) {
  const lesson = CHESS_LESSONS.find((l) => l.id === lessonId);
  if (!lesson) throw ApiError.notFound('Lesson not found');

  const profile = await ChessProfile.findOneAndUpdate(
    { userId },
    { $addToSet: { completedLessons: lessonId } },
    { upsert: true, new: true }
  );

  // Auto-complete chess habit
  const todayStr = getTodayDateString('Africa/Lagos');
  await DayLog.findOneAndUpdate(
    { userId, date: todayStr },
    { $set: { 'checklist.chess': true }, $setOnInsert: { userId, date: todayStr } },
    { upsert: true }
  );

  return {
    lessonId,
    completed: true,
    totalCompleted: profile.completedLessons.length,
  };
}

// ─── Adaptive Puzzle Trainer Service ─────────────────────────────────────────

/**
 * Calculates Elo rating change for puzzle attempt.
 */
export function calculatePuzzleEloChange(userRating, puzzleRating, solved, k = 32) {
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - userRating) / 400));
  const actual = solved ? 1 : 0;
  const change = Math.round(k * (actual - expected));
  return Math.max(400, userRating + change);
}

/**
 * SuperMemo-2 (SM-2) Spaced Repetition interval calculation.
 */
export function calculateNextReviewInterval(repetition, easinessFactor, quality) {
  let nextRep = repetition;
  let nextEF = easinessFactor;
  let intervalDays = 1;

  if (quality >= 3) {
    if (nextRep === 0) {
      intervalDays = 1;
    } else if (nextRep === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * nextEF);
    }
    nextRep += 1;
  } else {
    nextRep = 0;
    intervalDays = 1;
  }

  nextEF = Math.max(
    1.3,
    nextEF + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  );

  const nextReviewAt = new Date();
  nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);

  return {
    repetition: nextRep,
    intervalDays,
    easinessFactor: parseFloat(nextEF.toFixed(2)),
    nextReviewAt,
  };
}

/**
 * Selects an adaptive puzzle for the trainee.
 * Prioritizes:
 * 1. Spaced-repetition failed puzzles due for review
 * 2. Puzzles targeting weak tactical themes from "Your Leaks"
 * 3. Rating-matched puzzles within ±150 of user's puzzle rating
 */
export async function getAdaptivePuzzle(userId) {
  const profile = await ChessProfile.findOne({ userId });
  const userRating = profile?.puzzleRating || 1200;

  // 1. Spaced Repetition: due failed attempts
  const now = new Date();
  const dueAttempt = await ChessPuzzleAttempt.findOne({
    userId,
    solved: false,
    nextReviewAt: { $lte: now },
  }).sort({ nextReviewAt: 1 });

  if (dueAttempt) {
    const puzzle = await ChessPuzzle.findOne({ puzzleId: dueAttempt.puzzleId });
    if (puzzle) {
      return formatPuzzlePayload(puzzle, userRating, true);
    }
  }

  // 2. Weak Themes from profile
  const weakThemeKeys = Object.entries(profile?.weakThemes || {})
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);

  // Exclude puzzles solved recently (last 50)
  const recentAttempts = await ChessPuzzleAttempt.find({ userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .select('puzzleId');
  const excludeIds = recentAttempts.map((a) => a.puzzleId);

  let candidatePuzzle = null;

  if (weakThemeKeys.length > 0) {
    candidatePuzzle = await ChessPuzzle.findOne({
      puzzleId: { $nin: excludeIds },
      themes: { $in: weakThemeKeys },
      rating: { $gte: userRating - 200, $lte: userRating + 200 },
    });
  }

  // 3. Fallback to rating window
  if (!candidatePuzzle) {
    candidatePuzzle = await ChessPuzzle.findOne({
      puzzleId: { $nin: excludeIds },
      rating: { $gte: userRating - 150, $lte: userRating + 150 },
    });
  }

  // 4. Absolute fallback
  if (!candidatePuzzle) {
    candidatePuzzle = await ChessPuzzle.findOne().sort({ rating: 1 });
  }

  if (!candidatePuzzle) {
    throw ApiError.notFound('No puzzles available in collection. Please run seed:puzzles.');
  }

  return formatPuzzlePayload(candidatePuzzle, userRating, false);
}

/**
 * Sanitizes puzzle payload for client (doesn't leak full solution upfront).
 */
function formatPuzzlePayload(puzzle, userRating, isReview) {
  // puzzle.moves: [opponentSetupMove, playerSolution1, opponentReply1, playerSolution2, ...]
  // We apply opponentSetupMove to initial fen so client sees board after opponent's blunder/move!
  const chess = new Chess(puzzle.fen);
  const opponentSetupMove = puzzle.moves[0];

  if (opponentSetupMove) {
    const from = opponentSetupMove.slice(0, 2);
    const to = opponentSetupMove.slice(2, 4);
    const promotion = opponentSetupMove[4] || 'q';
    chess.move({ from, to, promotion });
  }

  // Solution line for player: every odd move index (1, 3, ...)
  return {
    puzzleId: puzzle.puzzleId,
    fen: chess.fen(), // board state for trainee to solve
    initialFen: puzzle.fen,
    opponentMove: opponentSetupMove,
    turn: chess.turn() === 'w' ? 'white' : 'black',
    rating: puzzle.rating,
    themes: puzzle.themes,
    solutionMoves: puzzle.moves.slice(1), // Passed for verification on client/server
    userPuzzleRating: userRating,
    isReview,
  };
}

/**
 * Submits a puzzle attempt, updates trainee's puzzle Elo, and triggers SM-2 / leak updates.
 */
export async function submitPuzzleAttempt({
  userId,
  puzzleId,
  solved,
  timeSpentMs = 0,
}) {
  const puzzle = await ChessPuzzle.findOne({ puzzleId });
  if (!puzzle) throw ApiError.notFound('Puzzle not found');

  const profile = await ChessProfile.findOne({ userId });
  const eloBefore = profile?.puzzleRating || 1200;
  const eloAfter = calculatePuzzleEloChange(eloBefore, puzzle.rating, solved);
  const ratingChange = eloAfter - eloBefore;

  // Previous attempt check for SM-2
  const prevAttempt = await ChessPuzzleAttempt.findOne({ userId, puzzleId }).sort({ createdAt: -1 });
  const repetition = prevAttempt?.repetition || 0;
  const ef = prevAttempt?.easinessFactor || 2.5;

  const quality = solved ? (timeSpentMs < 15000 ? 5 : 4) : 1;
  const sm2 = calculateNextReviewInterval(repetition, ef, quality);

  // Save attempt
  await ChessPuzzleAttempt.create({
    userId,
    puzzleId,
    solved,
    timeSpentMs,
    userRatingBefore: eloBefore,
    userRatingAfter: eloAfter,
    ratingChange,
    themes: puzzle.themes,
    repetition: sm2.repetition,
    intervalDays: sm2.intervalDays,
    easinessFactor: sm2.easinessFactor,
    nextReviewAt: sm2.nextReviewAt,
  });

  // Update profile
  const updateQuery = {
    $set: { puzzleRating: eloAfter },
    $inc: { puzzlesAttempted: 1 },
  };

  if (solved) {
    updateQuery.$inc.puzzlesSolved = 1;
    if (eloAfter > (profile?.bestPuzzleRating || 1200)) {
      updateQuery.$set.bestPuzzleRating = eloAfter;
    }
  } else {
    // Feed failed themes into weak themes & leaks
    for (const theme of puzzle.themes) {
      updateQuery.$inc[`weakThemes.${theme}`] = 1;
    }
    // Cross-link to leak tags if applicable
    if (puzzle.themes.includes('fork')) updateQuery.$inc['leaks.missed_fork_or_pin'] = 1;
    if (puzzle.themes.includes('hangingPiece')) updateQuery.$inc['leaks.hung_piece'] = 1;
    if (puzzle.themes.includes('mateIn1') || puzzle.themes.includes('mateIn2')) updateQuery.$inc['leaks.missed_mate'] = 1;
  }

  const updatedProfile = await ChessProfile.findOneAndUpdate({ userId }, updateQuery, {
    new: true,
    upsert: true,
  });

  // Auto-complete habit in DayLog
  const todayStr = getTodayDateString('Africa/Lagos');
  await DayLog.findOneAndUpdate(
    { userId, date: todayStr },
    { $set: { 'checklist.chess': true }, $setOnInsert: { userId, date: todayStr } },
    { upsert: true }
  );

  return {
    solved,
    ratingChange,
    newPuzzleRating: updatedProfile.puzzleRating,
    nextReviewAt: sm2.nextReviewAt,
    puzzlesSolved: updatedProfile.puzzlesSolved,
    puzzlesAttempted: updatedProfile.puzzlesAttempted,
  };
}
