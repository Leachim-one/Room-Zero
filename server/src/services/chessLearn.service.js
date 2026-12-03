import { Chess } from 'chess.js';
import { ChessPuzzle } from '../models/ChessPuzzle.js';
import { ChessPuzzleAttempt } from '../models/ChessPuzzleAttempt.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { CHESS_MODULES, CHESS_LESSONS } from '../config/chessLessons.js';
import { applyLessonBlueprint, DEFAULT_MASTERY_CONFIG } from '../config/chessLessonBlueprints.js';
import { generateEndgameChallenge } from './chessPositionGenerator.service.js';
import { getBookMetadata, lookupOpeningPosition } from './chessOpenings.service.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';
import { DayLog } from '../models/DayLog.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';

export const MASTERY_CONFIG = DEFAULT_MASTERY_CONFIG;

// ─── Lessons Service (WP-R4) ──────────────────────────────────────────────────

export const LEAK_TO_LESSON_MAP = {
  missed_fork_or_pin: [
    { lessonId: 'tactics_knight_fork', reason: 'Targeting Game Leak: Missed Tactical Geometry (Forks)' },
    { lessonId: 'tactics_absolute_pin', reason: 'Targeting Game Leak: Missed Tactical Geometry (Pins)' },
  ],
  missed_mate: [
    { lessonId: 'mate_queen_helper', reason: 'Targeting Game Leak: Missed Checkmate Opportunities' },
    { lessonId: 'tactics_back_rank_mating_net', reason: 'Targeting Game Leak: Back-Rank Mating Nets' },
    { lessonId: 'mate_queen_box', reason: 'Targeting Game Leak: Elementary Checkmate Technique' },
  ],
  hung_piece: [
    { lessonId: 'piece_relative_values', reason: 'Targeting Game Leak: Hanging Pieces & Piece Valuation' },
    { lessonId: 'tactics_the_skewer', reason: 'Targeting Game Leak: Vulnerable Pieces Under Attack' },
    { lessonId: 'tactics_deflection_removal', reason: 'Targeting Game Leak: Removal of Key Defenders' },
  ],
  hanging_piece: [
    { lessonId: 'piece_relative_values', reason: 'Targeting Game Leak: Hanging Pieces & Piece Valuation' },
    { lessonId: 'tactics_the_skewer', reason: 'Targeting Game Leak: Vulnerable Pieces Under Attack' },
    { lessonId: 'tactics_deflection_removal', reason: 'Targeting Game Leak: Removal of Key Defenders' },
  ],
  missed_capture: [
    { lessonId: 'piece_relative_values', reason: 'Targeting Game Leak: Missed Free Captures' },
    { lessonId: 'tactics_deflection_removal', reason: 'Targeting Game Leak: Captures & Removal of Defender' },
  ],
  opening_error: [
    { lessonId: 'opening_the_golden_rules', reason: 'Targeting Game Leak: Opening Principles & Rapid Development' },
    { lessonId: 'opening_italian_game', reason: 'Targeting Game Leak: Classical Central Systems' },
  ],
  endgame_error: [
    { lessonId: 'endgame_direct_opposition', reason: 'Targeting Game Leak: Endgame Technique & King Opposition' },
    { lessonId: 'endgame_key_squares', reason: 'Targeting Game Leak: King & Pawn Key Squares' },
  ],
  time_trouble: [
    { lessonId: 'positional_prophylaxis', reason: 'Targeting Game Leak: Prophylaxis & Speed of Calculation' },
    { lessonId: 'middlegame_finding_targets', reason: 'Targeting Game Leak: Fast Weakness Identification' },
  ],
};

export const THEME_TO_LESSON_MAP = {
  fork: { lessonId: 'tactics_knight_fork', reason: 'Targeting Puzzle Weakness: Fork Tactics' },
  pin: { lessonId: 'tactics_absolute_pin', reason: 'Targeting Puzzle Weakness: Pin Tactics' },
  hangingPiece: { lessonId: 'piece_relative_values', reason: 'Targeting Puzzle Weakness: Hanging Pieces' },
  skewer: { lessonId: 'tactics_the_skewer', reason: 'Targeting Puzzle Weakness: Skewers & X-Rays' },
  backRankMate: { lessonId: 'tactics_back_rank_mating_net', reason: 'Targeting Puzzle Weakness: Back-Rank Mates' },
  endgame: { lessonId: 'endgame_direct_opposition', reason: 'Targeting Puzzle Weakness: Endgame Technique' },
};

