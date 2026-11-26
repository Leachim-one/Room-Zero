import { TELEGRAM_COACHING_CONFIG } from '../config/telegramCoaching.config.js';
import { calendarDayDiff } from './csClock.service.js';

/**
 * Pure evaluator for the user's father's NORTH_STAR push-up standard:
 * 10 rounds x (100 reps within 60s + 60s ± 15s rest) = 1,000 push-ups (~19 mins).
 * Tracks PACE (X/100) and ENDURANCE (X/10) strictly separately.
 */
export function recordPushupPerformance(
  existingState = {},
  { reps = 0, seconds = 60, rounds = 1, restSec = 60, localDate = '' } = {},
  config = TELEGRAM_COACHING_CONFIG.NORTH_STAR,
  stagesConfig = TELEGRAM_COACHING_CONFIG.NORTH_STAR_STAGES
) {
  const cleanReps = Math.max(0, Math.floor(Number(reps) || 0));
  const cleanSec = Math.max(1, Number(seconds) || 60);
  const cleanRounds = Math.max(1, Math.floor(Number(rounds) || 1));
  const cleanRest = Number.isFinite(Number(restSec)) ? Number(restSec) : config.rest_between_rounds_s;

  const state = {
    paceBestReps: Math.max(0, Number(existingState?.paceBestReps) || 0),
    paceBestTimeSec: Number(existingState?.paceBestTimeSec) || config.round_time_limit_s,
    enduranceBestRounds: Math.max(0, Number(existingState?.enduranceBestRounds) || 0),
    unlockedEndurance: Boolean(existingState?.unlockedEndurance || (existingState?.paceBestReps || 0) >= config.reps_per_round),
    celebratedMilestones: Array.isArray(existingState?.celebratedMilestones)
      ? [...existingState.celebratedMilestones]
      : [],
    lastBenchmarkDate: String(existingState?.lastBenchmarkDate || ''),
    lastBenchmarkOfferedDate: String(existingState?.lastBenchmarkOfferedDate || ''),
    history: Array.isArray(existingState?.history) ? [...existingState.history] : [],
  };

  // 1. Update PACE (best push-ups completed within round_time_limit_s = 60s)
  if (cleanSec <= config.round_time_limit_s) {
    const cappedPace = Math.min(config.reps_per_round, cleanReps);
    if (
      cappedPace > state.paceBestReps ||
      (cappedPace === state.paceBestReps && cleanSec < state.paceBestTimeSec)
    ) {
      state.paceBestReps = cappedPace;
      state.paceBestTimeSec = cleanSec;
    }
  }

  if (state.paceBestReps >= config.reps_per_round) {
    state.unlockedEndurance = true;
  }

  // 2. Validate ENDURANCE rounds strictly:
  //    - Endurance only counts once PACE >= 100
  //    - Round must achieve >= 100 reps within <= 60s (99 reps does NOT count!)
  //    - Multi-round rest must fall within [rest_between_rounds_s - tolerance, rest_between_rounds_s + tolerance] (45..75s)
  const minRest = config.rest_between_rounds_s - config.rest_tolerance_s;
  const maxRest = config.rest_between_rounds_s + config.rest_tolerance_s;
  const restWithinTolerance = cleanRounds === 1 || (cleanRest >= minRest && cleanRest <= maxRest);
  const countedForEndurance =
    state.unlockedEndurance &&
    cleanReps >= config.reps_per_round &&
    cleanSec <= config.round_time_limit_s &&
    restWithinTolerance;

  let enduranceRejectionReason = '';
  if (!countedForEndurance && (cleanRounds > 1 || state.unlockedEndurance)) {
    if (!state.unlockedEndurance) {
      enduranceRejectionReason = `Endurance unlocks once PACE reaches ${config.reps_per_round}/${config.reps_per_round} in ${config.round_time_limit_s}s.`;
    } else if (cleanReps < config.reps_per_round) {
      enduranceRejectionReason = `Recorded ${cleanReps} reps (< ${config.reps_per_round} required per round) — counted toward volume, not Endurance.`;
    } else if (cleanSec > config.round_time_limit_s) {
      enduranceRejectionReason = `Set took ${cleanSec}s (> ${config.round_time_limit_s}s round cap) — does not count toward Endurance.`;
    } else if (!restWithinTolerance) {
      enduranceRejectionReason = `Rest between rounds (${cleanRest}s) was outside ${minRest}–${maxRest}s — does not count toward Endurance.`;
    }
  }

  if (countedForEndurance) {
    const cappedRounds = Math.min(config.rounds, cleanRounds);
    if (cappedRounds > state.enduranceBestRounds) {
      state.enduranceBestRounds = cappedRounds;
    }
  }

  // 3. Detect newly crossed milestones once each
  const celebratedSet = new Set(state.celebratedMilestones);
  const newMilestones = [];

  for (const target of stagesConfig.paceMilestones || []) {
    const key = `PACE_${target}`;
    if (state.paceBestReps >= target && !celebratedSet.has(key)) {
      celebratedSet.add(key);
      state.celebratedMilestones.push(key);
      newMilestones.push({
        key,
        kind: 'pace',
        target,
        label: target === config.reps_per_round
          ? `PACE 100/100 in <=60s UNLOCKED! Endurance phase (10 rounds) is now open.`
          : `PACE Milestone: ${target}/100 push-ups in <=60s`,
      });
    }
  }

  if (state.unlockedEndurance) {
    for (const target of stagesConfig.enduranceMilestones || []) {
      const key = `ENDURANCE_${target}`;
      if (state.enduranceBestRounds >= target && !celebratedSet.has(key)) {
        celebratedSet.add(key);
        state.celebratedMilestones.push(key);
        newMilestones.push({
          key,
          kind: 'endurance',
          target,
          label: target === config.rounds
            ? `NORTH STAR COMPLETE! 10/10 rounds x 100 push-ups in 60s (~60s rest) — ${config.total_reps} reps achieved!`
            : `ENDURANCE Milestone: ${target}/10 rounds at 100 reps/60s`,
        });
      }
    }
  }

  state.history.push({
    date: localDate || new Date().toISOString().slice(0, 10),
    reps: cleanReps,
    seconds: cleanSec,
    rounds: cleanRounds,
    restSec: cleanRest,
    countedForEndurance,
    createdAt: new Date(),
  });
  state.history = state.history.slice(-100);
  if (localDate) {
    state.lastBenchmarkDate = localDate;
  }

  const goalComplete = state.paceBestReps >= config.reps_per_round && state.enduranceBestRounds >= config.rounds;

  return {
    state,
    countedForEndurance,
    enduranceRejectionReason,
    newMilestones,
    goalComplete,
    summaryText: formatNorthStarSummary(state, config),
  };
}

