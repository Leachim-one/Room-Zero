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
} from 'lucide-react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  isLegalPromotion,
  extractPromotionPiece,
  usePromotionKeyboard,
} from '../utils/chessPromotion.js';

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

export default function ChessPuzzleTrainer({ onRatingUpdate }) {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const [state, dispatch] = useReducer(puzzleReducer, initialPuzzleState);

  // References
  const chessRef = useRef(null);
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
  const [showDebugStrip, setShowDebugStrip] = useState(true);
  const [lastAttempt, setLastAttempt] = useState(null); // { move, success, reason }
  const [reqCounts, setReqCounts] = useState({ next: 0, attempt: 0 });

  // Square selection & highlights
  const [selectedSquare, setSelectedSquare] = useState(null);
  const selectedSquareRef = useRef(null);
  selectedSquareRef.current = selectedSquare;
  const [highlightSquares, setHighlightSquares] = useState({});

  // Promotion modal state
  const [promotionDialog, setPromotionDialog] = useState(null);
  const pendingPromoRef = useRef(null);

  // Keep puzzle reference synced for abort and exclude
  const currentPuzzleRef = useRef(null);
  currentPuzzleRef.current = state.puzzle;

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
        toastRef.current?.success(
          `Puzzle solved! Rating: ${data.newPuzzleRating} (+${data.ratingChange})`
        );
      } else {
        dispatch({ type: 'SOLVE_FAILURE', puzzleId: targetPuzzleId, payload: data });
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
      } else {
        dispatch({ type: 'SOLVE_FAILURE', puzzleId: targetPuzzleId, payload: { ratingChange: -16 } });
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
    setFeedback(null);
    setIsOpponentMoving(false);
    attemptSubmittedRef.current = false;
    dispatch({ type: 'RETRY' });
  };

  const revealSolution = () => {
    dispatch({ type: 'REVEAL_SOLUTION' });
  };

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
        getState: () => state,
        getLastAttempt: () => lastAttempt,
        getWatchdog: () => loadWatchdog,
        getReqCounts: () => reqCounts,
        isOpponentMoving: () => isOpponentMoving,
      };
    }
  }, [state, promotionDialog, fetchNextPuzzle, lastAttempt, loadWatchdog, reqCounts, isOpponentMoving]);

  // ─── Initial & Error State Renders ────────────────────────────────────────

  if (state.status === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500 font-mono text-xs gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
        <span className="tracking-wider">Finding optimal adaptive puzzle…</span>
      </div>
    );
  }

  if (state.status === 'error' && !state.puzzle) {
    return (
      <div className="p-8 text-center space-y-3 font-mono text-xs">
        <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
        <p className="text-rose-500">Failed to load tactical puzzle.</p>
        <button onClick={fetchNextPuzzle} className="btn btn-outline py-1.5 px-4">
          Retry
        </button>
      </div>
    );
  }

  if (!state.puzzle) return null;

  const puzzle = state.puzzle;
  const isNextLoading = state.status === 'loading-next';

  // Determine user-facing status label & badge styling
  const getStatusDisplay = () => {
    if (state.status === 'loading' || state.status === 'loading-next') {
      return {
        text: 'Loading adaptive puzzle…',
        colorClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        dotClass: 'bg-amber-500 animate-pulse',
      };
    }
    if (isOpponentMoving) {
      return {
        text: 'Opponent is moving...',
        colorClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
        dotClass: 'bg-sky-500 animate-ping',
      };
    }
    if (state.status === 'solved') {
      return {
        text: 'Correct. Press Next.',
        colorClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        dotClass: 'bg-emerald-500',
      };
    }
    if (state.status === 'failed') {
      return {
        text: 'Not quite. Try again.',
        colorClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
        dotClass: 'bg-rose-500',
      };
    }
    return {
      text: `Your move (${puzzle.turn === 'white' ? 'White' : 'Black'})`,
      colorClass: 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700',
      dotClass: puzzle.turn === 'white' ? 'bg-amber-400' : 'bg-slate-600',
    };
  };

  const statusDisplay = getStatusDisplay();

  // ─── Main Interface ───────────────────────────────────────────────────────

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start font-mono text-xs">
      {/* Board Column - sized so whole board fits vertically on screen */}
      <div className="lg:col-span-7 max-w-[min(440px,calc(100vh-210px))] sm:max-w-[min(460px,calc(100vh-220px))] mx-auto w-full space-y-3">
        {/* User-Facing Status Line Above Board */}
        <div
          data-testid="puzzle-status-line"
          className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg border font-mono transition-colors shadow-2xs ${statusDisplay.colorClass}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusDisplay.dotClass}`} />
            <span className="font-bold tracking-wide truncate">
              {statusDisplay.text}
            </span>
            {puzzle.isReview && (
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-500 font-bold border border-amber-500/20 shrink-0">
                Spaced Repetition
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 shrink-0 ml-2">
            <Clock className="w-3.5 h-3.5" />
            <span>{state.timeSpentSec}s</span>
          </div>
        </div>

        {/* Clear Feedback Banner for Wrong or Illegal Move */}
        {feedback && (
          <div
            data-testid="puzzle-feedback-banner"
            className={`px-3 py-2 rounded-lg text-xs font-sans flex items-center justify-between gap-2 border transition-all ${
              feedback.type === 'error'
                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                : feedback.type === 'success'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              onClick={() => setFeedback(null)}
              className="text-slate-400 hover:text-slate-200 text-xs font-bold shrink-0 ml-2"
              aria-label="Dismiss feedback"
            >
              ✕
            </button>
          </div>
        )}

        {/* 3-Second Watchdog Error Banner */}
        {loadWatchdog && state.status !== 'playing' && (
          <div
            data-testid="puzzle-watchdog-banner"
            className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Board did not reach your turn within 3 seconds.</span>
            </div>
            <button
              onClick={() => {
                setLoadWatchdog(false);
                fetchNextPuzzle();
              }}
              className="btn btn-xs btn-primary shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        <div className="relative overflow-visible">
          <Chessboard
            position={state.fen}
            boardOrientation={puzzle.turn}
            onPieceDrop={handlePieceDrop}
            onPieceClick={(piece, square) => onSquareClick(square)}
            onSquareClick={onSquareClick}
            customSquareStyles={highlightSquares}
            promotionDialogVariant="vertical"
            promotionToSquare={promotionDialog?.to || null}
            onPromotionCheck={handlePromotionCheck}
            onPromotionPieceSelect={handlePromotion}
            showPromotionDialog={Boolean(promotionDialog)}
            arePiecesDraggable={state.status === 'playing' && !isOpponentMoving}
            customBoardStyle={{
              borderRadius: '8px',
              boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
            }}
          />
        </div>

        {/* Development Debug Strip */}
        {import.meta.env.DEV && (
          <div
            data-testid="puzzle-dev-debug-strip"
            className="border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-900/80 text-[11px] font-mono text-slate-700 dark:text-slate-300 space-y-1.5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                <span className="font-bold text-[10px] uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Puzzle State Machine Debug (DEV)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDebugStrip((prev) => !prev)}
                className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 underline"
              >
                {showDebugStrip ? 'Collapse' : 'Expand'}
              </button>
            </div>
            {showDebugStrip && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1 text-[10px] border-t border-slate-200 dark:border-slate-800">
                <div><span className="text-slate-400">Puzzle ID:</span> {puzzle.puzzleId}</div>
                <div><span className="text-slate-400">State:</span> <span className="font-bold text-amber-500">{state.status}</span></div>
                <div><span className="text-slate-400">Side to Move:</span> {chessRef.current?.turn() === 'w' ? 'White' : 'Black'}</div>
                <div><span className="text-slate-400">My Colour:</span> {puzzle.turn}</div>
                <div><span className="text-slate-400">Draggable:</span> {state.status === 'playing' && !isOpponentMoving ? 'true' : 'false'}</div>
                <div><span className="text-slate-400">Step Index:</span> {state.stepIndex}</div>
                <div className="col-span-2 truncate"><span className="text-slate-400">Last Attempt:</span> {lastAttempt ? `${lastAttempt.move} (${lastAttempt.success ? 'Success' : 'Failed'}: ${lastAttempt.reason})` : 'None'}</div>
                <div className="col-span-2 truncate"><span className="text-slate-400">Attempt ID:</span> {state.attemptId}</div>
                <div className="col-span-2"><span className="text-slate-400">Requests:</span> Next: {reqCounts.next} | Attempt: {reqCounts.attempt}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Info & Controls Column */}
      <div className="lg:col-span-5 space-y-4">
        {/* Rating & Themes Card */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <span className="font-bold uppercase tracking-wider">Tactics Trainer</span>
            </div>
            <span className="text-amber-500 font-bold">
              Puzzle Elo: {puzzle.rating}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {puzzle.themes?.map((t) => (
              <span
                key={t}
                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider"
              >
                #{t}
              </span>
            ))}
          </div>
        </div>

        {/* Solved Card */}
        {(state.status === 'solved' || (isNextLoading && state.resultData?.solved)) && (
          <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              <span>Tactical Mastery! (+{state.resultData?.ratingChange || 16})</span>
            </div>
            <p className="font-sans text-xs leading-relaxed">
              You found the decisive sequence in {state.timeSpentSec}s. Your tactical rating is now{' '}
              <strong>{state.resultData?.newPuzzleRating || puzzle.userPuzzleRating}</strong>.
            </p>
            <button
              onClick={fetchNextPuzzle}
              disabled={isNextLoading}
              className={`w-full btn btn-primary flex items-center justify-center gap-2 py-2 transition-all ${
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
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-500" />
              <span>Incorrect Line ({state.resultData?.ratingChange || -16})</span>
            </div>
            <p className="font-sans text-xs leading-relaxed">
              That move allowed the defense to hold. This theme has been logged into your Tactical Leaks profile for spaced repetition.
            </p>

            {state.revealed && (
              <div className="p-2.5 rounded bg-rose-500/20 text-[11px] font-mono">
                Solution: {puzzle.solutionMoves.join(' ')}
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={handleRetry}
                disabled={isNextLoading}
                className="flex-1 btn btn-ghost py-2 flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retry
              </button>
              {!state.revealed && (
                <button
                  onClick={revealSolution}
                  disabled={isNextLoading}
                  className="flex-1 btn btn-outline py-2 flex items-center justify-center gap-1.5"
                >
                  <HelpCircle className="w-3.5 h-3.5" /> Solution
                </button>
              )}
              <button
                onClick={fetchNextPuzzle}
                disabled={isNextLoading}
                className={`flex-1 btn btn-primary py-2 flex items-center justify-center gap-1.5 ${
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
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-slate-500 font-sans space-y-2">
            <span className="font-mono font-bold text-[10px] uppercase text-slate-400 block tracking-wider">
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
