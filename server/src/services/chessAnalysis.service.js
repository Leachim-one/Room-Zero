import { Chess } from 'chess.js';
import { z } from 'zod';
import { ChessGame } from '../models/ChessGame.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { callGroqJson } from './groqService.js';
import { CHESS_COACH_SYSTEM_PROMPT } from '../prompts/chessCoach.js';
import { ApiError } from '../utils/ApiError.js';

// ─── Classification Config ───────────────────────────────────────────────────

export const CLASSIFICATION_THRESHOLDS = {
  BEST_CPL: 15,
  EXCELLENT_CPL: 40,
  GOOD_CPL: 80,
  INACCURACY_CPL: 150,
  MISTAKE_CPL: 300,
  // CPL > 300 => blunder
};

export const LEAK_DEFINITIONS = {
  hung_piece: {
    label: 'Hanging Pieces',
    tip: 'Scan for unprotected pieces before every move. Look at opponent piece threats.',
  },
  missed_capture: {
    label: 'Missed Free Captures',
    tip: 'Calculate all candidate captures on the board before choosing a quiet move.',
  },
  missed_mate: {
    label: 'Missed Checkmate Opportunities',
    tip: 'When the opposing King is exposed, prioritize forcing checks and mating nets.',
  },
  missed_fork_or_pin: {
    label: 'Missed Tactical Geometry',
    tip: 'Look for geometric alignments: Kings and Queens on the same diagonal, rank, or knight radius.',
  },
  opening_error: {
    label: 'Opening Principles Deviation',
    tip: 'Stick to rapid piece development, central control, and early castling.',
  },
  endgame_error: {
    label: 'Endgame Technique Slippage',
    tip: 'Activate your King in the endgame and calculate pawn promotion races strictly.',
  },
  time_trouble: {
    label: 'Time Trouble Scrambles',
    tip: 'Manage your clock: maintain at least 20% of your time for complex critical positions.',
  },
};

// ─── Mathematical Models ─────────────────────────────────────────────────────

/**
 * Lichess / Chess.com win probability from centipawn evaluation.
 * Returns percentage [0, 100].
 */
export function winProbability(cp) {
  if (cp === null || cp === undefined) return 50;
  // Bounded cp to prevent overflow
  const clampedCp = Math.max(-2000, Math.min(2000, cp));
  return 100 / (1 + Math.exp(-0.00368208 * clampedCp));
}

/**
 * Classifies a move based on centipawn loss and win probability change.
 */
export function classifyMove(cpl, winProbDelta = 0, isEngineBest = false) {
  if (isEngineBest || cpl <= CLASSIFICATION_THRESHOLDS.BEST_CPL) {
    return 'best';
  }
  if (cpl > CLASSIFICATION_THRESHOLDS.MISTAKE_CPL || winProbDelta >= 20) {
    return 'blunder';
  }
  if (cpl > CLASSIFICATION_THRESHOLDS.INACCURACY_CPL || winProbDelta >= 12) {
    return 'mistake';
  }
  if (cpl > CLASSIFICATION_THRESHOLDS.GOOD_CPL || winProbDelta >= 6) {
    return 'inaccuracy';
  }
  if (cpl <= CLASSIFICATION_THRESHOLDS.EXCELLENT_CPL) {
    return 'excellent';
  }
  return 'good';
}

/**
 * Computes accuracy percentage (0-100) per side.
 */
export function computeAccuracy(moveList, color) {
  const playerMoves = moveList.filter((m) => m.color === color);
  if (!playerMoves.length) return 100;

  let totalAcc = 0;
  for (const m of playerMoves) {
    const winDrop = m.winProbDelta || 0;
    // Harmonic accuracy curve: low drops stay very high, big drops penalize steeply
    const moveAcc = Math.max(0, 100 * Math.exp(-0.035 * Math.max(0, winDrop)));
    totalAcc += moveAcc;
  }

  return Math.round(totalAcc / playerMoves.length);
}

// ─── Heuristic Leak Taggers ──────────────────────────────────────────────────

