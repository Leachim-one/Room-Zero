import React from 'react';
import CountUp from './CountUp';

/**
 * Calm solid-stroke Crucible Pressure Index gauge (Phase D4 Warm Studio tokens).
 * Replaces neon gradient glow with high-contrast semantic tones and >= 12px captions.
 */
export const PressureGauge = ({
  value = 0,
  max = 25,
  label = 'Pressure Index',
  sublabel = 'Cognitive load score',
  size = 180,
}) => {
  const normalizedVal = Math.min(Math.max(Number(value) || 0, 0), max);
  const percentage = max > 0 ? Math.min((normalizedVal / max) * 100, 100) : 0;

  const radius = 64;
  const arcLength = Math.PI * radius;
  const strokeOffset = arcLength - (arcLength * percentage) / 100;

  let strokeColor = 'var(--text-secondary)';
  let statusText = 'Steady';
  let statusColor = 'var(--text-secondary)';

  if (percentage > 70) {
    strokeColor = 'var(--accent)';
    statusText = 'Heavy load';
    statusColor = 'var(--accent-text)';
  } else if (percentage > 40) {
    strokeColor = 'var(--warning)';
    statusText = 'Busy';
    statusColor = 'var(--warning-text)';
  }

  return (
    <div className="flex flex-col items-center justify-center font-sans text-center select-none">
      <div className="relative" style={{ width: size, height: size * 0.65 }}>
        <svg
          viewBox="0 0 160 100"
          className="w-full h-full overflow-visible"
          aria-label={`${label}: ${value}`}
        >
          <path
            d="M 16 90 A 64 64 0 0 1 144 90"
            fill="none"
            stroke="var(--bg-elevated)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 16 90 A 64 64 0 0 1 144 90"
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={arcLength}
            strokeDashoffset={strokeOffset}
            style={{ transition: 'stroke-dashoffset 600ms ease-out' }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
          <span className="text-3xl font-bold tracking-tight text-[var(--text-primary)] font-display tabular-nums">
            <CountUp to={value} />
          </span>
          <span className="text-xs font-semibold" style={{ color: statusColor }}>
            {statusText}
          </span>
        </div>
      </div>

      <div className="mt-2 text-center space-y-0.5">
        <span className="text-sm font-semibold text-[var(--text-primary)] block">
          {label}
        </span>
        <span className="text-xs text-[var(--text-muted)] block">
          {sublabel}
        </span>
      </div>
    </div>
  );
};

export default PressureGauge;
