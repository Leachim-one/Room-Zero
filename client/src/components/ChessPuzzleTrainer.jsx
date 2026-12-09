import React, {
  useReducer,
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import {
  Zap,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ArrowRight,
  Clock,
  HelpCircle,
  Loader2,
  Lightbulb,
  SkipForward,
  Eye,
  TrendingUp,
} from 'lucide-react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  isLegalPromotion,
  extractPromotionPiece,
  usePromotionKeyboard,
} from '../utils/chessPromotion.js';
import { getBoardTheme } from '../config/chessBoardThemes.js';
import { haptics } from '../platform';

// ─── State Machine Reducer ────────────────────────────────────────────────────

const initialPuzzleState = {
  status: 'loading', // 'loading' | 'playing' | 'solved' | 'failed' | 'loading-next' | 'error'
  puzzle: null,
  fen: '',
  stepIndex: 0,
  attemptId: null,
  resultData: null,
  timeSpentSec: 0,
  revealed: false,
  error: null,
};

function puzzleReducer(state, action) {
  if (import.meta.env.DEV) {
    console.log('[Puzzle State Transition]', action.type, {
      from: state.status,
      payload: action.payload,
    });
  }

  switch (action.type) {
    case 'FETCH_INIT':
      return {
        ...state,
        status: state.puzzle ? 'loading-next' : 'loading',
        error: null,
      };

    case 'FETCH_SUCCESS': {
      const { puzzle, attemptId } = action.payload;
      return {
        ...state,
        status: 'playing',
        puzzle,
        fen: puzzle.fen,
        stepIndex: 0,
        attemptId,
        resultData: null,
        timeSpentSec: 0,
        revealed: false,
        error: null,
      };
    }

    case 'FETCH_FAILURE':
      return {
        ...state,
        status: state.puzzle ? (state.status === 'loading-next' ? 'solved' : state.status) : 'error',
        error: action.payload,
      };

    case 'UPDATE_FEN':
      return {
        ...state,
        fen: action.payload.fen,
        stepIndex: action.payload.stepIndex !== undefined ? action.payload.stepIndex : state.stepIndex,
      };

    case 'SOLVE_SUCCESS':
      if (action.puzzleId && state.puzzle?.puzzleId && state.puzzle.puzzleId !== action.puzzleId) return state;
      if (action.payload && state.status !== 'solved') {
        return {
          ...state,
          resultData: action.payload,
        };
      }
      if (state.status !== 'playing' && state.status !== 'solved') return state;
      return {
        ...state,
        status: 'solved',
        resultData: action.payload || state.resultData,
      };

    case 'SOLVE_FAILURE':
      if (action.puzzleId && state.puzzle?.puzzleId && state.puzzle.puzzleId !== action.puzzleId) return state;
      if (action.payload && state.status !== 'failed') {
        return {
          ...state,
          resultData: action.payload,
        };
      }
      if (state.status !== 'playing' && state.status !== 'failed') return state;
      return {
        ...state,
        status: 'failed',
        resultData: action.payload || state.resultData,
      };

    case 'RETRY':
      return {
        ...state,
        status: 'playing',
        fen: state.puzzle?.fen || '',
        stepIndex: 0,
        revealed: false,
      };

    case 'REVEAL_SOLUTION':
      return {
        ...state,
        revealed: true,
      };

    case 'TICK_TIMER':
      if (state.status !== 'playing') return state;
      return {
        ...state,
        timeSpentSec: state.timeSpentSec + 1,
      };

    default:
      return state;
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ChessPuzzleTrainer({ onRatingUpdate, boardTheme = null }) {
  const activeBoardTheme = boardTheme || getBoardTheme();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const [state, dispatch] = useReducer(puzzleReducer, initialPuzzleState);

  // References
  const chessRef = useRef(null);
  const puzzleBoardWrapRef = useRef(null);
  const [puzzleBoardWidth, setPuzzleBoardWidth] = useState(320);
  const abortControllerRef = useRef(null);
  const seenPuzzleIdsRef = useRef([]);
  const attemptSubmittedRef = useRef(false);
  const startTimeRef = useRef(Date.now());
  const timerRef = useRef(null);
  const opponentTimeoutRef = useRef(null);
  const watchdogTimerRef = useRef(null);

  // Status & interactive feedback
  const [isOpponentMoving, setIsOpponentMoving] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'error' | 'success' | 'info', text: string }
  const [loadWatchdog, setLoadWatchdog] = useState(false);
  const [showDebugStrip, setShowDebugStrip] = useState(false);
  const [lastAttempt, setLastAttempt] = useState(null); // { move, success, reason }
  const [reqCounts, setReqCounts] = useState({ next: 0, attempt: 0 });

  // Square selection & highlights
  const [selectedSquare, setSelectedSquare] = useState(null);
  const selectedSquareRef = useRef(null);
  selectedSquareRef.current = selectedSquare;
  const [highlightSquares, setHighlightSquares] = useState({});

  // Hint, Arrows, Streak & Rating Change (CH-6 Defect D16)
  const [hintLevel, setHintLevel] = useState(0); // 0 = none, 1 = piece highlight, 2 = target arrow
  const [hintInfo, setHintInfo] = useState(null); // { from, to, piece, text }
  const [hintSquares, setHintSquares] = useState({});
  const [customArrows, setCustomArrows] = useState([]);
  const [puzzleStreak, setPuzzleStreak] = useState(0);
  const [latestRatingChange, setLatestRatingChange] = useState(null); // { delta, before, after }
  const isNextLoading = state.status === 'loading-next';

  // Promotion modal state
  const [promotionDialog, setPromotionDialog] = useState(null);
  const pendingPromoRef = useRef(null);

  // Keep puzzle reference synced for abort and exclude
  const currentPuzzleRef = useRef(null);
  currentPuzzleRef.current = state.puzzle;

  useEffect(() => {
    const el = puzzleBoardWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const measure = (w) => {
      if (!w) return;
      const floored = Math.max(240, Math.floor(w / 8) * 8);
      setPuzzleBoardWidth((prev) => (prev !== floored ? floored : prev));
    };
    measure(el.clientWidth);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        measure(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [state.status]);

  // ─── Fetch Next Adaptive Puzzle ───────────────────────────────────────────

  const fetchNextPuzzle = useCallback(async () => {
    // Abort prior in-flight request if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Clear opponent auto-reply timeout if pending
    if (opponentTimeoutRef.current) {
      clearTimeout(opponentTimeoutRef.current);
      opponentTimeoutRef.current = null;
    }

    // Arm 3-second watchdog timer to detect unresponsive board
    if (watchdogTimerRef.current) clearTimeout(watchdogTimerRef.current);
    setLoadWatchdog(false);
    watchdogTimerRef.current = setTimeout(() => {
      setLoadWatchdog(true);
    }, 3000);

    setReqCounts((prev) => ({ ...prev, next: prev.next + 1 }));
    setFeedback(null);
    setIsOpponentMoving(false);

    dispatch({ type: 'FETCH_INIT' });

    // Reset interactions
    selectedSquareRef.current = null;
    setSelectedSquare(null);
    setHighlightSquares({});
    setHintLevel(0);
    setHintInfo(null);
    setHintSquares({});
    setCustomArrows([]);
    pendingPromoRef.current = null;
    setPromotionDialog(null);
    attemptSubmittedRef.current = false;

    // Collect exclusions: current puzzle ID at front + recent IDs
    const excludeList = [...seenPuzzleIdsRef.current];
    const currentId = currentPuzzleRef.current?.puzzleId;
    if (currentId && !excludeList.includes(currentId)) {
      excludeList.unshift(currentId);
    }
    const excludeQuery = excludeList.slice(0, 20).join(',');

    try {
      const res = await api.get(
        `/chess/puzzles/next${excludeQuery ? `?exclude=${encodeURIComponent(excludeQuery)}` : ''}`,
        { signal: controller.signal }
      );
      const p = res.data.data;

      // Update seen list with new puzzle
      seenPuzzleIdsRef.current = [
        p.puzzleId,
        ...seenPuzzleIdsRef.current.filter((id) => id !== p.puzzleId),
      ].slice(0, 20);

      const instance = new Chess(p.fen);
      chessRef.current = instance;

      const attemptId = `att_${p.puzzleId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      if (p.puzzleStreak !== undefined) {
        setPuzzleStreak(p.puzzleStreak);
      }

      // Successfully reached player's turn: clear watchdog
      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
      setLoadWatchdog(false);

      dispatch({
        type: 'FETCH_SUCCESS',
        payload: { puzzle: p, attemptId },
      });

      startTimeRef.current = Date.now();
    } catch (err) {
      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
      if (
        err.message === 'canceled' ||
        err.name === 'CanceledError' ||
        err.name === 'AbortError' ||
        err.code === 'ERR_CANCELED'
      ) {
        return; // Stale request cancelled cleanly
      }
      toastRef.current?.error('Failed to load adaptive puzzle');
      dispatch({ type: 'FETCH_FAILURE', payload: err.message || 'Failed to load puzzle' });
    }
  }, []);

  // Initial load on mount
  useEffect(() => {
    fetchNextPuzzle();
    return () => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
      if (timerRef.current) clearInterval(timerRef.current);
      if (opponentTimeoutRef.current) clearTimeout(opponentTimeoutRef.current);
      if (watchdogTimerRef.current) clearTimeout(watchdogTimerRef.current);
    };
  }, [fetchNextPuzzle]);

  // Timer interval tied to 'playing' state
  useEffect(() => {
    if (state.status === 'playing') {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        dispatch({ type: 'TICK_TIMER' });
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [state.status]);

  // ─── Promotion Handlers ───────────────────────────────────────────────────

  const handleCancelPromotion = useCallback(() => {
    pendingPromoRef.current = null;
    selectedSquareRef.current = null;
    setPromotionDialog(null);
    setSelectedSquare(null);
    setHighlightSquares({});
  }, []);

  const handlePromotionCheck = useCallback(
    (sourceSquare, targetSquare) => {
      if (state.status !== 'playing' || !chessRef.current || !state.puzzle) return false;
      if (isLegalPromotion(chessRef.current, sourceSquare, targetSquare)) {
        pendingPromoRef.current = { from: sourceSquare, to: targetSquare };
        setPromotionDialog({ from: sourceSquare, to: targetSquare });
        return true;
      }
      return false;
    },
    [state.status, state.puzzle]
  );

  const handlePromotion = useCallback(
    (promotionPiece, promoteFromSquare, promoteToSquare) => {
      if (!promotionPiece) {
        handleCancelPromotion();
        return false;
      }

      const promoChar = extractPromotionPiece(promotionPiece);
      if (!promoChar) {
        handleCancelPromotion();
        return false;
      }

      const from = promoteFromSquare || pendingPromoRef.current?.from;
      const to = promoteToSquare || pendingPromoRef.current?.to;
      if (!from || !to) {
        handleCancelPromotion();
        return false;
      }

      handleCancelPromotion();
      return attemptPuzzleMove(from, to, promoChar);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handleCancelPromotion, state.status, state.puzzle, state.stepIndex]
  );

  usePromotionKeyboard({
    isOpen: Boolean(promotionDialog),
    onSelect: (pieceChar) => handlePromotion(pieceChar),
    onCancel: handleCancelPromotion,
  });

  // ─── Move Verification & Submission ───────────────────────────────────────

  const attemptPuzzleMove = (from, to, promoChar) => {
    if (state.status !== 'playing' || !chessRef.current || !state.puzzle || isOpponentMoving) return false;

    try {
      const temp = new Chess(chessRef.current.fen());
      let move = null;
      try {
        move = temp.move({ from, to, promotion: promoChar || 'q' });
      } catch {
        move = null;
      }

      if (!move) {
        haptics.notification('error');
        selectedSquareRef.current = null;
        setSelectedSquare(null);
        setHighlightSquares({});
        setFeedback({
          type: 'error',
          text: `Illegal move: ${from}-${to}. Pieces must follow standard chess rules.`,
        });
        setLastAttempt({ move: `${from}${to}`, success: false, reason: 'Illegal move' });
        return false;
      }

      const promoPart = move.promotion || promoChar || '';
      const playedUci = `${from}${to}${promoPart}`.toLowerCase();
      const expectedUci = (state.puzzle.solutionMoves[state.stepIndex] || '').toLowerCase();

      // Enforce exact piece on promotion UCI
      const isCorrect =
        playedUci === expectedUci ||
        (expectedUci.length === 4 && playedUci.slice(0, 4) === expectedUci);

      if (isCorrect) {
        haptics.impact('light');
        chessRef.current.move({ from, to, promotion: promoChar || move.promotion || 'q' });
        const updatedFen = chessRef.current.fen();
        selectedSquareRef.current = null;
        setSelectedSquare(null);
        setHighlightSquares({});

        const nextStep = state.stepIndex + 1;
        if (nextStep >= state.puzzle.solutionMoves.length) {
          // Solved completely!
          setFeedback({ type: 'success', text: 'Correct. Press Next.' });
          setLastAttempt({ move: `${from}${to}`, success: true, reason: 'Correct' });
          dispatch({ type: 'UPDATE_FEN', payload: { fen: updatedFen, stepIndex: nextStep } });
          finishPuzzle(true);
        } else {
          // Opponent replies with next move in solution line
          const oppUci = state.puzzle.solutionMoves[nextStep];
          const followingStep = nextStep + 1;
          setFeedback({ type: 'info', text: 'Opponent is moving…' });
          setLastAttempt({ move: `${from}${to}`, success: true, reason: 'Step passed' });
          dispatch({ type: 'UPDATE_FEN', payload: { fen: updatedFen, stepIndex: followingStep } });
          setIsOpponentMoving(true);
          if (opponentTimeoutRef.current) clearTimeout(opponentTimeoutRef.current);
          opponentTimeoutRef.current = setTimeout(() => {
            if (oppUci && chessRef.current) {
              const oppFrom = oppUci.slice(0, 2);
              const oppTo = oppUci.slice(2, 4);
              const oppPromo = oppUci.length >= 5 ? oppUci[4].toLowerCase() : undefined;
              chessRef.current.move({ from: oppFrom, to: oppTo, promotion: oppPromo || 'q' });
              dispatch({ type: 'UPDATE_FEN', payload: { fen: chessRef.current.fen() } });
              setIsOpponentMoving(false);
              setFeedback(null);

              // If opponent reply concluded the solution line, puzzle is solved!
              if (followingStep >= state.puzzle.solutionMoves.length) {
                finishPuzzle(true);
              }
            }
          }, 350);
        }
        return true;
      } else {
        // Failed attempt
        selectedSquareRef.current = null;
        setSelectedSquare(null);
        setHighlightSquares({});
        setFeedback({
          type: 'error',
          text: `Not quite. Try again. (${from}-${to} allows the defense to hold)`,
        });
        setLastAttempt({ move: `${from}${to}`, success: false, reason: 'Incorrect tactical line' });
        finishPuzzle(false);
        return false;
      }
    } catch {
      return false;
    }
  };

  const finishPuzzle = async (solved) => {
    if (attemptSubmittedRef.current) {
      console.warn('[finishPuzzle] attempt already submitted for this puzzle');
      return;
    }
    attemptSubmittedRef.current = true;

    setReqCounts((prev) => ({ ...prev, attempt: prev.attempt + 1 }));

    const targetPuzzleId = state.puzzle?.puzzleId;

    // Immediate optimistic state transition for instant UI feedback
    dispatch({ type: solved ? 'SOLVE_SUCCESS' : 'SOLVE_FAILURE', puzzleId: targetPuzzleId });
    if (solved) {
      setPuzzleStreak((prev) => prev + 1);
    } else {
      setPuzzleStreak(0);
    }

    const durationMs = Math.max(500, Date.now() - startTimeRef.current);
    console.log('[finishPuzzle dispatching attempt]', {
      solved,
      puzzleId: targetPuzzleId,
      attemptId: state.attemptId,
      status: state.status,
    });

    try {
      const res = await api.post(`/chess/puzzles/${targetPuzzleId}/attempt`, {
        solved,
        timeSpentMs: durationMs,
        attemptId: state.attemptId,
      });

      // Guard: if current puzzle has changed while the request was in flight, do not update state
      if (currentPuzzleRef.current?.puzzleId !== targetPuzzleId) {
        return;
      }

      const data = res.data.data;
      console.log('[finishPuzzle attempt response]', data);
      if (solved) {
        dispatch({ type: 'SOLVE_SUCCESS', puzzleId: targetPuzzleId, payload: data });
        if (data.puzzleStreak !== undefined) {
          setPuzzleStreak(data.puzzleStreak);
        } else {
          setPuzzleStreak((prev) => prev + 1);
        }
        setLatestRatingChange({
          delta: data.ratingChange,
          before: currentPuzzleRef.current?.userPuzzleRating || 400,
          after: data.newPuzzleRating,
        });
        toastRef.current?.success(
          `Puzzle solved! Rating: ${data.newPuzzleRating} (+${data.ratingChange})`
        );
      } else {
        dispatch({ type: 'SOLVE_FAILURE', puzzleId: targetPuzzleId, payload: data });
        setPuzzleStreak(0);
        setLatestRatingChange({
          delta: data.ratingChange,
          before: currentPuzzleRef.current?.userPuzzleRating || 400,
          after: data.newPuzzleRating,
        });
        toastRef.current?.error('Incorrect line. Theme logged to Tactical Leaks.');
      }
      onRatingUpdate?.(data.newPuzzleRating);
    } catch (err) {
      console.error('[finishPuzzle error]', err);
      if (currentPuzzleRef.current?.puzzleId !== targetPuzzleId) {
        return;
      }
      if (solved) {
        dispatch({ type: 'SOLVE_SUCCESS', puzzleId: targetPuzzleId, payload: { ratingChange: 16 } });
        setPuzzleStreak((prev) => prev + 1);
        setLatestRatingChange({
          delta: 16,
          before: currentPuzzleRef.current?.userPuzzleRating || 400,
          after: (currentPuzzleRef.current?.userPuzzleRating || 400) + 16,
        });
      } else {
        dispatch({ type: 'SOLVE_FAILURE', puzzleId: targetPuzzleId, payload: { ratingChange: -16 } });
        setPuzzleStreak(0);
        setLatestRatingChange({
          delta: -16,
          before: currentPuzzleRef.current?.userPuzzleRating || 400,
          after: Math.max(100, (currentPuzzleRef.current?.userPuzzleRating || 400) - 16),
        });
      }
    }
  };

  const handleRetry = () => {
    if (!state.puzzle) return;
    if (opponentTimeoutRef.current) {
      clearTimeout(opponentTimeoutRef.current);
      opponentTimeoutRef.current = null;
    }
    chessRef.current = new Chess(state.puzzle.fen);
    selectedSquareRef.current = null;
    setSelectedSquare(null);
    setHighlightSquares({});
    setHintLevel(0);
    setHintInfo(null);
    setHintSquares({});
    setCustomArrows([]);
    setFeedback(null);
    setIsOpponentMoving(false);
    attemptSubmittedRef.current = false;
    dispatch({ type: 'RETRY' });
  };

  const revealSolution = () => {
    const firstMove = state.puzzle?.solutionMoves[0];
    if (firstMove && firstMove.length >= 4) {
      const from = firstMove.slice(0, 2);
      const to = firstMove.slice(2, 4);
      setCustomArrows([[from, to, 'rgb(16, 185, 129)']]);
      setHintSquares({
        [from]: { background: 'rgba(16, 185, 129, 0.3)' },
        [to]: {
          background: 'radial-gradient(circle, rgba(16, 185, 129, 0.6) 35%, transparent 40%)',
          borderRadius: '50%',
        },
      });
    }
    dispatch({ type: 'REVEAL_SOLUTION' });
  };

  const handleHint = useCallback(() => {
    if (state.status !== 'playing' || !chessRef.current || !state.puzzle || isOpponentMoving) return;

    const currentExpectedMove = state.puzzle.solutionMoves[state.stepIndex];
    if (!currentExpectedMove || currentExpectedMove.length < 4) return;

    const fromSquare = currentExpectedMove.slice(0, 2);
    const toSquare = currentExpectedMove.slice(2, 4);
    const piece = chessRef.current.get(fromSquare);
    const pieceMap = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
    const pieceName = piece ? pieceMap[piece.type] : 'piece';

    if (hintLevel === 0) {
      setHintLevel(1);
      setHintSquares({
        [fromSquare]: {
          background: 'radial-gradient(circle, rgba(245, 158, 11, 0.7) 35%, transparent 40%)',
          borderRadius: '50%',
        },
      });
      setHintInfo({
        from: fromSquare,
        to: toSquare,
        piece: pieceName,
        text: `Hint: Look for a tactical move with your ${pieceName} on ${fromSquare.toUpperCase()}.`,
      });
    } else {
      setHintLevel(2);
      setCustomArrows([[fromSquare, toSquare, 'rgb(245, 158, 11)']]);
      setHintSquares({
        [fromSquare]: { background: 'rgba(245, 158, 11, 0.4)' },
        [toSquare]: {
          background: 'radial-gradient(circle, rgba(245, 158, 11, 0.7) 35%, transparent 40%)',
          borderRadius: '50%',
        },
      });
      setHintInfo({
        from: fromSquare,
        to: toSquare,
        piece: pieceName,
        text: `Target: Move ${pieceName} from ${fromSquare.toUpperCase()} to ${toSquare.toUpperCase()}.`,
      });
    }
  }, [state.status, state.puzzle, state.stepIndex, isOpponentMoving, hintLevel]);

  const handleSkip = useCallback(() => {
    if (isNextLoading || isOpponentMoving) return;
    toastRef.current?.info('Puzzle skipped');
    fetchNextPuzzle();
  }, [isNextLoading, isOpponentMoving, fetchNextPuzzle]);

  const handleSolutionClick = useCallback(() => {
    if (!state.puzzle || isNextLoading || isOpponentMoving) return;

    const firstMove = state.puzzle.solutionMoves[0];
    if (firstMove && firstMove.length >= 4) {
      const from = firstMove.slice(0, 2);
      const to = firstMove.slice(2, 4);
      setCustomArrows([[from, to, 'rgb(16, 185, 129)']]);
      setHintSquares({
        [from]: { background: 'rgba(16, 185, 129, 0.3)' },
        [to]: {
          background: 'radial-gradient(circle, rgba(16, 185, 129, 0.6) 35%, transparent 40%)',
          borderRadius: '50%',
        },
      });
    }

    if (state.status === 'playing') {
      finishPuzzle(false);
      dispatch({ type: 'REVEAL_SOLUTION' });
    } else {
      dispatch({ type: 'REVEAL_SOLUTION' });
    }
  }, [state.puzzle, state.status, isNextLoading, isOpponentMoving, finishPuzzle]);

  // ─── Interaction Handlers ─────────────────────────────────────────────────

  const handlePieceDrop = (sourceSquare, targetSquare, piece) => {
    if (state.status !== 'playing' || !chessRef.current || !state.puzzle || isOpponentMoving) return false;

    if (isLegalPromotion(chessRef.current, sourceSquare, targetSquare)) {
      pendingPromoRef.current = { from: sourceSquare, to: targetSquare };
      setPromotionDialog({ from: sourceSquare, to: targetSquare });
      return false;
    }

    return attemptPuzzleMove(sourceSquare, targetSquare);
  };

  const onSquareClick = (square) => {
    if (state.status !== 'playing' || !chessRef.current || !state.puzzle) return;

    if (promotionDialog) {
      handleCancelPromotion();
      return;
    }

    const playerColor = state.puzzle.turn === 'white' ? 'w' : 'b';
    const piece = chessRef.current.get(square);
    const currentSelected = selectedSquareRef.current;

    if (currentSelected === square) {
      selectedSquareRef.current = null;
      setSelectedSquare(null);
      setHighlightSquares({});
      return;
    }

    if (currentSelected) {
      selectedSquareRef.current = null;
      setSelectedSquare(null);
      if (isLegalPromotion(chessRef.current, currentSelected, square)) {
        pendingPromoRef.current = { from: currentSelected, to: square };
        setPromotionDialog({ from: currentSelected, to: square });
        return;
      }
      attemptPuzzleMove(currentSelected, square);
    } else if (piece && piece.color === playerColor) {
      selectedSquareRef.current = square;
      setSelectedSquare(square);
      const legalMoves = chessRef.current.moves({ square, verbose: true });
      const highlights = {};
      legalMoves.forEach((m) => {
        highlights[m.to] = {
          background: 'radial-gradient(circle, rgba(245, 158, 11, 0.45) 28%, transparent 32%)',
          borderRadius: '50%',
        };
      });
      highlights[square] = { background: 'rgba(245, 158, 11, 0.3)' };
      setHighlightSquares(highlights);
    }
  };

  // Dev test bridge
  useEffect(() => {
    if (import.meta.env.DEV) {
      window.__puzzleTest = {
        getFen: () => (chessRef.current ? chessRef.current.fen() : ''),
        getPuzzle: () => state.puzzle,
        getStatus: () => state.status,
        getStepIndex: () => state.stepIndex,
        getAttemptId: () => state.attemptId,
        getPromotionDialog: () => promotionDialog,
        getSelectedSquare: () => selectedSquareRef.current || selectedSquare,
        selectSquare: (sq) => onSquareClick(sq),
        clickPiece: (piece, sq) => onSquareClick(sq),
        dropPiece: (src, tgt) => handlePieceDrop(src, tgt),
        playMove: (from, to, promo) => attemptPuzzleMove(from, to, promo),
        getLegalMoves: () => (chessRef.current ? chessRef.current.moves({ verbose: true }) : []),
        nextPuzzle: () => fetchNextPuzzle(),
        clickHint: () => handleHint(),
        clickSkip: () => handleSkip(),
        clickSolution: () => handleSolutionClick(),
        getHintLevel: () => hintLevel,
        getStreak: () => puzzleStreak,
        getLatestRatingChange: () => latestRatingChange,
        getCustomArrows: () => customArrows,
        getState: () => state,
        getLastAttempt: () => lastAttempt,
        getWatchdog: () => loadWatchdog,
        getReqCounts: () => reqCounts,
        isOpponentMoving: () => isOpponentMoving,
      };
    }
  }, [
    state,
    promotionDialog,
    fetchNextPuzzle,
    lastAttempt,
    loadWatchdog,
    reqCounts,
    isOpponentMoving,
    handleHint,
    handleSkip,
    handleSolutionClick,
    hintLevel,
    puzzleStreak,
    latestRatingChange,
    customArrows,
  ]);

  // ─── Initial & Error State Renders ────────────────────────────────────────

  if (state.status === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-[var(--text-muted)] text-sm gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
        <span>Finding optimal adaptive puzzle…</span>
      </div>
    );
  }

  if (state.status === 'error' && !state.puzzle) {
    return (
      <div className="p-8 text-center space-y-3 text-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] max-w-md mx-auto">
        <AlertTriangle className="w-6 h-6 text-[var(--danger)] mx-auto" />
        <p className="text-[var(--danger)] font-medium">Failed to load tactical puzzle.</p>
        <button
          type="button"
          onClick={fetchNextPuzzle}
          className="min-h-[44px] py-2 px-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-[var(--text-primary)] font-semibold transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!state.puzzle) return null;

  const puzzle = state.puzzle;

  // Determine user-facing status label & badge styling
  const getStatusDisplay = () => {
    if (state.status === 'loading' || state.status === 'loading-next') {
      return {
        text: 'Loading adaptive puzzle…',
        colorClass: 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]',
        dotClass: 'bg-[var(--warning)] animate-pulse',
      };
    }
    if (isOpponentMoving) {
      return {
        text: 'Opponent is moving...',
        colorClass: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]',
        dotClass: 'bg-[var(--accent)] animate-pulse',
      };
    }
    if (state.status === 'solved') {
      return {
        text: 'Correct. Press Next.',
        colorClass: 'bg-[var(--success-soft)] text-[var(--success)] border-[var(--success-border)]',
        dotClass: 'bg-[var(--success)]',
      };
    }
    if (state.status === 'failed') {
      return {
        text: 'Not quite. Try again.',
        colorClass: 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]',
        dotClass: 'bg-[var(--danger)]',
      };
    }
    return {
      text: `Your move (${puzzle.turn === 'white' ? 'White' : 'Black'})`,
      colorClass: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)]',
      dotClass: puzzle.turn === 'white' ? 'bg-[var(--accent)]' : 'bg-[var(--text-secondary)]',
    };
  };

  const statusDisplay = getStatusDisplay();

  // ─── Main Interface ───────────────────────────────────────────────────────

  return (
    <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs pt-2">
      {/* Board Column - sized so whole board fits vertically & horizontally without overflow */}
      <div className="lg:col-span-7 max-w-[min(440px,calc(100vh-210px))] sm:max-w-[min(460px,calc(100vh-220px))] mx-auto w-full min-w-0 box-border space-y-3">
        {/* User-Facing Status Line Above Board */}
        <div
          data-testid="puzzle-status-line"
          className={`flex items-center justify-between text-xs px-3.5 py-2.5 rounded-xl border transition-colors ${statusDisplay.colorClass}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusDisplay.dotClass}`} />
            <span className="font-semibold truncate">
              {statusDisplay.text}
            </span>
            {puzzle.isReview && (
              <span className="px-2 py-0.5 rounded-md text-xs bg-[var(--warning-soft)] text-[var(--warning)] font-semibold border border-[var(--warning-border)] shrink-0">
                Spaced Repetition
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] font-mono tabular-nums shrink-0 ml-2">
            <Clock className="w-3.5 h-3.5" />
            <span>{state.timeSpentSec}s</span>
          </div>
        </div>

        {/* 3-Second Watchdog Error Banner */}
        {loadWatchdog && state.status !== 'playing' && (
          <div
            data-testid="puzzle-watchdog-banner"
            className="p-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)] flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Board did not reach your turn within 3 seconds.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLoadWatchdog(false);
                fetchNextPuzzle();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-xs shrink-0 transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        <div
          ref={puzzleBoardWrapRef}
          data-no-tab-swipe="true"
          className="chess-board-wrap relative w-full max-w-full aspect-square min-w-0 box-border rounded-xl overflow-hidden shadow-md border border-[var(--border-subtle)]"
          style={{ touchAction: 'none' }}
        >
          <Chessboard
            boardWidth={puzzleBoardWidth}
            position={state.fen}
            boardOrientation={puzzle.turn}
            onPieceDrop={handlePieceDrop}
            onPieceClick={(piece, square) => onSquareClick(square)}
            onSquareClick={onSquareClick}
            customSquareStyles={{ ...highlightSquares, ...hintSquares }}
            customArrows={customArrows}
            customDarkSquareStyle={{ backgroundColor: activeBoardTheme.darkSquare }}
            customLightSquareStyle={{ backgroundColor: activeBoardTheme.lightSquare }}
            promotionDialogVariant="vertical"
            promotionToSquare={promotionDialog?.to || null}
            onPromotionCheck={handlePromotionCheck}
            onPromotionPieceSelect={handlePromotion}
            showPromotionDialog={Boolean(promotionDialog)}
            arePiecesDraggable={state.status === 'playing' && !isOpponentMoving}
            customBoardStyle={{
              borderRadius: '10px',
              boxShadow: 'var(--shadow-md)',
            }}
          />
        </div>

        {/* Non-blocking Feedback Banner placed BELOW board so board Y-position never shifts */}
        {feedback && (
          <div
            data-testid="puzzle-feedback-banner"
            role="status"
            className={`px-3.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 border transition-colors ${
              feedback.type === 'error'
                ? 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]'
                : feedback.type === 'success'
                ? 'bg-[var(--success-soft)] text-[var(--success)] border-[var(--success-border)]'
                : 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              onClick={() => setFeedback(null)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs font-bold shrink-0"
              aria-label="Dismiss feedback"
            >
              ✕
            </button>
          </div>
        )}

        {/* Development Debug Strip */}
        {import.meta.env.DEV && (
          <div
            data-testid="puzzle-dev-debug-strip"
            className="border border-[var(--border-subtle)] rounded-xl p-3 bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--warning)]" />
                <span className="font-semibold text-xs text-[var(--warning)]">
                  Puzzle Diagnostics (DEV)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDebugStrip((prev) => !prev)}
                className="min-h-[44px] px-2.5 py-1 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
              >
                {showDebugStrip ? 'Collapse' : 'Expand'}
              </button>
            </div>
            {showDebugStrip && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2 text-xs font-mono border-t border-[var(--border-subtle)]">
                <div><span className="text-[var(--text-muted)]">Puzzle ID:</span> {puzzle.puzzleId}</div>
                <div><span className="text-[var(--text-muted)]">State:</span> <span className="font-semibold text-[var(--warning)]">{state.status}</span></div>
                <div><span className="text-[var(--text-muted)]">Side to Move:</span> {chessRef.current?.turn() === 'w' ? 'White' : 'Black'}</div>
                <div><span className="text-[var(--text-muted)]">My Colour:</span> {puzzle.turn}</div>
                <div><span className="text-[var(--text-muted)]">Draggable:</span> {state.status === 'playing' && !isOpponentMoving ? 'true' : 'false'}</div>
                <div><span className="text-[var(--text-muted)]">Step Index:</span> {state.stepIndex}</div>
                <div className="col-span-2 truncate"><span className="text-[var(--text-muted)]">Last Attempt:</span> {lastAttempt ? `${lastAttempt.move} (${lastAttempt.success ? 'Success' : 'Failed'}: ${lastAttempt.reason})` : 'None'}</div>
                <div className="col-span-2 truncate"><span className="text-[var(--text-muted)]">Attempt ID:</span> {state.attemptId}</div>
                <div className="col-span-2"><span className="text-[var(--text-muted)]">Requests:</span> Next: {reqCounts.next} | Attempt: {reqCounts.attempt}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Info & Controls Column */}
      <div className="lg:col-span-5 space-y-4">
        {/* Rating, Streak & Performance Card */}
        <div
          data-testid="puzzle-header-card"
          className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span className="font-bold text-sm text-[var(--text-primary)] font-display">Tactics Trainer</span>
            </div>

            {/* Live Streak Counter */}
            <div
              data-testid="puzzle-streak-counter"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)] tabular-nums"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{puzzleStreak} in a row</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-[var(--border-subtle)] pt-3">
            <span className="text-[var(--text-secondary)]">
              Your Elo: <strong data-testid="puzzle-user-rating" className="text-[var(--accent)] font-mono tabular-nums text-sm">{puzzle.userPuzzleRating ?? 400}</strong>
            </span>
            <span data-testid="puzzle-level" className="text-xs px-2.5 py-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-mono tabular-nums">
              Puzzle Level: {puzzle.rating}
            </span>
          </div>

          {/* Rating Change Panel (First Viewport) */}
          <div
            data-testid="puzzle-rating-change-panel"
            className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors ${
              latestRatingChange && latestRatingChange.delta > 0
                ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                : latestRatingChange && latestRatingChange.delta < 0
                ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <TrendingUp
                className={`w-4 h-4 shrink-0 ${
                  latestRatingChange && latestRatingChange.delta < 0 ? 'rotate-180' : ''
                }`}
              />
              <span className="font-bold">
                {latestRatingChange
                  ? (latestRatingChange.delta > 0 ? `+${latestRatingChange.delta}` : `${latestRatingChange.delta}`)
                  : '±0'}
              </span>
              {latestRatingChange && (
                <span className="text-xs opacity-80">
                  ({latestRatingChange.before} → {latestRatingChange.after})
                </span>
              )}
            </div>
            <span className="text-xs font-semibold">
              {latestRatingChange && latestRatingChange.delta > 0
                ? 'Rating Gain'
                : latestRatingChange && latestRatingChange.delta < 0
                ? 'Rating Drop'
                : 'Steady Session'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            {puzzle.themes?.map((t) => (
              <span
                key={t}
                className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] font-medium"
              >
                #{t}
              </span>
            ))}
          </div>
        </div>

        {/* First-Viewport Interactive Action Bar */}
        <div data-testid="puzzle-action-bar" className="grid grid-cols-3 gap-2.5">
          <button
            data-testid="puzzle-hint-btn"
            type="button"
            onClick={handleHint}
            disabled={state.status !== 'playing' || isOpponentMoving}
            className={`min-h-[44px] py-2 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
              hintLevel > 0
                ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--warning)]'
            } disabled:opacity-40`}
            title="Get tactical hint"
          >
            <Lightbulb className="w-4 h-4 text-[var(--warning)] shrink-0" />
            <span>{hintLevel === 0 ? 'Hint' : hintLevel === 1 ? 'Target' : 'Hinting'}</span>
          </button>

          <button
            data-testid="puzzle-skip-btn"
            type="button"
            onClick={handleSkip}
            disabled={isNextLoading || isOpponentMoving}
            className="min-h-[44px] py-2 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] flex items-center justify-center gap-1.5 text-xs font-semibold hover:border-[var(--accent)] transition-colors disabled:opacity-40"
            title="Skip to next puzzle without rating penalty"
          >
            <SkipForward className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Skip</span>
          </button>

          <button
            data-testid="puzzle-solution-btn"
            type="button"
            onClick={handleSolutionClick}
            disabled={isNextLoading || isOpponentMoving}
            className={`min-h-[44px] py-2 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
              state.revealed
                ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--danger)]'
            } disabled:opacity-40`}
            title={state.status === 'playing' ? 'Surrender and reveal solution' : 'View solution line'}
          >
            <Eye className="w-4 h-4 text-[var(--danger)] shrink-0" />
            <span>Solution</span>
          </button>
        </div>

        {/* Active Hint Banner */}
        {hintInfo && state.status === 'playing' && (
          <div
            data-testid="puzzle-hint-banner"
            className="p-3.5 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--text-primary)] text-xs flex items-start justify-between gap-2 animate-in fade-in"
          >
            <div className="flex items-start gap-2">
              <Lightbulb className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{hintInfo.text}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setHintLevel(0);
                setHintInfo(null);
                setHintSquares({});
                setCustomArrows([]);
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--warning)] hover:opacity-80 font-bold text-xs shrink-0"
              aria-label="Dismiss hint"
            >
              ✕
            </button>
          </div>
        )}

        {/* Solved Card */}
        {(state.status === 'solved' || (isNextLoading && state.resultData?.solved)) && (
          <div data-testid="puzzle-solved-card" className="p-4 sm:p-5 rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--text-primary)] space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-[var(--success)]">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>Tactical Mastery! (+{state.resultData?.ratingChange || 16})</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Decisive sequence found in {state.timeSpentSec}s. Your tactical rating is now{' '}
              <strong className="font-mono tabular-nums text-[var(--text-primary)]">{state.resultData?.newPuzzleRating || puzzle.userPuzzleRating}</strong>. Current streak:{' '}
              <strong className="text-[var(--success)] tabular-nums">{puzzleStreak} in a row</strong>.
            </p>
            <button
              data-testid="puzzle-next-btn"
              type="button"
              onClick={fetchNextPuzzle}
              disabled={isNextLoading}
              className={`min-h-[44px] w-full py-2.5 px-4 rounded-xl bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] font-semibold flex items-center justify-center gap-2 transition-opacity ${
                isNextLoading ? 'opacity-70 cursor-wait' : ''
              }`}
            >
              {isNextLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading Next Puzzle…</span>
                </>
              ) : (
                <>
                  <span>Next Adaptive Puzzle</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}

        {/* Failed Card */}
        {(state.status === 'failed' || (isNextLoading && !state.resultData?.solved)) && (
          <div data-testid="puzzle-failed-card" className="p-4 sm:p-5 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--text-primary)] space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-[var(--danger)]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Incorrect Line ({state.resultData?.ratingChange || -16})</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              That move allowed the defense to hold. Streak reset to 0. Logged into Tactical Leaks for spaced repetition.
            </p>

            {state.revealed && (
              <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)]">
                Solution: {puzzle.solutionMoves.join(' ')}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRetry}
                disabled={isNextLoading}
                className="flex-1 min-h-[44px] py-2 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] font-semibold flex items-center justify-center gap-1.5 transition-colors text-[var(--text-primary)]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retry
              </button>
              {!state.revealed && (
                <button
                  type="button"
                  onClick={revealSolution}
                  disabled={isNextLoading}
                  className="flex-1 min-h-[44px] py-2 px-3 rounded-xl border border-[var(--danger-border)] bg-[var(--bg-surface)] text-[var(--danger)] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" /> Solution
                </button>
              )}
              <button
                type="button"
                onClick={fetchNextPuzzle}
                disabled={isNextLoading}
                className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  isNextLoading ? 'opacity-70 cursor-wait' : ''
                }`}
              >
                {isNextLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    Next <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Solving Objective */}
        {state.status === 'playing' && (
          <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] space-y-1.5">
            <span className="font-semibold text-xs text-[var(--text-muted)] block">
              Objective
            </span>
            <p className="text-xs leading-relaxed">
              Find the most forcing tactical line. Calculate all checks, captures, and threats before making your move.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
