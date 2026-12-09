import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '../ui';

export function ErrorState({
  title = 'Unable to load data',
  message = 'Check your connection and try again.',
  onRetry,
}) {
  return (
    <div
      role="alert"
      style={{
        padding: 16,
        borderRadius: 'var(--r-lg)',
        border: '1px solid var(--danger-border)',
        background: 'var(--danger-tint)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--danger-text)', fontWeight: 700 }}>
        <AlertCircle size={18} />
        <span>{title}</span>
      </div>
      <p style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)' }}>{message}</p>
      {onRetry && (
        <Button variant="secondary" leftIcon={RefreshCw} onClick={onRetry} fullWidth>
          Retry
        </Button>
      )}
    </div>
  );
}
