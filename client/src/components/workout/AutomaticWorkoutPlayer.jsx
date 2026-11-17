import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Volume2,
  VolumeX,
  AlertOctagon,
  Clock,
  ChevronRight,
  Plus,
  SkipForward,
  CheckCircle2,
  HeartHandshake,
  HelpCircle,
  Sliders,
  Shuffle,
} from 'lucide-react';
import ExerciseFigure from '../ExerciseFigure.jsx';
import { getExercise, resolveExerciseKey } from '../../config/exerciseRegistry.js';
import voiceAudioService from '../../services/voiceAudioService.js';
import {
  DEFAULT_GUIDED_SETTINGS,
  WORKOUT_VOICE_CONFIG,
  resolveGuidedAudioState,
} from '../../config/workoutVoiceConfig.js';
import {
  buildWorkoutTimeline,
  collectTimelineAudioCues,
  getActiveSegmentAtTime,
  normalizeTimelineSettings,
  recomputeTimelineAfterRestChange,
} from '../../utils/workoutTimeline.js';
import {
  EFFORT_SCALE_ANCHORS,
  EXERTION_HELP_COPY,
  getEffortAnchorText,
  computeDurationWeightedRPE,
  computeFosterTrainingLoad,
} from '../../utils/exertion.js';

export const WORKOUT_PLAYER_STATES = {
  PRE_START: 'PRE_START',
  SETUP_COUNTDOWN: 'SETUP_COUNTDOWN',
  SET_ACTIVE: 'SET_ACTIVE',
  REST: 'REST',
  DONE: 'DONE',
  STOPPED_EARLY: 'STOPPED_EARLY',
};

export const WORKOUT_CHECKPOINT_KEY = 'bf_active_workout_checkpoint_v1';
const CHECKPOINT_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export function readActiveWorkoutCheckpoint() {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(WORKOUT_CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.savedAtMs || Date.now() - parsed.savedAtMs > CHECKPOINT_MAX_AGE_MS) {
      window.localStorage.removeItem(WORKOUT_CHECKPOINT_KEY);
      return null;
    }
    if (!parsed.session?.exercises?.length || !parsed.timeline?.segments?.length) {
      return null;
    }
    if (Date.now() >= parsed.timeline.endTimeMs) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveWorkoutCheckpoint() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(WORKOUT_CHECKPOINT_KEY);
  } catch {
    // Ignore storage failures
  }
}

function createInitialLogs(exercises = [], savedLogs = null) {
  const map = { ...(savedLogs || {}) };
  exercises.forEach((ex) => {
    if (!map[ex.exerciseKey]) {
      map[ex.exerciseKey] = {
        completionLevel: 'yes',
        exerciseEffort: null,
        formBrokeDown: false,
        verificationStatus: 'unverified_as_prescribed',
      };
    }
  });
  return map;
}