/**
 * Returns dynamic lesson recommendations based on the trainee's actual
 * game leaks and puzzle weaknesses.
 */
export function getRecommendedLessons(profile) {
  const recommendations = [];
  const addedIds = new Set();

  // 1. Check user game leaks
  const leaksMap = profile?.leaks;
  if (leaksMap) {
    const leakEntries = leaksMap instanceof Map
      ? Array.from(leaksMap.entries())
      : Object.entries(leaksMap);

    const sortedLeaks = leakEntries
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]);

    for (const [leakKey, count] of sortedLeaks) {
      const candidates = LEAK_TO_LESSON_MAP[leakKey] || [];
      for (const cand of candidates) {
        if (!addedIds.has(cand.lessonId)) {
          const lesson = CHESS_LESSONS.find((l) => l.id === cand.lessonId);
          if (lesson) {
            recommendations.push({
              lessonId: lesson.id,
              title: lesson.title,
              module: lesson.module,
              moduleTitle: lesson.moduleTitle,
              reason: `${cand.reason} (${count} mistake${count > 1 ? 's' : ''})`,
              source: 'game_leak',
            });
            addedIds.add(cand.lessonId);
            if (recommendations.length >= 3) break;
          }
        }
      }
      if (recommendations.length >= 3) break;
    }
  }

  // 2. Check puzzle weak themes if room
  if (recommendations.length < 3 && profile?.weakThemes) {
    const themeEntries = profile.weakThemes instanceof Map
      ? Array.from(profile.weakThemes.entries())
      : Object.entries(profile.weakThemes);

    const sortedThemes = themeEntries
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]);

    for (const [themeKey, count] of sortedThemes) {
      const match = THEME_TO_LESSON_MAP[themeKey];
      if (match && !addedIds.has(match.lessonId)) {
        const lesson = CHESS_LESSONS.find((l) => l.id === match.lessonId);
        if (lesson) {
          recommendations.push({
            lessonId: lesson.id,
            title: lesson.title,
            module: lesson.module,
            moduleTitle: lesson.moduleTitle,
            reason: `${match.reason} (${count} failed attempt${count > 1 ? 's' : ''})`,
            source: 'puzzle_theme',
          });
          addedIds.add(match.lessonId);
          if (recommendations.length >= 3) break;
        }
      }
    }
  }

  // 3. Fallback to foundational curriculum for players with no leaks yet
  const defaults = [
    { lessonId: 'opening_the_golden_rules', reason: 'Core Curriculum: Foundational Opening Principles' },
    { lessonId: 'piece_relative_values', reason: 'Core Curriculum: Material Valuation & Defense' },
    { lessonId: 'tactics_knight_fork', reason: 'Core Curriculum: Essential Tactical Geometry' },
  ];

  for (const def of defaults) {
    if (recommendations.length >= 3) break;
    if (!addedIds.has(def.lessonId)) {
      const lesson = CHESS_LESSONS.find((l) => l.id === def.lessonId);
      if (lesson) {
        recommendations.push({
          lessonId: lesson.id,
          title: lesson.title,
          module: lesson.module,
          moduleTitle: lesson.moduleTitle,
          reason: def.reason,
          source: 'foundational',
        });
        addedIds.add(def.lessonId);
      }
    }
  }

  return recommendations;
}

function readLessonProg(lessonProgress, lessonId) {
  if (!lessonProgress) return {};
  const raw = lessonProgress instanceof Map ? lessonProgress.get(lessonId) : lessonProgress[lessonId];
  if (!raw) return {};
  return typeof raw.toObject === 'function' ? raw.toObject() : raw;
}

function writeLessonProg(profile, lessonId, entry) {
  if (!profile.lessonProgress) profile.lessonProgress = new Map();
  if (profile.lessonProgress instanceof Map) {
    profile.lessonProgress.set(lessonId, entry);
  } else {
    profile.lessonProgress[lessonId] = entry;
  }
}

