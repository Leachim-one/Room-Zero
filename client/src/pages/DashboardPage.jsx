import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useModuleRegistry } from '../modules/navigation/ModuleRegistryContext';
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
  Calendar,
  MessageSquare,
  Clock,
  CheckSquare,
} from 'lucide-react';
import { MINI_APPS } from '../config/miniApps';
import { DashboardSkeleton } from '../components/Skeleton';
import CrucibleIndexCard from '../components/CrucibleIndexCard';
import { InstructorCard } from '../components/InstructorCard';
import TimePressureChip from '../components/TimePressureChip';
import TodaysWhyWidget from '../modules/motivation/TodaysWhyWidget';
import ConquestNextStepCard from '../modules/conquest/ConquestNextStepCard';
import TreasuryQuickAddCard from '../modules/treasury/TreasuryQuickAddCard';
import CurrentBookCard from '../modules/library/CurrentBookCard';

export const DashboardPage = () => {
  const { user } = useAuth();
  const toast = useToast();
  const { epochMs: liveNowMs } = useNow(30000);
  const { effectiveDisabledFeatureIds, isFeatureEnabled } = useFeatureToggles();
  const { isModuleEnabled } = useModuleRegistry();
  const showVenturesCard = isModuleEnabled('conquest');
  const showTreasuryCard = isModuleEnabled('treasury');
  const showReadingCard = isModuleEnabled('library');
  const showGrowthSection = showVenturesCard || showTreasuryCard || showReadingCard;
  const togglesSig = (effectiveDisabledFeatureIds || []).join(',');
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
      const [stateRes, instructorRes, summaryRes, crucibleRes] = await Promise.all([
        api.get('/state').catch(() => null),
        api.get('/instructors/latest').catch(() => null),
        api.get('/progress/summary').catch(() => null),
        api.get('/state/crucible-index').catch(() => null),
      ]);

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
    <div data-testid="dashboard-page" className="space-y-8 animate-fade-in min-w-0">
      {/* Trainee Live Briefing Header */}
      <header
        data-testid="dashboard-hero-card"
        className="relative rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)]"
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 min-w-0">
          <div className="space-y-2 w-full min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="w-2 h-2 rounded-full bg-[var(--success)]" aria-hidden="true" />
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">Day {dayNumber}</span>
              <span className="text-[var(--border-strong)]" aria-hidden="true">•</span>
              <span
                data-testid="dashboard-live-clock"
                className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[var(--text-secondary)] font-medium"
              >
                <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                {liveClockFormatted} ({tz})
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
              Welcome back, {user?.name || 'Trainee'}.
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              {totalLoggedEvents > 0
                ? `Day ${dayNumber} operational: ${totalLoggedEvents} logged event${totalLoggedEvents === 1 ? '' : 's'} across ${streaks.totalActiveDays || 0} active day${(streaks.totalActiveDays || 0) === 1 ? '' : 's'} (current streak: ${streaks.currentStreak || 0}d).`
                : `Day ${dayNumber} active. Start any block below to record real telemetry and keep your adaptive plan balanced.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 w-full sm:w-auto">
            <Link
              to="/cs"
              data-testid="dashboard-open-mentor-btn"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold transition-colors flex-1 sm:flex-initial focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Open CS Mentor</span>
            </Link>
            <button
              type="button"
              disabled={isDayClosed || closingDay}
              onClick={() => setShowDebriefModal(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] text-sm font-semibold disabled:opacity-50 transition-colors flex-1 sm:flex-initial focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Moon className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>{isDayClosed ? 'Day Closed' : 'Close Day'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* SECTION 1: TODAY'S FOCUS */}
      <section aria-labelledby="section-todays-focus" className="space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
          <h2
            id="section-todays-focus"
            className="font-mono text-xs uppercase tracking-[0.12em] font-semibold text-[var(--text-tertiary)]"
          >
            Today&apos;s Focus
          </h2>
          <span className="text-xs text-[var(--text-tertiary)] font-mono">
            Anchor &amp; Daily Plan
          </span>
        </div>

        {/* Motivation Anchor: Today's Why (hidden when engine is off) */}
        <TodaysWhyWidget />

        {/* Primary Command Grid: Crucible Pressure Index + Pace, Plan & Calendar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 min-w-0">
            <CrucibleIndexCard crucibleIndex={crucibleData?.index} loading={loading} />
          </div>

          <div className="lg:col-span-5 flex flex-col gap-5 min-w-0">
            <TimePressureChip
              pressurePct={Math.round(100 / (state?.tracks?.maths?.timeScale || 1))}
              variant="compact"
              testId="dashboard-pressure-meter"
            />

            {/* Today's Cross-Module Plan */}
            <div
              data-testid="dashboard-today-plan"
              className="flex-1 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                  <CheckSquare className="w-4 h-4 text-[var(--success)] shrink-0" />
                  <span>Today&apos;s Assembled Plan</span>
                </div>
                <span className="text-xs font-mono tabular-nums text-[var(--text-tertiary)]">
                  {(crucibleData?.todayPlan || []).length} active tracks
                </span>
              </div>

              <div className="space-y-2.5">
                {(crucibleData?.todayPlan || []).map((item) => (
                  <Link
                    key={item.moduleKey}
                    to={item.route}
                    className="block min-h-[44px] p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--accent)]">
                        {item.label}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] mt-1">
                      {item.title}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      {item.detail}
                    </p>
                  </Link>
                ))}
              </div>
            </div>

            {/* Upcoming Calendar Events (Next 72h) */}
            <div
              data-testid="dashboard-upcoming-calendar"
              className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                  <Calendar className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Upcoming Calendar (72h)</span>
                </div>
                <Link
                  to="/calendar"
                  className="inline-flex items-center min-h-[44px] px-2.5 rounded-[8px] text-xs font-semibold text-[var(--accent)] hover:underline shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                >
                  View Calendar →
                </Link>
              </div>
              {(crucibleData?.upcomingEvents || []).length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  No urgent commitments in the next 72 hours. Add events or reminders on your Calendar anytime.
                </p>
              ) : (
                <div className="space-y-2">
                  {crucibleData.upcomingEvents.map((ev) => (
                    <div
                      key={ev._id}
                      className="flex items-center justify-between gap-2 min-h-[44px] px-3.5 py-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                    >
                      <span className="text-sm font-medium text-[var(--text-primary)] truncate">{ev.title}</span>
                      <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                        {ev.date} {ev.time || ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: TRAINING & LEARNING EXECUTION */}
      <section aria-labelledby="section-training-learning" className="space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
          <h2
            id="section-training-learning"
            className="font-mono text-xs uppercase tracking-[0.12em] font-semibold text-[var(--text-tertiary)]"
          >
            Training &amp; Learning
          </h2>
          <span className="text-xs text-[var(--text-tertiary)] tabular-nums font-mono">
            {state?.unlockAll ? 'All modules unlocked' : `Day ${dayNumber} clearance`}
          </span>
        </div>

        {/* Debrief Adaptation Banner */}
        {debriefResult && (
          <div className="p-4 sm:p-5 rounded-[14px] border border-[var(--border-default)] bg-[var(--warning-soft)] text-[var(--text-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
            <div className="space-y-1">
              <span className="font-display text-sm font-semibold block">
                Daily summary: {debriefResult.outcome}
              </span>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                Topics cleared: {debriefResult.topicsDone} | Quota: {debriefResult.previousQuota} →{' '}
                <span className="font-semibold text-[var(--text-primary)]">{debriefResult.newQuota}</span> | Streak:{' '}
                {debriefResult.previousStreak} → <span className="font-semibold text-[var(--text-primary)]">{debriefResult.newStreak}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDebriefResult(null)}
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs shrink-0 transition-colors"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* CS Quota & Daily Checklist Grid (Equal Height Row) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {/* CS Track Snapshot */}
          <div className="h-full rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Computer Science Track
                </span>
                <span className="px-2.5 py-0.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--success-soft)] text-[var(--success)] text-xs font-semibold tabular-nums">
                  Level {state?.csTrack?.currentLevelId?.toUpperCase() || 'L0'}
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[var(--text-secondary)]">Daily Quota Target</span>
                    <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                      {topicsDone} / {csQuota} topics
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--success)] transition-all duration-700 ease-out"
                      style={{ width: `${Math.min(100, (topicsDone / csQuota) * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)]">Quota Streak</span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--accent)]">
                    {csStreak} / 3 days
                  </span>
                </div>
              </div>
            </div>

            <Link
              to="/cs"
              className="mt-5 w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold transition-colors flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <span>Open CS Curriculum</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>

          {/* Daily Self-Logged Habits Checklist */}
          <div className="h-full rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Habit Disciplines
                </span>
                <span className="text-xs text-[var(--text-tertiary)]">Daily habits</span>
              </div>

              <div className="space-y-2.5">
                {showBodyweightHabit && (
                  <div
                    className={`p-3 rounded-[12px] border transition-colors flex items-center justify-between gap-2 ${
                      checklist.bodyweight
                        ? 'border-[var(--success)] bg-[var(--success-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <Link
                      to="/bodyweight"
                      className="flex items-center gap-2.5 flex-1 min-w-0 min-h-[44px] hover:text-[var(--accent)] transition-colors"
                    >
                      <Dumbbell className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <div className="min-w-0">
                        <span className={`block text-xs sm:text-sm ${checklist.bodyweight ? 'font-semibold' : 'font-medium'} text-[var(--text-primary)]`}>
                          Body Forge (Bodyweight Training)
                        </span>
                        <span className="text-xs text-[var(--text-secondary)] block leading-snug">
                          Auto-completes when you log a workout session
                        </span>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleToggleChecklist('bodyweight', checklist.bodyweight)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] hover:bg-[var(--bg-elevated)] transition-colors shrink-0"
                      aria-label="Toggle Body Forge habit"
                      title="Toggle status"
                    >
                      {checklist.bodyweight ? (
                        <CheckCircle2 className="w-5 h-5" style={{ color: 'var(--success)' }} />
                      ) : (
                        <Circle className="w-5 h-5 text-[var(--text-tertiary)]" />
                      )}
                    </button>
                  </div>
                )}

                {showChessHabit && (
                  <div
                    data-testid="dashboard-checklist-chess"
                    className={`p-3 rounded-[12px] border transition-colors flex items-center justify-between gap-2 ${
                      checklist.chess
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                    }`}
                    style={
                      checklist.chess
                        ? { backgroundColor: 'var(--success-soft)', borderColor: 'var(--success)' }
                        : undefined
                    }
                  >
                    <Link
                      to="/chess"
                      className="flex items-center gap-2.5 flex-1 min-w-0 min-h-[44px] hover:text-[var(--accent)] transition-colors"
                    >
                      <Crown className="w-4 h-4 text-[var(--success)] shrink-0" />
                      <div className="min-w-0">
                        <span className={`block text-xs sm:text-sm ${checklist.chess ? 'font-semibold' : 'font-medium'} text-[var(--text-primary)]`}>
                          Chess Lab (Tactics / Chess)
                        </span>
                        <span className="text-xs text-[var(--text-secondary)] block leading-snug">
                          Auto-completes when you play a match or solve a lesson
                        </span>
                      </div>
                    </Link>
                    <button
                      type="button"
                      data-testid="dashboard-checklist-chess-toggle"
                      onClick={() => handleToggleChecklist('chess', checklist.chess)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] hover:bg-[var(--bg-elevated)] transition-colors shrink-0"
                      aria-label="Toggle Chess habit"
                      title="Toggle status"
                    >
                      {checklist.chess ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--success)]" />
                      ) : (
                        <Circle className="w-5 h-5 text-[var(--text-tertiary)]" />
                      )}
                    </button>
                  </div>
                )}

                {showLanguagesHabit && (
                  <Link
                    to="/languages"
                    data-testid="dashboard-checklist-languages"
                    className={`p-3 rounded-[12px] border transition-colors flex items-center justify-between gap-2 min-h-[56px] ${
                      languageOrWritingToday
                        ? 'border-[var(--success)] bg-[var(--success-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Languages className="w-4 h-4 text-[var(--info)] shrink-0" />
                      <div className="min-w-0">
                        <span className="font-medium text-xs sm:text-sm text-[var(--text-primary)] block">
                          {writingEnabled ? 'Languages & French Write' : 'Languages Studio'}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)] block leading-snug">
                          {languageOrWritingToday
                            ? 'Auto-verified from today’s progress events'
                            : 'Pending today: open active practice studio'}
                        </span>
                      </div>
                    </div>
                    <div className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0">
                      {languageOrWritingToday ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--success)] shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-[var(--text-tertiary)] shrink-0" />
                      )}
                    </div>
                  </Link>
                )}

                {!showBodyweightHabit && !showChessHabit && !showLanguagesHabit && (
                  <div className="p-3.5 rounded-[12px] border border-dashed border-[var(--border-default)] text-xs text-[var(--text-secondary)]">
                    Optional habit modules are currently hidden. Manage them anytime in Settings.
                  </div>
                )}
              </div>
            </div>

            <span className="text-xs text-[var(--text-tertiary)] mt-4 block">
              Resets automatically at midnight ({user?.timezone || 'Africa/Lagos'})
            </span>
          </div>

          {/* End-of-Day Debrief Module */}
          <div className="h-full rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Crucible Day Close
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-[6px] border border-[var(--border-subtle)] text-xs font-medium ${
                    isDayClosed
                      ? 'bg-[var(--success-soft)] text-[var(--success)]'
                      : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                  }`}
                >
                  {isDayClosed ? 'Day Finalized' : 'Day Active'}
                </span>
              </div>

              <div className="text-sm space-y-3 text-[var(--text-secondary)]">
                <p className="leading-relaxed">
                  Closing the day triggers the adaptation algorithm. Your performance directly adjusts your quota and streak.
                </p>
                <div className="p-3.5 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs space-y-1.5 font-mono tabular-nums text-[var(--text-secondary)]">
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
              className="mt-5 w-full min-h-[44px] py-2.5 px-4 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-sm font-semibold text-[var(--text-primary)] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Moon className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>{isDayClosed ? 'Day Already Closed' : 'Initiate Day Close'}</span>
            </button>
          </div>
        </div>

        {/* Super-App Mini-App Grid Launcher */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
            <Layers className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Crucible Mini-App Launcher</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch" data-testid="dashboard-mini-apps-grid">
            {visibleMiniApps.map((app) => {
              const isUnlocked = state?.unlockAll || dayNumber >= app.unlockDay;
              const isAvailable = app.status === 'active';

              const card = (
                <div
                  className={`p-5 rounded-[14px] border transition-colors h-full flex flex-col justify-between ${
                    isAvailable
                      ? 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] shadow-[var(--shadow-sm)] cursor-pointer'
                      : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] opacity-75 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-medium px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {app.category}
                      </span>
                      <span
                        className={`text-xs font-medium px-2.5 py-0.5 rounded-[6px] border ${
                          !isAvailable
                            ? 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-tertiary)]'
                            : isUnlocked
                            ? 'bg-[var(--success-soft)] border-[var(--border-subtle)] text-[var(--success)]'
                            : 'bg-[var(--warning-soft)] border-[var(--border-subtle)] text-[var(--warning)]'
                        }`}
                      >
                        {!isAvailable
                          ? 'Coming soon'
                          : isUnlocked
                          ? 'Active'
                          : `Unlocks Day ${app.unlockDay}`}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-semibold text-[var(--text-primary)] mb-1">
                      {app.name}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {app.tagline}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs font-medium">
                    <span className="text-[var(--text-secondary)]">
                      {isAvailable ? 'Launch Module' : 'In Development'}
                    </span>
                    {isAvailable ? (
                      <ArrowRight className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    ) : (
                      <Lock className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                    )}
                  </div>
                </div>
              );

              return isAvailable ? (
                <Link key={app.key} to={app.route} className="block min-h-[44px] h-full focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded-[14px]">
                  {card}
                </Link>
              ) : (
                <div key={app.key} className="h-full">{card}</div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 3: ACTIVE TRACKS & LIFE (Balanced responsive card row) */}
      {showGrowthSection && (
        <section aria-labelledby="section-active-tracks" className="space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
            <h2
              id="section-active-tracks"
              className="font-mono text-xs uppercase tracking-[0.12em] font-semibold text-[var(--text-tertiary)]"
            >
              Active Tracks &amp; Life
            </h2>
            <span className="text-xs text-[var(--text-tertiary)] font-mono">
              Ventures · Finance · Reading
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
            {showVenturesCard && <ConquestNextStepCard />}
            {showTreasuryCard && <TreasuryQuickAddCard />}
            {showReadingCard && <CurrentBookCard />}
          </div>
        </section>
      )}

      {/* Confirmation Modal for Day Close */}
      {showDebriefModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-lg)] space-y-4">
            <div className="flex items-center gap-2 text-[var(--warning)] font-display text-base font-semibold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Confirm Crucible Day Close</span>
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              You have completed <strong className="text-[var(--text-primary)] font-mono tabular-nums">{topicsDone}</strong> of your{' '}
              <strong className="text-[var(--text-primary)] font-mono tabular-nums">{csQuota}</strong> topic quota today.
              Closing the day is irreversible for today.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDebriefModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={closingDay}
                onClick={handleCloseDay}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {closingDay ? 'Evaluating...' : 'Confirm & Close Day'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: COACHING, TELEMETRY & PROGRESSION */}
      <section aria-labelledby="section-telemetry-coaching" className="space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
          <h2
            id="section-telemetry-coaching"
            className="font-mono text-xs uppercase tracking-[0.12em] font-semibold text-[var(--text-tertiary)]"
          >
            Coaching &amp; Telemetry
          </h2>
          <span className="text-xs text-[var(--text-tertiary)] font-mono">
            Overseers &amp; History
          </span>
        </div>

        {/* Overseers Feed */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          <InstructorCard
            type="mentor"
            title="The Mentor"
            subtitle="Socratic • Supportive"
            quote={instructorMessage?.mentor || 'Observe your baseline with objectivity. Progress requires patience, discipline, and uncompromising sleep.'}
            isFallback={instructorMessage?.isFallback}
            fallbackReason={instructorMessage?.fallbackReason}
            model={instructorMessage?.model}
          />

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
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
            <Flame className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Live Activity Ledger</span>
          </div>
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-[8px] text-xs font-semibold text-[var(--accent)] hover:underline shrink-0"
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>Open Activity Calendar</span>
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-tertiary)]">Current Streak</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {streaks.currentStreak ?? 0}d
            </div>
          </div>
          <div className="p-3.5 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-tertiary)]">Best Streak</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {streaks.longestStreak ?? 0}d
            </div>
          </div>
          <div className="p-3.5 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-tertiary)]">Active Days</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {streaks.totalActiveDays ?? 0}
            </div>
          </div>
          <div className="p-3.5 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-tertiary)]">Logged Events</div>
            <div
              data-testid="dashboard-total-events"
              className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5"
            >
              {totalLoggedEvents}
            </div>
          </div>
        </div>

        {recentEvents.length === 0 ? (
          <div
            data-testid="dashboard-empty-events"
            className="p-4 rounded-[12px] bg-[var(--bg-inset)] border border-dashed border-[var(--border-default)] text-sm text-[var(--text-secondary)]"
          >
            No sessions logged yet. Launch any module above to populate real telemetry and daily streaks.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {recentEvents.slice(0, 4).map((evt, idx) => (
              <div
                key={evt._id || evt.dedupeKey || idx}
                className="flex items-center justify-between gap-2 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded-[6px] bg-[var(--info-soft)] text-[var(--info)] font-medium text-xs shrink-0">
                    {evt.module}
                  </span>
                  <span className="truncate text-sm text-[var(--text-primary)]">{evt.kind}</span>
                </div>
                <span className="text-xs font-mono tabular-nums text-[var(--text-tertiary)] shrink-0">
                  {evt.localDate} {evt.localTime || ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Crucible Track Unlock Timeline */}
      <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)]">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
            <Zap className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Crucible Track Unlock Timeline</span>
          </div>
          <span className="text-xs text-[var(--text-tertiary)] tabular-nums">Day {dayNumber} active</span>
        </div>

        <div className="space-y-2.5 text-sm">
          {state?.unlockAll && (
            <div className="p-3.5 mb-2 rounded-[10px] bg-[var(--info-soft)] border border-[var(--border-subtle)] text-[var(--info)] flex items-center gap-2 text-xs sm:text-sm">
              <Zap className="w-4 h-4 shrink-0" />
              <span>Test mode: everything unlocked. All tracks permitted regardless of trainee day.</span>
            </div>
          )}

          <div className="flex items-center gap-3 p-3.5 rounded-[12px] bg-[var(--success-soft)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--success)]" />
            <div className="flex-1 flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">Day 1: CS Rebuild, Cognitive Drills & Body Forge</span>
              <span className="text-xs px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-medium text-[var(--success)]">
                Unlocked
              </span>
            </div>
          </div>

          {isFeatureEnabled('languages') && (
            <div
              className={`flex items-center gap-3 p-3.5 rounded-[12px] border transition-colors ${
                dayNumber >= 4 || state?.unlockAll
                  ? 'bg-[var(--success-soft)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                  : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {dayNumber >= 4 || state?.unlockAll ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--success)]" />
              ) : (
                <Lock className="w-4 h-4 shrink-0 text-[var(--warning)]" />
              )}
              <div className="flex-1 flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">Day 4: Languages (French, English & Igbo Studio)</span>
                <span className="text-xs px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-medium">
                  {dayNumber >= 4 || state?.unlockAll ? 'Unlocked' : 'Locked'}
                </span>
              </div>
            </div>
          )}

          {isFeatureEnabled('chess') && (
            <div
              className={`flex items-center gap-3 p-3.5 rounded-[12px] border transition-colors ${
                dayNumber >= 8 || state?.unlockAll
                  ? 'bg-[var(--success-soft)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                  : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {dayNumber >= 8 || state?.unlockAll ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--success)]" />
              ) : (
                <Lock className="w-4 h-4 shrink-0 text-[var(--warning)]" />
              )}
              <div className="flex-1 flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">Day 8: Chess Lab (Bots, GM Characters & Analysis)</span>
                <span className="text-xs px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-medium">
                  {dayNumber >= 8 || state?.unlockAll ? 'Unlocked' : 'Locked'}
                </span>
              </div>
            </div>
          )}

          {isFeatureEnabled('languages.write') && (
            <div
              className={`flex items-center gap-3 p-3.5 rounded-[12px] border transition-colors ${
                dayNumber >= 11 || state?.unlockAll
                  ? 'bg-[var(--success-soft)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                  : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {dayNumber >= 11 || state?.unlockAll ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--success)]" />
              ) : (
                <Lock className="w-4 h-4 shrink-0 text-[var(--warning)]" />
              )}
              <div className="flex-1 flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">Day 11: Writing & Long-Story Dictation Studio</span>
                <span className="text-xs px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-medium">
                  {dayNumber >= 11 || state?.unlockAll ? 'Unlocked' : 'Locked'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
      </section>
    </div>
  );
};

export default DashboardPage;
