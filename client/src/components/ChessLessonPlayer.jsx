import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  HelpCircle,
  Lightbulb,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import api from '../api/axios';
import useLessonStockfish from '../hooks/useLessonStockfish';
import {
  LEGAL_PROMOTION_PIECES,
  extractPromotionPiece,
  isLegalPromotion,
  usePromotionKeyboard,
} from '../utils/chessPromotion';

const PROMO_LABELS = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
const STEPS = [
  { id: 'watch', label: '1. Watch', icon: Eye },
  { id: 'read', label: '2. Read', icon: BookOpen },
  { id: 'do', label: '3. Do', icon: Target },
  { id: 'review', label: '4. Review', icon: Award },
];

function uciListToSan(startFen, uciList = []) {
  if (!startFen || !Array.isArray(uciList) || uciList.length === 0) return [];
  const chess = new Chess(startFen);
  const sans = [];
  for (const uci of uciList.slice(0, 10)) {
    const clean = String(uci || '').trim();
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(clean)) break;
    try {
      const m = chess.move({
        from: clean.slice(0, 2),
        to: clean.slice(2, 4),
        promotion: clean[4] || undefined,
      });
      if (!m) break;
      sans.push(m.san);
    } catch {
      break;
    }
  }
  return sans;
}

function tryApplyMove(fen, moveInput) {
  const chess = new Chess(fen);
  try {
    let moveObj = null;
    if (typeof moveInput === 'string') {
      const clean = moveInput.trim();
      if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(clean)) {
        moveObj = chess.move({
          from: clean.slice(0, 2),
          to: clean.slice(2, 4),
          promotion: clean[4] || undefined,
        });
      } else {
        moveObj = chess.move(clean);
      }
    } else if (moveInput?.from && moveInput?.to) {
      moveObj = chess.move({
        from: moveInput.from,
        to: moveInput.to,
        promotion: moveInput.promotion || undefined,
      });
    }
    if (!moveObj) return null;
    return { chess, moveObj, fenAfter: chess.fen() };
  } catch {
    return null;
  }
}

function formatEvalLabel(scoreCp, mateIn) {
  if (mateIn !== null && mateIn !== undefined) {
    return mateIn > 0 ? `+M${mateIn}` : `-M${Math.abs(mateIn)}`;
  }
  if (scoreCp === null || scoreCp === undefined) return '0.00';
  const pawns = (scoreCp / 100).toFixed(2);
  return scoreCp > 0 ? `+${pawns}` : pawns;
}

function computeEfficiencyScore(hintsUsed, movesUsed, moveBudget, passed) {
  if (!passed) return 0;
  const parMoves = Math.max(1, Math.floor((moveBudget || 6) * 0.6));
  const extraMoves = Math.max(0, movesUsed - parMoves);
  const raw = 100 - hintsUsed * 12 - extraMoves * 4;
  return Math.max(35, Math.min(100, Math.round(raw)));
}

