import { z } from 'zod';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { BodyweightState } from '../models/BodyweightState.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { PHYSIQUE_ARCHETYPES, PHYSIQUE_SAFETY_FLOOR } from '../config/physiqueArchetypes.js';
import { callGroqJson } from './groqService.js';
import { sendModuleTelegramNotification } from './telegramComposer.service.js';

const HYPERTROPHY_GROUPS = [
  'shoulders',
  'chest',
  'back',
  'triceps',
  'biceps',
  'abs',
  'legs',
  'glutes',
];

const trainerNarrativeSchema = z.object({
  headline: z.string().min(6).max(160),
  coachingMessage: z.string().min(30).max(1200),
  actionItems: z.array(z.string().min(4).max(200)).min(2).max(4),
});

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

/**
 * Detects exercises that have been performed >= 3 times across recent completed sessions
 * without any increase in best completed reps or hold seconds.
 */
export function detectExerciseStalls(recentSessions = []) {
  if (!Array.isArray(recentSessions) || recentSessions.length < 3) return [];

  const chronological = [...recentSessions].sort((a, b) => {
    const tA = new Date(a.completedAt || a.date || 0).getTime();
    const tB = new Date(b.completedAt || b.date || 0).getTime();
    return tA - tB;
  });

  const historyByEx = new Map();
  for (const sess of chronological) {
    for (const ex of sess.exercises || []) {
      if (!ex?.exerciseKey || ex.skipped) continue;
      const completedSets = (ex.sets || []).filter((s) => s.completed !== false);
      if (completedSets.length === 0) continue;

      const bestScore = completedSets.reduce((max, s) => {
        const val = ex.isIsometric ? Number(s.actualHoldSec) || 0 : Number(s.actualReps) || 0;
        return Math.max(max, val);
      }, 0);

      if (bestScore <= 0) continue;
      if (!historyByEx.has(ex.exerciseKey)) {
        historyByEx.set(ex.exerciseKey, {
          exerciseKey: ex.exerciseKey,
          name: ex.name || ex.exerciseKey,
          muscleGroup: ex.muscleGroup || sess.muscleGroup || 'chest',
          isIsometric: Boolean(ex.isIsometric),
          entries: [],
        });
      }
      historyByEx.get(ex.exerciseKey).entries.push({
        date: sess.date,
        bestScore,
      });
    }
  }

  const stalls = [];
  for (const item of historyByEx.values()) {
    if (item.entries.length < 3) continue;
    const last3 = item.entries.slice(-3);
    const firstVal = last3[0].bestScore;
    const maxLater = Math.max(last3[1].bestScore, last3[2].bestScore);
    if (maxLater <= firstVal) {
      stalls.push({
        exerciseKey: item.exerciseKey,
        name: item.name,
        muscleGroup: item.muscleGroup,
        exposuresStalled: last3.length,
        plateauValue: `${firstVal} ${item.isIsometric ? 'sec' : 'reps'}`,
        prescriptionLever: item.isIsometric
          ? 'Switch to 3-1-1-1 paused entry + add 1 cluster set at 80% hold time'
          : 'Apply 3-1-2-0 hypertrophy tempo (1s bottom pause) + add +1 back-off set at RIR 2',
      });
    }
  }

  return stalls;
}

/**
 * Computes deterministic proportion ratios, active milestone, healthy leanness floor,
 * stall alerts, and ranked muscle-group priority scores for the trainee.
 */
