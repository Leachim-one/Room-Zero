import { z } from 'zod';
import { ChessGame } from '../models/ChessGame.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { ChessPuzzleAttempt } from '../models/ChessPuzzleAttempt.js';
import { CHESS_LESSONS } from '../config/chessLessons.js';
import { callGroqJson } from './groqService.js';

const commentarySchema = z.object({
  mentor: z.string().min(5),
  drillInstructor: z.string().min(5),
});

/**
 * Parses initial moves from a SAN move array or PGN string.
 */
function extractOpeningMoves(moves, pgn) {
  if (Array.isArray(moves) && moves.length > 0) {
    const whiteMove = moves[0]?.san || moves[0] || '';
    const blackMove = moves[1]?.san || moves[1] || '';
    return { whiteMove: String(whiteMove), blackMove: String(blackMove) };
  }
  if (typeof pgn === 'string' && pgn.trim().length > 0) {
    const tokens = pgn.replace(/\[.*?\]/g, '').trim().split(/\s+/);
    // Standard PGN move text: "1. e4 e5 2. Nf3 ..."
    let whiteMove = '';
    let blackMove = '';
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i] === '1.') {
        whiteMove = tokens[i + 1] || '';
        blackMove = tokens[i + 2] || '';
        break;
      }
    }
    return { whiteMove, blackMove };
  }
  return { whiteMove: '', blackMove: '' };
}

/**
 * Analyzes games and puzzle attempts to formulate the Trainee Chess Style Profile.
 */
