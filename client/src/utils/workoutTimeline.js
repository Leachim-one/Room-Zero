/**
 * workoutTimeline.js
 * Pure pre-computed, drift-proof timeline engine and Golden Script cue collector
 * for the Body Forge hands-free autonomous workout player.
 *
 * Every segment transition is computed from absolute timestamps (ms) relative to
 * workout startTimeMs so timer throttling cannot accumulate drift over long sessions.
 */

import { getExercise } from '../config/exerciseRegistry.js';
import {
  DEFAULT_GUIDED_SETTINGS,
  WORKOUT_VOICE_CONFIG,
  formatCoachFormCue,
  formatCompleteScript,
  formatHoldCue,
  formatNextAnnouncement,
  formatRepCue,
  formatRestAnnouncement,
  formatStartScript,
  getCleanSpokenExerciseName,
} from '../config/workoutVoiceConfig.js';

/**
 * Parse tempo string like "2-1-2-0" or "1.5-0.3-1.2-0" into milliseconds per rep.
 */
export function parseTempoMs(tempoStr) {
  if (!tempoStr || typeof tempoStr !== 'string') return 3000;
  if (/hold/i.test(tempoStr)) return 1000;
  const parts = tempoStr
    .split('-')
    .map((p) => Number.parseFloat(p))
    .filter((n) => Number.isFinite(n) && n >= 0);
  if (parts.length === 0) return 3000;
  const sumSec = parts.reduce((acc, n) => acc + n, 0);
  return Math.max(600, Math.round(sumSec * 1000));
}

/**
 * Normalize runtime settings cleanly with safe bounds.
 */
export function normalizeTimelineSettings(raw = {}) {
  const merged = { ...DEFAULT_GUIDED_SETTINGS, ...(raw || {}) };
  const firstSetupSec = Math.min(30, Math.max(3, Math.round(Number(merged.firstSetupSec) || 10)));
  const transitionCountdownSec = Math.min(
    WORKOUT_VOICE_CONFIG.restLimits.MAX_TRANSITION_SEC,
    Math.max(
      WORKOUT_VOICE_CONFIG.restLimits.MIN_TRANSITION_SEC,
      Math.round(Number(merged.transitionCountdownSec) || 5)
    )
  );
  const verbosity = ['minimal', 'standard', 'coach'].includes(merged.verbosity)
    ? merged.verbosity
    : 'minimal';

  return {
    ...merged,
    firstSetupSec,
    transitionCountdownSec,
    verbosity,
    cuesEnabled: Boolean(merged.cuesEnabled),
    repByRepVoice: merged.repByRepVoice !== false,
    beepsEnabled: merged.beepsEnabled !== false,
    voiceEnabled: merged.voiceEnabled !== false,
  };
}

/**
 * Build a complete deterministic workout timeline of absolute millisecond segments.
 */
