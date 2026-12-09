import React, { useEffect, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { haptics } from '../../platform';

export function Stepper({
  value = 0,
  min = 0,
  max = 9999,
  step = 1,
  label = 'Count',
  onChange,
  unit = '',
  testIdPrefix = 'stepper',
}) {
  const intervalRef = useRef(null);
  const timeoutRef = useRef(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const stopRepeat = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    timeoutRef.current = null;
    intervalRef.current = null;
  };

  useEffect(() => stopRepeat, []);

  const applyDelta = (delta) => {
    const next = Math.max(min, Math.min(max, Number(valueRef.current || 0) + delta));
    if (next !== valueRef.current) {
      haptics.selection();
      onChange?.(next);
    }
  };

  const startHold = (delta) => {
    applyDelta(delta);
    stopRepeat();
    timeoutRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => applyDelta(delta), 90);
    }, 360);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {label ? (
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
          {label}
        </span>
      ) : null}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          type="button"
          data-testid={`${testIdPrefix}-dec`}
          aria-label={`Decrease ${label}`}
          disabled={value <= min}
          onPointerDown={() => startHold(-step)}
          onPointerUp={stopRepeat}
          onPointerLeave={stopRepeat}
          onPointerCancel={stopRepeat}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              applyDelta(-step);
            }
          }}
          className="rz-touch-target"
          style={{
            minWidth: 56,
            minHeight: 56,
            borderRadius: 'var(--r-md)',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            opacity: value <= min ? 0.45 : 1,
          }}
        >
          <Minus size={20} />
        </button>

        <div
          data-testid={`${testIdPrefix}-value`}
          style={{
            flex: 1,
            minHeight: 56,
            borderRadius: 'var(--r-md)',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-inset)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--font-mono)',
            fontSize: 22,
            fontWeight: 700,
            color: 'var(--text-primary)',
            gap: 4,
          }}
        >
          <span>{value}</span>
          {unit ? (
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>
              {unit}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          data-testid={`${testIdPrefix}-inc`}
          aria-label={`Increase ${label}`}
          disabled={value >= max}
          onPointerDown={() => startHold(step)}
          onPointerUp={stopRepeat}
          onPointerLeave={stopRepeat}
          onPointerCancel={stopRepeat}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              applyDelta(step);
            }
          }}
          className="rz-touch-target"
          style={{
            minWidth: 56,
            minHeight: 56,
            borderRadius: 'var(--r-md)',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            opacity: value >= max ? 0.45 : 1,
          }}
        >
          <Plus size={20} />
        </button>
      </div>
    </div>
  );
}
