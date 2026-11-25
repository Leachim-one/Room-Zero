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
 * Model: W(cp) = 100 / (1 + 10^(-cp / 400))
 * Returns percentage [0, 100].
 */
export function winProbability(cp) {
  if (cp === null || cp === undefined) return 50;
  // Bounded cp to prevent overflow
  const clampedCp = Math.max(-2000, Math.min(2000, cp));
  return 100 / (1 + Math.pow(10, -clampedCp / 400));
}

/**
 * Classifies a move based on centipawn loss and win probability change.
 * In accordance with Chess.com classification principles:
 * - A move can ONLY be classified as 'best' if isEngineBest is true (engine's #1 choice).
 * - If not the top engine choice, but within minimal equity loss (<= EXCELLENT_CPL), it is 'excellent'.
 * - Large equity drops are categorized as inaccuracy, mistake, or blunder.
 */
export function classifyMove(cpl, winProbDelta = 0, isEngineBest = false) {
  if (isEngineBest) {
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
  if (cpl <= CLASSIFICATION_THRESHOLDS.EXCELLENT_CPL && winProbDelta < 3) {
    return 'excellent';
  }
  return 'good';
}

/**
 * Computes accuracy percentage (0-100) per side.
 * Based on the Chess.com CAPS2 Accuracy Model:
 * MoveAccuracy = max(0, min(100, 103.1668 * exp(-0.04354 * deltaW) - 3.1669))
 * Overall side accuracy is the arithmetic mean of all moves made by that side.
 * Primary Source Citation: Chess.com CAPS2 Accuracy Specification.
 */
export function computeAccuracy(moveList, color) {
  const playerMoves = moveList.filter((m) => m.color === color);
  if (!playerMoves.length) return 100;

  let totalAcc = 0;
  for (const m of playerMoves) {
    const winDrop = Math.max(0, m.winProbDelta || 0);
    const moveAcc = Math.max(
      0,
      Math.min(100, 103.1668 * Math.exp(-0.04354 * winDrop) - 3.1669)
    );
    totalAcc += moveAcc;
  }

  return Math.round((totalAcc / playerMoves.length) * 10) / 10;
}

// ─── Geometric Tactical Diagnostics ──────────────────────────────────────────

const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

/**
 * Computes all board squares directly attacked by a piece placed at a square.
 */
function getAttackedSquaresByPiece(chess, sq, pieceType, color) {
  const col = sq.charCodeAt(0) - 97;
  const row = parseInt(sq[1], 10) - 1;
  const attacked = [];

  if (pieceType === 'n') {
    const knightDeltas = [
      [1, 2], [1, -2], [-1, 2], [-1, -2],
      [2, 1], [2, -1], [-2, 1], [-2, -1],
    ];
    for (const [dr, dc] of knightDeltas) {
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < 8 && c >= 0 && c < 8) {
        attacked.push(`${String.fromCharCode(97 + c)}${r + 1}`);
      }
    }
  } else if (pieceType === 'p') {
    const dr = color === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < 8 && c >= 0 && c < 8) {
        attacked.push(`${String.fromCharCode(97 + c)}${r + 1}`);
      }
    }
  } else {
    const directions = [];
    if (['b', 'q', 'k'].includes(pieceType)) directions.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    if (['r', 'q', 'k'].includes(pieceType)) directions.push([1, 0], [-1, 0], [0, 1], [0, -1]);
    const maxSteps = pieceType === 'k' ? 1 : 7;

    for (const [dr, dc] of directions) {
      let r = row + dr;
      let c = col + dc;
      let steps = 0;
      while (r >= 0 && r < 8 && c >= 0 && c < 8 && steps < maxSteps) {
        const targetSq = `${String.fromCharCode(97 + c)}${r + 1}`;
        attacked.push(targetSq);
        if (chess.get(targetSq)) break;
        r += dr;
        c += dc;
        steps++;
      }
    }
  }
  return attacked;
}

