import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { backButton, keepAwake } from '../../platform';
import { BottomSheet, Button } from '../ui';

export function InSessionLayout({
  active = true,
  keepScreenOn = true,
  confirmExitMessage = 'Leave this active session?',
  onConfirmExit,
  header,
  footer,
  children,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    document.body.classList.add('rz-in-session');
    if (keepScreenOn) {
      void keepAwake.acquire();
    }
    const removeBack = backButton.addBackListener(() => {
      setConfirmOpen(true);
    });

    return () => {
      document.body.classList.remove('rz-in-session');
      if (keepScreenOn) {
        void keepAwake.release();
      }
      removeBack();
    };
  }, [active, keepScreenOn]);

  return (
    <div
      className="rz-min-h-dvh rz-safe-top rz-safe-bottom"
      style={{
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-canvas)',
        padding: '12px 16px calc(16px + var(--safe-bottom, 0px))',
        gap: 12,
      }}
    >
      {header ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {header}
          {keepScreenOn && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                fontWeight: 600,
                padding: '4px 8px',
                borderRadius: 999,
                background: 'var(--success-tint)',
                color: 'var(--success-text)',
                border: '1px solid var(--success-border)',
              }}
            >
              <Lock size={12} />
              Screen Awake
            </span>
          )}
        </div>
      ) : null}

      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {children}
      </div>

      {footer}

      <BottomSheet
        open={confirmOpen}
        title="Exit session?"
        subtitle={confirmExitMessage}
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} fullWidth>
              Stay in Session
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmOpen(false);
                onConfirmExit?.();
              }}
              fullWidth
            >
              Exit Session
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
          Any unfinished progress in this session may be lost if you leave early.
        </p>
      </BottomSheet>
    </div>
  );
}
