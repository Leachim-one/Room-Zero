import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { describeTimePressure, TIME_PRESSURE_CONFIG } from '../utils/timePressure';

const TONE_STYLES = {
  baseline: {
    valueText: 'text-sky-600 dark:text-sky-400',
    fillBar: 'bg-sky-500',
    badge: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25',
  },
  tighter: {
    valueText: 'text-amber-600 dark:text-amber-400',
    fillBar: 'bg-amber-500',
    badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
  },
  looser: {
    valueText: 'text-emerald-600 dark:text-emerald-400',
    fillBar: 'bg-emerald-500',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  },
};

/**
 * Shared Time Pressure display across Drills, Languages Writing, Language Spelling, and Stats.
 * Renders a 100% baseline marker, configured cap readout, plain-language subtitle, and tooltip.
 */
export function TimePressureChip({
  pressurePct = 100,
  maxPct = TIME_PRESSURE_CONFIG.DEFAULT_MAX_PCT,
  variant = 'default', // 'default' | 'compact' | 'card'
  showSubtitle = true,
  testId = 'time-pressure-chip',
  className = '',
}) {
  const [hoverOpen, setHoverOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const rootRef = useRef(null);
  const tooltipId = useId();
  const tooltipOpen = hoverOpen || pinnedOpen;

  const info = describeTimePressure(pressurePct, maxPct);
  const tone = TONE_STYLES[info.state] || TONE_STYLES.baseline;

  useEffect(() => {
    if (!tooltipOpen) return undefined;

    const updateAlignment = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect || typeof window === 'undefined') return;
      // Align right edge when opening near the right side of narrow/mobile screens.
      setAlignRight(rect.left + 260 > window.innerWidth - 12);
    };
    updateAlignment();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPinnedOpen(false);
        setHoverOpen(false);
      }
    };
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setPinnedOpen(false);
        setHoverOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [tooltipOpen]);

  const isCompact = variant === 'compact';
  const isCard = variant === 'card';

  const containerStyle = isCard
    ? 'w-full rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2.5'
    : isCompact
    ? 'rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] px-2.5 py-1.5'
    : 'rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] px-3 py-1.5';

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      className={`relative font-mono text-xs ${isCard ? 'block' : 'inline-flex flex-col'} ${containerStyle} ${className}`}
    >
      {/* Top Row: Label, Percentage, Baseline Delta Pill, Tooltip Button */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-slate-500 dark:text-slate-400">Pressure:</span>
          <span
            data-testid={`${testId}-value`}
            className={`font-bold tabular-nums ${tone.valueText}`}
          >
            {info.formattedValue}%
          </span>
          {!isCompact && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border leading-none whitespace-nowrap ${tone.badge}`}
            >
              {info.shortLabel}
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid={`${testId}-info-btn`}
          aria-label="Explain clock time pressure"
          aria-expanded={tooltipOpen}
          aria-describedby={tooltipOpen ? tooltipId : undefined}
          onClick={() => {
            setPinnedOpen((prev) => !prev);
            setHoverOpen(false);
          }}
          onMouseEnter={() => setHoverOpen(true)}
          onMouseLeave={() => setHoverOpen(false)}
          onFocus={() => setHoverOpen(true)}
          onBlur={() => setHoverOpen(false)}
          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-full p-0.5 shrink-0 transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Baseline Scale Bar with Explicit 100% Baseline Tick and Max Cap */}
      <div className="mt-1.5 space-y-1">
        <div
          className="relative h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-visible"
          aria-hidden="true"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${tone.fillBar}`}
            style={{ width: `${info.barPercent}%` }}
          />
          {/* 100% Baseline Marker */}
          <span
            data-testid={`${testId}-baseline-marker`}
            title="100% Baseline"
            className="absolute -top-0.5 bottom-[-2px] w-0.5 bg-slate-900 dark:bg-white rounded-full"
            style={{ left: `${info.baselineBarPercent}%`, transform: 'translateX(-50%)' }}
          />
        </div>

        <div className="flex items-center justify-between text-[9px] text-slate-400 leading-none">
          <span>50%</span>
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            100% base
          </span>
          <span data-testid={`${testId}-max-cap`}>Max {info.formattedMax}%</span>
        </div>
      </div>

      {/* Plain-language Subtitle */}
      {showSubtitle && (
        <div
          data-testid={`${testId}-subtitle`}
          className="mt-1 text-[10px] font-sans text-slate-500 dark:text-slate-400 leading-snug"
        >
          {info.subtitle}
        </div>
      )}

      {/* Accessible Tooltip */}
      {tooltipOpen && (
        <div
          id={tooltipId}
          role="tooltip"
          data-testid={`${testId}-tooltip`}
          className={`absolute top-full mt-2 z-50 w-64 max-w-[calc(100vw-2rem)] p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[11px] font-sans leading-relaxed shadow-xl ${
            alignRight ? 'right-0' : 'left-0'
          }`}
        >
          <div className="font-mono font-bold text-[10px] uppercase tracking-wider text-slate-900 dark:text-white mb-1">
            Adaptive Time Pressure
          </div>
          <p>{info.tooltip}</p>
        </div>
      )}
    </div>
  );
}

export default TimePressureChip;