export function buildWorkoutTimeline(session = {}, rawSettings = {}, startTimeMs = Date.now()) {
  const settings = normalizeTimelineSettings(rawSettings);
  const exercises = Array.isArray(session?.exercises) ? session.exercises : [];

  // Flatten pending sets so we know the exact final set for rest skipping & completion
  const planItems = [];
  exercises.forEach((ex, exIdx) => {
    const meta = getExercise(ex?.exerciseKey || ex?.key || ex?.name || ex) || {};
    const sets = Array.isArray(ex?.sets) && ex.sets.length > 0 ? ex.sets : [{ targetReps: 10 }];
    const isIsometric = Boolean(
      ex?.isIsometric ?? meta?.durationEstimate?.isIsometric ?? ex?.trackingMode === 'hold'
    );
    const repDurationMs = ex?.repDurationMs
      ? Math.max(500, Math.round(Number(ex.repDurationMs)))
      : ex?.repDurationSec
        ? Math.max(500, Math.round(Number(ex.repDurationSec) * 1000))
        : meta?.duration
          ? Math.max(600, Math.round(Number(meta.duration) * 1000))
          : parseTempoMs(ex?.tempo || meta?.tempo);

    const spokenName = getCleanSpokenExerciseName({
      exerciseKey: ex?.exerciseKey || ex?.key,
      name: ex?.name,
      spokenName: meta?.spokenName || ex?.spokenName,
    });
    const exerciseTitle = ex?.name || meta?.name || spokenName;
    const unilateral = Boolean(
      ex?.unilateral ??
        meta?.unilateral ??
        /\b(each side|per side|single[- ]leg|side plank|archer|pistol|bulgarian|one[- ]arm|lunge|split squat)\b/i.test(
          `${ex?.exerciseKey || ex?.key || meta?.key || ''} ${ex?.name || meta?.name || ''}`
        )
    );

    sets.forEach((setObj, setIdx) => {
      if (setObj?.completed) return;
      const targetHoldSec = Math.max(
        3,
        Math.round(Number(setObj?.targetHoldSec ?? setObj?.targetReps ?? meta?.durationEstimate?.defaultRepsOrHold ?? 30))
      );
      const targetReps = Math.max(
        1,
        Math.round(Number(setObj?.targetReps ?? meta?.durationEstimate?.defaultRepsOrHold ?? 10))
      );
      const restSec = Math.max(
        settings.transitionCountdownSec,
        Math.round(Number(setObj?.restSec ?? ex?.defaultRestSec ?? meta?.durationEstimate?.restSec ?? 60))
      );

      planItems.push({
        exIdx,
        setIdx,
        totalSetsForEx: sets.length,
        exerciseKey: ex?.exerciseKey || ex?.key || meta?.key || `ex_${exIdx}`,
        spokenName,
        exerciseTitle,
        cues: meta?.cues || ex?.cues || [],
        isIsometric,
        unilateral,
        targetReps,
        targetHoldSec,
        repDurationMs,
        restSec,
      });
    });
  });

  const segments = [];
  let cursor = Number.isFinite(startTimeMs) ? startTimeMs : Date.now();

  if (planItems.length === 0) {
    return {
      startTimeMs: cursor,
      endTimeMs: cursor,
      totalDurationMs: 0,
      workoutExtendedSec: 0,
      settings,
      segments: [],
      completionCueMs: cursor,
    };
  }

  // Initial setup countdown segment before the very first set
  const first = planItems[0];
  const setupMs = settings.firstSetupSec * 1000;
  segments.push({
    id: `setup-${first.exIdx}-${first.setIdx}`,
    type: 'SETUP_COUNTDOWN',
    exIdx: first.exIdx,
    setIdx: first.setIdx,
    totalSetsForEx: first.totalSetsForEx,
    exerciseKey: first.exerciseKey,
    spokenName: first.spokenName,
    exerciseTitle: first.exerciseTitle,
    isIsometric: first.isIsometric,
    targetReps: first.targetReps,
    targetHoldSec: first.targetHoldSec,
    firstSetupSec: settings.firstSetupSec,
    transitionCountdownSec: settings.transitionCountdownSec,
    startMs: cursor,
    endMs: cursor + setupMs,
    durationMs: setupMs,
  });
  cursor += setupMs;

  planItems.forEach((item, idx) => {
    const isFinalSetOfWorkout = idx === planItems.length - 1;
    const setDurationMs = item.isIsometric
      ? item.targetHoldSec * 1000
      : item.targetReps * item.repDurationMs;

    segments.push({
      id: `active-${item.exIdx}-${item.setIdx}`,
      type: 'SET_ACTIVE',
      exIdx: item.exIdx,
      setIdx: item.setIdx,
      totalSetsForEx: item.totalSetsForEx,
      exerciseKey: item.exerciseKey,
      spokenName: item.spokenName,
      exerciseTitle: item.exerciseTitle,
      cues: item.cues,
      isIsometric: item.isIsometric,
      unilateral: Boolean(item.unilateral),
      targetReps: item.targetReps,
      targetHoldSec: item.targetHoldSec,
      repDurationMs: item.repDurationMs,
      isFinalSetOfWorkout,
      startMs: cursor,
      endMs: cursor + setDurationMs,
      durationMs: setDurationMs,
    });
    cursor += setDurationMs;

    if (!isFinalSetOfWorkout) {
      const next = planItems[idx + 1];
      const restDurationMs = item.restSec * 1000;
      segments.push({
        id: `rest-${item.exIdx}-${item.setIdx}`,
        type: 'REST',
        exIdx: item.exIdx,
        setIdx: item.setIdx,
        exerciseKey: item.exerciseKey,
        spokenName: item.spokenName,
        initialRestSec: item.restSec,
        restSec: item.restSec,
        extendedSec: 0,
        restVersion: 0,
        skippedToCountdown: false,
        skipTriggeredAtMs: null,
        transitionCountdownSec: settings.transitionCountdownSec,
        nextExIdx: next.exIdx,
        nextSetIdx: next.setIdx,
        nextExerciseKey: next.exerciseKey,
        nextSpokenName: next.spokenName,
        nextExerciseTitle: next.exerciseTitle,
        nextTotalSets: next.totalSetsForEx,
        nextIsIsometric: next.isIsometric,
        isSameExercise: next.exIdx === item.exIdx,
        startMs: cursor,
        endMs: cursor + restDurationMs,
        durationMs: restDurationMs,
      });
      cursor += restDurationMs;
    }
  });

  const workoutStartMs = segments[0].startMs;
  const workoutEndMs = segments[segments.length - 1].endMs;

  return {
    startTimeMs: workoutStartMs,
    endTimeMs: workoutEndMs,
    totalDurationMs: workoutEndMs - workoutStartMs,
    workoutExtendedSec: 0,
    settings,
    segments,
    completionCueMs: workoutEndMs + 1400,
  };
}

