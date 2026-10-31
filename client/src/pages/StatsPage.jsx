import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  Activity,
  Flame,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Target,
  Clock,
  CheckCircle2,
  Calendar,
  Zap,
  BarChart3,
  Dumbbell,
  Crown,
  Dna,
  ArrowRight,
  RefreshCw,
  Award,
  Layers,
  Gauge,
} from 'lucide-react';
import { StatsSkeleton } from '../components/Skeleton';
import { ErrorState } from '../components/EmptyState';
import PressureGauge from '../components/PressureGauge';
import CountUp from '../components/CountUp';

export const StatsPage = () => {
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/stats');
      setStats(res.data.data);
    } catch (err) {
      setError(err.message || 'Failed to load trainee telemetry');
      toast.error('Could not refresh stats telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleRefresh = async () => {
    await fetchStats();
    toast.success('Telemetry data refreshed.');
  };

  if (loading && !stats) {
    return <StatsSkeleton />;
  }

  if (error || !stats) {
    return <ErrorState error={error} onRetry={fetchStats} />;
  }

  const { crucibleMetrics, trackPerformance, csVelocity, checklistConsistency, recentActivity } = stats;

  const trackLabels = {
    cs: 'CS Engineering',
    maths: 'Mental Maths',
    french_spelling: 'French Spelling',
    french_writing: 'French Writing',
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in font-mono">
      {/* Header & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-[10px] uppercase tracking-widest font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded">
              Crucible Performance Telemetry
            </span>
            <span className="text-xs text-slate-400">Day {crucibleMetrics.dayNumber}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Adaptive Analytics & Pressure Index
          </h1>
        </div>

        <button
          onClick={handleRefresh}
          className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-center gap-2 transition-colors active:scale-95"
          title="Refresh statistics"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Featured Pressure Gauge Banner */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-2 text-xs uppercase tracking-wider text-slate-500 font-bold">
              <Gauge className="w-4 h-4 text-sky-500" />
              <span>Cognitive Pressure Equation</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Pressure Index = Σ(Track Levels) + CS Daily Quota
            </h2>
            <p className="text-xs text-slate-500 max-w-lg font-sans leading-relaxed">
              Real-time tension score measuring how aggressively the crucible is testing your mental speed and accuracy.
            </p>
          </div>

          <PressureGauge
            value={crucibleMetrics.pressureIndex}
            max={25}
            label="Crucible Pressure"
            sublabel="Adaptive Cognitive Load"
            size={180}
          />
        </div>
      </div>

      {/* Top Crucible High-Level Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Pressure Index */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card transition-all hover:-translate-y-0.5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider">Pressure Index</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
            <CountUp to={crucibleMetrics.pressureIndex} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Track Levels ({crucibleMetrics.pressureIndex - csVelocity.dailyQuota}) + CS Quota ({csVelocity.dailyQuota})
          </div>
        </div>

        {/* Sessions Completed */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card transition-all hover:-translate-y-0.5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider">Total Drills</span>
            <Target className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
            <CountUp to={crucibleMetrics.totalSessionsCompleted} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Across Maths, Spelling & Writing
          </div>
        </div>

        {/* CS Topics Mastered */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card transition-all hover:-translate-y-0.5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider">CS Milestones</span>
            <Award className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
            <CountUp to={csVelocity.totalTopicsCompleted} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {csVelocity.totalProjectsCompleted} Projects | Quota: {csVelocity.dailyQuota}/day
          </div>
        </div>

        {/* Active Training Days */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card transition-all hover:-translate-y-0.5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider">Active Days</span>
            <Calendar className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
            <CountUp to={crucibleMetrics.totalDaysLogged} />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {crucibleMetrics.activeTracksCount} Active Crucible Tracks
          </div>
        </div>
      </div>

      {/* Track Performance Matrix */}
      <div className="space-y-4">
        <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-500" />
          <span>Track Adaptation & Time Pressure Matrix</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {trackPerformance.map((track) => (
            <div
              key={track.track}
              className={`p-5 rounded-2xl border transition-all hover:-translate-y-0.5 ${
                track.isUnlocked
                  ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card'
                  : 'border-slate-200/50 dark:border-slate-800/40 bg-slate-50/50 dark:bg-slate-950/20 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {trackLabels[track.track] || track.track}
                </span>
                <span
                  className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                    track.isUnlocked
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {track.isUnlocked ? `Lvl ${track.level}` : 'Locked'}
                </span>
              </div>

              {track.isUnlocked ? (
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between text-slate-500">
                    <span>Time Scale:</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {track.timeScale.toFixed(2)}x
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-500">
                    <span>Pressure:</span>
                    <span className="font-bold text-sky-500">
                      <CountUp to={track.timePressurePct} decimals={1} suffix="%" />
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-500">
                    <span>Avg Accuracy:</span>
                    <span
                      className={`font-bold ${
                        track.avgAccuracyPct >= 80 ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    >
                      <CountUp to={track.avgAccuracyPct} suffix="%" />
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-500">
                    <span>Total Attempts:</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {track.totalAttempts}
                    </span>
                  </div>

                  {track.outcomes && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="text-emerald-500">↑{track.outcomes.up || 0}</span>
                      <span className="text-sky-500">⇥{track.outcomes.holdTight || 0}</span>
                      <span className="text-amber-500">→{track.outcomes.hold || 0}</span>
                      <span className="text-rose-500">↓{track.outcomes.down || 0}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic py-4">
                  Unlocks according to White Room crucible schedule.
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 14-Day Habit Consistency Trail */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>Habit Discipline Consistency (Past 14 Days)</span>
          </h2>
          <span className="text-xs text-slate-400">Daily Execution</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-7 lg:grid-cols-14 gap-2">
          {checklistConsistency.map((day) => {
            const hasActivity = day.bodyweight || day.chess || day.biology;
            return (
              <div
                key={day.date}
                className={`p-2.5 rounded-xl border text-center transition-all ${
                  day.isClosed
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : hasActivity
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20'
                }`}
              >
                <div className="text-[10px] text-slate-400 uppercase font-bold mb-1">
                  {day.date.slice(5)}
                </div>
                <div className="flex justify-center gap-1 my-1">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      day.bodyweight ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    title="Bodyweight"
                  />
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      day.chess ? 'bg-sky-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    title="Chess"
                  />
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      day.biology ? 'bg-purple-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    title="Biology"
                  />
                </div>
                <span
                  className={`text-[9px] block uppercase font-bold ${
                    day.isClosed ? 'text-emerald-500' : 'text-slate-400'
                  }`}
                >
                  {day.isClosed ? 'Closed' : 'Open'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Training Attempts Ledger */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
        <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-400" />
          <span>Chronological Training Ledger</span>
        </h2>

        {recentActivity.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-4">No drills recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60 overflow-x-auto text-xs">
            {recentActivity.map((act) => (
              <div key={act.id} className="py-3 flex items-center justify-between gap-4 font-mono">
                <div className="flex items-center gap-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                      act.outcome === 'up'
                        ? 'bg-emerald-500/10 text-emerald-500'
                        : act.outcome === 'down'
                        ? 'bg-rose-500/10 text-rose-500'
                        : 'bg-amber-500/10 text-amber-500'
                    }`}
                  >
                    {act.outcome}
                  </span>
                  <div>
                    <span className="font-bold text-slate-900 dark:text-slate-100 block">
                      {trackLabels[act.track] || act.track} // Lvl {act.level}
                    </span>
                    <span className="text-[10px] text-slate-400 font-sans">
                      {new Date(act.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-6">
                  <div className="text-right">
                    <span className="text-slate-400 block text-[10px]">Accuracy</span>
                    <span
                      className={`font-bold ${
                        act.accuracy >= 0.9 ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    >
                      {Math.round(act.accuracy * 100)}%
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-slate-400 block text-[10px]">Avg Pace</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {act.avgSeconds.toFixed(1)}s
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default StatsPage;
