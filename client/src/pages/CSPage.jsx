import React, { useState, useEffect, useMemo } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { CSSkeleton } from '../components/Skeleton';
import {
  CheckCircle2,
  Circle,
  Clock,
  Briefcase,
  AlertCircle,
  ChevronRight,
  Sparkles,
  Layers,
  Award,
  ChevronDown,
  Terminal,
  BookOpen,
  Search,
  ExternalLink,
  Flame,
  Calendar,
  TrendingUp,
  Target,
  Lightbulb,
  Tag,
  Shield,
  Star,
  Zap,
  Cpu,
  Code,
  Bell,
} from 'lucide-react';
import SafeHtml from '../components/SafeHtml';
import ProjectReviewModal from '../components/ProjectReviewModal';
import ProjectBlueprintGallery from '../components/ProjectBlueprintGallery';
import CsMentorDrawer from '../components/cs/CsMentorDrawer';
import CsProfileAndLifePanel from '../components/cs/CsProfileAndLifePanel';
import CsProgressLedgerPanel from '../components/cs/CsProgressLedgerPanel';
import CsDirectionAndAuditPanel from '../components/cs/CsDirectionAndAuditPanel';
import CsOpportunityGatekeeperPanel from '../components/cs/CsOpportunityGatekeeperPanel';
import CsTimeCoachPanel from '../components/cs/CsTimeCoachPanel';
import CsTimerModals, { ActiveTimerMiniBar } from '../components/cs/CsTimerModals';
import CsBuildsAndQuestsPanel from '../components/cs/CsBuildsAndQuestsPanel';
import CsTopicBreakdownDrawer from '../components/cs/CsTopicBreakdownDrawer';
import CsNotificationsPanel from '../components/cs/CsNotificationsPanel';
import CsMindsetAndPathsPanel from '../components/cs/CsMindsetAndPathsPanel';
import CsCommandDashboardSection from '../components/cs/CsCommandDashboardSection';
import CsWealthLibraryMungerPanel from '../components/cs/CsWealthLibraryMungerPanel';
import { useCsFocusTimer } from '../hooks/useCsFocusTimer';

const TRACK_TABS = [
  { id: 'core', label: 'MERN Core', icon: Layers },
  { id: 'levelup', label: 'Level Up', icon: TrendingUp },
  { id: 'specialize', label: 'Specialize', icon: Terminal },
  { id: 'career', label: 'Career', icon: Briefcase },
  { id: 'boss', label: 'Final Boss', icon: Star },
  { id: 'blueprints', label: 'Project Blueprints', icon: Cpu },
  { id: 'mindset_paths', label: 'Command & Mindset', icon: Flame },
  { id: 'wealth_library', label: 'Ladder, Books & Models', icon: Award },
  { id: 'builds_quests', label: 'Builds & Quests', icon: Code },
  { id: 'time_coach', label: 'Focus & Coach', icon: Clock },
  { id: 'notifications', label: 'Lock-In Alerts', icon: Bell },
  { id: 'direction_audit', label: 'Direction & Audit', icon: Target },
  { id: 'gatekeeper', label: 'Gatekeeper', icon: Shield },
  { id: 'profile_life', label: 'Profile & Life', icon: BookOpen },
  { id: 'ledger', label: 'Progress Ledger', icon: Calendar },
];