export function computePhysiqueGapAnalysis({
  profile = {},
  muscleCoverage = {},
  states = [],
  recentSessions = [],
} = {}) {
  const archetypeKey =
    profile?.physiqueArchetype && PHYSIQUE_ARCHETYPES[profile.physiqueArchetype]
      ? profile.physiqueArchetype
      : 'lean_athletic';
  const archetype = PHYSIQUE_ARCHETYPES[archetypeKey];

  const heightCm = Number(profile?.height) || 175;
  const weightKg = Number(profile?.weight) || 72;
  const heightM = heightCm / 100;
  const currentBmi = round2(weightKg / (heightM * heightM));

  const m = profile?.measurements || {};
  const waistCm = Number(m.waistCm) > 0 ? Number(m.waistCm) : null;
  const chestCm = Number(m.chestCm) > 0 ? Number(m.chestCm) : null;
  const shouldersCm = Number(m.shouldersCm) > 0 ? Number(m.shouldersCm) : null;
  const upperArmCm = Number(m.upperArmCm) > 0 ? Number(m.upperArmCm) : null;
  const thighCm = Number(m.thighCm) > 0 ? Number(m.thighCm) : null;

  const hasMeasurements = Boolean(waistCm && (shouldersCm || chestCm || upperArmCm || thighCm));

  const currentRatios = {
    shouldersToWaist: waistCm && shouldersCm ? round2(shouldersCm / waistCm) : null,
    chestToWaist: waistCm && chestCm ? round2(chestCm / waistCm) : null,
    armToWaist: waistCm && upperArmCm ? round2(upperArmCm / waistCm) : null,
    thighToWaist: waistCm && thighCm ? round2(thighCm / waistCm) : null,
    waistToHeight: waistCm && heightCm ? round2(waistCm / heightCm) : null,
  };

  const isBelowHealthyFloor =
    currentBmi < PHYSIQUE_SAFETY_FLOOR.MIN_HEALTHY_BMI ||
    (currentRatios.waistToHeight !== null &&
      currentRatios.waistToHeight < PHYSIQUE_SAFETY_FLOOR.MIN_WAIST_TO_HEIGHT_RATIO);

  const safetyWarning = isBelowHealthyFloor ? PHYSIQUE_SAFETY_FLOOR.HEALTH_FLOOR_WARNING : null;

  // Determine active milestone (1 -> 2 -> 3)
  let activeMilestoneIdx = 0;
  if (hasMeasurements) {
    const m1 = archetype.milestones[0].targetRatios;
    const m2 = archetype.milestones[1].targetRatios;
    const meetsM1 =
      (currentRatios.shouldersToWaist || 0) >= m1.shouldersToWaist &&
      (currentRatios.chestToWaist || 0) >= m1.chestToWaist;
    const meetsM2 =
      (currentRatios.shouldersToWaist || 0) >= m2.shouldersToWaist &&
      (currentRatios.chestToWaist || 0) >= m2.chestToWaist &&
      (currentRatios.armToWaist || 0) >= m2.armToWaist;
    if (meetsM2) activeMilestoneIdx = 2;
    else if (meetsM1) activeMilestoneIdx = 1;
  }

  const activeMilestone = archetype.milestones[activeMilestoneIdx];
  const targetRatios = activeMilestone.targetRatios;

  const focusRaw = Array.isArray(profile?.focusAreas) ? profile.focusAreas : [];
  const focusSet = new Set(focusRaw);
  if (focusSet.has('arms')) {
    focusSet.add('biceps');
    focusSet.add('triceps');
  }

  const stateLevelByMuscle = {};
  for (const s of states || []) {
    if (s?.muscleGroup) stateLevelByMuscle[s.muscleGroup] = s.level || 1;
  }

  const stallAlerts = detectExerciseStalls(recentSessions);
  const stalledMuscles = new Set(stallAlerts.map((st) => st.muscleGroup));

  const priorityMuscles = HYPERTROPHY_GROUPS.map((muscle) => {
    const weight = archetype.musclePriorityWeights[muscle] || 1.0;
    let gapPct = 0;
    let ratioLabel = '';

    if (muscle === 'shoulders' || muscle === 'back') {
      if (currentRatios.shouldersToWaist && targetRatios.shouldersToWaist) {
        gapPct = Math.max(
          0,
          round2(((targetRatios.shouldersToWaist - currentRatios.shouldersToWaist) / targetRatios.shouldersToWaist) * 100)
        );
        ratioLabel = `Shoulders:Waist ${currentRatios.shouldersToWaist} → ${targetRatios.shouldersToWaist}`;
      } else {
        gapPct = muscle === 'shoulders' ? 14 : 12;
        ratioLabel = `Target Shoulders:Waist ${targetRatios.shouldersToWaist} (V-taper width)`;
      }
    } else if (muscle === 'chest') {
      if (currentRatios.chestToWaist && targetRatios.chestToWaist) {
        gapPct = Math.max(
          0,
          round2(((targetRatios.chestToWaist - currentRatios.chestToWaist) / targetRatios.chestToWaist) * 100)
        );
        ratioLabel = `Chest:Waist ${currentRatios.chestToWaist} → ${targetRatios.chestToWaist}`;
      } else {
        gapPct = 12;
        ratioLabel = `Target Chest:Waist ${targetRatios.chestToWaist} (Upper-chest definition)`;
      }
    } else if (muscle === 'triceps' || muscle === 'biceps') {
      if (currentRatios.armToWaist && targetRatios.armToWaist) {
        gapPct = Math.max(
          0,
          round2(((targetRatios.armToWaist - currentRatios.armToWaist) / targetRatios.armToWaist) * 100)
        );
        ratioLabel = `Arm:Waist ${currentRatios.armToWaist} → ${targetRatios.armToWaist}`;
      } else {
        gapPct = 13;
        ratioLabel = `Target Arm:Waist ${targetRatios.armToWaist} (Defined arm symmetry)`;
      }
    } else if (muscle === 'legs' || muscle === 'glutes') {
      if (currentRatios.thighToWaist && targetRatios.thighToWaist) {
        gapPct = Math.max(
          0,
          round2(((targetRatios.thighToWaist - currentRatios.thighToWaist) / targetRatios.thighToWaist) * 100)
        );
        ratioLabel = `Thigh:Waist ${currentRatios.thighToWaist} → ${targetRatios.thighToWaist}`;
      } else {
        gapPct = 8;
        ratioLabel = `Target Thigh:Waist ${targetRatios.thighToWaist} (Athletic lower frame)`;
      }
    } else {
      gapPct = 11;
      ratioLabel = 'Core hollow-body & abdominal definition';
    }

    const currentSets = Number(muscleCoverage?.[muscle]?.sets ?? 0);
    const deficitBonus = currentSets > 0 ? Math.max(0, 8 - currentSets) * 2.5 : 0;
    const focusBonus = focusSet.has(muscle) ? 10 : 0;
    const stallBonus = stalledMuscles.has(muscle) ? 8 : 0;

    const priorityScore = Math.round(weight * 40 + gapPct * 1.6 + deficitBonus + focusBonus + stallBonus);

    return {
      muscle,
      priorityScore,
      archetypeWeight: weight,
      gapPct,
      ratioLabel,
      currentSets,
      recommendedSetsRange: weight >= 1.2 ? '8–14 sets/wk (≥2x/wk)' : '6–10 sets/wk (≥2x/wk)',
      isStalled: stalledMuscles.has(muscle),
      level: stateLevelByMuscle[muscle] || 1,
    };
  }).sort((a, b) => b.priorityScore - a.priorityScore);

  const topPriorityGroups = priorityMuscles.slice(0, 4).map((p) => p.muscle);

  const nextFocusSummary =
    `System Trainer Focus (${archetype.name} • ${activeMilestone.title}): ` +
    `Prioritizing ${topPriorityGroups.map((m) => m.toUpperCase()).join(', ')} across >=2x/week full-body hybrid sessions ` +
    `with RIR 1-2 progressive overload and 3-1-2-0 control.`;

  return {
    archetypeKey,
    archetypeName: archetype.name,
    tagline: archetype.tagline,
    description: archetype.description,
    activeMilestone,
    milestones: archetype.milestones,
    measurements: {
      waistCm,
      chestCm,
      shouldersCm,
      upperArmCm,
      thighCm,
      updatedAt: m.updatedAt || null,
    },
    hasMeasurements,
    currentBmi,
    ratios: {
      current: currentRatios,
      target: targetRatios,
    },
    isBelowHealthyFloor,
    safetyWarning,
    geneticDisclaimer: PHYSIQUE_SAFETY_FLOOR.GENETIC_DISCLAIMER,
    noBfRule: PHYSIQUE_SAFETY_FLOOR.NO_BF_ESTIMATE_RULE,
    priorityMuscles,
    topPriorityGroups,
    stallAlerts,
    nextFocusSummary,
  };
}

