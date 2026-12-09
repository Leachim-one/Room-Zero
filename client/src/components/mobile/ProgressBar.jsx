import React from 'react';

export function ProgressBar({ label = '', value = 0, max = 100, suffix = '%', tone = 'accent' }) {
  const safeMax = Math.max(1, Number(max) || 100);
  const clamped = Math.max(0, Math.min(safeMax, Number(value) || 0));
  const pct = Math.round((clamped / safeMax) * 100);
  const barColor =
    tone === 'success'
      ? 'var(--success)'
      : tone === 'warning'
      ? 'var(--warning)'
      : tone === 'danger'
      ? 'var(--danger)'
      : 'var(--accent)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
          {label}
        </span>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            fontWeight: 700,
            color: 'var(--text-secondary)',
          }}
        >
          {suffix === '%' ? `${pct}%` : `${clamped}/${safeMax}${suffix ? ` ${suffix}` : ''}`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-label={label || 'Progress'}
        style={{
          height: 8,
          borderRadius: 999,
          background: 'var(--bg-inset)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: barColor,
            borderRadius: 999,
            transition: 'width 200ms ease',
          }}
        />
      </div>
    </div>
  );
}