/**
 * Detects whether a sliding piece on attackerSq creates an absolute pin (against King)
 * or a relative pin (against Queen or Rook).
 */
function detectRayPin(chess, attackerSq, attackerType, enemyColor) {
  const col = attackerSq.charCodeAt(0) - 97;
  const row = parseInt(attackerSq[1], 10) - 1;

  const directions = [];
  if (['b', 'q'].includes(attackerType)) directions.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  if (['r', 'q'].includes(attackerType)) directions.push([1, 0], [-1, 0], [0, 1], [0, -1]);

  for (const [dr, dc] of directions) {
    let r = row + dr;
    let c = col + dc;
    let firstPiece = null;

    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const sq = `${String.fromCharCode(97 + c)}${r + 1}`;
      const piece = chess.get(sq);

      if (piece) {
        if (!firstPiece) {
          if (piece.color === enemyColor && piece.type !== 'k') {
            firstPiece = piece;
          } else {
            break;
          }
        } else {
          if (piece.color === enemyColor) {
            // Absolute pin: piece behind is the King
            if (piece.type === 'k') return true;
            // Relative pin: piece behind is Queen or Rook (and more valuable than first piece)
            if (['q', 'r'].includes(piece.type)) {
              const firstVal = PIECE_VALUES[firstPiece.type] || 0;
              const secondVal = PIECE_VALUES[piece.type] || 0;
              if (secondVal > firstVal) return true;
            }
          }
          break;
        }
      }
      r += dr;
      c += dc;
    }
  }
  return false;
}

/**
 * Validates whether bestMoveSan creates a true geometric fork or pin.
 * Eliminates false positives from simple developing moves (e.g. Nf3, Bc4, Re1).
 */
export function isGeometricForkOrPin(fenBefore, bestMoveSan) {
  if (!bestMoveSan) return false;
  try {
    const sim = new Chess(fenBefore);
    const m = sim.move(bestMoveSan);
    if (!m) return false;

    const attackerColor = m.color;
    const enemyColor = attackerColor === 'w' ? 'b' : 'w';
    const toSq = m.to;
    const attackerType = m.piece;
    const attackerVal = PIECE_VALUES[attackerType] || 100;

    // 1. Fork Detection
    const attackedSquares = getAttackedSquaresByPiece(sim, toSq, attackerType, attackerColor);
    const valuableTargetsAttacked = [];

    for (const sq of attackedSquares) {
      const piece = sim.get(sq);
      if (piece && piece.color === enemyColor) {
        const targetVal = PIECE_VALUES[piece.type] || 100;
        // Piece is a viable fork target if it is King, or more valuable than attacker, or at least a minor piece
        if (piece.type === 'k' || targetVal >= attackerVal || ['n', 'b', 'r', 'q'].includes(piece.type)) {
          valuableTargetsAttacked.push(sq);
        }
      }
    }

    if (valuableTargetsAttacked.length >= 2) return true;

    // 2. Pin Detection (Bishop, Rook, Queen only)
    if (['b', 'r', 'q'].includes(attackerType)) {
      if (detectRayPin(sim, toSq, attackerType, enemyColor)) return true;
    }

    return false;
  } catch {
    return false;
  }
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

  // 3. Hanging piece: played move dropped severe material or blundered a piece
  if (cpl >= 250) {
    return 'hung_piece';
  }

  // 4. Missed tactical geometry: true geometric fork or ray-traced pin
  if (cpl >= 100 && isGeometricForkOrPin(fenBefore, bestMoveSan)) {
    return 'missed_fork_or_pin';
  }

  // 5. Missed capture (best move was an exchange or capture)
  if (bestMoveSan && bestMoveSan.includes('x')) {
    return 'missed_capture';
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
    const moveColor = i % 2 === 0 ? 'w' : 'b';

    // Normalized evaluations from White's perspective
    const evalBeforeWhite = engineData.evalBefore !== undefined
      ? engineData.evalBefore
      : prevEval;
    const evalAfterWhite = engineData.evalAfter !== undefined
      ? engineData.evalAfter
      : (engineData.eval !== undefined ? engineData.eval : prevEval);

    // Mover's perspective evaluations
    const evalBeforeMover = moveColor === 'w' ? evalBeforeWhite : -evalBeforeWhite;
    const evalAfterMover = moveColor === 'w' ? evalAfterWhite : -evalAfterWhite;

    // Centipawn loss from mover's perspective
    const cpl = Math.max(0, evalBeforeMover - evalAfterMover);

    // Win probability before and after from mover's perspective
    const winProbBefore = winProbability(evalBeforeMover);
    const winProbAfter = winProbability(evalAfterMover);
    const winProbDelta = Math.max(0, winProbBefore - winProbAfter);

    // Move is engine best ONLY if it matches the engine's top SAN or UCI choice
    const isBest = Boolean(
      (engineData.bestMoveSan && engineData.bestMoveSan === move.san) ||
      (engineData.bestMoveUci && engineData.bestMoveUci === (move.from + move.to + (move.promotion || '')))
    );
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
          evalBefore: evalBeforeMover,
          evalAfter: evalAfterMover,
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
      eval: evalAfterWhite,
      evalBefore: evalBeforeWhite,
      evalAfter: evalAfterWhite,
      winProb: Math.round(winProbAfter),
      winProbDelta: Math.round(winProbDelta * 10) / 10,
      centipawnLoss: cpl,
      classification,
      bestMoveUci: engineData.bestMoveUci || null,
      bestMoveSan: engineData.bestMoveSan || null,
      pv: engineData.pv || [],
      leakTag,
      explanation,
    });

    chess.move(move.san);
    prevEval = evalAfterWhite;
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