export async function getCurriculumLessons(userId) {
  const profile = await ChessProfile.findOne({ userId });
  const completedSet = new Set(profile?.completedLessons || []);
  const masteredSet = new Set(profile?.masteredLessons || []);
  const unlockAll = process.env.UNLOCK_ALL === 'true';

  const recommendations = getRecommendedLessons(profile).map((rec) => ({
    ...rec,
    isMastered: masteredSet.has(rec.lessonId),
    isCompleted: completedSet.has(rec.lessonId),
  }));

  const modules = CHESS_MODULES.map((mod, modIdx) => {
    const rawLessons = CHESS_LESSONS.filter((l) => l.module === mod.key);

    const lessons = rawLessons.map((rawL, lessonIdx) => {
      const l = applyLessonBlueprint(rawL);
      const isCompleted = completedSet.has(l.id);
      const isMastered = masteredSet.has(l.id);
      const prog = readLessonProg(profile?.lessonProgress, l.id);
      const boardSolved = Boolean(prog.boardSolved || isMastered || isCompleted);
      const quizPassed = Boolean(prog.quizPassed || isMastered);
      const requiredChallenges = l.mastery?.requiredChallenges || DEFAULT_MASTERY_CONFIG.requiredChallenges;
      const challengesCompleted = isMastered
        ? Math.max(requiredChallenges, Number(prog.challengesCompleted || 0))
        : Number(prog.challengesCompleted || (boardSolved ? 1 : 0));
      const masteryPoints = isMastered
        ? Math.max(requiredChallenges, Number(prog.masteryPoints || 0))
        : Number(prog.masteryPoints || (boardSolved ? 1 : 0));

      let isLocked = false;
      if (!unlockAll) {
        if (modIdx === 0 && lessonIdx === 0) {
          isLocked = false;
        } else if (lessonIdx > 0) {
          const prevLesson = rawLessons[lessonIdx - 1];
          isLocked = !completedSet.has(prevLesson.id) && !masteredSet.has(prevLesson.id);
        } else {
          const prevModLessons = CHESS_LESSONS.filter((pl) => pl.module === CHESS_MODULES[modIdx - 1].key);
          const prevModCompletedCount = prevModLessons.filter((pl) => completedSet.has(pl.id) || masteredSet.has(pl.id)).length;
          isLocked = prevModCompletedCount < Math.ceil(prevModLessons.length * 0.5);
        }
      }

      return {
        ...l,
        isCompleted,
        isMastered,
        boardSolved,
        quizPassed,
        attempts: Number(prog.attempts || 0),
        challengesCompleted,
        masteryPoints,
        requiredChallenges,
        bestEfficiency: Number(prog.bestEfficiency || (isMastered ? 100 : isCompleted ? 80 : 0)),
        hintsUsedTotal: Number(prog.hintsUsedTotal || 0),
        completedVariants: Array.isArray(prog.completedVariants) ? prog.completedVariants : [],
        lastPlayedAt: prog.lastPlayedAt || null,
        isLocked,
      };
    });

    const masteredCount = lessons.filter((l) => l.isMastered).length;
    const completedCount = lessons.filter((l) => l.isCompleted).length;
    return {
      ...mod,
      lessons,
      masteredCount,
      completedCount,
      totalCount: lessons.length,
      progressPct: lessons.length ? Math.round((masteredCount / lessons.length) * 100) : 0,
    };
  });

  return {
    modules,
    totalLessons: CHESS_LESSONS.length,
    completedLessonsCount: completedSet.size,
    masteredLessonsCount: masteredSet.size,
    masteryCriteria: 'Watch the animated idea, read the key rule, and conquer 2 varied live challenges (2+ hints grant half mastery credit).',
    masteryConfig: MASTERY_CONFIG,
    recommendations,
    unlockAll,
  };
}

function resolveLegalMoveStrings(fen, candidates = []) {
  const seen = new Set();
  const legal = [];
  for (const cand of candidates) {
    const clean = String(cand || '').trim();
    if (!clean) continue;
    try {
      const c = new Chess(fen);
      const m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(clean)
        ? c.move({ from: clean.slice(0, 2), to: clean.slice(2, 4), promotion: clean[4] || undefined })
        : c.move(clean);
      if (m) {
        if (!seen.has(m.san)) {
          seen.add(m.san);
          legal.push(m.san);
        }
        const uci = `${m.from}${m.to}${m.promotion || ''}`;
        if (!seen.has(uci)) {
          seen.add(uci);
          legal.push(uci);
        }
      }
    } catch {
      // Ignore candidate illegal in this FEN
    }
  }
  return legal;
}

