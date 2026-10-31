import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import {
  Flame,
  Zap,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ArrowRight,
  TrendingUp,
  Clock,
  Sparkles,
  HelpCircle,
  ShieldCheck,
} from 'lucide-react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';

export default function ChessPuzzleTrainer({ onRatingUpdate }) {
  const toast = useToast();
  const [puzzle, setPuzzle] = useState(null);
  const [loading, setLoading] = useState(true);

  // Board & solution state
  const [chess, setChess] = useState(null);
  const [fen, setFen] = useState('');
  const [stepIndex, setStepIndex] = useState(0); // Index in puzzle.solutionMoves
  const [status, setStatus] = useState('solving'); // 'solving' | 'solved' | 'failed'
  const [resultData, setResultData] = useState(null);
  const [revealed, setRevealed] = useState(false);

  // Timer
  const [timeSpentSec, setTimeSpentSec] = useState(0);
  const timerRef = useRef(null);
  const startTimeRef = useRef(Date.now());

  const fetchNextPuzzle = useCallback(async () => {
    setLoading(true);
    setStatus('solving');
    setResultData(null);
    setRevealed(false);
    setStepIndex(0);
    setTimeSpentSec(0);

    try {
      const res = await api.get('/chess/puzzles/next');
      const p = res.data.data;
      setPuzzle(p);

      const instance = new Chess(p.fen);
      setChess(instance);
      setFen(instance.fen());

      startTimeRef.current = Date.now();
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimeSpentSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 1000);
    } catch (err) {
      toast.error('Failed to load adaptive puzzle');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchNextPuzzle();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchNextPuzzle]);

  const handlePieceDrop = (sourceSquare, targetSquare) => {
    if (!chess || !puzzle || status !== 'solving') return false;

    try {
      const temp = new Chess(chess.fen());
      const move = temp.move({ from: sourceSquare, to: targetSquare, promotion: 'q' });
      if (!move) return false;

      const playedUci = `${sourceSquare}${targetSquare}${move.promotion || ''}`.trim();
      const expectedUci = puzzle.solutionMoves[stepIndex];

      // Check if played move matches expected UCI move (ignoring case of promotion)
      const isCorrect = playedUci.slice(0, 4) === expectedUci.slice(0, 4);

      if (isCorrect) {
        chess.move({ from: sourceSquare, to: targetSquare, promotion: 'q' });
        setFen(chess.fen());

        const nextStep = stepIndex + 1;
        if (nextStep >= puzzle.solutionMoves.length) {
          // Solved completely!
          finishPuzzle(true);
        } else {
          // Opponent replies with next odd move in solutionMoves
          setStepIndex(nextStep + 1);
          const oppUci = puzzle.solutionMoves[nextStep];
          setTimeout(() => {
            if (oppUci) {
              const from = oppUci.slice(0, 2);
              const to = oppUci.slice(2, 4);
              const promo = oppUci[4] || 'q';
              chess.move({ from, to, promotion: promo });
              setFen(chess.fen());
            }
          }, 350);
        }
        return true;
      } else {
        // Failed attempt
        finishPuzzle(false);
        return false;
      }
    } catch {
      return false;
    }
  };

  const finishPuzzle = async (solved) => {
    if (timerRef.current) clearInterval(timerRef.current);
    const durationMs = Date.now() - startTimeRef.current;
    setStatus(solved ? 'solved' : 'failed');

    try {
      const res = await api.post(`/chess/puzzles/${puzzle.puzzleId}/attempt`, {
        solved,
        timeSpentMs: durationMs,
      });

      setResultData(res.data.data);
      if (solved) {
        toast.success(`Puzzle solved! Rating: ${res.data.data.newPuzzleRating} (+${res.data.data.ratingChange})`);
      } else {
        toast.error(`Puzzle failed. Weak theme logged.`);
      }
      onRatingUpdate?.(res.data.data.newPuzzleRating);
    } catch {}
  };

  const revealSolution = () => {
    setRevealed(true);
  };

  if (loading) return <div className="chess-loading">Finding optimal adaptive puzzle…</div>;
  if (!puzzle) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start font-mono text-xs">
      {/* Board Column */}
      <div className="lg:col-span-7 max-w-[440px] mx-auto w-full space-y-3">
        <div className="flex items-center justify-between text-xs px-2">
          <div className="flex items-center gap-2">
            <span className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {puzzle.turn === 'white' ? 'White to move' : 'Black to move'}
            </span>
            {puzzle.isReview && (
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-500 font-bold border border-amber-500/20">
                Spaced Repetition
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-slate-500">
            <Clock className="w-3.5 h-3.5" />
            <span>{timeSpentSec}s</span>
          </div>
        </div>

        <div className="relative">
          <Chessboard
            position={fen}
            boardOrientation={puzzle.turn}
            onPieceDrop={handlePieceDrop}
            arePiecesDraggable={status === 'solving'}
            customBoardStyle={{
              borderRadius: '8px',
              boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
            }}
          />
        </div>
      </div>

      {/* Info & Stats Column */}
      <div className="lg:col-span-5 space-y-4">
        {/* Rating card */}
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

        {/* Status / Outcome Card */}
        {status === 'solved' && (
          <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              <span>Tactical Mastery! (+{resultData?.ratingChange || 16})</span>
            </div>
            <p className="font-sans text-xs leading-relaxed">
              You found the decisive sequence in {timeSpentSec}s. Your tactical rating is now{' '}
              <strong>{resultData?.newPuzzleRating || puzzle.userPuzzleRating}</strong>.
            </p>
            <button
              onClick={fetchNextPuzzle}
              className="w-full btn btn-primary flex items-center justify-center gap-2 py-2"
            >
              <span>Next Adaptive Puzzle</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {status === 'failed' && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-500" />
              <span>Incorrect Line ({resultData?.ratingChange || -16})</span>
            </div>
            <p className="font-sans text-xs leading-relaxed">
              That move allowed the defense to hold. This theme has been logged into your Tactical Leaks profile for spaced repetition.
            </p>

            {revealed && (
              <div className="p-2.5 rounded bg-rose-500/20 text-[11px] font-mono">
                Solution: {puzzle.solutionMoves.join(' ')}
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => {
                  setStatus('solving');
                  setChess(new Chess(puzzle.fen));
                  setFen(puzzle.fen);
                  setStepIndex(0);
                }}
                className="flex-1 btn btn-ghost py-2 flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retry
              </button>
              {!revealed && (
                <button
                  onClick={revealSolution}
                  className="flex-1 btn btn-outline py-2 flex items-center justify-center gap-1.5"
                >
                  <HelpCircle className="w-3.5 h-3.5" /> Solution
                </button>
              )}
              <button
                onClick={fetchNextPuzzle}
                className="flex-1 btn btn-primary py-2 flex items-center justify-center gap-1.5"
              >
                Next <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {status === 'solving' && (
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
