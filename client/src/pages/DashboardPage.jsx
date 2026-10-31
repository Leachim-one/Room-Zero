import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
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
} from 'lucide-react';
import { MINI_APPS } from '../config/miniApps';

export const DashboardPage = () => {
  const { user } = useAuth();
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
    } catch (err) {
      fetchDashboardData();
      alert(`Failed to update ${item}: ${err.message}`);
    }
  };

  const handleCloseDay = async () => {
    try {
      setClosingDay(true);
      const res = await api.post('/day/close');
      setDebriefResult(res.data.data.adaptation);
      setShowDebriefModal(false);
      await fetchDashboardData();
    } catch (err) {
      alert(err.message || 'Failed to close day session');
    } finally {
      setClosingDay(false);
    }
  };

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

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Trainee Banner */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2 font-mono text-xs uppercase tracking-widest text-slate-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Active Trainee Session</span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span>Day {dayNumber} Clearance</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-mono tracking-tight">
              Welcome to the White Room, {user?.name || 'Trainee'}.
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
              Sprint 2 active. The CS track and daily debrief engine are operational. Complete your daily quota to build adaptation momentum.
            </p>
          </div>

          <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100 dark:border-slate-800 font-mono text-xs">
            <div className="px-3 py-1 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
              <span className="text-slate-400">Timezone: </span>
              <span className="font-semibold">{user?.timezone || 'Africa/Lagos'}</span>
            </div>
            <div className="px-3 py-1 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
              <span className="text-slate-400">Enrolled: </span>
              <span className="font-semibold">{signupDateFormatted}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Test Mode / Unlock All Banner */}
      {state?.unlockAll && (
        <div className="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-mono text-xs flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-indigo-500 shrink-0" />
            <div>
              <span className="font-bold uppercase tracking-wider block">
                Test Mode: Everything Unlocked
              </span>
              <span className="text-[11px] opacity-80">
                UNLOCK_ALL is active. All tracks, modules, and levels are unlocked for unrestricted testing.
              </span>
            </div>
          </div>
          <Link
            to="/settings"
            className="px-3 py-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 text-[11px] uppercase font-bold tracking-wider shrink-0 transition-colors"
          >
            Settings
          </Link>
        </div>
      )}

      {/* Super-App Mini-App Grid Launcher */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Layers className="w-4 h-4 text-indigo-500" />
            <span>Crucible Mini-App Launcher</span>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {state?.unlockAll ? 'All Modules Unlocked' : `Day ${dayNumber} Clearance`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {MINI_APPS.map((app) => {
            const isUnlocked = state?.unlockAll || dayNumber >= app.unlockDay;
            const isAvailable = app.status === 'active';

            const card = (
              <div
                className={`p-5 rounded-2xl border transition-all h-full flex flex-col justify-between ${
                  isAvailable
                    ? 'bg-white dark:bg-[#0c1220] border-slate-200 dark:border-slate-800 hover:border-indigo-500/40 hover:shadow-md cursor-pointer'
                    : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/50 dark:border-slate-800/40 opacity-70 cursor-not-allowed'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {app.category}
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded ${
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

                  <h3 className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                    {app.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-sans">
                    {app.tagline}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between font-mono text-xs">
                  <span className="text-[11px] text-slate-400">
                    {isAvailable ? 'Launch Module' : 'In Development'}
                  </span>
                  {isAvailable ? (
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-500" />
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

      {/* Debrief Adaptation Banner (if triggered) */}
      {debriefResult && (
        <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 font-mono text-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="font-bold uppercase tracking-wider block">
              Day Closed // Adaptation Debrief Result: {debriefResult.outcome.toUpperCase()}
            </span>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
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
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-500">
                Track 01: Computer Science
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-emerald-500/20 text-emerald-500 font-bold">
                Level {state?.csTrack?.currentLevelId?.toUpperCase() || 'L0'}
              </span>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between font-mono text-xs mb-1">
                  <span className="text-slate-400">Daily Quota Target</span>
                  <span className="font-bold">
                    {topicsDone} / {csQuota} topics
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${Math.min(100, (topicsDone / csQuota) * 100)}%` }}
                  ></div>
                </div>
              </div>

              <div className="flex items-center justify-between font-mono text-xs p-2.5 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Quota Streak:</span>
                <span className="font-bold text-amber-500">{csStreak} / 3 days</span>
              </div>
            </div>
          </div>

          <Link
            to="/cs"
            className="mt-6 w-full py-2 px-3 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
          >
            <span>Open CS Curriculum</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Daily Self-Logged Habits Checklist */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-500">
                Habit Disciplines
              </span>
              <span className="text-[10px] font-mono text-slate-400">Daily Booleans</span>
            </div>

            <div className="space-y-3 font-mono text-xs">
              {/* Bodyweight */}
              <div
                onClick={() => handleToggleChecklist('bodyweight', checklist.bodyweight)}
                className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between ${
                  checklist.bodyweight
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Dumbbell className="w-4 h-4 text-slate-400" />
                  <span className={checklist.bodyweight ? 'font-semibold' : 'text-slate-600 dark:text-slate-400'}>
                    Bodyweight Training
                  </span>
                </div>
                {checklist.bodyweight ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400" />
                )}
              </div>

              {/* Chess */}
              <div
                onClick={() => handleToggleChecklist('chess', checklist.chess)}
                className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between ${
                  checklist.chess
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Crown className="w-4 h-4 text-slate-400" />
                  <span className={checklist.chess ? 'font-semibold' : 'text-slate-600 dark:text-slate-400'}>
                    Tactics / Chess
                  </span>
                </div>
                {checklist.chess ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400" />
                )}
              </div>

              {/* Biology */}
              <div
                onClick={() => handleToggleChecklist('biology', checklist.biology)}
                className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between ${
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

          <span className="text-[10px] font-mono text-slate-400 mt-4 block">
            Resets automatically at midnight ({user?.timezone || 'Africa/Lagos'})
          </span>
        </div>

        {/* End-of-Day Debrief Module */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-500">
                Crucible Day Close
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                  isDayClosed
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : 'bg-amber-500/20 text-amber-500'
                }`}
              >
                {isDayClosed ? 'Day Finalized' : 'Day Active'}
              </span>
            </div>

            <div className="font-mono text-xs space-y-3 text-slate-600 dark:text-slate-400">
              <p className="leading-relaxed">
                Closing the day triggers the adaptation algorithm. Your performance directly adjusts your quota and streak.
              </p>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 text-[11px] space-y-1">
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
            className="mt-6 w-full py-2.5 px-3 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider hover:opacity-90 active:scale-[0.99] disabled:opacity-50 transition-all flex items-center justify-center gap-2"
          >
            <Moon className="w-3.5 h-3.5" />
            <span>{isDayClosed ? 'Day Already Closed' : 'Initiate Day Close'}</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal for Day Close */}
      {showDebriefModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-2xl font-mono space-y-4">
            <div className="flex items-center gap-2 text-amber-500 text-sm font-bold uppercase tracking-wider">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Confirm Crucible Day Close</span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              You have completed <strong className="text-slate-900 dark:text-white">{topicsDone}</strong> of your{' '}
              <strong className="text-slate-900 dark:text-white">{csQuota}</strong> topic quota today.
              Closing the day is irreversible for today.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDebriefModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={closingDay}
                onClick={handleCloseDay}
                className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold uppercase tracking-wider hover:bg-amber-700 transition-colors"
              >
                {closingDay ? 'Evaluating...' : 'Confirm & Close Day'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live AI Overseers Feed */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Mentor Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-5 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-mono text-sm font-semibold uppercase tracking-wider">
                    The Mentor
                  </h3>
                  <span className="text-[11px] text-slate-400 font-mono">Socratic • Supportive</span>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                instructorMessage?.isFallback
                  ? 'bg-amber-500/10 text-amber-500'
                  : 'bg-emerald-500/10 text-emerald-500'
              }`}>
                {instructorMessage?.isFallback ? 'Engine Fallback' : 'Groq AI Active'}
              </span>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 font-mono italic leading-relaxed border-l-2 border-sky-400 pl-3 py-1 my-2">
              "{instructorMessage?.mentor || 'Observe your baseline with objectivity. Progress requires patience, discipline, and uncompromising sleep.'}"
            </p>
            {instructorMessage?.isFallback && instructorMessage?.fallbackReason && (
              <div className="mt-2 p-2 rounded bg-amber-500/10 border border-amber-500/20 text-[10px] font-mono text-amber-700 dark:text-amber-300">
                <span className="font-bold">Diagnostics:</span> {instructorMessage.fallbackReason}
              </div>
            )}
          </div>

          <span className="text-[10px] font-mono text-slate-400 pt-2 block border-t border-slate-100 dark:border-slate-800/60">
            Source: {instructorMessage?.model || 'room-zero-engine'}
          </span>
        </div>

        {/* Drill Instructor Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-5 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-mono text-sm font-semibold uppercase tracking-wider">
                    The Drill Instructor
                  </h3>
                  <span className="text-[11px] text-slate-400 font-mono">Blunt • Demanding</span>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                instructorMessage?.isFallback
                  ? 'bg-amber-500/10 text-amber-500'
                  : 'bg-emerald-500/10 text-emerald-500'
              }`}>
                {instructorMessage?.isFallback ? 'Engine Fallback' : 'Groq AI Active'}
              </span>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 font-mono italic leading-relaxed border-l-2 border-rose-500 pl-3 py-1 my-2">
              "{instructorMessage?.drill || `Your quota is ${csQuota} topics today. Stop browsing and execute with precision.`}"
            </p>
            {instructorMessage?.isFallback && instructorMessage?.fallbackReason && (
              <div className="mt-2 p-2 rounded bg-amber-500/10 border border-amber-500/20 text-[10px] font-mono text-amber-700 dark:text-amber-300">
                <span className="font-bold">Diagnostics:</span> {instructorMessage.fallbackReason}
              </div>
            )}
          </div>

          <span className="text-[10px] font-mono text-slate-400 pt-2 block border-t border-slate-100 dark:border-slate-800/60">
            Source: {instructorMessage?.model || 'room-zero-engine'}
          </span>
        </div>
      </div>

      {/* Crucible Track Unlock Timeline */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider">
            <Zap className="w-4 h-4 text-amber-500" />
            <span>Crucible Track Unlock Timeline</span>
          </div>
          <span className="text-xs font-mono text-slate-400">Day {dayNumber} Active</span>
        </div>

        <div className="space-y-2.5 font-mono text-xs">
          {state?.unlockAll && (
            <div className="p-3 mb-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-mono text-xs flex items-center gap-2">
              <Zap className="w-4 h-4 shrink-0 text-indigo-500" />
              <span>Test mode: everything unlocked. All tracks permitted regardless of trainee day.</span>
            </div>
          )}

          {/* Day 1: CS, Maths, Bodyweight */}
          <div className="flex items-center gap-3 p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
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
            className={`flex items-center gap-3 p-2.5 rounded border transition-colors ${
              dayNumber >= 4
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {dayNumber >= 4 ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            ) : (
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
            )}
            <div className="flex-1 flex items-center justify-between">
              <span>Day 4: French Spelling (8 Words, SpeechSynthesis, Recycled Misses)</span>
              <span
                className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded font-bold ${
                  dayNumber >= 4
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : 'bg-amber-500/20 text-amber-500'
                }`}
              >
                {dayNumber >= 4 ? 'Unlocked' : 'Unlocks Day 4'}
              </span>
            </div>
          </div>

          {/* Day 8: Chess */}
          <div className="flex items-center gap-3 p-2.5 rounded bg-slate-50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/40 text-slate-400">
            <Lock className="w-4 h-4 shrink-0" />
            <div className="flex-1 flex items-center justify-between">
              <span>Day 8: Chess Tactics Self-Logged Discipline</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                Day 8
              </span>
            </div>
          </div>

          {/* Day 11: French Writing */}
          <div className="flex items-center gap-3 p-2.5 rounded bg-slate-50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/40 text-slate-400">
            <Lock className="w-4 h-4 shrink-0" />
            <div className="flex-1 flex items-center justify-between">
              <span>Day 11: French Writing (Deterministic + AI Grader)</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                Day 11
              </span>
            </div>
          </div>

          {/* Day 15: Biology */}
          <div className="flex items-center gap-3 p-2.5 rounded bg-slate-50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/40 text-slate-400">
            <Lock className="w-4 h-4 shrink-0" />
            <div className="flex-1 flex items-center justify-between">
              <span>Day 15: Biology Curriculum Checklists</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                Day 15
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