export function formatNorthStarSummary(state = {}, config = TELEGRAM_COACHING_CONFIG.NORTH_STAR) {
  const pace = Math.min(config.reps_per_round, Math.max(0, Number(state?.paceBestReps) || 0));
  const endurance = Math.min(config.rounds, Math.max(0, Number(state?.enduranceBestRounds) || 0));
  const unlocked = Boolean(state?.unlockedEndurance || pace >= config.reps_per_round);
  const enduranceStr = unlocked ? `${endurance}/${config.rounds}` : `${endurance}/${config.rounds} (unlocks at PACE 100)`;
  return `NORTH_STAR: PACE ${pace}/${config.reps_per_round} · ENDURANCE ${enduranceStr}`;
}

export function shouldOfferBenchmark({
  northStarState = {},
  dayType = 'upper',
  isPaused = false,
  localDate = '',
  config = TELEGRAM_COACHING_CONFIG.NORTH_STAR_STAGES,
} = {}) {
  if (isPaused) return false;
  if (dayType !== 'upper') return false; // Only upper-body training days, never rest/lower days
  const lastRef = northStarState?.lastBenchmarkDate || northStarState?.lastBenchmarkOfferedDate || '';
  if (!lastRef) return true;
  if (!localDate) return false;
  const daysSince = calendarDayDiff(lastRef, localDate);
  return daysSince >= Number(config.benchmarkIntervalDays || 14);
}

export function pickLevelAppropriateDailyChallenge({
  dayPlan = null,
  bodyweightLevel = 1,
  northStarState = {},
  dayType = 'upper',
  isPaused = false,
} = {}) {
  if (isPaused || !dayType || dayType === 'rest' || dayPlan?.isRest) {
    return null;
  }

  const level = Math.max(1, Math.min(4, Number(bodyweightLevel) || 1));
  const pace = Number(northStarState?.paceBestReps) || 0;
  const unlockedEndurance = Boolean(northStarState?.unlockedEndurance || pace >= 100);
  const nextPaceStage = (TELEGRAM_COACHING_CONFIG.NORTH_STAR_STAGES.paceMilestones || []).find((m) => m > pace) || 100;

  // Match exercise progression safely to user's actual Body Forge level
  if (dayType === 'cardio_mobility') {
    return {
      title: 'Cardio + Clean Push-Up Greasing (Recovery-Safe)',
      targetText:
        level === 1
          ? '3 relaxed sets of 5–8 clean Wall Push-Ups (focus on full extension at top, zero failure) + 15 min light mobility/walk.'
          : '3 crisp speed sets of 10 Knee/Incline Push-Ups with 90s rest + brisk walk.',
      milestoneNote: formatNorthStarSummary(northStarState),
    };
  }

  if (dayType === 'lower_core' || dayType === 'active') {
    return {
      title: 'Posture & Straight-Line Core Armor Challenge',
      targetText:
        level === 1
          ? '3 x 25s rigid forearm plank holds (building the straight-line body standard required for your dad’s 100-rep sets) + today’s Body Forge lower-body work.'
          : '3 x 40s hollow-body / plank tension + crisp rep speed work after your main Body Forge session.',
      milestoneNote: formatNorthStarSummary(northStarState),
    };
  }

  if (!unlockedEndurance) {
    const challengeExercise =
      level === 1
        ? 'Wall or Incline Push-Ups'
        : level === 2
        ? 'Strict Knee / Standard Push-Ups'
        : 'Standard Military-Form Push-Ups';
    const repGoal = level === 1 ? Math.max(8, Math.min(20, Math.max(pace, 10) + 2)) : Math.min(40, Math.max(15, pace + 3));
    return {
      title: `North Star Pace Builder (Stage -> PACE ${nextPaceStage}/100)`,
      targetText:
        `After completing today’s Body Forge Upper session cleanly, run 1 timed 60s quality block of ${challengeExercise}: aim for ~${repGoal} clean full-ROM reps ("straight line, full arm lockout"). Log your set with /pb pushups <reps> 60.`,
      milestoneNote: formatNorthStarSummary(northStarState),
    };
  }

  const nextEndurance = (Number(northStarState?.enduranceBestRounds) || 0) + 1;
  return {
    title: `North Star Endurance Builder (Target Round ${Math.min(10, nextEndurance)}/10)`,
    targetText:
      `Hit ${Math.min(10, nextEndurance)} consecutive round(s) of 100 push-ups in <=60s with strictly 60s (+/- 15s) rest between rounds. Log with /pb pushups 100 58 ${Math.min(10, nextEndurance)} 60.`,
    milestoneNote: formatNorthStarSummary(northStarState),
  };
}