function buildWatchStartSpec(lesson) {
  const ch = lesson.challenge || {};
  const v0 = Array.isArray(ch.variants) && ch.variants.length > 0 ? ch.variants[0] : {};
  let fen = lesson.demo?.startFen || lesson.fen || v0.fen || ch.startFen;
  const rawDemoMoves = Array.isArray(lesson.demo?.moves) ? [...lesson.demo.moves] : [];
  let demoLine = [...rawDemoMoves];
  let setupOpponentMove = null;

  const initialFenTurn = String(fen || '').split(' ')[1] || 'w';
  if (initialFenTurn === 'b' && rawDemoMoves.length >= 2) {
    try {
      const c = new Chess(fen);
      const played = c.move(rawDemoMoves[0]);
      if (played) {
        fen = c.fen();
        setupOpponentMove = played.san;
        demoLine = rawDemoMoves.slice(1);
      }
    } catch {
      // Keep original demo FEN
    }
  }

  const turn = String(fen || '').split(' ')[1] || 'w';
  const sameFenAsV0 = (v0.fen || ch.startFen) === fen;
  const candidatePool = [
    ...(demoLine[0] ? [demoLine[0]] : []),
    ...(sameFenAsV0 ? [...(v0.solutionMoves || []), ...(lesson.solutionMoves || [])] : []),
  ];
  const keyMoves = resolveLegalMoveStrings(fen, candidatePool);

  let instruction =
    (sameFenAsV0 && v0.instruction) ||
    ch.instruction ||
    `Apply the key technique demonstrated in Watch for "${lesson.title}".`;
  if (lesson.id === 'rules_board_geometry') {
    instruction =
      'Play the central opening move demonstrated in Watch (e4), then develop your Knight (Nf3) against the computer.';
  } else if (setupOpponentMove) {
    instruction = `Opponent played ${setupOpponentMove}. ${instruction}`;
  } else if (!sameFenAsV0 && demoLine[0]) {
    instruction = `Watch position: Play the key move (${demoLine[0]}) demonstrated in Watch, then finish the position against the computer.`;
  }

  return {
    fen,
    turn,
    instruction,
    solutionMoves: keyMoves,
    keyMoves,
    demoLine,
    setupOpponentMove,
    tasks: null,
    generatorSeed: null,
    generatedHint: null,
  };
}

