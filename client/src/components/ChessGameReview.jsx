import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
import { InstructorCard } from './InstructorCard';
import { getBoardTheme } from '../config/chessBoardThemes.js';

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

function formatEvaluation(evalCp) {
  if (evalCp === undefined || evalCp === null) return '0.0';
  if (evalCp >= 9000) {
    const mateInMoves = Math.max(1, Math.round((10000 - evalCp) / 10));
    return mateInMoves <= 1 ? '+M1' : `+M${mateInMoves}`;
  }
  if (evalCp <= -9000) {
    const mateInMoves = Math.max(1, Math.round((10000 + evalCp) / 10));
    return mateInMoves <= 1 ? '-M1' : `-M${mateInMoves}`;
  }
  const pawns = (evalCp / 100).toFixed(1);
  return evalCp > 0 ? `+${pawns}` : `${pawns}`;
}

export default function ChessGameReview({ game, onClose, boardTheme = null }) {
  const activeBoardTheme = boardTheme || getBoardTheme();
  const analysis = game.analysis;
  const analyzedMoves = analysis?.moves || [];
  const reviewBoardWrapRef = useRef(null);
  const [reviewBoardWidth, setReviewBoardWidth] = useState(320);

  useEffect(() => {
    const el = reviewBoardWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const measure = (w) => {
      if (!w) return;
      const floored = Math.max(240, Math.floor(w / 8) * 8);
      setReviewBoardWidth((prev) => (prev !== floored ? floored : prev));
    };
    measure(el.clientWidth);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) measure(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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
    const bg = activeBoardTheme.lastMove || 'rgba(255, 215, 0, 0.4)';
    return {
      [from]: { background: bg },
      [to]: { background: bg },
    };
  }, [currentPos, activeBoardTheme]);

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

  const currentEvalText = activeAnalyzed ? formatEvaluation(activeAnalyzed.eval) : '0.0';
  const evalColorClass =
    !activeAnalyzed || activeAnalyzed.eval === 0
      ? 'text-[var(--text-muted)]'
      : activeAnalyzed.eval > 0
      ? 'text-[var(--success-text)]'
      : 'text-[var(--danger-text)]';

  return (
    <div className="chess-review-modal space-y-4">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-3">
          <Bot className="w-5 h-5 text-[var(--accent)] shrink-0" />
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
              Tactical Game Analysis (Depth {analysis?.depth || 12})
            </h2>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              Result: {game.result} ({game.outcomeReason?.replace('_', ' ')}) • {game.timeControl}
            </span>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] transition-colors"
          >
            Close Review
          </button>
        )}
      </div>

      {/* Accuracy Header Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <span className="text-xs text-[var(--text-muted)] block font-medium">
            {game.color === 'white' ? 'Your Accuracy (White)' : 'Engine Accuracy (White)'}
          </span>
          <span data-testid="accuracy-white" className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
            {analysis?.accuracyWhite ?? 0}%
          </span>
        </div>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <span className="text-xs text-[var(--text-muted)] block font-medium">
            {game.color === 'black' ? 'Your Accuracy (Black)' : 'Engine Accuracy (Black)'}
          </span>
          <span data-testid="accuracy-black" className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
            {analysis?.accuracyBlack ?? 0}%
          </span>
        </div>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <span className="text-xs text-[var(--text-muted)] block font-medium">
            Current Eval
          </span>
          <span
            data-testid="current-eval-display"
            className={`text-xl font-bold font-mono tabular-nums mt-1 block ${evalColorClass}`}
          >
            {currentEvalText}
          </span>
        </div>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <span className="text-xs text-[var(--text-muted)] block font-medium">
            Critical Moments
          </span>
          <span className="text-xl font-bold font-mono tabular-nums text-[var(--warning)] mt-1 block">
            {criticalMoments.length}
          </span>
        </div>
      </div>

      {/* Main Review Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Board & Nav */}
        <div className="lg:col-span-6 space-y-3 min-w-0">
          <div
            ref={reviewBoardWrapRef}
            data-no-tab-swipe="true"
            className="chess-board-wrap relative mx-auto w-full max-w-[440px] aspect-square min-w-0 box-border"
          >
            <Chessboard
              boardWidth={reviewBoardWidth}
              position={currentPos.fen}
              boardOrientation={game.color}
              arePiecesDraggable={false}
              customArrows={customArrows}
              customSquareStyles={squareStyles}
              customDarkSquareStyle={{ backgroundColor: activeBoardTheme.darkSquare }}
              customLightSquareStyle={{ backgroundColor: activeBoardTheme.lightSquare }}
              customBoardStyle={{
                borderRadius: '10px',
                boxShadow: 'var(--shadow-md)',
              }}
            />
          </div>

          {/* Stepper Controls */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={firstMove}
              disabled={currentStep === 0}
              aria-label="First move"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-35 transition-colors"
              title="First move (Home)"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={prevMove}
              disabled={currentStep === 0}
              aria-label="Previous move"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-35 transition-colors"
              title="Previous move (Left arrow)"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 text-xs font-mono tabular-nums font-semibold text-[var(--text-secondary)]">
              {currentStep === 0 ? 'Start' : `Move ${Math.ceil(currentStep / 2)} (${currentPos.move?.san})`}
            </span>
            <button
              type="button"
              onClick={nextMove}
              disabled={currentStep === positions.length - 1}
              aria-label="Next move"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-35 transition-colors"
              title="Next move (Right arrow)"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={lastMove}
              disabled={currentStep === positions.length - 1}
              aria-label="Last move"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-35 transition-colors"
              title="Last move (End)"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>

          {/* Move classification badges summary bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-[var(--success)] font-semibold">★ {breakdown.best}</span>
            <span className="text-[var(--success)] font-semibold">✓ {breakdown.excellent}</span>
            <span className="text-[var(--info)]">Good {breakdown.good}</span>
            <span className="text-[var(--warning)] font-semibold">?! {breakdown.inaccuracy}</span>
            <span className="text-[var(--accent)] font-semibold">? {breakdown.mistake}</span>
            <span className="text-[var(--danger)] font-semibold">?? {breakdown.blunder}</span>
          </div>
        </div>

        {/* Right: Coach feedback, PV, Critical Moments */}
        <div className="lg:col-span-6 space-y-4 text-xs">
          {/* Active move feedback card */}
          {activeAnalyzed ? (
            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="px-2.5 py-1 rounded-md text-xs font-semibold"
                    style={{
                      background: CLASSIFICATION_META[activeAnalyzed.classification]?.bg,
                      color: CLASSIFICATION_META[activeAnalyzed.classification]?.color,
                    }}
                  >
                    {CLASSIFICATION_META[activeAnalyzed.classification]?.badge}
                  </span>
                  <span className="font-bold font-mono text-sm text-[var(--text-primary)]">
                    {activeAnalyzed.san}
                  </span>
                </div>
                {activeAnalyzed.leakTag && (
                  <span className="px-2.5 py-0.5 rounded-lg text-xs bg-[var(--danger-soft)] text-[var(--danger)] font-semibold border border-[var(--danger-border)]">
                    {LEAK_NAMES[activeAnalyzed.leakTag] || activeAnalyzed.leakTag}
                  </span>
                )}
              </div>

              {/* Best move suggestion & PV */}
              {activeAnalyzed.bestMoveSan &&
                activeAnalyzed.classification !== 'best' &&
                activeAnalyzed.bestMoveSan !== activeAnalyzed.san && (
                <div data-testid="engine-best-card" className="p-3 rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)] space-y-1">
                  <div className="flex items-center gap-2 text-[var(--success)] font-semibold">
                    <Lightbulb className="w-4 h-4 shrink-0" />
                    <span>Engine Best: {activeAnalyzed.bestMoveSan}</span>
                  </div>
                  {activeAnalyzed.pv?.length > 0 && (
                    <div className="text-xs text-[var(--text-secondary)]">
                      Continuation: <span className="font-mono font-semibold text-[var(--text-primary)]">{activeAnalyzed.pv.slice(0, 5).join(' ')}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Plain language explanation from Groq */}
              {activeAnalyzed.explanation && (
                <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] leading-relaxed">
                  <div className="font-semibold text-xs text-[var(--accent)] mb-1 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" /> Coach's Diagnostic
                  </div>
                  {activeAnalyzed.explanation}
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-center text-[var(--text-muted)]">
              Select a move or use the arrow keys to review evaluations and mistakes.
            </div>
          )}

          {/* Dual Instructor Post-Game Commentary */}
          {analysis?.coachDebrief && (
            <div className="space-y-2">
              {analysis.coachDebrief.mentor && (
                <InstructorCard
                  type="mentor"
                  variant="inline"
                  title="The Mentor — Strategic Review"
                  quote={analysis.coachDebrief.mentor}
                />
              )}
              {analysis.coachDebrief.drill && (
                <InstructorCard
                  type="drill"
                  variant="inline"
                  title="The Drill Instructor — Tactical Assessment"
                  quote={analysis.coachDebrief.drill}
                />
              )}
            </div>
          )}

          {/* Critical Moments Jump List */}
          {criticalMoments.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                Critical Moments ({criticalMoments.length}):
              </span>
              <div className="flex gap-2 flex-wrap">
                {criticalMoments.map((cm) => (
                  <button
                    key={cm.stepIndex}
                    onClick={() => setCurrentStep(cm.stepIndex)}
                    className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-mono tabular-nums font-semibold border transition-colors ${
                      currentStep === cm.stepIndex
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : cm.classification === 'blunder'
                        ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] hover:opacity-90'
                        : 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)] hover:opacity-90'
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