/**
 * Recompute subsequent segment start/end times when active REST is extended (+15s) or skipped.
 * Returns { timeline, appliedDeltaSec, newRestSec, blockedReason }.
 */
export function recomputeTimelineAfterRestChange(
  timeline,
  activeSegIdx,
  { deltaSec = 0, skipToCountdown = false, nowMs = Date.now() } = {}
) {
  if (!timeline || !Array.isArray(timeline.segments)) {
    return { timeline, appliedDeltaSec: 0, newRestSec: 0, blockedReason: 'invalid_timeline' };
  }

  const seg = timeline.segments[activeSegIdx];
  if (!seg || seg.type !== 'REST') {
    return { timeline, appliedDeltaSec: 0, newRestSec: 0, blockedReason: 'not_in_rest' };
  }

  const limits = WORKOUT_VOICE_CONFIG.restLimits;
  const nextSegments = timeline.segments.map((s) => ({ ...s }));
  const targetSeg = nextSegments[activeSegIdx];

  if (skipToCountdown) {
    const floorMs = Math.max(
      limits.MIN_REST_FLOOR_SEC * 1000,
      (targetSeg.transitionCountdownSec + 3) * 1000
    );
    const remainingMs = Math.max(0, targetSeg.endMs - nowMs);
    if (remainingMs <= floorMs) {
      return {
        timeline,
        appliedDeltaSec: 0,
        newRestSec: Math.ceil(remainingMs / 1000),
        blockedReason: 'already_at_countdown_floor',
      };
    }

    const newEndMs = nowMs + floorMs;
    const shiftMs = newEndMs - targetSeg.endMs; // negative
    targetSeg.endMs = newEndMs;
    targetSeg.durationMs = targetSeg.endMs - targetSeg.startMs;
    targetSeg.restSec = Math.max(1, Math.round(targetSeg.durationMs / 1000));
    targetSeg.skippedToCountdown = true;
    targetSeg.skipTriggeredAtMs = nowMs;
    targetSeg.restVersion = (targetSeg.restVersion || 0) + 1;

    for (let i = activeSegIdx + 1; i < nextSegments.length; i += 1) {
      nextSegments[i].startMs += shiftMs;
      nextSegments[i].endMs += shiftMs;
    }

    const endTimeMs = nextSegments[nextSegments.length - 1].endMs;
    return {
      timeline: {
        ...timeline,
        segments: nextSegments,
        endTimeMs,
        totalDurationMs: endTimeMs - timeline.startTimeMs,
        completionCueMs: endTimeMs + 1400,
      },
      appliedDeltaSec: Math.round(shiftMs / 1000),
      newRestSec: Math.ceil(floorMs / 1000),
      blockedReason: null,
    };
  }

  const requestedExtendSec = Math.round(Number(deltaSec) || 0);
  if (requestedExtendSec <= 0) {
    return { timeline, appliedDeltaSec: 0, newRestSec: targetSeg.restSec, blockedReason: 'noop' };
  }

  const perRestCapRemaining = limits.REST_EXTEND_MAX_PER_REST_SEC - (targetSeg.extendedSec || 0);
  const perWorkoutCapRemaining =
    limits.REST_EXTEND_MAX_PER_WORKOUT_SEC - (timeline.workoutExtendedSec || 0);

  const allowedExtendSec = Math.min(requestedExtendSec, perRestCapRemaining, perWorkoutCapRemaining);
  if (allowedExtendSec <= 0) {
    return {
      timeline,
      appliedDeltaSec: 0,
      newRestSec: targetSeg.restSec,
      blockedReason: perRestCapRemaining <= 0 ? 'max_per_rest_reached' : 'max_per_workout_reached',
    };
  }

  const shiftMs = allowedExtendSec * 1000;
  targetSeg.endMs += shiftMs;
  targetSeg.durationMs += shiftMs;
  targetSeg.restSec += allowedExtendSec;
  targetSeg.extendedSec = (targetSeg.extendedSec || 0) + allowedExtendSec;
  targetSeg.restVersion = (targetSeg.restVersion || 0) + 1;

  for (let i = activeSegIdx + 1; i < nextSegments.length; i += 1) {
    nextSegments[i].startMs += shiftMs;
    nextSegments[i].endMs += shiftMs;
  }

  const endTimeMs = nextSegments[nextSegments.length - 1].endMs;
  return {
    timeline: {
      ...timeline,
      segments: nextSegments,
      endTimeMs,
      totalDurationMs: endTimeMs - timeline.startTimeMs,
      workoutExtendedSec: (timeline.workoutExtendedSec || 0) + allowedExtendSec,
      completionCueMs: endTimeMs + 1400,
    },
    appliedDeltaSec: allowedExtendSec,
    newRestSec: targetSeg.restSec,
    blockedReason: null,
  };
}

