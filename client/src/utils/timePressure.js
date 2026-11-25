/**
 * Shared configuration and plain-language formatter for adaptive clock pressure.
 * Matches server ENGINE_CONFIG.ADAPTATION (MIN_TIME_SCALE: 0.5 -> MAX 200%, baseline 100%).
 */
export const TIME_PRESSURE_CONFIG = {
  BASELINE_PCT: 100,
  DEFAULT_MAX_PCT: 200,
  BAR_MIN_PCT: 50,
};

/**
 * Formats positive percentage numbers without ugly trailing `.0`.
 */
export function formatPressureValue(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '100';
  const rounded = Number(num.toFixed(1));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Translates raw `timePressurePct` into consistent visual, baseline, and plain-language fields.
 */
export function describeTimePressure(
  rawPct,
  maxPct = TIME_PRESSURE_CONFIG.DEFAULT_MAX_PCT
) {
  const baselinePct = TIME_PRESSURE_CONFIG.BASELINE_PCT;
  const barMinPct = TIME_PRESSURE_CONFIG.BAR_MIN_PCT;
  const effectiveMax =
    Number.isFinite(Number(maxPct)) && Number(maxPct) >= baselinePct
      ? Number(Number(maxPct).toFixed(1))
      : TIME_PRESSURE_CONFIG.DEFAULT_MAX_PCT;

  const parsed = Number(rawPct);
  const safeRaw = Number.isFinite(parsed) && parsed > 0 ? parsed : baselinePct;
  const isCapped = safeRaw > effectiveMax;
  const value = Number(Math.min(Math.max(safeRaw, 0), effectiveMax).toFixed(1));
  const formattedValue = formatPressureValue(value);
  const formattedMax = formatPressureValue(effectiveMax);

  const rawDelta = Number((value - baselinePct).toFixed(1));
  let state = 'baseline';
  if (rawDelta >= 0.05) {
    state = 'tighter';
  } else if (rawDelta <= -0.05) {
    state = 'looser';
  }

  const absDelta = formatPressureValue(Math.abs(rawDelta));
  const isAtMax = value >= effectiveMax - 0.05;

  let subtitle = 'Clock is at your baseline';
  let shortLabel = 'Baseline';
  if (state === 'tighter') {
    subtitle = isAtMax
      ? `Clock is ${absDelta}% tighter than your baseline (max ${formattedMax}%)`
      : `Clock is ${absDelta}% tighter than your baseline`;
    shortLabel = `+${absDelta}% tighter`;
  } else if (state === 'looser') {
    subtitle = `Clock is ${absDelta}% looser than your baseline`;
    shortLabel = `-${absDelta}% looser`;
  }

  const tooltip = `Clock tightness vs. your 100% baseline. Above 100% gives a tighter timer because you are performing well; below 100% eases the timer after a tough session. Capped at ${formattedMax}%.`;

  const span = Math.max(1, effectiveMax - barMinPct);
  const clampBar = (pct) =>
    Number(Math.min(100, Math.max(0, ((pct - barMinPct) / span) * 100)).toFixed(2));

  return {
    value,
    rawValue: Number(safeRaw.toFixed(1)),
    formattedValue,
    baselinePct,
    maxPct: effectiveMax,
    formattedMax,
    deltaFromBaseline: rawDelta,
    state,
    isCapped,
    isAtMax,
    subtitle,
    shortLabel,
    tooltip,
    barPercent: clampBar(value),
    baselineBarPercent: clampBar(baselinePct),
  };
}
