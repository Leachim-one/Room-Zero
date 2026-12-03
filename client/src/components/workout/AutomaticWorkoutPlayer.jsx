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
  Pause,
  Play,
  SkipBack,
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
  jumpWorkoutTimelineToSegment,
  normalizeTimelineSettings,
  peekNextTimelineCue,
  recomputeTimelineAfterRestChange,
  shiftWorkoutTimeline,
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
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  const pausedAtMsRef = useRef(null);
  const [stoppedEarly, setStoppedEarly] = useState(false);
  const [liveCaption, setLiveCaption] = useState('');

  useEffect(() => {
    voiceAudioService.warmUpSpeechEngine();
  }, []);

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

  // Dispatch due audio cues from the pre-computed timeline (with lead-in & pre-warming)
  const dispatchTimelineCues = useCallback((currNow) => {
    const tl = timelineRef.current;
    if (!tl || isPausedRef.current) return;
    const leadMs = WORKOUT_VOICE_CONFIG.CUE_LEAD_IN_MS || 110;
    const targetNow = currNow + leadMs;
    const due = collectTimelineAudioCues(
      tl,
      prevTickMsRef.current,
      targetNow,
      settingsRef.current,
      spokenCueIdsRef.current
    );
    prevTickMsRef.current = targetNow;

    const upcoming = peekNextTimelineCue(
      tl,
      targetNow,
      settingsRef.current,
      spokenCueIdsRef.current
    );
    if (upcoming) {
      voiceAudioService.prepareNextCue(upcoming);
    }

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
        windowMs: cue.windowMs,
        essentialText: cue.essentialText,
        cueId: cue.id,
        interrupt: cue.interrupt,
        queue: cue.queue,
        nonInterruptible: cue.nonInterruptible,
        forceInterrupt: cue.forceInterrupt,
        rateMultiplier: cue.rateMultiplier,
        skipRateSpeedup: cue.skipRateSpeedup,
        scheduledAtMs: cue.timestampMs,
        maxDelayMs: cue.maxDelayMs,
      });
    });
  }, []);

  // Main clock tick: rAF + 200ms fallback + visibilitychange resync
  useEffect(() => {
    if (stoppedEarly || isPaused) return undefined;

    let animId;
    const syncTick = () => {
      if (isPausedRef.current) return;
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
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        !isPausedRef.current
      ) {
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
  }, [stoppedEarly, isPaused, dispatchTimelineCues]);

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

  const handleTogglePause = () => {
    const nowMs = Date.now();
    if (!isPausedRef.current) {
      isPausedRef.current = true;
      pausedAtMsRef.current = nowMs;
      setIsPaused(true);
      voiceAudioService.cancelSpeech();
      return;
    }
    const pauseDelta = Math.max(0, nowMs - (pausedAtMsRef.current || nowMs));
    const shifted = shiftWorkoutTimeline(timelineRef.current, pauseDelta);
    timelineRef.current = shifted;
    prevTickMsRef.current += pauseDelta;
    isPausedRef.current = false;
    pausedAtMsRef.current = null;
    voiceAudioService.warmUpSpeechEngine();
    setTimeline(shifted);
    setIsPaused(false);
    setNow(nowMs);
  };

  const handleJumpSegment = (delta) => {
    const segs = timelineRef.current?.segments || [];
    if (segs.length === 0) return;
    const nowMs = Date.now();
    const targetIdx = Math.max(0, Math.min(segs.length - 1, activeSegIdx + delta));
    voiceAudioService.cancelSpeech();
    voiceAudioService.warmUpSpeechEngine();
    isPausedRef.current = false;
    pausedAtMsRef.current = null;
    setIsPaused(false);

    const { timeline: jumped } = jumpWorkoutTimelineToSegment(
      timelineRef.current,
      targetIdx,
      nowMs,
      settingsRef.current,
      spokenCueIdsRef.current
    );
    timelineRef.current = jumped;
    prevTickMsRef.current = nowMs - 1;
    setTimeline(jumped);
    setNow(nowMs);
    dispatchTimelineCues(nowMs);
  };

  // ── Emergency Stop (Press-and-Hold 2.0s) ──
  const triggerEmergencyStop = () => {
    clearActiveWorkoutCheckpoint();
    voiceAudioService.cancelSpeech();
    voiceAudioService.playEmergencyTone();
    voiceAudioService.speak(WORKOUT_VOICE_CONFIG.voiceScript.emergencyStop, {
      priority: 'high',
      forceInterrupt: true,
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
        return { label: 'WORK', cls: 'bg-[var(--success)] text-[var(--accent-fg)]' };
      case WORKOUT_PLAYER_STATES.REST:
        return { label: 'REST', cls: 'bg-[var(--info)] text-[var(--accent-fg)]' };
      case WORKOUT_PLAYER_STATES.DONE:
        return { label: 'COMPLETE', cls: 'bg-[var(--success)] text-[var(--accent-fg)]' };
      case WORKOUT_PLAYER_STATES.STOPPED_EARLY:
        return { label: 'STOPPED', cls: 'bg-[var(--danger)] text-[var(--accent-fg)]' };
      default:
        return { label: playerState, cls: 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' };
    }
  }, [playerState]);

  const restTotalSecForRing = activeSeg?.restSec || 60;

  return (
    <div
      data-testid="automatic-workout-player"
      data-player-state={playerState}
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-[var(--shadow-sm)] space-y-4 select-none"
    >
      {/* Top Bar: Progress, ETA, Quiet/Mute/Settings/Emergency Stop */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex-1 space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs font-mono">
            <div className="flex items-center gap-2.5 min-w-[60px] flex-1 overflow-hidden">
              <span
                data-testid="guided-phase-badge"
                className={`inline-flex items-center justify-center min-w-[60px] px-2 py-0.5 rounded-md font-semibold text-xs uppercase tracking-wider text-center whitespace-nowrap shrink-0 ${stateBadgeConfig.cls}`}
              >
                {stateBadgeConfig.label}
              </span>
              <span className="font-semibold text-[var(--accent)] truncate font-sans min-w-0">
                {session?.programName || session?.muscleGroup || 'Guided Session'}
              </span>
            </div>
            <span className="text-[var(--text-secondary)] shrink-0 whitespace-nowrap tabular-nums">
              Set {Math.min(totalWorkoutSets, completedSetsCount + (playerState === WORKOUT_PLAYER_STATES.SET_ACTIVE ? 1 : 0))} of {totalWorkoutSets} ({overallPercent}%)
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] rounded-full transition-all duration-300"
              style={{ width: `${overallPercent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[var(--text-secondary)] pt-0.5">
            <div className="flex items-center gap-1.5 flex-wrap font-sans">
              <Clock size={12} className="text-[var(--accent)] shrink-0" />
              <span className="tabular-nums">
                Started {formattedStartTime} · Est. finish {projectedEndTimeStr}
              </span>
              {(timeline.workoutExtendedSec || 0) > 0 && (
                <span className="px-2 py-0.5 rounded-md text-xs font-mono font-semibold bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning-border)]">
                  +{timeline.workoutExtendedSec}s
                </span>
              )}
            </div>
            <span className="shrink-0 tabular-nums font-semibold">
              {Math.ceil(totalRemainingWorkoutSec / 60)}m left
            </span>
          </div>
        </div>

        {/* Non-blocking Quick Controls + Emergency Stop */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {playerState !== WORKOUT_PLAYER_STATES.DONE &&
            playerState !== WORKOUT_PLAYER_STATES.STOPPED_EARLY && (
              <>
                <button
                  type="button"
                  data-testid="guided-prev-segment-btn"
                  disabled={activeSegIdx <= 0}
                  onClick={() => handleJumpSegment(-1)}
                  className="min-h-[44px] px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-40 text-xs font-semibold flex items-center gap-1 transition-colors"
                  title="Previous phase"
                >
                  <SkipBack size={14} />
                </button>
                <button
                  type="button"
                  data-testid="guided-pause-btn"
                  onClick={handleTogglePause}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    isPaused
                      ? 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  }`}
                >
                  {isPaused ? <Play size={14} /> : <Pause size={14} />}
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  data-testid="guided-next-segment-btn"
                  disabled={activeSegIdx >= (timeline.segments?.length || 1) - 1}
                  onClick={() => handleJumpSegment(1)}
                  className="min-h-[44px] px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-40 text-xs font-semibold flex items-center gap-1 transition-colors"
                  title="Skip to next phase"
                >
                  <SkipForward size={14} />
                </button>
              </>
            )}

          <button
            type="button"
            data-testid="guided-voice-mute-btn"
            onClick={handleToggleMute}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              effectiveAudioState.shouldSpeak
                ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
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
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                quietMode
                  ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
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
              className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-border)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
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
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-semibold transition-colors"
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
                className="relative min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] hover:opacity-90 text-[var(--danger)] text-xs font-semibold flex items-center gap-1.5 overflow-hidden transition-opacity active:scale-95"
                title="Press and hold 2 seconds to stop immediately for pain or dizziness"
              >
                <div
                  className="absolute inset-0 bg-[var(--danger-soft)] transition-all pointer-events-none"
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
          <div className="px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0" />
              <p
                data-testid="guided-voice-captions"
                className="font-semibold text-[var(--text-primary)] truncate"
              >
                {liveCaption || `Get ready for ${currentExTitle}.`}
              </p>
            </div>
            <span className="text-xs text-[var(--text-secondary)] shrink-0">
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
          className="text-xs text-[var(--warning)] px-1"
        >
          Browser speech synthesis unavailable — live text captions &amp; haptic cues active automatically.
        </p>
      )}

      {/* STATE 1: SETUP_COUNTDOWN (2m-readable Get Ready Stage + Form Preview) */}
      {playerState === WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN && (
        <div className="p-5 sm:p-8 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-soft)] flex flex-col items-center text-center space-y-4 min-h-[380px]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--warning)]">
            <span>Get Ready · First Exercise</span>
            <span>•</span>
            <span>Set 1 of {activeSeg?.totalSetsForEx || 1}</span>
          </div>

          <h2
            data-testid="active-exercise-title"
            className="text-3xl sm:text-4xl font-bold text-[var(--text-primary)] tracking-tight font-display"
          >
            {currentExTitle}
          </h2>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 w-full py-2">
            <div className="w-32 h-32 rounded-full border-4 border-[var(--warning)] flex flex-col items-center justify-center bg-[var(--bg-surface)] shadow-[var(--shadow-md)] shrink-0">
              <span
                data-testid="setup-countdown-number"
                className="text-5xl font-bold font-mono tabular-nums text-[var(--warning)]"
              >
                {remainingSec}
              </span>
              <span className="text-xs font-mono uppercase text-[var(--text-secondary)]">sec</span>
            </div>

            <div
              style={{ contain: 'layout paint' }}
              className="w-full max-w-[240px] aspect-square overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <ExerciseFigure
                key={`setup_${currentExKey}`}
                exercise={currentEx}
                exerciseKey={currentExKey}
                className="w-full h-full"
              />
            </div>
          </div>

          <p className="text-xs font-mono text-[var(--text-secondary)]">
            Target: {isIsometric ? `${targetHoldSec}s hold` : `${targetReps} reps`} · Starts automatically on Go
          </p>
        </div>
      )}

      {/* STATE 2: SET_ACTIVE (High-Contrast Glanceable Work Stage) */}
      {playerState === WORKOUT_PLAYER_STATES.SET_ACTIVE && (
        <div className="p-5 sm:p-6 rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[var(--success)] text-[var(--accent-fg)]">
                  Exercise {currentExIdx + 1} of {exercises.length}
                </span>
                <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]">
                  Set {currentSetIdx + 1} of {activeSeg?.totalSetsForEx || currentEx?.sets?.length || 1}
                </span>
              </div>
              <h2
                data-testid="active-exercise-title"
                className="text-3xl sm:text-4xl font-bold text-[var(--text-primary)] mt-2 tracking-tight font-display"
              >
                {currentExTitle}
              </h2>
            </div>

            {/* Giant Rep / Hold Ticker */}
            <div className="bg-[var(--bg-surface)] border border-[var(--success-border)] rounded-2xl px-6 py-3 min-w-[165px] text-right font-mono shadow-[var(--shadow-sm)]">
              <span className="text-xs text-[var(--text-secondary)] font-sans font-semibold block">
                {isIsometric ? 'Hold Remaining' : 'Rep Counter'}
              </span>
              <div className="flex items-baseline justify-end gap-1.5">
                <span
                  data-testid="active-rep-counter"
                  className="text-5xl sm:text-6xl font-bold tabular-nums text-[var(--success)] leading-none"
                >
                  {isIsometric ? `${remainingSec}s` : currentRep}
                </span>
                <span className="text-sm text-[var(--text-secondary)] font-semibold tabular-nums">
                  /{isIsometric ? `${targetHoldSec}s` : targetReps}
                </span>
              </div>
              {!isIsometric && (
                <div className="w-full h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden mt-2">
                  <div
                    className="h-full bg-[var(--success)] transition-all duration-100"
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
              className="w-full max-w-[320px] sm:max-w-[360px] aspect-square overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
            <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Next up:</span>
              <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1">
                <span>{nextExTitle}</span>
                <ChevronRight size={14} className="text-[var(--accent)]" />
              </span>
            </div>
          )}
        </div>
      )}

      {/* STATE 3: REST (Calm Recovery Card + +15s / Skip Rest / Adaptive Swap / Quick-Log) */}
      {playerState === WORKOUT_PLAYER_STATES.REST && (
        <div className="p-6 sm:p-8 rounded-2xl border border-[var(--info-border)] bg-[var(--info-soft)] flex flex-col items-center justify-center text-center space-y-5 min-h-[380px]">
          <div className="space-y-1.5">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--info)] text-[var(--accent-fg)] inline-block">
              Rest Interval
            </span>
            <h3 className="text-lg font-bold text-[var(--text-primary)] pt-1">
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
                stroke="var(--border-subtle)"
                strokeWidth="9"
              />
              <circle
                cx="88"
                cy="88"
                r="76"
                fill="none"
                stroke="var(--info)"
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
                className="text-5xl font-bold tabular-nums text-[var(--info)]"
              >
                {remainingSec}
              </span>
              <span className="text-xs text-[var(--text-secondary)] font-sans font-medium">
                Seconds
              </span>
            </div>
          </div>

          {/* Next Up Preview */}
          <div className="text-sm text-[var(--text-secondary)]">
            <span>Next up: </span>
            <strong className="text-[var(--text-primary)]">{nextExTitle || 'Next Exercise'}</strong>
          </div>

          {/* Non-blocking Rest Controls */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                data-testid="extend-rest-btn"
                onClick={handleExtendRest}
                disabled={!canExtendRest}
                className={`min-h-[44px] flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  canExtendRest
                    ? 'bg-[var(--info)] hover:opacity-90 text-[var(--accent-fg)] active:scale-95'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-not-allowed'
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
                className={`min-h-[44px] flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold transition-colors border ${
                  canSkipRest
                    ? 'bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] border-[var(--success)] active:scale-95'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-not-allowed border-[var(--border-subtle)]'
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
                  className="min-h-[44px] flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold border border-[var(--warning-border)] bg-[var(--warning-soft)] hover:opacity-90 text-[var(--warning)] transition-opacity"
                >
                  <Shuffle size={14} />
                  <span>Can&apos;t do next exercise</span>
                </button>
              )}
            </div>

            <div className="text-xs font-mono tabular-nums text-[var(--text-secondary)] space-x-2">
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
                className="w-full max-w-lg rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] p-4 text-left space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--accent)]">
                    Quick-Log ({quickLogContext.exerciseName})
                  </span>
                  <span className="text-[var(--text-secondary)]">Optional</span>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                  <span className="text-[var(--text-secondary)]">Effort (1–10):</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[6, 7, 8, 9, 10].map((val) => (
                      <button
                        key={val}
                        type="button"
                        data-testid={`quick-log-effort-${val}`}
                        onClick={() =>
                          updateExerciseLog(quickLogContext.exerciseKey, { exerciseEffort: val })
                        }
                        className={`min-h-[44px] min-w-[44px] px-2.5 py-1 rounded-xl font-mono font-semibold border transition-colors ${
                          qLog.exerciseEffort === val
                            ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        {val === 6 ? '≤6' : val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-[var(--text-secondary)]">
                  <span>{getEffortAnchorText(qLog.exerciseEffort || 7)}</span>
                  <button
                    type="button"
                    data-testid="quick-log-form-btn"
                    onClick={() =>
                      updateExerciseLog(quickLogContext.exerciseKey, {
                        formBrokeDown: !qLog.formBrokeDown,
                      })
                    }
                    className={`min-h-[44px] px-3 py-1 rounded-xl font-semibold border transition-colors ${
                      qLog.formBrokeDown
                        ? 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {qLog.formBrokeDown ? 'Form broke down ✓' : 'Form broke down?'}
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
          <div className="p-5 sm:p-6 rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--success-border)] pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] text-[var(--success)] border border-[var(--success-border)] flex items-center justify-center shrink-0">
                  <CheckCircle2 size={22} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-[var(--text-primary)] font-display">
                    Workout Complete — Quick Review (&le;30s)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Confirm sets and adjust actual reps or holds freely (never clamped to target).
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="exertion-help-toggle"
                onClick={() => setShowExertionHelp((p) => !p)}
                className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 hover:border-[var(--accent-border)] shrink-0"
              >
                <HelpCircle size={14} className="text-[var(--accent)]" />
                <span>Why 2 Levels?</span>
              </button>
            </div>

            {showExertionHelp && (
              <div
                data-testid="exertion-help-panel"
                className="p-4 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] space-y-1.5"
              >
                <p className="font-semibold text-[var(--accent)]">{EXERTION_HELP_COPY.title}</p>
                <p>{EXERTION_HELP_COPY.whyTwoLevels}</p>
                <ul className="list-disc pl-5 space-y-0.5 text-xs">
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
                    className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--text-primary)] text-sm">
                            {ex.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-semibold ${
                              isVerified
                                ? 'bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)]'
                                : 'bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning-border)]'
                            }`}
                          >
                            {isVerified ? 'Verified' : 'Unverified: as prescribed'}
                          </span>
                        </div>
                        <span className="text-xs text-[var(--text-secondary)] block mt-0.5 font-mono tabular-nums">
                          {ex.sets?.length} sets • Target:{' '}
                          {ex.isIsometric ? `${ex.sets?.[0]?.targetHoldSec}s` : `${ex.sets?.[0]?.targetReps} reps`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs flex-wrap">
                        <div className="flex items-center gap-1 mr-1 border border-[var(--border-subtle)] rounded-xl px-2 py-1 bg-[var(--bg-elevated)]">
                          <span className="text-xs text-[var(--text-secondary)] mr-1">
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
                            className="min-w-[44px] min-h-[44px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-bold text-sm"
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
                            className="w-14 min-h-[44px] text-center bg-transparent text-base font-mono font-bold text-[var(--text-primary)] outline-none"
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
                            className="min-w-[44px] min-h-[44px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-bold text-sm"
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
                            className={`min-h-[44px] px-3 py-1 rounded-xl font-semibold capitalize transition-colors border ${
                              logEntry.completionLevel === val
                                ? val === 'yes'
                                  ? 'bg-[var(--success)] text-[var(--accent-fg)] border-[var(--success)]'
                                  : val === 'mostly'
                                  ? 'bg-[var(--warning)] text-[var(--accent-fg)] border-[var(--warning)]'
                                  : 'bg-[var(--text-secondary)] text-white border-transparent'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                            }`}
                          >
                            {val === 'yes' ? 'All Hit' : val === 'mostly' ? 'Mostly' : 'Short'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[var(--text-secondary)] mr-1">Exercise effort:</span>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() =>
                              updateExerciseLog(ex.exerciseKey, { exerciseEffort: num }, true)
                            }
                            className={`min-w-[36px] min-h-[44px] px-2 rounded-lg font-mono font-semibold border transition-colors ${
                              logEntry.exerciseEffort === num
                                ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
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
                        className={`min-h-[44px] px-3 py-1 rounded-xl font-semibold border text-xs self-start sm:self-auto ${
                          logEntry.formBrokeDown
                            ? 'bg-[var(--danger)] text-[var(--accent-fg)] border-[var(--danger)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        {logEntry.formBrokeDown ? 'Form broke down ✓' : 'Form broke down'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
              {EFFORT_SCALE_ANCHORS.map((a) => (
                <span
                  key={a.value}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                >
                  <strong className="text-[var(--text-primary)]">{a.label}:</strong> {a.description}
                </span>
              ))}
            </div>

            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Overall Session Effort
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono font-bold text-[var(--accent)]">{overallRpe} / 10</span>
                  <span
                    data-testid="foster-training-load"
                    className="px-2.5 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-mono tabular-nums font-semibold"
                  >
                    Foster Load: {fosterLoad} AU ({overallRpe} × {elapsedMins}m)
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      manualRpeOverrideRef.current = true;
                      setOverallRpe(n);
                    }}
                    className={`min-h-[44px] py-2 rounded-xl text-xs font-mono font-semibold border transition-colors ${
                      overallRpe === n
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                Trainee notes (optional)
              </label>
              <input
                type="text"
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="e.g. Clean lockout on pushups, felt strong cadence."
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                data-testid="log-follow-along-session-btn"
                onClick={handleSubmitSession}
                disabled={isSubmitting}
                className="min-h-[44px] px-6 py-2.5 rounded-xl font-semibold text-xs bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] transition-colors flex items-center gap-2 disabled:opacity-50"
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
        <div className="p-5 sm:p-6 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] space-y-4">
          <div className="flex items-center gap-3 border-b border-[var(--danger-border)] pb-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] text-[var(--danger)] border border-[var(--danger-border)] flex items-center justify-center shrink-0">
              <HeartHandshake size={22} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--danger)]">
                Workout Stopped for Trainee Safety
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Session ended immediately. Rest, hydrate, and breathe deeply.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] space-y-2">
            <p className="font-semibold text-[var(--danger)]">
              {WORKOUT_VOICE_CONFIG.voiceScript.emergencyStop}
            </p>
          </div>

          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-[var(--text-primary)] block">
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
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    painLocation === loc
                      ? 'bg-[var(--danger)] text-[var(--accent-fg)] border-[var(--danger)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)]'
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
              className="min-h-[44px] px-5 py-2.5 rounded-xl font-semibold text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-colors"
            >
              Return to Planner
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
