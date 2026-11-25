import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useNow } from '../context/NowContext';
import api from '../api/axios';
import {
  Flame,
  CheckCircle2,
  Circle,
  Lock,
  ArrowRight,
  Zap,
  Dumbbell,
  Crown,
  Languages,
  Moon,
  AlertTriangle,
  Layers,
  Gauge,
  Calendar,
  MessageSquare,
  Clock,
  CheckSquare,
} from 'lucide-react';
import { MINI_APPS } from '../config/miniApps';
import { DashboardSkeleton } from '../components/Skeleton';
import CrucibleIndexCard from '../components/CrucibleIndexCard';
import { InstructorCard } from '../components/InstructorCard';

export const DashboardPage = () => {
  const { user } = useAuth();
  const toast = useToast();
  const { epochMs: liveNowMs } = useNow(30000);
  const { effectiveDisabledFeatureIds, isFeatureEnabled } = useFeatureToggles();
  const togglesSig = (effectiveDisabledFeatureIds || []).join(',');
  const [health, setHealth] = useState(null);
  const [state, setState] = useState(null);
  const [progressSummary, setProgressSummary] = useState(null);
  const [crucibleData, setCrucibleData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [closingDay, setClosingDay] = useState(false);
  const [debriefResult, setDebriefResult] = useState(null);
  const [showDebriefModal, setShowDebriefModal] = useState(false);
  const [instructorMessage, setInstructorMessage] = useState(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [healthRes, stateRes, instructorRes, summaryRes, crucibleRes] = await Promise.all([
        api.get('/health').catch(() => null),
        api.get('/state').catch(() => null),
        api.get('/instructors/latest').catch(() => null),
        api.get('/progress/summary').catch(() => null),
        api.get('/state/crucible-index').catch(() => null),
      ]);

      if (healthRes?.data) setHealth(healthRes.data);
      if (stateRes?.data?.data?.state) setState(stateRes.data.data.state);
      if (instructorRes?.data?.data?.message) setInstructorMessage(instructorRes.data.data.message);
      if (summaryRes?.data?.data) setProgressSummary(summaryRes.data.data);
      if (crucibleRes?.data?.data) setCrucibleData(crucibleRes.data.data);
    } catch (err) {
      console.warn('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [togglesSig]);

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

  const showBodyweightHabit = isFeatureEnabled('bodyweight');
  const showChessHabit = isFeatureEnabled('chess');
  const languagesEnabled = isFeatureEnabled('languages');
  const writingEnabled = isFeatureEnabled('languages.write');
  const showLanguagesHabit = languagesEnabled;
  const visibleMiniApps = MINI_APPS.filter((app) => isFeatureEnabled(app.key));

  const totalLoggedEvents = progressSummary?.totalEvents ?? 0;
  const streaks = progressSummary?.streaks || { currentStreak: 0, longestStreak: 0, totalActiveDays: 0 };
  const todayModules = progressSummary?.todayModules || [];
  const languageOrWritingToday = todayModules.some((m) => ['languages', 'igbo', 'writing'].includes(m));
  const recentEvents = progressSummary?.recentEvents || [];

  const tz = user?.timezone || 'Africa/Lagos';
  const liveClockFormatted = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(liveNowMs || Date.now()));

  return (
    <div data-testid="dashboard-page" className="space-y-8 animate-fade-in font-mono">
      {/* Trainee Live Briefing Header */}
      <div
        data-testid="dashboard-hero-card"
        className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 sm:p-8 shadow-card transition-all hover:shadow-elevation"
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-widest text-slate-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Day {dayNumber}</span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span data-testid="dashboard-live-clock" className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold">
                <Clock className="w-3.5 h-3.5 text-orange-500" />
                {liveClockFormatted} ({tz})
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome back, {user?.name || 'Trainee'}.
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl font-sans leading-relaxed">
              {totalLoggedEvents > 0
                ? `Day ${dayNumber} operational — ${totalLoggedEvents} logged event${totalLoggedEvents === 1 ? '' : 's'} across ${streaks.totalActiveDays || 0} active day${(streaks.totalActiveDays || 0) === 1 ? '' : 's'} (current streak: ${streaks.currentStreak || 0}d).`
                : `Day ${dayNumber} active — start any block below to record real telemetry and keep your adaptive plan balanced.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/cs"
              data-testid="dashboard-open-mentor-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Open CS Mentor</span>
            </Link>
            <button
              type="button"
              disabled={isDayClosed || closingDay}
              onClick={() => setShowDebriefModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-orange-500 text-xs font-semibold disabled:opacity-50 transition-colors"
            >
              <Moon className="w-3.5 h-3.5 text-orange-500" />
              <span>{isDayClosed ? 'Day Closed' : 'Close Day'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary Command Grid: Real Crucible Pressure Index + Today's Plan & Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <CrucibleIndexCard crucibleIndex={crucibleData?.index} loading={loading} />
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Today's Cross-Module Plan */}
          <div
            data-testid="dashboard-today-plan"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-5 shadow-card space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <CheckSquare className="w-4 h-4 text-emerald-500" />
                <span>Today&apos;s Assembled Plan</span>
              </div>
              <span className="text-[10px] text-slate-400">
                {(crucibleData?.todayPlan || []).length} active tracks
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {(crucibleData?.todayPlan || []).map((item) => (
                <Link
                  key={item.moduleKey}
                  to={item.route}
                  className="block p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 hover:border-sky-500/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      {item.label}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {item.title}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-sans mt-0.5">
                    {item.detail}
                  </p>
                </Link>
              ))}
            </div>
          </div>

          {/* Upcoming Calendar Events (Next 72h) */}
          <div
            data-testid="dashboard-upcoming-calendar"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-5 shadow-card space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Calendar className="w-4 h-4 text-orange-500" />
                <span>Upcoming Calendar (72h)</span>
              </div>
              <Link to="/calendar" className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline">
                View Calendar →
              </Link>
            </div>
            {(crucibleData?.upcomingEvents || []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">
                No urgent commitments in the next 72 hours. Add events or reminders on your Calendar anytime.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {crucibleData.upcomingEvents.map((ev) => (
                  <div
                    key={ev._id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{ev.title}</span>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {ev.date} {ev.time || ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="dashboard-mini-apps-grid">
          {visibleMiniApps.map((app) => {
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
              {showBodyweightHabit && (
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
              )}

              {/* Chess (Chess Lab) */}
              {showChessHabit && (
                <div
                  data-testid="dashboard-checklist-chess"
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
                        Auto-completes when you play a match or solve a lesson
                      </span>
                    </div>
                  </Link>
                  <div
                    data-testid="dashboard-checklist-chess-toggle"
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
              )}

              {/* Languages & Writing Today (Live ProgressEvent signal) */}
              {showLanguagesHabit && (
                <Link
                  to="/languages"
                  data-testid="dashboard-checklist-languages"
                  className={`p-3 rounded-xl border transition-all duration-150 flex items-center justify-between ${
                    languageOrWritingToday
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Languages className="w-4 h-4 text-sky-500" />
                    <div>
                      <span
                        className={
                          languageOrWritingToday
                            ? 'font-semibold block text-xs'
                            : 'text-slate-600 dark:text-slate-400 block text-xs'
                        }
                      >
                        {writingEnabled
                          ? 'Languages & French Write'
                          : 'Languages Studio'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-sans block">
                        {languageOrWritingToday
                          ? 'Auto-verified from today’s progress events'
                          : 'Pending today — open active practice studio'}
                      </span>
                    </div>
                  </div>
                  {languageOrWritingToday ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </Link>
              )}

              {!showBodyweightHabit && !showChessHabit && !showLanguagesHabit && (
                <div className="p-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 font-sans">
                  Optional habit modules are currently hidden. Manage them anytime in Settings.
                </div>
              )}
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
        <InstructorCard
          type="mentor"
          title="The Mentor"
          subtitle="Socratic • Supportive"
          quote={instructorMessage?.mentor || 'Observe your baseline with objectivity. Progress requires patience, discipline, and uncompromising sleep.'}
          isFallback={instructorMessage?.isFallback}
          fallbackReason={instructorMessage?.fallbackReason}
          model={instructorMessage?.model}
        />

        {/* Drill Instructor Card */}
        <InstructorCard
          type="drill"
          title="The Drill Instructor"
          subtitle="Blunt • Demanding"
          quote={instructorMessage?.drill || `Your quota is ${csQuota} topics today. Stop browsing and execute with precision.`}
          isFallback={instructorMessage?.isFallback}
          fallbackReason={instructorMessage?.fallbackReason}
          model={instructorMessage?.model}
        />
      </div>

      {/* Live Activity Ledger & Streaks (Unified Progress Events) */}
      <div
        data-testid="dashboard-live-telemetry"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-card space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>Live Activity Ledger</span>
          </div>
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-sky-600 dark:text-sky-400 hover:underline"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Open Activity Calendar</span>
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
            <div className="text-[10px] uppercase text-slate-400">Current Streak</div>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {streaks.currentStreak ?? 0}d
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
            <div className="text-[10px] uppercase text-slate-400">Best Streak</div>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {streaks.longestStreak ?? 0}d
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
            <div className="text-[10px] uppercase text-slate-400">Active Days</div>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {streaks.totalActiveDays ?? 0}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
            <div className="text-[10px] uppercase text-slate-400">Logged Events</div>
            <div data-testid="dashboard-total-events" className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {totalLoggedEvents}
            </div>
          </div>
        </div>

        {recentEvents.length === 0 ? (
          <div
            data-testid="dashboard-empty-events"
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 text-xs font-sans text-slate-500 dark:text-slate-400"
          >
            No sessions logged yet. Launch any module above to populate real telemetry and daily streaks.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {recentEvents.slice(0, 4).map((evt, idx) => (
              <div
                key={evt._id || evt.dedupeKey || idx}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold uppercase text-[10px] shrink-0">
                    {evt.module}
                  </span>
                  <span className="truncate text-slate-700 dark:text-slate-200">{evt.kind}</span>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {evt.localDate} {evt.localTime || ''}
                </span>
              </div>
            ))}
          </div>
        )}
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

          {/* Day 1: CS, Cognitive Drills & Body Forge */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <div className="flex-1 flex items-center justify-between">
              <span className="font-semibold">Day 1: CS Rebuild, Cognitive Drills & Body Forge</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 font-bold">
                Unlocked
              </span>
            </div>
          </div>

          {/* Day 4: Languages */}
          {isFeatureEnabled('languages') && (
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
                <span>Day 4: Languages (French, English & Igbo Studio)</span>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                  {dayNumber >= 4 || state?.unlockAll ? 'Unlocked' : 'Locked'}
                </span>
              </div>
            </div>
          )}

          {/* Day 8: Chess */}
          {isFeatureEnabled('chess') && (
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
                <span>Day 8: Chess Lab (Bots, GM Characters & Analysis)</span>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                  {dayNumber >= 8 || state?.unlockAll ? 'Unlocked' : 'Locked'}
                </span>
              </div>
            </div>
          )}

          {/* Day 11: French Writing & Dictation Studio inside Languages */}
          {isFeatureEnabled('languages.write') && (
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
                <span>Day 11: Writing & Long-Story Dictation Studio</span>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                  {dayNumber >= 11 || state?.unlockAll ? 'Unlocked' : 'Locked'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