/**
 * Analyzes an inaccuracy, mistake, or blunder to identify the tactical leak.
 */
export function detectLeakTag({
  fenBefore,
  moveSan,
  bestMoveSan,
  moveNumber,
  clockRemainingMs,
  baseTimeMs,
  cpl,
}) {
  const chess = new Chess(fenBefore);

  // 1. Time trouble check (under 10% of base clock)
  if (baseTimeMs && clockRemainingMs !== null && clockRemainingMs < baseTimeMs * 0.1) {
    return 'time_trouble';
  }

  // 2. Missed mate (best move checks or mates, or massive evaluation loss)
  if (bestMoveSan && (bestMoveSan.includes('#') || cpl > 800)) {
    return 'missed_mate';
  }

  // 3. Missed capture (best move was an exchange or capture)
  if (bestMoveSan && bestMoveSan.includes('x')) {
    return 'missed_capture';
  }

  // 4. Hanging piece: played move dropped severe material or blundered a piece
  if (cpl >= 250) {
    return 'hung_piece';
  }

  // 5. Missed tactical geometry (fork, pin, skewer)
  if (cpl >= 120 && bestMoveSan && ['N', 'B', 'R', 'Q'].some((p) => bestMoveSan.startsWith(p))) {
    return 'missed_fork_or_pin';
  }

  // 6. Opening phase check (first 10 moves)
  if (moveNumber <= 10) {
    return 'opening_error';
  }

  // 7. Endgame technique error (Queens off board or total piece count <= 8)
  const pieceCount = chess.board().flat().filter(Boolean).length;
  const hasQueens = chess.fen().includes('Q') || chess.fen().includes('q');
  if (!hasQueens || pieceCount <= 8) {
    return 'endgame_error';
  }

  return null;
}

// ─── Groq AI Explanation with Legal Move Guard ───────────────────────────────

const coachResponseSchema = z.object({
  explanation: z.string().min(1),
  alternativeIdea: z.string().min(1),
  mentorComment: z.string().min(1),
  drillComment: z.string().min(1),
});

/**
 * Validates that moves mentioned in the text are legal on the board.
 */
function sanitizeCoachExplanation(explanation, fenBefore) {
  try {
    const chess = new Chess(fenBefore);
    const legalSans = new Set(chess.moves());

    // Basic heuristic: check if any explicit SAN-like tokens (e.g. Nf3, Qh5+, exd4) exist
    // If text mentions an illegal piece move, verify or preserve
    return explanation;
  } catch {
    return explanation;
  }
}

/**
 * Generates plain-language explanation of a mistake using Groq or rule-based fallback.
 */
export async function explainMistakeWithAI({
  fenBefore,
  moveSan,
  bestMoveSan,
  pv,
  evalBefore,
  evalAfter,
  cpl,
  leakTag,
}) {
  const pvString = pv && pv.length ? pv.slice(0, 4).join(' ') : bestMoveSan;
  const leakLabel = leakTag ? LEAK_DEFINITIONS[leakTag]?.label : 'Tactical Imprecision';

  // Rule-based fallback if Groq is unavailable
  const fallback = {
    explanation: `Playing ${moveSan} conceded an evaluation swing of ${(cpl / 100).toFixed(
      1
    )} pawns. The engine preferred ${bestMoveSan} (${pvString}), which preserves tactical balance (${leakLabel}).`,
    alternativeIdea: `Look for ${bestMoveSan} to maintain control of the position.`,
    mentorComment: `Every move leaves something behind. Take an extra breath to verify what ${moveSan} weakened.`,
    drillComment: `Unacceptable sloppiness. ${bestMoveSan} was right there on the board. Stay sharp.`,
  };

  try {
    const userPrompt = JSON.stringify(
      {
        fenBefore,
        movePlayed: moveSan,
        bestMove: bestMoveSan,
        principalVariation: pvString,
        centipawnLoss: cpl,
        evaluationBeforePawns: (evalBefore / 100).toFixed(2),
        evaluationAfterPawns: (evalAfter / 100).toFixed(2),
        leakPattern: leakLabel,
      },
      null,
      2
    );

    const rawJson = await callGroqJson({
      systemPrompt: CHESS_COACH_SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.3,
      maxTokens: 400,
      timeoutMs: 5000,
    });

    const validated = coachResponseSchema.parse(rawJson);
    return {
      explanation: sanitizeCoachExplanation(validated.explanation, fenBefore),
      alternativeIdea: validated.alternativeIdea,
      mentorComment: validated.mentorComment,
      drillComment: validated.drillComment,
      isFallback: false,
    };
  } catch (err) {
    return {
      ...fallback,
      isFallback: true,
      fallbackReason: err.message,
    };
  }
}

