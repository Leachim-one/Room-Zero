import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Volume2,
  VolumeX,
  AlertOctagon,
  Clock,
  Sparkles,
  ChevronRight,
  Shield,
  RotateCcw,
  Plus,
  SkipForward,
  CheckCircle2,
  AlertTriangle,
  Award,
  HeartHandshake,
  HelpCircle,
} from 'lucide-react';
import ExerciseFigure from '../ExerciseFigure.jsx';
import { getExercise, getSpokenName, resolveExerciseKey } from '../../config/exerciseRegistry.js';
import voiceAudioService from '../../services/voiceAudioService.js';
import {
  WORKOUT_VOICE_CONFIG,
  interpolateVoiceString,
  formatDurationForVoice,
} from '../../config/workoutVoiceConfig.js';
import {
  EFFORT_SCALE_ANCHORS,
  EXERTION_HELP_COPY,
  getEffortAnchorText,
  computeDurationWeightedRPE,
  computeFosterTrainingLoad,
} from '../../utils/exertion.js';

// Player States
export const WORKOUT_PLAYER_STATES = {
  PRE_START: 'PRE_START',
  SETUP_COUNTDOWN: 'SETUP_COUNTDOWN',
  SET_ACTIVE: 'SET_ACTIVE',
  REST: 'REST',
  DONE: 'DONE',
  STOPPED_EARLY: 'STOPPED_EARLY',
};