export default function AutomaticWorkoutPlayer({
  session,
  rpeMode = 'quick',
  quietMode = false,
  onToggleQuietMode,
  explicitUnmuteInQuiet = false,
  onToggleUnmuteInQuiet,
  onOpenSwapModal,
  onOpenSettings,
  onSwitchToManual,
  initialCheckpoint = null,
  settingsRevision = 0,
  onCompleteSession,
  onCancel,
}) {
  const exercises = useMemo(() => session?.exercises || [], [session]);

  const [guidedSettings, setGuidedSettings] = useState(() =>
    normalizeTimelineSettings(voiceAudioService.getSettings() || DEFAULT_GUIDED_SETTINGS)
  );
  const [localMuted, setLocalMuted] = useState(() => !voiceAudioService.voiceEnabled);

  const [timeline, setTimeline] = useState(() => {
    if (initialCheckpoint?.timeline) {
      return initialCheckpoint.timeline;
    }
    return buildWorkoutTimeline(session, guidedSettings, Date.now());
  });

  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;

  const [now, setNow] = useState(Date.now());
  const [stoppedEarly, setStoppedEarly] = useState(false);
  const [liveCaption, setLiveCaption] = useState('');

  const workoutStartTimestampRef = useRef(
    initialCheckpoint?.startTimeMs || timeline.startTimeMs || Date.now()
  );
  const prevTickMsRef = useRef(
    initialCheckpoint ? Date.now() - 1 : timeline.startTimeMs - 1
  );
  const spokenCueIdsRef = useRef(new Set());
  const setRestMetaRef = useRef(initialCheckpoint?.setRestMeta || {});
  const quickLogRestKeyRef = useRef('');
  const [quickLogContext, setQuickLogContext] = useState(null);

  // Sync updated audio settings when user saves settings modal mid-workout
  useEffect(() => {
    const latest = normalizeTimelineSettings(voiceAudioService.getSettings());
    setGuidedSettings(latest);
    setLocalMuted(!latest.voiceEnabled);
  }, [settingsRevision]);

  // If resuming checkpoint, pre-mark past cues older than 1800ms so we never replay old speech
  useEffect(() => {
    if (initialCheckpoint?.timeline) {
      const staleCutoff = Date.now() - WORKOUT_VOICE_CONFIG.STALE_GAP_MS;
      collectTimelineAudioCues(
        initialCheckpoint.timeline,
        initialCheckpoint.timeline.startTimeMs - 1,
        staleCutoff,
        guidedSettings,
        spokenCueIdsRef.current
      );
      prevTickMsRef.current = staleCutoff;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh timeline cleanly if exercises change via Adaptive Swap during session
  const lastExerciseSigRef = useRef(
    exercises.map((e) => `${e.exerciseKey}:${e.sets?.length}`).join('|')
  );
  useEffect(() => {
    const nextSig = exercises.map((e) => `${e.exerciseKey}:${e.sets?.length}`).join('|');
    if (nextSig === lastExerciseSigRef.current) return;
    lastExerciseSigRef.current = nextSig;

    const nowMs = Date.now();
    const rebuilt = buildWorkoutTimeline(session, guidedSettings, timelineRef.current.startTimeMs);
    // Keep same elapsed position by clamping past cues up to nowMs - 1500
    collectTimelineAudioCues(
      rebuilt,
      rebuilt.startTimeMs - 1,
      Math.max(rebuilt.startTimeMs, nowMs - 1500),
      guidedSettings,
      spokenCueIdsRef.current
    );
    prevTickMsRef.current = Math.max(rebuilt.startTimeMs, nowMs - 1500);
    setTimeline(rebuilt);
  }, [exercises, session, guidedSettings]);

  // Exertion tracking
  const [exerciseLogs, setExerciseLogs] = useState(() =>
    createInitialLogs(exercises, initialCheckpoint?.exerciseLogs)
  );
  const [overallRpe, setOverallRpe] = useState(initialCheckpoint?.overallRpe ?? 7);
  const manualRpeOverrideRef = useRef(false);
  const [showExertionHelp, setShowExertionHelp] = useState(false);
  const [sessionNotes, setSessionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync new exercise keys on swap into exerciseLogs
  useEffect(() => {
    setExerciseLogs((prev) => createInitialLogs(exercises, prev));
  }, [exercises]);

  const updateExerciseLog = useCallback(
    (exerciseKey, patch, markVerified = true) => {
      setExerciseLogs((prev) => {
        const existing = prev[exerciseKey] || {
          completionLevel: 'yes',
          exerciseEffort: null,
          formBrokeDown: false,
          verificationStatus: 'unverified_as_prescribed',
        };
        const updated = {
          ...existing,
          ...patch,
          verificationStatus: markVerified ? 'verified' : existing.verificationStatus,
        };
        const nextMap = { ...prev, [exerciseKey]: updated };

        if (!manualRpeOverrideRef.current) {
          const enriched = exercises.map((ex) => ({
            ...ex,
            exerciseEffort: nextMap[ex.exerciseKey]?.exerciseEffort ?? null,
          }));
          setOverallRpe(computeDurationWeightedRPE(enriched, 7));
        }
        return nextMap;
      });
    },
    [exercises]
  );

  // Emergency stop hold timer (2.0s hold)
  const [emergencyHoldProgress, setEmergencyHoldProgress] = useState(0);
  const emergencyHoldIntervalRef = useRef(null);
  const [painLocation, setPainLocation] = useState('');

  const speechSupported = useMemo(() => voiceAudioService.isSpeechSupported(), []);

  const effectiveAudioState = useMemo(
    () =>
      resolveGuidedAudioState({
        voiceEnabled: !localMuted && guidedSettings.voiceEnabled,
        quietMode,
        explicitUnmuteInQuiet,
        speechSupported,
        captionsEnabled: guidedSettings.captionsEnabled,
      }),
    [localMuted, guidedSettings.voiceEnabled, guidedSettings.captionsEnabled, quietMode, explicitUnmuteInQuiet, speechSupported]
  );
  const effectiveAudioRef = useRef(effectiveAudioState);
  effectiveAudioRef.current = effectiveAudioState;

  const settingsRef = useRef(guidedSettings);
  settingsRef.current = guidedSettings;

  // Dispatch due audio cues from the pre-computed timeline
  const dispatchTimelineCues = useCallback((currNow) => {
    const tl = timelineRef.current;
    if (!tl) return;
    const due = collectTimelineAudioCues(
      tl,
      prevTickMsRef.current,
      currNow,
      settingsRef.current,
      spokenCueIdsRef.current
    );
    prevTickMsRef.current = currNow;

    if (due.length === 0) return;
    const audio = effectiveAudioRef.current;

    due.forEach((cue) => {
      if (settingsRef.current.beepsEnabled && cue.beep) {
        voiceAudioService.playCueBeep(cue.beep);
      }
      if (audio.captionsActive) {
        setLiveCaption(cue.text);
      }
      if (audio.vibrateActive && cue.priority === 'high') {
        voiceAudioService.triggerVibration([70]);
      }
      voiceAudioService.speak(cue.text, {
        priority: cue.priority,
        muted: !audio.shouldSpeak,
        state: cue.state,
        source: cue.source,
      });
    });
  }, []);

  // Main clock tick: rAF + 200ms fallback + visibilitychange resync
  useEffect(() => {
    if (stoppedEarly) return undefined;

    let animId;
    const syncTick = () => {
      const currNow = Date.now();
      setNow(currNow);
      dispatchTimelineCues(currNow);
    };

    syncTick();

    const rafLoop = () => {
      syncTick();
      animId = requestAnimationFrame(rafLoop);
    };
    animId = requestAnimationFrame(rafLoop);

    const intervalId = setInterval(syncTick, 200);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncTick();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      cancelAnimationFrame(animId);
      clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [stoppedEarly, dispatchTimelineCues]);

  // Derived active state & segment
  const activeInfo = useMemo(() => getActiveSegmentAtTime(timeline, now), [timeline, now]);
  const activeSeg = activeInfo.segment;
  const activeSegIdx = activeInfo.segmentIndex;

  const playerState = useMemo(() => {
    if (stoppedEarly) return WORKOUT_PLAYER_STATES.STOPPED_EARLY;
    if (activeInfo.status === 'DONE') return WORKOUT_PLAYER_STATES.DONE;
    if (!activeSeg) return WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN;
    return WORKOUT_PLAYER_STATES[activeSeg.type] || WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN;
  }, [stoppedEarly, activeInfo.status, activeSeg]);

  // Release wake lock & clear checkpoint once workout finishes cleanly
  useEffect(() => {
    if (playerState === WORKOUT_PLAYER_STATES.DONE) {
      voiceAudioService.releaseWakeLock();
      clearActiveWorkoutCheckpoint();
    }
  }, [playerState]);

  // Throttled localStorage checkpoint writer during active workout
  useEffect(() => {
    if (
      playerState === WORKOUT_PLAYER_STATES.DONE ||
      playerState === WORKOUT_PLAYER_STATES.STOPPED_EARLY
    ) {
      return;
    }
    try {
      window.localStorage?.setItem(
        WORKOUT_CHECKPOINT_KEY,
        JSON.stringify({
          savedAtMs: Date.now(),
          startTimeMs: workoutStartTimestampRef.current,
          session,
          timeline,
          exerciseLogs,
          setRestMeta: setRestMetaRef.current,
          overallRpe,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [playerState, activeSegIdx, timeline, exerciseLogs, overallRpe, session]);

  // Non-blocking Quick-Log card context during REST after final set of an exercise
  useEffect(() => {
    if (activeSeg?.type === 'REST' && activeSeg.isSameExercise === false) {
      if (quickLogRestKeyRef.current !== activeSeg.id) {
        quickLogRestKeyRef.current = activeSeg.id;
        setQuickLogContext({
          exerciseKey: activeSeg.exerciseKey,
          exerciseName: activeSeg.spokenName || activeSeg.exerciseKey,
        });
      }
    } else if (activeSeg?.type !== 'REST') {
      quickLogRestKeyRef.current = '';
      setQuickLogContext(null);
    }
  }, [activeSeg]);

  // Current exercise identity (SSOT guaranteed match across title, voice, and [data-exercise-id])
  const currentExIdx = activeSeg?.exIdx ?? 0;
  const currentSetIdx = activeSeg?.setIdx ?? 0;
  const currentEx = exercises[currentExIdx] || exercises[0];
  const currentExKey = useMemo(
    () => activeSeg?.exerciseKey || resolveExerciseKey(currentEx) || currentEx?.exerciseKey,
    [activeSeg, currentEx]
  );
  const currentExMeta = useMemo(() => getExercise(currentExKey), [currentExKey]);
  const currentExTitle = currentExMeta?.name || activeSeg?.exerciseTitle || currentEx?.name || 'Exercise';

  // Next up metadata
  const nextExTitle = useMemo(() => {
    if (!activeSeg) return null;
    if (activeSeg.type === 'REST') {
      if (activeSeg.isSameExercise) {
        return `Set ${activeSeg.nextSetIdx + 1} of ${activeSeg.nextTotalSets} · ${activeSeg.nextExerciseTitle}`;
      }
      const nextMeta = getExercise(activeSeg.nextExerciseKey);
      return nextMeta?.name || activeSeg.nextExerciseTitle;
    }
    const nextSeg = timeline.segments?.[activeSegIdx + 1];
    if (nextSeg?.type === 'REST') {
      const targetMeta = getExercise(nextSeg.nextExerciseKey);
      if (nextSeg.isSameExercise) {
        return `Set ${nextSeg.nextSetIdx + 1} of ${nextSeg.nextTotalSets} · ${targetMeta?.name || nextSeg.nextExerciseTitle}`;
      }
      return targetMeta?.name || nextSeg.nextExerciseTitle;
    }
    if (nextSeg?.type === 'SET_ACTIVE') {
      return `Set ${nextSeg.setIdx + 1} of ${nextSeg.totalSetsForEx} · ${nextSeg.exerciseTitle}`;
    }
    return null;
  }, [activeSeg, activeSegIdx, timeline.segments]);

  // Segment timing & progress counters
  const remainingMs = activeSeg ? Math.max(0, activeSeg.endMs - now) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const elapsedInSegMs = activeSeg ? Math.max(0, now - activeSeg.startMs) : 0;

  const isIsometric = Boolean(activeSeg?.isIsometric);
  const targetReps = activeSeg?.targetReps || 10;
  const targetHoldSec = activeSeg?.targetHoldSec || 30;
  const repDurationMs = activeSeg?.repDurationMs || 2500;

  const currentRep = useMemo(() => {
    if (playerState !== WORKOUT_PLAYER_STATES.SET_ACTIVE || isIsometric) return 0;
    const rep = Math.min(targetReps, Math.floor(elapsedInSegMs / repDurationMs) + 1);
    return Math.max(1, rep);
  }, [playerState, isIsometric, elapsedInSegMs, repDurationMs, targetReps]);

  const repSubProgressPct = useMemo(() => {
    if (playerState !== WORKOUT_PLAYER_STATES.SET_ACTIVE || isIsometric) return 0;
    const within = elapsedInSegMs % repDurationMs;
    return Math.min(100, Math.round((within / repDurationMs) * 100));
  }, [playerState, isIsometric, elapsedInSegMs, repDurationMs]);

  const totalWorkoutSets = useMemo(
    () => exercises.reduce((acc, ex) => acc + (ex.sets?.length || 0), 0),
    [exercises]
  );

  const completedSetsCount = useMemo(() => {
    if (playerState === WORKOUT_PLAYER_STATES.DONE) return totalWorkoutSets;
    let count = 0;
    for (let i = 0; i < currentExIdx; i += 1) {
      count += exercises[i]?.sets?.length || 0;
    }
    count += currentSetIdx;
    return count;
  }, [playerState, totalWorkoutSets, currentExIdx, currentSetIdx, exercises]);

  const overallPercent = Math.min(
    100,
    Math.round((completedSetsCount / (totalWorkoutSets || 1)) * 100)
  );

  const totalRemainingWorkoutSec = useMemo(() => {
    if (playerState === WORKOUT_PLAYER_STATES.DONE || stoppedEarly) return 0;
    return Math.max(0, Math.round((timeline.endTimeMs - now) / 1000));
  }, [playerState, stoppedEarly, timeline.endTimeMs, now]);

  const formattedStartTime = useMemo(
    () =>
      new Date(workoutStartTimestampRef.current).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    []
  );

  const projectedEndTimeStr = useMemo(() => {
    const est = new Date(now + totalRemainingWorkoutSec * 1000);
    return est.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [now, totalRemainingWorkoutSec]);

  // ── Rest Controls (+15s Extend & Skip Rest) ──
  const {
    MIN_REST_FLOOR_SEC = 5,
    REST_EXTEND_STEP_SEC = 15,
    REST_EXTEND_MAX_PER_REST_SEC = 60,
    REST_EXTEND_MAX_PER_WORKOUT_SEC = 300,
  } = WORKOUT_VOICE_CONFIG.restLimits;

  const restStepSec = guidedSettings.restExtendStepSec || REST_EXTEND_STEP_SEC;
  const restFloorSec = Math.max(
    MIN_REST_FLOOR_SEC,
    (activeSeg?.transitionCountdownSec || guidedSettings.transitionCountdownSec || 5) + 3
  );

  const canSkipRest = playerState === WORKOUT_PLAYER_STATES.REST && remainingSec > restFloorSec;
  const canExtendRest =
    playerState === WORKOUT_PLAYER_STATES.REST &&
    (activeSeg?.extendedSec || 0) + restStepSec <= REST_EXTEND_MAX_PER_REST_SEC &&
    (timeline.workoutExtendedSec || 0) + restStepSec <= REST_EXTEND_MAX_PER_WORKOUT_SEC;

  const handleExtendRest = () => {
    if (!canExtendRest) return;
    const nowMs = Date.now();
    const res = recomputeTimelineAfterRestChange(timelineRef.current, activeSegIdx, {
      deltaSec: restStepSec,
      nowMs,
    });
    if (res.appliedDeltaSec > 0) {
      setTimeline(res.timeline);
      const updatedSeg = res.timeline.segments[activeSegIdx];
      setRestMetaRef.current[`${updatedSeg.exIdx}_${updatedSeg.setIdx}`] = {
        ...(setRestMetaRef.current[`${updatedSeg.exIdx}_${updatedSeg.setIdx}`] || {}),
        actualRestSec: updatedSeg.restSec,
      };
      if (guidedSettings.beepsEnabled) {
        voiceAudioService.playTick();
      }
    }
  };

  const handleSkipRest = () => {
    if (!canSkipRest) return;
    const nowMs = Date.now();
    const elapsedBeforeSkip = activeSeg
      ? Math.max(0, Math.round((nowMs - activeSeg.startMs) / 1000))
      : 0;
    const res = recomputeTimelineAfterRestChange(timelineRef.current, activeSegIdx, {
      skipToCountdown: true,
      nowMs,
    });
    if (!res.blockedReason) {
      const updatedSeg = res.timeline.segments[activeSegIdx];
      setRestMetaRef.current[`${updatedSeg.exIdx}_${updatedSeg.setIdx}`] = {
        restSkipped: true,
        shortenedRest: true,
        actualRestSec: elapsedBeforeSkip + res.newRestSec,
      };
      timelineRef.current = res.timeline;
      setTimeline(res.timeline);
      setQuickLogContext(null);
      prevTickMsRef.current = nowMs - 1;
      dispatchTimelineCues(nowMs);
    }
  };

  const handleToggleMute = () => {
    if (quietMode) {
      if (onToggleUnmuteInQuiet) {
        onToggleUnmuteInQuiet();
      }
      return;
    }
    const nextMuted = !localMuted;
    setLocalMuted(nextMuted);
    voiceAudioService.setVoiceEnabled(!nextMuted);
  };

  // ── Emergency Stop (Press-and-Hold 2.0s) ──
  const triggerEmergencyStop = () => {
    clearActiveWorkoutCheckpoint();
    voiceAudioService.cancelSpeech();
    voiceAudioService.playEmergencyTone();
    voiceAudioService.speak(WORKOUT_VOICE_CONFIG.voiceScript.emergencyStop, {
      priority: 'high',
      state: 'STOPPED_EARLY',
      source: 'emergency_stop',
      muted: !effectiveAudioState.shouldSpeak,
    });
    voiceAudioService.releaseWakeLock();
    setStoppedEarly(true);
  };

  const startEmergencyHold = () => {
    if (emergencyHoldIntervalRef.current) clearInterval(emergencyHoldIntervalRef.current);
    const holdStartTime = Date.now();
    emergencyHoldIntervalRef.current = setInterval(() => {
      const heldMs = Date.now() - holdStartTime;
      const progress = Math.min(1.0, heldMs / 2000);
      setEmergencyHoldProgress(progress);
      if (progress >= 1.0) {
        clearInterval(emergencyHoldIntervalRef.current);
        triggerEmergencyStop();
      }
    }, 40);
  };

  const cancelEmergencyHold = () => {
    if (emergencyHoldIntervalRef.current) {
      clearInterval(emergencyHoldIntervalRef.current);
      emergencyHoldIntervalRef.current = null;
    }
    setEmergencyHoldProgress(0);
  };

  // ── Session Submission after follow-along ──
  const handleSubmitSession = async () => {
    setIsSubmitting(true);
    clearActiveWorkoutCheckpoint();
    const durationMin = Math.max(
      1,
      Math.round((Date.now() - workoutStartTimestampRef.current) / 60000)
    );
    const sessionLoad = computeFosterTrainingLoad(overallRpe, durationMin);

    const compiledExercises = exercises.map((ex, exIdx) => {
      const logEntry = exerciseLogs[ex.exerciseKey] || {};
      const completionLevel = logEntry.completionLevel || 'yes';
      const sets = (ex.sets || []).map((s, setIdx) => {
        const hasManualOverride =
          logEntry.actualVolume !== undefined &&
          logEntry.actualVolume !== '' &&
          Number.isInteger(Number(logEntry.actualVolume)) &&
          Number(logEntry.actualVolume) >= 0;

        let actualReps = ex.isIsometric
          ? 0
          : hasManualOverride
          ? Number(logEntry.actualVolume)
          : s.targetReps;
        let actualHoldSec = ex.isIsometric
          ? hasManualOverride
            ? Number(logEntry.actualVolume)
            : s.targetHoldSec
          : 0;
        let completed = true;

        if (!hasManualOverride && completionLevel === 'mostly') {
          actualReps = Math.max(0, Math.round(s.targetReps * 0.85));
          actualHoldSec = Math.max(0, Math.round(s.targetHoldSec * 0.85));
          completed = true;
        } else if (!hasManualOverride && completionLevel === 'no') {
          actualReps = Math.max(0, Math.round(s.targetReps * 0.5));
          actualHoldSec = Math.max(0, Math.round(s.targetHoldSec * 0.5));
          completed = false;
        }

        const restMeta = setRestMetaRef.current[`${exIdx}_${setIdx}`] || {};
        return {
          ...s,
          actualReps,
          actualHoldSec,
          completed,
          rpe: rpeMode === 'detailed' && logEntry.exerciseEffort ? logEntry.exerciseEffort : null,
          restSkipped: Boolean(restMeta.restSkipped),
          shortenedRest: Boolean(restMeta.shortenedRest || restMeta.restSkipped),
          actualRestSec: restMeta.actualRestSec ?? null,
        };
      });

      return {
        ...ex,
        sets,
        exerciseEffort: logEntry.exerciseEffort ?? null,
        formBrokeDown: Boolean(logEntry.formBrokeDown),
        verificationStatus: logEntry.verificationStatus || 'unverified_as_prescribed',
      };
    });

    try {
      await onCompleteSession({
        muscleGroup: session.muscleGroup,
        programName: session.programName,
        durationMin,
        exercises: compiledExercises,
        overallRPE: overallRpe,
        sessionLoad,
        rpeMode,
        notes: sessionNotes,
      });
    } catch (err) {
      console.error('Session submission error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const stateBadgeConfig = useMemo(() => {
    switch (playerState) {
      case WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN:
        return { label: 'GET READY', cls: 'bg-amber-500 text-slate-950' };
      case WORKOUT_PLAYER_STATES.SET_ACTIVE:
        return { label: 'WORK', cls: 'bg-emerald-600 text-white' };
      case WORKOUT_PLAYER_STATES.REST:
        return { label: 'REST', cls: 'bg-sky-600 text-white' };
      case WORKOUT_PLAYER_STATES.DONE:
        return { label: 'COMPLETE', cls: 'bg-emerald-600 text-white' };
      case WORKOUT_PLAYER_STATES.STOPPED_EARLY:
        return { label: 'STOPPED', cls: 'bg-rose-600 text-white' };
      default:
        return { label: playerState, cls: 'bg-slate-600 text-white' };
    }
  }, [playerState]);

  const restTotalSecForRing = activeSeg?.restSec || 60;

  return (
    <div
      data-testid="automatic-workout-player"
      data-player-state={playerState}
      className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b111e] p-4 sm:p-6 shadow-2xl space-y-4 font-sans select-none"
    >
      {/* Top Bar: Progress, ETA, Quiet/Mute/Settings/Emergency Stop */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
        <div className="flex-1 space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-mono">
            <div className="flex items-center gap-2 min-w-0">
              <span
                data-testid="guided-phase-badge"
                className={`px-2 py-0.5 rounded font-black text-[10px] uppercase tracking-wider shrink-0 ${stateBadgeConfig.cls}`}
              >
                {stateBadgeConfig.label}
              </span>
              <span className="font-bold uppercase text-orange-600 dark:text-orange-400 truncate">
                {session?.programName || session?.muscleGroup || 'Guided Session'}
              </span>
            </div>
            <span className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
              Set {Math.min(totalWorkoutSets, completedSetsCount + (playerState === WORKOUT_PLAYER_STATES.SET_ACTIVE ? 1 : 0))} of {totalWorkoutSets} ({overallPercent}%)
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full transition-all duration-300"
              style={{ width: `${overallPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Clock size={12} className="text-orange-500 shrink-0" />
              <span>
                Started {formattedStartTime} · Est. finish {projectedEndTimeStr}
              </span>
              {(timeline.workoutExtendedSec || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                  +{timeline.workoutExtendedSec}s
                </span>
              )}
            </div>
            <span className="shrink-0 tabular-nums font-bold">
              {Math.ceil(totalRemainingWorkoutSec / 60)}m left
            </span>
          </div>
        </div>

        {/* Non-blocking Quick Controls + Emergency Stop */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="guided-voice-mute-btn"
            onClick={handleToggleMute}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-mono font-bold flex items-center gap-1.5 transition-colors ${
              effectiveAudioState.shouldSpeak
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {effectiveAudioState.shouldSpeak ? (
              <>
                <Volume2 size={14} />
                <span>Voice ON</span>
              </>
            ) : (
              <>
                <VolumeX size={14} />
                <span>Muted</span>
              </>
            )}
          </button>

          {onToggleQuietMode && (
            <button
              type="button"
              data-testid="context-quiet-mode-toggle"
              onClick={onToggleQuietMode}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-mono font-bold transition-colors ${
                quietMode
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              Quiet: {quietMode ? 'ON' : 'OFF'}
            </button>
          )}

          {onOpenSettings && playerState !== WORKOUT_PLAYER_STATES.DONE && (
            <button
              type="button"
              data-testid="player-settings-btn"
              onClick={onOpenSettings}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 text-xs font-mono font-bold flex items-center gap-1"
              title="Voice & Timing Settings"
            >
              <Sliders size={14} />
              <span className="hidden sm:inline">Audio</span>
            </button>
          )}

          {onSwitchToManual &&
            playerState !== WORKOUT_PLAYER_STATES.DONE &&
            playerState !== WORKOUT_PLAYER_STATES.STOPPED_EARLY && (
              <button
                type="button"
                data-testid="switch-to-manual-btn"
                onClick={() => {
                  voiceAudioService.cancelSpeech();
                  voiceAudioService.releaseWakeLock();
                  onSwitchToManual();
                }}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-xs font-mono"
              >
                Manual
              </button>
            )}

          {playerState !== WORKOUT_PLAYER_STATES.DONE &&
            playerState !== WORKOUT_PLAYER_STATES.STOPPED_EARLY && (
              <button
                type="button"
                data-testid="emergency-stop-btn"
                onMouseDown={startEmergencyHold}
                onMouseUp={cancelEmergencyHold}
                onMouseLeave={cancelEmergencyHold}
                onTouchStart={startEmergencyHold}
                onTouchEnd={cancelEmergencyHold}
                className="relative min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold flex items-center gap-1.5 overflow-hidden transition-all active:scale-95"
                title="Press and hold 2 seconds to stop immediately for pain or dizziness"
              >
                <div
                  className="absolute inset-0 bg-rose-600/30 transition-all pointer-events-none"
                  style={{ width: `${emergencyHoldProgress * 100}%` }}
                />
                <AlertOctagon size={14} className="shrink-0 relative z-10" />
                <span className="relative z-10">
                  {emergencyHoldProgress > 0
                    ? `Hold ${Math.round(emergencyHoldProgress * 100)}%`
                    : 'Stop'}
                </span>
              </button>
            )}
        </div>
      </div>

      {/* Live Captions & Speech Fallback HUD (No aria-live double reading) */}
      {(effectiveAudioState.captionsActive || !speechSupported) &&
        playerState !== WORKOUT_PLAYER_STATES.DONE &&
        playerState !== WORKOUT_PLAYER_STATES.STOPPED_EARLY && (
          <div className="px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
              <p
                data-testid="guided-voice-captions"
                className="font-mono font-semibold text-slate-800 dark:text-slate-100 truncate"
              >
                {liveCaption || `Get ready for ${currentExTitle}.`}
              </p>
            </div>
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
              {effectiveAudioState.fallbackReason === 'quiet_mode_muted'
                ? 'Quiet Mode: Captions + Vibration'
                : effectiveAudioState.shouldSpeak
                ? 'Hands-Free Voice Active'
                : 'Audio Muted (Captions Active)'}
            </span>
          </div>
        )}

      {!speechSupported && (
        <p
          data-testid="speech-fallback-notice"
          className="text-[11px] font-mono text-amber-600 dark:text-amber-400 px-1"
        >
          Browser speech synthesis unavailable — live text captions &amp; haptic cues active automatically.
        </p>
      )}

      {/* STATE 1: SETUP_COUNTDOWN (2m-readable Get Ready Stage + Form Preview) */}
      {playerState === WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN && (
        <div className="p-5 sm:p-8 rounded-3xl border-2 border-amber-500/40 bg-amber-50/70 dark:bg-slate-900 flex flex-col items-center text-center space-y-4 min-h-[380px]">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-amber-700 dark:text-amber-400">
            <span>Get Ready · First Exercise</span>
            <span>•</span>
            <span>Set 1 of {activeSeg?.totalSetsForEx || 1}</span>
          </div>

          <h2
            data-testid="active-exercise-title"
            className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight"
          >
            {currentExTitle}
          </h2>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 w-full py-2">
            <div className="w-32 h-32 rounded-full border-4 border-amber-500 flex flex-col items-center justify-center bg-white dark:bg-slate-950 shadow-lg shrink-0">
              <span
                data-testid="setup-countdown-number"
                className="text-5xl font-black font-mono tabular-nums text-amber-600 dark:text-amber-400"
              >
                {remainingSec}
              </span>
              <span className="text-[10px] font-mono uppercase text-slate-400">sec</span>
            </div>

            <div
              style={{ contain: 'layout paint' }}
              className="w-full max-w-[240px] aspect-square overflow-hidden rounded-2xl border border-amber-500/20 bg-white dark:bg-slate-950"
            >
              <ExerciseFigure
                key={`setup_${currentExKey}`}
                exercise={currentEx}
                exerciseKey={currentExKey}
                className="w-full h-full"
              />
            </div>
          </div>

          <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
            Target: {isIsometric ? `${targetHoldSec}s hold` : `${targetReps} reps`} · Starts automatically on Go
          </p>
        </div>
      )}

      {/* STATE 2: SET_ACTIVE (High-Contrast Glanceable Work Stage) */}
      {playerState === WORKOUT_PLAYER_STATES.SET_ACTIVE && (
        <div className="p-5 sm:p-6 rounded-3xl border-2 border-emerald-500/40 bg-emerald-50/40 dark:bg-slate-900/70 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded text-[11px] font-mono font-bold uppercase bg-emerald-600 text-white">
                  Exercise {currentExIdx + 1} of {exercises.length}
                </span>
                <span className="px-2.5 py-0.5 rounded text-[11px] font-mono font-bold uppercase bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                  Set {currentSetIdx + 1} of {activeSeg?.totalSetsForEx || currentEx?.sets?.length || 1}
                </span>
              </div>
              <h2
                data-testid="active-exercise-title"
                className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white mt-1.5 tracking-tight"
              >
                {currentExTitle}
              </h2>
            </div>

            {/* Giant Rep / Hold Ticker */}
            <div className="bg-white dark:bg-slate-950 border border-emerald-500/30 rounded-2xl px-6 py-3 min-w-[165px] text-right font-mono shadow-sm">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold block">
                {isIsometric ? 'Hold Remaining' : 'Rep Counter'}
              </span>
              <div className="flex items-baseline justify-end gap-1.5">
                <span
                  data-testid="active-rep-counter"
                  className="text-5xl sm:text-6xl font-black tabular-nums text-emerald-600 dark:text-emerald-400 leading-none"
                >
                  {isIsometric ? `${remainingSec}s` : currentRep}
                </span>
                <span className="text-sm text-slate-400 font-bold tabular-nums">
                  /{isIsometric ? `${targetHoldSec}s` : targetReps}
                </span>
              </div>
              {!isIsometric && (
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-2">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-100"
                    style={{ width: `${repSubProgressPct}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Bounded Anatomical Animation */}
          <div className="grid grid-cols-1 place-items-center w-full">
            <div
              style={{ contain: 'layout paint' }}
              className="w-full max-w-[320px] sm:max-w-[360px] aspect-square overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            >
              <ExerciseFigure
                key={`${currentExKey}_${currentSetIdx}`}
                exercise={currentEx}
                exerciseKey={currentExKey}
                className="w-full h-full"
              />
            </div>
          </div>

          {/* Next Up Preview Strip */}
          {nextExTitle && (
            <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
              <span>Next Up:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                <span>{nextExTitle}</span>
                <ChevronRight size={14} className="text-orange-500" />
              </span>
            </div>
          )}
        </div>
      )}

      {/* STATE 3: REST (Calm Sky Recovery Card + +15s / Skip Rest / Adaptive Swap / Quick-Log) */}
      {playerState === WORKOUT_PLAYER_STATES.REST && (
        <div className="p-6 sm:p-8 rounded-3xl border-2 border-sky-500/40 bg-sky-50/70 dark:bg-slate-900 flex flex-col items-center justify-center text-center space-y-5 min-h-[380px]">
          <div className="space-y-1">
            <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-sky-600 text-white uppercase tracking-wider">
              Rest Interval
            </span>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 font-mono pt-1">
              Catch Your Breath
            </h3>
          </div>

          {/* Big Circular Rest Ring */}
          <div className="relative w-44 h-44 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="88"
                cy="88"
                r="76"
                fill="none"
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="9"
              />
              <circle
                cx="88"
                cy="88"
                r="76"
                fill="none"
                stroke="#0284c7"
                strokeWidth="9"
                strokeDasharray="477.5"
                strokeDashoffset={
                  477.5 * (1 - Math.min(1, remainingSec / Math.max(1, restTotalSecForRing)))
                }
                className="transition-all duration-200"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center font-mono">
              <span
                data-testid="rest-countdown-number"
                className="text-5xl font-black tabular-nums text-sky-600 dark:text-sky-400"
              >
                {remainingSec}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold">
                Seconds
              </span>
            </div>
          </div>

          {/* Next Up Preview */}
          <div className="text-sm font-mono text-slate-600 dark:text-slate-300">
            <span>Next up: </span>
            <strong className="text-slate-900 dark:text-white">{nextExTitle || 'Next Exercise'}</strong>
          </div>

          {/* Non-blocking Rest Controls */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                data-testid="extend-rest-btn"
                onClick={handleExtendRest}
                disabled={!canExtendRest}
                className={`flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-mono font-bold transition-all shadow ${
                  canExtendRest
                    ? 'bg-sky-600 hover:bg-sky-500 text-white active:scale-95'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Plus size={15} />
                <span>+{restStepSec}s Rest</span>
              </button>

              <button
                type="button"
                data-testid="skip-rest-btn"
                onClick={handleSkipRest}
                disabled={!canSkipRest}
                className={`flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-mono font-bold transition-all border ${
                  canSkipRest
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow active:scale-95'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed border-slate-300 dark:border-slate-700'
                }`}
              >
                <SkipForward size={15} />
                <span>
                  {canSkipRest
                    ? 'Skip rest'
                    : `Get ready (${activeSeg?.transitionCountdownSec || 5}s)`}
                </span>
              </button>

              {onOpenSwapModal && (
                <button
                  type="button"
                  data-testid="cant-do-right-now-btn"
                  onClick={() => onOpenSwapModal(activeSeg?.nextExIdx ?? currentExIdx)}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-mono font-bold border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 transition-colors"
                >
                  <Shuffle size={14} />
                  <span>Can&apos;t do next exercise</span>
                </button>
              )}
            </div>

            <div className="text-[10px] font-mono text-slate-500 space-x-2">
              <span>
                Interval: +{activeSeg?.extendedSec || 0}s / {REST_EXTEND_MAX_PER_REST_SEC}s max
              </span>
              <span>•</span>
              <span>
                Workout: +{timeline.workoutExtendedSec || 0}s / {REST_EXTEND_MAX_PER_WORKOUT_SEC}s max
              </span>
            </div>
          </div>

          {/* Non-Blocking Quick-Log Strip */}
          {quickLogContext && remainingSec > restFloorSec && (() => {
            const qLog = exerciseLogs[quickLogContext.exerciseKey] || {};
            return (
              <div
                data-testid="rest-quick-log-strip"
                className="w-full max-w-lg rounded-2xl border border-orange-500/30 bg-white dark:bg-slate-950/90 p-3.5 text-left space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="font-bold text-orange-600 dark:text-orange-400">
                    Quick-Log ({quickLogContext.exerciseName})
                  </span>
                  <span className="text-slate-400">Optional</span>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-mono">
                  <span className="text-slate-600 dark:text-slate-300">Effort (1–10):</span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {[6, 7, 8, 9, 10].map((val) => (
                      <button
                        key={val}
                        type="button"
                        data-testid={`quick-log-effort-${val}`}
                        onClick={() =>
                          updateExerciseLog(quickLogContext.exerciseKey, { exerciseEffort: val })
                        }
                        className={`px-2.5 py-1 rounded-lg font-bold border transition-all ${
                          qLog.exerciseEffort === val
                            ? 'bg-orange-600 text-white border-orange-500'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {val === 6 ? '≤6' : val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap text-[10px] font-mono text-slate-400">
                  <span>{getEffortAnchorText(qLog.exerciseEffort || 7)}</span>
                  <button
                    type="button"
                    data-testid="quick-log-form-btn"
                    onClick={() =>
                      updateExerciseLog(quickLogContext.exerciseKey, {
                        formBrokeDown: !qLog.formBrokeDown,
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                      qLog.formBrokeDown
                        ? 'bg-rose-600/20 text-rose-500 border-rose-500/40'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {qLog.formBrokeDown ? 'Form Broke Down ✓' : 'Form Broke Down?'}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* STATE 4: DONE (Independent Volume Steppers + Exertion Review) */}
      {playerState === WORKOUT_PLAYER_STATES.DONE && (() => {
        const elapsedMins = Math.max(
          1,
          Math.round((Date.now() - workoutStartTimestampRef.current) / 60000)
        );
        const fosterLoad = computeFosterTrainingLoad(overallRpe, elapsedMins);

        return (
          <div className="p-6 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 space-y-5 font-mono">
            <div className="flex items-start justify-between gap-3 border-b border-emerald-500/20 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    Workout Complete // Quick Review (&le;30s)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">
                    Confirm sets and adjust actual reps or holds freely (never clamped to target).
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="exertion-help-toggle"
                onClick={() => setShowExertionHelp((p) => !p)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1 hover:border-orange-500/40 shrink-0"
              >
                <HelpCircle size={14} className="text-orange-500" />
                <span>Why 2 Levels?</span>
              </button>
            </div>

            {showExertionHelp && (
              <div
                data-testid="exertion-help-panel"
                className="p-3.5 rounded-2xl border border-orange-500/25 bg-orange-500/5 text-xs font-sans text-slate-700 dark:text-slate-300 space-y-1.5"
              >
                <p className="font-bold font-mono text-orange-500">{EXERTION_HELP_COPY.title}</p>
                <p>{EXERTION_HELP_COPY.whyTwoLevels}</p>
                <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                  {EXERTION_HELP_COPY.tiers.map((t) => (
                    <li key={t.label}>
                      <strong>{t.label}:</strong> {t.detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2.5">
              {exercises.map((ex) => {
                const logEntry = exerciseLogs[ex.exerciseKey] || {};
                const isVerified = logEntry.verificationStatus === 'verified';

                return (
                  <div
                    key={ex.exerciseKey}
                    data-testid={`review-card-${ex.exerciseKey}`}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white text-xs">
                            {ex.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                              isVerified
                                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                            }`}
                          >
                            {isVerified ? 'Verified' : 'Unverified: as prescribed'}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {ex.sets?.length} sets • Target:{' '}
                          {ex.isIsometric ? `${ex.sets?.[0]?.targetHoldSec}s` : `${ex.sets?.[0]?.targetReps} reps`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs flex-wrap">
                        <div className="flex items-center gap-1 mr-1 border border-slate-200 dark:border-slate-700 rounded-xl px-1.5 py-0.5 bg-slate-50 dark:bg-slate-950">
                          <span className="text-[10px] text-slate-400 mr-1">
                            {ex.isIsometric ? 'Hold(s):' : 'Actual:'}
                          </span>
                          <button
                            type="button"
                            data-testid={`review-volume-minus-${ex.exerciseKey}`}
                            onClick={() => {
                              const cur =
                                logEntry.actualVolume !== undefined
                                  ? Number(logEntry.actualVolume)
                                  : ex.isIsometric
                                  ? ex.sets?.[0]?.targetHoldSec || 0
                                  : ex.sets?.[0]?.targetReps || 0;
                              updateExerciseLog(
                                ex.exerciseKey,
                                { actualVolume: Math.max(0, cur - 1) },
                                true
                              );
                            }}
                            className="w-6 h-6 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            data-testid={`review-actual-volume-input-${ex.exerciseKey}`}
                            value={
                              logEntry.actualVolume !== undefined
                                ? logEntry.actualVolume
                                : ex.isIsometric
                                ? ex.sets?.[0]?.targetHoldSec ?? 0
                                : ex.sets?.[0]?.targetReps ?? 0
                            }
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '' || (/^\d+$/.test(raw) && Number(raw) >= 0)) {
                                updateExerciseLog(
                                  ex.exerciseKey,
                                  { actualVolume: raw === '' ? '' : Number(raw) },
                                  true
                                );
                              }
                            }}
                            className="w-12 text-center bg-transparent font-bold text-slate-900 dark:text-white outline-none"
                          />
                          <button
                            type="button"
                            data-testid={`review-volume-plus-${ex.exerciseKey}`}
                            onClick={() => {
                              const cur =
                                logEntry.actualVolume !== undefined
                                  ? Number(logEntry.actualVolume)
                                  : ex.isIsometric
                                  ? ex.sets?.[0]?.targetHoldSec || 0
                                  : ex.sets?.[0]?.targetReps || 0;
                              updateExerciseLog(
                                ex.exerciseKey,
                                { actualVolume: Math.max(0, cur + 1) },
                                true
                              );
                            }}
                            className="w-6 h-6 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold"
                          >
                            +
                          </button>
                        </div>
                        {['yes', 'mostly', 'no'].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              updateExerciseLog(ex.exerciseKey, { completionLevel: val }, true)
                            }
                            className={`px-2.5 py-1 rounded-xl font-bold capitalize transition-all border ${
                              logEntry.completionLevel === val
                                ? val === 'yes'
                                  ? 'bg-emerald-600 text-white border-emerald-500'
                                  : val === 'mostly'
                                  ? 'bg-amber-600 text-white border-amber-500'
                                  : 'bg-slate-700 text-white border-slate-600'
                                : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            {val === 'yes' ? 'All Hit' : val === 'mostly' ? 'Mostly' : 'Short'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70 text-[11px]">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-slate-400 mr-1">Exercise Effort:</span>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() =>
                              updateExerciseLog(ex.exerciseKey, { exerciseEffort: num }, true)
                            }
                            className={`w-6 h-6 rounded-lg font-bold border transition-all ${
                              logEntry.exerciseEffort === num
                                ? 'bg-orange-600 text-white border-orange-500'
                                : 'bg-slate-100 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          updateExerciseLog(
                            ex.exerciseKey,
                            { formBrokeDown: !logEntry.formBrokeDown },
                            true
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg font-bold border text-[10px] self-start sm:self-auto ${
                          logEntry.formBrokeDown
                            ? 'bg-rose-600 text-white border-rose-500'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {logEntry.formBrokeDown ? 'Form broke down ✓' : 'Form broke down'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2 text-[10px] text-slate-500 dark:text-slate-400">
              {EFFORT_SCALE_ANCHORS.map((a) => (
                <span
                  key={a.value}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <strong>{a.label}:</strong> {a.description}
                </span>
              ))}
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
                  Overall Session Effort
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-orange-500">{overallRpe} / 10</span>
                  <span
                    data-testid="foster-training-load"
                    className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-500 text-[11px] font-bold"
                  >
                    Foster Load: {fosterLoad} AU ({overallRpe} × {elapsedMins}m)
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      manualRpeOverrideRef.current = true;
                      setOverallRpe(n);
                    }}
                    className={`flex-1 min-w-[28px] py-2 rounded-xl text-xs font-bold border transition-all ${
                      overallRpe === n
                        ? 'bg-orange-600 text-white border-orange-500'
                        : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Trainee Notes (Optional)
              </label>
              <input
                type="text"
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="e.g. Clean lockout on pushups, felt strong cadence."
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:border-orange-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                data-testid="log-follow-along-session-btn"
                onClick={handleSubmitSession}
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl font-bold text-xs bg-orange-600 hover:bg-orange-500 text-white shadow-lg shadow-orange-600/25 transition-all flex items-center gap-2 disabled:opacity-50"
              >
                <span>{isSubmitting ? 'Logging...' : 'Save & Complete Habit'}</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        );
      })()}

      {/* STATE 5: STOPPED EARLY (Emergency Pain or Dizziness) */}
      {playerState === WORKOUT_PLAYER_STATES.STOPPED_EARLY && (
        <div className="p-6 rounded-3xl border border-rose-500/40 bg-rose-500/10 space-y-4 font-mono">
          <div className="flex items-center gap-3 border-b border-rose-500/20 pb-3">
            <div className="p-2.5 rounded-2xl bg-rose-500/20 text-rose-500 border border-rose-500/30">
              <HeartHandshake size={24} />
            </div>
            <div>
              <h2 className="text-lg font-black text-rose-500">
                Workout Stopped for Trainee Safety
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-sans mt-0.5">
                Session ended immediately. Rest, hydrate, and breathe deeply.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 font-sans space-y-2">
            <p className="font-semibold text-rose-600 dark:text-rose-300">
              {WORKOUT_VOICE_CONFIG.voiceScript.emergencyStop}
            </p>
          </div>

          <div className="space-y-3 font-mono">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block uppercase">
              Where did you experience pain, dizziness, or distress?
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                'Dizziness / Faintness',
                'Chest Discomfort',
                'Wrists',
                'Shoulders',
                'Elbows',
                'Lower Back',
                'Knees',
                'Neck',
                'Other Fatigue',
              ].map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setPainLocation(loc)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    painLocation === loc
                      ? 'bg-rose-600 text-white border-rose-500'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              data-testid="return-to-planner-btn"
              onClick={onCancel}
              className="px-5 py-2.5 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-white transition-colors"
            >
              Return to Planner
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