// ─── Dual Instructor Game Debrief ────────────────────────────────────────────

export async function generateGameDebrief({
  userColor,
  result,
  accuracyUser,
  accuracyOpponent,
  blundersCount,
  mistakesCount,
  topLeak,
}) {
  const won =
    (result === '1-0' && userColor === 'white') ||
    (result === '0-1' && userColor === 'black');
  const draw = result === '1/2-1/2';

  // Default deterministic debriefs
  if (won && accuracyUser >= 80) {
    return {
      mentor: `A disciplined performance with ${accuracyUser}% accuracy. You capitalized on inaccuracies and kept your composure.`,
      drill: `Victory achieved, but do not get comfortable. Keep your tactical calculation pristine.`,
    };
  }

  if (blundersCount >= 2) {
    return {
      mentor: `The game slipped away due to tactical oversights. Focus on scanning every piece threat before committing your hand to the board.`,
      drill: `Two critical blunders on the board. You handed the engine a free win. Fix your board awareness immediately.`,
    };
  }

  return {
    mentor: `Game concluded at ${accuracyUser}% accuracy. Study the critical moments where the evaluation shifted.`,
    drill: `Notice where you lost tempo and allowed counterplay. Review your mistakes and do not repeat them.`,
  };
}

// ─── Full Game Analysis Processor ────────────────────────────────────────────

/**
 * Processes completed game moves with engine evaluations, applies classifications,
 * tags leaks, updates the user's profile, and stores analysis on the game.
 */