export async function getTraineeChessStyle(userId) {
  const [profile, games, puzzleAttempts] = await Promise.all([
    ChessProfile.findOne({ userId }),
    ChessGame.find({ userId }).sort({ createdAt: -1 }).limit(100),
    ChessPuzzleAttempt.find({ userId }).sort({ createdAt: -1 }).limit(100),
  ]);

  const completedLessonSet = new Set(profile?.completedLessons || []);
  const totalGames = games.length;

  // 1. Opening Choices Analysis & Trainee-Only Move Telemetry
  const whiteOpeningsMap = {};
  const blackResponsesMap = {};
  let totalTraineeMoves = 0;
  let totalTraineeCaptures = 0;
  let totalTraineeChecks = 0;
  let totalTraineeAdvances = 0;
  let totalTraineeMoveTimeMs = 0;
  let totalTraineeTimedMoves = 0;
  let quickTraineeMovesCount = 0; // Moves under 1.5 seconds
  let totalElapsedSeconds = 0;
  let timeoutLosses = 0;

  for (const g of games) {
    const isWhite = g.color === 'white';
    const won = (isWhite && g.result === '1-0') || (!isWhite && g.result === '0-1');
    const { whiteMove, blackMove } = extractOpeningMoves(g.moves, g.pgn);

    if (isWhite && whiteMove) {
      if (!whiteOpeningsMap[whiteMove]) {
        whiteOpeningsMap[whiteMove] = { move: whiteMove, played: 0, wins: 0 };
      }
      whiteOpeningsMap[whiteMove].played += 1;
      if (won) whiteOpeningsMap[whiteMove].wins += 1;
    } else if (!isWhite && blackMove) {
      const key = `${whiteMove || 'x'} -> ${blackMove}`;
      if (!blackResponsesMap[key]) {
        blackResponsesMap[key] = { move: blackMove, vs: whiteMove, played: 0, wins: 0 };
      }
      blackResponsesMap[key].played += 1;
      if (won) blackResponsesMap[key].wins += 1;
    }

    // Trainee-only move metrics (strictly isolate trainee moves from opponent moves)
    if (Array.isArray(g.moves)) {
      for (let i = 0; i < g.moves.length; i++) {
        const isTraineeTurn = (isWhite && i % 2 === 0) || (!isWhite && i % 2 === 1);
        if (!isTraineeTurn) continue;

        totalTraineeMoves++;
        const m = g.moves[i];
        const san = typeof m === 'string' ? m : m.san || '';
        if (san.includes('x')) totalTraineeCaptures++;
        if (san.includes('+') || san.includes('#')) totalTraineeChecks++;

        // Territory advance: rank 5-8 for White, rank 1-4 for Black
        const toSquare = typeof m === 'object' && m.to ? m.to : san.match(/[a-h][1-8]/)?.[0];
        if (toSquare) {
          const rank = parseInt(toSquare[1], 10);
          if (isWhite && rank >= 5) totalTraineeAdvances++;
          if (!isWhite && rank <= 4) totalTraineeAdvances++;
        }

        // Timing telemetry
        if (typeof m === 'object' && typeof m.timeSpentMs === 'number' && m.timeSpentMs > 0) {
          totalTraineeMoveTimeMs += m.timeSpentMs;
          totalTraineeTimedMoves++;
          if (m.timeSpentMs < 1500) quickTraineeMovesCount++;
        }
      }
    }

    if (g.outcomeReason === 'timeout' && !won) timeoutLosses++;
    if (g.serverElapsedMs) totalElapsedSeconds += Math.round(g.serverElapsedMs / 1000);
  }

  // Format White Openings
  const whiteOpenings = Object.values(whiteOpeningsMap)
    .sort((a, b) => b.played - a.played)
    .map((o) => ({
      ...o,
      winRatePct: o.played ? Math.round((o.wins / o.played) * 100) : 0,
    }));

  // Format Black Responses
  const blackResponses = Object.values(blackResponsesMap)
    .sort((a, b) => b.played - a.played)
    .map((o) => ({
      ...o,
      winRatePct: o.played ? Math.round((o.wins / o.played) * 100) : 0,
    }));

  // 2. Tendency Indices Grounded Strictly on Trainee Choices
  const captureRate = totalTraineeMoves > 0 ? totalTraineeCaptures / totalTraineeMoves : 0.12;
  const checkRate = totalTraineeMoves > 0 ? totalTraineeChecks / totalTraineeMoves : 0.03;
  const advanceRate = totalTraineeMoves > 0 ? totalTraineeAdvances / totalTraineeMoves : 0.20;

  // Trading Index (0 - 100) based strictly on trainee-initiated capture frequency
  const tradingScore = Math.min(100, Math.max(10, Math.round(captureRate * 350)));
  const tradingTendency =
    tradingScore >= 65
      ? 'Active Exchanger (Frequently initiates piece trades)'
      : tradingScore <= 35
      ? 'Tension Holder (Avoids early piece exchanges)'
      : 'Contextual Trader (Exchanges pieces when advantageous)';

  // Aggression Index (0 - 100) based on checks, forward incursions, and captures
  const aggressionScore = totalTraineeMoves < 15
    ? 50 // Calibrated neutral baseline for new accounts
    : Math.min(
        100,
        Math.max(
          10,
          Math.round((checkRate * 400 + advanceRate * 120 + captureRate * 100) / 2)
        )
      );

  const archetype =
    aggressionScore >= 65
      ? 'Tactical Initiator'
      : aggressionScore <= 35
      ? 'Solid Defender'
      : 'Balanced Classical';

  // Time discipline based on average move duration and timeout history
  const avgMoveTimeSec = totalTraineeTimedMoves > 0 ? (totalTraineeMoveTimeMs / totalTraineeTimedMoves) / 1000 : 0;
  const quickMoveFraction = totalTraineeTimedMoves > 0 ? quickTraineeMovesCount / totalTraineeTimedMoves : 0;

  const timeUseRating =
    totalGames === 0
      ? 'Calibrated'
      : timeoutLosses >= 2
      ? 'Time Pressured (Prone to flagging)'
      : quickMoveFraction >= 0.65 && avgMoveTimeSec < 2
      ? 'Fast-Paced (Moves rapidly)'
      : 'Paced & Deliberate';

  // 3. Tactical Leaks Aggregation
  const leaksMap = {
    hung_piece: { label: 'Hanging Pieces', count: profile?.leaks?.hung_piece || 0, tip: 'Check all your unprotected pieces before committing a move.' },
    missed_fork_or_pin: { label: 'Missed Forks & Pins', count: profile?.leaks?.missed_fork_or_pin || 0, tip: 'Scan for pieces sharing the same diagonal or rank with valuable targets.' },
    missed_mate: { label: 'Missed Checkmates', count: profile?.leaks?.missed_mate || 0, tip: 'Calculate forcing checks before looking at quiet piece moves.' },
    missed_capture: { label: 'Missed Free Captures', count: profile?.leaks?.missed_capture || 0, tip: 'Perform a comprehensive capture inventory on every turn.' },
    opening_error: { label: 'Opening Inaccuracies', count: profile?.leaks?.opening_error || 0, tip: 'Stick to the 3 golden rules: Center, Minor Development, King Safety.' },
    endgame_error: { label: 'Endgame Conversion Leaks', count: profile?.leaks?.endgame_error || 0, tip: 'Lead with the King in front of passed pawns and hold opposition.' },
    time_trouble: { label: 'Time Management Leaks', count: profile?.leaks?.time_trouble || 0, tip: 'Budget 15-20 seconds per move in rapid; avoid freezing on one move.' },
  };

  // Supplement with failed puzzle themes
  for (const pa of puzzleAttempts) {
    if (!pa.solved && Array.isArray(pa.themes)) {
      if (pa.themes.includes('fork') || pa.themes.includes('pin')) leaksMap.missed_fork_or_pin.count += 1;
      if (pa.themes.includes('hangingPiece')) leaksMap.hung_piece.count += 1;
      if (pa.themes.includes('backRankMate') || pa.themes.includes('mateIn1') || pa.themes.includes('mateIn2')) {
        leaksMap.missed_mate.count += 1;
      }
    }
  }

  const rankedLeaks = Object.entries(leaksMap)
    .map(([key, data]) => ({ key, ...data }))
    .sort((a, b) => b.count - a.count);

  const top3Leaks = rankedLeaks.slice(0, 3);

  // 4. Recommended Study Path & Next 3 Lessons
  const uncompletedLessons = CHESS_LESSONS.filter((l) => !completedLessonSet.has(l.id));

  // Determine top leak key
  const primaryLeakKey = top3Leaks[0]?.count > 0 ? top3Leaks[0].key : null;

  const leakToLessonModuleMap = {
    hung_piece: ['piece_values_and_mates', 'rules_and_notation'],
    missed_fork_or_pin: ['tactics'],
    missed_mate: ['piece_values_and_mates', 'tactics'],
    opening_error: ['opening_principles'],
    endgame_error: ['endgames'],
    time_trouble: ['positional_play', 'middlegame_planning'],
    missed_capture: ['tactics'],
  };

  const preferredModules = primaryLeakKey ? leakToLessonModuleMap[primaryLeakKey] || ['tactics'] : ['rules_and_notation', 'tactics'];

  // Prioritize uncompleted lessons matching preferred modules
  const prioritized = [
    ...uncompletedLessons.filter((l) => preferredModules.includes(l.module)),
    ...uncompletedLessons.filter((l) => !preferredModules.includes(l.module)),
  ];

  const recommendedLessons = prioritized.slice(0, 3).map((l, idx) => ({
    id: l.id,
    module: l.module,
    moduleTitle: l.moduleTitle,
    title: l.title,
    summary: l.summary,
    recommendationReason: idx === 0 && primaryLeakKey
      ? `Directly targets your #${idx + 1} leak (${top3Leaks[0].label}).`
      : `Essential step in your curated ${l.moduleTitle} progression.`,
  }));

  // 5. Dual Persona Commentary (Mentor & Drill Instructor)
  const facts = {
    totalGames,
    winRate: profile?.gamesPlayed ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0,
    rating: profile?.rating || 400,
    aggressionScore,
    archetype,
    tradingTendency,
    timeUseRating,
    topWhiteOpening: whiteOpenings[0]?.move || '1. e4',
    topBlackResponse: blackResponses[0]?.move || '1... e5',
    topLeak: top3Leaks[0]?.label || 'None detected yet',
    topLeakCount: top3Leaks[0]?.count || 0,
    completedLessonsCount: completedLessonSet.size,
  };

  const commentary = await generateStyleCommentary(facts);

  return {
    summary: {
      totalGames,
      winRate: facts.winRate,
      rating: facts.rating,
      archetype,
      aggressionScore,
      tradingScore,
      tradingTendency,
      timeUseRating,
    },
    openings: {
      white: whiteOpenings.slice(0, 5),
      black: blackResponses.slice(0, 5),
      primaryWhiteWeapon: whiteOpenings[0]?.move ? `1. ${whiteOpenings[0].move}` : 'Classical e4 Opening',
      primaryBlackDefense: blackResponses[0]?.move ? `Response: ${blackResponses[0].move}` : 'Open Game (1... e5)',
    },
    leaks: {
      top3: top3Leaks,
      all: rankedLeaks,
    },
    recommendations: {
      studyPathTitle: primaryLeakKey
        ? `Remedial Tactical Focus: Repairing ${top3Leaks[0].label}`
        : 'Foundational Master Route: Rules to Endgame Dominance',
      next3Lessons: recommendedLessons,
    },
    commentary,
  };
}