/**
 * Find the currently active segment for an absolute timestamp `nowMs`.
 * Returns { status: 'BEFORE_START' | 'ACTIVE' | 'DONE', segmentIndex, segment }.
 */
export function getActiveSegmentAtTime(timeline, nowMs) {
  const segments = timeline?.segments || [];
  if (segments.length === 0) {
    return { status: 'DONE', segmentIndex: -1, segment: null };
  }
  if (nowMs < segments[0].startMs) {
    return { status: 'BEFORE_START', segmentIndex: 0, segment: segments[0] };
  }
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (nowMs >= seg.startMs && nowMs < seg.endMs) {
      return { status: 'ACTIVE', segmentIndex: i, segment: seg };
    }
  }
  return {
    status: 'DONE',
    segmentIndex: segments.length - 1,
    segment: segments[segments.length - 1],
  };
}

/**
 * Generate the full list of scheduled cue events for a timeline.
 */
export function buildScheduledCues(timeline, rawSettings) {
  const settings = normalizeTimelineSettings(rawSettings || timeline?.settings);
  const cues = [];
  const segments = timeline?.segments || [];
  if (segments.length === 0) return cues;

  segments.forEach((seg) => {
    if (seg.type === 'SETUP_COUNTDOWN') {
      cues.push({
        id: `${seg.id}:intro`,
        timestampMs: seg.startMs,
        state: 'SETUP_COUNTDOWN',
        source: 'golden_start',
        text: formatStartScript(
          { exerciseKey: seg.exerciseKey, name: seg.exerciseTitle, spokenName: seg.spokenName },
          {
            sets: seg.totalSetsForEx,
            reps: seg.targetReps,
            isIsometric: seg.isIsometric,
            verbosity: settings.verbosity,
          }
        ),
        essentialText: seg.spokenName || seg.exerciseTitle,
        interrupt: true,
        priority: 'high',
        beep: null,
      });

      // Only announce "10" explicitly if there is >= 3.5s room after intro so intro is never clipped
      const tenMs = seg.endMs - 10000;
      if (seg.firstSetupSec >= 14 && tenMs >= seg.startMs + 3500) {
        cues.push({
          id: `${seg.id}:cd-10`,
          timestampMs: tenMs,
          state: 'SETUP_COUNTDOWN',
          source: 'setup_countdown',
          text: '10',
          priority: 'normal',
          beep: 'softTick',
        });
      }

      const cdSec = Math.min(seg.transitionCountdownSec || 5, Math.max(1, seg.firstSetupSec - 1));
      const cdStartGuardMs = seg.firstSetupSec <= 6 ? 1800 : 3200;
      for (let i = cdSec; i >= 1; i -= 1) {
        const tickMs = seg.endMs - i * 1000;
        if (tickMs >= seg.startMs + cdStartGuardMs) {
          cues.push({
            id: `${seg.id}:cd-${i}`,
            timestampMs: tickMs,
            state: 'SETUP_COUNTDOWN',
            source: 'setup_countdown',
            text: String(i),
            priority: i <= 3 ? 'high' : 'normal',
            interrupt: false,
            queue: true,
            rateMultiplier: 0.96,
            skipRateSpeedup: true,
            maxDelayMs: 850,
            beep: 'softTick',
          });
        }
      }
      return;
    }

    if (seg.type === 'SET_ACTIVE') {
      if (seg.isIsometric) {
        const holdSec = seg.targetHoldSec;
        cues.push({
          id: `${seg.id}:hold-start`,
          timestampMs: seg.startMs,
          state: 'SET_ACTIVE',
          source: 'hold_start',
          text: formatHoldCue('start'),
          priority: 'high',
          beep: 'goChime',
        });

        if (
          (settings.cuesEnabled || settings.verbosity === 'coach') &&
          holdSec >= 16
        ) {
          const cueText = formatCoachFormCue(seg.exerciseKey || seg.exerciseTitle);
          if (cueText) {
            cues.push({
              id: `${seg.id}:form-cue`,
              timestampMs: seg.startMs + 2800,
              state: 'SET_ACTIVE',
              source: 'form_cue',
              text: cueText,
              priority: 'normal',
              beep: null,
            });
          }
        }

        if (seg.unilateral && seg.durationMs >= 16000) {
          const midMs = seg.startMs + Math.round((holdSec * 1000) / 2);
          if (Math.abs(midMs - (seg.endMs - 10000)) >= 1500) {
            cues.push({
              id: `${seg.id}:switch-sides`,
              timestampMs: midMs,
              state: 'SET_ACTIVE',
              source: 'switch_sides',
              text: WORKOUT_VOICE_CONFIG.voiceScript.switchSides,
              essentialText: WORKOUT_VOICE_CONFIG.voiceScript.switchSides,
              interrupt: true,
              priority: 'high',
              beep: 'softTick',
            });
          }
        } else if (holdSec >= 22 && settings.verbosity !== 'minimal') {
          const midMs = seg.startMs + Math.round((holdSec * 1000) / 2);
          if (Math.abs(midMs - (seg.endMs - 10000)) >= 2200) {
            cues.push({
              id: `${seg.id}:halfway`,
              timestampMs: midMs,
              state: 'SET_ACTIVE',
              source: 'hold_halfway',
              text: formatHoldCue('halfway'),
              priority: 'normal',
              beep: null,
            });
          }
        }

        if (holdSec >= 15) {
          cues.push({
            id: `${seg.id}:hold-10`,
            timestampMs: seg.endMs - 10000,
            state: 'SET_ACTIVE',
            source: 'hold_countdown',
            text: formatHoldCue('ten'),
            priority: 'normal',
            beep: null,
          });
        }

        if (holdSec >= 8) {
          cues.push({
            id: `${seg.id}:hold-5`,
            timestampMs: seg.endMs - 5000,
            state: 'SET_ACTIVE',
            source: 'hold_countdown',
            text: formatHoldCue('five'),
            priority: 'normal',
            beep: null,
          });
        }

        const cdMax = Math.min(3, Math.max(0, holdSec - 2));
        for (let i = cdMax; i >= 1; i -= 1) {
          cues.push({
            id: `${seg.id}:hold-cd-${i}`,
            timestampMs: seg.endMs - i * 1000,
            state: 'SET_ACTIVE',
            source: 'hold_countdown',
            text: formatHoldCue(String(i)),
            priority: 'high',
            beep: 'softTick',
          });
        }

        cues.push({
          id: `${seg.id}:hold-done`,
          timestampMs: seg.endMs,
          state: 'SET_ACTIVE',
          source: 'hold_complete',
          text: seg.isFinalSetOfWorkout ? formatHoldCue('done') : `${formatHoldCue('done')} Set complete.`,
          priority: 'high',
          beep: 'completionTone',
        });
        return;
      }

      // Dynamic rep-based set
      cues.push({
        id: `${seg.id}:go`,
        timestampMs: seg.startMs,
        state: 'SET_ACTIVE',
        source: 'set_go',
        text: 'Go.',
        priority: 'high',
        beep: 'goChime',
      });

      const isFastTempo = seg.repDurationMs < WORKOUT_VOICE_CONFIG.FAST_TEMPO_THRESHOLD_MS;
      const totalReps = seg.targetReps;
      const halfwayRep = totalReps >= 6 ? Math.floor(totalReps / 2) : -1;

      for (let rep = 1; rep <= totalReps; rep += 1) {
        const repTimeMs = seg.startMs + rep * seg.repDurationMs;
        const isLastRep = rep === totalReps;
        let shouldSpeakRep = false;

        if (isLastRep) {
          shouldSpeakRep = true;
        } else if (settings.repByRepVoice) {
          if (isFastTempo) {
            shouldSpeakRep = rep % 5 === 0 || rep >= totalReps - 2;
          } else {
            shouldSpeakRep = true;
          }
        } else if (rep === halfwayRep) {
          cues.push({
            id: `${seg.id}:halfway`,
            timestampMs: repTimeMs,
            state: 'SET_ACTIVE',
            source: seg.unilateral && seg.durationMs >= 16000 ? 'switch_sides' : 'set_halfway',
            text:
              seg.unilateral && seg.durationMs >= 16000
                ? WORKOUT_VOICE_CONFIG.voiceScript.switchSides
                : WORKOUT_VOICE_CONFIG.voiceScript.halfway,
            essentialText:
              seg.unilateral && seg.durationMs >= 16000
                ? WORKOUT_VOICE_CONFIG.voiceScript.switchSides
                : WORKOUT_VOICE_CONFIG.voiceScript.halfway,
            priority: seg.unilateral && seg.durationMs >= 16000 ? 'high' : 'normal',
            beep: seg.unilateral && seg.durationMs >= 16000 ? 'softTick' : null,
          });
        }

        if (shouldSpeakRep) {
          const repText = formatRepCue(rep, totalReps, seg.isFinalSetOfWorkout);
          cues.push({
            id: `${seg.id}:rep-${rep}`,
            timestampMs: repTimeMs,
            state: 'SET_ACTIVE',
            source: isLastRep ? 'set_complete' : 'rep_count',
            text: repText,
            essentialText: repText,
            interrupt: isLastRep,
            priority: isLastRep ? 'high' : 'normal',
            beep: isLastRep ? 'completionTone' : null,
          });
        }
      }

      if (
        seg.unilateral &&
        seg.durationMs >= 16000 &&
        halfwayRep < 0
      ) {
        const midMs = seg.startMs + Math.round(seg.durationMs / 2);
        const collision = cues.some(
          (c) => c.id.startsWith(`${seg.id}:`) && Math.abs(c.timestampMs - midMs) < 1500
        );
        if (!collision) {
          cues.push({
            id: `${seg.id}:switch-sides`,
            timestampMs: midMs,
            state: 'SET_ACTIVE',
            source: 'switch_sides',
            text: WORKOUT_VOICE_CONFIG.voiceScript.switchSides,
            essentialText: WORKOUT_VOICE_CONFIG.voiceScript.switchSides,
            interrupt: true,
            priority: 'high',
            beep: 'softTick',
          });
        }
      }

      // Optional single short form cue when cuesEnabled or coach verbosity (scheduled between reps so zero collisions)
      if (
        (settings.cuesEnabled || settings.verbosity === 'coach') &&
        totalReps >= 5 &&
        seg.repDurationMs >= 2000
      ) {
        const cueText = formatCoachFormCue(seg.exerciseKey || seg.exerciseTitle);
        if (cueText) {
          cues.push({
            id: `${seg.id}:form-cue`,
            timestampMs: seg.startMs + Math.round(3.4 * seg.repDurationMs),
            state: 'SET_ACTIVE',
            source: 'form_cue',
            text: cueText,
            priority: 'normal',
            beep: null,
          });
        }
      }
      return;
    }

    if (seg.type === 'REST') {
      const rv = seg.restVersion || 0;
      const cdSec = Math.min(
        seg.transitionCountdownSec || 5,
        Math.max(1, Math.floor(seg.durationMs / 1000))
      );
      const cdStartMs = seg.endMs - cdSec * 1000;

      // Speak rest duration ~1.6s after set complete so "{n}. Set complete." never gets clipped
      if (!seg.skippedToCountdown && seg.durationMs >= (cdSec + 3) * 1000) {
        cues.push({
          id: `${seg.id}:rest-announce`,
          timestampMs: seg.startMs + 1600,
          state: 'REST',
          source: 'rest_announce',
          text: formatRestAnnouncement(seg.restSec),
          essentialText: formatRestAnnouncement(seg.restSec),
          priority: 'normal',
          interrupt: false,
          queue: true,
          rateMultiplier: 0.92,
          skipRateSpeedup: true,
          beep: null,
        });
      }

      // Halfway through rest announcement at exact duration/2
      const halfwayMs = seg.startMs + Math.round(seg.durationMs / 2);
      const hasHalfway =
        !seg.skippedToCountdown &&
        halfwayMs >= seg.startMs + 5000 &&
        halfwayMs < cdStartMs - 1000;
      if (hasHalfway) {
        cues.push({
          id: `${seg.id}:rest-halfway`,
          timestampMs: halfwayMs,
          state: 'REST',
          source: 'rest_halfway',
          text: WORKOUT_VOICE_CONFIG.voiceScript.restHalfway,
          essentialText: WORKOUT_VOICE_CONFIG.voiceScript.restHalfway,
          priority: 'normal',
          interrupt: false,
          queue: true,
          rateMultiplier: 0.92,
          skipRateSpeedup: true,
          beep: null,
        });
      }

      const nextText = formatNextAnnouncement({
        exercise: {
          exerciseKey: seg.nextExerciseKey,
          name: seg.nextExerciseTitle,
          spokenName: seg.nextSpokenName,
        },
        isSameExercise: seg.isSameExercise,
        setNumber: seg.nextSetIdx + 1,
        totalSets: seg.nextTotalSets,
      });

      const nextWordCount = String(nextText || '').trim().split(/\s+/).filter(Boolean).length;
      const nextLeadMs = Math.max(
        5500,
        Math.min(14000, Math.ceil((nextWordCount / 1.8) * 1000) + 1800)
      );

      if (seg.skippedToCountdown && seg.skipTriggeredAtMs != null) {
        cues.push({
          id: `${seg.id}:v${rv}:skip-next`,
          timestampMs: seg.skipTriggeredAtMs,
          state: 'REST',
          source: 'skip_rest',
          text: `${WORKOUT_VOICE_CONFIG.voiceScript.skipRest} ${nextText}`,
          essentialText: nextText,
          priority: 'high',
          interrupt: true,
          forceInterrupt: true,
          queue: true,
          nonInterruptible: true,
          rateMultiplier: 0.92,
          skipRateSpeedup: true,
          maxDelayMs: null,
          beep: null,
        });
      } else {
        const minAfterStartMs = hasHalfway ? halfwayMs + 500 : seg.startMs + 1800;
        const nextCueMs = Math.max(minAfterStartMs, cdStartMs - nextLeadMs);
        if (nextCueMs < seg.endMs - 1000) {
          cues.push({
            id: `${seg.id}:v${rv}:next`,
            timestampMs: nextCueMs,
            state: 'REST',
            source: 'next_exercise',
            text: nextText,
            essentialText: nextText,
            priority: 'high',
            interrupt: false,
            queue: true,
            nonInterruptible: true,
            rateMultiplier: 0.92,
            skipRateSpeedup: true,
            maxDelayMs: null,
            beep: null,
          });
        }
      }

      for (let i = cdSec; i >= 1; i -= 1) {
        cues.push({
          id: `${seg.id}:v${rv}:cd-${i}`,
          timestampMs: seg.endMs - i * 1000,
          state: 'REST',
          source: 'rest_countdown',
          text: String(i),
          essentialText: String(i),
          priority: i <= 3 ? 'high' : 'normal',
          interrupt: false,
          queue: true,
          rateMultiplier: 0.96,
          skipRateSpeedup: true,
          maxDelayMs: 850,
          beep: 'softTick',
        });
      }
    }
  });

  // Final workout completion line
  cues.push({
    id: 'workout:complete',
    timestampMs: timeline.completionCueMs,
    state: 'DONE',
    source: 'workout_complete',
    text: formatCompleteScript(),
    priority: 'high',
    beep: 'completionTone',
  });

  cues.sort((a, b) => a.timestampMs - b.timestampMs);

  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    const nextCue = cues[i + 1];
    cue.windowMs = nextCue
      ? Math.max(450, nextCue.timestampMs - cue.timestampMs)
      : 3500;
    if (!cue.essentialText) {
      cue.essentialText = cue.text;
    }
    if (cue.interrupt === undefined) {
      cue.interrupt = cue.priority === 'high';
    }
  }

  return cues;
}

