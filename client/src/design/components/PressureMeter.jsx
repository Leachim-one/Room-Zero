import React, { useId, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

/**
 * Shared PressureMeter Component (Phase D2 Spec)
 * Renders across Drills, Languages, Writing, Stats, and Dashboard summaries.
 * - Label ("Pressure") + tabular value + "?" explanation button on one clean line
 * - Slim 7px track with crisp 100% baseline tick
 * - End & baseline labels ("50", "100 baseline", "200") in 12px readable type
 * - Plain-word status sentence so meaning never depends on colour alone
 * - Zero neon glow, zero gradient fill, 180ms reduced-motion-safe fill transition
 */
export function PressureMeter({
  pressurePct = 100,
  maxPct = 200,
  minPct = 50,
  variant = 'compact', // 'compact' | 'full'
  explanation = 'Adaptive pressure scales the timer against your baseline: 100% is normal pace, lower gives extra thinking room, and higher tightens the clock as accuracy climbs.',
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();

  const clamped = Math.min(Math.max(Number(pressurePct) || 100, minPct), maxPct);
  const span = maxPct - minPct;
  const fillRatio = ((clamped - minPct) / span) * 100;
  const baselineRatio = ((100 - minPct) / span) * 100;

  let statusText = 'Clock is at your baseline';
  let fillColor = 'var(--text-secondary)'; // Neutral at baseline
  let valueColor = 'var(--text-primary)';

  if (clamped < 100) {
    const diff = Math.round(100 - clamped);
    statusText = `Clock is ${diff}% looser than your baseline`;
    fillColor = 'var(--info)';
    valueColor = 'var(--info-text)';
  } else if (clamped > 100 && clamped <= 145) {
    const diff = Math.round(clamped - 100);
    statusText = `Clock is ${diff}% tighter than your baseline`;
    fillColor = 'var(--warning)';
    valueColor = 'var(--warning-text)';
  } else if (clamped > 145) {
    const diff = Math.round(clamped - 100);
    statusText = `Clock is ${diff}% tighter than your baseline`;
    fillColor = 'var(--accent)';
    valueColor = 'var(--accent-text)';
  }

  const isCompact = variant === 'compact';

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        padding: isCompact ? '10px 14px' : '16px',
        borderRadius: 'var(--r-lg)',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      {/* Top row: Label + Value + 44x44 Help toggle */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          minHeight: 36,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-secondary)' }}>
            Pressure
          </span>
          <span
            className="rz-num"
            style={{ fontSize: isCompact ? 16 : 20, fontWeight: 700, color: valueColor }}
          >
            {Math.round(clamped)}%
          </span>
        </div>

        <button
          type="button"
          aria-label="What does pressure mean?"
          aria-expanded={helpOpen}
          aria-controls={helpOpen ? helpId : undefined}
          onClick={() => setHelpOpen((v) => !v)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 44,
            minHeight: 44,
            margin: '-6px -10px -6px 0',
            borderRadius: 'var(--r-md)',
            border: 'none',
            background: 'transparent',
            color: 'var(--text-muted)',
            cursor: 'pointer',
          }}
        >
          <HelpCircle size={18} strokeWidth={1.75} />
        </button>
      </div>

      {/* Slim solid 7px meter track with crisp 100% baseline tick */}
      <div style={{ marginTop: 6 }}>
        <div
          aria-hidden="true"
          style={{
            position: 'relative',
            height: 7,
            width: '100%',
            borderRadius: 'var(--r-full)',
            background: 'var(--bg-elevated)',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${fillRatio.toFixed(1)}%`,
              borderRadius: 'var(--r-full)',
              background: fillColor,
              transition: 'width 180ms ease-out',
            }}
          />
          <span
            title="100% baseline"
            style={{
              position: 'absolute',
              left: `${baselineRatio.toFixed(2)}%`,
              top: -3,
              bottom: -3,
              width: 2,
              background: 'var(--text-primary)',
              borderRadius: 1,
              transform: 'translateX(-50%)',
            }}
          />
        </div>

        {/* End & Baseline scale labels (strict >=12px readable type, 100 baseline aligned directly under tick) */}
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
          <span>{minPct}</span>
          <span
            style={{
              position: 'absolute',
              left: `${baselineRatio.toFixed(2)}%`,
              transform: 'translateX(-50%)',
              color: 'var(--text-secondary)',
              fontWeight: 500,
              whiteSpace: 'nowrap',
            }}
          >
            100 baseline
          </span>
          <span>{maxPct}</span>
        </div>
      </div>

      {/* Plain-word status text */}
      <div
        style={{
          marginTop: 8,
          fontSize: isCompact ? 13 : 14,
          color: 'var(--text-secondary)',
          lineHeight: 1.4,
        }}
      >
        {statusText}
      </div>

      {helpOpen && (
        <div
          id={helpId}
          role="region"
          aria-label="Pressure explanation"
          style={{
            marginTop: 10,
            padding: 12,
            borderRadius: 'var(--r-md)',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            fontSize: 13,
            color: 'var(--text-secondary)',
            lineHeight: 1.45,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span>{explanation}</span>
          <button
            type="button"
            aria-label="Close pressure help"
            onClick={() => setHelpOpen(false)}
            style={{
              minWidth: 44,
              minHeight: 44,
              margin: '-8px -8px -8px 0',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