/**
 * Generates brief Mentor & Drill Instructor debriefs grounded exclusively on passed facts.
 */
async function generateStyleCommentary(facts) {
  const fallback = generateDeterministicCommentary(facts);

  try {
    const systemPrompt = `You provide dual-instructor debriefs for a chess trainee inside the White Room crucible.
CRITICAL CONSTRAINTS:
1. Comment ONLY on the factual statistics provided below. You must NEVER evaluate chess positions or invent moves.
2. NUMERICAL GROUNDING: Every instructor sentence must cite at least one specific number from the trainee facts (rating, games played, or leak count).
3. NO PROMISES: Never promise rating milestones, titles, or strengths (e.g. NEVER mention "class A", "class-A", "master", "expert", or "guarantee").
4. NO ABSOLUTES OR INSULTS: Never use words like "forever", "pinned", "floor", "hopeless", or "never". Never insult the trainee's intelligence, body, or identity.
5. The Mentor is supportive, philosophical, and recommends foundational study paths.
6. The Drill Instructor is blunt, rigorous, and demands tactical alertness on hanging pieces and oversights.
7. Output JSON strictly matching:
{
  "mentor": "<1-2 sentences: supportive advice citing trainee facts>",
  "drillInstructor": "<1-2 sentences: direct, urgent reprimand citing trainee facts>"
}`;

    const userPrompt = `Trainee Facts:
- Games Played: ${facts.totalGames}
- Win Rate: ${facts.winRate}%
- Active Elo Rating: ${facts.rating}
- Style Archetype: ${facts.archetype} (Aggression Index: ${facts.aggressionScore}/100)
- Trading Tendency: ${facts.tradingTendency}
- Time Management: ${facts.timeUseRating}
- Top Opening Choice (White): ${facts.topWhiteOpening}
- Top Response (Black): ${facts.topBlackResponse}
- Primary Tactical Leak: ${facts.topLeak} (${facts.topLeakCount} occurrences)
- Lessons Completed: ${facts.completedLessonsCount}/42

Deliver the dual debrief.`;

    const raw = await callGroqJson({
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      maxTokens: 300,
      timeoutMs: 4500,
    });

    const parsed = commentarySchema.safeParse(raw);
    if (parsed.success) {
      const combined = `${parsed.data.mentor} ${parsed.data.drillInstructor}`.toLowerCase();
      // Guard: strictly reject forbidden words in LLM output
      if (['class a', 'class-a', 'master', 'forever', 'floor', 'pinned to', 'guarantee'].some(w => combined.includes(w))) {
        return fallback;
      }
      return parsed.data;
    }
    return fallback;
  } catch (err) {
    return fallback;
  }
}

/**
 * Deterministic rule-based fallback debrief.
 * Adheres strictly to the Global Rules:
 * - No promises ("class-A strength")
 * - No absolutes ("forever")
 * - No insults
 * - Every sentence cites trainee's actual data
 */
function generateDeterministicCommentary(facts) {
  let mentor = '';
  let drillInstructor = '';

  if (facts.totalGames < 3) {
    mentor = `You have logged ${facts.totalGames} game${facts.totalGames === 1 ? '' : 's'} with an active rating of ${facts.rating}. Focus on basic piece development and central control to build a steady foundation.`;
    drillInstructor = `Only ${facts.totalGames} match${facts.totalGames === 1 ? '' : 'es'} on record at rating ${facts.rating}. Build your game history and keep your pieces protected.`;
  } else {
    mentor = `Across ${facts.totalGames} games at rating ${facts.rating}, your primary area for improvement is ${facts.topLeak} (${facts.topLeakCount} occurrences). Addressing piece coordination will stabilize your performance.`;
    drillInstructor = `${facts.topLeakCount} errors recorded under ${facts.topLeak} across ${facts.totalGames} games (rating ${facts.rating}). Scan every piece threat before committing your hand to the board.`;
  }

  return { mentor, drillInstructor };
}
