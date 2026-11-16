/**
 * Client-side deterministic live feedback helper mirroring server/src/services/bodyForgeCoach.service.js.
 */
export function computeLiveSetCoachFeedback({ setNumber, totalSets, targetVal, actualVal, isHold = false }) {
  const unit = isHold ? 's' : ' reps';
  const delta = Number(actualVal) - Number(targetVal);
  if (delta > 0) {
    return setNumber >= totalSets
      ? `Final Set ${setNumber}: ${actualVal}${unit} (+${delta} over ${targetVal}). Repeat across 2 sessions to advance your target.`
      : `Set ${setNumber} logged at ${actualVal}${unit} (+${delta} above target ${targetVal}). Rest well for Set ${setNumber + 1}.`;
  }
  if (delta === 0) {
    return `Set ${setNumber} right on target (${actualVal}${unit}). Keep controlled cadence on remaining sets.`;
  }
  return `Set ${setNumber} logged at ${actualVal}${unit} (${Math.abs(delta)} under ${targetVal}). Protect strict form and take full rest.`;
}
