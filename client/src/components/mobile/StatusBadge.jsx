import React from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info } from 'lucide-react';

const TONE_MAP = {
  success: {
    bg: 'var(--success-tint)',
    border: 'var(--success-border)',
    text: 'var(--success-text)',
    Icon: CheckCircle2,
  },
  warning: {
    bg: 'var(--warning-tint)',
    border: 'var(--warning-border)',
    text: 'var(--warning-text)',
    Icon: AlertTriangle,
  },
  danger: {
    bg: 'var(--danger-tint)',
    border: 'var(--danger-border)',
    text: 'var(--danger-text)',
    Icon: AlertCircle,
  },
  info: {
    bg: 'var(--info-tint)',
    border: 'var(--info-border)',
    text: 'var(--info-text)',
    Icon: Info,
  },
  neutral: {
    bg: 'var(--bg-elevated)',
    border: 'var(--border-subtle)',
    text: 'var(--text-secondary)',
    Icon: Info,
  },
};

export function StatusBadge({ label, tone = 'neutral', icon: CustomIcon = null }) {
  const cfg = TONE_MAP[tone] || TONE_MAP.neutral;
  const Icon = CustomIcon || cfg.Icon;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px',
        borderRadius: 'var(--r-full)',
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        color: cfg.text,
        fontSize: 12,
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      <Icon size={13} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
