import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  TrendingUp,
  AlertTriangle,
  Flame,
  ShieldAlert,
  Lightbulb,
  Award,
  Sparkles,
  ArrowRight,
  Bot,
} from 'lucide-react';

const CLASSIFICATION_META = {
  best: { label: 'Best', color: '#22c55e', bg: 'rgba(34,197,94,0.15)', badge: '★ Best' },
  excellent: { label: 'Excellent', color: '#10b981', bg: 'rgba(16,185,129,0.15)', badge: '✓ Excellent' },
  good: { label: 'Good', color: '#38bdf8', bg: 'rgba(56,189,248,0.15)', badge: 'Good' },
  inaccuracy: { label: 'Inaccuracy', color: '#eab308', bg: 'rgba(234,179,8,0.15)', badge: '?! Inaccuracy' },
  mistake: { label: 'Mistake', color: '#f97316', bg: 'rgba(249,115,22,0.15)', badge: '? Mistake' },
  blunder: { label: 'Blunder', color: '#ef4444', bg: 'rgba(239,68,68,0.18)', badge: '?? Blunder' },
  book: { label: 'Book', color: '#a855f7', bg: 'rgba(168,85,247,0.15)', badge: '📖 Book' },
};

const LEAK_NAMES = {
  hung_piece: 'Hanging Piece',
  missed_capture: 'Missed Free Capture',
  missed_mate: 'Missed Checkmate',
  missed_fork_or_pin: 'Missed Tactical Geometry',
  opening_error: 'Opening Principle Deviation',
  endgame_error: 'Endgame Technique Slippage',
  time_trouble: 'Time Trouble Scramble',
};

