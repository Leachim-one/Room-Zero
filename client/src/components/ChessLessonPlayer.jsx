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
import { BottomSheet } from './ui';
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

const PIECE_CP = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function computeMaterialCp(fen, side = 'w') {
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      return chess.turn() === side ? -9900 : 9900;
    }
    const board = chess.board();
    let whiteSum = 0;
    let blackSum = 0;
    for (const row of board) {
      for (const cell of row) {
        if (!cell) continue;
        const val = PIECE_CP[cell.type] || 0;
        if (cell.color === 'w') whiteSum += val;
        else blackSum += val;
      }
    }
    return side === 'w' ? whiteSum - blackSum : blackSum - whiteSum;
  } catch {
    return 0;
  }
}

function normalizeSan(san) {
  return String(san || '').replace(/[+#?!]/g, '').trim();
}

function matchesKeyMove(moveObj, keyMoves = []) {
  if (!moveObj || !Array.isArray(keyMoves) || keyMoves.length === 0) return false;
  const uci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
  const sanNorm = normalizeSan(moveObj.san);
  return keyMoves.some((k) => {
    const clean = String(k || '').trim();
    return clean === uci || normalizeSan(clean) === sanNorm;
  });
}

function pickFallbackOpponentMove(chess) {
  const legal = chess.moves({ verbose: true });
  if (!legal || legal.length === 0) return null;
  let best = legal[0];
  let bestScore = -9999;
  for (const m of legal) {
    let score = 0;
    const probe = new Chess(chess.fen());
    probe.move(m);
    if (probe.isCheckmate()) score += 10000;
    else if (probe.inCheck()) score += 45;
    if (m.captured) score += PIECE_CP[m.captured] || 100;
    if (m.promotion) score += 800;
    if (/^[de][45]$/.test(m.to)) score += 20;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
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
  const [undoStack, setUndoStack] = useState([]);
  const [techniqueMatched, setTechniqueMatched] = useState(false);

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
    setCurrentFen(activeLesson.demo?.startFen || activeLesson.fen || 'start');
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
    setBaselineEval(null);
    setLatestEval(null);
    setIsHandlingTurn(false);
    setUndoStack([]);
    setTechniqueMatched(false);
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
      setUndoStack([]);
      setTechniqueMatched(false);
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
          const fallbackMat = computeMaterialCp(ch.fen, ch.turn || 'w');
          setBaselineEval({ scoreCp: fallbackMat, mateIn: null, pvUci: [] });
          setLatestEval({ scoreCp: fallbackMat, mateIn: null, pvUci: [] });
          stockfish
            .analyzePosition(ch.fen, 6)
            .then((evalObj) => {
              if (mountedRef.current && evalObj) {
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

  const playerSide = useMemo(() => {
    if (challengeData?.turn === 'b' || challengeData?.turn === 'w') return challengeData.turn;
    const fenToCheck = challengeData?.fen || currentFen;
    return String(fenToCheck || '').split(' ')[1] === 'b' ? 'b' : 'w';
  }, [challengeData, currentFen]);

  const currentTurn = useMemo(() => {
    try {
      return new Chess(currentFen).turn();
    } catch {
      return playerSide;
    }
  }, [currentFen, playerSide]);

  const isPlayerTurn =
    step === 'do' &&
    Boolean(challengeData) &&
    challengeData.goal !== 'coordinate_task' &&
    !challengeOutcome &&
    !isHandlingTurn &&
    currentTurn === playerSide;

  const handleResetPosition = useCallback(() => {
    if (!challengeData) return;
    setCurrentFen(challengeData.fen);
    setMovesPlayed([]);
    setUndoStack([]);
    setUserMovesCount(0);
    setTechniqueMatched(false);
    setChallengeOutcome(null);
    setSelectedSquare(null);
    setPendingPromo(null);
    setDynamicHintMove(null);
    setHintTier(0);
    setCoordinateFlash(null);
    setTaskIndex(0);
    setIsHandlingTurn(false);
    setOpeningInfo(
      challengeData.initialBookLookup?.positionName
        ? {
            name: challengeData.initialBookLookup.positionName,
            ecos: challengeData.initialBookLookup.ecos || [],
            inBook: challengeData.initialBookLookup.inBook,
          }
        : null
    );
    const mat = computeMaterialCp(challengeData.fen, playerSide);
    setLatestEval(baselineEval || { scoreCp: mat, mateIn: null, pvUci: [] });
    setFeedback({ type: 'info', text: challengeData.instruction || 'Position reset. Find the key move!' });
  }, [baselineEval, challengeData, playerSide]);

  const handleUndoMove = useCallback(() => {
    if (step !== 'do' || isHandlingTurn || challengeOutcome || undoStack.length === 0) return;
    const prevSnap = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setCurrentFen(prevSnap.fen);
    setMovesPlayed(prevSnap.movesPlayed);
    setUserMovesCount(prevSnap.userMovesCount);
    setTechniqueMatched(prevSnap.techniqueMatched);
    setOpeningInfo(prevSnap.openingInfo);
    setSelectedSquare(null);
    setPendingPromo(null);
    setFeedback({
      type: 'info',
      text: 'Move undone. Your turn — find the best continuation.',
    });
  }, [challengeOutcome, isHandlingTurn, step, undoStack]);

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

      let preTurn = 'w';
      try {
        preTurn = new Chess(currentFen).turn();
      } catch {
        preTurn = playerSide;
      }
      if (preTurn !== playerSide) {
        setFeedback({ type: 'info', text: 'Waiting for opponent move...' });
        setSelectedSquare(null);
        return false;
      }

      const applied = tryApplyMove(currentFen, {
        from,
        to,
        promotion: promotionPiece,
      });
      if (!applied) {
        setFeedback({ type: 'error', text: 'Illegal move in this position. Select your piece and choose a highlighted legal square.' });
        setSelectedSquare(null);
        return false;
      }

      const { chess, moveObj, fenAfter } = applied;
      const playedUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
      const requiredRule = challengeData.requiredMoveRule;
      const keyMoves = Array.isArray(challengeData.keyMoves) && challengeData.keyMoves.length > 0
        ? challengeData.keyMoves
        : challengeData.solutionMoves || [];

      // Enforce lesson-specific special move on move 1 where relevant
      if (requiredRule === 'en_passant' && !techniqueMatched && !moveObj.flags.includes('e')) {
        setFeedback({
          type: 'error',
          text: 'Lesson objective: Capture en passant immediately (diagonally onto the skipped square) before the right expires!',
        });
        setSelectedSquare(null);
        return false;
      }
      if (
        requiredRule === 'castling' &&
        !techniqueMatched &&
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

      const matchedNow =
        techniqueMatched ||
        chess.isCheckmate() ||
        (challengeData.goal === 'promote' && Boolean(moveObj.promotion)) ||
        requiredRule === 'en_passant' ||
        requiredRule === 'castling' ||
        matchesKeyMove(moveObj, keyMoves);

      // Keep the user in the exact lesson position until they play the lesson's key technique move
      if (!techniqueMatched && keyMoves.length > 0 && !matchedNow) {
        setFeedback({
          type: 'error',
          text: `Not quite — ${moveObj.san} misses the key technique for this lesson. Try again from this position or click "Show hint".`,
        });
        setSelectedSquare(null);
        return false;
      }

      setUndoStack((prev) => [
        ...prev,
        {
          fen: currentFen,
          movesPlayed,
          userMovesCount,
          techniqueMatched,
          openingInfo,
        },
      ]);
      setTechniqueMatched(true);
      setIsHandlingTurn(true);
      setSelectedSquare(null);
      setDynamicHintMove(null);

      const nextLine = [...movesPlayed, { san: moveObj.san, uci: playedUci, by: 'user' }];
      const nextUserMoves = userMovesCount + 1;
      setCurrentFen(fenAfter);
      setMovesPlayed(nextLine);
      setUserMovesCount(nextUserMoves);

      const justAppliedTechnique = !techniqueMatched && matchedNow;
      if (justAppliedTechnique) {
        setFeedback({
          type: 'success',
          text: `Strong move! ${moveObj.san} applies the lesson technique.`,
        });
      }

      try {
        const goal = challengeData.goal;
        const budget = challengeData.moveBudget || 8;
        const demoLine = Array.isArray(challengeData.demoLine) ? challengeData.demoLine : [];

        // 1. Opening Line Book Phase
        if (goal === 'opening_line' && (!openingInfo || !openingInfo.leftBook)) {
          let ev = null;
          try {
            const bookResp = await api.post('/chess/openings/evaluate', {
              fen: currentFen,
              move: playedUci,
              lessonId: challengeData.lessonId,
              expectedCategory: challengeData.openingCategory,
              expectedMoves: challengeData.solutionMoves || [],
              replySeed: (challengeData.variantIndex || 0) + nextUserMoves,
            });
            ev = bookResp.data?.data;
          } catch {
            ev = null;
          }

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
            await new Promise((r) => setTimeout(r, 180));
            const replyApplied = tryApplyMove(fenAfter, ev.opponentReply.uci || ev.opponentReply.san);
            const afterReplyFen = replyApplied ? replyApplied.fenAfter : ev.opponentReply.fenAfter;
            const afterReplyLine = [
              ...nextLine,
              { san: ev.opponentReply.san, uci: ev.opponentReply.uci, by: 'book' },
            ];
            if (!mountedRef.current) return true;
            setCurrentFen(afterReplyFen);
            setMovesPlayed(afterReplyLine);

            if (nextUserMoves >= (challengeData.bookPliesRequired || 2)) {
              let checkEval = null;
              try {
                checkEval = await stockfish.analyzePosition(afterReplyFen, 6);
              } catch {
                checkEval = { scoreCp: computeMaterialCp(afterReplyFen, playerSide), mateIn: null };
              }
              if (checkEval.scoreCp >= (challengeData.evalTargetCp ?? -80)) {
                await finalizeChallenge({
                  passed: true,
                  reason: `Well played! Applied ${nextLine[0]?.san || moveObj.san} and completed ${nextUserMoves} coherent opening moves.`,
                  finalFen: afterReplyFen,
                  lineMoves: afterReplyLine,
                  userCount: nextUserMoves,
                  hintsCount: hintsUsed,
                  evalSnapshot: checkEval,
                });
                return true;
              }
            }
            return true;
          }

          setFeedback({
            type: ev?.matchedTargetOpening ? 'info' : 'warning',
            text: `${ev?.explanation || 'Continuing live match from your opening move.'}`,
          });
        }

        // 2. Immediate terminal states after player move
        if (chess.isCheckmate()) {
          await finalizeChallenge({
            passed: true,
            reason: `Checkmate with ${moveObj.san}! Technique executed cleanly.`,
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
              reason: `Stalemate trap after ${moveObj.san}! Undo or Reset position to try another winning continuation.`,
              finalFen: fenAfter,
              lineMoves: nextLine,
              userCount: nextUserMoves,
              hintsCount: hintsUsed,
            });
          }
          return true;
        }

        if (goal === 'promote' && moveObj.promotion) {
          let postEval = null;
          try {
            postEval = await stockfish.analyzePosition(fenAfter, 6);
          } catch {
            postEval = { scoreCp: computeMaterialCp(fenAfter, playerSide), mateIn: null };
          }
          const promotedAdvantage = playerSide === 'w' ? postEval.scoreCp : -postEval.scoreCp;
          if (promotedAdvantage >= 200 || (postEval.mateIn !== null && (playerSide === 'w' ? postEval.mateIn > 0 : postEval.mateIn < 0))) {
            await finalizeChallenge({
              passed: true,
              reason: `Promoted cleanly with ${moveObj.san}! Decisive advantage achieved (${formatEvalLabel(promotedAdvantage, null)}).`,
              finalFen: fenAfter,
              lineMoves: nextLine,
              userCount: nextUserMoves,
              hintsCount: hintsUsed,
              evalSnapshot: postEval,
            });
            return true;
          }
        }

        // 3. Engine / demonstrated defense reply if game continues
        let latestBoardFen = fenAfter;
        let updatedLine = nextLine;
        let evalAfterReply = null;

        if (!chess.isGameOver()) {
          let replyMoveSpec = null;

          // If player is walking cleanly through the Watch line, prefer matching Watch reply when still legal
          const demoReplyCandidate =
            nextLine.length < demoLine.length &&
            nextLine.every((m, idx) => idx >= demoLine.length || normalizeSan(m.san) === normalizeSan(demoLine[idx]))
              ? demoLine[nextLine.length]
              : null;

          if (demoReplyCandidate) {
            replyMoveSpec = demoReplyCandidate;
          } else {
            try {
              const sfReply = await stockfish.getBestReply(fenAfter, {
                depth: Math.min(7, challengeData.stockfishDepth || 7),
                skillLevel: goal === 'checkmate' ? 16 : 14,
              });
              if (sfReply?.bestMoveUci) {
                replyMoveSpec = sfReply.bestMoveUci;
              }
            } catch {
              replyMoveSpec = null;
            }
          }

          if (!mountedRef.current) return true;

          let engApplied = replyMoveSpec ? tryApplyMove(fenAfter, replyMoveSpec) : null;
          if (!engApplied) {
            const fallbackMove = pickFallbackOpponentMove(new Chess(fenAfter));
            if (fallbackMove) {
              engApplied = tryApplyMove(fenAfter, {
                from: fallbackMove.from,
                to: fallbackMove.to,
                promotion: fallbackMove.promotion,
              });
            }
          }

          if (engApplied) {
            latestBoardFen = engApplied.fenAfter;
            const repUci = `${engApplied.moveObj.from}${engApplied.moveObj.to}${engApplied.moveObj.promotion || ''}`;
            updatedLine = [
              ...nextLine,
              { san: engApplied.moveObj.san, uci: repUci, by: 'engine' },
            ];
            setCurrentFen(latestBoardFen);
            setMovesPlayed(updatedLine);

            if (engApplied.chess.isCheckmate()) {
              await finalizeChallenge({
                passed: false,
                reason: `Opponent found checkmate (${engApplied.moveObj.san}). Undo or Reset position to retry!`,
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
                  reason: 'Draw achieved against the computer! Defensive fortress held.',
                  finalFen: latestBoardFen,
                  lineMoves: updatedLine,
                  userCount: nextUserMoves,
                  hintsCount: hintsUsed,
                });
              } else {
                await finalizeChallenge({
                  passed: false,
                  reason: 'Position ended in a draw instead of converting. Undo or Reset position and try again!',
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

        // Evaluate updated board after opponent reply (Stockfish with deterministic material fallback)
        const fallbackMat = computeMaterialCp(latestBoardFen, playerSide);
        try {
          evalAfterReply = await stockfish.analyzePosition(latestBoardFen, 6);
        } catch {
          evalAfterReply = null;
        }
        if (!evalAfterReply) {
          evalAfterReply = { scoreCp: fallbackMat, mateIn: null };
        }
        if (!mountedRef.current) return true;
        setLatestEval(evalAfterReply);

        const targetCp = challengeData.evalTargetCp ?? 120;
        const playerEval = playerSide === 'w' ? evalAfterReply.scoreCp : -evalAfterReply.scoreCp;
        const playerMate =
          evalAfterReply.mateIn === null || evalAfterReply.mateIn === undefined
            ? null
            : playerSide === 'w'
              ? evalAfterReply.mateIn
              : -evalAfterReply.mateIn;
        const matAdvantage = fallbackMat;

        const completedDemoSequence =
          demoLine.length > 0 &&
          updatedLine.length >= demoLine.length &&
          updatedLine.slice(0, demoLine.length).every((m, idx) => normalizeSan(m.san) === normalizeSan(demoLine[idx]));

        // Goal checks after opponent reply
        if (goal === 'win_material') {
          const blunderDrop = baselineEval && playerEval < Math.min(targetCp, baselineEval.scoreCp - 150);
          if (completedDemoSequence || (!blunderDrop && nextUserMoves >= 2 && (playerEval >= targetCp || matAdvantage >= 100 || (playerMate !== null && playerMate > 0)))) {
            await finalizeChallenge({
              passed: true,
              reason: `Material/tactical objective achieved (${formatEvalLabel(playerEval, playerMate)})!`,
              finalFen: latestBoardFen,
              lineMoves: updatedLine,
              userCount: nextUserMoves,
              hintsCount: hintsUsed,
              evalSnapshot: evalAfterReply,
            });
            return true;
          }
        } else if (goal === 'checkmate') {
          if (completedDemoSequence || (challengeData.lessonId === 'rules_check_vs_checkmate' && nextUserMoves >= 2 && (playerEval >= 400 || matAdvantage >= 400 || (playerMate !== null && playerMate > 0)))) {
            await finalizeChallenge({
              passed: true,
              reason: `Technique demonstrated cleanly (${updatedLine.map((m) => m.san).join(' ')})!`,
              finalFen: latestBoardFen,
              lineMoves: updatedLine,
              userCount: nextUserMoves,
              hintsCount: hintsUsed,
              evalSnapshot: evalAfterReply,
            });
            return true;
          }
        } else if (goal === 'promote') {
          if (completedDemoSequence && (playerEval >= 80 || matAdvantage >= 80 || nextUserMoves >= 2)) {
            await finalizeChallenge({
              passed: true,
              reason: `Endgame pawn-promotion technique executed cleanly (${updatedLine.map((m) => m.san).join(' ')})!`,
              finalFen: latestBoardFen,
              lineMoves: updatedLine,
              userCount: nextUserMoves,
              hintsCount: hintsUsed,
              evalSnapshot: evalAfterReply,
            });
            return true;
          }
        } else if (goal === 'strategic_hold' || goal === 'opening_line') {
          const neededMoves = goal === 'opening_line' ? Math.min(2, challengeData.bookPliesRequired || 2) : 2;
          const notGettingMated = playerMate === null || playerMate >= 0;
          if (
            (completedDemoSequence && notGettingMated) ||
            (nextUserMoves >= neededMoves && (playerEval >= (challengeData.evalTargetCp ?? -80) || matAdvantage >= -100))
          ) {
              await finalizeChallenge({
                passed: true,
                reason: `Positional target held across ${nextUserMoves} moves (${formatEvalLabel(playerEval, playerMate)})!`,
                finalFen: latestBoardFen,
                lineMoves: updatedLine,
                userCount: nextUserMoves,
                hintsCount: hintsUsed,
                evalSnapshot: evalAfterReply,
              });
              return true;
          }
        } else if (goal === 'survive_draw') {
          if (completedDemoSequence || nextUserMoves >= 3) {
            if (playerEval >= (challengeData.evalTargetCp ?? -120) || matAdvantage >= -250) {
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
            reason: `Move budget (${budget}) reached before achieving goal (${formatEvalLabel(playerEval, playerMate)}). Reset position or undo to retry!`,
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
          justAppliedTechnique
            ? `Strong move (${moveObj.san})! ${lastMove?.by === 'engine' ? `Opponent replied ${lastMove.san}.` : ''}`
            : lastMove?.by === 'engine'
              ? `Opponent played ${lastMove.san}.`
              : `Played ${moveObj.san}.`;
        setFeedback({
          type: 'info',
          text: `${statusPrefix} Your turn — ${budget - nextUserMoves} moves remaining.`,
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
      playerSide,
      step,
      stockfish,
      techniqueMatched,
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
      if (!isPlayerTurn) return false;
      if (sourceSquare === targetSquare) return false;

      let chess;
      try {
        chess = new Chess(currentFen);
      } catch {
        return false;
      }
      const movingPiece = chess.get(sourceSquare);
      if (!movingPiece || movingPiece.color !== playerSide || chess.turn() !== playerSide) {
        return false;
      }

      if (isLegalPromotion(chess, sourceSquare, targetSquare)) {
        setPendingPromo({ from: sourceSquare, to: targetSquare });
        return true;
      }

      const legalCheck = tryApplyMove(currentFen, { from: sourceSquare, to: targetSquare });
      if (!legalCheck) {
        setFeedback({
          type: 'error',
          text: 'Illegal move in this position. Highlighted dots show legal destinations.',
        });
        return false;
      }

      executePlayerMove(sourceSquare, targetSquare);
      return true;
    },
    [currentFen, executePlayerMove, isPlayerTurn, playerSide]
  );

  // Click square on board (click-to-move OR coordinate_task)
  const onSquareClick = useCallback(
    (square) => {
      if (step !== 'do' || !challengeData || challengeOutcome || isHandlingTurn || !square) return;

      if (challengeData.goal === 'coordinate_task') {
        handleCoordinateTaskClick(square);
        return;
      }

      let chess;
      try {
        chess = new Chess(currentFen);
      } catch {
        return;
      }
      if (chess.turn() !== playerSide) return;

      if (!selectedSquare) {
        const piece = chess.get(square);
        if (piece && piece.color === playerSide) {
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
      if (clickedPiece && clickedPiece.color === playerSide) {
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
      playerSide,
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

    // For Level 2 (highlight piece) & Level 3 (show move arrow + SAN), use Watch/key move first when still at key step, otherwise Stockfish
    let bestFrom = null;
    let bestTo = null;
    let bestSan = null;

    const plannedMoves = !techniqueMatched
      ? (challengeData.keyMoves?.length ? challengeData.keyMoves : challengeData.solutionMoves || [])
      : [];
    for (const candidate of plannedMoves) {
      const res = tryApplyMove(currentFen, candidate);
      if (res) {
        bestFrom = res.moveObj.from;
        bestTo = res.moveObj.to;
        bestSan = res.moveObj.san;
        break;
      }
    }

    if (!bestSan) {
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
    }

    if (!bestSan) {
      for (const fallbackCand of [...(challengeData.keyMoves || []), ...(challengeData.solutionMoves || [])]) {
        const res = tryApplyMove(currentFen, fallbackCand);
        if (res) {
          bestFrom = res.moveObj.from;
          bestTo = res.moveObj.to;
          bestSan = res.moveObj.san;
          break;
        }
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
  }, [challengeData, challengeOutcome, currentFen, hintTier, hintsUsed, stockfish, taskIndex, techniqueMatched]);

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
        challengeReady: Boolean(!challengeLoading && challengeData && challengeData.lessonId === activeLesson?.id),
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
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
        Loading 43-lesson interactive curriculum...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] p-6 text-center space-y-3">
        <p className="text-sm text-[var(--danger)] font-medium">{loadError}</p>
        <button
          type="button"
          onClick={() => fetchCurriculum()}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--danger)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 transition-opacity"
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
      <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-[var(--text-secondary)] font-semibold">Mastery</span>
          <span className="font-bold font-mono tabular-nums text-[var(--text-primary)]" data-testid="curriculum-mastered-count">
            {curriculum?.masteredLessonsCount || 0} / {curriculum?.totalLessons || 43} Mastered
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
          <div
            className="h-full bg-[var(--success)] transition-all"
            style={{
              width: `${Math.round(((curriculum?.masteredLessonsCount || 0) / Math.max(1, curriculum?.totalLessons || 43)) * 100)}%`,
            }}
          />
        </div>
      </div>

      {curriculum?.recommendations?.length > 0 && (
        <div className="p-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-1.5">
          <div className="text-xs font-semibold text-[var(--accent)] flex items-center gap-1.5">
            <Sparkles size={13} /> Recommended Next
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
                className="w-full min-h-[44px] text-left text-xs px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium transition-colors truncate"
              >
                {rec.title}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2 max-h-[62vh] overflow-y-auto pr-1">
        {(curriculum?.modules || []).map((mod) => (
          <div key={mod.key} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {mod.order}. {mod.title}
              </span>
              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                {mod.masteredCount}/{mod.totalCount}
              </span>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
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
                    className={`w-full min-h-[44px] px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold border-l-2 border-[var(--accent)]'
                        : lesson.isLocked
                          ? 'opacity-50 cursor-not-allowed text-[var(--text-muted)]'
                          : 'hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="break-words leading-snug">{lesson.title}</span>
                    <span className="shrink-0 flex items-center gap-1 text-xs font-mono tabular-nums">
                      {lesson.isLocked ? (
                        <Lock size={13} />
                      ) : lesson.isMastered ? (
                        <span className="text-[var(--success)] flex items-center gap-1">
                          <CheckCircle2 size={14} /> {pts}/{req}
                        </span>
                      ) : pts > 0 ? (
                        <span className="text-[var(--warning)]">{pts}/{req}</span>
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
      {/* Mobile Curriculum Selector */}
      <div className="lg:hidden flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
        <button
          type="button"
          data-testid="lesson-selector-sheet-btn"
          onClick={() => setShowSidebarMobile(true)}
          className="min-h-[48px] px-2.5 text-xs font-semibold text-[var(--accent)] flex items-center gap-1.5 shrink-0"
        >
          <BookOpen size={15} />
          <span>{`Lessons (${curriculum?.masteredLessonsCount || 0}/${curriculum?.totalLessons || 43})`}</span>
        </button>
        <span className="text-xs text-[var(--text-muted)] text-right break-words leading-snug min-w-0">
          {activeLesson?.title}
        </span>
      </div>

      <BottomSheet
        open={showSidebarMobile}
        onClose={() => setShowSidebarMobile(false)}
        title={`Chess Curriculum (${curriculum?.totalLessons || 43} Lessons)`}
        subtitle="Select any unlocked lesson to open its 4-step track"
      >
        <div className="lg:hidden">{curriculumListNode}</div>
      </BottomSheet>

      {/* Desktop Curriculum Sidebar */}
      <aside className="hidden lg:block">{curriculumListNode}</aside>

      {/* Main Teaching Chamber */}
      {activeLesson && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 min-w-0">
          {/* Top Lesson Bar + 4-Step Loop */}
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <span>{activeLesson.moduleTitle}</span>
                <span>•</span>
                <span className={activeLesson.isMastered ? 'text-[var(--success)] font-semibold' : ''}>
                  {activeLesson.isMastered
                    ? `Mastered (${activeLesson.masteryPoints || 2}/${activeLesson.requiredChallenges || 2})`
                    : `Progress: ${activeLesson.masteryPoints || 0}/${activeLesson.requiredChallenges || 2}`}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] font-display mt-0.5 break-words leading-snug">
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
                    title={locked ? 'Pass the 3. Do challenge first to unlock Review' : undefined}
                    data-testid={`lesson-step-tab-${s.id}`}
                    onClick={() => goToStep(s.id)}
                    className={`min-h-[48px] px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors border ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                        : locked
                          ? 'opacity-45 cursor-not-allowed bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {locked ? <Lock size={13} /> : <Icon size={14} />}
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Board + Step Workspace */}
          <div className="mt-4 grid grid-cols-1 xl:grid-cols-[auto_1fr] gap-5 items-start">
            {/* Large Fit-to-Page Interactive Board */}
            <div ref={boardWrapRef} data-no-tab-swipe="true" className="lesson-board-container w-full flex flex-col items-center xl:items-start">
              <div
                data-no-tab-swipe="true"
                data-testid="lesson-board-wrap"
                className="relative rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-sm"
                style={{ width: boardWidth, height: boardWidth, maxWidth: '100%', touchAction: 'none' }}
              >
                <Chessboard
                  id="lesson-player-board"
                  position={boardFen}
                  boardWidth={boardWidth}
                  boardOrientation={step === 'do' && playerSide === 'b' ? 'black' : 'white'}
                  arePiecesDraggable={isPlayerTurn}
                  isDraggablePiece={({ piece }) => isPlayerTurn && String(piece || '').startsWith(playerSide)}
                  onPieceDrop={onPieceDrop}
                  onPieceClick={(_piece, square) => onSquareClick(square)}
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
                    className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-4 z-20"
                  >
                    <p className="text-xs text-white mb-3 font-semibold">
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
                          className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-bold text-sm hover:border-[var(--accent)] transition-colors"
                        >
                          {PROMO_LABELS[pieceCode]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {step === 'do' && (isHandlingTurn || stockfish.isThinking) && (
                  <div className="absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 text-white text-xs font-medium">
                    Stockfish evaluating...
                  </div>
                )}
              </div>

              {/* Compact Move Strip below board during Watch / Do */}
              {(step === 'watch' || step === 'do') && (
                <div className="w-full mt-2.5 flex flex-wrap gap-1.5 text-xs font-mono" style={{ maxWidth: boardWidth }}>
                  {step === 'watch'
                    ? (activeLesson.demo?.moves || []).map((mv, idx) => (
                        <button
                          key={`${mv}-${idx}`}
                          type="button"
                          onClick={() => {
                            setIsAutoPlaying(false);
                            setDemoStepIdx(idx + 1);
                          }}
                          className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border transition-colors tabular-nums ${
                            demoStepIdx === idx + 1
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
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
                          className={`px-2.5 py-1 rounded-lg border tabular-nums ${
                            m.by === 'user'
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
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
                  <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--accent)] tabular-nums">
                        Watch: Animated Concept ({demoStepIdx} / {Math.max(0, demoSnapshots.length - 1)})
                      </span>
                      <div className="flex items-center gap-1">
                        {[0.5, 1, 1.5, 2].map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setPlaybackSpeed(spd)}
                            className={`min-h-[44px] min-w-[44px] px-2 py-1 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                              playbackSpeed === spd
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-[var(--text-primary)]" data-testid="watch-caption">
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
                        className="min-h-[48px] px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        {isAutoPlaying ? <Pause size={14} /> : <Play size={14} />}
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
                        className="min-h-[48px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium disabled:opacity-40 flex items-center gap-1 text-[var(--text-primary)]"
                      >
                        <ChevronLeft size={14} /> Back
                      </button>
                      <button
                        type="button"
                        data-testid="watch-step-forward"
                        disabled={demoStepIdx >= demoSnapshots.length - 1}
                        onClick={() => {
                          setIsAutoPlaying(false);
                          setDemoStepIdx((i) => Math.min(demoSnapshots.length - 1, i + 1));
                        }}
                        className="min-h-[48px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium disabled:opacity-40 flex items-center gap-1 text-[var(--text-primary)]"
                      >
                        Step <ChevronRight size={14} />
                      </button>
                      <button
                        type="button"
                        data-testid="watch-restart"
                        onClick={() => {
                          setDemoStepIdx(0);
                          setIsAutoPlaying(true);
                        }}
                        className="min-h-[48px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium flex items-center gap-1.5 text-[var(--text-primary)]"
                      >
                        <RotateCcw size={14} /> Restart
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="watch-continue-read"
                    onClick={() => goToStep('read')}
                    className="min-h-[44px] w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    Continue to Read <ChevronRight size={16} />
                  </button>
                </div>
              )}

              {/* STEP 2: READ */}
              {step === 'read' && (
                <div data-testid="lesson-step-read" className="space-y-4">
                  <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
                    <div className="text-xs font-semibold text-[var(--accent)]">
                      Read: Core Principle
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--text-primary)]" data-testid="read-summary">
                      {activeLesson.text?.summary || activeLesson.summary}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)]">
                    <div className="text-xs font-semibold text-[var(--success)] mb-1.5 flex items-center gap-1.5">
                      <Lightbulb size={15} /> Key Idea
                    </div>
                    <p className="text-sm text-[var(--text-primary)] font-medium leading-relaxed">
                      {activeLesson.text?.keyIdea}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)]">
                    <div className="text-xs font-semibold text-[var(--warning)] mb-2">
                      Common Mistakes to Avoid
                    </div>
                    <ul className="space-y-1.5 text-sm text-[var(--text-primary)] list-disc pl-5">
                      {(activeLesson.text?.commonMistakes || []).map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => goToStep('watch')}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Rewatch Demo
                    </button>
                    <button
                      type="button"
                      data-testid="read-start-do"
                      onClick={() => goToStep('do')}
                      className="min-h-[44px] flex-1 py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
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
                    <div className="p-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-muted)]">
                      Loading live challenge position...
                    </div>
                  ) : (
                    <>
                      <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--accent)] flex items-center gap-1.5">
                            <Target size={14} /> {challengeData?.goalLabel || 'Interactive Challenge'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {challengeData?.goal !== 'coordinate_task' && (
                              <span
                                data-testid="do-turn-indicator"
                                className={`text-xs font-semibold px-2.5 py-0.5 rounded-lg border ${
                                  challengeOutcome
                                    ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                                    : isPlayerTurn
                                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {challengeOutcome
                                  ? challengeOutcome.passed
                                    ? 'Completed'
                                    : 'Challenge ended'
                                  : isHandlingTurn
                                    ? 'Computer thinking...'
                                    : `Your turn (${playerSide === 'b' ? 'Black' : 'White'})`}
                              </span>
                            )}
                            <span className="text-xs font-mono tabular-nums px-2.5 py-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]" data-testid="do-move-budget">
                              Moves: {userMovesCount} / {challengeData?.moveBudget || 8}
                            </span>
                          </div>
                        </div>

                        <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
                          {challengeData?.goal === 'coordinate_task' && challengeData?.tasks?.[taskIndex]
                            ? `Task ${taskIndex + 1}/${challengeData.tasks.length}: ${challengeData.tasks[taskIndex].prompt}`
                            : challengeData?.instruction}
                        </p>

                        {openingInfo && (
                          <div className="text-xs px-3 py-2 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]">
                            Book: {openingInfo.name || 'Classical System'} {openingInfo.ecos?.length ? `[${openingInfo.ecos[0]}]` : ''} • CC0 Lichess Theory
                          </div>
                        )}

                        {latestEval && challengeData?.goal !== 'coordinate_task' && (
                          <div className="text-xs font-mono tabular-nums text-[var(--text-muted)] flex items-center gap-2">
                            <TrendingUp size={13} /> Engine Eval: <strong className="text-[var(--text-primary)]">{formatEvalLabel(latestEval.scoreCp, latestEval.mateIn)}</strong>
                          </div>
                        )}
                      </div>

                      {feedback.text && (
                        <div
                          data-testid="do-feedback"
                          className={`p-3.5 rounded-xl border text-sm leading-relaxed ${
                            feedback.type === 'success'
                              ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--text-primary)]'
                              : feedback.type === 'error'
                                ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--text-primary)]'
                                : feedback.type === 'warning'
                                  ? 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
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
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45"
                        >
                          <HelpCircle size={14} />
                          Show hint ({hintTier}/3)
                        </button>

                        <button
                          type="button"
                          data-testid="do-undo-btn"
                          disabled={undoStack.length === 0 || Boolean(challengeOutcome) || isHandlingTurn}
                          onClick={handleUndoMove}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium flex items-center gap-1.5 text-[var(--text-primary)] hover:border-[var(--border-default)] disabled:opacity-45"
                        >
                          <ChevronLeft size={14} /> Undo
                        </button>

                        <button
                          type="button"
                          data-testid="do-retry-same"
                          onClick={handleResetPosition}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium flex items-center gap-1.5 text-[var(--text-primary)] hover:border-[var(--border-default)]"
                        >
                          <RotateCcw size={14} /> Reset position
                        </button>

                        <button
                          type="button"
                          data-testid="do-new-variant"
                          onClick={() => loadChallenge(activeLesson.id, variantSeed + 1)}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium flex items-center gap-1.5 text-[var(--text-primary)] hover:border-[var(--border-default)]"
                        >
                          <Sparkles size={14} /> New Position
                        </button>
                      </div>

                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        {hintsUsed >= 2
                          ? 'Reduced mastery credit active (0.5x point for this solve due to 2+ hints).'
                          : 'Mastery: Solve 2 varied challenges with <=1 hint each for full credit (2+ hints grant 0.5 credit).'}
                      </p>

                      {challengeOutcome?.passed && (
                        <button
                          type="button"
                          data-testid="do-open-review"
                          onClick={() => goToStep('review')}
                          className="min-h-[44px] w-full py-2.5 px-4 rounded-xl bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity"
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
                  <div className="p-4 rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-[var(--success)] font-semibold flex items-center gap-1.5">
                        <ShieldCheck size={15} /> Challenge Completed
                      </div>
                      <p className="text-sm font-medium text-[var(--text-primary)] mt-1">
                        {challengeOutcome.reason}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xl font-bold text-[var(--success)]" data-testid="review-efficiency-score">
                        {challengeOutcome.efficiencyScore} / 100
                      </div>
                      <div className="text-xs text-[var(--success)]">
                        Efficiency Score
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                      <div className="text-xs font-medium text-[var(--text-muted)] mb-1">Your Played Line</div>
                      <p className="text-xs font-mono text-[var(--text-primary)] break-words">
                        {challengeOutcome.lineMoves?.map((m) => m.san).join(' ') || 'Completed'}
                      </p>
                      <div className="text-xs font-mono tabular-nums text-[var(--text-muted)] mt-2">
                        Final Eval: <strong className="text-[var(--text-primary)]">{formatEvalLabel(challengeOutcome.finalEval?.scoreCp, challengeOutcome.finalEval?.mateIn)}</strong>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                      <div className="text-xs font-medium text-[var(--text-muted)] mb-1">Stockfish Ideal Continuation</div>
                      <p className="text-xs font-mono text-[var(--accent)] break-words">
                        {challengeOutcome.idealLineSan?.length
                          ? challengeOutcome.idealLineSan.join(' ')
                          : challengeData?.solutionMoves?.slice(0, 3).join(' ') || 'Position converted cleanly'}
                      </p>
                      <div className="text-xs font-mono tabular-nums text-[var(--text-muted)] mt-2">
                        Hints Used: <strong className="text-[var(--text-primary)]">{hintsUsed}</strong>
                        {challengeOutcome.attemptResp?.reducedCreditApplied ? ' (0.5 credit awarded)' : ' (+1.0 full credit)'}
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-secondary)]">
                      Lesson Mastery Progress
                    </span>
                    <span className="font-bold font-mono tabular-nums text-[var(--text-primary)]" data-testid="review-mastery-status">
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
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs font-semibold flex items-center gap-1.5 hover:border-[var(--accent)] transition-colors"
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
                        className="min-h-[44px] flex-1 py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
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
