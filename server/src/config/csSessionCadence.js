/**
 * Config-driven adaptive session cadence & recovery rest rules (M5).
 * Replaces the fixed 25m ceiling with stage-appropriate Learning and longer Building blocks,
 * scaled by completion history and sleep recovery guardrails.
 */
export const CS_SESSION_CADENCE_TIERS = Object.freeze({
  foundation: {
    key: 'foundation',
    label: 'Stage 1–3 Foundation',
    stageOrderRange: [1, 3],
    learnMin: 35,
    buildMin: 60, // Concepts are crisp; spend longer building tiny exercises & small apps
    buildRange: [60, 75],
  },
  intermediate: {
    key: 'intermediate',
    label: 'Stage 4–7 Core Web & DOM',
    stageOrderRange: [4, 7],
    learnMin: 45,
    buildMin: 90,
    buildRange: [75, 105],
  },
  advanced: {
    key: 'advanced',
    label: 'Stage 8+ Full-Stack & Cloud',
    stageOrderRange: [8, 99],
    learnMin: 50,
    buildMin: 110, // Deep 90-120 min build blocks
    buildRange: [90, 120],
  },
});

export function getTierCadenceForStageOrder(stageOrder = 1) {
  const ord = Number(stageOrder) || 1;
  if (ord >= 8) return CS_SESSION_CADENCE_TIERS.advanced;
  if (ord >= 4) return CS_SESSION_CADENCE_TIERS.intermediate;
  return CS_SESSION_CADENCE_TIERS.foundation;
}

export function computeAdaptiveSessionRecommendation({
  stageOrder = 1,
  completionRatePct = 100,
  avgAbandonedMin = 0,
  recentSleepHours = 7.5,
  dailyAvailableHours = 3,
} = {}) {
  const tier = getTierCadenceForStageOrder(stageOrder);
  let learnMin = tier.learnMin;
  let buildMin = tier.buildMin;
  let adaptationNote = `${tier.label}: ${learnMin}m focused concept study paired with ${buildMin}m hands-on building.`;

  if (recentSleepHours > 0 && recentSleepHours < 6.5) {
    learnMin = Math.min(learnMin, 30);
    buildMin = Math.min(buildMin, 50);
    adaptationNote = `Sleep recovery protection (${recentSleepHours}h sleep): shortened blocks to ${learnMin}m learn / ${buildMin}m build.`;
  } else if (completionRatePct < 65 && avgAbandonedMin > 0 && avgAbandonedMin < buildMin) {
    learnMin = Math.max(25, Math.min(learnMin, avgAbandonedMin));
    buildMin = Math.max(45, Math.min(buildMin, Math.round(avgAbandonedMin * 1.4 / 5) * 5));
    adaptationNote = `Calibrated to your recent drop-off window (~${avgAbandonedMin}m) so blocks finish cleanly before fatigue.`;
  } else if (dailyAvailableHours >= 5 && completionRatePct >= 85) {
    buildMin = Math.min(120, buildMin + 15);
    adaptationNote = `High consistency (${completionRatePct}%) & ${dailyAvailableHours}h window: extended building block to ${buildMin}m.`;
  }

  return {
    tierKey: tier.key,
    learnMin,
    buildMin,
    adaptationNote,
  };
}

/**
 * Proposes an intentional off-screen recovery rest after a completed study or build block.
 */
export function computePostBlockRestProposal({
  completedDurationSec = 1800,
  blockType = 'learning',
  consecutiveBlocksToday = 1,
  sleepHours = 7.5,
} = {}) {
  const workedMin = Math.max(1, Math.round(Number(completedDurationSec || 0) / 60));

  if (workedMin < 5) {
    return {
      restType: 'micro',
      recommendedRestMin: 2,
      activitySuggestion: 'Stretch shoulders, take 5 deep breaths, and hydrate before starting your main block.',
      shouldSuggestTimer: false,
    };
  }

  if (consecutiveBlocksToday >= 2 || workedMin >= 75 || (sleepHours > 0 && sleepHours < 6.5)) {
    const restMin = workedMin >= 90 || consecutiveBlocksToday >= 3 ? 30 : 20;
    return {
      restType: 'deep_recovery',
      recommendedRestMin: restMin,
      activitySuggestion:
        'Step completely away from screens: walk outdoors or stretch, drink water, eat a proper meal if due, and let your nervous system reset before the next block.',
      shouldSuggestTimer: true,
    };
  }

  const shortMin = workedMin >= 45 || blockType === 'building' ? 15 : 10;
  return {
    restType: 'short_reset',
    recommendedRestMin: shortMin,
    activitySuggestion:
      'Rest your eyes from the monitor (20-20-20 rule), walk around the room, hydrate, and do light shoulder/hip mobility before jumping back in.',
    shouldSuggestTimer: true,
  };
}