export async function getLessonChallenge(userId, lessonId, { variantIndex } = {}) {
  const raw = CHESS_LESSONS.find((l) => l.id === lessonId);
  if (!raw) throw ApiError.notFound('Lesson not found');
  const lesson = applyLessonBlueprint(raw);
  const ch = lesson.challenge;

  const selectedIndex = Number.isInteger(variantIndex) && variantIndex >= 0 ? variantIndex : 0;

  let boardSpec = null;
  if (selectedIndex === 0 && lesson.demo?.startFen) {
    boardSpec = buildWatchStartSpec(lesson);
  } else if (ch.generator) {
    const generated = generateEndgameChallenge(ch.generator, selectedIndex);
    const fenTurn = String(generated.fen || '').split(' ')[1] || 'w';
    const keyMoves = resolveLegalMoveStrings(
      generated.fen,
      ch.variants?.[0]?.solutionMoves || lesson.solutionMoves || []
    );
    boardSpec = {
      fen: generated.fen,
      turn: fenTurn,
      instruction: generated.instruction,
      solutionMoves: ch.variants?.[0]?.solutionMoves || lesson.solutionMoves || [],
      keyMoves,
      demoLine: [],
      setupOpponentMove: null,
      tasks: null,
      generatorSeed: generated.seed,
      generatedHint: generated.hint || null,
    };
  } else {
    const variants = Array.isArray(ch.variants) && ch.variants.length > 0
      ? ch.variants
      : [{ fen: ch.startFen, turn: ch.turn || 'w', instruction: ch.instruction, solutionMoves: lesson.solutionMoves, tasks: ch.tasks }];
    const picked = variants[selectedIndex % variants.length];
    const resolvedFen = picked.fen || ch.startFen;
    const fenTurn = String(resolvedFen || '').split(' ')[1] || picked.turn || ch.turn || 'w';
    const sols = picked.solutionMoves || lesson.solutionMoves || [];
    boardSpec = {
      fen: resolvedFen,
      turn: fenTurn,
      instruction: picked.instruction || ch.instruction,
      solutionMoves: sols,
      keyMoves: resolveLegalMoveStrings(resolvedFen, sols),
      demoLine: [],
      setupOpponentMove: null,
      tasks: picked.tasks || ch.tasks || null,
      generatorSeed: null,
      generatedHint: null,
    };
  }

  const hints = [...(ch.hints || [])];
  if (boardSpec.generatedHint && hints.length > 0) {
    hints[0] = boardSpec.generatedHint;
  }

  const isWatchOverrideGeometry = selectedIndex === 0 && lesson.id === 'rules_board_geometry';
  const effectiveGoal = isWatchOverrideGeometry ? 'opening_line' : ch.goal;
  const effectiveBudget =
    effectiveGoal === 'checkmate' || effectiveGoal === 'promote'
      ? Math.max(ch.moveBudget || 8, 12)
      : isWatchOverrideGeometry
        ? 8
        : ch.moveBudget || 8;

  const result = {
    lessonId: lesson.id,
    title: lesson.title,
    goal: effectiveGoal,
    goalLabel: isWatchOverrideGeometry ? 'Play the Demonstrated Central Opening' : ch.goalLabel,
    allowEnginePlay: isWatchOverrideGeometry ? true : Boolean(ch.allowEnginePlay),
    moveBudget: effectiveBudget,
    stockfishDepth: ch.stockfishDepth || 8,
    evalTargetCp: isWatchOverrideGeometry ? -40 : (ch.evalTargetCp ?? null),
    requiredMoveRule: ch.requiredMoveRule || null,
    openingCategory: isWatchOverrideGeometry ? 'golden_rules' : (ch.openingCategory || null),
    bookPliesRequired: isWatchOverrideGeometry ? 2 : (ch.bookPliesRequired || null),
    generator: ch.generator || null,
    variantIndex: selectedIndex,
    totalVariants: ch.generator ? 6 : Math.max(1, (ch.variants || []).length),
    fen: boardSpec.fen,
    turn: boardSpec.turn,
    instruction: boardSpec.instruction,
    solutionMoves: boardSpec.solutionMoves,
    keyMoves: boardSpec.keyMoves || [],
    demoLine: boardSpec.demoLine || [],
    setupOpponentMove: boardSpec.setupOpponentMove || null,
    tasks: boardSpec.tasks,
    hints,
    mastery: lesson.mastery || MASTERY_CONFIG,
  };

  if (result.openingCategory) {
    result.book = getBookMetadata();
    result.initialBookLookup = lookupOpeningPosition({
      fen: boardSpec.fen,
      category: result.openingCategory,
    });
  }

  return result;
}