/**
 * Generates a human-style trainer coaching brief (Groq narrative + deterministic numbers)
 * and optionally sends it to the user's linked Telegram under [Body Forge].
 */
export async function generateTrainerCoachingBrief({
  userId,
  sendTelegram = false,
  fetchImpl = fetch,
  tokenOverride = null,
  skipRatePace = false,
  llmImpl = null,
} = {}) {
  const [profile, program, states, recentSessions] = await Promise.all([
    BodyForgeProfile.findOne({ userId }).lean(),
    BodyweightProgram.findOne({ userId, isActive: true }).sort({ generatedAt: -1 }).lean(),
    BodyweightState.find({ userId }).lean(),
    WorkoutSession.find({ userId, status: 'completed' })
      .sort({ completedAt: -1, date: -1 })
      .limit(20)
      .lean(),
  ]);

  const assessment = computePhysiqueGapAnalysis({
    profile: profile || {},
    muscleCoverage: program?.muscleCoverage || {},
    states,
    recentSessions,
  });

  const top3 = assessment.priorityMuscles.slice(0, 3);
  const deterministicNarrative = {
    headline: `${assessment.archetypeName} — ${assessment.activeMilestone.title}`,
    coachingMessage:
      `Your program automatically targets every major muscle group at least twice per week so growth is driven by recovery and mechanical tension rather than single-day bro-splits. ` +
      `Right now your top hypertrophy priorities are ${top3.map((p) => `${p.muscle} (${p.ratioLabel})`).join(', ')}. ` +
      (assessment.isBelowHealthyFloor
        ? `${assessment.safetyWarning} `
        : `Keep working sets within 1–2 reps in reserve (RIR), control the 3-second eccentric lowering phase, and honor Sunday recovery.`),
    actionItems: [
      `Hit ${top3[0]?.muscle || 'shoulders'} & ${top3[1]?.muscle || 'triceps'} across 2–3 weekly exposures with full range of motion.`,
      assessment.hasMeasurements
        ? `Re-check circumference measurements once per month under consistent morning hydration.`
        : `Log your baseline waist, shoulder, chest, and arm measurements in Body & Me -> Profile & Goals so ratio targets track automatically.`,
      assessment.stallAlerts.length > 0
        ? `Stall breaker on ${assessment.stallAlerts[0].name}: ${assessment.stallAlerts[0].prescriptionLever}.`
        : `Cap weekly volume increases at <= 10% and never train through sharp joint pain.`,
    ],
  };

  let narrative = deterministicNarrative;
  try {
    const sysPrompt =
      `You are the Room Zero Body Forge Personal Trainer.\n` +
      `Write a warm, human, evidence-based hypertrophy coaching brief grounded strictly in the provided JSON facts.\n` +
      `Rules: Never invent numbers, never estimate body fat percentage (%), never compare the user to other people's bodies, and never shame.\n` +
      `Return ONLY strict JSON: {"headline":"...","coachingMessage":"...","actionItems":["...","..."]}`;
    const userPrompt = JSON.stringify({
      archetype: assessment.archetypeName,
      milestone: assessment.activeMilestone.title,
      topPriorityMuscles: top3,
      ratios: assessment.ratios,
      isBelowHealthyFloor: assessment.isBelowHealthyFloor,
      stalls: assessment.stallAlerts.slice(0, 2),
      completedRecentSessions: recentSessions.length,
    });

    const raw = llmImpl
      ? await llmImpl({ systemPrompt: sysPrompt, userPrompt })
      : await callGroqJson({
          feature: 'general_json',
          systemPrompt: sysPrompt,
          userPrompt,
          temperature: 0.35,
          maxTokens: 450,
          timeoutMs: 6500,
        });
    const parsed = trainerNarrativeSchema.safeParse(raw);
    if (parsed.success) {
      narrative = parsed.data;
    }
  } catch {
    // Use deterministicNarrative fallback
  }

  let telegramResult = null;
  if (sendTelegram) {
    const tgText =
      `${narrative.headline}\n\n` +
      `${narrative.coachingMessage}\n\n` +
      `Trainer Action Plan:\n` +
      narrative.actionItems.map((item, i) => `${i + 1}. ${item}`).join('\n');

    telegramResult = await sendModuleTelegramNotification({
      userId,
      source: 'body_forge',
      title: 'Personal Trainer Physique & Hypertrophy Brief',
      text: tgText,
      deepLinkPath: '/bodyweight/weekly',
      bypassQuietHours: true,
      bypassCap: true,
      fetchImpl,
      tokenOverride,
      skipRatePace,
    });
  }

  return {
    assessment,
    narrative,
    telegramResult,
  };
}
