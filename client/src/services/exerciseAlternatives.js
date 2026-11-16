import { EXERCISE_REGISTRY } from '../config/exerciseRegistry.js';

export const ADAPTIVE_SWAP_REASONS = Object.freeze([
  { id: 'too_noisy', label: 'Too noisy' },
  { id: 'no_space', label: 'No space' },
  { id: 'missing_equipment', label: 'Missing equipment' },
  { id: 'short_on_time', label: 'Short on time' },
  { id: 'too_tired', label: 'Too tired' },
]);

const DIFFICULTY_RANK = { beginner: 1, novice: 2, intermediate: 3, advanced: 4, elite: 5 };

function parseTimeToMinutes(hhmm = '22:00') {
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return (h * 60 + m) % 1440;
}

/**
 * Checks whether local clock time falls within configured quiet hours (supports overnight ranges e.g. 22:00–07:00).
 */
export function isWithinQuietHours(
  nowDate = new Date(),
  quietHours = { enabled: true, start: '22:00', end: '07:00' }
) {
  if (!quietHours || quietHours.enabled === false) return false;
  const startMin = parseTimeToMinutes(quietHours.start || '22:00');
  const endMin = parseTimeToMinutes(quietHours.end || '07:00');
  const curMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  return curMin >= startMin || curMin < endMin;
}

function satisfiesEquipment(exEquip = ['none'], context = {}, sourceEquip = []) {
  const normalized = Array.isArray(exEquip) && exEquip.length > 0 ? exEquip : ['none'];
  if (context.reason === 'missing_equipment' && (!context.availableEquipment || context.availableEquipment === 'all')) {
    const forbidden = new Set((sourceEquip || []).filter((eq) => eq !== 'none'));
    if (forbidden.size > 0 && normalized.some((eq) => forbidden.has(eq))) {
      return false;
    }
    return normalized.every((eq) => eq === 'none');
  }
  const avail = context.availableEquipment;
  if (!avail || avail === 'all') return true;
  if (avail === 'none') return normalized.every((eq) => eq === 'none');
  const allowedSet = new Set(Array.isArray(avail) ? [...avail, 'none'] : [avail, 'none']);
  if (avail === 'chair_table') {
    ['chair', 'bench', 'table', 'step'].forEach((item) => allowedSet.add(item));
  } else if (avail === 'door_towel') {
    ['door', 'towel'].forEach((item) => allowedSet.add(item));
  }
  return normalized.every((eq) => allowedSet.has(eq));
}

function buildOneLineWhy(candidate, source, overlapMuscles, context) {
  const muscleNames = overlapMuscles.map((m) => m.replace(/_/g, ' ')).join(' & ');
  const badges = [];
  if (context.quietMode || context.reason === 'too_noisy') {
    badges.push('100% silent with low/no floor impact');
  }
  if (context.spaceAvailable === 'compact' || context.reason === 'no_space') {
    badges.push('fits compact space');
  }
  if (context.reason === 'missing_equipment' || context.availableEquipment === 'none') {
    badges.push('requires zero equipment');
  }
  if (context.reason === 'too_tired') {
    badges.push(`manageable ${candidate.difficulty} intensity`);
  }
  if (context.reason === 'short_on_time') {
    badges.push(`quick ${candidate.durationEstimate?.label || '2 min'} set`);
  }
  const suffix = badges.length > 0 ? badges.join(' and ') : `matches ${candidate.movementPattern.replace(/_/g, ' ')} mechanics`;
  return `Targets ${muscleNames} like ${source.name}, and ${suffix}.`;
}

/**
 * Constraint-aware deterministic ranking for adaptive alternatives using TG3 metadata.
 */
