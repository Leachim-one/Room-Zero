import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { getFeatureIdForStatsTrack } from '../config/featureRegistry';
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
import TimePressureChip from '../components/TimePressureChip';
import CountUp from '../components/CountUp';
import { ErrorBoundary } from '../components/ErrorBoundary';

export const StatsPage = () => {
  const toast = useToast();
  const { effectiveDisabledFeatureIds, isFeatureEnabled } = useFeatureToggles();
  const togglesSig = (effectiveDisabledFeatureIds || []).join(',');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStats = async () => {
    setLoading(true);
    setError(null);
    try {
      if (typeof window !== 'undefined' && window.sessionStorage?.getItem('TEST_SIMULATE_STATS_ERROR') === 'true') {
        throw new Error('Crucible telemetry cluster simulated failure.');
      }
      const res = await api.get('/stats');
      setStats(res?.data?.data || {});
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to load trainee telemetry';
      setError(msg);
      toast.error('Could not refresh stats telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [togglesSig]);

  const handleRefresh = async () => {
    await fetchStats();
    toast.success('Telemetry data refreshed.');
  };

  if (loading && !stats) {
    return <StatsSkeleton />;
  }

  if (error || !stats) {
    return (
      <ErrorState
        title="Crucible Telemetry Offline"
        error={error || 'Unable to retrieve performance data.'}
        onRetry={fetchStats}
      />
    );
  }

  const {
    crucibleMetrics = {},
    trackPerformance = [],
    csVelocity = {},
    checklistConsistency = {},
    recentActivity = [],
    languages = {},
    bodyweight = {},
    chess = {},
  } = stats || {};

  const trackLabels = {
    cs: 'CS Engineering',
    maths: 'Mental Maths',
    french_spelling: 'French Spelling',
    french_writing: 'French Writing',
    english_spelling: 'English Spelling',
    igbo_drill: 'Igbo Crucible Drill',
    igbo_shadowing: 'Igbo Shadowing',
  };

  const safeDayNumber = Math.max(1, Number(crucibleMetrics?.dayNumber) || 1);
  const safePressureIndex = Number(crucibleMetrics?.pressureIndex) || 0;
  const safeDailyQuota = Number(csVelocity?.dailyQuota) || 2;
  const safeTracksLevelsTotal = Math.max(0, safePressureIndex - safeDailyQuota);

  const visibleTrackPerformance = (trackPerformance || []).filter((track) => {
    const featId = getFeatureIdForStatsTrack(track.track);
    return !featId || isFeatureEnabled(featId);
  });
  const showFrenchOrthography =
    (isFeatureEnabled('languages.french') || isFeatureEnabled('languages.write')) &&
    Boolean(languages?.french);
  const showIgboStats = isFeatureEnabled('languages.igbo') && Boolean(languages?.igbo);
  const showChessStats = isFeatureEnabled('chess') && Boolean(chess);
  const showBodyweightStats = isFeatureEnabled('bodyweight') && Boolean(bodyweight);

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in font-mono">
      {/* Header & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-[10px] uppercase tracking-widest font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded">
              Crucible Performance Telemetry
            </span>
            <span className="text-xs text-slate-400">Day {safeDayNumber}</span>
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
      <ErrorBoundary variant="section" title="Cognitive Pressure Gauge">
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
              value={safePressureIndex}
              max={25}
              label="Crucible Pressure"
              sublabel="Adaptive Cognitive Load"
              size={180}
            />
          </div>
        </div>
      </ErrorBoundary>

      {/* Top Crucible High-Level Metrics */}
      <ErrorBoundary variant="section" title="High-Level Metrics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Pressure Index */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card transition-all hover:-translate-y-0.5">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs uppercase tracking-wider">Pressure Index</span>
              <Flame className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
              <CountUp to={safePressureIndex} />
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Track Levels ({safeTracksLevelsTotal}) + CS Quota ({safeDailyQuota})
            </div>
          </div>

          {/* Sessions Completed */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card transition-all hover:-translate-y-0.5">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs uppercase tracking-wider">Total Drills</span>
              <Target className="w-4 h-4 text-sky-500" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
              <CountUp to={Number(crucibleMetrics?.totalSessionsCompleted) || 0} />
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
              <CountUp to={Number(csVelocity?.totalTopicsCompleted) || 0} />
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {Number(csVelocity?.totalProjectsCompleted) || 0} Projects | Quota: {safeDailyQuota}/day
            </div>
          </div>

          {/* Active Training Days */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card transition-all hover:-translate-y-0.5">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs uppercase tracking-wider">Active Days</span>
              <Calendar className="w-4 h-4 text-purple-500" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
              <CountUp to={Number(crucibleMetrics?.totalDaysLogged) || 0} />
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {Number(crucibleMetrics?.activeTracksCount) || 0} Active Crucible Tracks
            </div>
          </div>
        </div>
      </ErrorBoundary>

      {/* Track Performance Matrix */}
      <ErrorBoundary variant="section" title="Track Adaptation Matrix">
        <div className="space-y-4">
          <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2 text-slate-900 dark:text-white">
            <Zap className="w-4 h-4 text-amber-500" />
            <span>Track Adaptation & Time Pressure Matrix</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {visibleTrackPerformance.map((track) => {
              const timeScaleNum = Number(track.timeScale ?? 1.0);
              const pressurePct = Number(track.timePressurePct ?? 0);
              const accuracyPct = Number(track.avgAccuracyPct ?? 0);
              const attemptsCount = Number(track.totalAttempts ?? 0);
              const outcomes = track.outcomes || { up: 0, holdTight: 0, down: 0, hold: 0 };

              return (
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
                      {track.isUnlocked ? `Lvl ${track.level || 1}` : 'Locked'}
                    </span>
                  </div>

                  {track.isUnlocked ? (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between text-slate-500">
                        <span>Time Scale:</span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                          {timeScaleNum.toFixed(2)}x
                        </span>
                      </div>

                      <TimePressureChip
                        pressurePct={pressurePct}
                        variant="card"
                        testId={`stats-pressure-chip-${track.track}`}
                      />

                      <div className="flex items-center justify-between text-slate-500">
                        <span>Avg Accuracy:</span>
                        <span
                          className={`font-bold font-mono ${
                            accuracyPct >= 80 ? 'text-emerald-500' : 'text-amber-500'
                          }`}
                        >
                          <CountUp to={accuracyPct} suffix="%" />
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-slate-500">
                        <span>Total Attempts:</span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                          {attemptsCount}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                        <span className="text-emerald-500" title="Promoted">↑{outcomes.up || 0}</span>
                        <span className="text-sky-500" title="Held tight">⇥{outcomes.holdTight || 0}</span>
                        <span className="text-amber-500" title="Held steady">→{outcomes.hold || 0}</span>
                        <span className="text-rose-500" title="Demoted">↓{outcomes.down || 0}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic py-4">
                      Unlocks according to White Room crucible schedule.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </ErrorBoundary>

      {/* Language Lab // French Orthography & Igbo Speaking Telemetry */}
      {(showFrenchOrthography || showIgboStats) && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* French Orthography Error Patterns */}
        {showFrenchOrthography && (
        <ErrorBoundary variant="section" title="French Orthographic Diagnostics">
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2 text-slate-900 dark:text-white">
                <Languages className="w-4 h-4 text-sky-500" />
                <span>French Orthographic Diagnostics</span>
              </h2>
              <span className="text-xs text-slate-400 font-mono">
                Total Errors: {languages?.french?.totalErrors || 0}
              </span>
            </div>

            <p className="text-xs text-slate-500 font-sans leading-relaxed">
              Granular classification of errors recorded across French spelling and written compositions.
            </p>

            <div className="space-y-3 pt-2 text-xs">
              {[
                {
                  key: 'accents',
                  label: 'Accents (é, è, ê, à, ç, etc.)',
                  count: languages?.french?.errorPatterns?.accents || 0,
                  color: 'bg-sky-500',
                },
                {
                  key: 'double_letter',
                  label: 'Double Consonants (pp, ll, mm, etc.)',
                  count: languages?.french?.errorPatterns?.double_letter || 0,
                  color: 'bg-indigo-500',
                },
                {
                  key: 'silent_letter',
                  label: 'Silent Final Letters (t, s, d, p)',
                  count: languages?.french?.errorPatterns?.silent_letter || 0,
                  color: 'bg-purple-500',
                },
                {
                  key: 'agreement',
                  label: 'Grammatical Agreement (e, s, es)',
                  count: languages?.french?.errorPatterns?.agreement || 0,
                  color: 'bg-amber-500',
                },
                {
                  key: 'verb_forms',
                  label: 'Verb Conjugations & Endings',
                  count: languages?.french?.errorPatterns?.verb_forms || 0,
                  color: 'bg-emerald-500',
                },
                {
                  key: 'spelling',
                  label: 'General Spelling & Typos',
                  count: languages?.french?.errorPatterns?.spelling || 0,
                  color: 'bg-rose-500',
                },
              ].map((pattern) => {
                const total = Math.max(1, Number(languages?.french?.totalErrors) || 0);
                const hasErrors = Number(languages?.french?.totalErrors) > 0;
                const pct = hasErrors ? Math.round((pattern.count / total) * 100) : 0;
                return (
                  <div key={pattern.key} className="space-y-1">
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span>{pattern.label}</span>
                      <span className="font-bold font-mono">
                        {pattern.count} ({hasErrors ? `${pct}%` : '0%'})
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${pattern.color} transition-all duration-500`}
                        style={{ width: `${hasErrors ? pct : 0}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </ErrorBoundary>
        )}

        {/* Igbo Speaking & Tone Telemetry */}
        {showIgboStats && (
        <ErrorBoundary variant="section" title="Asụsụ Ịgbò Telemetry">
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2 text-slate-900 dark:text-white">
                <Mic className="w-4 h-4 text-emerald-500" />
                <span>Asụsụ Ịgbò // Oral Fluency & Tones</span>
              </h2>
              <span className="text-xs text-emerald-500 font-bold">SM-2 Spaced</span>
            </div>

            <p className="text-xs text-slate-500 font-sans leading-relaxed">
              Telemetry from browser audio recording, pitch comparison against native references, and self-evaluations.
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 text-xs">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  Total Spoken Time
                </span>
                <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block font-mono">
                  {Number(languages?.igbo?.minutesSpoken) || 0}m
                </span>
                <span className="text-[10px] text-emerald-500">Audio Recorded</span>
              </div>

              <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 text-xs">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  Phrases Mastered
                </span>
                <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block font-mono">
                  {Number(languages?.igbo?.phrasesMastered) || 0}
                </span>
                <span className="text-[10px] text-slate-400">Rating ≥ 4 across repetitions</span>
              </div>

              <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 text-xs">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  Speaking Streak
                </span>
                <span className="text-2xl font-black text-amber-500 mt-1 block flex items-center gap-1 font-mono">
                  <Flame className="w-5 h-5 fill-current" />
                  <span>{Number(languages?.igbo?.streak) || 0} Days</span>
                </span>
                <span className="text-[10px] text-slate-400">Continuous Practice</span>
              </div>

              <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 text-xs">
                <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                  SM-2 Queue
                </span>
                <span className="text-2xl font-black text-sky-500 mt-1 block font-mono">
                  {Number(languages?.igbo?.itemsDueForReview) || 0}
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
        </ErrorBoundary>
        )}
      </div>
      )}

      {/* Chess Lab // Stockfish Crucible & Elo Progression */}
      {showChessStats && (
      <ErrorBoundary variant="section" title="Chess Lab Analytics">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2 text-slate-900 dark:text-white">
              <Crown className="w-4 h-4 text-emerald-500" />
              <span>Chess Lab // Stockfish Crucible & Elo Progression</span>
            </h2>
            <div className="flex items-center gap-3 text-xs font-bold font-mono">
              <span className="text-emerald-500">
                Streak: {chess?.profile?.currentStreak || 0} Wins
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span data-testid="stats-chess-tactics-streak" className="text-amber-500">
                Tactics: {chess?.profile?.puzzleStreak || 0} 🔥
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div data-testid="stats-chess-current-elo" className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Current Elo
              </span>
              <span className="text-xl font-black text-slate-900 dark:text-white mt-1 block font-mono">
                {chess?.profile?.rating || 400}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                Peak: {chess?.profile?.bestRating || 400}
              </span>
            </div>

            <div data-testid="stats-chess-tactics-elo" className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Tactics Rating
              </span>
              <span className="text-xl font-black text-amber-500 mt-1 block font-mono">
                {chess?.profile?.puzzleRating || 400}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                Peak: {chess?.profile?.bestPuzzleRating || 400}
              </span>
            </div>

            <div data-testid="stats-chess-mastered" className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Mastered
              </span>
              <span className="text-xl font-black text-emerald-500 mt-1 block font-mono">
                {chess?.profile?.masteredLessonsCount || 0} / 42
              </span>
              <span className="text-[10px] text-slate-400">Curriculum</span>
            </div>

            <div data-testid="stats-chess-games-played" className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Games Played
              </span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 block font-mono">
                {chess?.profile?.gamesPlayed || 0}
              </span>
              <span className="text-[10px] text-slate-400">Recorded Matches</span>
            </div>

            <div data-testid="stats-chess-win-rate" className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Win Rate
              </span>
              <span className="text-xl font-black text-slate-900 dark:text-white mt-1 block font-mono">
                {chess?.profile?.winRate || 0}%
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                W{chess?.profile?.wins || 0} / L{chess?.profile?.losses || 0} / D{chess?.profile?.draws || 0}
              </span>
            </div>

            <div data-testid="stats-chess-habit-discipline" className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Habit Discipline
              </span>
              <span className="text-xl font-black text-emerald-500 mt-1 block font-mono">
                {checklistConsistency?.habits?.chess?.completionRatePct || 0}%
              </span>
              <span className="text-[10px] text-slate-400">Past 30 Days</span>
            </div>
          </div>

          {/* Category Breakdown (Bullet, Blitz, Rapid) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
            {/* Bullet */}
            <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block font-bold">Bullet (&lt; 3m)</span>
                <span className="text-lg font-black text-slate-900 dark:text-white font-mono">
                  {chess?.profile?.bullet?.rating ?? 400}
                  {(chess?.profile?.bullet?.rd ?? 350) > 110 && <span className="text-amber-500 font-bold ml-0.5" title="Provisional rating">?</span>}
                </span>
                <span className="text-[10px] text-slate-400 block font-mono">
                  W{chess?.profile?.bullet?.wins ?? 0} / L{chess?.profile?.bullet?.losses ?? 0} / D{chess?.profile?.bullet?.draws ?? 0}
                </span>
              </div>
              <span className="text-[10px] font-mono text-slate-400 font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
                {chess?.profile?.bullet?.gamesPlayed ?? 0} games
              </span>
            </div>

            {/* Blitz */}
            <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block font-bold">Blitz (3 - 10m)</span>
                <span className="text-lg font-black text-slate-900 dark:text-white font-mono">
                  {chess?.profile?.blitz?.rating ?? 400}
                  {(chess?.profile?.blitz?.rd ?? 350) > 110 && <span className="text-amber-500 font-bold ml-0.5" title="Provisional rating">?</span>}
                </span>
                <span className="text-[10px] text-slate-400 block font-mono">
                  W{chess?.profile?.blitz?.wins ?? 0} / L{chess?.profile?.blitz?.losses ?? 0} / D{chess?.profile?.blitz?.draws ?? 0}
                </span>
              </div>
              <span className="text-[10px] font-mono text-slate-400 font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
                {chess?.profile?.blitz?.gamesPlayed ?? 0} games
              </span>
            </div>

            {/* Rapid */}
            <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block font-bold">Rapid (&ge; 10m)</span>
                <span className="text-lg font-black text-slate-900 dark:text-white font-mono">
                  {chess?.profile?.rapid?.rating ?? 400}
                  {(chess?.profile?.rapid?.rd ?? 350) > 110 && <span className="text-amber-500 font-bold ml-0.5" title="Provisional rating">?</span>}
                </span>
                <span className="text-[10px] text-slate-400 block font-mono">
                  W{chess?.profile?.rapid?.wins ?? 0} / L{chess?.profile?.rapid?.losses ?? 0} / D{chess?.profile?.rapid?.draws ?? 0}
                </span>
              </div>
              <span className="text-[10px] font-mono text-slate-400 font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
                {chess?.profile?.rapid?.gamesPlayed ?? 0} games
              </span>
            </div>
          </div>

          {/* Rating History Chart (WP-R3) */}
          <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Rating Progression History
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {chess?.ratingHistory?.length || 0} Rated Matches
              </span>
            </div>

            {(!chess?.ratingHistory || chess.ratingHistory.length === 0) ? (
              <p className="text-xs text-slate-400 italic py-4 text-center font-mono">
                No rated match history yet. Complete your first match in Chess Lab to chart your Elo progression.
              </p>
            ) : (
              <div className="w-full overflow-x-auto">
                {(() => {
                  const pts = chess.ratingHistory;
                  const ratings = pts.map((p) => p.rating);
                  const minR = Math.max(300, Math.min(...ratings) - 40);
                  const maxR = Math.max(500, Math.max(...ratings) + 40);
                  const range = maxR - minR || 100;
                  const W = 600;
                  const H = 140;
                  const padX = 35;
                  const padY = 25;

                  const coords = pts.map((p, i) => {
                    const x = padX + (i / Math.max(1, pts.length - 1)) * (W - 2 * padX);
                    const y = H - padY - ((p.rating - minR) / range) * (H - 2 * padY);
                    return { x, y, ...p };
                  });

                  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');

                  return (
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-36">
                      <line x1={padX} y1={padY} x2={W - padX} y2={padY} stroke="#334155" strokeDasharray="3 3" strokeOpacity="0.3" />
                      <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#334155" strokeDasharray="3 3" strokeOpacity="0.3" />
                      <text x={5} y={padY + 4} fill="#64748b" fontSize="10" fontFamily="monospace">{maxR}</text>
                      <text x={5} y={H - padY + 4} fill="#64748b" fontSize="10" fontFamily="monospace">{minR}</text>
                      <polyline
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={polylinePoints}
                      />
                      {coords.map((c, i) => (
                        <g key={i}>
                          <circle cx={c.x} cy={c.y} r="4" fill="#10b981" />
                          <circle cx={c.x} cy={c.y} r="2" fill="#ffffff" />
                        </g>
                      ))}
                    </svg>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      </ErrorBoundary>
      )}

      {/* Body Forge // Calisthenic Overload & PRs */}
      {showBodyweightStats && (
      <ErrorBoundary variant="section" title="Body Forge Calisthenics">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2 text-slate-900 dark:text-white">
              <Dumbbell className="w-4 h-4 text-orange-500" />
              <span>Body Forge // Zero Equipment Calisthenic Overload</span>
            </h2>
            <span className="text-xs text-orange-500 font-bold font-mono">
              Streak: {bodyweight?.streak || 0} Days
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Total Sessions
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block font-mono">
                {bodyweight?.totalSessionsCompleted || 0}
              </span>
              <span className="text-[10px] text-slate-400">Logged Workouts</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Total Reps Accumulated
              </span>
              <span className="text-2xl font-black text-orange-600 dark:text-orange-400 mt-1 block font-mono">
                {bodyweight?.totalRepsAllTime || 0}
              </span>
              <span className="text-[10px] text-orange-500 font-bold">Bodyweight Load</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40" data-testid="stats-cardio-distance">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider font-mono">
                Road Work This Week
              </span>
              <span className="text-2xl font-black text-amber-500 mt-1 block font-mono">
                {bodyweight?.cardioThisWeekKm || 0} km
              </span>
              <span className="text-[10px] text-slate-400">Outdoor Distance</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Active PRs
              </span>
              <span className="text-2xl font-black text-emerald-500 mt-1 block font-mono">
                {bodyweight?.personalRecords?.length || 0}
              </span>
              <span className="text-[10px] text-emerald-500">Personal Bests</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
              <span className="text-[10px] uppercase text-slate-400 block tracking-wider">
                Weekly Discipline
              </span>
              <span className="text-2xl font-black text-sky-500 mt-1 block font-mono">
                {checklistConsistency?.habits?.bodyweight?.completionRatePct || 0}%
              </span>
              <span className="text-[10px] text-slate-400">Past 30 Days</span>
            </div>
          </div>

          {/* Personal Records Badges */}
          {Array.isArray(bodyweight?.personalRecords) && bodyweight.personalRecords.length > 0 && (
            <div className="pt-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2 font-mono">
                Recent Calisthenic Bests (PRs):
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {bodyweight.personalRecords.map((pr, idx) => (
                  <div
                    key={pr._id || pr.exerciseKey || idx}
                    className="px-3 py-1.5 rounded-lg border border-orange-500/30 bg-orange-500/10 text-xs flex items-center gap-2"
                  >
                    <Award className="w-3.5 h-3.5 text-orange-500" />
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {pr.exerciseName || pr.exerciseKey}:
                    </span>
                    <span className="font-black text-orange-600 dark:text-orange-400 font-mono">
                      {pr.value || 0} {pr.metricType === 'reps' ? 'reps' : 'sec'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </ErrorBoundary>
      )}

      {/* 14-Day Habit Consistency Trail */}
      <ErrorBoundary variant="section" title="Habit Discipline Consistency">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2 text-slate-900 dark:text-white">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Habit Discipline Consistency (Past 14 Days)</span>
            </h2>
            <span className="text-xs text-slate-400 font-mono">Daily Execution</span>
          </div>

          {(!checklistConsistency?.recentDays || checklistConsistency.recentDays.length === 0) ? (
            <p className="text-xs text-slate-400 italic py-4">No daily logs recorded yet. Complete today's checklist on the dashboard to build your streak.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-7 lg:grid-cols-14 gap-2">
              {checklistConsistency.recentDays.map((day, idx) => {
                const checklist = day?.checklist || {};
                const hasActivity = checklist.bodyweight || checklist.chess || checklist.biology;
                const isClosed = Boolean(day?.closed);
                const displayDate = typeof day?.date === 'string'
                  ? (day.date.length > 5 ? day.date.slice(5) : day.date)
                  : `D${day?.dayNumber || idx + 1}`;

                return (
                  <div
                    key={day?.date || idx}
                    className={`p-2.5 rounded-xl border text-center transition-all ${
                      isClosed
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : hasActivity
                        ? 'border-amber-500/40 bg-amber-500/5'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20'
                    }`}
                  >
                    <div className="text-[10px] text-slate-400 uppercase font-bold mb-1 font-mono">
                      {displayDate}
                    </div>
                    <div className="flex justify-center gap-1 my-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          checklist.bodyweight ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                        title="Bodyweight"
                      />
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          checklist.chess ? 'bg-sky-500' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                        title="Chess"
                      />
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          checklist.biology ? 'bg-purple-500' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                        title="Biology"
                      />
                    </div>
                    <span
                      className={`text-[9px] block uppercase font-bold font-mono ${
                        isClosed ? 'text-emerald-500' : 'text-slate-400'
                      }`}
                    >
                      {isClosed ? 'Closed' : 'Open'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ErrorBoundary>

      {/* Recent Training Attempts Ledger */}
      <ErrorBoundary variant="section" title="Training Ledger">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
          <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2 text-slate-900 dark:text-white">
            <Clock className="w-4 h-4 text-slate-400" />
            <span>Chronological Training Ledger</span>
          </h2>

          {(!recentActivity || recentActivity.length === 0) ? (
            <p className="text-xs text-slate-400 italic py-4">No drills recorded yet. Begin your first training drill in the Drills sector.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60 overflow-x-auto text-xs">
              {recentActivity.map((act, idx) => {
                const accuracyDisplay = act.accuracyPct !== undefined
                  ? Number(act.accuracyPct)
                  : Math.round(Number(act.accuracy || 0) * 100);
                const durationSec = act.durationSeconds ?? (act.avgSeconds ? Math.round(Number(act.avgSeconds)) : 0);
                const timestampDate = act.timestamp || act.createdAt;

                return (
                  <div key={act.id || act._id || idx} className="py-3 flex items-center justify-between gap-4 font-mono">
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
                        {act.outcome || 'complete'}
                      </span>
                      <div>
                        <span className="font-bold text-slate-900 dark:text-slate-100 block">
                          {trackLabels[act.track] || act.track} // Lvl {act.level || 1}
                        </span>
                        <span className="text-[10px] text-slate-400 font-sans">
                          {timestampDate ? new Date(timestampDate).toLocaleString() : 'Recent'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <span className="text-slate-400 block text-[10px]">Accuracy</span>
                        <span
                          className={`font-bold font-mono ${
                            accuracyDisplay >= 90 ? 'text-emerald-500' : 'text-amber-500'
                          }`}
                        >
                          {accuracyDisplay}%
                        </span>
                      </div>

                      <div className="text-right">
                        <span className="text-slate-400 block text-[10px]">Duration</span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                          {durationSec}s
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ErrorBoundary>
    </div>
  );
};

export default StatsPage;