export default function AutomaticWorkoutPlayer({
  session,
  rpeMode = 'quick',
  onCompleteSession,
  onCancel,
}) {
  // Player state
  const [playerState, setPlayerState] = useState(WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN);

  // Index pointers
  const [currentExIdx, setCurrentExIdx] = useState(0);
  const [currentSetIdx, setCurrentSetIdx] = useState(0);

  // Timekeeping driven by absolute timestamps
  const [stateStartTime, setStateStartTime] = useState(Date.now());
  const [stateEndTime, setStateEndTime] = useState(Date.now() + WORKOUT_VOICE_CONFIG.PRE_WORKOUT_SETUP_SEC * 1000);
  const [now, setNow] = useState(Date.now());
  const workoutStartTimestampRef = useRef(Date.now());

  // Rest extension & skip tracking (N2)
  const [extendedRestThisInterval, setExtendedRestThisInterval] = useState(0);
  const [totalExtendedRestWorkout, setTotalExtendedRestWorkout] = useState(0);
  const setRestMetaRef = useRef({});
  const currentRestContextRef = useRef(null); // { exIdx, setIdx, exKey, isLastSetOfEx, enteredAtMs, plannedRestSec }
  const [quickLogContext, setQuickLogContext] = useState(null); // Non-blocking strip during rest after last set of an exercise

  // Speech deduplication memory
  const spokenFlagsRef = useRef({});

  // Active exercises & sets (SSOT canonical identity resolution)
  const exercises = useMemo(() => session.exercises || [], [session]);
  const currentEx = exercises[currentExIdx] || exercises[0];
  const currentExKey = useMemo(() => resolveExerciseKey(currentEx), [currentEx]);
  const currentExMeta = useMemo(() => getExercise(currentExKey), [currentExKey]);
  const currentExTitle = currentExMeta?.name || currentEx?.name;
  const currentSet = currentEx?.sets?.[currentSetIdx] || currentEx?.sets?.[0];
  const nextEx = currentExIdx + 1 < exercises.length ? exercises[currentExIdx + 1] : null;

  // Emergency stop hold timer (2.0s hold)
  const [emergencyHoldProgress, setEmergencyHoldProgress] = useState(0);
  const emergencyHoldIntervalRef = useRef(null);
  const [showPainFeedbackModal, setShowPainFeedbackModal] = useState(false);
  const [painLocation, setPainLocation] = useState('');
  const [painSeverity, setPainSeverity] = useState('mild');

  // Exertion tracking (C4): defaults unentered exercises to unverified_as_prescribed until verified in quick-log or review
  const [exerciseLogs, setExerciseLogs] = useState(() => {
    const map = {};
    exercises.forEach((ex) => {
      map[ex.exerciseKey] = {
        completionLevel: 'yes',
        exerciseEffort: null,
        formBrokeDown: false,
        verificationStatus: 'unverified_as_prescribed',
      };
    });
    return map;
  });
  const [overallRpe, setOverallRpe] = useState(7);
  const manualRpeOverrideRef = useRef(false);
  const [showExertionHelp, setShowExertionHelp] = useState(false);
  const [sessionNotes, setSessionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateExerciseLog = useCallback((exerciseKey, patch, markVerified = true) => {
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
  }, [exercises]);

  // Tempo and set duration calculation
  const tempoDurationSec = useMemo(() => {
    const meta = getExercise(currentEx?.exerciseKey);
    const tempoStr = meta?.tempo || '2-1-2-0';
    if (tempoStr === 'HOLD') return 30;
    const parts = String(tempoStr).split('-').map(Number);
    const sum = parts.reduce((a, b) => a + (isNaN(b) ? 1 : b), 0);
    return Math.max(2, sum);
  }, [currentEx?.exerciseKey]);

  const targetReps = currentSet?.targetReps || 12;
  const isIsometric = currentEx?.isIsometric || false;
  const targetHoldSec = currentSet?.targetHoldSec || 30;

  const currentSetDurationSec = useMemo(() => {
    if (isIsometric) {
      return targetHoldSec;
    }
    return targetReps * tempoDurationSec;
  }, [isIsometric, targetHoldSec, targetReps, tempoDurationSec]);

  const defaultRestSec = currentSet?.restSec || 60;

  // ── Dynamic Live ETA & Workout Remaining Calculator ──
  const totalRemainingWorkoutSec = useMemo(() => {
    let remaining = Math.max(0, (stateEndTime - now) / 1000);

    if (playerState === WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN) {
      remaining += currentSetDurationSec;
    }

    // Remaining sets in current exercise
    for (let s = currentSetIdx + 1; s < (currentEx?.sets?.length || 0); s++) {
      const setMeta = currentEx.sets[s];
      const sDuration = isIsometric ? (setMeta.targetHoldSec || 30) : (setMeta.targetReps || 12) * tempoDurationSec;
      remaining += sDuration + (setMeta.restSec || defaultRestSec);
    }

    // Remaining future exercises
    for (let e = currentExIdx + 1; e < exercises.length; e++) {
      const ex = exercises[e];
      const exMeta = getExercise(ex?.exerciseKey);
      const exTempoParts = String(exMeta?.tempo || '2-1-2-0').split('-').map(Number);
      const exTempoSec = Math.max(2, exTempoParts.reduce((a, b) => a + (isNaN(b) ? 1 : b), 0));
      const exIso = ex.isIsometric || false;

      remaining += 15; // 15s transition between exercises

      for (const setItem of ex.sets || []) {
        const setDuration = exIso ? (setItem.targetHoldSec || 30) : (setItem.targetReps || 12) * exTempoSec;
        remaining += setDuration + (setItem.restSec || 60);
      }
    }

    return Math.max(0, Math.round(remaining));
  }, [
    stateEndTime,
    now,
    playerState,
    currentSetDurationSec,
    currentSetIdx,
    currentEx,
    isIsometric,
    tempoDurationSec,
    defaultRestSec,
    currentExIdx,
    exercises,
  ]);

  const projectedEndTimeStr = useMemo(() => {
    const est = new Date(now + totalRemainingWorkoutSec * 1000);
    return est.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [now, totalRemainingWorkoutSec]);

  const formattedStartTime = useMemo(() => {
    return new Date(workoutStartTimestampRef.current).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, []);

  // ── Absolute Timestamp Clock Loop (AnimationFrame + fallback) ──
  useEffect(() => {
    let animId;
    const tick = () => {
      setNow(Date.now());
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);

    // Fallback interval for backgrounded/throttled tabs
    const intervalId = setInterval(() => {
      setNow(Date.now());
    }, 200);

    return () => {
      cancelAnimationFrame(animId);
      clearInterval(intervalId);
    };
  }, []);

  // Time remaining in current state
  const remainingMs = Math.max(0, stateEndTime - now);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const elapsedInStateSec = Math.max(0, (now - stateStartTime) / 1000);

  // Dynamic rep calculation during SET_ACTIVE
  const currentRep = useMemo(() => {
    if (playerState !== WORKOUT_PLAYER_STATES.SET_ACTIVE || isIsometric) return 0;
    const rep = Math.min(targetReps, Math.floor(elapsedInStateSec / tempoDurationSec) + 1);
    return Math.max(1, rep);
  }, [playerState, isIsometric, elapsedInStateSec, tempoDurationSec, targetReps]);

  // Overall workout progress metrics
  const totalWorkoutSets = useMemo(() => {
    return exercises.reduce((acc, ex) => acc + (ex.sets?.length || 0), 0);
  }, [exercises]);

  const completedSetsCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < currentExIdx; i++) {
      count += exercises[i]?.sets?.length || 0;
    }
    count += currentSetIdx;
    return count;
  }, [currentExIdx, currentSetIdx, exercises]);

  const overallPercent = Math.min(100, Math.round((completedSetsCount / (totalWorkoutSets || 1)) * 100));

  // ── State Machine Transition Triggers ──

  // Transition into a new state with absolute timestamps
  const transitionToState = useCallback((newState, durationSeconds) => {
    const sStart = Date.now();
    const sEnd = sStart + durationSeconds * 1000;
    spokenFlagsRef.current = {};
    setStateStartTime(sStart);
    setStateEndTime(sEnd);
    setPlayerState(newState);
  }, []);

  // 1. Initial Start announcement (deduplicated per state entry)
  useEffect(() => {
    if (playerState === WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN && !spokenFlagsRef.current.introSpoken) {
      spokenFlagsRef.current.introSpoken = true;
      const line = interpolateVoiceString(WORKOUT_VOICE_CONFIG.voiceScript.start, {
        program: session.programName || session.muscleGroup,
        exercise: getSpokenName(currentExKey || currentEx) || 'First Movement',
      });
      voiceAudioService.speak(line);
    }
  }, [playerState, session, currentExKey, currentEx]);

  // 2. Setup Countdown handling (10s to 1s -> Go)
  useEffect(() => {
    if (playerState !== WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN) return;

    if (remainingSec <= 10 && remainingSec > 5 && !spokenFlagsRef.current['setup_10']) {
      spokenFlagsRef.current['setup_10'] = true;
      voiceAudioService.speak('10');
      voiceAudioService.playTick();
    } else if (remainingSec === 5 && !spokenFlagsRef.current['setup_5']) {
      spokenFlagsRef.current['setup_5'] = true;
      voiceAudioService.speak('5');
      voiceAudioService.playCountdownPip();
    } else if (remainingSec === 4 && !spokenFlagsRef.current['setup_4']) {
      spokenFlagsRef.current['setup_4'] = true;
      voiceAudioService.speak('4');
      voiceAudioService.playCountdownPip();
    } else if (remainingSec === 3 && !spokenFlagsRef.current['setup_3']) {
      spokenFlagsRef.current['setup_3'] = true;
      voiceAudioService.speak('3');
      voiceAudioService.playCountdownPip();
    } else if (remainingSec === 2 && !spokenFlagsRef.current['setup_2']) {
      spokenFlagsRef.current['setup_2'] = true;
      voiceAudioService.speak('2');
      voiceAudioService.playCountdownPip();
    } else if (remainingSec === 1 && !spokenFlagsRef.current['setup_1']) {
      spokenFlagsRef.current['setup_1'] = true;
      voiceAudioService.speak('1');
      voiceAudioService.playCountdownPip();
    }

    // Time expired: Go -> Start Set
    if (remainingMs <= 50) {
      voiceAudioService.playGoChime();
      voiceAudioService.speak('Go!');
      transitionToState(WORKOUT_PLAYER_STATES.SET_ACTIVE, currentSetDurationSec);
    }
  }, [playerState, remainingSec, remainingMs, currentSetDurationSec, transitionToState]);

  // 3. SET_ACTIVE handling (Halfway, Last three, Rep-by-rep voice)
  useEffect(() => {
    if (playerState !== WORKOUT_PLAYER_STATES.SET_ACTIVE) return;

    if (isIsometric) {
      // Halfway for holds
      if (remainingSec <= Math.floor(targetHoldSec / 2) && !spokenFlagsRef.current['halfway']) {
        spokenFlagsRef.current['halfway'] = true;
        voiceAudioService.speak(WORKOUT_VOICE_CONFIG.voiceScript.halfway);
      }
      // Last three for holds
      if (remainingSec <= 3 && !spokenFlagsRef.current['lastThree']) {
        spokenFlagsRef.current['lastThree'] = true;
        voiceAudioService.speak(WORKOUT_VOICE_CONFIG.voiceScript.lastThree);
      }
    } else {
      // Rep-based halfway
      const halfwayRep = Math.ceil(targetReps / 2);
      if (currentRep >= halfwayRep && !spokenFlagsRef.current['halfway']) {
        spokenFlagsRef.current['halfway'] = true;
        voiceAudioService.speak(WORKOUT_VOICE_CONFIG.voiceScript.halfway);
      }
      // Last three
      const lastThreeRep = Math.max(1, targetReps - 2);
      if (currentRep >= lastThreeRep && !spokenFlagsRef.current['lastThree']) {
        spokenFlagsRef.current['lastThree'] = true;
        voiceAudioService.speak(WORKOUT_VOICE_CONFIG.voiceScript.lastThree);
      }
      // Optional rep-by-rep voice
      if (voiceAudioService.repByRepVoice && !spokenFlagsRef.current[`rep_${currentRep}`]) {
        spokenFlagsRef.current[`rep_${currentRep}`] = true;
        voiceAudioService.speak(String(currentRep));
      }
    }

    // Set complete!
    if (remainingMs <= 50) {
      voiceAudioService.playCompletionTone();

      // Check if this was the last set of the last exercise
      const isLastSetOfEx = currentSetIdx + 1 >= currentEx.sets.length;
      const isLastExercise = currentExIdx + 1 >= exercises.length;

      if (isLastSetOfEx && isLastExercise) {
        // Workout Finished!
        voiceAudioService.speak(WORKOUT_VOICE_CONFIG.voiceScript.finish);
        voiceAudioService.releaseWakeLock();
        setPlayerState(WORKOUT_PLAYER_STATES.DONE);
      } else {
        // Transition to Rest (enforce MIN_REST_FLOOR_SEC floor)
        const minRestFloor = WORKOUT_VOICE_CONFIG.restLimits.MIN_REST_FLOOR_SEC || 10;
        const plannedRest = Math.max(minRestFloor, defaultRestSec);
        const restFormatted = formatDurationForVoice(plannedRest);
        const setCompleteLine = interpolateVoiceString(WORKOUT_VOICE_CONFIG.voiceScript.setComplete, {
          restFormatted,
        });
        voiceAudioService.speak(setCompleteLine);

        currentRestContextRef.current = {
          exIdx: currentExIdx,
          setIdx: currentSetIdx,
          exKey: currentEx.exerciseKey,
          exName: currentEx.name,
          isLastSetOfEx,
          enteredAtMs: Date.now(),
          plannedRestSec: plannedRest,
        };
        setRestMetaRef.current[`${currentExIdx}_${currentSetIdx}`] = {
          restSkipped: false,
          shortenedRest: false,
          actualRestSec: plannedRest,
        };
        setQuickLogContext(
          isLastSetOfEx
            ? { exerciseKey: currentEx.exerciseKey, exerciseName: currentEx.name }
            : null
        );
        setExtendedRestThisInterval(0);
        transitionToState(WORKOUT_PLAYER_STATES.REST, plannedRest);
      }
    }
  }, [
    playerState,
    remainingMs,
    remainingSec,
    isIsometric,
    targetHoldSec,
    targetReps,
    currentRep,
    currentSetIdx,
    currentExIdx,
    currentEx,
    exercises,
    defaultRestSec,
    transitionToState,
  ]);

  // 4. REST handling (+15s extension, 10s lead-in notice, 5-4-3-2-1 -> next set)
  useEffect(() => {
    if (playerState !== WORKOUT_PLAYER_STATES.REST) return;

    // Determine upcoming exercise and set (SSOT canonical key)
    const isLastSetOfEx = currentSetIdx + 1 >= currentEx.sets.length;
    const upcomingEx = isLastSetOfEx ? exercises[currentExIdx + 1] : currentEx;
    const upcomingExKey = resolveExerciseKey(upcomingEx) || upcomingEx?.exerciseKey;
    const upcomingSetNumber = isLastSetOfEx ? 1 : currentSetIdx + 2;

    // At 10s remaining: Announce next exercise and start countdown
    if (remainingSec <= 10 && !spokenFlagsRef.current['rest_lead_in']) {
      spokenFlagsRef.current['rest_lead_in'] = true;
      const noticeTemplate = isLastSetOfEx
        ? WORKOUT_VOICE_CONFIG.voiceScript.nextNotice
        : WORKOUT_VOICE_CONFIG.voiceScript.nextSetNotice;

      const notice = interpolateVoiceString(noticeTemplate, {
        exercise: getSpokenName(upcomingExKey || upcomingEx) || 'Next Exercise',
        setNumber: upcomingSetNumber,
      });
      voiceAudioService.speak(notice);
      voiceAudioService.playTick();
    } else if (remainingSec === 5 && !spokenFlagsRef.current['rest_5']) {
      spokenFlagsRef.current['rest_5'] = true;
      voiceAudioService.speak('5');
      voiceAudioService.playCountdownPip();
    } else if (remainingSec === 4 && !spokenFlagsRef.current['rest_4']) {
      spokenFlagsRef.current['rest_4'] = true;
      voiceAudioService.speak('4');
      voiceAudioService.playCountdownPip();
    } else if (remainingSec === 3 && !spokenFlagsRef.current['rest_3']) {
      spokenFlagsRef.current['rest_3'] = true;
      voiceAudioService.speak('3');
      voiceAudioService.playCountdownPip();
    } else if (remainingSec === 2 && !spokenFlagsRef.current['rest_2']) {
      spokenFlagsRef.current['rest_2'] = true;
      voiceAudioService.speak('2');
      voiceAudioService.playCountdownPip();
    } else if (remainingSec === 1 && !spokenFlagsRef.current['rest_1']) {
      spokenFlagsRef.current['rest_1'] = true;
      voiceAudioService.speak('1');
      voiceAudioService.playCountdownPip();
    }

    // Rest finished: Go -> Launch next set with target exercise's actual duration
    if (remainingMs <= 50) {
      const targetNextEx = isLastSetOfEx ? exercises[currentExIdx + 1] : currentEx;
      const targetNextExKey = resolveExerciseKey(targetNextEx) || targetNextEx?.exerciseKey;
      const targetNextSet = isLastSetOfEx ? targetNextEx?.sets?.[0] : currentEx?.sets?.[currentSetIdx + 1];
      voiceAudioService.playGoChime();
      voiceAudioService.speak(
        isLastSetOfEx && targetNextEx
          ? `Go! ${getSpokenName(targetNextExKey || targetNextEx)}.`
          : 'Go!'
      );
      setQuickLogContext(null);

      const nextExMeta = getExercise(targetNextExKey);
      const nextTempoParts = String(nextExMeta?.tempo || '2-1-2-0').split('-').map(Number);
      const nextTempoSec = nextExMeta?.tempo === 'HOLD'
        ? 30
        : Math.max(2, nextTempoParts.reduce((a, b) => a + (isNaN(b) ? 1 : b), 0));
      const nextSetDurationSec = targetNextEx?.isIsometric
        ? targetNextSet?.targetHoldSec || 30
        : (targetNextSet?.targetReps || 12) * nextTempoSec;

      if (isLastSetOfEx) {
        setCurrentExIdx((prev) => prev + 1);
        setCurrentSetIdx(0);
      } else {
        setCurrentSetIdx((prev) => prev + 1);
      }

      transitionToState(WORKOUT_PLAYER_STATES.SET_ACTIVE, nextSetDurationSec || currentSetDurationSec);
    }
  }, [
    playerState,
    remainingSec,
    remainingMs,
    currentSetIdx,
    currentExIdx,
    currentEx,
    exercises,
    currentSetDurationSec,
    transitionToState,
  ]);

  // ── Rest Extension (+15s) & Skip Rest (N2: jumps to 10s setup countdown) ──
  const {
    MIN_REST_FLOOR_SEC = 10,
    REST_EXTEND_STEP_SEC,
    REST_EXTEND_MAX_PER_REST_SEC,
    REST_EXTEND_MAX_PER_WORKOUT_SEC,
  } = WORKOUT_VOICE_CONFIG.restLimits;

  const restFloorSec = WORKOUT_VOICE_CONFIG.REST_LEAD_IN_SEC || MIN_REST_FLOOR_SEC;
  const canSkipRest = playerState === WORKOUT_PLAYER_STATES.REST && remainingSec > restFloorSec;

  const handleSkipRest = () => {
    if (!canSkipRest) return;
    const nowMs = Date.now();
    const ctx = currentRestContextRef.current;
    const elapsedBeforeSkip = ctx ? Math.max(0, Math.round((nowMs - ctx.enteredAtMs) / 1000)) : 0;

    if (ctx) {
      setRestMetaRef.current[`${ctx.exIdx}_${ctx.setIdx}`] = {
        restSkipped: true,
        shortenedRest: true,
        actualRestSec: elapsedBeforeSkip + restFloorSec,
      };
    }

    // Jump straight to 10s setup countdown (always keep minimum 10s setup window)
    setStateEndTime(nowMs + restFloorSec * 1000);
    setQuickLogContext(null);

    const isLastSetOfEx = currentSetIdx + 1 >= currentEx.sets.length;
    const upcomingEx = isLastSetOfEx ? exercises[currentExIdx + 1] : currentEx;
    const upcomingSetNumber = isLastSetOfEx ? 1 : currentSetIdx + 2;

    spokenFlagsRef.current['rest_lead_in'] = true;
    spokenFlagsRef.current['rest_5'] = false;
    spokenFlagsRef.current['rest_4'] = false;
    spokenFlagsRef.current['rest_3'] = false;
    spokenFlagsRef.current['rest_2'] = false;
    spokenFlagsRef.current['rest_1'] = false;

    const template = isLastSetOfEx
      ? WORKOUT_VOICE_CONFIG.voiceScript.skipRest
      : WORKOUT_VOICE_CONFIG.voiceScript.skipRestSet;
    const line = interpolateVoiceString(template, {
      exercise: getSpokenName(resolveExerciseKey(upcomingEx) || upcomingEx) || 'Next Exercise',
      setNumber: upcomingSetNumber,
    });
    voiceAudioService.speak(line);
    voiceAudioService.playTick();
  };

  const canExtendRest = useMemo(() => {
    if (playerState !== WORKOUT_PLAYER_STATES.REST) return false;
    return (
      extendedRestThisInterval + REST_EXTEND_STEP_SEC <= REST_EXTEND_MAX_PER_REST_SEC &&
      totalExtendedRestWorkout + REST_EXTEND_STEP_SEC <= REST_EXTEND_MAX_PER_WORKOUT_SEC
    );
  }, [
    playerState,
    extendedRestThisInterval,
    totalExtendedRestWorkout,
    REST_EXTEND_STEP_SEC,
    REST_EXTEND_MAX_PER_REST_SEC,
    REST_EXTEND_MAX_PER_WORKOUT_SEC,
  ]);

  const handleExtendRest = () => {
    if (!canExtendRest) return;

    // Extend absolute end time by 15s
    setStateEndTime((prev) => prev + REST_EXTEND_STEP_SEC * 1000);
    setExtendedRestThisInterval((prev) => prev + REST_EXTEND_STEP_SEC);
    setTotalExtendedRestWorkout((prev) => prev + REST_EXTEND_STEP_SEC);

    // Reset 10s lead in so countdown triggers accurately at the newly extended 10s mark
    spokenFlagsRef.current['rest_lead_in'] = false;
    spokenFlagsRef.current['rest_5'] = false;
    spokenFlagsRef.current['rest_4'] = false;
    spokenFlagsRef.current['rest_3'] = false;
    spokenFlagsRef.current['rest_2'] = false;
    spokenFlagsRef.current['rest_1'] = false;

    voiceAudioService.playTick();
  };

  // ── Emergency Stop (Press-and-Hold 2.0s) ──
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

  const triggerEmergencyStop = () => {
    voiceAudioService.cancelSpeech();
    voiceAudioService.playTone(WORKOUT_VOICE_CONFIG.frequencies.emergencyTone, 0.4, 'sine', 0.25);
    voiceAudioService.speak(WORKOUT_VOICE_CONFIG.voiceScript.emergencyStop);
    voiceAudioService.releaseWakeLock();

    setPlayerState(WORKOUT_PLAYER_STATES.STOPPED_EARLY);
    setShowPainFeedbackModal(true);
  };

  // ── Session Submission after follow-along ──
  const handleSubmitSession = async () => {
    setIsSubmitting(true);
    const durationMin = Math.max(1, Math.round((Date.now() - workoutStartTimestampRef.current) / 60000));
    const sessionLoad = computeFosterTrainingLoad(overallRpe, durationMin);

    // Compile exercises with quick-log / review exertion & shortened-rest metadata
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

  // ── Render ──

  return (
    <div
      data-testid="automatic-workout-player"
      className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b111e] p-4 sm:p-6 shadow-2xl space-y-5 font-sans select-none"
    >
      {/* Top Banner: Progress Bar, Status, Emergency Stop */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
        {/* Workout Progress */}
        <div className="flex-1 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="font-bold uppercase text-orange-500">
              {session.programName || session.muscleGroup} // Follow-Along
            </span>
            <span className="text-slate-400">
              Set {completedSetsCount + (playerState === WORKOUT_PLAYER_STATES.SET_ACTIVE ? 1 : 0)} of {totalWorkoutSets} ({overallPercent}%)
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full transition-all duration-300"
              style={{ width: `${overallPercent}%` }}
            />
          </div>

          {/* Live Dynamic Duration Estimator & Recalibrating ETA */}
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Clock size={12} className="text-orange-500 shrink-0" />
              <span>Started {formattedStartTime} · Est. finish {projectedEndTimeStr}</span>
              {totalExtendedRestWorkout > 0 && (
                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                  +{totalExtendedRestWorkout}s Recalibrated
                </span>
              )}
            </div>
            <span className="shrink-0">{Math.ceil(totalRemainingWorkoutSec / 60)}m left</span>
          </div>
        </div>

        {/* Emergency Stop Button (Press-and-hold 2s) */}
        {playerState !== WORKOUT_PLAYER_STATES.DONE && playerState !== WORKOUT_PLAYER_STATES.STOPPED_EARLY && (
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="emergency-stop-btn"
              onMouseDown={startEmergencyHold}
              onMouseUp={cancelEmergencyHold}
              onMouseLeave={cancelEmergencyHold}
              onTouchStart={startEmergencyHold}
              onTouchEnd={cancelEmergencyHold}
              className="relative px-3.5 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold flex items-center gap-2 overflow-hidden transition-all active:scale-95"
              title="Press and hold 2 seconds to stop immediately for pain or dizziness"
            >
              {/* Radial / linear fill progress bar */}
              <div
                className="absolute inset-0 bg-rose-600/30 transition-all pointer-events-none"
                style={{ width: `${emergencyHoldProgress * 100}%` }}
              />
              <AlertOctagon size={15} className="shrink-0 relative z-10" />
              <span className="relative z-10">
                {emergencyHoldProgress > 0
                  ? `Hold... ${Math.round(emergencyHoldProgress * 100)}%`
                  : 'Stop (Pain/Dizzy)'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* ── Main Stage Area ── */}

      {/* STATE 1: SETUP COUNTDOWN (Before 1st Exercise) */}
      {playerState === WORKOUT_PLAYER_STATES.SETUP_COUNTDOWN && (
        <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-center space-y-4 min-h-[360px] animate-fade-in">
          <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30 uppercase tracking-wider">
            Workout Launch
          </span>

          <h3 className="text-2xl font-black text-white font-mono">
            Get Ready for {currentExTitle}
          </h3>

          <div className="w-28 h-28 rounded-full border-4 border-orange-500/30 flex items-center justify-center bg-orange-500/10 shadow-lg shadow-orange-500/10 animate-pulse">
            <span className="text-5xl font-black font-mono text-orange-400">
              {remainingSec}
            </span>
          </div>

          <p className="text-xs text-slate-400 font-mono max-w-sm">
            Assume starting position. First set begins automatically on "Go".
          </p>
        </div>
      )}

      {/* STATE 2: SET_ACTIVE (Follow-Along Execution) */}
      {playerState === WORKOUT_PLAYER_STATES.SET_ACTIVE && (
        <div className="space-y-4 animate-fade-in">
          {/* Header Info */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-orange-500/10 text-orange-500 border border-orange-500/20">
                  Exercise {currentExIdx + 1} of {exercises.length}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-400">
                  Set {currentSetIdx + 1} of {currentEx?.sets?.length}
                </span>
              </div>
              <h2
                data-testid="active-exercise-title"
                className="text-2xl font-black text-slate-900 dark:text-white mt-1"
              >
                {currentExTitle}
              </h2>
            </div>

            {/* Giant Rep / Hold Countdown Ticker */}
            <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-2.5">
              <div className="text-right font-mono">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">
                  {isIsometric ? 'Hold Remaining' : 'Current Rep'}
                </span>
                <span className="text-3xl font-black text-orange-500">
                  {isIsometric ? `${remainingSec}s` : `${currentRep}`}
                  <span className="text-xs text-slate-400 font-normal">
                    {isIsometric ? ` / ${targetHoldSec}s` : ` / ${targetReps}`}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Exercise Animation Stage (N1: CSS Grid bounded container, layout/paint contained) */}
          <div className="grid grid-cols-1 place-items-center w-full">
            <div
              style={{ contain: 'layout paint' }}
              className="w-full max-w-[340px] sm:max-w-[380px] aspect-square overflow-hidden rounded-2xl"
            >
              <ExerciseFigure
                key={`${currentExKey || currentEx?.exerciseKey}_${currentSetIdx}`}
                exercise={currentEx}
                exerciseKey={currentExKey || currentEx?.exerciseKey}
                className="w-full h-full"
              />
            </div>
          </div>

          {/* Next Exercise Preview */}
          {nextEx && (
            <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40 flex items-center justify-between text-xs font-mono text-slate-400">
              <span>Next Movement Preview:</span>
              <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                <span>{nextEx.name}</span>
                <ChevronRight size={14} className="text-orange-500" />
              </span>
            </div>
          )}
        </div>
      )}

      {/* STATE 3: REST (Big Countdown & +15s Extend Control) */}
      {playerState === WORKOUT_PLAYER_STATES.REST && (
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-center space-y-6 min-h-[380px] animate-fade-in">
          <div className="space-y-1">
            <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-sky-500/20 text-sky-400 border border-sky-500/30 uppercase tracking-wider">
              Rest & Recovery Interval
            </span>
            <h3 className="text-lg font-bold text-slate-200 font-mono">
              Deep Diaphragmatic Breaths
            </h3>
          </div>

          {/* Big Circular Rest Ring */}
          <div className="relative w-40 h-40 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="80"
                cy="80"
                r="70"
                fill="none"
                stroke="#1e293b"
                strokeWidth="8"
              />
              <circle
                cx="80"
                cy="80"
                r="70"
                fill="none"
                stroke="#0284c7"
                strokeWidth="8"
                strokeDasharray="439.8"
                strokeDashoffset={439.8 * (1 - remainingSec / (defaultRestSec + extendedRestThisInterval))}
                className="transition-all duration-200"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center font-mono">
              <span className="text-4xl font-black text-sky-400">
                {remainingSec}
              </span>
              <span className="text-[10px] text-slate-400 uppercase font-bold">
                Seconds
              </span>
            </div>
          </div>

          {/* Upcoming Exercise Alert */}
          <div className="text-xs font-mono text-slate-400 max-w-sm">
            <span>Upcoming: </span>
            <strong className="text-slate-200">
              {currentSetIdx + 1 < currentEx.sets.length
                ? `Set ${currentSetIdx + 2} of ${currentEx.name}`
                : `${nextEx?.name || 'Next Exercise'}`}
            </strong>
          </div>

          {/* WORKOUT REST CONTROLS: +15s Rest Extension + Skip Rest (to 10s setup countdown) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                data-testid="extend-rest-btn"
                onClick={handleExtendRest}
                disabled={!canExtendRest}
                className={`flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-mono font-bold transition-all shadow-lg ${
                  canExtendRest
                    ? 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/25 active:scale-95'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
                }`}
              >
                <Plus size={15} />
                <span>+15s Rest</span>
              </button>

              <button
                type="button"
                data-testid="skip-rest-btn"
                onClick={handleSkipRest}
                disabled={!canSkipRest}
                title="Jump to 10-second Next Exercise setup countdown"
                className={`flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-mono font-bold transition-all border ${
                  canSkipRest
                    ? 'bg-emerald-600/90 hover:bg-emerald-500 text-white border-emerald-500 shadow-lg active:scale-95'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border-slate-700/50'
                }`}
              >
                <SkipForward size={15} />
                <span>{canSkipRest ? 'Skip rest' : `Setup (${restFloorSec}s min)`}</span>
              </button>
            </div>

            {/* Allowance limits badge */}
            <div className="text-[10px] font-mono text-slate-500 space-x-2">
              <span>
                Interval: +{extendedRestThisInterval}s / {REST_EXTEND_MAX_PER_REST_SEC}s max
              </span>
              <span>•</span>
              <span>
                Workout: +{totalExtendedRestWorkout}s / {REST_EXTEND_MAX_PER_WORKOUT_SEC}s max
              </span>
            </div>
          </div>

          {/* C4: Non-Blocking Quick-Log Strip after an exercise's final set (collapses at <=10s remaining) */}
          {quickLogContext && remainingSec > restFloorSec && (() => {
            const qLog = exerciseLogs[quickLogContext.exerciseKey] || {};
            return (
              <div
                data-testid="rest-quick-log-strip"
                className="w-full max-w-lg rounded-2xl border border-orange-500/30 bg-slate-950/90 p-3.5 text-left space-y-2.5 animate-fade-in"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="font-bold text-orange-400">
                    Quick-Log ({quickLogContext.exerciseName})
                  </span>
                  <span className="text-slate-400">
                    Collapses at {restFloorSec}s · Optional
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-mono">
                  <span className="text-slate-300">Effort (1–10):</span>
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
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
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
                        ? 'bg-rose-600/20 text-rose-400 border-rose-500/40'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200'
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

      {/* STATE 4: DONE (End-of-Workout Review <= 30s & Two-Tier Exertion) */}
      {playerState === WORKOUT_PLAYER_STATES.DONE && (() => {
        const elapsedMins = Math.max(
          1,
          Math.round((Date.now() - workoutStartTimestampRef.current) / 60000)
        );
        const fosterLoad = computeFosterTrainingLoad(overallRpe, elapsedMins);

        return (
          <div className="p-6 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 space-y-5 animate-fade-in font-mono">
            <div className="flex items-start justify-between gap-3 border-b border-emerald-500/20 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    Workout Complete // Quick Review (&le;30s)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">
                    Confirm unverified sets and rate each exercise&apos;s effort (1–10) to calibrate progression.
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

            {/* End-of-Workout Exercise Effort & Verification Review */}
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
                        {/* Actual Reps / Hold Stepper (never clamped to target) */}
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

                    {/* Anchored Per-Exercise Effort (1-10) + Form Broke Down */}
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

            {/* Effort Anchors Legend */}
            <div className="flex flex-wrap gap-2 text-[10px] text-slate-500 dark:text-slate-400">
              {EFFORT_SCALE_ANCHORS.map((a) => (
                <span key={a.value} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <strong>{a.label}:</strong> {a.description}
                </span>
              ))}
            </div>

            {/* Overall Session Exertion RPE (Prefilled by Duration-Weighted Mean + Foster Load) */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
                  Overall Session RPE (Duration-Weighted Prefill)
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

            {/* Session Notes */}
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Trainee Notes (Optional)
              </label>
              <input
                type="text"
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="e.g. Clean lockout on diamond pushups, felt strong cadence."
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:border-orange-500"
              />
            </div>

            {/* Submission Action */}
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
        <div className="p-6 rounded-3xl border border-rose-500/40 bg-rose-500/10 space-y-4 animate-fade-in font-mono">
          <div className="flex items-center gap-3 border-b border-rose-500/20 pb-3">
            <div className="p-2.5 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <HeartHandshake size={24} />
            </div>
            <div>
              <h2 className="text-lg font-black text-rose-400">
                Workout Stopped for Trainee Safety
              </h2>
              <p className="text-xs text-slate-300 font-sans mt-0.5">
                Session ended immediately. Rest, hydrate, and breathe deeply.
              </p>
            </div>
          </div>

          {/* Deterministic Safety & Care Message */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300 font-sans space-y-2">
            <p className="font-semibold text-rose-300">
              {WORKOUT_VOICE_CONFIG.voiceScript.emergencyStop}
            </p>
            <p className="text-slate-400 text-[11px]">
              The Crucible strictly enforces zero progression through pain. This session has been logged as stopped early with no penalty.
            </p>
          </div>

          {/* Pain Location & Feedback Questions */}
          <div className="space-y-3 font-mono">
            <span className="text-xs font-bold text-slate-300 block uppercase">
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
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          {/* Return to Planner button */}
          <div className="flex justify-end pt-2">
            <button
              type="button"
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