export default function ChessGameReview({ game, onClose }) {
  const analysis = game.analysis;
  const analyzedMoves = analysis?.moves || [];

  // Active step: 0 means starting position, 1..N means after move 1..N
  const [currentStep, setCurrentStep] = useState(0);

  // Reconstruct all FENs from move sequence
  const positions = useMemo(() => {
    const list = [];
    const tracker = new Chess();
    list.push({ fen: tracker.fen(), move: null });

    for (let i = 0; i < game.moves.length; i++) {
      const m = game.moves[i];
      try {
        tracker.move(m.san);
        list.push({
          fen: tracker.fen(),
          move: m,
          analyzed: analyzedMoves[i] || null,
        });
      } catch {}
    }
    return list;
  }, [game.moves, analyzedMoves]);

  const currentPos = positions[currentStep] || positions[0];
  const activeAnalyzed = currentStep > 0 ? analyzedMoves[currentStep - 1] : null;

  // Arrow navigation
  const prevMove = useCallback(() => setCurrentStep((s) => Math.max(0, s - 1)), []);
  const nextMove = useCallback(() => setCurrentStep((s) => Math.min(positions.length - 1, s + 1)), [positions.length]);
  const firstMove = useCallback(() => setCurrentStep(0), []);
  const lastMove = useCallback(() => setCurrentStep(positions.length - 1), [positions.length]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevMove();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nextMove();
      } else if (e.key === 'Home') {
        e.preventDefault();
        firstMove();
      } else if (e.key === 'End') {
        e.preventDefault();
        lastMove();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [prevMove, nextMove, firstMove, lastMove]);

  // Best move arrow
  const customArrows = useMemo(() => {
    if (!activeAnalyzed || !activeAnalyzed.bestMoveUci || activeAnalyzed.bestMoveUci.length < 4) return [];
    if (activeAnalyzed.classification === 'best') return []; // Don't show best arrow if already played

    const from = activeAnalyzed.bestMoveUci.slice(0, 2);
    const to = activeAnalyzed.bestMoveUci.slice(2, 4);
    return [[from, to, 'rgba(34, 197, 94, 0.85)']];
  }, [activeAnalyzed]);

  // Highlight squares for played move
  const squareStyles = useMemo(() => {
    if (!currentPos.move) return {};
    const { from, to } = currentPos.move;
    return {
      [from]: { background: 'rgba(255, 215, 0, 0.4)' },
      [to]: { background: 'rgba(255, 215, 0, 0.4)' },
    };
  }, [currentPos]);

  // Critical moments (mistakes / blunders)
  const criticalMoments = useMemo(() => {
    return analyzedMoves
      .map((m, idx) => ({ ...m, stepIndex: idx + 1 }))
      .filter((m) => ['inaccuracy', 'mistake', 'blunder'].includes(m.classification));
  }, [analyzedMoves]);

  // Move breakdown counts
  const breakdown = useMemo(() => {
    const counts = { best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
    for (const m of analyzedMoves) {
      if (counts[m.classification] !== undefined) counts[m.classification]++;
    }
    return counts;
  }, [analyzedMoves]);

  const currentEvalPawns = activeAnalyzed ? (activeAnalyzed.eval / 100).toFixed(1) : '0.0';
  const evalSign = activeAnalyzed && activeAnalyzed.eval > 0 ? '+' : '';

  return (
    <div className="chess-review-modal space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <Bot className="w-5 h-5 text-sky-500" />
          <div>
            <h2 className="text-base font-bold font-mono uppercase tracking-wider">
              Tactical Game Analysis // Depth {analysis?.depth || 14}
            </h2>
            <span className="text-xs text-slate-500 font-mono">
              Result: {game.result} ({game.outcomeReason?.replace('_', ' ')}) • {game.timeControl}
            </span>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="btn btn-ghost text-xs font-mono uppercase">
            Close Review
          </button>
        )}
      </div>

      {/* Accuracy Header Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
          <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
            {game.color === 'white' ? 'Your Accuracy (White)' : 'Engine Accuracy (White)'}
          </span>
          <span className="text-xl font-black text-slate-900 dark:text-white mt-0.5 block">
            {analysis?.accuracyWhite || 0}%
          </span>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
          <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
            {game.color === 'black' ? 'Your Accuracy (Black)' : 'Engine Accuracy (Black)'}
          </span>
          <span className="text-xl font-black text-slate-900 dark:text-white mt-0.5 block">
            {analysis?.accuracyBlack || 0}%
          </span>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
          <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
            Current Eval
          </span>
          <span
            className={`text-xl font-black mt-0.5 block ${
              parseFloat(currentEvalPawns) > 0 ? 'text-emerald-500' : parseFloat(currentEvalPawns) < 0 ? 'text-rose-500' : 'text-slate-400'
            }`}
          >
            {evalSign}{currentEvalPawns}
          </span>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
          <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
            Critical Moments
          </span>
          <span className="text-xl font-black text-amber-500 mt-0.5 block">
            {criticalMoments.length}
          </span>
        </div>
      </div>

      {/* Main Review Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Board & Nav */}
        <div className="lg:col-span-6 space-y-3">
          <div className="relative mx-auto max-w-[440px]">
            <Chessboard
              position={currentPos.fen}
              boardOrientation={game.color}
              arePiecesDraggable={false}
              customArrows={customArrows}
              customSquareStyles={squareStyles}
              customBoardStyle={{
                borderRadius: '8px',
                boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
              }}
            />
          </div>

          {/* Stepper Controls */}
          <div className="flex items-center justify-center gap-2 font-mono">
            <button onClick={firstMove} disabled={currentStep === 0} className="btn btn-ghost p-2" title="First move (Home)">
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button onClick={prevMove} disabled={currentStep === 0} className="btn btn-ghost p-2" title="Previous move (Left arrow)">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-4 py-1 text-xs font-bold text-slate-600 dark:text-slate-300">
              {currentStep === 0 ? 'Start' : `Move ${Math.ceil(currentStep / 2)} (${currentPos.move?.san})`}
            </span>
            <button onClick={nextMove} disabled={currentStep === positions.length - 1} className="btn btn-ghost p-2" title="Next move (Right arrow)">
              <ChevronRight className="w-4 h-4" />
            </button>
            <button onClick={lastMove} disabled={currentStep === positions.length - 1} className="btn btn-ghost p-2" title="Last move (End)">
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>

          {/* Move classification badges summary bar */}
          <div className="flex items-center justify-between text-[11px] font-mono px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
            <span className="text-emerald-500 font-bold">★ {breakdown.best}</span>
            <span className="text-teal-500 font-bold">✓ {breakdown.excellent}</span>
            <span className="text-sky-500">Good {breakdown.good}</span>
            <span className="text-yellow-500 font-bold">?! {breakdown.inaccuracy}</span>
            <span className="text-orange-500 font-bold">? {breakdown.mistake}</span>
            <span className="text-rose-500 font-bold">?? {breakdown.blunder}</span>
          </div>
        </div>

        {/* Right: Coach feedback, PV, Critical Moments */}
        <div className="lg:col-span-6 space-y-4 font-mono text-xs">
          {/* Active move feedback card */}
          {activeAnalyzed ? (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider"
                    style={{
                      background: CLASSIFICATION_META[activeAnalyzed.classification]?.bg,
                      color: CLASSIFICATION_META[activeAnalyzed.classification]?.color,
                    }}
                  >
                    {CLASSIFICATION_META[activeAnalyzed.classification]?.badge}
                  </span>
                  <span className="font-bold text-sm text-slate-800 dark:text-slate-100">
                    {activeAnalyzed.san}
                  </span>
                </div>
                {activeAnalyzed.leakTag && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-rose-500/10 text-rose-500 font-bold border border-rose-500/20">
                    {LEAK_NAMES[activeAnalyzed.leakTag] || activeAnalyzed.leakTag}
                  </span>
                )}
              </div>

              {/* Best move suggestion & PV */}
              {activeAnalyzed.bestMoveSan && activeAnalyzed.bestMoveSan !== activeAnalyzed.san && (
                <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 space-y-1">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>Engine Best: {activeAnalyzed.bestMoveSan}</span>
                  </div>
                  {activeAnalyzed.pv?.length > 0 && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 font-sans">
                      Continuation: <span className="font-mono font-semibold">{activeAnalyzed.pv.slice(0, 5).join(' ')}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Plain language explanation from Groq */}
              {activeAnalyzed.explanation && (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 font-sans text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <div className="font-mono font-bold text-[10px] uppercase text-sky-500 mb-1 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Coach's Diagnostic
                  </div>
                  {activeAnalyzed.explanation}
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-center text-slate-400 font-sans">
              Select a move or use the arrow keys to review evaluations and mistakes.
            </div>
          )}

          {/* Dual Instructor Post-Game Commentary */}
          {analysis?.coachDebrief && (
            <div className="space-y-2">
              {analysis.coachDebrief.mentor && (
                <div className="p-3.5 rounded-xl border border-sky-500/30 bg-sky-500/5 text-xs font-sans text-sky-900 dark:text-sky-200">
                  <div className="font-mono font-bold text-[10px] uppercase text-sky-500 mb-0.5">
                    The Mentor // Strategic Review
                  </div>
                  {analysis.coachDebrief.mentor}
                </div>
              )}
              {analysis.coachDebrief.drill && (
                <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/5 text-xs font-sans text-rose-900 dark:text-rose-200">
                  <div className="font-mono font-bold text-[10px] uppercase text-rose-500 mb-0.5">
                    The Drill Instructor // Tactical Assessment
                  </div>
                  {analysis.coachDebrief.drill}
                </div>
              )}
            </div>
          )}

          {/* Critical Moments Jump List */}
          {criticalMoments.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Critical Moments ({criticalMoments.length}):
              </span>
              <div className="flex gap-2 flex-wrap">
                {criticalMoments.map((cm) => (
                  <button
                    key={cm.stepIndex}
                    onClick={() => setCurrentStep(cm.stepIndex)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition-all ${
                      currentStep === cm.stepIndex
                        ? 'border-sky-500 bg-sky-500 text-white'
                        : cm.classification === 'blunder'
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20'
                    }`}
                  >
                    #{cm.stepIndex} {cm.san} ({cm.classification})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
