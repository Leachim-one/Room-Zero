import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { CSSkeleton } from '../components/Skeleton';
import CsTodayStrip from '../components/cs/CsTodayStrip';
import CsMentorChatHome from '../components/cs/CsMentorChatHome';
import CsRoadmapView from '../components/cs/CsRoadmapView';
import CsBuildView from '../components/cs/CsBuildView';
import CsOpportunitiesView from '../components/cs/CsOpportunitiesView';
import CsPreferencesSheet from '../components/cs/CsPreferencesSheet';
import CsTopicBreakdownDrawer from '../components/cs/CsTopicBreakdownDrawer';
import CsOnboardingCard from '../components/cs/CsOnboardingCard';
import CsDiagnosticModal from '../components/cs/CsDiagnosticModal';
import CsStageTestModal from '../components/cs/CsStageTestModal';
import {
  playTimerAlarmChime,
  dispatchBackgroundNotification,
} from '../utils/csTimerAlarm';
import { syncBrowserAppBadge } from '../utils/csAppBadge';
import { useNow } from '../context/NowContext';
import { notifications } from '../platform';
import {
  DEFAULT_TIMEZONE,
  computeLiveRemainingSec,
  computeLiveStageTiming,
  formatLocalDateKey,
} from '../utils/liveClock';

const CS_TIMER_STORAGE_KEY = 'rz_cs_active_timer_v1';
const CS_TIMER_SYNC_EVENT = 'rz:cs-timer-sync';
const CS_TIMER_NOTIF_ID = 9101;

