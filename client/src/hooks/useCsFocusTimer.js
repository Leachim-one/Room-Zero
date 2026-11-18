import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  playTimerAlarmChime,
  requestNotificationPermissionSafe,
  dispatchBackgroundNotification,
  loadPersistedTimer,
  savePersistedTimer,
  clearPersistedTimer,
  computeTimerClock,
  createBackgroundTickWorker,
} from '../utils/csTimerAlarm';

/**
 * Persistent CS Track focus timer + coach hook (lives at CSPage level so switching tabs keeps timer alive).
 */
export function useCsFocusTimer({ levelsOverview = [], todaysMission = null } = {}) {
  const toast = useToast();
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  const [timer, setTimer] = useState(() => loadPersistedTimer());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [alarmMuted, setAlarmMuted] = useState(false);
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Flow modals triggered by timer milestones or early exit
  const [wrapUpPrompt, setWrapUpPrompt] = useState(null); // { mode, durationSec, timerSnapshot }
  const [earlyExitPrompt, setEarlyExitPrompt] = useState(null); // { mode, durationSec, timerSnapshot, detectedIdle }
  const [pendingBuildTransition, setPendingBuildTransition] = useState(null); // { projectName, projectId, milestone, levelId, buildMin }
  const [latestFeedback, setLatestFeedback] = useState(null);
  const [submittingSession, setSubmittingSession] = useState(false);

  const alarmFiredForTimerRef = useRef(null);

  const refreshOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await api.get('/cs-mentor/coach/overview');
      setOverview(res.data?.data || null);
    } catch {
      // silent during background refresh; explicit actions toast on error
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    refreshOverview();
  }, [refreshOverview]);

  // On mount/resume from closed tab: check for long-paused / stale interrupted timer (>10m idle)
  useEffect(() => {
    const saved = loadPersistedTimer();
    if (!saved) return;
    const currentNow = Date.now();
    if (saved.status === 'paused' && saved.pausedAtMs && currentNow - saved.pausedAtMs >= 10 * 60 * 1000) {
      const clk = computeTimerClock(saved, currentNow);
      setEarlyExitPrompt({
        mode: saved.mode,
        durationSec: Math.max(60, clk.elapsedSec),
        timerSnapshot: saved,
        detectedIdle: true,
      });
    } else if (saved.status === 'running') {
      const clk = computeTimerClock(saved, currentNow);
      const overtimeMs = Math.max(0, clk.elapsedSec - saved.targetDurationSec) * 1000;
      if (clk.expired && overtimeMs > 20 * 60 * 1000) {
        // Tab was closed far beyond block end — ask what happened gently
        setEarlyExitPrompt({
          mode: saved.mode,
          durationSec: Math.min(saved.targetDurationSec, clk.elapsedSec),
          timerSnapshot: saved,
          detectedIdle: true,
        });
      }
    }
  }, []);

  // Background worker tick loop + visibility resync
  useEffect(() => {
    if (!timer || timer.status !== 'running') return undefined;

    const handleTick = () => {
      const tNow = Date.now();
      setNowMs(tNow);
      const clk = computeTimerClock(timer, tNow);
      if (clk.expired && alarmFiredForTimerRef.current !== timer.startedAtMs) {
        alarmFiredForTimerRef.current = timer.startedAtMs;
        if (!alarmMuted) {
          playTimerAlarmChime(timer.mode === 'building' ? 'build_done' : 'learn_done');
        }
        const isLearn = timer.mode === 'learning';
        dispatchBackgroundNotification({
          title: isLearn ? 'Learn Block Complete — Switch to Build!' : 'Build Block Complete — Wrap Up!',
          body: isLearn
            ? `Your ${Math.round(timer.targetDurationSec / 60)}m Learn block ended. Time to start Building!`
            : `Your ${Math.round(timer.targetDurationSec / 60)}m Build block finished. Log what you shipped!`,
          tag: `r0-${timer.startedAtMs}`,
        });
        toast.success(
          isLearn
            ? 'Learn timer finished! Wrap up cleanly and transition into Building.'
            : 'Build timer finished! Log what you shipped to earn your Mentor feedback.'
        );
        // Pause cleanly at completion & open Wrap-Up
        const finishedTimer = { ...timer, status: 'paused', pausedAtMs: tNow };
        setTimer(finishedTimer);
        savePersistedTimer(finishedTimer);
        setWrapUpPrompt({
          mode: timer.mode,
          durationSec: timer.targetDurationSec,
          timerSnapshot: finishedTimer,
        });
      }
    };

    const stopWorker = createBackgroundTickWorker(handleTick);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleTick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopWorker();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [timer, alarmMuted, toast]);

  const startTimer = useCallback(
    async ({
      mode = 'learning',
      durationMin = 60,
      topicId = null,
      topicName = '',
      levelId = null,
      projectId = null,
      projectName = '',
      milestone = '',
      blockId = null,
      linkedBuildDurationMin = 120,
    } = {}) => {
      const perm = await requestNotificationPermissionSafe();
      setNotifPermission(perm);

      const defaultTopic = todaysMission?.topics?.[0];
      const defaultReq = todaysMission?.nextRequirement;

      const resolvedTopicName =
        topicName || (mode === 'learning' ? defaultTopic?.text || todaysMission?.levelTitle || 'CS Study Focus' : '');
      const resolvedProjectName =
        projectName || defaultReq?.projectName || overview?.missionTargets?.nextProject?.projectName || 'Core Portfolio Build';
      const resolvedMilestone =
        milestone || defaultReq?.text || overview?.missionTargets?.nextProject?.milestone || '';

      const newTimer = {
        mode,
        status: 'running',
        startedAtMs: Date.now(),
        pausedAtMs: null,
        pausedAccumMs: 0,
        targetDurationSec: Math.max(60, Math.round(Number(durationMin || 60) * 60)),
        topicId: topicId || defaultTopic?.id || null,
        topicName: resolvedTopicName,
        levelId: levelId || todaysMission?.levelId || levelsOverview?.[0]?.levelId || null,
        projectId: projectId || defaultReq?.projectId || null,
        projectName: resolvedProjectName,
        milestone: resolvedMilestone,
        blockId,
        linkedBuildDurationMin: Math.max(15, Number(linkedBuildDurationMin || 120)),
      };

      alarmFiredForTimerRef.current = null;
      setTimer(newTimer);
      setNowMs(Date.now());
      setPendingBuildTransition(null);
      savePersistedTimer(newTimer);
      toast.info(`Started ${durationMin}m ${mode === 'learning' ? 'Learn' : 'Build'} timer.`);
    },
    [todaysMission, overview, levelsOverview, toast]
  );

  const pauseTimer = useCallback(() => {
    setTimer((prev) => {
      if (!prev || prev.status !== 'running') return prev;
      const next = { ...prev, status: 'paused', pausedAtMs: Date.now() };
      savePersistedTimer(next);
      return next;
    });
  }, []);

  const resumeTimer = useCallback(() => {
    const tNow = Date.now();
    setTimer((prev) => {
      if (!prev || prev.status !== 'paused') return prev;
      const pauseDelta = Math.max(0, tNow - (prev.pausedAtMs || tNow));
      const next = {
        ...prev,
        status: 'running',
        pausedAtMs: null,
        pausedAccumMs: (prev.pausedAccumMs || 0) + pauseDelta,
      };
      savePersistedTimer(next);
      return next;
    });
    setNowMs(tNow);
  }, []);

  const openDoneWrapUp = useCallback(() => {
    if (!timer) return;
    const tNow = Date.now();
    const clk = computeTimerClock(timer, tNow);
    const frozen = timer.status === 'running' ? { ...timer, status: 'paused', pausedAtMs: tNow } : timer;
    setTimer(frozen);
    savePersistedTimer(frozen);
    setWrapUpPrompt({
      mode: timer.mode,
      durationSec: Math.max(60, clk.elapsedSec || timer.targetDurationSec),
      timerSnapshot: frozen,
    });
  }, [timer]);

  const openEarlyExitPrompt = useCallback(() => {
    if (!timer) return;
    const tNow = Date.now();
    const clk = computeTimerClock(timer, tNow);
    const frozen = timer.status === 'running' ? { ...timer, status: 'paused', pausedAtMs: tNow } : timer;
    setTimer(frozen);
    savePersistedTimer(frozen);
    setEarlyExitPrompt({
      mode: timer.mode,
      durationSec: Math.max(60, clk.elapsedSec),
      timerSnapshot: frozen,
      detectedIdle: false,
    });
  }, [timer]);

  const submitSessionLog = useCallback(
    async ({
      status = 'completed',
      abandonReason = null,
      abandonNote = '',
      whatLearned = '',
      confidence = 4,
      blockers = '',
      wrapUpSkipped = false,
      snapshot = null,
      durationSecOverride = null,
    }) => {
      const snap = snapshot || wrapUpPrompt?.timerSnapshot || earlyExitPrompt?.timerSnapshot || timer;
      if (!snap) return null;

      setSubmittingSession(true);
      try {
        const res = await api.post('/cs-mentor/coach/session-complete', {
          blockId: snap.blockId || null,
          type: snap.mode,
          startAt: new Date(snap.startedAtMs).toISOString(),
          endAt: new Date().toISOString(),
          durationSec: Math.max(60, Math.round(durationSecOverride ?? snap.targetDurationSec)),
          status,
          abandonReason,
          abandonNote,
          topicId: snap.topicId || null,
          topicName: snap.topicName || '',
          levelId: snap.levelId || null,
          projectId: snap.projectId || null,
          projectName: snap.projectName || '',
          milestone: snap.milestone || '',
          whatLearned,
          confidence,
          blockers,
          wrapUpSkipped,
        });

        const payload = res.data?.data;
        setLatestFeedback({
          ...(payload?.feedback || {}),
          topPatternAlert: payload?.topPatternAlert || null,
        });

        // Refresh overview BEFORE dismissing wrap-up / early-exit modals so pattern stats are immediately current
        await refreshOverview();
        clearPersistedTimer();
        setTimer(null);
        setWrapUpPrompt(null);
        setEarlyExitPrompt(null);

        // If Learn block completed (not abandoned), auto-prompt Build transition (Section 3.12)
        if (snap.mode === 'learning' && payload?.session?.status === 'completed') {
          setPendingBuildTransition({
            projectId: snap.projectId || null,
            projectName: snap.projectName || 'Practical Project Build',
            milestone: snap.milestone || '',
            levelId: snap.levelId || null,
            buildMin: snap.linkedBuildDurationMin || 120,
          });
        }

        toast.success(payload?.feedback?.headline || 'Session logged cleanly!');
        return payload;
      } catch (err) {
        toast.error(err.message || 'Could not log study session');
        return null;
      } finally {
        setSubmittingSession(false);
      }
    },
    [wrapUpPrompt, earlyExitPrompt, timer, refreshOverview, toast]
  );

  const testAlarmAndNotification = useCallback(async () => {
    playTimerAlarmChime('test');
    const perm = await requestNotificationPermissionSafe();
    setNotifPermission(perm);
    const notif = await dispatchBackgroundNotification({
      title: 'Room Zero Alarm Check',
      body: 'Sound + background notification channel armed cleanly.',
      tag: 'r0-test-alarm',
    });
    if (notif.delivered) {
      toast.success('Alarm chime played & Browser Notification delivered!');
    } else {
      toast.info(`Alarm chime played (notification status: ${notif.channel}).`);
    }
  }, [toast]);

  const clock = computeTimerClock(timer, nowMs);

  return {
    overview,
    loadingOverview,
    refreshOverview,
    timer,
    clock,
    alarmMuted,
    setAlarmMuted,
    notifPermission,
    startTimer,
    pauseTimer,
    resumeTimer,
    openDoneWrapUp,
    openEarlyExitPrompt,
    submitSessionLog,
    submittingSession,
    wrapUpPrompt,
    setWrapUpPrompt,
    earlyExitPrompt,
    setEarlyExitPrompt,
    pendingBuildTransition,
    setPendingBuildTransition,
    latestFeedback,
    setLatestFeedback,
    testAlarmAndNotification,
  };
}
