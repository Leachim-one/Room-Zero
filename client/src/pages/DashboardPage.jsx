import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import api from '../api/axios';
import {
  Activity,
  Shield,
  Clock,
  Sparkles,
  Flame,
  CheckCircle2,
  Circle,
  Lock,
  ArrowRight,
  Server,
  Zap,
  Dumbbell,
  Crown,
  Dna,
  Moon,
  AlertTriangle,
  Layers,
  Gauge,
  TrendingUp,
} from 'lucide-react';
import { MINI_APPS } from '../config/miniApps';
import { DashboardSkeleton } from '../components/Skeleton';
import PressureGauge from '../components/PressureGauge';

export const DashboardPage = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [health, setHealth] = useState(null);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [closingDay, setClosingDay] = useState(false);
  const [debriefResult, setDebriefResult] = useState(null);
  const [showDebriefModal, setShowDebriefModal] = useState(false);
  const [instructorMessage, setInstructorMessage] = useState(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [healthRes, stateRes, instructorRes] = await Promise.all([
        api.get('/health').catch(() => null),
        api.get('/state').catch(() => null),
        api.get('/instructors/latest').catch(() => null),
      ]);

      if (healthRes?.data) setHealth(healthRes.data);
      if (stateRes?.data?.data?.state) setState(stateRes.data.data.state);
      if (instructorRes?.data?.data?.message) setInstructorMessage(instructorRes.data.data.message);
    } catch (err) {
      console.warn('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleToggleChecklist = async (item, currentVal) => {
    const nextVal = !currentVal;

    // Optimistic UI update
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        todayLog: {
          ...prev.todayLog,
          checklist: {
            ...prev.todayLog.checklist,
            [item]: nextVal,
          },
        },
      };
    });

    try {
      await api.patch('/day/checklist', { item, completed: nextVal });
      toast.success(`${item.charAt(0).toUpperCase() + item.slice(1)} logged for today.`);
    } catch (err) {
      fetchDashboardData();
      toast.error(`Failed to update ${item}: ${err.message}`);
    }
  };

  const handleCloseDay = async () => {
    try {
      setClosingDay(true);
      const res = await api.post('/day/close');
      setDebriefResult(res.data.data.adaptation);
      setShowDebriefModal(false);
      toast.success('Crucible day closed and adaptation calculated.');
      await fetchDashboardData();
    } catch (err) {
      toast.error(err.message || 'Failed to close day session');
    } finally {
      setClosingDay(false);
    }
  };

  if (loading && !state) {
    return <DashboardSkeleton />;
  }

  const signupDateFormatted = user?.signupDate
    ? new Date(user.signupDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Day 1';

  const dayNumber = state?.dayNumber || 1;
  const isDayClosed = Boolean(state?.todayLog?.closed);
  const csQuota = state?.csTrack?.csQuota || 2;
  const csStreak = state?.csTrack?.csStreak || 0;
  const topicsDone = state?.todayLog?.topicsCompletedCount || 0;
  const checklist = state?.todayLog?.checklist || {};

  // Compute live Pressure Index: sum of track levels + CS daily quota
  const mathLevel = state?.tracks?.find((t) => t.track === 'maths')?.level || 1;
  const spellingLevel = state?.tracks?.find((t) => t.track === 'french_spelling')?.level || 2;
  const writingLevel = state?.tracks?.find((t) => t.track === 'french_writing')?.level || 1;
  const csLevelNum = 1;
  const pressureIndex = mathLevel + spellingLevel + writingLevel + csLevelNum + csQuota;

  return (
    <div className="space-y-8 animate-fade-in font-mono">
      {/* Trainee Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 sm:p-8 shadow-card transition-all hover:shadow-elevation">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2 text-xs uppercase tracking-widest text-slate-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Active Trainee Session</span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span>Day {dayNumber} Clearance</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome to the White Room, {user?.name || 'Trainee'}.
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl font-sans leading-relaxed">
              Sprint 2 active. The CS track and daily debrief engine are operational. Complete your daily quota to build adaptation momentum.
            </p>
          </div>

          <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100 dark:border-slate-800 text-xs">
            <div className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
              <span className="text-slate-400">Timezone: </span>
              <span className="font-semibold">{user?.timezone || 'Africa/Lagos'}</span>
            </div>
            <div className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
              <span className="text-slate-400">Enrolled: </span>
              <span className="font-semibold">{signupDateFormatted}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Test Mode Banner */}
      {state?.unlockAll && (
        <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-sky-500 shrink-0" />
            <div>
              <span className="font-bold uppercase tracking-wider block">
                Test Mode: Everything Unlocked
              </span>
              <span className="text-[11px] opacity-80 font-sans">
                UNLOCK_ALL is active. All tracks, modules, and levels are unlocked for unrestricted testing.
              </span>
            </div>
          </div>
          <Link
            to="/settings"
            className="px-3 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-300 text-[11px] uppercase font-bold tracking-wider shrink-0 transition-colors"
          >
            Settings
          </Link>
        </div>
      )}

      {/* Cognitive Pressure Gauge & Status Telemetry Card */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center lg:text-left">
            <div className="flex items-center justify-center lg:justify-start gap-2 text-xs uppercase tracking-wider text-slate-500 font-bold mb-1">
              <Gauge className="w-4 h-4 text-sky-500" />
              <span>Real-Time Cognitive Load</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Crucible Pressure Index: {pressureIndex}
            </h2>
            <p className="text-xs text-slate-500 max-w-lg font-sans leading-relaxed">
              Calculated as the continuous sum of all active track levels plus your current CS daily quota. Rises as you master tracks and meet targets.
            </p>
          </div>

          <div className="shrink-0">
            <PressureGauge
              value={pressureIndex}
              max={25}
              label="Pressure Index"
              sublabel="White Room Adaptive Tension"
              size={170}
            />
          </div>
        </div>
      </div>

      {/* Super-App Mini-App Grid Launcher */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Layers className="w-4 h-4 text-sky-500" />
            <span>Crucible Mini-App Launcher</span>
          </div>
          <span className="text-xs text-slate-400">
            {state?.unlockAll ? 'All Modules Unlocked' : `Day ${dayNumber} Clearance`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {MINI_APPS.map((app) => {
            const isUnlocked = state?.unlockAll || dayNumber >= app.unlockDay;
            const isAvailable = app.status === 'active';

            const card = (
              <div
                className={`p-5 rounded-2xl border transition-all duration-200 h-full flex flex-col justify-between ${
                  isAvailable
                    ? 'bg-white dark:bg-[#0c1220] border-slate-200 dark:border-slate-800 hover:border-sky-500/40 hover:-translate-y-0.5 hover:shadow-card cursor-pointer'
                    : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/50 dark:border-slate-800/40 opacity-70 cursor-not-allowed'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {app.category}
                    </span>
                    <span
                      className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                        !isAvailable
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                          : isUnlocked
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {!isAvailable
                        ? 'Coming Soon'
                        : isUnlocked
                        ? 'Active'
                        : `Unlocks Day ${app.unlockDay}`}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                    {app.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-sans">
                    {app.tagline}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-slate-400">
                    {isAvailable ? 'Launch Module' : 'In Development'}
                  </span>
                  {isAvailable ? (
                    <ArrowRight className="w-3.5 h-3.5 text-sky-500" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </div>
            );

            return isAvailable ? (
              <Link key={app.key} to={app.route}>
                {card}
              </Link>
            ) : (
              <div key={app.key}>{card}</div>
            );
          })}
        </div>
      </div>

      {/* Debrief Adaptation Banner */}
      {debriefResult && (
        <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs flex items-center justify-between animate-fade-in">
          <div className="space-y-1">
            <span className="font-bold uppercase tracking-wider block">
              Day Closed // Adaptation Debrief Result: {debriefResult.outcome.toUpperCase()}
            </span>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-sans">
              Topics Cleared: {debriefResult.topicsDone} | Quota: {debriefResult.previousQuota} →{' '}
              <span className="font-bold text-amber-400">{debriefResult.newQuota}</span> | Streak:{' '}
              {debriefResult.previousStreak} → <span className="font-bold text-amber-400">{debriefResult.newStreak}</span>
            </p>
          </div>
          <button
            onClick={() => setDebriefResult(null)}
            className="px-3 py-1 rounded bg-amber-600 text-white font-semibold text-[11px] uppercase tracking-wider hover:bg-amber-700"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* CS Quota & Daily Checklist Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* CS Track Snapshot */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-card flex flex-col justify-between transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Track 01: Computer Science
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] uppercase bg-emerald-500/20 text-emerald-500 font-bold">
                Level {state?.csTrack?.currentLevelId?.toUpperCase() || 'L0'}
              </span>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-400">Daily Quota Target</span>
                  <span className="font-bold">
                    {topicsDone} / {csQuota} topics
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-700 ease-out"
                    style={{ width: `${Math.min(100, (topicsDone / csQuota) * 100)}%` }}
                  ></div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Quota Streak:</span>
                <span className="font-bold text-amber-500">{csStreak} / 3 days</span>
              </div>
            </div>
          </div>

          <Link
            to="/cs"
            className="mt-6 w-full py-2.5 px-3 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 text-xs font-semibold uppercase tracking-wider hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
          >
            <span>Open CS Curriculum</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Daily Self-Logged Habits Checklist */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-card flex flex-col justify-between transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Habit Disciplines
              </span>
              <span className="text-[10px] text-slate-400">Daily Booleans</span>
            </div>

            <div className="space-y-3 text-xs">
              {/* Bodyweight (Body Forge) */}
              <div
                className={`p-3 rounded-xl border transition-all duration-150 flex items-center justify-between ${
                  checklist.bodyweight
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <Link
                  to="/bodyweight"
                  className="flex items-center gap-2.5 flex-1 hover:text-orange-500 transition-colors"
                >
                  <Dumbbell className="w-4 h-4 text-orange-500" />
                  <div>
                    <span
                      className={
                        checklist.bodyweight
                          ? 'font-semibold block text-xs'
                          : 'text-slate-600 dark:text-slate-400 block text-xs'
                      }
                    >
                      Body Forge (Bodyweight Training)
                    </span>
                    <span className="text-[10px] text-slate-400 font-sans block">
                      Auto-completes when you log a workout session
                    </span>
                  </div>
                </Link>
                <div
                  onClick={() => handleToggleChecklist('bodyweight', checklist.bodyweight)}
                  className="cursor-pointer pl-3"
                  title="Toggle status"
                >
                  {checklist.bodyweight ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-400 hover:text-slate-600" />
                  )}
                </div>
              </div>

              {/* Chess (Chess Lab) */}
              <div
                className={`p-3 rounded-xl border transition-all duration-150 flex items-center justify-between ${
                  checklist.chess
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <Link
                  to="/chess"
                  className="flex items-center gap-2.5 flex-1 hover:text-emerald-500 transition-colors"
                >
                  <Crown className="w-4 h-4 text-emerald-500" />
                  <div>
                    <span
                      className={
                        checklist.chess
                          ? 'font-semibold block text-xs'
                          : 'text-slate-600 dark:text-slate-400 block text-xs'
                      }
                    >
                      Chess Lab (Tactics / Chess)
                    </span>
                    <span className="text-[10px] text-slate-400 font-sans block">
                      Auto-completes when you complete a chess game
                    </span>
                  </div>
                </Link>
                <div
                  onClick={() => handleToggleChecklist('chess', checklist.chess)}
                  className="cursor-pointer pl-3"
                  title="Toggle status"
                >
                  {checklist.chess ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-400 hover:text-slate-600" />
                  )}
                </div>
              </div>

              {/* Biology */}
              <div
                onClick={() => handleToggleChecklist('biology', checklist.biology)}
                className={`p-3 rounded-xl border transition-all duration-150 cursor-pointer flex items-center justify-between ${
                  checklist.biology
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Dna className="w-4 h-4 text-slate-400" />
                  <span className={checklist.biology ? 'font-semibold' : 'text-slate-600 dark:text-slate-400'}>
                    Biology Reading
                  </span>
                </div>
                {checklist.biology ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </div>
          </div>

          <span className="text-[10px] text-slate-400 mt-4 block">
            Resets automatically at midnight ({user?.timezone || 'Africa/Lagos'})
          </span>
        </div>

        {/* End-of-Day Debrief Module */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-card flex flex-col justify-between transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Crucible Day Close
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                  isDayClosed
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : 'bg-amber-500/20 text-amber-500'
                }`}
              >
                {isDayClosed ? 'Day Finalized' : 'Day Active'}
              </span>
            </div>

            <div className="text-xs space-y-3 text-slate-600 dark:text-slate-400 font-sans">
              <p className="leading-relaxed">
                Closing the day triggers the adaptation algorithm. Your performance directly adjusts your quota and streak.
              </p>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 text-[11px] space-y-1 font-mono">
                <div>• Topics done ≥ Quota: Streak +1</div>
                <div>• 3-day Streak: Quota +1 (resets streak)</div>
                <div>• Topics done &lt; Quota/2: Quota -1 (min 1)</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isDayClosed || closingDay}
            onClick={() => setShowDebriefModal(true)}
            className="mt-6 w-full py-2.5 px-3 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 text-xs font-semibold uppercase tracking-wider hover:opacity-90 active:scale-[0.99] disabled:opacity-50 transition-all flex items-center justify-center gap-2"
          >
            <Moon className="w-3.5 h-3.5" />
            <span>{isDayClosed ? 'Day Already Closed' : 'Initiate Day Close'}</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal for Day Close */}
      {showDebriefModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-amber-500 text-sm font-bold uppercase tracking-wider">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Confirm Crucible Day Close</span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-sans">
              You have completed <strong className="text-slate-900 dark:text-white font-mono">{topicsDone}</strong> of your{' '}
              <strong className="text-slate-900 dark:text-white font-mono">{csQuota}</strong> topic quota today.
              Closing the day is irreversible for today.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDebriefModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={closingDay}
                onClick={handleCloseDay}
                className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold uppercase tracking-wider hover:bg-amber-700 transition-colors"
              >
                {closingDay ? 'Evaluating...' : 'Confirm & Close Day'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live AI Overseers Feed (Mentor = Blue, Drill = Red) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Mentor Card */}
        <div className="rounded-2xl border border-mentor-500/30 bg-mentor-50/40 dark:bg-mentor-950/20 p-5 shadow-card relative overflow-hidden flex flex-col justify-between transition-all hover:border-mentor-500/50">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-mentor-500/10 text-mentor-600 dark:text-mentor-400 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-mentor-900 dark:text-mentor-100">
                    The Mentor
                  </h3>
                  <span className="text-[11px] text-mentor-600/80 dark:text-mentor-400/80">
                    Socratic • Supportive
                  </span>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                  instructorMessage?.isFallback
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {instructorMessage?.isFallback ? 'Engine Fallback' : 'Groq AI Active'}
              </span>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 italic leading-relaxed border-l-2 border-mentor-400 pl-3 py-1 my-2">
              "{instructorMessage?.mentor || 'Observe your baseline with objectivity. Progress requires patience, discipline, and uncompromising sleep.'}"
            </p>
            {instructorMessage?.isFallback && instructorMessage?.fallbackReason && (
              <div className="mt-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-700 dark:text-amber-300">
                <span className="font-bold">Diagnostics:</span> {instructorMessage.fallbackReason}
              </div>
            )}
          </div>

          <span className="text-[10px] text-slate-400 pt-2 block border-t border-mentor-500/20">
            Source: {instructorMessage?.model || 'room-zero-engine'}
          </span>
        </div>

        {/* Drill Instructor Card */}
        <div className="rounded-2xl border border-drill-500/30 bg-drill-50/40 dark:bg-drill-950/20 p-5 shadow-card relative overflow-hidden flex flex-col justify-between transition-all hover:border-drill-500/50">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-drill-500/10 text-drill-600 dark:text-drill-400 flex items-center justify-center">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-drill-900 dark:text-drill-100">
                    The Drill Instructor
                  </h3>
                  <span className="text-[11px] text-drill-600/80 dark:text-drill-400/80">
                    Blunt • Demanding
                  </span>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                  instructorMessage?.isFallback
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {instructorMessage?.isFallback ? 'Engine Fallback' : 'Groq AI Active'}
              </span>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 italic leading-relaxed border-l-2 border-drill-500 pl-3 py-1 my-2">
              "{instructorMessage?.drill || `Your quota is ${csQuota} topics today. Stop browsing and execute with precision.`}"
            </p>
            {instructorMessage?.isFallback && instructorMessage?.fallbackReason && (
              <div className="mt-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-700 dark:text-amber-300">
                <span className="font-bold">Diagnostics:</span> {instructorMessage.fallbackReason}
              </div>
            )}
          </div>

          <span className="text-[10px] text-slate-400 pt-2 block border-t border-drill-500/20">
            Source: {instructorMessage?.model || 'room-zero-engine'}
          </span>
        </div>
      </div>

      {/* Crucible Track Unlock Timeline */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-card">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <Zap className="w-4 h-4 text-amber-500" />
            <span>Crucible Track Unlock Timeline</span>
          </div>
          <span className="text-xs text-slate-400">Day {dayNumber} Active</span>
        </div>

        <div className="space-y-2.5 text-xs">
          {state?.unlockAll && (
            <div className="p-3 mb-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center gap-2">
              <Zap className="w-4 h-4 shrink-0 text-sky-500" />
              <span>Test mode: everything unlocked. All tracks permitted regardless of trainee day.</span>
            </div>
          )}

          {/* Day 1: CS, Maths, Bodyweight */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <div className="flex-1 flex items-center justify-between">
              <span className="font-semibold">Day 1: CS Rebuild, Mental Maths & Bodyweight</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 font-bold">
                Unlocked
              </span>
            </div>
          </div>

          {/* Day 4: French Spelling */}
          <div
            className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
              dayNumber >= 4 || state?.unlockAll
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {dayNumber >= 4 || state?.unlockAll ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            ) : (
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
            )}
            <div className="flex-1 flex items-center justify-between">
              <span>Day 4: French Orthography & Spelling</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                {dayNumber >= 4 || state?.unlockAll ? 'Unlocked' : 'Locked'}
              </span>
            </div>
          </div>

          {/* Day 8: Chess */}
          <div
            className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
              dayNumber >= 8 || state?.unlockAll
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {dayNumber >= 8 || state?.unlockAll ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            ) : (
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
            )}
            <div className="flex-1 flex items-center justify-between">
              <span>Day 8: Tactical Chess Diagnostics</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                {dayNumber >= 8 || state?.unlockAll ? 'Unlocked' : 'Locked'}
              </span>
            </div>
          </div>

          {/* Day 11: French Writing */}
          <div
            className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
              dayNumber >= 11 || state?.unlockAll
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {dayNumber >= 11 || state?.unlockAll ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            ) : (
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
            )}
            <div className="flex-1 flex items-center justify-between">
              <span>Day 11: French Writing & Syntax Composition</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                {dayNumber >= 11 || state?.unlockAll ? 'Unlocked' : 'Locked'}
              </span>
            </div>
          </div>

          {/* Day 15: Biology */}
          <div
            className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
              dayNumber >= 15 || state?.unlockAll
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {dayNumber >= 15 || state?.unlockAll ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            ) : (
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
            )}
            <div className="flex-1 flex items-center justify-between">
              <span>Day 15: Biology & Physiology Reading</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                {dayNumber >= 15 || state?.unlockAll ? 'Unlocked' : 'Locked'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