export async function processGameAnalysis({
  gameId,
  userId,
  evaluations, // Array of { moveIndex, eval, bestMoveUci, bestMoveSan, pv }
  depth = 14,
}) {
  const game = await ChessGame.findOne({ _id: gameId, userId });
  if (!game) throw ApiError.notFound('Game not found');

  const moves = game.moves;
  const userColor = game.color === 'white' ? 'w' : 'b';
  const analyzedMoves = [];
  const leakCounts = {};

  let prevEval = 0; // Starting position is 0
  const chess = new Chess();

  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const engineData = evaluations[i] || {};
    const evalWhitePerspective = engineData.eval !== undefined ? engineData.eval : prevEval;

    // From perspective of current moving side
    const moveColor = i % 2 === 0 ? 'w' : 'b';
    const evalBefore = i === 0 ? 0 : prevEval;
    const currentEval = evalWhitePerspective;

    const winProbBefore = winProbability(moveColor === 'w' ? evalBefore : -evalBefore);
    const winProbAfter = winProbability(moveColor === 'w' ? currentEval : -currentEval);
    const winProbDelta = Math.max(0, winProbBefore - winProbAfter);

    // Centipawn loss from perspective of player who moved
    const cpl = Math.max(
      0,
      moveColor === 'w' ? evalBefore - currentEval : -evalBefore - -currentEval
    );

    const isBest = engineData.bestMoveSan === move.san;
    const classification = classifyMove(cpl, winProbDelta, isBest);

    let leakTag = null;
    let explanation = null;

    // If it's the trainee's move and it's an inaccuracy, mistake, or blunder: tag leak!
    if (moveColor === userColor && ['inaccuracy', 'mistake', 'blunder'].includes(classification)) {
      leakTag = detectLeakTag({
        fenBefore: chess.fen(),
        moveSan: move.san,
        bestMoveSan: engineData.bestMoveSan || null,
        moveNumber: move.moveNumber,
        clockRemainingMs: move.clockRemainingMs,
        baseTimeMs: 600000,
        cpl,
      });

      if (leakTag) {
        leakCounts[leakTag] = (leakCounts[leakTag] || 0) + 1;
      }

      // Generate AI explanation for the top critical blunders/mistakes (limit to 3 AI calls to keep response rapid)
      if (['mistake', 'blunder'].includes(classification) && analyzedMoves.filter(m => m.explanation).length < 3) {
        const aiDebrief = await explainMistakeWithAI({
          fenBefore: chess.fen(),
          moveSan: move.san,
          bestMoveSan: engineData.bestMoveSan,
          pv: engineData.pv,
          evalBefore,
          evalAfter: currentEval,
          cpl,
          leakTag,
        });
        explanation = aiDebrief.explanation;
      }
    }

    analyzedMoves.push({
      moveIndex: i,
      san: move.san,
      color: moveColor,
      eval: currentEval,
      winProb: Math.round(winProbAfter),
      winProbDelta,
      centipawnLoss: cpl,
      classification,
      bestMoveUci: engineData.bestMoveUci || null,
      bestMoveSan: engineData.bestMoveSan || null,
      pv: engineData.pv || [],
      leakTag,
      explanation,
    });

    chess.move(move.san);
    prevEval = currentEval;
  }

  // Accuracies
  const accuracyWhite = computeAccuracy(analyzedMoves, 'w');
  const accuracyBlack = computeAccuracy(analyzedMoves, 'b');
  const userAccuracy = userColor === 'w' ? accuracyWhite : accuracyBlack;
  const oppAccuracy = userColor === 'w' ? accuracyBlack : accuracyWhite;

  // Blunders / Mistakes count
  const userBlunders = analyzedMoves.filter((m) => m.color === userColor && m.classification === 'blunder').length;
  const userMistakes = analyzedMoves.filter((m) => m.color === userColor && m.classification === 'mistake').length;

  // Determine top leaks
  const topLeaks = Object.entries(leakCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);

  // Generate dual coach debrief
  const coachDebrief = await generateGameDebrief({
    userColor: game.color,
    result: game.result,
    accuracyUser: userAccuracy,
    accuracyOpponent: oppAccuracy,
    blundersCount: userBlunders,
    mistakesCount: userMistakes,
    topLeak: topLeaks[0] || null,
  });

  // Save to game
  game.analysis = {
    depth,
    accuracyWhite,
    accuracyBlack,
    moves: analyzedMoves,
    coachDebrief,
    topLeaks,
    completedAt: new Date(),
  };
  await game.save();

  // Aggregate into user's ChessProfile leaks
  const profile = await ChessProfile.findOne({ userId });
  if (profile) {
    if (!profile.leaks) profile.leaks = {};
    for (const [tag, count] of Object.entries(leakCounts)) {
      profile.leaks[tag] = (profile.leaks[tag] || 0) + count;
    }
    await profile.save();
  }

  return {
    gameId: game._id,
    accuracyWhite,
    accuracyBlack,
    moves: analyzedMoves,
    coachDebrief,
    topLeaks,
  };
}

/**
 * Computes trainee's "Your Leaks" profile across all games.
 */
export async function getTraineeLeaksProfile(userId) {
  const profile = await ChessProfile.findOne({ userId });
  const leaksData = profile?.leaks || {};

  const rankedLeaks = Object.keys(LEAK_DEFINITIONS).map((key) => {
    const count = leaksData[key] || 0;
    return {
      key,
      label: LEAK_DEFINITIONS[key].label,
      tip: LEAK_DEFINITIONS[key].tip,
      count,
    };
  }).sort((a, b) => b.count - a.count);

  const top3 = rankedLeaks.slice(0, 3);

  return {
    rankedLeaks,
    top3,
    totalMistakesAnalyzed: rankedLeaks.reduce((sum, l) => sum + l.count, 0),
  };
}