/**
 * Collect due audio cues within (prevNowMs, currNowMs] while silently dropping
 * stale expired cues if the clock jumped across a background tab / OS sleep gap.
 */
export function collectTimelineAudioCues(
  timeline,
  prevNowMs,
  currNowMs,
  rawSettings,
  spokenSet = new Set()
) {
  if (!timeline || !Array.isArray(timeline.segments) || timeline.segments.length === 0) {
    return [];
  }

  const allCues = buildScheduledCues(timeline, rawSettings);
  const gapMs = Math.max(0, currNowMs - prevNowMs);
  const isStaleJump = gapMs > WORKOUT_VOICE_CONFIG.STALE_GAP_MS;
  const freshWindowStartMs = isStaleJump
    ? currNowMs - WORKOUT_VOICE_CONFIG.STALE_GAP_MS
    : prevNowMs;

  const due = [];
  for (const cue of allCues) {
    if (spokenSet.has(cue.id)) continue;
    // Allow initial start cue when prevNowMs === timeline.startTimeMs - 1 or === cue.timestampMs
    const inTotalInterval = cue.timestampMs > prevNowMs && cue.timestampMs <= currNowMs;
    if (!inTotalInterval) continue;

    if (isStaleJump && cue.timestampMs < freshWindowStartMs) {
      // Silently mark expired cues during background pause as handled so we don't replay stale speech
      spokenSet.add(cue.id);
      continue;
    }

    spokenSet.add(cue.id);
    due.push(cue);
  }

  return due;
}

