import React, { useEffect, useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { appLifecycle, biometrics, isNative } from '../../platform';

export function AppUnlockGate() {
  const isGateEnabled = () => {
    try {
      return isNative() && localStorage.getItem('rz_app_unlock_gate') === 'true';
    } catch {
      return false;
    }
  };

  const [locked, setLocked] = useState(() => isGateEnabled());
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isNative()) return undefined;
    let backgroundedAt = 0;
    const unsub = appLifecycle.addStateChangeListener(({ isActive }) => {
      if (!isActive) {
        backgroundedAt = Date.now();
        return;
      }
      if (isGateEnabled() && backgroundedAt > 0 && Date.now() - backgroundedAt > 5000) {
        setErrorMsg('');
        setLocked(true);
      }
      backgroundedAt = 0;
    });
    return unsub;
  }, []);

  if (!locked) return null;

  const handleUnlock = async () => {
    setErrorMsg('');
    const res = await biometrics.authenticate('Unlock Room Zero');
    if (res?.success) {
      setLocked(false);
    } else {
      setErrorMsg(res?.error || 'Verification failed. Try again.');
    }
  };

  return (
    <div
      data-testid="app-unlock-gate"
      role="dialog"
      aria-modal="true"
      aria-label="Unlock Room Zero"
      className="fixed inset-0 z-[9999] bg-[var(--bg-canvas)] flex items-center justify-center p-6"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-4 shadow-xl">
        <div className="w-12 h-12 rounded-2xl bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Room Zero Locked
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Verify with biometrics or device PIN to resume your session.
          </p>
        </div>
        {errorMsg && (
          <div className="p-2.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-xs text-[var(--danger)]">
            {errorMsg}
          </div>
        )}
        <button
          type="button"
          data-testid="app-unlock-btn"
          onClick={handleUnlock}
          className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Unlock className="w-4 h-4" />
          <span>Unlock Now</span>
        </button>
      </div>
    </div>
  );
}

export default AppUnlockGate;
