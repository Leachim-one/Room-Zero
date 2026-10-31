import React, { useState, useEffect } from 'react';
import api from '../api/axios';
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
} from 'lucide-react';

export const StatsPage = () => {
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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="font-mono text-sm text-slate-500 uppercase tracking-widest">
          Aggregating Cognitive Telemetry...
        </p>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center">
        <p className="text-rose-500 font-mono text-sm mb-4">{error || 'No statistics recorded yet.'}</p>
        <button
          onClick={fetchStats}
          className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-mono text-xs uppercase"
        >
          Retry
        </button>
      </div>
    );
  }

  const { crucibleMetrics, trackPerformance, csVelocity, checklistConsistency, recentActivity } = stats;

  const trackLabels = {
    cs: 'CS Engineering',
    maths: 'Mental Maths',
    french_spelling: 'French Spelling',
    french_writing: 'French Writing',
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fadeIn">
      {/* Header & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded">
              Crucible Performance Telemetry
            </span>
            <span className="text-xs font-mono text-slate-400">Day {crucibleMetrics.dayNumber}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Adaptive Analytics & Pressure Index</h1>
        </div>

        <button
          onClick={fetchStats}
          className="self-start sm:self-auto px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-xs flex items-center gap-2 transition-colors"
          title="Refresh statistics"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Top Crucible High-Level Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Pressure Index */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="font-mono text-xs uppercase tracking-wider">Pressure Index</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-slate-900 dark:text-slate-100">
            {crucibleMetrics.pressureIndex}
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-1">
            Track Levels ({crucibleMetrics.pressureIndex - csVelocity.dailyQuota}) + CS Quota ({csVelocity.dailyQuota})
          </div>
        </div>

        {/* Sessions Completed */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="font-mono text-xs uppercase tracking-wider">Total Drills</span>
            <Target className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-slate-900 dark:text-slate-100">
            {crucibleMetrics.totalSessionsCompleted}
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-1">
            Across Maths, Spelling & Writing
          </div>
        </div>

        {/* CS Topics Mastered */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="font-mono text-xs uppercase tracking-wider">CS Milestones</span>
            <Award className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-slate-900 dark:text-slate-100">
            {csVelocity.totalTopicsCompleted}
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-1">
            {csVelocity.totalProjectsCompleted} Projects | Quota: {csVelocity.dailyQuota}/day
          </div>
        </div>

        {/* Active Training Days */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="font-mono text-xs uppercase tracking-wider">Days Recorded</span>
            <Calendar className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-slate-900 dark:text-slate-100">
            {crucibleMetrics.totalDaysLogged}
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-1">
            {checklistConsistency.quotaMetDaysCount} Quotas Satisfied
          </div>
        </div>
      </div>

      {/* Track Performance Matrix */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-mono font-bold uppercase tracking-wider text-slate-400">
            Track Performance & Adaptation Velocity
          </h2>
          <span className="text-xs font-mono text-slate-400">Time Pressure % = 100 / Time Scale</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {trackPerformance.map((tp) => (
            <div
              key={tp.track}
              className={`p-5 rounded-2xl border bg-white dark:bg-slate-900 transition-all ${
                tp.isUnlocked
                  ? 'border-slate-200 dark:border-slate-800 shadow-sm'
                  : 'border-slate-200/50 dark:border-slate-800/40 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  {trackLabels[tp.track] || tp.track}
                </span>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    tp.isUnlocked
                      ? 'bg-emerald-500/10 text-emerald-500'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  {tp.isUnlocked ? `Level ${tp.level}` : 'Locked'}
                </span>
              </div>

              {/* Pressure & Time Scale */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono text-xs">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Pressure</div>
                  <div className="font-bold text-amber-500">{tp.timePressurePct}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Time Scale</div>
                  <div className="font-bold text-slate-700 dark:text-slate-300">{tp.timeScale}x</div>
                </div>
              </div>

              {/* Accuracy & Drills Count */}
              <div className="grid grid-cols-2 gap-2 pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 font-mono text-xs">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Avg Accuracy</div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">{tp.avgAccuracyPct}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Sessions</div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">{tp.totalAttempts}</div>
                </div>
              </div>

              {/* Outcome Badges Pill Distribution */}
              {tp.totalAttempts > 0 && (
                <div className="flex items-center gap-1.5 pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 text-[10px] font-mono">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500" title="Promoted Up">
                    ▲ {tp.outcomes.up}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500" title="Hold Tight">
                    ■ {tp.outcomes.holdTight}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500" title="Hold Steady">
                    ● {tp.outcomes.hold}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500" title="Down">
                    ▼ {tp.outcomes.down}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Daily Habits & Checklist Consistency */}
      <div className="space-y-4">
        <h2 className="text-sm font-mono font-bold uppercase tracking-wider text-slate-400">
          Checklist Habits & Daily Consistency
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Bodyweight Training */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-500 flex items-center justify-center">
                <Dumbbell className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-sm">Bodyweight Training</div>
                <div className="text-xs font-mono text-slate-400">Unlocked Day 1</div>
              </div>
            </div>
            <div className="text-right font-mono">
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {checklistConsistency.habits.bodyweight.completionRatePct}%
              </div>
              <div className="text-[10px] text-slate-400">
                {checklistConsistency.habits.bodyweight.completedCount} days
              </div>
            </div>
          </div>

          {/* Chess Strategy */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-sm">Chess Strategy</div>
                <div className="text-xs font-mono text-slate-400">Unlocked Day 8</div>
              </div>
            </div>
            <div className="text-right font-mono">
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {checklistConsistency.habits.chess.completionRatePct}%
              </div>
              <div className="text-[10px] text-slate-400">
                {checklistConsistency.habits.chess.completedCount} days
              </div>
            </div>
          </div>

          {/* Biology & Physiology */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <Dna className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-sm">Biology & Physiology</div>
                <div className="text-xs font-mono text-slate-400">Unlocked Day 15</div>
              </div>
            </div>
            <div className="text-right font-mono">
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {checklistConsistency.habits.biology.completionRatePct}%
              </div>
              <div className="text-[10px] text-slate-400">
                {checklistConsistency.habits.biology.completedCount} days
              </div>
            </div>
          </div>
        </div>

        {/* 14-Day Habit Consistency Grid */}
        {checklistConsistency.recentDays?.length > 0 && (
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
            <div className="font-mono text-xs uppercase text-slate-400 mb-3">
              14-Day Consistency Trail
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-7 lg:grid-cols-14 gap-2">
              {checklistConsistency.recentDays.map((day) => (
                <div
                  key={day.date}
                  className="p-2 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-800/40 text-center font-mono space-y-1"
                >
                  <div className="text-[10px] text-slate-400 truncate">{day.date.slice(5)}</div>
                  <div className="flex justify-center gap-1 py-1">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        day.checklist.bodyweight ? 'bg-orange-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      title="Bodyweight"
                    />
                    <span
                      className={`w-2 h-2 rounded-full ${
                        day.checklist.chess ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      title="Chess"
                    />
                    <span
                      className={`w-2 h-2 rounded-full ${
                        day.checklist.biology ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      title="Biology"
                    />
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {day.csQuotaMet ? '✓ Quota' : '-'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Recent Drill & Writing Attempts Log */}
      <div className="space-y-4">
        <h2 className="text-sm font-mono font-bold uppercase tracking-wider text-slate-400">
          Recent Training Attempts
        </h2>

        {recentActivity.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 font-mono text-xs">
            No completed sessions recorded yet. Launch your drills or writing sessions to generate history.
          </div>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                    <th className="py-3 px-4 uppercase">Track</th>
                    <th className="py-3 px-4 uppercase">Level</th>
                    <th className="py-3 px-4 uppercase">Accuracy</th>
                    <th className="py-3 px-4 uppercase">Outcome</th>
                    <th className="py-3 px-4 uppercase">Duration</th>
                    <th className="py-3 px-4 uppercase">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {recentActivity.map((attempt) => (
                    <tr key={attempt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                        {trackLabels[attempt.track] || attempt.track}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                        L{attempt.level} {attempt.newLevel && attempt.newLevel !== attempt.level ? `→ L${attempt.newLevel}` : ''}
                      </td>
                      <td className="py-3 px-4 font-bold">
                        <span
                          className={
                            attempt.accuracyPct >= 90
                              ? 'text-emerald-500'
                              : attempt.accuracyPct >= 80
                              ? 'text-blue-500'
                              : attempt.accuracyPct >= 55
                              ? 'text-amber-500'
                              : 'text-rose-500'
                          }
                        >
                          {attempt.accuracyPct}%
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            attempt.outcome === 'up'
                              ? 'bg-emerald-500/10 text-emerald-500'
                              : attempt.outcome === 'hold-tight'
                              ? 'bg-blue-500/10 text-blue-500'
                              : attempt.outcome === 'down'
                              ? 'bg-rose-500/10 text-rose-500'
                              : 'bg-amber-500/10 text-amber-500'
                          }`}
                        >
                          {attempt.outcome}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {attempt.durationSeconds}s
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        {new Date(attempt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
