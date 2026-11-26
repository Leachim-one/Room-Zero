import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { describeTimePressure, TIME_PRESSURE_CONFIG } from '../utils/timePressure';

const TONE_MAP = {
  baseline: {
    fill: 'var(--text-secondary)',
    value: 'var(--text-primary)',
  },
  looser: {
    fill: 'var(--info)',
    value: 'var(--info-text)',
  },
  tighter: {
    fill: 'var(--warning)',
    value: 'var(--warning-text)',
  },
  max: {
    fill: 'var(--accent)',
    value: 'var(--accent-text)',
  },
};

/**
 * Shared PressureMeter / TimePressureChip component across Drills, Languages, Writing, and Stats.
 * Preserves every existing prop & data-testid while applying the calm, restrained Warm Studio design.
 */
export function TimePressureChip({
  pressurePct = 100,
  maxPct = TIME_PRESSURE_CONFIG.DEFAULT_MAX_PCT,
  variant = 'default', // 'default' | 'compact' | 'card' | 'full'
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
  const toneKey = info.value > 145 ? 'max' : info.state;
  const tone = TONE_MAP[toneKey] || TONE_MAP.baseline;

  useEffect(() => {
    if (!tooltipOpen) return undefined;

    const updateAlignment = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect || typeof window === 'undefined') return;
      setAlignRight(rect.left + 280 > window.innerWidth - 16);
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

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        padding: isCompact ? '10px 14px' : '14px 16px',
        borderRadius: 'var(--r-lg)',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        fontFamily: 'var(--font-sans)',
      }}
    >
      {/* Top row: Label ("Pressure") + Tabular percentage + 44x44 help button */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          minHeight: 32,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-secondary)' }}>
            Pressure
          </span>
          <span
            data-testid={`${testId}-value`}
            className="rz-num"
            style={{
              fontSize: isCompact ? 16 : 20,
              fontWeight: 700,
              color: tone.value,
              lineHeight: 1.2,
            }}
          >
            {info.formattedValue}%
          </span>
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
          style={{
            minWidth: 44,
            minHeight: 44,
            margin: '-8px -10px -8px 0',
            border: 'none',
            borderRadius: 'var(--r-md)',
            background: 'transparent',
            color: 'var(--text-muted)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <HelpCircle size={18} strokeWidth={1.75} />
        </button>
      </div>

      {/* Slim 7px track with crisp 100% baseline tick */}
      <div style={{ marginTop: 6 }}>
        <div
          style={{
            position: 'relative',
            height: 7,
            width: '100%',
            borderRadius: 'var(--r-full)',
            background: 'var(--bg-elevated)',
            overflow: 'visible',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${info.barPercent}%`,
              borderRadius: 'var(--r-full)',
              background: tone.fill,
              transition: 'width 180ms ease-out',
            }}
          />
          <span
            data-testid={`${testId}-baseline-marker`}
            title="100% baseline"
            style={{
              position: 'absolute',
              left: `${info.baselineBarPercent}%`,
              top: -3,
              bottom: -3,
              width: 2,
              background: 'var(--text-primary)',
              borderRadius: 1,
              transform: 'translateX(-50%)',
            }}
          />
        </div>

        {/* Scale labels (minimum 12px, 100 baseline centered under tick) */}
        <div
          className="rz-num"
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 6,
            fontSize: 12,
            color: 'var(--text-muted)',
            lineHeight: 1.2,
          }}
        >
          <span>{TIME_PRESSURE_CONFIG.BAR_MIN_PCT}</span>
          <span
            style={{
              position: 'absolute',
              left: `${info.baselineBarPercent}%`,
              transform: 'translateX(-50%)',
              color: 'var(--text-secondary)',
              fontWeight: 500,
              whiteSpace: 'nowrap',
            }}
          >
            100 baseline
          </span>
          <span data-testid={`${testId}-max-cap`}>Max {info.formattedMax}%</span>
        </div>
      </div>

      {/* Plain-word status sentence */}
      {showSubtitle && (
        <div
          data-testid={`${testId}-subtitle`}
          style={{
            marginTop: 8,
            fontSize: isCompact ? 13 : 14,
            color: 'var(--text-secondary)',
            lineHeight: 1.4,
          }}
        >
          {info.subtitle}
        </div>
      )}

      {/* Accessible Help Popover */}
      {tooltipOpen && (
        <div
          id={tooltipId}
          role="tooltip"
          data-testid={`${testId}-tooltip`}
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            ...(alignRight ? { right: 0 } : { left: 0 }),
            zIndex: 'var(--z-sheet)',
            width: 280,
            maxWidth: 'calc(100vw - 32px)',
            padding: 12,
            borderRadius: 'var(--r-md)',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-secondary)',
            fontSize: 13,
            lineHeight: 1.45,
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
            Adaptive clock pressure
          </div>
          <p style={{ margin: 0 }}>{info.tooltip}</p>
        </div>
      )}
    </div>
  );
}

export const PressureMeter = TimePressureChip;
export default TimePressureChip;
