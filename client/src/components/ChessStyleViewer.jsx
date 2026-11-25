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

export default function ChessStyleViewer({ onSelectLesson }) {
  const toast = useToast();
  const [styleData, setStyleData] = useState(null);
  const [loading, setLoading] = useState(true);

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
      <div className="flex items-center justify-center p-16 text-slate-400 font-mono text-xs">
        <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mr-3" />
        <span>Synthesizing style tendencies from game history & tactical telemetry…</span>
      </div>
    );
  }

  if (!styleData) {
    return (
      <div className="p-8 text-center text-slate-400 font-mono text-xs">
        No style data available yet. Play a match to initialize your tendencies profile.
      </div>
    );
  }

  const { summary, openings, leaks, recommendations, commentary } = styleData;

  return (
    <div className="space-y-6 font-mono max-w-6xl mx-auto w-full">
      {/* ── Top Header / Archetype Overview Card ── */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-card space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <Compass className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Crucible Stylistic Fingerprint
                </span>
                <span data-testid="style-archetype-badge" className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  {summary.archetype}
                </span>
              </div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                My Chess Style & Tendencies
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchStyle}
            className="self-start sm:self-center px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Recalibrate</span>
          </button>
        </div>

        {/* Tendency Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5 pt-2">
          {/* Aggression Index */}
          <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-bold">
              <span className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-rose-500" />
                <span>Aggression</span>
              </span>
              <span data-testid="aggression-score" className="text-rose-500 font-mono font-black">{summary.aggressionScore}%</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-amber-500 to-rose-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${summary.aggressionScore}%` }}
              />
            </div>
            <span className="text-[10px] text-slate-400 block truncate">{summary.archetype}</span>
          </div>

          {/* Trading Index */}
          <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400 uppercase tracking-wider font-bold">
              <span className="flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-sky-500" />
                <span>Trade Tension</span>
              </span>
              <span data-testid="trade-score" className="text-sky-500 font-mono font-black">{summary.tradingScore}%</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-sky-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${summary.tradingScore}%` }}
              />
            </div>
            <span data-testid="trading-tendency" className="text-[10px] text-slate-400 block truncate">{summary.tradingTendency}</span>
          </div>

          {/* Time Management */}
          <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-500" />
              <span>Time Use</span>
            </span>
            <div data-testid="time-use-rating" className="text-base font-bold text-slate-900 dark:text-white pt-1 truncate">
              {summary.timeUseRating}
            </div>
            <span className="text-[10px] text-slate-400 block">Pacing Telemetry</span>
          </div>

          {/* Rating Baseline */}
          <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              <span>Active Rating</span>
            </span>
            <div className="text-base font-black text-slate-900 dark:text-white pt-1">
              {summary.rating}{' '}
              <span className="text-xs font-normal text-slate-400">({summary.totalGames} Games)</span>
            </div>
            <span className="text-[10px] text-emerald-500 font-bold block">
              Win Rate: {summary.winRate}%
            </span>
          </div>
        </div>
      </div>

      {/* ── Dual Instructor Debriefs (Mentor & Drill Instructor) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Mentor Card */}
        <div className="p-5 rounded-2xl border border-sky-500/30 bg-sky-500/5 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-bold text-xs uppercase tracking-wider">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>The Mentor // Strategic Observation</span>
          </div>
          <p data-testid="mentor-commentary" className="text-xs font-sans text-slate-700 dark:text-slate-200 leading-relaxed font-medium">
            "{commentary?.mentor || 'Observe your pawn breaks and keep tension on the board before rushing into trades.'}"
          </p>
        </div>

        {/* Drill Instructor Card */}
        <div className="p-5 rounded-2xl border border-rose-500/30 bg-rose-500/5 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-xs uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>The Drill Instructor // Operational Directive</span>
          </div>
          <p data-testid="drill-commentary" className="text-xs font-sans text-slate-700 dark:text-slate-200 leading-relaxed font-medium">
            "{commentary?.drillInstructor || 'Hanging pieces and reckless pawn moves are unforced blunders. Fix your board vision now!'}"
          </p>
        </div>
      </div>

      {/* ── Openings Analysis & Top Tactical Leaks ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Openings Breakdown (7 cols) */}
        <div className="lg:col-span-7 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2 text-slate-900 dark:text-white">
              <Compass className="w-4 h-4 text-amber-500" />
              <span>Opening Repertoire Tendencies</span>
            </h3>
            <span className="text-[10px] font-bold text-slate-400">Move 1 Patterns</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* White Weapons */}
            <div className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                As White ({openings.primaryWhiteWeapon})
              </span>
              {openings.white.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">No games recorded as White yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {openings.white.map((o, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[11px]">
                      <span className="font-bold">1. {o.move}</span>
                      <span className="text-slate-500">
                        {o.played}x ({o.winRatePct}% Win)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Black Responses */}
            <div className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                As Black ({openings.primaryBlackDefense})
              </span>
              {openings.black.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">No games recorded as Black yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {openings.black.map((b, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[11px]">
                      <span className="font-bold">{b.move}</span>
                      <span className="text-slate-500">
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
        <div className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <ShieldAlert className="w-4 h-4" />
              <span>Primary Tactical Leaks</span>
            </h3>
            <span className="text-[10px] font-bold text-rose-500">Top 3 Targets</span>
          </div>

          <div className="space-y-2.5">
            {leaks.top3.map((leak, idx) => (
              <div
                key={leak.key}
                className="p-3 rounded-xl border border-rose-500/20 bg-rose-500/5 space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">
                    #{idx + 1} {leak.label}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-500 font-mono">
                    {leak.count}x Detected
                  </span>
                </div>
                <p className="text-[11px] font-sans text-slate-600 dark:text-slate-300 leading-snug">
                  {leak.tip}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Recommended Study Path & Next 3 Lessons ── */}
      <div className="p-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-emerald-500" />
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Curated Study Path
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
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
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm flex flex-col justify-between space-y-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] uppercase tracking-wider font-bold text-emerald-500 px-1.5 py-0.5 rounded bg-emerald-500/10">
                    Step {idx + 1} // {les.moduleTitle}
                  </span>
                </div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  {les.title}
                </h4>
                <p className="text-[11px] font-sans text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {les.summary}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[9px] font-sans text-amber-600 dark:text-amber-400 font-medium truncate">
                  {les.recommendationReason}
                </span>
                {onSelectLesson && (
                  <button
                    type="button"
                    onClick={() => onSelectLesson(les.id)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-mono text-[10px] font-bold uppercase flex items-center gap-1 shrink-0 hover:bg-emerald-600 transition-colors"
                  >
                    <span>Train</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