export const CSPage = () => {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('core');
  const [selectedLevelId, setSelectedLevelId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const [expandedProjects, setExpandedProjects] = useState({});
  const [revealedHints, setRevealedHints] = useState({});
  const [seeding, setSeeding] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState(null);
  const [reviewingProject, setReviewingProject] = useState(null);
  const [mentorOpen, setMentorOpen] = useState(false);
  const [breakdownTarget, setBreakdownTarget] = useState(null);
  const [projectSeedFromBreakdown, setProjectSeedFromBreakdown] = useState('');
  const [unreadAlert, setUnreadAlert] = useState({ count: 0, latest: null });
  const [commandRefreshKey, setCommandRefreshKey] = useState(0);
  const focusTimer = useCsFocusTimer({
    levelsOverview: data?.levelsOverview || [],
    todaysMission: data?.todaysMission || null,
  });

  const fetchCurriculum = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/curriculum/current');
      setData(res.data.data);
      if (!selectedLevelId && res.data.data.currentLevel) {
        setSelectedLevelId(res.data.data.currentLevel.levelId);
      }
    } catch (err) {
      setError(err.message || 'Failed to load curriculum track.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurriculum();
    api
      .get('/cs-mentor/notifications')
      .then((res) => {
        const d = res.data?.data;
        if (d) {
          setUnreadAlert({
            count: d.unreadCount || 0,
            latest: (d.logs || []).find((l) => !l.readAt) || null,
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleSeedNow = async () => {
    try {
      setSeeding(true);
      await api.post('/curriculum/seed');
      toast.success('Curriculum database successfully seeded!');
      await fetchCurriculum();
    } catch (err) {
      toast.error(err.message || 'Failed to seed curriculum');
    } finally {
      setSeeding(false);
    }
  };

  const handleToggle = async (itemId, itemType, levelId, explicitNextState = null) => {
    if (togglingId) return;

    const isCurrentlyCompleted = Boolean(data?.completedItemMap?.[itemId]?.completed);
    const nextCompleted = explicitNextState !== null ? explicitNextState : !isCurrentlyCompleted;

    // Optimistic update
    const prevData = { ...data };
    setData((prev) => {
      const updatedMap = { ...prev.completedItemMap };
      if (nextCompleted) {
        updatedMap[itemId] = {
          completed: true,
          completedAt: new Date().toISOString(),
          levelId,
          itemType,
        };
      } else {
        delete updatedMap[itemId];
      }
      return { ...prev, completedItemMap: updatedMap };
    });

    try {
      setTogglingId(itemId);
      const res = await api.patch(`/progress/${itemId}`, {
        completed: nextCompleted,
        itemType,
        levelId,
      });

      if (res.data?.data?.levelCompleted) {
        setCelebration({
          levelId,
          nextLevelId: res.data.data.nextLevelId,
        });
        toast.success(`Level ${levelId.toUpperCase()} completed!`);
      }
      // Re-sync state in background to update missions & pace
      const syncRes = await api.get('/curriculum/current');
      setData(syncRes.data.data);
    } catch (err) {
      setData(prevData);
      toast.error(err.message || 'Failed to update progress');
    } finally {
      setTogglingId(null);
    }
  };

  const handleRevealHint = async (projectId, levelId) => {
    try {
      setRevealedHints((prev) => ({ ...prev, [projectId]: true }));
      await api.patch(`/curriculum/projects/${projectId}/hint`, { levelId });
      toast.info('Hint revealed. hintsUsed counter updated.');
      // Update local hint count
      setData((prev) => {
        const updatedMap = { ...prev.completedItemMap };
        const currentHints = updatedMap[projectId]?.hintsUsed || 0;
        updatedMap[projectId] = {
          ...(updatedMap[projectId] || {}),
          hintsUsed: currentHints + 1,
        };
        return { ...prev, completedItemMap: updatedMap };
      });
    } catch (err) {
      console.error('Failed to register hint reveal:', err);
    }
  };

  const toggleProjectExpand = (projectId) => {
    setExpandedProjects((prev) => ({
      ...prev,
      [projectId]: !prev[projectId],
    }));
  };

  // Filter levels for current tab
  const tabLevels = useMemo(() => {
    if (!data?.levelsOverview) return [];
    if (
      activeTab === 'blueprints' ||
      activeTab === 'profile_life' ||
      activeTab === 'ledger' ||
      activeTab === 'direction_audit' ||
      activeTab === 'gatekeeper' ||
      activeTab === 'time_coach' ||
      activeTab === 'builds_quests' ||
      activeTab === 'notifications' ||
      activeTab === 'mindset_paths' ||
      activeTab === 'wealth_library'
    ) {
      return [];
    }
    if (activeTab === 'boss') {
      return data.levelsOverview.filter((lvl) => lvl.isBoss || lvl.track === 'boss');
    }
    return data.levelsOverview.filter((lvl) => lvl.track === activeTab && !lvl.isBoss);
  }, [data, activeTab]);

  // Extract all unique tags, prioritizing flagship curriculum themes
  const allTags = useMemo(() => {
    if (!data?.levelsOverview) return [];
    const set = new Set();
    const priority = [
      'security',
      'scaling',
      'realtime',
      'portfolio',
      'auth',
      'architecture',
      'crypto',
      'queues',
      'interview',
    ];
    priority.forEach((t) => set.add(t));
    data.levelsOverview.forEach((lvl) => {
      (lvl.topics || []).forEach((t) => {
        (t.tags || []).forEach((tag) => set.add(tag));
      });
    });
    return Array.from(set).slice(0, 16);
  }, [data]);

  // Filtered levels based on search & tag
  const filteredLevels = useMemo(() => {
    if (!tabLevels) return [];
    let list = tabLevels;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((lvl) => {
        const inTitle = lvl.title.toLowerCase().includes(q);
        const inTagline = (lvl.tagline || '').toLowerCase().includes(q);
        const inTopics = (lvl.topics || []).some(
          (t) =>
            t.text.toLowerCase().includes(q) ||
            (t.tags || []).some((tag) => tag.toLowerCase().includes(q))
        );
        const inProjects = (lvl.projects || []).some(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.brief.toLowerCase().includes(q)
        );
        return inTitle || inTagline || inTopics || inProjects;
      });
    }
    if (selectedTag) {
      list = list.filter((lvl) =>
        (lvl.topics || []).some((t) => (t.tags || []).includes(selectedTag))
      );
    }
    return list;
  }, [tabLevels, searchQuery, selectedTag]);

  // Ensure selectedLevelId points to a valid level in current tab
  useEffect(() => {
    if (
      activeTab !== 'blueprints' &&
      activeTab !== 'profile_life' &&
      activeTab !== 'ledger' &&
      activeTab !== 'direction_audit' &&
      activeTab !== 'gatekeeper' &&
      filteredLevels.length > 0
    ) {
      const exists = filteredLevels.some((l) => l.levelId === selectedLevelId);
      if (!exists) {
        setSelectedLevelId(filteredLevels[0].levelId);
      }
    }
  }, [filteredLevels, selectedLevelId, activeTab]);

  if (loading && !data) {
    return <CSSkeleton />;
  }

  if (error || !data || !data.levelsOverview?.length) {
    return (
      <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm font-mono text-center max-w-lg mx-auto my-12 space-y-4 animate-fadeIn">
        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto">
          <BookOpen className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
          Curriculum Ready to Seed
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          The 34-level Computer Science rebuild curriculum with 357 topics, 71 projects, and Final Boss is ready to load.
        </p>
        <button
          type="button"
          onClick={handleSeedNow}
          disabled={seeding}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-xs font-bold uppercase tracking-wider disabled:opacity-50 transition-all flex items-center justify-center gap-2 mx-auto shadow-sm"
        >
          {seeding ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Seeding 34 Levels...</span>
            </>
          ) : (
            <span>Seed Curriculum Now</span>
          )}
        </button>
      </div>
    );
  }

  const {
    levelsOverview,
    completedItemMap,
    quota,
    todaysMission,
    paceInsights,
    overallProgress,
    currentLevel,
  } = data;

  const currentViewLevel =
    levelsOverview.find((lvl) => lvl.levelId === selectedLevelId) ||
    filteredLevels[0] ||
    levelsOverview[0];

  const totalLevelItems = currentViewLevel.totalTopics + currentViewLevel.totalProjects;
  const completedLevelItems = currentViewLevel.completedTopics + currentViewLevel.completedProjects;
  const levelPct = totalLevelItems > 0 ? Math.round((completedLevelItems / totalLevelItems) * 100) : 0;

  return (
    <div className="space-y-8 animate-fadeIn pb-16 font-mono">
      {/* Top Header & Track Telemetry */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-500 mb-1">
            <Layers className="w-4 h-4 text-sky-500" />
            <span>Track 01 // Computer Science & Systems · Generation 4 Individuality</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Software Engineering Rebuild
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
            34 Levels · 357 Topics · 71 Projects · 1 Final Boss. Built strictly around your personal skills and pace.
          </p>
        </div>

        {/* Global Progress, CS Quota Card & AI Mentor Dock Button */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            data-testid="open-cs-mentor-btn"
            onClick={() => setMentorOpen(true)}
            className="px-4 py-3 rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI Mentor</span>
          </button>
          {/* Overall Completion */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm flex items-center gap-4">
            <div>
              <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
                Overall Curriculum
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-base font-bold text-slate-900 dark:text-white">
                  {overallProgress.percent}%
                </span>
                <span className="text-[11px] text-slate-500">
                  ({overallProgress.completedItems}/{overallProgress.totalItems})
                </span>
              </div>
            </div>
            <div className="w-16 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-300"
                style={{ width: `${overallProgress.percent}%` }}
              />
            </div>
          </div>

          {/* Daily Quota Counter */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm flex items-center gap-4">
            <div>
              <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
                Daily Quota
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-white">
                {quota.topicsDoneToday} / {quota.dailyQuota}
              </span>
              <span className="text-[10px] text-slate-400 ml-1">topics</span>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-800"></div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
                Quota Streak
              </span>
              <span className="text-base font-bold text-amber-500">
                {quota.csStreak} / 3
              </span>
              <span className="text-[10px] text-slate-400 ml-1">days</span>
            </div>
          </div>
        </div>
      </div>

      {/* Today's Mission & Pace Insights Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Mission (2 Cols) */}
        <div className="lg:col-span-2 p-5 rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/5 via-transparent to-transparent shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-sky-500/20 pb-3">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-sky-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Today's Mission — {todaysMission.levelTitle}
              </h3>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold uppercase">
              Quota Target: {quota.dailyQuota} Topics
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <span className="text-[10px] text-slate-400 block uppercase font-bold mb-2">
                Next Unchecked Topics in Current Level
              </span>
              {todaysMission.topics.length === 0 ? (
                <p className="text-xs text-emerald-500 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  All topics in current level are completed! Great work.
                </p>
              ) : (
                <div className="space-y-2">
                  {todaysMission.topics.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => handleToggle(t.id, 'topic', todaysMission.levelId)}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 hover:border-sky-400 cursor-pointer flex items-start gap-3 transition-all"
                    >
                      <button
                        type="button"
                        disabled={togglingId === t.id}
                        className="mt-0.5 text-slate-400"
                      >
                        {completedItemMap[t.id]?.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                      <div className="flex-1">
                        <SafeHtml content={t.text} className="text-xs text-slate-800 dark:text-slate-200" />
                        {t.tags && t.tags.length > 0 && (
                          <div className="flex items-center gap-1 mt-1">
                            {t.tags.map((tag) => (
                              <span
                                key={tag}
                                className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {todaysMission.nextRequirement && (
              <div className="pt-2 border-t border-sky-500/10">
                <span className="text-[10px] text-slate-400 block uppercase font-bold mb-2">
                  Next Project Requirement: {todaysMission.nextRequirement.projectName}
                </span>
                <div
                  onClick={() =>
                    handleToggle(
                      todaysMission.nextRequirement.requirementId,
                      'requirement',
                      todaysMission.levelId
                    )
                  }
                  className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 hover:border-amber-500/60 cursor-pointer flex items-start gap-3 transition-all"
                >
                  <button
                    type="button"
                    disabled={togglingId === todaysMission.nextRequirement.requirementId}
                    className="mt-0.5 text-amber-500"
                  >
                    {completedItemMap[todaysMission.nextRequirement.requirementId]?.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Circle className="w-4 h-4 text-amber-500" />
                    )}
                  </button>
                  <SafeHtml
                    content={todaysMission.nextRequirement.text}
                    className="text-xs text-slate-800 dark:text-slate-200 flex-1"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Pace Insights Card (1 Col) */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Pace Insights
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Velocity:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {paceInsights.topicsPerDayAvg} topics / day
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-400">Core Topics Left:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {paceInsights.coreTopicsRemaining}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-400">Active Days Logged:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {paceInsights.activeDays} days
              </span>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-bold mb-1">
                Estimated Core Path Finish:
              </span>
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-2">
                <Calendar className="w-4 h-4 shrink-0" />
                <span>
                  {paceInsights.estimatedFinishDate
                    ? `${paceInsights.estimatedFinishDate} (${paceInsights.estimatedFinishDays} days)`
                    : 'Complete daily topics to calibrate'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Level Celebration Notification */}
      {celebration && (
        <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono text-xs flex items-center justify-between shadow-sm animate-pulse">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-emerald-500 shrink-0" />
            <div>
              <p className="font-bold uppercase tracking-wider">
                Level Complete: {celebration.levelId.toUpperCase()}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                All topics and projects cleared. Advancing to{' '}
                <span className="font-bold text-emerald-400">
                  {celebration.nextLevelId?.toUpperCase() || 'Next Sector'}
                </span>
                .
              </p>
            </div>
          </div>
          <button
            onClick={() => setCelebration(null)}
            className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold text-[11px] uppercase tracking-wider hover:bg-emerald-700"
          >
            Acknowledge
          </button>
        </div>
      )}

      {/* Unread Lock-In Urgency Alert Strip (shown only when unread notifications exist) */}
      {unreadAlert.count > 0 && unreadAlert.latest && activeTab !== 'notifications' && (
        <div
          data-testid="unread-lockin-banner"
          className="p-3.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3 text-xs animate-fadeIn"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-amber-500 shrink-0" />
            <div className="min-w-0">
              <span className="font-bold text-slate-900 dark:text-white mr-2">
                {unreadAlert.latest.title}
              </span>
              <span className="font-sans text-slate-600 dark:text-slate-300 truncate">
                ({unreadAlert.count} unread)
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold"
            >
              Open Alerts
            </button>
            <button
              type="button"
              onClick={async () => {
                await api.post(`/cs-mentor/notifications/${unreadAlert.latest._id}/read`).catch(() => {});
                setUnreadAlert({ count: 0, latest: null });
              }}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 font-bold"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Persistent Mini Timer Bar when studying/building inside another CS tab */}
      <ActiveTimerMiniBar
        focusTimer={focusTimer}
        showMiniBar={Boolean(focusTimer.timer && activeTab !== 'time_coach')}
        onOpenCoachTab={() => setActiveTab('time_coach')}
      />

      {/* Section 3.16 Compact Command Strip (expandable from anywhere in CS Track) */}
      {activeTab !== 'mindset_paths' && (
        <CsCommandDashboardSection
          expandedDefault={false}
          refreshKey={commandRefreshKey}
          onNavigateTab={(tabId) => setActiveTab(tabId)}
        />
      )}

      {/* Track Filter Tabs */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-1 scrollbar-thin">
          {TRACK_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setSelectedTag(null);
                }}
                className={`px-4 py-2.5 font-bold text-xs shrink-0 flex items-center gap-2 border-b-2 transition-all ${
                  isActive
                    ? 'border-sky-500 text-sky-500 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'wealth_library' ? (
          <CsWealthLibraryMungerPanel
            onProgressUpdated={() => setCommandRefreshKey((k) => k + 1)}
          />
        ) : activeTab === 'mindset_paths' ? (
          <CsMindsetAndPathsPanel onNavigateTab={(tabId) => setActiveTab(tabId)} />
        ) : activeTab === 'notifications' ? (
          <CsNotificationsPanel
            onInboxUpdated={(count, latest) =>
              setUnreadAlert({ count, latest: count > 0 ? latest : null })
            }
          />
        ) : activeTab === 'builds_quests' ? (
          <CsBuildsAndQuestsPanel
            initialTopicSeed={projectSeedFromBreakdown}
            onOpenBreakdown={(target) => setBreakdownTarget(target)}
          />
        ) : activeTab === 'time_coach' ? (
          <CsTimeCoachPanel
            focusTimer={focusTimer}
            levelsOverview={levelsOverview}
            todaysMission={todaysMission}
          />
        ) : activeTab === 'direction_audit' ? (
          <CsDirectionAndAuditPanel onCurriculumUpdated={fetchCurriculum} />
        ) : activeTab === 'gatekeeper' ? (
          <CsOpportunityGatekeeperPanel />
        ) : activeTab === 'profile_life' ? (
          <CsProfileAndLifePanel />
        ) : activeTab === 'ledger' ? (
          <CsProgressLedgerPanel levelsOverview={levelsOverview} />
        ) : activeTab === 'blueprints' ? (
          <ProjectBlueprintGallery
            levelsOverview={levelsOverview}
            completedItemMap={completedItemMap}
            togglingId={togglingId}
            handleToggle={handleToggle}
            onOpenReview={(project, levelId) => setReviewingProject({ project, levelId })}
            onJumpToLevel={(lvlId, track) => {
              setActiveTab(track);
              setSelectedLevelId(lvlId);
            }}
            revealedHints={revealedHints}
            onRevealHint={handleRevealHint}
          />
        ) : (
          <>
            {/* Search & Tag Filter Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search topics, projects, or tags..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>

              {/* Quick Tag Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                <span className="text-[10px] text-slate-400 uppercase font-bold flex items-center gap-1 shrink-0 mr-1">
                  <Tag className="w-3 h-3" /> Filter:
                </span>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => setSelectedTag(null)}
                    className="px-2 py-1 rounded-lg text-[10px] bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 font-bold shrink-0"
                  >
                    Clear #{selectedTag}
                  </button>
                )}
                {allTags.map((tag) => {
                  const isSecurity = tag === 'security' || tag === 'auth' || tag === 'crypto';
                  const isScaling = tag === 'scaling' || tag === 'queues' || tag === 'architecture';
                  const isRealtime = tag === 'realtime';
                  const isPortfolio = tag === 'portfolio';

                  let tagPillClass = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white';
                  if (selectedTag === tag) {
                    tagPillClass = 'bg-sky-500 text-white font-bold';
                  } else if (isSecurity) {
                    tagPillClass = 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
                  } else if (isScaling) {
                    tagPillClass = 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20';
                  } else if (isRealtime) {
                    tagPillClass = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20';
                  } else if (isPortfolio) {
                    tagPillClass = 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20';
                  }

                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                      className={`px-2 py-1 rounded-lg text-[10px] shrink-0 transition-all ${tagPillClass}`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Level Selector Pills for Current Tab */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
              {filteredLevels.map((lvl) => {
                const isSelected = lvl.levelId === currentViewLevel.levelId;
                return (
                  <button
                    key={lvl.levelId}
                    onClick={() => setSelectedLevelId(lvl.levelId)}
                    className={`px-3 py-2 rounded-lg text-xs shrink-0 flex items-center gap-2 border transition-all ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-slate-100 dark:text-slate-950 font-bold shadow-sm'
                        : lvl.isCompleted
                        ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400'
                        : lvl.isCurrent
                        ? 'border-amber-500/40 bg-amber-500/5 text-amber-600 dark:text-amber-400'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{lvl.num || lvl.levelId.toUpperCase()}</span>
                    <span className="truncate max-w-[120px]">{lvl.title.split('—')[0]}</span>
                    {lvl.isCompleted && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {/* Selected Level Card / Dossier */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-6">
        {/* Header Details */}
        <div className="space-y-3 border-b border-slate-100 dark:border-slate-800 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold uppercase">
                {currentViewLevel.track?.toUpperCase()} · Level {currentViewLevel.num}
              </span>
              <span className="text-slate-400">•</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/10 text-amber-600 dark:text-amber-400">
                Priority: {currentViewLevel.priority}
              </span>
              <span className="text-slate-400">•</span>
              <span className="flex items-center gap-1 text-slate-500">
                <Clock className="w-3.5 h-3.5" />
                {currentViewLevel.hours} hrs
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-400">Level Progress:</span>
              <span className="font-bold">{levelPct}%</span>
              <div className="w-24 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${levelPct}%` }}
                />
              </div>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {currentViewLevel.title}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {currentViewLevel.tagline}
          </p>

          {currentViewLevel.desc && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
              {currentViewLevel.desc}
            </p>
          )}

          {/* Employer Tip with Safe HTML Rendering */}
          {currentViewLevel.employTip && (
            <div className="mt-4 p-3.5 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/20 text-sky-800 dark:text-sky-300 text-xs flex items-start gap-3">
              <Briefcase className="w-4 h-4 mt-0.5 shrink-0 text-sky-500" />
              <div className="flex-1">
                <span className="font-bold uppercase tracking-wider block mb-0.5">
                  Industry / Employment Tip
                </span>
                <SafeHtml content={currentViewLevel.employTip} className="leading-relaxed text-[11px]" />
              </div>
            </div>
          )}
        </div>

        {/* Topics Checklist */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
              <Terminal className="w-4 h-4 text-slate-400" />
              <span>
                Topics Checklist ({currentViewLevel.completedTopics} / {currentViewLevel.totalTopics})
              </span>
            </h3>
            <span className="text-[11px] text-slate-400">
              Checked items persist to database
            </span>
          </div>

          <div className="space-y-2">
            {(currentViewLevel.topics || []).map((topic, idx) => {
              const isChecked = Boolean(completedItemMap[topic.id]?.completed);
              const isBusy = togglingId === topic.id;

              return (
                <div
                  key={topic.id || idx}
                  onClick={() => handleToggle(topic.id, 'topic', currentViewLevel.levelId)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 select-none ${
                    isChecked
                      ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/40'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    className="mt-0.5 shrink-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {isChecked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400" />
                    )}
                  </button>

                  <div className="flex-1">
                    <SafeHtml
                      content={topic.text}
                      className={`text-xs leading-relaxed ${
                        isChecked
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    />

                    {topic.tags && topic.tags.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        {topic.tags.map((tag) => {
                          const isSecurity = tag === 'security' || tag === 'auth' || tag === 'crypto';
                          const isScaling = tag === 'scaling' || tag === 'queues' || tag === 'architecture';
                          const isRealtime = tag === 'realtime';
                          const isPortfolio = tag === 'portfolio';

                          let tagBadgeClass = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
                          if (isSecurity) {
                            tagBadgeClass = 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
                          } else if (isScaling) {
                            tagBadgeClass = 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20';
                          } else if (isRealtime) {
                            tagBadgeClass = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20';
                          } else if (isPortfolio) {
                            tagBadgeClass = 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20';
                          }

                          return (
                            <span
                              key={tag}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${tagBadgeClass}`}
                            >
                              #{tag}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid={`explain-topic-${topic.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setBreakdownTarget({
                        topicId: topic.id,
                        topicTitle: topic.text,
                        levelId: currentViewLevel.levelId,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg border border-sky-500/30 bg-sky-500/5 hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px] font-bold shrink-0 self-start"
                  >
                    Explain
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Projects Section */}
        {currentViewLevel.projects && currentViewLevel.projects.length > 0 && (
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>
                  Engineering Projects ({currentViewLevel.completedProjects} / {currentViewLevel.totalProjects})
                </span>
              </h3>
              <span className="text-[11px] text-slate-400">
                Grouped by tier with AI code review
              </span>
            </div>

            <div className="space-y-4">
              {currentViewLevel.projects.map((project, pIdx) => {
                const isProjectCompleted = Boolean(completedItemMap[project.id]?.completed);
                const isExpanded = Boolean(expandedProjects[project.id]);
                const isHintRevealed = Boolean(revealedHints[project.id]);
                const hintsCount = completedItemMap[project.id]?.hintsUsed || 0;

                return (
                  <div
                    key={project.id || pIdx}
                    className={`rounded-2xl border transition-all ${
                      isProjectCompleted
                        ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="p-4 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggle(project.id, 'project', currentViewLevel.levelId)
                          }
                          className="mt-0.5 shrink-0"
                        >
                          {isProjectCompleted ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-400" />
                          )}
                        </button>

                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                              {project.tier}
                            </span>
                            {project.portfolio && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400">
                                Portfolio Piece
                              </span>
                            )}
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {project.name}
                            </h4>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {project.brief}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewingProject(project)}
                          className="px-3 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-xs font-bold flex items-center gap-1.5 transition-all"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>AI Review</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleProjectExpand(project.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Expandable Requirements, Hints, and Stretch Goals */}
                    {isExpanded && (
                      <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/30 space-y-4 text-xs">
                        {/* Requirement Checklist */}
                        {project.reqs && project.reqs.length > 0 && (
                          <div className="space-y-2">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">
                              Requirement Checklist:
                            </span>
                            <div className="space-y-1.5">
                              {project.reqs.map((req, rIdx) => {
                                const isReqChecked = Boolean(completedItemMap[req.id]?.completed);
                                return (
                                  <div
                                    key={req.id || rIdx}
                                    onClick={() =>
                                      handleToggle(req.id, 'requirement', currentViewLevel.levelId)
                                    }
                                    className="flex items-start gap-2.5 cursor-pointer p-1.5 rounded hover:bg-slate-100/60 dark:hover:bg-slate-900/60 select-none"
                                  >
                                    <button
                                      type="button"
                                      disabled={togglingId === req.id}
                                      className="mt-0.5 text-slate-400"
                                    >
                                      {isReqChecked ? (
                                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                      ) : (
                                        <Circle className="w-4 h-4 text-slate-400" />
                                      )}
                                    </button>
                                    <SafeHtml
                                      content={req.text}
                                      className={`text-[11px] leading-relaxed flex-1 ${
                                        isReqChecked
                                          ? 'line-through text-slate-400 dark:text-slate-500'
                                          : 'text-slate-700 dark:text-slate-300'
                                      }`}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Hints with reveal mechanism */}
                        {project.hints && project.hints.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] uppercase font-bold text-sky-500 flex items-center gap-1.5">
                                <Lightbulb className="w-3.5 h-3.5" />
                                <span>Architectural Hints (Hints Used: {hintsCount})</span>
                              </span>
                              {!isHintRevealed && (
                                <button
                                  type="button"
                                  onClick={() => handleRevealHint(project.id, currentViewLevel.levelId)}
                                  className="px-2.5 py-1 rounded bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-[10px] font-bold"
                                >
                                  Reveal Hints
                                </button>
                              )}
                            </div>

                            {isHintRevealed ? (
                              <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-slate-400 text-[11px]">
                                {project.hints.map((hint, hIdx) => (
                                  <li key={hIdx}>
                                    <SafeHtml content={hint} />
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-[11px] text-slate-400 italic">
                                Hints are hidden. Revealing increments your hintsUsed metric.
                              </p>
                            )}
                          </div>
                        )}

                        {/* Stretch Goals */}
                        {project.stretch && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                            <span className="text-[10px] uppercase font-bold text-violet-500 block mb-1">
                              Stretch Goals:
                            </span>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                              <SafeHtml content={project.stretch} />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Level Resources */}
        {currentViewLevel.resources && currentViewLevel.resources.length > 0 && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Recommended Reference Material
            </span>
            <div className="flex flex-wrap gap-2">
              {currentViewLevel.resources.map((res, rIdx) => (
                <a
                  key={rIdx}
                  href={res.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-sky-400 hover:text-sky-500 text-slate-700 dark:text-slate-300 text-xs flex items-center gap-1.5 transition-all"
                >
                  <span>{res.name}</span>
                  <ExternalLink className="w-3 h-3 text-slate-400" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
          </>
        )}
      </div>

      {/* AI Review Modal */}
      {reviewingProject && (
        <ProjectReviewModal
          project={reviewingProject.project || reviewingProject}
          levelId={reviewingProject.levelId || currentViewLevel.levelId}
          isOpen={Boolean(reviewingProject)}
          onClose={() => setReviewingProject(null)}
          onRequirementsUpdated={handleToggle}
        />
      )}

      {/* Persistent AI Career Mentor Chat Drawer (Section 3.1) */}
      <CsMentorDrawer
        isOpen={mentorOpen}
        onClose={() => setMentorOpen(false)}
        currentContext={{
          activeTab,
          currentLevelId: currentViewLevel?.levelId,
          currentLevelTitle: currentViewLevel?.title,
          todaysMissionTopics: (todaysMission?.topics || []).map((t) => t.text),
        }}
      />

      {/* Phase 3 Timer Wrap-Up, Early-Exit & Learn->Build Transition Modals */}
      <CsTimerModals
        focusTimer={focusTimer}
        hideFloatingFeedback={activeTab === 'time_coach'}
      />

      {/* Section 3.7 Deep Topic Breakdown Drawer */}
      <CsTopicBreakdownDrawer
        isOpen={Boolean(breakdownTarget)}
        onClose={() => setBreakdownTarget(null)}
        topicTarget={breakdownTarget}
        onGenerateProjectFromTopic={(bd) => {
          setProjectSeedFromBreakdown(bd?.topicTitle || '');
          setBreakdownTarget(null);
          setActiveTab('builds_quests');
        }}
      />
    </div>
  );
};

export default CSPage;
