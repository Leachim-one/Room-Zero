import React, { useState } from 'react';
import { Delete, Keyboard, CornerDownLeft } from 'lucide-react';
import { haptics } from '../../platform';

export function AnswerPad({
  mode = 'numeric',
  value = '',
  onChange,
  onSubmit,
  disabled = false,
  onToggleKeyboard,
}) {
  const [preferSystemKeyboard, setPreferSystemKeyboard] = useState(false);

  const pressKey = (ch) => {
    if (disabled) return;
    haptics.selection();
    onChange?.(`${value || ''}${ch}`);
  };

  const backspace = () => {
    if (disabled) return;
    haptics.selection();
    onChange?.(String(value || '').slice(0, -1));
  };

  const submitAnswer = (directVal) => {
    if (disabled) return;
    haptics.impact('light');
    onSubmit?.(directVal !== undefined ? directVal : value);
  };

  if (mode === 'yn' && !preferSystemKeyboard) {
    return (
      <div data-testid="answer-pad-yn" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {['Y', 'N'].map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={disabled}
              data-testid={`answer-pad-${opt}`}
              onClick={() => submitAnswer(opt)}
              className="rz-touch-target"
              style={{
                minHeight: 60,
                borderRadius: 'var(--r-lg)',
                border: '1px solid var(--accent-border)',
                background: opt === 'Y' ? 'var(--accent)' : 'var(--bg-elevated)',
                color: opt === 'Y' ? 'var(--accent-ink)' : 'var(--text-primary)',
                fontSize: 22,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {opt === 'Y' ? 'Y (Yes)' : 'N (No)'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setPreferSystemKeyboard(true);
            onToggleKeyboard?.(true);
          }}
          style={{
            minHeight: 48,
            background: 'transparent',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--r-md)',
            color: 'var(--text-secondary)',
            fontSize: 13,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            cursor: 'pointer',
          }}
        >
          <Keyboard size={16} />
          Use Keyboard
        </button>
      </div>
    );
  }

  if (mode === 'lr' && !preferSystemKeyboard) {
    return (
      <div data-testid="answer-pad-lr" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {['L', 'R'].map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={disabled}
              data-testid={`answer-pad-${opt}`}
              onClick={() => submitAnswer(opt)}
              className="rz-touch-target"
              style={{
                minHeight: 60,
                borderRadius: 'var(--r-lg)',
                border: '1px solid var(--accent-border)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                fontSize: 22,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {opt === 'L' ? 'L (Left)' : 'R (Right)'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setPreferSystemKeyboard(true);
            onToggleKeyboard?.(true);
          }}
          style={{
            minHeight: 48,
            background: 'transparent',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--r-md)',
            color: 'var(--text-secondary)',
            fontSize: 13,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            cursor: 'pointer',
          }}
        >
          <Keyboard size={16} />
          Use Keyboard
        </button>
      </div>
    );
  }

  if (preferSystemKeyboard || mode === 'text') {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={() => {
            const next = !preferSystemKeyboard;
            setPreferSystemKeyboard(next);
            onToggleKeyboard?.(next);
          }}
          style={{
            minHeight: 48,
            padding: '0 14px',
            borderRadius: 'var(--r-md)',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-secondary)',
            fontSize: 13,
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            cursor: 'pointer',
          }}
        >
          <Keyboard size={16} />
          {preferSystemKeyboard ? 'Show Touch Pad' : 'Use Keyboard'}
        </button>
      </div>
    );
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '0', '.'];

  return (
    <div data-testid="answer-pad-numeric" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            disabled={disabled}
            data-testid={`pad-key-${k}`}
            onClick={() => pressKey(k)}
            className="rz-touch-target"
            style={{
              minHeight: 50,
              borderRadius: 'var(--r-md)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)',
              fontSize: 18,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr', gap: 8 }}>
        <button
          type="button"
          disabled={disabled}
          aria-label="Backspace"
          data-testid="pad-key-backspace"
          onClick={backspace}
          className="rz-touch-target"
          style={{
            minHeight: 50,
            borderRadius: 'var(--r-md)',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-inset)',
            color: 'var(--text-primary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Delete size={18} />
        </button>
        <button
          type="button"
          disabled={disabled}
          data-testid="pad-key-submit"
          onClick={() => submitAnswer()}
          className="rz-touch-target"
          style={{
            minHeight: 50,
            borderRadius: 'var(--r-md)',
            border: 'none',
            background: 'var(--accent)',
            color: 'var(--accent-ink)',
            fontWeight: 700,
            fontSize: 15,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            cursor: 'pointer',
          }}
        >
          <CornerDownLeft size={16} />
          Submit
        </button>
        <button
          type="button"
          onClick={() => {
            setPreferSystemKeyboard(true);
            onToggleKeyboard?.(true);
          }}
          aria-label="Switch to full keyboard"
          className="rz-touch-target"
          style={{
            minHeight: 50,
            borderRadius: 'var(--r-md)',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-secondary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Keyboard size={18} />
        </button>
      </div>
    </div>
  );
}
