import React from 'react';
import CountUp from './CountUp';

/**
 * Animated SVG semi-circular pressure gauge for White Room cognitive telemetry.
 */
export const PressureGauge = ({
  value = 0,
  max = 25,
  label = 'Pressure Index',
  sublabel = 'Cognitive Crucible Load',
  size = 180,
}) => {
  const normalizedVal = Math.min(Math.max(Number(value) || 0, 0), max);
  const percentage = Math.min((normalizedVal / max) * 100, 100);

  // Gauge geometry: radius 70, semi-circle arc length = PI * r ≈ 219.9
  const radius = 64;
  const arcLength = Math.PI * radius;
  const strokeOffset = arcLength - (arcLength * percentage) / 100;

  // Color tone based on pressure level
  let gaugeColor = '#10b981'; // emerald
  let statusText = 'NOMINAL';
  let statusColor = 'text-emerald-500';

  if (percentage > 70) {
    gaugeColor = '#ef4444'; // drill crimson
    statusText = 'CRITICAL PRESSURE';
    statusColor = 'text-rose-500';
  } else if (percentage > 40) {
    gaugeColor = '#f59e0b'; // amber
    statusText = 'ELEVATED TENSION';
    statusColor = 'text-amber-500';
  }

  return (
    <div className="flex flex-col items-center justify-center font-mono text-center select-none">
      <div className="relative" style={{ width: size, height: size * 0.65 }}>
        <svg
          viewBox="0 0 160 100"
          className="w-full h-full overflow-visible"
          aria-label={`${label}: ${value}`}
        >
          <defs>
            <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>

          {/* Background Track Arc */}
          <path
            d="M 16 90 A 64 64 0 0 1 144 90"
            fill="none"
            stroke="currentColor"
            strokeWidth="10"
            strokeLinecap="round"
            className="text-slate-200 dark:text-slate-800"
          />

          {/* Animated Value Arc */}
          <path
            d="M 16 90 A 64 64 0 0 1 144 90"
            fill="none"
            stroke="url(#gaugeGradient)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={arcLength}
            strokeDashoffset={strokeOffset}
            className="transition-all duration-1000 ease-out"
          />
        </svg>

        {/* Center Readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
          <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            <CountUp to={value} />
          </span>
          <span className={`text-[10px] font-bold uppercase tracking-wider ${statusColor}`}>
            {statusText}
          </span>
        </div>
      </div>

      <div className="mt-2 text-center">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block">
          {label}
        </span>
        <span className="text-[10px] text-slate-400 block tracking-tight">
          {sublabel}
        </span>
      </div>
    </div>
  );
};

export default PressureGauge;
