import {
  CRUCIBLE_MODULE_DEFINITIONS,
  CRUCIBLE_PRESSURE_BANDS,
  CRUCIBLE_RECOVERY_RULES,
} from '../config/crucibleIndexConfig.js';
import { computeEffectiveDisabledFeatures } from '../config/featureRegistry.js';
import { getUserFeaturePreferences } from './featureToggleGuard.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import { addDaysToDateKey } from './calendarObservances.service.js';
import { TrackState } from '../models/TrackState.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsRevisionTask } from '../models/CsRevisionTask.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { WellbeingLog } from '../models/WellbeingLog.js';
import { ChessProfile } from '../models/ChessProfile.js';
import { CalendarEvent } from '../models/CalendarEvent.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { Attempt } from '../models/Attempt.js';

function clampPct(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function resolvePressureBand(score) {
  const s = clampPct(score);
  return (
    CRUCIBLE_PRESSURE_BANDS.find((b) => s >= b.min && s <= b.max) ||
    CRUCIBLE_PRESSURE_BANDS[1]
  );
}

/**
 * Pure deterministic formula test target:
 * - Excludes disabled modules via featureRegistry cascade
 * - Renormalizes active weights to 100%
 * - Applies recovery-aware guardrail when sleep < 7h, soreness high, or mood/energy low
 */
export function computeCrucibleIndexFromSignals({
  moduleScores = {},
  moduleSummaries = {},
  disabledFeatureIds = [],
  wellbeing = null,
  previousScore = null,
} = {}) {
  const effectiveDisabled = new Set(computeEffectiveDisabledFeatures(disabledFeatureIds));
  const activeDefs = CRUCIBLE_MODULE_DEFINITIONS.filter(
    (def) => !def.featureId || !effectiveDisabled.has(def.featureId)
  );

  const weightSum = activeDefs.reduce((acc, d) => acc + d.baseWeight, 0) || 1;
  let composite = 0;

  const breakdown = activeDefs.map((def) => {
    const rawScore = clampPct(moduleScores[def.key] ?? 20);
    const normalizedWeight = Number((def.baseWeight / weightSum).toFixed(4));
    const weightedPoints = Number((rawScore * normalizedWeight).toFixed(2));
    composite += weightedPoints;
    return {
      key: def.key,
      label: def.label,
      accentColor: def.accentColor,
      score: rawScore,
      baseWeightPct: Math.round(def.baseWeight * 100),
      normalizedWeightPct: Math.round(normalizedWeight * 100),
      contributionPts: Number(weightedPoints.toFixed(1)),
      summary: moduleSummaries[def.key] || def.description,
    };
  });

  const rawIndex = clampPct(composite);

  // Recovery guardrail evaluation
  let recoveryGuardrailActive = false;
  const recoveryReasons = [];
  if (wellbeing) {
    const sleepH = Number(wellbeing.sleepHours);
    const soreness = Number(wellbeing.sorenessLevel ?? wellbeing.soreness ?? 0);
    const moodStr = String(wellbeing.mood || '').toLowerCase();
    const energy = Number(wellbeing.energyLevel ?? 10);

    if (Number.isFinite(sleepH) && sleepH > 0 && sleepH < CRUCIBLE_RECOVERY_RULES.minHealthySleepHours) {
      recoveryGuardrailActive = true;
      recoveryReasons.push(`Logged ${sleepH}h sleep (< ${CRUCIBLE_RECOVERY_RULES.minHealthySleepHours}h floor)`);
    }
    if (Number.isFinite(soreness) && soreness >= CRUCIBLE_RECOVERY_RULES.highSorenessThreshold) {
      recoveryGuardrailActive = true;
      recoveryReasons.push(`High soreness/strain (${soreness}/10)`);
    }
    if (
      energy <= 3 ||
      CRUCIBLE_RECOVERY_RULES.lowMoodKeywords.some((kw) => moodStr.includes(kw))
    ) {
      recoveryGuardrailActive = true;
      recoveryReasons.push('Low mood or energy reported');
    }
  }

  const bandObj = resolvePressureBand(rawIndex);
  const deltaPts =
    Number.isFinite(Number(previousScore)) ? rawIndex - clampPct(previousScore) : 0;
  const trendDirection = deltaPts >= 4 ? 'up' : deltaPts <= -4 ? 'down' : 'steady';

  return {
    score: rawIndex,
    band: bandObj.key,
    bandLabel: bandObj.label,
    bandTone: recoveryGuardrailActive ? 'amber' : bandObj.tone,
    advice: recoveryGuardrailActive
      ? CRUCIBLE_RECOVERY_RULES.guardrailAdvice
      : bandObj.advice,
    recoveryGuardrailActive,
    recoveryReasons,
    neverAdviseMorePressure: recoveryGuardrailActive,
    trend: {
      direction: trendDirection,
      deltaPts,
    },
    activeModulesCount: breakdown.length,
    breakdown,
  };
}

/**
 * Computes full live Crucible Pressure Index + Today's assembled cross-module plan for a trainee.
 */
export async function computeCrucibleIndexForUser(userId, user = null) {
  const tz = sanitizeTimezone(user?.timezone || 'Africa/Lagos');
  const nowObj = getAuthoritativeNow(tz);
  const todayKey = nowObj.localDate;
  const sevenDaysAgoDate = new Date(nowObj.epochMs - 7 * 86400000);
  const fourteenDaysAgoDate = new Date(nowObj.epochMs - 14 * 86400000);
  const threeDaysAheadKey = addDaysToDateKey(todayKey, 3);

  const [
    featurePrefs,
    trackStates,
    stages,
    pendingRevisions,
    recentCsSessions,
    recentWorkouts,
    bfProgram,
    latestWellbeing,
    chessProfile,
    upcomingEvents,
    recentEvents,
    priorEvents,
    recentAttempts,
  ] = await Promise.all([
    getUserFeaturePreferences(userId),
    TrackState.find({ userId }).lean(),
    CsStageProgress.find({ userId }).sort({ order: 1 }).lean(),
    CsRevisionTask.countDocuments({ userId, status: { $ne: 'completed' } }),
    CsStudySession.find({ userId, startedAt: { $gte: sevenDaysAgoDate } }).lean(),
    WorkoutSession.find({ userId, status: 'completed', completedAt: { $gte: sevenDaysAgoDate } }).lean(),
    BodyweightProgram.findOne({ userId, isActive: true }).sort({ generatedAt: -1 }).lean(),
    WellbeingLog.findOne({ userId }).sort({ createdAt: -1 }).lean(),
    ChessProfile.findOne({ userId }).lean(),
    CalendarEvent.find({
      userId,
      completed: { $ne: true },
      date: { $gte: todayKey, $lte: threeDaysAheadKey },
    }).lean(),
    ProgressEvent.find({ userId, createdAt: { $gte: sevenDaysAgoDate } }).lean(),
    ProgressEvent.countDocuments({
      userId,
      createdAt: { $gte: fourteenDaysAgoDate, $lt: sevenDaysAgoDate },
    }),
    Attempt.find({ userId, createdAt: { $gte: sevenDaysAgoDate } }).limit(80).lean(),
  ]);

  // 1. CS score
  const activeStage =
    stages.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
    stages[0];
  const csMinutes7d = recentCsSessions.reduce((sum, s) => sum + (Number(s.durationSec || 0) / 60), 0);
  const overdueStages = stages.filter((s) => s.status === 'revision' || (s.failedAttempts || 0) > 0).length;
  const csLoad = clampPct(
    25 +
      Math.min(35, csMinutes7d / 12) +
      Math.min(20, pendingRevisions * 8 + overdueStages * 10) +
      (activeStage?.status === 'testing' || activeStage?.status === 'ready_for_test' ? 12 : 0)
  );

  // 2. Drills score
  const drillTracks = trackStates.filter((t) =>
    ['maths', 'working_memory', 'logic', 'processing_speed'].includes(t.track)
  );
  const avgDrillScale = drillTracks.length
    ? drillTracks.reduce((s, t) => s + Number(t.timeScale || 1), 0) / drillTracks.length
    : 1;
  const drillAttempts7d = recentAttempts.filter((a) =>
    ['maths', 'working_memory', 'logic', 'processing_speed'].includes(a.track)
  );
  const drillAccuracy = drillAttempts7d.length
    ? (drillAttempts7d.filter((a) => a.correct).length / drillAttempts7d.length) * 100
    : 75;
  const drillLoad = clampPct(
    Math.min(55, avgDrillScale * 35) + Math.min(25, drillAttempts7d.length * 1.5) + (drillAccuracy < 60 ? 15 : 5)
  );

  // 3. Languages score
  const langTracks = trackStates.filter((t) =>
    ['french_spelling', 'english_spelling', 'french_writing'].includes(t.track)
  );
  const avgLangScale = langTracks.length
    ? langTracks.reduce((s, t) => s + Number(t.timeScale || 1), 0) / langTracks.length
    : 1;
  const langAttempts7d = recentAttempts.filter((a) =>
    ['french_spelling', 'english_spelling', 'french_writing', 'igbo_drill'].includes(a.track)
  );
  const langLoad = clampPct(
    Math.min(55, avgLangScale * 35) + Math.min(30, langAttempts7d.length * 2)
  );

  // 4. Body Forge score
  const bfScore = clampPct(
    Math.min(55, recentWorkouts.length * 14) + (bfProgram ? 20 : 10) + ((latestWellbeing?.sorenessLevel || 0) >= 6 ? 15 : 5)
  );

  // 5. Chess Lab score
  const chessEvents7d = recentEvents.filter((e) => e.module === 'chess').length;
  const chessLoad = clampPct(
    Math.min(45, chessEvents7d * 9) + Math.min(35, Math.max(0, ((chessProfile?.rating || 400) - 350) / 15))
  );

  // 6. Calendar 72h score
  const calLoad = clampPct(15 + Math.min(75, upcomingEvents.length * 20));

  // Estimate previous week baseline index cleanly from activity delta
  const prevActivityRatio = recentEvents.length > 0 ? priorEvents / Math.max(1, recentEvents.length) : 1;
  const estimatedPriorScore = clampPct(
    ((csLoad + drillLoad + langLoad + bfScore) / 4) * Math.min(1.25, Math.max(0.7, prevActivityRatio))
  );

  const index = computeCrucibleIndexFromSignals({
    moduleScores: {
      cs: csLoad,
      drills: drillLoad,
      languages: langLoad,
      bodyweight: bfScore,
      chess: chessLoad,
      calendar: calLoad,
    },
    moduleSummaries: {
      cs: `${activeStage ? `Stage ${activeStage.order}` : 'Stage 1'} · ${Math.round(csMinutes7d)}m studied (7d) · ${pendingRevisions} revisions`,
      drills: `Avg pressure ${Math.round(avgDrillScale * 100)}% · ${drillAttempts7d.length} drills (7d)`,
      languages: `Avg pressure ${Math.round(avgLangScale * 100)}% · ${langAttempts7d.length} reps (7d)`,
      bodyweight: `${recentWorkouts.length} workouts in 7d${latestWellbeing?.sleepHours ? ` · ${latestWellbeing.sleepHours}h sleep` : ''}`,
      chess: `${chessProfile?.rating || 400} Elo · ${chessEvents7d} chess sessions (7d)`,
      calendar: `${upcomingEvents.length} commitment(s) in next 72h`,
    },
    disabledFeatureIds: featurePrefs.disabledFeatureIds || [],
    wellbeing: latestWellbeing,
    previousScore: estimatedPriorScore,
  });

  // Assemble today's cross-module plan cleanly respecting toggles
  const effectiveDisabled = new Set(featurePrefs.effectiveDisabledFeatureIds || []);
  const todayPlan = [
    {
      moduleKey: 'cs',
      label: 'CS Track',
      title: `Stage ${activeStage?.order || 1}: ${activeStage?.title || 'JavaScript Basics I'}`,
      detail: index.recoveryGuardrailActive
        ? 'Keep study block light (35m max) — recovery guardrail active.'
        : `Complete 1 focused ${Number(activeStage?.order || 1) <= 4 ? '45m' : '60m'} block and tiny verification exercises.`,
      route: '/cs',
    },
  ];

  if (!effectiveDisabled.has('drills')) {
    todayPlan.push({
      moduleKey: 'drills',
      label: 'Cognitive Drills',
      title: `Baseline Drill Set (${Math.round(avgDrillScale * 100)}% pressure)`,
      detail: '1 short accuracy-focused mental sprint without speeding blindly.',
      route: '/drills',
    });
  }

  if (!effectiveDisabled.has('languages')) {
    todayPlan.push({
      moduleKey: 'languages',
      label: 'Languages',
      title: 'French / English / Igbo Practice',
      detail: 'Complete 1 short SRS review or daily 3-word narration.',
      route: '/languages',
    });
  }

  if (!effectiveDisabled.has('bodyweight')) {
    const todayIdx = new Date(nowObj.epochMs).getDay();
    const dayPlan = bfProgram?.schedule?.find((d) => d.dayIndex === todayIdx);
    todayPlan.push({
      moduleKey: 'bodyweight',
      label: 'Body Forge',
      title: dayPlan?.isRest ? 'Active Recovery / Mobility Day' : dayPlan?.focus || 'Scheduled Training Session',
      detail: index.recoveryGuardrailActive
        ? 'Swap heavy sets for gentle mobility or rest until sleep >= 7h.'
        : dayPlan?.isRest
        ? 'Protect connective tissue and mobility.'
        : 'Execute clean form — stop immediately if any sharp pain occurs.',
      route: '/bodyweight',
    });
  }

  if (!effectiveDisabled.has('chess')) {
    todayPlan.push({
      moduleKey: 'chess',
      label: 'Chess Lab',
      title: `Tactics / Learn (${chessProfile?.rating || 400} Elo)`,
      detail: 'Solve 3–5 unhurried puzzles or 1 structured Learn challenge.',
      route: '/chess',
    });
  }

  return {
    now: nowObj,
    index,
    todayPlan,
    upcomingCalendarCount: upcomingEvents.length,
    upcomingEvents: upcomingEvents.slice(0, 5),
  };
}