function broadcastActiveTimer(timer) {
  if (typeof window === 'undefined') return;
  try {
    if (timer) {
      localStorage.setItem(CS_TIMER_STORAGE_KEY, JSON.stringify(timer));
    } else {
      localStorage.removeItem(CS_TIMER_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(CS_TIMER_SYNC_EVENT, { detail: timer || null }));
  } catch {
    // ignore storage errors
  }
}

const VALID_VIEWS = new Set(['mentor', 'roadmap', 'build', 'opportunities']);

export const CSPage = () => {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawView = searchParams.get('view') || 'mentor';
  const activeView = VALID_VIEWS.has(rawView) ? rawView : 'mentor';

  const setActiveView = useCallback(
    (view) => {
      if (!VALID_VIEWS.has(view)) return;
      const next = new URLSearchParams(searchParams);
      if (view === 'mentor') next.delete('view');
      else next.set('view', view);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const [loading, setLoading] = useState(true);
  const [shell, setShell] = useState(null);
  const [messages, setMessages] = useState([]);
  const [activeTimer, setActiveTimer] = useState(null);
  const [curriculumData, setCurriculumData] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [timerBusy, setTimerBusy] = useState(false);
  const [busyPlanId, setBusyPlanId] = useState(null);
  const [busyPathKey, setBusyPathKey] = useState(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);
  const [stageTestStageId, setStageTestStageId] = useState(null);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [dismissedOverrunKey, setDismissedOverrunKey] = useState(null);
  const [breakdownTarget, setBreakdownTarget] = useState(null);
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftPromptKey, setDraftPromptKey] = useState(0);
  const { epochMs: nowMs, applyServerNow, getNowMs } = useNow(1000);
  const chimeFiredForIdRef = useRef(null);
  const toggleSeqRef = useRef(0);
  const shellSeqRef = useRef(0);
  const loadSeqRef = useRef(0);

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    const loadSeq = ++loadSeqRef.current;
    const shellSeq = ++shellSeqRef.current;
    try {
      if (!silent) setLoading(true);
      const [shellRes, currRes] = await Promise.all([
        api.get('/cs-mentor/shell'),
        api.get('/curriculum/current'),
      ]);
      if (loadSeq !== loadSeqRef.current) return;
      setCurriculumData(currRes.data?.data || null);
      if (shellSeq === shellSeqRef.current) {
        const shellData = shellRes.data?.data || null;
        setShell(shellData);
        setMessages(shellData?.messages || []);
        setActiveTimer(shellData?.activeTimer || null);
        if (shellData?.now?.epochMs) {
          applyServerNow(shellData.now.epochMs);
        }
      }
    } catch (err) {
      if (!silent && loadSeq === loadSeqRef.current) {
        toast.error(err.message || 'Failed to load CS Mentor');
      }
    } finally {
      if (!silent && loadSeq === loadSeqRef.current) setLoading(false);
    }
  }, [toast, applyServerNow]);

  const refreshShellOnly = useCallback(async ({ includeMessages = false } = {}) => {
    const seq = ++shellSeqRef.current;
    try {
      const shellRes = await api.get('/cs-mentor/shell');
      if (seq !== shellSeqRef.current) return;
      const shellData = shellRes.data?.data || null;
      if (shellData) {
        setShell(shellData);
        setActiveTimer(shellData.activeTimer || null);
        if (includeMessages && shellData.messages?.length) {
          setMessages((prev) => {
            const serverMsgs = shellData.messages;
            const seen = new Set(serverMsgs.map((m) => String(m._id || '')));
            const extraLocal = prev.filter((m) => m?._id && !seen.has(String(m._id)));
            return [...serverMsgs, ...extraLocal];
          });
        }
        if (shellData.now?.epochMs) {
          applyServerNow(shellData.now.epochMs);
        }
      }
    } catch {
      // ignore background sync hiccup
    }
  }, [applyServerNow]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    syncBrowserAppBadge(shell?.unreadNudgeCount || 0);
  }, [shell?.unreadNudgeCount]);

  useEffect(() => {
    broadcastActiveTimer(activeTimer);
    if (activeTimer?.status === 'running') {
      const remain = computeLiveRemainingSec(activeTimer, getNowMs());
      if (remain > 0) {
        notifications
          .scheduleLocal({
            id: CS_TIMER_NOTIF_ID,
            title: 'CS Focus Block Complete',
            body: `Your ${activeTimer.label || 'CS'} focus block finished.`,
            firesAt: new Date(Date.now() + remain * 1000).toISOString(),
            route: '/cs',
            channelId: 'training',
          })
          .catch(() => {});
      }
    } else {
      notifications.cancelLocal(CS_TIMER_NOTIF_ID).catch(() => {});
    }
  }, [activeTimer, getNowMs]);

  const displayRemainingSec = useMemo(
    () => computeLiveRemainingSec(activeTimer, nowMs),
    [activeTimer, nowMs]
  );

  // Trigger chime once when a running timer reaches zero
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    if (displayRemainingSec <= 0 && chimeFiredForIdRef.current !== activeTimer.id) {
      chimeFiredForIdRef.current = activeTimer.id;
      playTimerAlarmChime(activeTimer.mode === 'building' ? 'build_done' : 'learn_done');
      dispatchBackgroundNotification({
        title: 'Focus Block Complete',
        body: `Your ${activeTimer.label || 'CS'} timer finished. Wrap up or log what clicked!`,
      });
      toast.success('Timer finished! Click Stop to log your session.');
    }
  }, [activeTimer, displayRemainingSec, toast]);

  const handleStartTimer = async (durationMin = 25, fromNudgeId = null) => {
    try {
      setTimerBusy(true);
      const currentStage = shell?.stateSnapshot?.currentStage;
      const res = await api.post('/cs-mentor/timer/start', {
        mode: 'learning',
        durationMin,
        label: currentStage?.nextTopic?.title || currentStage?.title || 'JavaScript Focus',
        stageId: currentStage?.stageId || 's1_js_vars',
        topicId: currentStage?.nextTopic?.id || '',
      });
      const timer = res.data?.data?.timer || null;
      chimeFiredForIdRef.current = null;
      setActiveTimer(timer);
      if (res.data?.data?.now?.epochMs) {
        applyServerNow(res.data.data.now.epochMs);
      }
      if (fromNudgeId) {
        api
          .post(`/cs-mentor/nudges/${fromNudgeId}/action`, { action: 'act' })
          .then((actionRes) => {
            const nextUnread = actionRes.data?.data?.unreadNudgeCount;
            setMessages((prev) =>
              prev.map((m) => ({
                ...m,
                cards: (m.cards || []).map((c) =>
                  c.type === 'nudge' && String(c.nudgeId || '') === String(fromNudgeId)
                    ? { ...c, status: 'acted' }
                    : c
                ),
              }))
            );
            if (typeof nextUnread === 'number') {
              setShell((prev) => (prev ? { ...prev, unreadNudgeCount: nextUnread } : prev));
            }
          })
          .catch(() => {});
      }
      toast.success(`Started ${durationMin}m focus timer`);
    } catch (err) {
      toast.error(err.message || 'Could not start timer');
    } finally {
      setTimerBusy(false);
    }
  };

  const handlePauseOrResumeTimer = async () => {
    if (!activeTimer) return;
    const action = activeTimer.status === 'running' ? 'pause' : 'resume';
    try {
      setTimerBusy(true);
      const res = await api.post('/cs-mentor/timer/pause', { action });
      setActiveTimer(res.data?.data?.timer || null);
      if (res.data?.data?.now?.epochMs) {
        applyServerNow(res.data.data.now.epochMs);
      }
      toast.info(action === 'pause' ? 'Timer paused' : 'Timer resumed');
    } catch (err) {
      toast.error(err.message || 'Could not update timer');
    } finally {
      setTimerBusy(false);
    }
  };

  const handleStopTimer = async () => {
    try {
      setTimerBusy(true);
      const res = await api.post('/cs-mentor/timer/stop', {});
      const loggedMin = res.data?.data?.loggedMin ?? 0;
      setActiveTimer(null);
      chimeFiredForIdRef.current = null;
      toast.success(`Timer stopped (${loggedMin}m logged)`);
      refreshShellOnly();
    } catch (err) {
      toast.error(err.message || 'Could not stop timer');
    } finally {
      setTimerBusy(false);
    }
  };

  const handleTimerCardAction = (action) => {
    if (action === 'stop') return handleStopTimer();
    return handlePauseOrResumeTimer();
  };

  const handlePlanDecision = async (planId, decision) => {
    try {
      setBusyPlanId(planId);
      const res = await api.post(`/cs-mentor/plans/${planId}/decide`, { decision });
      const updatedPlan = res.data?.data?.plan;
      setMessages((prev) =>
        prev.map((m) => ({
          ...m,
          cards: (m.cards || []).map((c) =>
            c.type === 'plan' && c.planId === planId
              ? {
                  ...c,
                  status: updatedPlan?.status || (decision === 'accept' ? 'accepted' : 'rejected'),
                  requiresApproval: false,
                }
              : c
          ),
        }))
      );
      const nextStatus =
        updatedPlan?.status || (decision === 'accept' ? 'accepted' : 'rejected');
      setShell((prev) => {
        if (!prev) return prev;
        const nextVersions = (prev.planVersions || []).map((pv) => {
          if (String(pv._id) === String(planId)) {
            return { ...pv, ...(updatedPlan || {}), status: nextStatus };
          }
          if (decision === 'accept' && pv.status === 'accepted') {
            return { ...pv, status: 'superseded' };
          }
          return pv;
        });
        return {
          ...prev,
          activePlan:
            decision === 'accept' ? updatedPlan || prev.activePlan : prev.activePlan,
          planVersions: nextVersions,
        };
      });
      toast.success(decision === 'accept' ? 'Plan accepted & activated!' : 'Plan proposal dismissed');
      refreshShellOnly();
    } catch (err) {
      toast.error(err.message || 'Could not save plan decision');
    } finally {
      setBusyPlanId(null);
    }
  };

  const handleNudgeAction = async (nudgeId, action, opts = {}) => {
    try {
      const res = await api.post(`/cs-mentor/nudges/${nudgeId}/action`, {
        action,
        ...(opts || {}),
      });
      const data = res.data?.data || {};
      const nextCardStatus =
        action === 'snooze'
          ? 'snoozed'
          : action === 'act'
          ? 'acted'
          : 'dismissed';

      setMessages((prev) =>
        prev.map((m) => ({
          ...m,
          cards: (m.cards || []).map((c) =>
            c.type === 'nudge' && String(c.nudgeId || '') === String(nudgeId)
              ? { ...c, status: nextCardStatus }
              : c
          ),
        }))
      );

      setShell((prev) => {
        if (!prev) return prev;
        const nextMutedUntil = data.mutedUntil;
        return {
          ...prev,
          unreadNudgeCount:
            typeof data.unreadNudgeCount === 'number'
              ? data.unreadNudgeCount
              : prev.unreadNudgeCount,
          notificationSettings: nextMutedUntil
            ? {
                ...(prev.notificationSettings || {}),
                schedule: {
                  ...(prev.notificationSettings?.schedule || {}),
                  mutedUntil: nextMutedUntil,
                },
              }
            : prev.notificationSettings,
        };
      });

      if (action === 'snooze') {
        toast.info(`Snoozed reminder for ${opts?.snoozeHours || 1}h`);
      } else if (action === 'mute') {
        toast.info(`Proactive nudges muted for ${opts?.muteHours || 24}h`);
      } else if (action === 'dismiss') {
        toast.info('Reminder dismissed');
      }
      refreshShellOnly();
    } catch (err) {
      toast.error(err.message || 'Could not update reminder');
    }
  };

  const handleMarkAllNudgesRead = async () => {
    ++shellSeqRef.current;
    try {
      await api.post('/cs-mentor/nudges/read-all');
      ++shellSeqRef.current;
      setShell((prev) => (prev ? { ...prev, unreadNudgeCount: 0 } : prev));
      syncBrowserAppBadge(0);
      toast.success('All mentor reminders marked read');
    } catch (err) {
      toast.error(err.message || 'Could not mark reminders read');
    }
  };

  const handleToggleTopic = async (itemId, nextCompleted, levelId) => {
    const seq = ++toggleSeqRef.current;
    const prevData = curriculumData;
    setCurriculumData((prev) => {
      if (!prev) return prev;
      const updatedMap = { ...(prev.completedItemMap || {}) };
      if (nextCompleted) {
        updatedMap[itemId] = {
          completed: true,
          completedAt: new Date(getNowMs()).toISOString(),
          levelId,
          itemType: 'topic',
        };
      } else {
        delete updatedMap[itemId];
      }
      return { ...prev, completedItemMap: updatedMap };
    });

    try {
      setTogglingId(itemId);
      const patchRes = await api.patch(`/progress/${itemId}`, {
        completed: nextCompleted,
        itemType: 'topic',
        levelId,
      });
      const stageSync = patchRes.data?.data?.stageSync;
      if (stageSync?.stageId) {
        setShell((prev) => {
          if (!prev) return prev;
          const nextStages = (prev.stages || []).map((st) =>
            st.stageId === stageSync.stageId
              ? {
                  ...st,
                  status: stageSync.status,
                  completedTopicsCount: stageSync.completedTopicsCount,
                }
              : st
          );
          const nextCurr =
            prev.stateSnapshot?.currentStage?.stageId === stageSync.stageId
              ? {
                  ...prev.stateSnapshot.currentStage,
                  status: stageSync.status,
                }
              : prev.stateSnapshot?.currentStage;
          return {
            ...prev,
            stages: nextStages,
            stateSnapshot: prev.stateSnapshot
              ? { ...prev.stateSnapshot, currentStage: nextCurr }
              : prev.stateSnapshot,
          };
        });
      }
      if (seq === toggleSeqRef.current) {
        api
          .get('/curriculum/current')
          .then((currRes) => {
            if (seq === toggleSeqRef.current && currRes.data?.data) {
              setCurriculumData(currRes.data.data);
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      if (seq === toggleSeqRef.current) {
        setCurriculumData(prevData);
      }
      toast.error(err.message || 'Failed to update topic progress');
    } finally {
      setTogglingId(null);
    }
  };

  const handleAskMentorWithPrompt = (promptText) => {
    setDraftPrompt(promptText);
    setDraftPromptKey((k) => k + 1);
    setActiveView('mentor');
  };

  const handleExplorePath = async (pathKey) => {
    if (!pathKey || busyPathKey) return;
    try {
      setBusyPathKey(pathKey);
      const res = await api.post('/cs-mentor/career/propose-path', {
        pathKey,
        threadId: shell?.primaryThread?._id || null,
      });
      const data = res.data?.data;
      if (data?.message) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => String(m?._id || '')));
          return seen.has(String(data.message._id)) ? prev : [...prev, data.message];
        });
      }
      if (data?.plan) {
        setShell((prev) =>
          prev
            ? {
                ...prev,
                activePlan: data.plan,
                careerCounsellorState: {
                  ...(prev.careerCounsellorState || {}),
                  preferredBranchFocus: data.preferredBranchFocus || pathKey,
                },
              }
            : prev
        );
      }
      toast.success('Proposed updated career focus in Plan Card');
      refreshShellOnly({ includeMessages: true });
    } catch (err) {
      toast.error(err.message || 'Could not propose career focus');
    } finally {
      setBusyPathKey(null);
    }
  };

  const liveTimezone = shell?.now?.timezone || DEFAULT_TIMEZONE;
  const liveLocalDate = formatLocalDateKey(nowMs, liveTimezone);
  const rawCurrentStage = shell?.stateSnapshot?.currentStage || shell?.stages?.[0] || null;
  const currentStage = useMemo(() => {
    if (!rawCurrentStage) return null;
    const timing = computeLiveStageTiming(rawCurrentStage, liveLocalDate);
    return { ...rawCurrentStage, ...timing };
  }, [rawCurrentStage, liveLocalDate]);

  const handleOpenStageTest = (stageId) => {
    setStageTestStageId(stageId || currentStage?.stageId || 's1_js_vars');
  };

  if (loading) {
    return <CSSkeleton />;
  }

  const nextActionLabel =
    shell?.activePlan?.nextAction ||
    currentStage?.nextTopic?.title ||
    'Start Stage 1 JavaScript Variables';

  return (
    <div className="space-y-4 pb-8" data-testid="cs-page-shell">
      <CsTodayStrip
        activeView={activeView}
        onSelectView={setActiveView}
        unreadNudgeCount={shell?.unreadNudgeCount || 0}
        onMarkAllNudgesRead={handleMarkAllNudgesRead}
        onOpenPreferences={() => setPrefsOpen(true)}
        now={shell?.now || null}
        nowMs={nowMs}
        timezone={liveTimezone}
        currentStage={currentStage}
        activeTimer={activeTimer}
        displayRemainingSec={displayRemainingSec}
        nextActionLabel={nextActionLabel}
        onStartTimer={handleStartTimer}
        onPauseOrResumeTimer={handlePauseOrResumeTimer}
        onStopTimer={handleStopTimer}
        timerBusy={timerBusy}
        onTriggerNextAction={() => {
          if (currentStage?.status === 'revision') {
            setActiveView('roadmap');
          } else if (currentStage?.status === 'ready_for_test' || currentStage?.status === 'testing') {
            handleOpenStageTest(currentStage.stageId);
          } else if (currentStage?.nextTopic) {
            setBreakdownTarget({
              topicId: currentStage.nextTopic.id,
              topicTitle: currentStage.nextTopic.title,
              levelId: currentStage.levelId || 'l0',
            });
          } else {
            handleAskMentorWithPrompt('What should I do right now?');
          }
        }}
      />

      {activeView === 'mentor' && (
        <div className="space-y-3">
          {shell?.autoEndedTimer && (
            <div
              data-testid="cs-auto-ended-banner"
              className="rounded-[12px] border border-[var(--border-default)] bg-[var(--warning-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--text-primary)]"
            >
              Previous timer (<strong>{shell.autoEndedTimer.label}</strong>) hit the 4-hour safety cap and auto-logged {shell.autoEndedTimer.cappedMin} minutes.
            </div>
          )}

          {shell?.overrunCheckIn &&
            dismissedOverrunKey !== `${shell.overrunCheckIn.stageId}:${shell.overrunCheckIn.daysElapsed}` && (
              <div
                data-testid="cs-overrun-banner"
                className="rounded-[12px] border border-[var(--border-default)] bg-[var(--warning-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--text-primary)] flex items-center justify-between gap-3 flex-wrap"
              >
                <span>{shell.overrunCheckIn.message}</span>
                <button
                  type="button"
                  onClick={() =>
                    setDismissedOverrunKey(
                      `${shell.overrunCheckIn.stageId}:${shell.overrunCheckIn.daysElapsed}`
                    )
                  }
                  className="min-h-[44px] px-3 py-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] shrink-0 transition-colors"
                >
                  Dismiss
                </button>
              </div>
            )}

          <CsOnboardingCard
            isVisible={!shell?.onboardingCompleted && !onboardingDismissed}
            onDismiss={() => setOnboardingDismissed(true)}
            onOpenDiagnostic={() => setDiagnosticOpen(true)}
            onCompleted={() => {
              setOnboardingDismissed(true);
              refreshShellOnly({ includeMessages: true });
            }}
          />

          <CsMentorChatHome
            primaryThread={shell?.primaryThread || null}
            messages={messages}
            setMessages={setMessages}
            activeTimer={activeTimer}
            activePlan={shell?.activePlan || null}
            careerFocus={shell?.careerCounsellorState?.preferredBranchFocus || 'fullstack_ai_core'}
            planVersions={shell?.planVersions || []}
            voicePreference={shell?.voicePreference || 'mentor'}
            timezone={shell?.now?.timezone || 'Africa/Lagos'}
            draftPrompt={draftPrompt}
            draftPromptKey={draftPromptKey}
            busyPlanId={busyPlanId}
            busyPathKey={busyPathKey}
            onExplorePath={handleExplorePath}
            onAcceptPlan={(planId) => handlePlanDecision(planId, 'accept')}
            onRejectPlan={(planId) => handlePlanDecision(planId, 'reject')}
            onTimerAction={handleTimerCardAction}
            onStartTimer={handleStartTimer}
            onOpenLesson={(target) => setBreakdownTarget(target)}
            onNudgeAction={handleNudgeAction}
            onOpenStageTest={handleOpenStageTest}
            onOpenRevisions={() => setActiveView('roadmap')}
            onTimerSync={(timer) => {
              setActiveTimer(timer ?? null);
            }}
            onChatCompleted={(payload) => {
              if (payload?.activeTimer !== undefined) {
                setActiveTimer(payload.activeTimer);
              }
              if (payload?.now) {
                if (payload.now.epochMs) {
                  applyServerNow(payload.now.epochMs);
                }
                setShell((prev) => (prev ? { ...prev, now: payload.now } : prev));
              }
              if (payload?.toolCalls?.length > 0) {
                refreshShellOnly();
              }
            }}
          />
        </div>
      )}

      {activeView === 'roadmap' && (
        <CsRoadmapView
          stages={shell?.stages || []}
          curriculumData={curriculumData}
          planVersions={shell?.planVersions || []}
          overrunCheckIn={shell?.overrunCheckIn || null}
          revisionTasks={shell?.pendingRevisionTasks || []}
          failedTestLogs={shell?.failedTestLogs || []}
          conceptMastery={shell?.conceptMastery || []}
          liveLocalDate={liveLocalDate}
          onToggleTopic={handleToggleTopic}
          togglingId={togglingId}
          onOpenLesson={(target) => setBreakdownTarget(target)}
          onAskMentorAboutStage={handleAskMentorWithPrompt}
          onOpenStageTest={handleOpenStageTest}
          onRevisionTaskCompleted={(data) => {
            if (data?.task?._id) {
              setShell((prev) =>
                prev
                  ? {
                      ...prev,
                      pendingRevisionTasks: (prev.pendingRevisionTasks || []).filter(
                        (t) => String(t._id) !== String(data.task._id)
                      ),
                    }
                  : prev
              );
            }
            refreshShellOnly({ includeMessages: false });
          }}
        />
      )}

      {activeView === 'build' && (
        <CsBuildView
          stages={shell?.stages || []}
          curriculumData={curriculumData}
          portfolioStandard={shell?.portfolioStandard || null}
          conceptMastery={shell?.conceptMastery || []}
          onAskMentor={handleAskMentorWithPrompt}
        />
      )}

      {activeView === 'opportunities' && (
        <CsOpportunitiesView onAskMentor={handleAskMentorWithPrompt} />
      )}

      <CsPreferencesSheet
        isOpen={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        voicePreference={shell?.voicePreference || 'mentor'}
        timezone={shell?.now?.timezone || 'Africa/Lagos'}
        notificationSettings={shell?.notificationSettings || null}
        setupGuide={shell?.setupGuide || null}
        webPushStatus={shell?.webPushStatus || null}
        diagnosticSummary={shell?.diagnosticSummary || null}
        onOpenDiagnostic={() => setDiagnosticOpen(true)}
        onNudgeTriggered={(data) => {
          if (data?.chatMessage) {
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => String(m?._id || '')));
              if (data.chatMessage._id && seen.has(String(data.chatMessage._id))) return prev;
              return [...prev, data.chatMessage];
            });
          }
          if (data?.delivered) {
            setShell((prev) =>
              prev
                ? {
                    ...prev,
                    unreadNudgeCount: (prev.unreadNudgeCount || 0) + 1,
                  }
                : prev
            );
            setActiveView('mentor');
          }
          refreshShellOnly({ includeMessages: true });
        }}
        onSaved={(updated) => {
          setShell((prev) =>
            prev
              ? {
                  ...prev,
                  voicePreference: updated?.voicePreference || prev.voicePreference,
                  notificationSettings:
                    updated?.notificationSettings || prev.notificationSettings,
                  profile: updated?.profile || prev.profile,
                }
              : prev
          );
          refreshShellOnly();
        }}
      />

      <CsDiagnosticModal
        isOpen={diagnosticOpen}
        onClose={() => setDiagnosticOpen(false)}
        onCompleted={() => {
          setOnboardingDismissed(true);
          refreshShellOnly({ includeMessages: true });
        }}
        onSkipped={() => {
          refreshShellOnly();
        }}
      />

      <CsStageTestModal
        isOpen={Boolean(stageTestStageId)}
        stageId={stageTestStageId}
        onClose={() => setStageTestStageId(null)}
        onPassed={(data) => {
          const passedStageId = data?.attempt?.stageId || stageTestStageId;
          const nextStageId = data?.unlockedNextStage?.stageId || null;
          setShell((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              stages: (prev.stages || []).map((st) => {
                if (st.stageId === passedStageId) {
                  return {
                    ...st,
                    status: 'passed',
                    lastTestScore: data?.scorePct ?? st.lastTestScore,
                  };
                }
                if (nextStageId && st.stageId === nextStageId && st.status === 'locked') {
                  return { ...st, status: 'active' };
                }
                return st;
              }),
              pendingRevisionTasks: (prev.pendingRevisionTasks || []).filter(
                (t) => t.stageId !== passedStageId
              ),
            };
          });
          refreshShellOnly({ includeMessages: true });
        }}
        onFailedRevision={(data) => {
          const failedStageId = data?.attempt?.stageId || stageTestStageId;
          setShell((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              stages: (prev.stages || []).map((st) =>
                st.stageId === failedStageId
                  ? {
                      ...st,
                      status: 'revision',
                      lastTestScore: data?.scorePct ?? st.lastTestScore,
                    }
                  : st
              ),
              pendingRevisionTasks: [
                ...(data?.revisionTasks || []),
                ...(prev.pendingRevisionTasks || []).filter(
                  (t) => t.stageId !== failedStageId
                ),
              ],
              failedTestLogs: data?.failedTestLog
                ? [data.failedTestLog, ...(prev.failedTestLogs || [])]
                : prev.failedTestLogs,
            };
          });
          refreshShellOnly({ includeMessages: true });
        }}
        onOpenRevisions={() => setActiveView('roadmap')}
      />

      <CsTopicBreakdownDrawer
        isOpen={Boolean(breakdownTarget)}
        onClose={() => setBreakdownTarget(null)}
        topicTarget={breakdownTarget}
        onQuizCompleted={() => refreshShellOnly({ includeMessages: false })}
        onAskMentor={(prompt) => {
          setBreakdownTarget(null);
          handleAskMentorWithPrompt(prompt);
        }}
        onGenerateProjectFromTopic={(bd) => {
          setBreakdownTarget(null);
          handleAskMentorWithPrompt(
            `Give me a small beginner-safe practice exercise using ${bd?.topicTitle || 'this topic'}.`
          );
        }}
      />
    </div>
  );
};

export default CSPage;