export async function recordLessonAttempt(userId, lessonId, payload = {}, { timezone = 'Africa/Lagos' } = {}) {
  const raw = CHESS_LESSONS.find((l) => l.id === lessonId);
  if (!raw) throw ApiError.notFound('Lesson not found');
  const lesson = applyLessonBlueprint(raw);

  const passed = Boolean(payload.passed);
  const hintsUsed = Math.max(0, Number(payload.hintsUsed || 0));
  const efficiencyScore = Math.max(0, Math.min(100, Math.round(Number(payload.efficiencyScore || 0))));
  const variantIndex = Number.isInteger(payload.variantIndex) ? payload.variantIndex : null;

  let profile = await ChessProfile.findOne({ userId });
  if (!profile) {
    profile = new ChessProfile({ userId });
  }

  const prev = readLessonProg(profile.lessonProgress, lessonId);
  const masteryCfg = lesson.mastery || MASTERY_CONFIG;
  const requiredChallenges = masteryCfg.requiredChallenges || 2;
  const fullCreditMaxHints = masteryCfg.fullCreditMaxHints ?? 1;
  const reducedCreditOnHint = masteryCfg.reducedCreditOnHint ?? 0.5;

  const creditEarned = passed
    ? hintsUsed <= fullCreditMaxHints
      ? 1.0
      : reducedCreditOnHint
    : 0;

  const nextAttempts = Number(prev.attempts || 0) + 1;
  const nextHintsUsedTotal = Number(prev.hintsUsedTotal || 0) + hintsUsed;
  const nextChallengesCompleted = Number(prev.challengesCompleted || 0) + (passed ? 1 : 0);
  const nextMasteryPoints = Number((Number(prev.masteryPoints || 0) + creditEarned).toFixed(2));
  const nextBestEfficiency = passed
    ? Math.max(Number(prev.bestEfficiency || 0), efficiencyScore)
    : Number(prev.bestEfficiency || 0);

  const variantSet = new Set(Array.isArray(prev.completedVariants) ? prev.completedVariants : []);
  if (passed && variantIndex !== null) variantSet.add(variantIndex);

  const boardSolved = Boolean(prev.boardSolved || passed);
  const isMastered = Boolean(prev.mastered || (passed && nextMasteryPoints >= requiredChallenges));
  const quizPassed = Boolean(prev.quizPassed || isMastered);

  writeLessonProg(profile, lessonId, {
    boardSolved,
    quizPassed,
    mastered: isMastered,
    attempts: nextAttempts,
    challengesCompleted: nextChallengesCompleted,
    masteryPoints: nextMasteryPoints,
    bestEfficiency: nextBestEfficiency,
    hintsUsedTotal: nextHintsUsedTotal,
    lastPlayedAt: new Date(),
    completedVariants: Array.from(variantSet),
  });

  if (boardSolved && !profile.completedLessons.includes(lessonId)) {
    profile.completedLessons.push(lessonId);
  }
  if (isMastered) {
    if (!profile.masteredLessons) profile.masteredLessons = [];
    if (!profile.masteredLessons.includes(lessonId)) {
      profile.masteredLessons.push(lessonId);
    }
  }

  await profile.save();

  if (passed) {
    const todayStr = getTodayDateString(timezone || 'Africa/Lagos');
    await DayLog.findOneAndUpdate(
      { userId, date: todayStr },
      { $set: { 'checklist.chess': true }, $setOnInsert: { userId, date: todayStr } },
      { upsert: true }
    );
  }

  await safeRecordProgressEvent(
    userId,
    {
      module: 'chess',
      page: '/chess',
      kind: 'session_completed',
      passed,
      score: efficiencyScore,
      metrics: {
        hintsUsed,
        creditEarned,
        masteryPoints: nextMasteryPoints,
        challengesCompleted: nextChallengesCompleted,
        userMovesCount: Number(payload.userMovesCount ?? (payload.movesPlayed?.length || 0)),
      },
      meta: {
        lessonId,
        goal: payload.goal || lesson.challenge?.goal,
        mastered: isMastered,
        variantIndex,
        reason: payload.reason || null,
      },
    },
    timezone || 'Africa/Lagos'
  );

  const curIdx = CHESS_LESSONS.findIndex((l) => l.id === lessonId);
  const nextLesson = curIdx >= 0 && curIdx + 1 < CHESS_LESSONS.length ? CHESS_LESSONS[curIdx + 1].id : null;

  return {
    lessonId,
    passed,
    creditEarned,
    hintsUsed,
    reducedCreditApplied: passed && creditEarned < 1,
    efficiencyScore,
    bestEfficiency: nextBestEfficiency,
    challengesCompleted: nextChallengesCompleted,
    masteryPoints: nextMasteryPoints,
    requiredChallenges,
    boardSolved,
    mastered: isMastered,
    attempts: nextAttempts,
    completedVariants: Array.from(variantSet),
    totalMastered: profile.masteredLessons?.length || 0,
    totalCompleted: profile.completedLessons?.length || 0,
    nextLessonId: nextLesson,
  };
}