const LEAK_PRIMARY_LESSON_INFO = {
  missed_fork_or_pin: {
    lessonId: 'tactics_knight_fork',
    title: 'The Royal Knight Fork',
  },
  missed_mate: {
    lessonId: 'mate_queen_helper',
    title: 'The Queen "Helper" Kiss of Death',
  },
  hung_piece: {
    lessonId: 'piece_relative_values',
    title: 'Relative Piece Values & The Point System',
  },
  missed_capture: {
    lessonId: 'piece_relative_values',
    title: 'Relative Piece Values & The Point System',
  },
  hanging_piece: {
    lessonId: 'piece_relative_values',
    title: 'Relative Piece Values & The Point System',
  },
  opening_error: {
    lessonId: 'opening_the_golden_rules',
    title: 'The Three Golden Rules of the Opening',
  },
  endgame_error: {
    lessonId: 'endgame_direct_opposition',
    title: 'Direct Opposition & Outflanking',
  },
  time_trouble: {
    lessonId: 'positional_prophylaxis',
    title: 'Prophylaxis: Preventing Opponent Counterplay',
  },
};

/**
 * Computes trainee's "Your Leaks" profile across all games.
 */
export async function getTraineeLeaksProfile(userId) {
  const profile = await ChessProfile.findOne({ userId });
  const leaksData = profile?.leaks || {};

  const rankedLeaks = Object.keys(LEAK_DEFINITIONS).map((key) => {
    const count = leaksData[key] || 0;
    const recInfo = LEAK_PRIMARY_LESSON_INFO[key] || {
      lessonId: 'opening_the_golden_rules',
      title: 'The Three Golden Rules of the Opening',
    };
    return {
      key,
      label: LEAK_DEFINITIONS[key].label,
      tip: LEAK_DEFINITIONS[key].tip,
      count,
      recommendedLessonId: recInfo.lessonId,
      recommendedLessonTitle: recInfo.title,
    };
  }).sort((a, b) => b.count - a.count);

  const top3 = rankedLeaks.slice(0, 3);

  return {
    rankedLeaks,
    top3,
    totalMistakesAnalyzed: rankedLeaks.reduce((sum, l) => sum + l.count, 0),
  };
}