/**
 * Look ahead up to horizonMs for the next unfired cue so speech synthesis can pre-warm/fit it.
 */
export function peekNextTimelineCue(
  timeline,
  nowMs,
  rawSettings,
  spokenSet = new Set(),
  horizonMs = 4000
) {
  if (!timeline || !Array.isArray(timeline.segments) || timeline.segments.length === 0) {
    return null;
  }
  const allCues = buildScheduledCues(timeline, rawSettings);
  for (const cue of allCues) {
    if (spokenSet.has(cue.id)) continue;
    if (cue.timestampMs > nowMs && cue.timestampMs <= nowMs + horizonMs) {
      return cue;
    }
    if (cue.timestampMs > nowMs + horizonMs) break;
  }
  return null;
}

/**
 * Shift an entire timeline forward/backward by deltaMs (used for Pause/Resume and Skip/Back).
 */
export function shiftWorkoutTimeline(timeline, deltaMs = 0) {
  if (!timeline || !Array.isArray(timeline.segments) || !deltaMs) return timeline;
  return {
    ...timeline,
    startTimeMs: timeline.startTimeMs + deltaMs,
    endTimeMs: timeline.endTimeMs + deltaMs,
    completionCueMs: timeline.completionCueMs + deltaMs,
    segments: timeline.segments.map((s) => ({
      ...s,
      startMs: s.startMs + deltaMs,
      endMs: s.endMs + deltaMs,
      skipTriggeredAtMs: s.skipTriggeredAtMs ? s.skipTriggeredAtMs + deltaMs : s.skipTriggeredAtMs,
    })),
  };
}

/**
 * Jump cleanly to targetSegmentIndex anchored at nowMs while marking earlier cues handled.
 */
export function jumpWorkoutTimelineToSegment(
  timeline,
  targetSegmentIndex,
  nowMs = Date.now(),
  rawSettings,
  spokenSet = new Set()
) {
  if (!timeline || !Array.isArray(timeline.segments) || timeline.segments.length === 0) {
    return { timeline, segmentIndex: 0 };
  }
  const clampedIdx = Math.max(0, Math.min(timeline.segments.length - 1, Number(targetSegmentIndex) || 0));
  const targetSeg = timeline.segments[clampedIdx];
  const deltaMs = nowMs - targetSeg.startMs;
  const shifted = shiftWorkoutTimeline(timeline, deltaMs);

  // Mark any cues before the jumped segment start as already handled (no stale replay)
  const cues = buildScheduledCues(shifted, rawSettings);
  spokenSet.clear();
  for (const cue of cues) {
    if (cue.timestampMs < nowMs) {
      spokenSet.add(cue.id);
    }
  }
  return { timeline: shifted, segmentIndex: clampedIdx };
}