export default function ChessLessonPlayer({ initialLessonId = null, onProgressUpdate = null, boardTheme = null }) {
  const [curriculum, setCurriculum] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState(initialLessonId || null);
  const [showSidebarMobile, setShowSidebarMobile] = useState(false);

  // 4-step teaching loop state
  const [step, setStep] = useState('watch'); // 'watch' | 'read' | 'do' | 'review'

  // Watch state
  const [demoStepIdx, setDemoStepIdx] = useState(0); // 0 .. demo.moves.length
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  // Do challenge state
  const [challengeLoading, setChallengeLoading] = useState(false);
  const [challengeData, setChallengeData] = useState(null);
  const [variantSeed, setVariantSeed] = useState(0);
  const [currentFen, setCurrentFen] = useState('start');
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [pendingPromo, setPendingPromo] = useState(null);
  const [movesPlayed, setMovesPlayed] = useState([]); // [{ san, uci, by: 'user'|'engine'|'book' }]
  const [userMovesCount, setUserMovesCount] = useState(0);
  const [taskIndex, setTaskIndex] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintTier, setHintTier] = useState(0); // 0 | 1 | 2 | 3
  const [dynamicHintMove, setDynamicHintMove] = useState(null); // { from, to, san }
  const [feedback, setFeedback] = useState({ type: 'info', text: '' });
  const [openingInfo, setOpeningInfo] = useState(null);
  const [isHandlingTurn, setIsHandlingTurn] = useState(false);
  const [baselineEval, setBaselineEval] = useState(null);
  const [latestEval, setLatestEval] = useState(null);
  const [challengeOutcome, setChallengeOutcome] = useState(null); // { passed, reason, efficiencyScore, idealLineSan, attemptResp }
  const [coordinateFlash, setCoordinateFlash] = useState(null);

  // Board responsive sizing
  const boardWrapRef = useRef(null);
  const [boardWidth, setBoardWidth] = useState(440);
  const latestLessonIdRef = useRef(null);
  const mountedRef = useRef(true);

  const stockfish = useLessonStockfish();

  const allLessons = useMemo(() => {
    if (!curriculum?.modules) return [];
    return curriculum.modules.flatMap((m) => m.lessons || []);
  }, [curriculum]);

  const activeLesson = useMemo(
    () => allLessons.find((l) => l.id === activeLessonId) || allLessons[0] || null,
    [allLessons, activeLessonId]
  );

  // Measure board container responsively without horizontal overflow on 390px
  useEffect(() => {
    const el = boardWrapRef.current;
    if (!el) return undefined;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const cap = vw < 640 ? vw - 36 : vw >= 1280 ? 520 : 460;
      const avail = Math.min(rect.width || cap, cap);
      const snapped = Math.max(264, Math.floor(avail / 8) * 8);
      setBoardWidth((prev) => (Math.abs(prev - snapped) >= 8 ? snapped : prev));
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [step, activeLessonId]);

  const fetchCurriculum = useCallback(async (preferredId = null) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get('/chess/lessons');
      const data = res.data?.data;
      if (!mountedRef.current) return null;
      setCurriculum(data);

      const flat = (data?.modules || []).flatMap((m) => m.lessons || []);
      setActiveLessonId((prevId) => {
        const requested = preferredId || prevId;
        if (requested && flat.some((l) => l.id === requested)) return requested;
        const firstIncomplete = flat.find((l) => !l.isLocked && !l.isMastered);
        return (firstIncomplete || flat[0] || {}).id || null;
      });
      return data;
    } catch (err) {
      if (mountedRef.current) {
        setLoadError(err?.response?.data?.message || 'Unable to load Chess curriculum.');
      }
      return null;
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    fetchCurriculum(initialLessonId);
    return () => {
      mountedRef.current = false;
    };
  }, [fetchCurriculum, initialLessonId]);

  useEffect(() => {
    if (initialLessonId && allLessons.some((l) => l.id === initialLessonId)) {
      setActiveLessonId(initialLessonId);
      setStep('watch');
    }
  }, [initialLessonId, allLessons]);

  // Reset Watch & Do states cleanly when switching active lesson
  useEffect(() => {
    if (!activeLesson) return;
    if (latestLessonIdRef.current === activeLesson.id) return;
    latestLessonIdRef.current = activeLesson.id;

    setStep('watch');
    setDemoStepIdx(0);
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setIsAutoPlaying(!reduceMotion && (activeLesson.demo?.moves?.length || 0) > 0);
    setChallengeData(null);
    setChallengeOutcome(null);
    setMovesPlayed([]);
    setUserMovesCount(0);
    setHintsUsed(0);
    setHintTier(0);
    setDynamicHintMove(null);
    setTaskIndex(0);
    setOpeningInfo(null);
    setSelectedSquare(null);
    setPendingPromo(null);
    setFeedback({ type: 'info', text: '' });
  }, [activeLesson]);

  // Compute demo timeline FEN & move highlights
  const demoSnapshots = useMemo(() => {
    const startFen = activeLesson?.demo?.startFen || activeLesson?.fen;
    const moves = activeLesson?.demo?.moves || [];
    if (!startFen) return [{ fen: 'start', san: null, caption: '' }];
    const snaps = [{ fen: startFen, san: null, caption: 'Starting demonstration position — watch how the concept unfolds.' }];
    const chess = new Chess(startFen);
    for (let i = 0; i < moves.length; i++) {
      try {
        const res = chess.move(moves[i]);
        snaps.push({
          fen: chess.fen(),
          san: res?.san || moves[i],
          from: res?.from,
          to: res?.to,
          caption: activeLesson?.demo?.captions?.[i] || '',
          highlights: activeLesson?.demo?.highlights?.[i] || null,
        });
      } catch {
        break;
      }
    }
    return snaps;
  }, [activeLesson]);

  // Watch autoplay timer
  useEffect(() => {
    if (step !== 'watch' || !isAutoPlaying) return undefined;
    const maxStep = Math.max(0, demoSnapshots.length - 1);
    if (demoStepIdx >= maxStep) {
      setIsAutoPlaying(false);
      return undefined;
    }
    const baseMs = activeLesson?.demo?.intervalMs || 1200;
    const delayMs = Math.max(350, Math.round(baseMs / playbackSpeed));
    const id = setTimeout(() => {
      setDemoStepIdx((prev) => (prev < maxStep ? prev + 1 : prev));
    }, delayMs);
    return () => clearTimeout(id);
  }, [step, isAutoPlaying, demoStepIdx, demoSnapshots.length, activeLesson, playbackSpeed]);

  // Load interactive Do challenge from server
  const loadChallenge = useCallback(
    async (lessonIdToLoad, requestedVariantIdx = undefined) => {
      if (!lessonIdToLoad) return null;
      setChallengeLoading(true);
      setChallengeData(null);
      setIsAutoPlaying(false);
      setChallengeOutcome(null);
      setMovesPlayed([]);
      setUserMovesCount(0);
      setTaskIndex(0);
      setHintsUsed(0);
      setHintTier(0);
      setDynamicHintMove(null);
      setSelectedSquare(null);
      setPendingPromo(null);
      setOpeningInfo(null);
      setCoordinateFlash(null);
      setIsHandlingTurn(false);

      try {
        const query =
          requestedVariantIdx !== undefined ? `?variantIndex=${requestedVariantIdx}` : '';
        const res = await api.get(`/chess/lessons/${lessonIdToLoad}/challenge${query}`);
        const ch = res.data?.data;
        if (!mountedRef.current || !ch) return null;
        setChallengeData(ch);
        setVariantSeed(ch.variantIndex ?? 0);
        setCurrentFen(ch.fen);
        setFeedback({ type: 'info', text: ch.instruction || '' });
        if (ch.initialBookLookup?.positionName) {
          setOpeningInfo({
            name: ch.initialBookLookup.positionName,
            ecos: ch.initialBookLookup.ecos || [],
            inBook: ch.initialBookLookup.inBook,
          });
        }

        // Capture baseline evaluation quietly in background for non-coordinate tasks
        if (ch.goal !== 'coordinate_task') {
          stockfish
            .analyzePosition(ch.fen, 6)
            .then((evalObj) => {
              if (mountedRef.current) {
                setBaselineEval(evalObj);
                setLatestEval(evalObj);
              }
            })
            .catch(() => {});
        } else {
          setBaselineEval(null);
          setLatestEval(null);
        }
        return ch;
      } catch (err) {
        if (mountedRef.current) {
          setFeedback({
            type: 'error',
            text: err?.response?.data?.message || 'Could not load challenge board.',
          });
        }
        return null;
      } finally {
        if (mountedRef.current) setChallengeLoading(false);
      }
    },
    [stockfish]
  );

  const goToStep = useCallback(
    (targetStep) => {
      if (targetStep === 'review' && !challengeOutcome?.passed) return;
      if (targetStep !== 'watch') setIsAutoPlaying(false);
      setStep(targetStep);
      if (targetStep === 'do' && (!challengeData || challengeData.lessonId !== activeLesson?.id)) {
        loadChallenge(activeLesson?.id);
      }
    },
    [activeLesson?.id, challengeData, challengeOutcome?.passed, loadChallenge]
  );

  const finalizeChallenge = useCallback(
    async ({
      passed,
      reason,
      finalFen,
      lineMoves,
      userCount,
      hintsCount,
      evalSnapshot = null,
    }) => {
      const lessonId = challengeData?.lessonId || activeLesson?.id;
      const eff = computeEfficiencyScore(
        hintsCount,
        userCount,
        challengeData?.moveBudget || 8,
        passed
      );

      let finalEvalObj = evalSnapshot;
      if (!finalEvalObj && finalFen && challengeData?.goal !== 'coordinate_task') {
        try {
          finalEvalObj = await stockfish.analyzePosition(finalFen, 6);
        } catch {
          finalEvalObj = latestEval;
        }
      }
      if (finalEvalObj && mountedRef.current) setLatestEval(finalEvalObj);

      const idealLineSan = uciListToSan(challengeData?.fen, baselineEval?.pvUci || []);

      let attemptResp = null;
      try {
        const resp = await api.post(`/chess/lessons/${lessonId}/attempt`, {
          passed,
          goal: challengeData?.goal,
          movesPlayed: lineMoves.map((m) => m.san),
          userMovesCount: userCount,
          efficiencyScore: eff,
          hintsUsed: hintsCount,
          variantIndex: challengeData?.variantIndex,
          finalEvalCp: finalEvalObj?.scoreCp ?? null,
          mateIn: finalEvalObj?.mateIn ?? null,
          idealLineUci: baselineEval?.pvUci?.slice(0, 8) || [],
          reason,
        });
        attemptResp = resp.data?.data || null;
      } catch {
        attemptResp = null;
      }

      if (!mountedRef.current) return;

      setChallengeOutcome({
        passed,
        reason,
        efficiencyScore: eff,
        idealLineSan,
        lineMoves,
        finalEval: finalEvalObj,
        attemptResp,
      });
      setFeedback({
        type: passed ? 'success' : 'error',
        text: reason,
      });

      if (passed) {
        await fetchCurriculum(lessonId);
        onProgressUpdate?.();
      }
    },
    [
      activeLesson?.id,
      baselineEval?.pvUci,
      challengeData,
      fetchCurriculum,
      latestEval,
      onProgressUpdate,
      stockfish,
    ]
  );

  // Resolve Do player move
  const executePlayerMove = useCallback(
    async (from, to, promotionPiece = undefined) => {
      if (step !== 'do' || !challengeData || challengeOutcome || isHandlingTurn) return false;
      if (challengeData.goal === 'coordinate_task') return false;

      const applied = tryApplyMove(currentFen, {
        from,
        to,
        promotion: promotionPiece,
      });
      if (!applied) {
        setFeedback({ type: 'error', text: 'Illegal move in this position. Try a valid move.' });
        setSelectedSquare(null);
        return false;
      }

      const { chess, moveObj, fenAfter } = applied;
      const playedUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
      const requiredRule = challengeData.requiredMoveRule;

      // Enforce lesson-specific special move on move 1 where relevant
      if (requiredRule === 'en_passant' && userMovesCount === 0 && !moveObj.flags.includes('e')) {
        setFeedback({
          type: 'error',
          text: 'Lesson objective: Capture en passant immediately (diagonally onto the skipped square) before the right expires!',
        });
        setSelectedSquare(null);
        return false;
      }
      if (
        requiredRule === 'castling' &&
        userMovesCount === 0 &&
        !moveObj.flags.includes('k') &&
        !moveObj.flags.includes('q')
      ) {
        setFeedback({
          type: 'error',
          text: 'Lesson objective: Practice castling first (move the King two squares toward an unmoved Rook)!',
        });
        setSelectedSquare(null);
        return false;
      }

      setIsHandlingTurn(true);
      setSelectedSquare(null);
      setDynamicHintMove(null);

      const nextLine = [...movesPlayed, { san: moveObj.san, uci: playedUci, by: 'user' }];
      const nextUserMoves = userMovesCount + 1;
      setCurrentFen(fenAfter);
      setMovesPlayed(nextLine);
      setUserMovesCount(nextUserMoves);

      try {
        const goal = challengeData.goal;
        const budget = challengeData.moveBudget || 8;

        // 1. Opening Line Book Phase
        if (goal === 'opening_line' && (!openingInfo || !openingInfo.leftBook)) {
          const bookResp = await api.post('/chess/openings/evaluate', {
            fen: currentFen,
            move: playedUci,
            lessonId: challengeData.lessonId,
            expectedCategory: challengeData.openingCategory,
            expectedMoves: challengeData.solutionMoves || [],
            replySeed: (challengeData.variantIndex || 0) + nextUserMoves,
          });
          const ev = bookResp.data?.data;

          if (ev?.openingName) {
            setOpeningInfo({
              name: ev.openingName,
              ecos: ev.ecos || [],
              inBook: Boolean(ev.inBook),
              leftBook: !ev.matchedTargetOpening,
            });
          } else {
            setOpeningInfo((prev) => ({ ...(prev || {}), inBook: Boolean(ev?.inBook), leftBook: true }));
          }

          if (ev?.opponentReply) {
            setFeedback({
              type: 'info',
              text: `${ev.explanation || ''} Opponent replies from book: ${ev.opponentReply.san}.`,
            });
            await new Promise((r) => setTimeout(r, 200));
            const replyApplied = tryApplyMove(fenAfter, ev.opponentReply.uci || ev.opponentReply.san);
            const afterReplyFen = replyApplied ? replyApplied.fenAfter : ev.opponentReply.fenAfter;
            const afterReplyLine = [
              ...nextLine,
              { san: ev.opponentReply.san, uci: ev.opponentReply.uci, by: 'book' },
            ];
            if (!mountedRef.current) return true;
            setCurrentFen(afterReplyFen);
            setMovesPlayed(afterReplyLine);

            if (nextUserMoves >= (challengeData.bookPliesRequired || 3)) {
              const checkEval = await stockfish.analyzePosition(afterReplyFen, 6);
              if (checkEval.scoreCp >= (challengeData.evalTargetCp ?? -40)) {
                await finalizeChallenge({
                  passed: true,
                  reason: `Well played! Completed ${nextUserMoves} coherent CC0 theory moves in ${ev.openingName || 'the target opening'}.`,
                  finalFen: afterReplyFen,
                  lineMoves: afterReplyLine,
                  userCount: nextUserMoves,
                  hintsCount: hintsUsed,
                  evalSnapshot: checkEval,
                });
                return true;
              }
            }
            setIsHandlingTurn(false);
            return true;
          }

          // Left book or book line finished: hand off smoothly to Stockfish
          setFeedback({
            type: ev?.matchedTargetOpening ? 'info' : 'warning',
            text: `${ev?.explanation || 'Leaving opening book.'} Stockfish takes over.`,
          });
        }

        // 2. Immediate terminal states after player move
        if (chess.isCheckmate()) {
          await finalizeChallenge({
            passed: true,
            reason: `Checkmate with ${moveObj.san}! Challenge mastered cleanly.`,
            finalFen: fenAfter,
            lineMoves: nextLine,
            userCount: nextUserMoves,
            hintsCount: hintsUsed,
          });
          return true;
        }

        if (chess.isStalemate()) {
          if (goal === 'survive_draw') {
            await finalizeChallenge({
              passed: true,
              reason: 'Stalemate achieved — you held the draw successfully!',
              finalFen: fenAfter,
              lineMoves: nextLine,
              userCount: nextUserMoves,
              hintsCount: hintsUsed,
            });
          } else {
            await finalizeChallenge({
              passed: false,
              reason: `Stalemate trap after ${moveObj.san}! The defender has zero legal moves without being in check. Try another move or variant.`,
              finalFen: fenAfter,
              lineMoves: nextLine,
              userCount: nextUserMoves,
              hintsCount: hintsUsed,
            });
          }
          return true;
        }

        if (goal === 'promote' && moveObj.promotion) {
          const postEval = await stockfish.analyzePosition(fenAfter, 6);
          if (postEval.scoreCp >= 200 || (postEval.mateIn !== null && postEval.mateIn > 0)) {
            await finalizeChallenge({
              passed: true,
              reason: `Promoted cleanly with ${moveObj.san}! Decisive advantage achieved (${formatEvalLabel(postEval.scoreCp, postEval.mateIn)}).`,
              finalFen: fenAfter,
              lineMoves: nextLine,
              userCount: nextUserMoves,
              hintsCount: hintsUsed,
              evalSnapshot: postEval,
            });
            return true;
          }
        }

        // 3. Engine defense reply if game continues
        let latestBoardFen = fenAfter;
        let updatedLine = nextLine;
        let evalAfterReply = null;

        if (!chess.isGameOver()) {
          const sfReply = await stockfish.getBestReply(fenAfter, {
            depth: Math.min(8, challengeData.stockfishDepth || 7),
            skillLevel: goal === 'checkmate' ? 18 : 16,
          });
          if (!mountedRef.current) return true;

          if (sfReply?.bestMoveUci) {
            const engApplied = tryApplyMove(fenAfter, sfReply.bestMoveUci);
            if (engApplied) {
              latestBoardFen = engApplied.fenAfter;
              updatedLine = [
                ...nextLine,
                { san: engApplied.moveObj.san, uci: sfReply.bestMoveUci, by: 'engine' },
              ];
              setCurrentFen(latestBoardFen);
              setMovesPlayed(updatedLine);

              if (engApplied.chess.isCheckmate()) {
                await finalizeChallenge({
                  passed: false,
                  reason: `Stockfish found mate (${engApplied.moveObj.san}). Retry cleanly!`,
                  finalFen: latestBoardFen,
                  lineMoves: updatedLine,
                  userCount: nextUserMoves,
                  hintsCount: hintsUsed,
                });
                return true;
              }

              if (engApplied.chess.isStalemate() || engApplied.chess.isDraw()) {
                if (goal === 'survive_draw') {
                  await finalizeChallenge({
                    passed: true,
                    reason: 'Draw achieved against Stockfish! Fortress held.',
                    finalFen: latestBoardFen,
                    lineMoves: updatedLine,
                    userCount: nextUserMoves,
                    hintsCount: hintsUsed,
                  });
                } else {
                  await finalizeChallenge({
                    passed: false,
                    reason: 'Position ended in a draw instead of winning. Retry and convert cleanly!',
                    finalFen: latestBoardFen,
                    lineMoves: updatedLine,
                    userCount: nextUserMoves,
                    hintsCount: hintsUsed,
                  });
                }
                return true;
              }
            }
          }
        }

        // Evaluate updated board after engine reply
        evalAfterReply = await stockfish.analyzePosition(latestBoardFen, 6);
        if (!mountedRef.current) return true;
        setLatestEval(evalAfterReply);

        const targetCp = challengeData.evalTargetCp ?? 150;
        const playerSide = challengeData.turn || 'w';
        const playerEval = playerSide === 'w' ? evalAfterReply.scoreCp : -evalAfterReply.scoreCp;
        const playerMate =
          evalAfterReply.mateIn === null
            ? null
            : playerSide === 'w'
              ? evalAfterReply.mateIn
              : -evalAfterReply.mateIn;

        // Goal checks after reply
        if (goal === 'win_material') {
          const minPlies = nextUserMoves >= 1;
          const blunderDrop = baselineEval && playerEval < Math.min(targetCp, baselineEval.scoreCp - 120);
          if (minPlies && !blunderDrop && (playerEval >= targetCp || (playerMate !== null && playerMate > 0))) {
            // Require at least 2 user moves for multi-step tactics/conversions unless already overwhelming (+450cp)
            if (nextUserMoves >= 2 || playerEval >= 450 || (playerMate !== null && playerMate > 0)) {
              await finalizeChallenge({
                passed: true,
                reason: `Material/tactical objective achieved (${formatEvalLabel(playerEval, playerMate)}) vs Stockfish!`,
                finalFen: latestBoardFen,
                lineMoves: updatedLine,
                userCount: nextUserMoves,
                hintsCount: hintsUsed,
                evalSnapshot: evalAfterReply,
              });
              return true;
            }
          }
        } else if (goal === 'strategic_hold' || goal === 'opening_line') {
          const neededMoves = goal === 'opening_line' ? (challengeData.bookPliesRequired || 3) : 3;
          if (nextUserMoves >= neededMoves) {
            if (playerEval >= (challengeData.evalTargetCp ?? -80)) {
              await finalizeChallenge({
                passed: true,
                reason: `Positional target held across ${nextUserMoves} moves (${formatEvalLabel(playerEval, playerMate)}) vs Stockfish!`,
                finalFen: latestBoardFen,
                lineMoves: updatedLine,
                userCount: nextUserMoves,
                hintsCount: hintsUsed,
                evalSnapshot: evalAfterReply,
              });
              return true;
            }
          }
        } else if (goal === 'survive_draw') {
          if (nextUserMoves >= 4) {
            if (playerEval >= (challengeData.evalTargetCp ?? -85)) {
              await finalizeChallenge({
                passed: true,
                reason: `Defensive fortress held cleanly across ${nextUserMoves} moves (${formatEvalLabel(playerEval, playerMate)})!`,
                finalFen: latestBoardFen,
                lineMoves: updatedLine,
                userCount: nextUserMoves,
                hintsCount: hintsUsed,
                evalSnapshot: evalAfterReply,
              });
              return true;
            }
          }
        }

        // Check move budget exhaustion
        if (nextUserMoves >= budget) {
          await finalizeChallenge({
            passed: false,
            reason: `Move budget (${budget}) reached before achieving goal (${formatEvalLabel(playerEval, playerMate)}). Retry this position or load a new one!`,
            finalFen: latestBoardFen,
            lineMoves: updatedLine,
            userCount: nextUserMoves,
            hintsCount: hintsUsed,
            evalSnapshot: evalAfterReply,
          });
          return true;
        }

        const lastMove = updatedLine[updatedLine.length - 1];
        const statusPrefix =
          lastMove?.by === 'engine'
            ? `Stockfish played ${lastMove.san}.`
            : `Played ${moveObj.san}.`;
        setFeedback({
          type: 'info',
          text: `${statusPrefix} Eval: ${formatEvalLabel(playerEval, playerMate)}. ${budget - nextUserMoves} moves remaining.`,
        });
        return true;
      } finally {
        if (mountedRef.current) setIsHandlingTurn(false);
      }
    },
    [
      baselineEval,
      challengeData,
      challengeOutcome,
      currentFen,
      finalizeChallenge,
      hintsUsed,
      isHandlingTurn,
      movesPlayed,
      openingInfo,
      step,
      stockfish,
      userMovesCount,
    ]
  );

  // Coordinate task square click handler
  const handleCoordinateTaskClick = useCallback(
    async (square) => {
      if (!challengeData || challengeOutcome || isHandlingTurn) return;
      const tasks = challengeData.tasks || [];
      const currentTask = tasks[taskIndex];
      if (!currentTask) return;

      const nextUserMoves = userMovesCount + 1;
      const nextLine = [...movesPlayed, { san: square, uci: square, by: 'user' }];
      setMovesPlayed(nextLine);
      setUserMovesCount(nextUserMoves);

      if (square === currentTask.targetSquare) {
        setCoordinateFlash({ square, ok: true });
        const nextTaskIdx = taskIndex + 1;
        setDynamicHintMove(null);
        if (nextTaskIdx >= tasks.length) {
          await finalizeChallenge({
            passed: true,
            reason: `All ${tasks.length} board coordinate targets nailed cleanly!`,
            finalFen: currentFen,
            lineMoves: nextLine,
            userCount: nextUserMoves,
            hintsCount: hintsUsed,
            evalSnapshot: { scoreCp: 100, mateIn: null },
          });
        } else {
          setTaskIndex(nextTaskIdx);
          setFeedback({
            type: 'success',
            text: `Correct (${square})! Next target: ${tasks[nextTaskIdx].prompt}`,
          });
        }
      } else {
        setCoordinateFlash({ square, ok: false });
        if (nextUserMoves >= (challengeData.moveBudget || 6)) {
          await finalizeChallenge({
            passed: false,
            reason: `Move budget reached (${square} was not ${currentTask.targetSquare}). Retry and trace files (a–h) & ranks (1–8)!`,
            finalFen: currentFen,
            lineMoves: nextLine,
            userCount: nextUserMoves,
            hintsCount: hintsUsed,
            evalSnapshot: { scoreCp: 0, mateIn: null },
          });
        } else {
          setFeedback({
            type: 'error',
            text: `Clicked ${square}, but looking for: ${currentTask.prompt}`,
          });
        }
      }
    },
    [
      challengeData,
      challengeOutcome,
      currentFen,
      finalizeChallenge,
      hintsUsed,
      isHandlingTurn,
      movesPlayed,
      taskIndex,
      userMovesCount,
    ]
  );

  // Drag & drop piece
  const onPieceDrop = useCallback(
    (sourceSquare, targetSquare) => {
      if (step !== 'do' || !challengeData || challengeOutcome || isHandlingTurn) return false;
      if (challengeData.goal === 'coordinate_task') return false;
      if (sourceSquare === targetSquare) return false;

      const chess = new Chess(currentFen);
      if (isLegalPromotion(chess, sourceSquare, targetSquare)) {
        setPendingPromo({ from: sourceSquare, to: targetSquare });
        return true;
      }
      executePlayerMove(sourceSquare, targetSquare);
      return true;
    },
    [challengeData, challengeOutcome, currentFen, executePlayerMove, isHandlingTurn, step]
  );

  // Click square on board (click-to-move OR coordinate_task)
  const onSquareClick = useCallback(
    (square) => {
      if (step !== 'do' || !challengeData || challengeOutcome || isHandlingTurn) return;

      if (challengeData.goal === 'coordinate_task') {
        handleCoordinateTaskClick(square);
        return;
      }

      const chess = new Chess(currentFen);
      if (!selectedSquare) {
        const piece = chess.get(square);
        if (piece && piece.color === chess.turn()) {
          setSelectedSquare(square);
        }
        return;
      }

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      if (isLegalPromotion(chess, selectedSquare, square)) {
        setPendingPromo({ from: selectedSquare, to: square });
        setSelectedSquare(null);
        return;
      }

      const legalTargets = chess.moves({ square: selectedSquare, verbose: true }).map((m) => m.to);
      if (legalTargets.includes(square)) {
        executePlayerMove(selectedSquare, square);
        return;
      }

      const clickedPiece = chess.get(square);
      if (clickedPiece && clickedPiece.color === chess.turn()) {
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
      }
    },
    [
      challengeData,
      challengeOutcome,
      currentFen,
      executePlayerMove,
      handleCoordinateTaskClick,
      isHandlingTurn,
      selectedSquare,
      step,
    ]
  );

  // Keyboard accessibility for pawn promotion modal
  usePromotionKeyboard({
    isOpen: Boolean(pendingPromo),
    onSelect: (pieceChar) => {
      if (!pendingPromo) return;
      const { from, to } = pendingPromo;
      setPendingPromo(null);
      executePlayerMove(from, to, pieceChar);
    },
    onCancel: () => setPendingPromo(null),
  });

  // 3-level progressive Hint Ladder
  const handleHint = useCallback(async () => {
    if (!challengeData || challengeOutcome) return;
    const nextTier = Math.min(3, hintTier + 1);
    const nextUsed = hintsUsed + (hintTier < 3 ? 1 : 0);
    setHintTier(nextTier);
    setHintsUsed(nextUsed);

    if (challengeData.goal === 'coordinate_task') {
      const task = challengeData.tasks?.[taskIndex];
      if (!task) return;
      if (nextTier >= 2) {
        setDynamicHintMove({ from: task.targetSquare, to: task.targetSquare, san: task.targetSquare });
      }
      setFeedback({
        type: 'info',
        text:
          nextTier === 1
            ? `Hint 1 (Nudge): ${task.nudge || challengeData.hints?.[0]}`
            : nextTier === 2
              ? `Hint 2: Scan ${task.targetSquare[0]}-file (letter at bottom).`
              : `Hint 3: Target square is ${task.targetSquare}.`,
      });
      return;
    }

    if (nextTier === 1) {
      setFeedback({
        type: 'info',
        text: `Hint 1 (Nudge): ${challengeData.hints?.[0] || challengeData.instruction}`,
      });
      return;
    }

    // For Level 2 (highlight piece) & Level 3 (show move arrow + SAN), compute exact engine best move for current position
    let bestFrom = null;
    let bestTo = null;
    let bestSan = null;
    try {
      const analysis = await stockfish.analyzePosition(currentFen, 7);
      if (analysis?.bestMoveUci && /^[a-h][1-8][a-h][1-8]/.test(analysis.bestMoveUci)) {
        bestFrom = analysis.bestMoveUci.slice(0, 2);
        bestTo = analysis.bestMoveUci.slice(2, 4);
        const res = tryApplyMove(currentFen, analysis.bestMoveUci);
        bestSan = res?.moveObj?.san || analysis.bestMoveUci;
      }
    } catch {
      bestSan = null;
    }

    if (!bestSan && Array.isArray(challengeData.solutionMoves) && challengeData.solutionMoves[0]) {
      const res = tryApplyMove(currentFen, challengeData.solutionMoves[0]);
      if (res) {
        bestFrom = res.moveObj.from;
        bestTo = res.moveObj.to;
        bestSan = res.moveObj.san;
      }
    }

    if (bestFrom && bestTo) {
      setDynamicHintMove({ from: bestFrom, to: bestTo, san: bestSan });
    }

    if (nextTier === 2) {
      setFeedback({
        type: 'warning',
        text: bestFrom
          ? `Hint 2 (Piece): Look closely at your piece on ${bestFrom}. (2+ hints reduce mastery credit to 0.5x)`
          : `Hint 2: ${challengeData.hints?.[1] || ''}`,
      });
    } else {
      setFeedback({
        type: 'warning',
        text: bestSan
          ? `Hint 3 (Move): Consider playing ${bestSan} (${bestFrom} -> ${bestTo}). (0.5x reduced mastery credit applies)`
          : `Hint 3: ${challengeData.hints?.[2] || ''}`,
      });
    }
  }, [challengeData, challengeOutcome, currentFen, hintTier, hintsUsed, stockfish, taskIndex]);

  // Compute active board FEN, arrows, and square highlights
  const activeSnap = demoSnapshots[Math.min(demoStepIdx, demoSnapshots.length - 1)] || demoSnapshots[0];
  const boardFen = step === 'watch' ? activeSnap?.fen || 'start' : step === 'read' ? challengeData?.fen || activeLesson?.demo?.startFen || 'start' : currentFen;

  const customSquareStyles = useMemo(() => {
    const styles = {};
    if (step === 'watch' && activeSnap) {
      if (activeSnap.from) styles[activeSnap.from] = { backgroundColor: 'rgba(56, 189, 248, 0.25)' };
      if (activeSnap.to) styles[activeSnap.to] = { backgroundColor: 'rgba(56, 189, 248, 0.4)' };
      for (const sq of activeSnap.highlights?.squares || []) {
        styles[sq] = styles[sq] || { backgroundColor: 'rgba(250, 204, 21, 0.28)' };
      }
      return styles;
    }

    if (step === 'do') {
      if (coordinateFlash?.square) {
        styles[coordinateFlash.square] = {
          backgroundColor: coordinateFlash.ok
            ? 'rgba(16, 185, 129, 0.55)'
            : 'rgba(244, 63, 94, 0.55)',
        };
      }
      if (selectedSquare) {
        styles[selectedSquare] = { backgroundColor: 'rgba(56, 189, 248, 0.45)' };
        try {
          const c = new Chess(currentFen);
          for (const m of c.moves({ square: selectedSquare, verbose: true })) {
            styles[m.to] = {
              background: m.captured
                ? 'radial-gradient(circle, transparent 55%, rgba(56, 189, 248, 0.45) 60%)'
                : 'radial-gradient(circle, rgba(56, 189, 248, 0.45) 22%, transparent 25%)',
            };
          }
        } catch {
          // ignore
        }
      }
      if (hintTier >= 2 && dynamicHintMove?.from) {
        styles[dynamicHintMove.from] = {
          backgroundColor: 'rgba(245, 158, 11, 0.48)',
          boxShadow: 'inset 0 0 0 3px #f59e0b',
        };
      }
    }
    return styles;
  }, [step, activeSnap, coordinateFlash, selectedSquare, currentFen, hintTier, dynamicHintMove]);

  const customArrows = useMemo(() => {
    if (step === 'watch' && activeSnap?.highlights?.arrows) {
      return activeSnap.highlights.arrows.map((a) => [a[0], a[1], 'rgba(14, 165, 233, 0.8)']);
    }
    if (step === 'do' && hintTier >= 3 && dynamicHintMove?.from && dynamicHintMove?.to && dynamicHintMove.from !== dynamicHintMove.to) {
      return [[dynamicHintMove.from, dynamicHintMove.to, 'rgba(245, 158, 11, 0.9)']];
    }
    return [];
  }, [step, activeSnap, hintTier, dynamicHintMove]);

  // Expose deterministic E2E hook
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.__lessonTest = {
      getState: () => ({
        lessonId: activeLesson?.id || null,
        step,
        demoIndex: demoStepIdx,
        demoTotal: Math.max(0, demoSnapshots.length - 1),
        isAutoPlaying,
        challengeGoal: challengeData?.goal || null,
        fen: currentFen,
        movesUsed: userMovesCount,
        moveBudget: challengeData?.moveBudget || 0,
        hintsUsed,
        hintTier,
        openingInfo,
        passed: Boolean(challengeOutcome?.passed),
        outcomeReason: challengeOutcome?.reason || null,
        mastered: Boolean(activeLesson?.isMastered),
        masteryPoints: activeLesson?.masteryPoints || 0,
        totalMastered: curriculum?.masteredLessonsCount || 0,
        totalLessons: curriculum?.totalLessons || 0,
        engineReady: stockfish.isReady,
        engineThinking: stockfish.isThinking,
      }),
      playMove: (from, to, promotion) => executePlayerMove(from, to, promotion),
      clickSquare: (sq) => handleCoordinateTaskClick(sq),
      selectLesson: (id) => {
        latestLessonIdRef.current = null;
        setActiveLessonId(id);
      },
    };
    return () => {
      delete window.__lessonTest;
    };
  }, [
    activeLesson,
    step,
    demoStepIdx,
    demoSnapshots.length,
    isAutoPlaying,
    challengeData,
    currentFen,
    userMovesCount,
    hintsUsed,
    hintTier,
    openingInfo,
    challengeOutcome,
    curriculum,
    stockfish.isReady,
    stockfish.isThinking,
    executePlayerMove,
    handleCoordinateTaskClick,
  ]);

  if (loading && !curriculum) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-8 text-center text-sm font-mono text-slate-500">
        Loading 43-lesson interactive curriculum...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-6 text-center">
        <p className="text-sm text-rose-700 dark:text-rose-300 font-medium">{loadError}</p>
        <button
          type="button"
          onClick={() => fetchCurriculum()}
          className="mt-3 px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-mono hover:bg-rose-500"
        >
          Retry
        </button>
      </div>
    );
  }

  const nextLessonId = (() => {
    const idx = allLessons.findIndex((l) => l.id === activeLesson?.id);
    return idx >= 0 && idx + 1 < allLessons.length ? allLessons[idx + 1].id : null;
  })();

  const curriculumListNode = (
    <div className="space-y-3">
      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
        <div className="flex items-center justify-between text-xs font-mono mb-1.5">
          <span className="text-slate-600 dark:text-slate-400 uppercase tracking-wider">Mastery</span>
          <span className="font-bold text-slate-900 dark:text-white" data-testid="curriculum-mastered-count">
            {curriculum?.masteredLessonsCount || 0} / {curriculum?.totalLessons || 43} Mastered
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{
              width: `${Math.round(((curriculum?.masteredLessonsCount || 0) / Math.max(1, curriculum?.totalLessons || 43)) * 100)}%`,
            }}
          />
        </div>
      </div>

      {curriculum?.recommendations?.length > 0 && (
        <div className="p-2.5 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/20">
          <div className="text-[10px] font-mono uppercase tracking-wider text-sky-700 dark:text-sky-300 mb-1.5 flex items-center gap-1">
            <Sparkles size={12} /> Recommended Next
          </div>
          <div className="space-y-1">
            {curriculum.recommendations.slice(0, 2).map((rec) => (
              <button
                key={rec.lessonId}
                type="button"
                onClick={() => {
                  latestLessonIdRef.current = null;
                  setActiveLessonId(rec.lessonId);
                  setShowSidebarMobile(false);
                }}
                className="w-full text-left text-xs px-2 py-1 rounded-md hover:bg-sky-100 dark:hover:bg-sky-900/40 text-slate-800 dark:text-slate-200 transition truncate"
              >
                {rec.title}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2 max-h-[62vh] overflow-y-auto pr-1">
        {(curriculum?.modules || []).map((mod) => (
          <div key={mod.key} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b111e] overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold font-mono uppercase tracking-wider text-slate-700 dark:text-slate-300 truncate">
                {mod.order}. {mod.title}
              </span>
              <span className="text-[10px] font-mono text-slate-500 shrink-0">
                {mod.masteredCount}/{mod.totalCount}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {mod.lessons.map((lesson) => {
                const isSelected = lesson.id === activeLesson?.id;
                const req = lesson.requiredChallenges || 2;
                const pts = lesson.masteryPoints || 0;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    disabled={lesson.isLocked}
                    data-testid={`lesson-item-${lesson.id}`}
                    onClick={() => {
                      latestLessonIdRef.current = null;
                      setActiveLessonId(lesson.id);
                      setShowSidebarMobile(false);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition ${
                      isSelected
                        ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-100 font-semibold border-l-2 border-sky-500'
                        : lesson.isLocked
                          ? 'opacity-50 cursor-not-allowed text-slate-400'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="truncate">{lesson.title}</span>
                    <span className="shrink-0 flex items-center gap-1 text-[10px] font-mono">
                      {lesson.isLocked ? (
                        <Lock size={12} />
                      ) : lesson.isMastered ? (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                          <CheckCircle2 size={13} /> {pts}/{req}
                        </span>
                      ) : pts > 0 ? (
                        <span className="text-amber-600 dark:text-amber-400">{pts}/{req}</span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      data-testid="lesson-player"
      className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-4 items-start overflow-x-hidden"
    >
      {/* Mobile Curriculum Toggle */}
      <div className="lg:hidden flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] px-3 py-2">
        <button
          type="button"
          onClick={() => setShowSidebarMobile((v) => !v)}
          className="text-xs font-mono font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1.5"
        >
          <BookOpen size={14} />
          {showSidebarMobile ? 'Hide Curriculum' : `Lessons (${curriculum?.masteredLessonsCount || 0}/${curriculum?.totalLessons || 43})`}
        </button>
        <span className="text-[11px] font-mono text-slate-500 truncate max-w-[180px]">
          {activeLesson?.title}
        </span>
      </div>

      {showSidebarMobile && <div className="lg:hidden">{curriculumListNode}</div>}

      {/* Desktop Curriculum Sidebar */}
      <aside className="hidden lg:block">{curriculumListNode}</aside>

      {/* Main Teaching Chamber */}
      {activeLesson && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-3 sm:p-5 min-w-0">
          {/* Top Lesson Bar + 4-Step Loop */}
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span>{activeLesson.moduleTitle}</span>
                <span>•</span>
                <span className={activeLesson.isMastered ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : ''}>
                  {activeLesson.isMastered
                    ? `Mastered (${activeLesson.masteryPoints || 2}/${activeLesson.requiredChallenges || 2})`
                    : `Progress: ${activeLesson.masteryPoints || 0}/${activeLesson.requiredChallenges || 2}`}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                {activeLesson.title}
              </h2>
            </div>

            {/* 4-Step Loop Tabs */}
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lesson learning loop">
              {STEPS.map((s) => {
                const Icon = s.icon;
                const locked = s.id === 'review' && !challengeOutcome?.passed;
                const active = step === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={locked}
                    data-testid={`lesson-step-tab-${s.id}`}
                    onClick={() => goToStep(s.id)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 transition border ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-500 dark:text-slate-950 dark:border-sky-400'
                        : locked
                          ? 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800'
                          : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-sky-400'
                    }`}
                  >
                    {locked ? <Lock size={12} /> : <Icon size={13} />}
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Board + Step Workspace */}
          <div className="mt-4 grid grid-cols-1 xl:grid-cols-[auto_1fr] gap-5 items-start">
            {/* Large Fit-to-Page Interactive Board */}
            <div ref={boardWrapRef} className="lesson-board-container w-full flex flex-col items-center xl:items-start">
              <div
                className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm"
                style={{ width: boardWidth, height: boardWidth, maxWidth: '100%' }}
              >
                <Chessboard
                  id="lesson-player-board"
                  position={boardFen}
                  boardWidth={boardWidth}
                  boardOrientation={challengeData?.turn === 'b' && step === 'do' ? 'black' : 'white'}
                  arePiecesDraggable={step === 'do' && challengeData?.goal !== 'coordinate_task' && !challengeOutcome && !isHandlingTurn}
                  onPieceDrop={onPieceDrop}
                  onSquareClick={onSquareClick}
                  customSquareStyles={customSquareStyles}
                  customArrows={customArrows}
                  animationDuration={180}
                  customDarkSquareStyle={{ backgroundColor: boardTheme?.darkSquare || '#475569' }}
                  customLightSquareStyle={{ backgroundColor: boardTheme?.lightSquare || '#cbd5e1' }}
                />

                {/* Pawn Promotion Dialog */}
                {pendingPromo && (
                  <div
                    role="dialog"
                    aria-label="Choose pawn promotion piece"
                    className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center p-4 z-20"
                  >
                    <p className="text-xs font-mono text-white mb-2 uppercase tracking-wider">
                      Promote Pawn (Q / R / B / N • Esc cancel)
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {LEGAL_PROMOTION_PIECES.map((pieceCode) => (
                        <button
                          key={pieceCode}
                          type="button"
                          onClick={() => {
                            const normalized = extractPromotionPiece(pieceCode);
                            const { from, to } = pendingPromo;
                            setPendingPromo(null);
                            if (normalized) executePlayerMove(from, to, normalized);
                          }}
                          className="px-3 py-2 rounded-lg bg-white text-slate-900 font-bold text-sm hover:bg-sky-200 transition"
                        >
                          {PROMO_LABELS[pieceCode]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {step === 'do' && (isHandlingTurn || stockfish.isThinking) && (
                  <div className="absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-slate-950/80 text-white text-[11px] font-mono">
                    Stockfish evaluating...
                  </div>
                )}
              </div>

              {/* Compact Move Strip below board during Watch / Do */}
              {(step === 'watch' || step === 'do') && (
                <div className="w-full mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-mono" style={{ maxWidth: boardWidth }}>
                  {step === 'watch'
                    ? (activeLesson.demo?.moves || []).map((mv, idx) => (
                        <button
                          key={`${mv}-${idx}`}
                          type="button"
                          onClick={() => {
                            setIsAutoPlaying(false);
                            setDemoStepIdx(idx + 1);
                          }}
                          className={`px-2 py-0.5 rounded border transition ${
                            demoStepIdx === idx + 1
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {Math.floor(idx / 2) + 1}
                          {idx % 2 === 0 ? '. ' : '... '}
                          {mv}
                        </button>
                      ))
                    : movesPlayed.map((m, idx) => (
                        <span
                          key={`${m.san}-${idx}`}
                          className={`px-2 py-0.5 rounded border ${
                            m.by === 'user'
                              ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {idx + 1}. {m.san}
                        </span>
                      ))}
                </div>
              )}
            </div>

            {/* Right / Contextual Step Panel */}
            <div className="min-w-0 space-y-4">
              {/* STEP 1: WATCH */}
              {step === 'watch' && (
                <div data-testid="lesson-step-watch" className="space-y-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Watch: Animated Concept ({demoStepIdx} / {Math.max(0, demoSnapshots.length - 1)})
                      </span>
                      <div className="flex items-center gap-1">
                        {[0.5, 1, 1.5, 2].map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setPlaybackSpeed(spd)}
                            className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                              playbackSpeed === spd
                                ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-500 dark:text-slate-950 dark:border-sky-400'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200" data-testid="watch-caption">
                      {activeSnap?.caption || activeLesson.summary}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        data-testid="watch-play-pause"
                        onClick={() => {
                          if (!isAutoPlaying && demoStepIdx >= demoSnapshots.length - 1) {
                            setDemoStepIdx(0);
                          }
                          setIsAutoPlaying((p) => !p);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950 text-xs font-mono font-semibold flex items-center gap-1.5"
                      >
                        {isAutoPlaying ? <Pause size={13} /> : <Play size={13} />}
                        {isAutoPlaying ? 'Pause' : 'Play'}
                      </button>
                      <button
                        type="button"
                        data-testid="watch-step-back"
                        disabled={demoStepIdx <= 0}
                        onClick={() => {
                          setIsAutoPlaying(false);
                          setDemoStepIdx((i) => Math.max(0, i - 1));
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono disabled:opacity-40 flex items-center gap-1 text-slate-700 dark:text-slate-200"
                      >
                        <ChevronLeft size={13} /> Back
                      </button>
                      <button
                        type="button"
                        data-testid="watch-step-forward"
                        disabled={demoStepIdx >= demoSnapshots.length - 1}
                        onClick={() => {
                          setIsAutoPlaying(false);
                          setDemoStepIdx((i) => Math.min(demoSnapshots.length - 1, i + 1));
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono disabled:opacity-40 flex items-center gap-1 text-slate-700 dark:text-slate-200"
                      >
                        Step <ChevronRight size={13} />
                      </button>
                      <button
                        type="button"
                        data-testid="watch-restart"
                        onClick={() => {
                          setDemoStepIdx(0);
                          setIsAutoPlaying(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono flex items-center gap-1 text-slate-700 dark:text-slate-200"
                      >
                        <RotateCcw size={13} /> Restart
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="watch-continue-read"
                    onClick={() => goToStep('read')}
                    className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
                  >
                    Continue to Read <ChevronRight size={16} />
                  </button>
                </div>
              )}

              {/* STEP 2: READ */}
              {step === 'read' && (
                <div data-testid="lesson-step-read" className="space-y-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
                    <div className="text-xs font-mono font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      Read: Core Principle
                    </div>
                    <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200" data-testid="read-summary">
                      {activeLesson.text?.summary || activeLesson.summary}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20">
                    <div className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1 flex items-center gap-1.5">
                      <Lightbulb size={14} /> Key Idea
                    </div>
                    <p className="text-sm text-emerald-950 dark:text-emerald-100 font-medium">
                      {activeLesson.text?.keyIdea}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20">
                    <div className="text-xs font-mono font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-2">
                      Common Mistakes to Avoid
                    </div>
                    <ul className="space-y-1.5 text-sm text-amber-950 dark:text-amber-100 list-disc pl-5">
                      {(activeLesson.text?.commonMistakes || []).map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => goToStep('watch')}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300"
                    >
                      Rewatch Demo
                    </button>
                    <button
                      type="button"
                      data-testid="read-start-do"
                      onClick={() => goToStep('do')}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
                    >
                      Practice Now (Do) <Target size={16} />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: DO */}
              {step === 'do' && (
                <div data-testid="lesson-step-do" className="space-y-4">
                  {challengeLoading ? (
                    <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-mono text-slate-500">
                      Loading live challenge position...
                    </div>
                  ) : (
                    <>
                      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                            <Target size={14} /> {challengeData?.goalLabel || 'Interactive Challenge'}
                          </span>
                          <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200" data-testid="do-move-budget">
                            Moves: {userMovesCount} / {challengeData?.moveBudget || 8}
                          </span>
                        </div>

                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {challengeData?.goal === 'coordinate_task' && challengeData?.tasks?.[taskIndex]
                            ? `Task ${taskIndex + 1}/${challengeData.tasks.length}: ${challengeData.tasks[taskIndex].prompt}`
                            : challengeData?.instruction}
                        </p>

                        {openingInfo && (
                          <div className="text-xs font-mono px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200">
                            Book: {openingInfo.name || 'Classical System'} {openingInfo.ecos?.length ? `[${openingInfo.ecos[0]}]` : ''} • CC0 Lichess Theory
                          </div>
                        )}

                        {latestEval && challengeData?.goal !== 'coordinate_task' && (
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-2">
                            <TrendingUp size={13} /> Engine Eval: <strong className="text-slate-800 dark:text-slate-200">{formatEvalLabel(latestEval.scoreCp, latestEval.mateIn)}</strong>
                          </div>
                        )}
                      </div>

                      {feedback.text && (
                        <div
                          data-testid="do-feedback"
                          className={`p-3.5 rounded-xl border text-sm leading-relaxed ${
                            feedback.type === 'success'
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-100'
                              : feedback.type === 'error'
                                ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-100'
                                : feedback.type === 'warning'
                                  ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {feedback.text}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid="do-hint-btn"
                          disabled={Boolean(challengeOutcome) || hintTier >= 3}
                          onClick={handleHint}
                          className="px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs font-mono font-semibold flex items-center gap-1.5 disabled:opacity-45"
                        >
                          <HelpCircle size={14} />
                          Hint ({hintTier}/3)
                        </button>

                        <button
                          type="button"
                          data-testid="do-retry-same"
                          onClick={() => loadChallenge(activeLesson.id, variantSeed)}
                          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:border-sky-400"
                        >
                          <RotateCcw size={13} /> Reset Board
                        </button>

                        <button
                          type="button"
                          data-testid="do-new-variant"
                          onClick={() => loadChallenge(activeLesson.id, variantSeed + 1)}
                          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:border-sky-400"
                        >
                          <Sparkles size={13} /> New Position
                        </button>
                      </div>

                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {hintsUsed >= 2
                          ? 'Reduced mastery credit active (0.5x point for this solve due to 2+ hints).'
                          : 'Mastery: Solve 2 varied challenges with <=1 hint each for full credit (2+ hints grant 0.5 credit).'}
                      </p>

                      {challengeOutcome?.passed && (
                        <button
                          type="button"
                          data-testid="do-open-review"
                          onClick={() => goToStep('review')}
                          className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
                        >
                          Continue to Review & Analysis <Award size={16} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* STEP 4: REVIEW */}
              {step === 'review' && challengeOutcome && (
                <div data-testid="lesson-step-review" className="space-y-4">
                  <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1.5">
                        <ShieldCheck size={15} /> Challenge Completed
                      </div>
                      <p className="text-sm font-medium text-emerald-950 dark:text-emerald-100 mt-0.5">
                        {challengeOutcome.reason}
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300" data-testid="review-efficiency-score">
                        {challengeOutcome.efficiencyScore} / 100
                      </div>
                      <div className="text-[10px] uppercase text-emerald-600 dark:text-emerald-400">
                        Efficiency Score
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                      <div className="text-[11px] font-mono uppercase text-slate-500 mb-1">Your Played Line</div>
                      <p className="text-xs font-mono text-slate-900 dark:text-slate-100 break-words">
                        {challengeOutcome.lineMoves?.map((m) => m.san).join(' ') || 'Completed'}
                      </p>
                      <div className="text-[11px] font-mono text-slate-500 mt-2">
                        Final Eval: <strong className="text-slate-800 dark:text-slate-200">{formatEvalLabel(challengeOutcome.finalEval?.scoreCp, challengeOutcome.finalEval?.mateIn)}</strong>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                      <div className="text-[11px] font-mono uppercase text-slate-500 mb-1">Stockfish Ideal Continuation</div>
                      <p className="text-xs font-mono text-sky-700 dark:text-sky-300 break-words">
                        {challengeOutcome.idealLineSan?.length
                          ? challengeOutcome.idealLineSan.join(' ')
                          : challengeData?.solutionMoves?.slice(0, 3).join(' ') || 'Position converted cleanly'}
                      </p>
                      <div className="text-[11px] font-mono text-slate-500 mt-2">
                        Hints Used: <strong>{hintsUsed}</strong>
                        {challengeOutcome.attemptResp?.reducedCreditApplied ? ' (0.5 credit awarded)' : ' (+1.0 full credit)'}
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-slate-600 dark:text-slate-400">
                      Lesson Mastery Progress
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white" data-testid="review-mastery-status">
                      {challengeOutcome.attemptResp?.masteryPoints ?? activeLesson.masteryPoints ?? 1} /{' '}
                      {challengeOutcome.attemptResp?.requiredChallenges ?? activeLesson.requiredChallenges ?? 2}{' '}
                      {challengeOutcome.attemptResp?.mastered ? '• LESSON MASTERED!' : '• Solve 1 more variant to master'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="review-practice-another"
                      onClick={() => {
                        setStep('do');
                        loadChallenge(activeLesson.id, variantSeed + 1);
                      }}
                      className="px-4 py-2.5 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200 text-xs font-mono font-semibold flex items-center gap-1.5"
                    >
                      <Sparkles size={14} /> Practice New Variant
                    </button>

                    {nextLessonId && (
                      <button
                        type="button"
                        data-testid="review-next-lesson"
                        onClick={() => {
                          latestLessonIdRef.current = null;
                          setActiveLessonId(nextLessonId);
                        }}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition"
                      >
                        Next Lesson <ChevronRight size={16} />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
