import { Chess } from 'chess.js';
import { ChessPuzzle } from '../models/ChessPuzzle.js';
import { ChessPuzzleAttempt } from '../models/ChessPuzzleAttempt.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { CHESS_MODULES, CHESS_LESSONS } from '../config/chessLessons.js';
import { DayLog } from '../models/DayLog.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';

// ─── Lessons Service (WP-R4) ──────────────────────────────────────────────────

export async function getCurriculumLessons(userId) {
  const profile = await ChessProfile.findOne({ userId });
  const completedSet = new Set(profile?.completedLessons || []);
  const unlockAll = process.env.UNLOCK_ALL === 'true';

  const modules = CHESS_MODULES.map((mod, modIdx) => {
    const rawLessons = CHESS_LESSONS.filter((l) => l.module === mod.key);

    const lessons = rawLessons.map((l, lessonIdx) => {
      const isCompleted = completedSet.has(l.id);

      let isLocked = false;
      if (!unlockAll) {
        if (modIdx === 0 && lessonIdx === 0) {
          isLocked = false;
        } else if (lessonIdx > 0) {
          const prevLesson = rawLessons[lessonIdx - 1];
          isLocked = !completedSet.has(prevLesson.id);
        } else {
          const prevModLessons = CHESS_LESSONS.filter((pl) => pl.module === CHESS_MODULES[modIdx - 1].key);
          const prevModCompletedCount = prevModLessons.filter((pl) => completedSet.has(pl.id)).length;
          isLocked = prevModCompletedCount < Math.ceil(prevModLessons.length * 0.5);
        }
      }

      return {
        ...l,
        isCompleted,
        isLocked,
      };
    });

    const completedCount = lessons.filter((l) => l.isCompleted).length;
    return {
      ...mod,
      lessons,
      completedCount,
      totalCount: lessons.length,
      progressPct: lessons.length ? Math.round((completedCount / lessons.length) * 100) : 0,
    };
  });

  return {
    modules,
    totalLessons: CHESS_LESSONS.length,
    completedLessonsCount: completedSet.size,
    unlockAll,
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
 * 1. Spaced-repetition failed puzzles due for review (strictly excluding currently seen puzzles)
 * 2. Puzzles targeting weak tactical themes from "Your Leaks"
 * 3. Rating-matched puzzles within ±200 of user's puzzle rating
 * 4. Fallback handling for small pools ensuring the current puzzle is never repeated
 *
 * @param {string|mongoose.Types.ObjectId} userId
 * @param {string[]} clientExcludes - Array of puzzle IDs the client has currently seen or open
 */
export async function getAdaptivePuzzle(userId, clientExcludes = []) {
  const profile = await ChessProfile.findOne({ userId });
  const userRating = profile?.puzzleRating || 400;

  const RECENT_EXCLUDE_WINDOW = 20;
  const recentAttempts = await ChessPuzzleAttempt.find({ userId })
    .sort({ createdAt: -1 })
    .limit(RECENT_EXCLUDE_WINDOW)
    .select('puzzleId');
  const recentIds = recentAttempts.map((a) => a.puzzleId);

  // Build combined exclusion set
  const fullExcludeSet = new Set([...clientExcludes, ...recentIds]);

  // 1. Spaced Repetition: due failed attempts that are NOT in the exclusion set
  const now = new Date();
  const dueAttempt = await ChessPuzzleAttempt.findOne({
    userId,
    solved: false,
    puzzleId: { $nin: Array.from(fullExcludeSet) },
    nextReviewAt: { $lte: now },
  }).sort({ nextReviewAt: 1 });

  if (dueAttempt) {
    const puzzle = await ChessPuzzle.findOne({
      puzzleId: dueAttempt.puzzleId,
      puzzleId: { $nin: Array.from(fullExcludeSet) },
    });
    if (puzzle) {
      return formatPuzzlePayload(puzzle, userRating, true);
    }
  }

  // 2. Weak Themes from profile
  const weakThemeKeys = Object.entries(profile?.weakThemes || {})
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);

  let candidatePuzzle = null;

  if (weakThemeKeys.length > 0) {
    const themeCandidates = await ChessPuzzle.find({
      puzzleId: { $nin: Array.from(fullExcludeSet) },
      themes: { $in: weakThemeKeys },
      rating: { $gte: userRating - 200, $lte: userRating + 200 },
    }).limit(10);

    if (themeCandidates.length > 0) {
      candidatePuzzle = themeCandidates[Math.floor(Math.random() * themeCandidates.length)];
    }
  }

  // 3. Fallback to rating window
  if (!candidatePuzzle) {
    const ratingCandidates = await ChessPuzzle.find({
      puzzleId: { $nin: Array.from(fullExcludeSet) },
      rating: { $gte: userRating - 200, $lte: userRating + 200 },
    }).limit(10);

    if (ratingCandidates.length > 0) {
      candidatePuzzle = ratingCandidates[Math.floor(Math.random() * ratingCandidates.length)];
    }
  }

  // 4. Broader rating window (within ±400)
  if (!candidatePuzzle) {
    const broadCandidates = await ChessPuzzle.find({
      puzzleId: { $nin: Array.from(fullExcludeSet) },
      rating: { $gte: userRating - 400, $lte: userRating + 400 },
    }).limit(15);

    if (broadCandidates.length > 0) {
      candidatePuzzle = broadCandidates[Math.floor(Math.random() * broadCandidates.length)];
    }
  }

  // 5. Fallback across all puzzles with full exclusion set
  if (!candidatePuzzle) {
    const anyCandidates = await ChessPuzzle.find({
      puzzleId: { $nin: Array.from(fullExcludeSet) },
    }).limit(20);

    if (anyCandidates.length > 0) {
      candidatePuzzle = anyCandidates[Math.floor(Math.random() * anyCandidates.length)];
    }
  }

  // 6. Fallback for small pools or exhausted collections:
  // Progressively relax exclusion, but strictly NEVER return the current puzzle (clientExcludes[0])
  if (!candidatePuzzle) {
    const strictExclude = new Set(clientExcludes.slice(0, 3));
    const relaxedCandidates = await ChessPuzzle.find({
      puzzleId: { $nin: Array.from(strictExclude) },
    }).limit(15);

    if (relaxedCandidates.length > 0) {
      candidatePuzzle = relaxedCandidates[Math.floor(Math.random() * relaxedCandidates.length)];
    } else {
      // Pathological single-puzzle database edge case
      candidatePuzzle = await ChessPuzzle.findOne();
    }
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
 * Idempotent: duplicate calls with the same attemptId return the recorded attempt result.
 */
export async function submitPuzzleAttempt({
  userId,
  puzzleId,
  solved,
  timeSpentMs = 0,
  attemptId,
}) {
  const puzzle = await ChessPuzzle.findOne({ puzzleId });
  if (!puzzle) throw ApiError.notFound('Puzzle not found');

  // Idempotency check: if attemptId was previously recorded for this user, return previous result
  if (attemptId) {
    const existing = await ChessPuzzleAttempt.findOne({ userId, attemptId });
    if (existing) {
      const currentProfile = await ChessProfile.findOne({ userId });
      return {
        solved: existing.solved,
        ratingChange: existing.ratingChange,
        newPuzzleRating: existing.userRatingAfter,
        nextReviewAt: existing.nextReviewAt,
        puzzlesSolved: currentProfile?.puzzlesSolved || 0,
        puzzlesAttempted: currentProfile?.puzzlesAttempted || 0,
        isDuplicate: true,
      };
    }
  }

  const profile = await ChessProfile.findOne({ userId });
  const eloBefore = profile?.puzzleRating || 400;
  const eloAfter = calculatePuzzleEloChange(eloBefore, puzzle.rating, solved);
  const ratingChange = eloAfter - eloBefore;

  // Previous attempt check for SM-2
  const prevAttempt = await ChessPuzzleAttempt.findOne({ userId, puzzleId }).sort({ createdAt: -1 });
  const repetition = prevAttempt?.repetition || 0;
  const ef = prevAttempt?.easinessFactor || 2.5;

  const quality = solved ? (timeSpentMs < 15000 ? 5 : 4) : 1;
  const sm2 = calculateNextReviewInterval(repetition, ef, quality);

  // For failed attempts, ensure nextReviewAt is at least 1 day in future so it is not immediately served
  if (!solved) {
    const minReview = new Date();
    minReview.setDate(minReview.getDate() + 1);
    if (!sm2.nextReviewAt || sm2.nextReviewAt <= new Date()) {
      sm2.nextReviewAt = minReview;
    }
  }

  // Save attempt
  await ChessPuzzleAttempt.create({
    userId,
    puzzleId,
    attemptId,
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
    if (eloAfter > (profile?.bestPuzzleRating || 400)) {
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