export async function recordLessonCompletion(userId, lessonId, options = {}) {
  const lesson = CHESS_LESSONS.find((l) => l.id === lessonId);
  if (!lesson) throw ApiError.notFound('Lesson not found');

  const { step, quizAnswerIndex } = options;

  let profile = await ChessProfile.findOne({ userId });
  if (!profile) {
    profile = new ChessProfile({ userId });
  }

  const existingProg = readLessonProg(profile.lessonProgress, lessonId);

  let boardSolved = Boolean(existingProg.boardSolved);
  let quizPassed = Boolean(existingProg.quizPassed);

  if (step === 'board') {
    boardSolved = true;
  } else if (step === 'quiz') {
    if (quizAnswerIndex !== undefined && quizAnswerIndex === lesson.quiz?.correctIndex) {
      quizPassed = true;
    }
  } else {
    boardSolved = true;
    quizPassed = true;
  }

  const isMastered = Boolean(existingProg.mastered || (boardSolved && quizPassed));
  const masteryPoints = isMastered
    ? Math.max(2, Number(existingProg.masteryPoints || 0))
    : boardSolved
      ? Math.max(1, Number(existingProg.masteryPoints || 0))
      : Number(existingProg.masteryPoints || 0);
  const challengesCompleted = isMastered
    ? Math.max(2, Number(existingProg.challengesCompleted || 0))
    : boardSolved
      ? Math.max(1, Number(existingProg.challengesCompleted || 0))
      : Number(existingProg.challengesCompleted || 0);

  writeLessonProg(profile, lessonId, {
    boardSolved,
    quizPassed,
    mastered: isMastered,
    attempts: Number(existingProg.attempts || 0) + 1,
    challengesCompleted,
    masteryPoints,
    bestEfficiency: Number(existingProg.bestEfficiency || (isMastered ? 100 : boardSolved ? 80 : 0)),
    hintsUsedTotal: Number(existingProg.hintsUsedTotal || 0),
    lastPlayedAt: new Date(),
    completedVariants: Array.isArray(existingProg.completedVariants) ? existingProg.completedVariants : [],
  });

  if (boardSolved) {
    if (!profile.completedLessons.includes(lessonId)) {
      profile.completedLessons.push(lessonId);
    }
  }

  if (isMastered) {
    if (!profile.masteredLessons) profile.masteredLessons = [];
    if (!profile.masteredLessons.includes(lessonId)) {
      profile.masteredLessons.push(lessonId);
    }
  }

  await profile.save();

  if (boardSolved) {
    const todayStr = getTodayDateString('Africa/Lagos');
    await DayLog.findOneAndUpdate(
      { userId, date: todayStr },
      { $set: { 'checklist.chess': true }, $setOnInsert: { userId, date: todayStr } },
      { upsert: true }
    );
  }

  return {
    lessonId,
    boardSolved,
    quizPassed,
    mastered: isMastered,
    completed: boardSolved,
    challengesCompleted,
    masteryPoints,
    totalMastered: profile.masteredLessons?.length || 0,
    totalCompleted: profile.completedLessons?.length || 0,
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
  return Math.max(100, userRating + change);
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
  const puzzleStreak = profile?.puzzleStreak || 0;
  const bestPuzzleStreak = profile?.bestPuzzleStreak || 0;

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
      return formatPuzzlePayload(puzzle, userRating, true, puzzleStreak, bestPuzzleStreak);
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

  return formatPuzzlePayload(candidatePuzzle, userRating, false, puzzleStreak, bestPuzzleStreak);
}

/**
 * Sanitizes puzzle payload for client (doesn't leak full solution upfront).
 */
function formatPuzzlePayload(puzzle, userRating, isReview, puzzleStreak = 0, bestPuzzleStreak = 0) {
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
    puzzleStreak,
    bestPuzzleStreak,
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
        puzzleStreak: currentProfile?.puzzleStreak || 0,
        bestPuzzleStreak: currentProfile?.bestPuzzleStreak || 0,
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
    const currentStreak = profile?.puzzleStreak || 0;
    const nextStreak = currentStreak + 1;
    updateQuery.$set.puzzleStreak = nextStreak;
    if (nextStreak > (profile?.bestPuzzleStreak || 0)) {
      updateQuery.$set.bestPuzzleStreak = nextStreak;
    }
    if (eloAfter > (profile?.bestPuzzleRating || 400)) {
      updateQuery.$set.bestPuzzleRating = eloAfter;
    }
  } else {
    updateQuery.$set.puzzleStreak = 0;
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
    puzzleStreak: updatedProfile.puzzleStreak || 0,
    bestPuzzleStreak: updatedProfile.bestPuzzleStreak || 0,
    nextReviewAt: sm2.nextReviewAt,
    puzzlesSolved: updatedProfile.puzzlesSolved,
    puzzlesAttempted: updatedProfile.puzzlesAttempted,
  };
}