export function findAdaptiveAlternatives(exerciseKey, context = {}, registry = EXERCISE_REGISTRY) {
  const source = registry[exerciseKey];
  if (!source) {
    return {
      alternatives: [],
      honestEmptyReason: 'Unknown exercise key — select a variation or skip without penalty.',
      fallbackAction: 'regression_or_skip',
    };
  }

  const sourcePrimary = new Set(source.muscles?.primary || []);
  const sourceDiff = DIFFICULTY_RANK[source.difficulty] || 3;
  const requireSilent = Boolean(context.quietMode || context.reason === 'too_noisy');
  const requireCompact = Boolean(context.spaceAvailable === 'compact' || context.reason === 'no_space');
  const maxSeconds = context.maxDurationMin ? Number(context.maxDurationMin) * 60 : null;

  const scored = [];
  for (const cand of Object.values(registry)) {
    if (cand.key === exerciseKey) continue;

    // 1. Primary muscle overlap (>= 1 shared primary muscle)
    const candPrimary = cand.muscles?.primary || [];
    const overlapMuscles = candPrimary.filter((m) => sourcePrimary.has(m));
    if (overlapMuscles.length === 0) continue;

    // 2. Hard constraints
    if (requireSilent) {
      if (cand.noiseLevel !== 'silent') continue;
      if (cand.impact !== 'none' && cand.impact !== 'low') continue;
    }
    if (requireCompact && cand.spaceNeeded !== 'compact') {
      continue;
    }
    if (!satisfiesEquipment(cand.equipment, context, source.equipment)) {
      continue;
    }
    const candDiff = DIFFICULTY_RANK[cand.difficulty] || 3;
    if (context.reason === 'too_tired') {
      if (candDiff > sourceDiff || cand.impact === 'high') continue;
    }
    if (maxSeconds && cand.durationEstimate?.totalSec > maxSeconds) {
      continue;
    }

    // 3. Deterministic relevance score
    let score = overlapMuscles.length * 30;
    if (cand.movementPattern === source.movementPattern) score += 20;
    score += Math.max(0, 12 - Math.abs(candDiff - sourceDiff) * 4);
    if (cand.noiseLevel === 'silent') score += 4;
    if (cand.spaceNeeded === 'compact') score += 3;
    if (context.reason === 'too_tired' && candDiff < sourceDiff) score += 10;

    scored.push({
      key: cand.key,
      name: cand.name,
      tier: cand.difficulty,
      difficulty: cand.difficulty,
      noiseLevel: cand.noiseLevel,
      impact: cand.impact,
      spaceNeeded: cand.spaceNeeded,
      equipment: cand.equipment,
      movementPattern: cand.movementPattern,
      primaryMuscles: candPrimary,
      cues: cand.cues,
      commonMistakes: cand.commonMistakes,
      safetyNote: cand.safetyNote,
      isIsometric: Boolean(cand.durationEstimate?.isIsometric),
      durationLabel: cand.durationEstimate?.label || '~2 min',
      why: buildOneLineWhy(cand, source, overlapMuscles, context),
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const alternatives = scored.slice(0, 3);

  if (alternatives.length === 0) {
    return {
      alternatives: [],
      honestEmptyReason: `No exercise matches all active constraints (${[
        requireSilent ? 'Quiet Mode' : null,
        requireCompact ? 'Compact Space' : null,
        context.availableEquipment === 'none' || context.reason === 'missing_equipment' ? 'No Equipment' : null,
      ]
        .filter(Boolean)
        .join(' + ')}) while targeting ${[...sourcePrimary].join(', ').replace(/_/g, ' ')}. Try a gentler regression or skip without penalty.`,
      fallbackAction: 'regression_or_skip',
    };
  }

  return {
    alternatives,
    honestEmptyReason: null,
    fallbackAction: null,
  };
}

/**
 * Pre-filters active session exercises when Quiet Mode or space constraints are enabled.
 */
export function filterSessionForQuietMode(exercises = [], context = {}, registry = EXERCISE_REGISTRY) {
  if (!context.quietMode && context.spaceAvailable !== 'compact' && (!context.availableEquipment || context.availableEquipment === 'all')) {
    return { exercises, swappedCount: 0, swapNotes: [] };
  }

  let swappedCount = 0;
  const swapNotes = [];
  const nextExercises = (exercises || []).map((ex) => {
    const reg = registry[ex.exerciseKey];
    if (!reg) return ex;

    const violatesQuiet = context.quietMode && (reg.noiseLevel !== 'silent' || reg.impact === 'high');
    const violatesSpace = context.spaceAvailable === 'compact' && reg.spaceNeeded !== 'compact';
    const violatesEquip = !satisfiesEquipment(reg.equipment, context, reg.equipment);

    if (!violatesQuiet && !violatesSpace && !violatesEquip) {
      return ex;
    }

    const res = findAdaptiveAlternatives(ex.exerciseKey, context, registry);
    const replacement = res.alternatives?.[0];
    if (!replacement) return ex;

    swappedCount += 1;
    swapNotes.push(`${ex.name} -> ${replacement.name}`);
    return {
      ...ex,
      exerciseKey: replacement.key,
      name: replacement.name,
      tier: replacement.tier || ex.tier,
      isIsometric: replacement.isIsometric,
      cues: replacement.cues || ex.cues,
      commonMistakes: replacement.commonMistakes || ex.commonMistakes,
      safety: replacement.safetyNote || ex.safety,
      swappedFrom: ex.swappedFrom || ex.exerciseKey,
      swapReason: violatesQuiet ? 'quiet_mode' : violatesSpace ? 'compact_space' : 'equipment',
      swapWhy: replacement.why,
    };
  });

  return { exercises: nextExercises, swappedCount, swapNotes };
}
