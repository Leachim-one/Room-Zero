import React, { useState, useEffect, useCallback } from 'react';
import {
  Compass,
  Swords,
  ShieldAlert,
  Clock,
  BookOpen,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Award,
  Zap,
  Target,
  UserCheck,
  RefreshCw,
  Flame,
} from 'lucide-react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { BottomSheet } from './ui';

export default function ChessStyleViewer({ onSelectLesson }) {
  const toast = useToast();
  const [styleData, setStyleData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recalibrateOpen, setRecalibrateOpen] = useState(false);

  const fetchStyle = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/chess/style');
      setStyleData(res.data.data);
    } catch (err) {
      toast.error('Failed to analyze chess style tendencies');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchStyle();
  }, [fetchStyle]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16 text-[var(--text-muted)] text-sm">
        <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mr-3" />
        <span>Synthesizing style tendencies from game history & tactical telemetry…</span>
      </div>
    );
  }

  if (!styleData) {
    return (
      <div className="p-8 text-center text-[var(--text-muted)] text-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        No style data available yet. Play a match to initialize your tendencies profile.
      </div>
    );
  }

  const { summary, openings, leaks, recommendations, commentary } = styleData;

  return (
    <div className="space-y-6 max-w-6xl mx-auto w-full">
      {/* Top Header / Archetype Overview Card */}
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <Compass className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Stylistic Profile
                </span>
                <span data-testid="style-archetype-badge" className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                  {summary.archetype}
                </span>
              </div>
              <h2 className="text-xl font-bold text-[var(--text-primary)] font-display mt-0.5">
                Crucible Stylistic Fingerprint
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-testid="style-recalibrate-btn"
            onClick={() => setRecalibrateOpen(true)}
            className="self-start sm:self-center min-h-[48px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-xs font-semibold flex items-center gap-2 text-[var(--text-primary)] transition-colors shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Recalibrate</span>
          </button>
        </div>

        {/* Tendency Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5 pt-1">
          {/* Aggression Index */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-semibold">
              <span className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[var(--danger)] shrink-0" />
                <span>Aggression</span>
              </span>
              <span data-testid="aggression-score" className="text-[var(--danger)] font-mono tabular-nums font-bold">{summary.aggressionScore}%</span>
            </div>
            <div className="w-full bg-[var(--bg-inset)] h-2 rounded-full overflow-hidden">
              <div
                className="bg-[var(--danger)] h-full rounded-full transition-all duration-500"
                style={{ width: `${summary.aggressionScore}%` }}
              />
            </div>
            <span className="text-xs text-[var(--text-muted)] block break-words leading-snug">{summary.archetype}</span>
          </div>

          {/* Trading Index */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-semibold">
              <span className="flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-[var(--info)] shrink-0" />
                <span>Trade Tension</span>
              </span>
              <span data-testid="trade-score" className="text-[var(--info)] font-mono tabular-nums font-bold">{summary.tradingScore}%</span>
            </div>
            <div className="w-full bg-[var(--bg-inset)] h-2 rounded-full overflow-hidden">
              <div
                className="bg-[var(--info)] h-full rounded-full transition-all duration-500"
                style={{ width: `${summary.tradingScore}%` }}
              />
            </div>
            <span data-testid="trading-tendency" className="text-xs text-[var(--text-muted)] block break-words leading-snug">{summary.tradingTendency}</span>
          </div>

          {/* Time Management */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5">
            <span className="text-xs text-[var(--text-secondary)] font-semibold flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[var(--success)] shrink-0" />
              <span>Time Use</span>
            </span>
            <div data-testid="time-use-rating" className="text-base font-bold text-[var(--text-primary)] pt-0.5 break-words leading-snug">
              {summary.timeUseRating}
            </div>
            <span className="text-xs text-[var(--text-muted)] block">Pacing Telemetry</span>
          </div>

          {/* Rating Baseline */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5">
            <span className="text-xs text-[var(--text-secondary)] font-semibold flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Active Rating</span>
            </span>
            <div className="text-base font-bold tabular-nums text-[var(--text-primary)] pt-0.5">
              {summary.rating}{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">({summary.totalGames} Games)</span>
            </div>
            <span className="text-xs text-[var(--success)] font-semibold block tabular-nums">
              Win Rate: {summary.winRate}%
            </span>
          </div>
        </div>
      </div>

      {/* Dual Instructor Debriefs (Mentor & Drill Instructor) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Mentor Card */}
        <div className="p-5 rounded-2xl border border-[var(--border-subtle)] border-l-4 border-l-[var(--info)] bg-[var(--bg-surface)] space-y-2">
          <div className="flex items-center gap-2 text-[var(--info)] font-semibold text-xs">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>The Mentor — Strategic Observation</span>
          </div>
          <p data-testid="mentor-commentary" className="text-sm text-[var(--text-primary)] leading-relaxed">
            "{commentary?.mentor || 'Observe your pawn breaks and keep tension on the board before rushing into trades.'}"
          </p>
        </div>

        {/* Drill Instructor Card */}
        <div className="p-5 rounded-2xl border border-[var(--border-subtle)] border-l-4 border-l-[var(--danger)] bg-[var(--bg-surface)] space-y-2">
          <div className="flex items-center gap-2 text-[var(--danger)] font-semibold text-xs">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>The Drill Instructor — Operational Directive</span>
          </div>
          <p data-testid="drill-commentary" className="text-sm text-[var(--text-primary)] leading-relaxed">
            "{commentary?.drillInstructor || 'Hanging pieces and reckless pawn moves are unforced blunders. Fix your board vision now!'}"
          </p>
        </div>
      </div>

      {/* Openings Analysis & Top Tactical Leaks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Openings Breakdown (7 cols) */}
        <div className="lg:col-span-7 p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)] font-display">
              <Compass className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Opening Repertoire Tendencies</span>
            </h3>
            <span className="text-xs font-medium text-[var(--text-muted)]">Move 1 Patterns</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* White Weapons */}
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                As White ({openings.primaryWhiteWeapon})
              </span>
              {openings.white.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] italic">No games recorded as White yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {openings.white.map((o, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-mono font-semibold text-[var(--text-primary)]">1. {o.move}</span>
                      <span className="text-[var(--text-muted)]">
                        {o.played}x ({o.winRatePct}% Win)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Black Responses */}
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                As Black ({openings.primaryBlackDefense})
              </span>
              {openings.black.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] italic">No games recorded as Black yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {openings.black.map((b, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-mono font-semibold text-[var(--text-primary)]">{b.move}</span>
                      <span className="text-[var(--text-muted)]">
                        {b.played}x ({b.winRatePct}% Win)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Top Tactical Leaks (5 cols) */}
        <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--danger)] font-display">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Primary Tactical Leaks</span>
            </h3>
            <span className="text-xs font-medium text-[var(--danger)]">Top 3 Targets</span>
          </div>

          <div className="space-y-2.5">
            {leaks.top3.map((leak, idx) => (
              <div
                key={leak.key}
                className="p-3.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    #{idx + 1} {leak.label}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] text-[var(--danger)] border border-[var(--danger-border)] font-mono tabular-nums shrink-0">
                    {leak.count}x Detected
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {leak.tip}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recommended Study Path & Next 3 Lessons */}
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[var(--success)] shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)] font-display">
                Curated Study Path
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {recommendations.studyPathTitle}
              </p>
            </div>
          </div>
        </div>

        {/* 3 Recommended Lesson Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
          {recommendations.next3Lessons.map((les, idx) => (
            <div
              key={les.id}
              className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--success)] px-2 py-0.5 rounded-lg bg-[var(--success-soft)] border border-[var(--success-border)]">
                    Step {idx + 1} · {les.moduleTitle}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                  {les.title}
                </h4>
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                  {les.summary}
                </p>
              </div>

              <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-muted)] font-medium truncate">
                  {les.recommendationReason}
                </span>
                {onSelectLesson && (
                  <button
                    type="button"
                    onClick={() => onSelectLesson(les.id)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <span>Train</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <BottomSheet
        open={recalibrateOpen}
        onClose={() => setRecalibrateOpen(false)}
        title="Recalibrate Stylistic Fingerprint"
        subtitle="Re-evaluates your aggression, trading tension, and pacing telemetry from recent games. Your chess and puzzle ratings never change."
      >
        <div className="space-y-3 pb-2">
          <button
            type="button"
            data-testid="style-recalibrate-confirm-btn"
            onClick={() => {
              setRecalibrateOpen(false);
              fetchStyle();
            }}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold"
          >
            Recalculate Tendencies Now
          </button>
          <button
            type="button"
            onClick={() => setRecalibrateOpen(false)}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-sm font-semibold text-[var(--text-primary)]"
          >
            Cancel
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
