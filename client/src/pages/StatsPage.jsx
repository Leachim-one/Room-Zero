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
  Languages,
  Mic,
  Volume2,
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

  const {
    crucibleMetrics,
    trackPerformance,
    csVelocity,
    checklistConsistency,
    recentActivity,
    languages,
    bodyweight,
    chess,
  } = stats;

  const trackLabels = {
    cs: 'CS Engineering',
    maths: 'Mental Maths',
    french_spelling: 'French Spelling',
    french_writing: 'French Writing',
    igbo_drill: 'Igbo Crucible Drill',
    igbo_shadowing: 'Igbo Shadowing',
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

      {/* Language Lab // French Orthography & Igbo Speaking Telemetry */}
      {languages && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* French Orthography Error Patterns */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2">
                <Languages className="w-4 h-4 text-sky-500" />
                <span>French Orthographic Diagnostics</span>
              </h2>
              <span className="text-xs text-slate-400">
                Total Errors: {languages.french?.totalErrors || 0}
              </span>
            </div>

            <p className="text-xs text-slate-500">
              Granular classification of errors recorded across French spelling and written compositions.
            </p>

            <div className="space-y-3 pt-2 text-xs">
              {[
                {
                  key: 'accents',
                  label: 'Accents (é, è, ê, à, ç, etc.)',
                  count: languages.french?.errorPatterns?.accents || 0,
                  color: 'bg-sky-500',
                },
                {
                  key: 'double_letter',
                  label: 'Double Consonants (pp, ll, mm, etc.)',
                  count: languages.french?.errorPatterns?.double_letter || 0,
                  color: 'bg-indigo-500',
                },
                {
                  key: 'silent_letter',
                  label: 'Silent Final Letters (t, s, d, p)',
                  count: languages.french?.errorPatterns?.silent_letter || 0,
                  color: 'bg-purple-500',
                },
                {
                  key: 'agreement',
                  label: 'Grammatical Agreement (e, s, es)',
                  count: languages.french?.errorPatterns?.agreement || 0,
                  color: 'bg-amber-500',
                },
                {
                  key: 'verb_forms',
                  label: 'Verb Conjugations & Endings',
                  count: languages.french?.errorPatterns?.verb_forms || 0,
                  color: 'bg-emerald-500',
                },
                {
                  key: 'spelling',
                  label: 'General Spelling & Typos',
                  count: languages.french?.errorPatterns?.spelling || 0,
                  color: 'bg-rose-500',
                },
              ].map((pattern) => {
                const total = Math.max(1, languages.french?.totalErrors || 1);
                const pct = Math.round((pattern.count / total) * 100);
                return (
                  <div key={pattern.key} className="space-y-1">
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span>{pattern.label}</span>
                      <span className="font-bold font-mono">
                        {pattern.count} ({languages.french?.totalErrors ? `${pct}%` : '0%'})
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${pattern.color} transition-all duration-500`}
                        style={{ width: `${languages.french?.totalErrors ? pct : 0}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Igbo Speaking & Tone Telemetry */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2">
                <Mic className="w-4 h-4 text-emerald-500" />
                <span>Asụsụ Ịgbò // Oral Fluency & Tones</span>
              </h2>
              <span className="text-xs text-emerald-500 font-bold">SM-2 Spaced</span>
            </div>

            <p className="text-xs text-slate-500">
              Telemetry from browser audio recording, pitch comparison against native references, and self-evaluations.
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 text-xs">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  Total Spoken Time
                </span>
                <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                  {languages.igbo?.minutesSpoken || 0}m
                </span>
                <span className="text-[10px] text-emerald-500">Audio Recorded</span>
              </div>

              <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 text-xs">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  Phrases Mastered
                </span>
                <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                  {languages.igbo?.phrasesMastered || 0}
                </span>
                <span className="text-[10px] text-slate-400">Rating ≥ 4 across repetitions</span>
              </div>

              <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 text-xs">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  Speaking Streak
                </span>
                <span className="text-2xl font-black text-amber-500 mt-1 block flex items-center gap-1">
                  <Flame className="w-5 h-5 fill-current" />
                  <span>{languages.igbo?.streak || 0} Days</span>
                </span>
                <span className="text-[10px] text-slate-400">Continuous Practice</span>
              </div>

              <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 text-xs">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  SM-2 Queue
                </span>
                <span className="text-2xl font-black text-sky-500 mt-1 block">
                  {languages.igbo?.itemsDueForReview || 0}
                </span>
                <span className="text-[10px] text-slate-400">Items Due for Review</span>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-bold text-emerald-600 dark:text-emerald-400 block mb-0.5">
                Tone Integrity Principle:
              </span>
              <span>
                Igbo tones (Á, À, Ā) dictate meaning. Missing accents are tolerated in early typing drills, but native audio shadowing is the crucible standard for spoken pitch.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Chess Lab // Stockfish Crucible & Elo Progression */}
      {chess?.profile && (
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2">
              <Crown className="w-4 h-4 text-emerald-500" />
              <span>Chess Lab // Stockfish Crucible & Elo Progression</span>
            </h2>
            <span className="text-xs text-emerald-500 font-bold">
              Streak: {chess.profile.currentStreak || 0} Wins
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Current Elo
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {chess.profile.rating || 1200}
              </span>
              <span className="text-[10px] text-slate-400">Peak: {chess.profile.bestRating || 1200}</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Games Played
              </span>
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 block">
                {chess.profile.gamesPlayed || 0}
              </span>
              <span className="text-[10px] text-slate-400">Recorded Games</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Win Rate
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {chess.profile.winRate || 0}%
              </span>
              <span className="text-[10px] text-slate-400">
                W{chess.profile.wins} / L{chess.profile.losses} / D{chess.profile.draws}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Habit Discipline
              </span>
              <span className="text-2xl font-black text-emerald-500 mt-1 block">
                {checklistConsistency?.habits?.chess?.completionRatePct || 0}%
              </span>
              <span className="text-[10px] text-slate-400">Past 30 Days</span>
            </div>
          </div>
        </div>
      )}

      {/* Body Forge // Calisthenic Overload & PRs */}
      {bodyweight && (
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-orange-500" />
              <span>Body Forge // Zero Equipment Calisthenic Overload</span>
            </h2>
            <span className="text-xs text-orange-500 font-bold">
              Streak: {bodyweight.streak || 0} Days
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Total Sessions
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {bodyweight.totalSessionsCompleted || 0}
              </span>
              <span className="text-[10px] text-slate-400">Logged Workouts</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Total Reps Accumulated
              </span>
              <span className="text-2xl font-black text-orange-600 dark:text-orange-400 mt-1 block">
                {bodyweight.totalRepsAllTime || 0}
              </span>
              <span className="text-[10px] text-orange-500 font-bold">Bodyweight Load</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Active PRs
              </span>
              <span className="text-2xl font-black text-emerald-500 mt-1 block">
                {bodyweight.personalRecords?.length || 0}
              </span>
              <span className="text-[10px] text-emerald-500">Personal Bests</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Weekly Discipline
              </span>
              <span className="text-2xl font-black text-sky-500 mt-1 block">
                {checklistConsistency?.habits?.bodyweight?.completionRatePct || 0}%
              </span>
              <span className="text-[10px] text-slate-400">Past 30 Days</span>
            </div>
          </div>

          {/* Personal Records Badges */}
          {bodyweight.personalRecords?.length > 0 && (
            <div className="pt-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2 font-mono">
                Recent Calisthenic Bests (PRs):
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {bodyweight.personalRecords.map((pr) => (
                  <div
                    key={pr._id}
                    className="px-3 py-1.5 rounded-lg border border-orange-500/30 bg-orange-500/10 text-xs flex items-center gap-2"
                  >
                    <Award className="w-3.5 h-3.5 text-orange-500" />
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {pr.exerciseName}:
                    </span>
                    <span className="font-black text-orange-600 dark:text-orange-400 font-mono">
                      {pr.value} {pr.metricType === 'reps' ? 'reps' : 'sec'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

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
