import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Power, Settings, ArrowLeft } from 'lucide-react';
import { getFeatureDefinition } from '../config/featureRegistry';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useToast } from '../context/ToastContext';

export default function FeatureDisabledScreen({ featureId }) {
  const { setFeatureEnabled } = useFeatureToggles();
  const toast = useToast();
  const [enabling, setEnabling] = useState(false);

  const def = getFeatureDefinition(featureId);
  const label = def?.label || featureId;
  const parentDef = def?.parent ? getFeatureDefinition(def.parent) : null;

  const handleEnable = async () => {
    setEnabling(true);
    const ok = await setFeatureEnabled(featureId, true, { autoEnableParent: true });
    setEnabling(false);
    if (ok) {
      toast.success(`${label} turned on.`);
    }
  };

  return (
    <div
      data-testid="feature-disabled-screen"
      data-feature-id={featureId}
      className="max-w-xl mx-auto my-10 p-6 sm:p-8 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-5 font-sans"
    >
      <div className="mx-auto w-12 h-12 rounded-[10px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)]">
        <Power className="w-6 h-6" strokeWidth={1.75} />
      </div>

      <div className="space-y-2">
        <span className="inline-flex items-center px-3 py-1 rounded-full bg-[var(--warning-tint)] border border-[var(--warning-border)] text-[var(--warning-text)] text-xs font-semibold">
          Feature turned off
        </span>
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-display">
          {label} is currently turned off
        </h1>
        <p className="text-sm font-sans text-[var(--text-secondary)] leading-relaxed">
          All of your saved progress, history, and telemetry for {label} are safely preserved.
          {parentDef
            ? ` Turning it back on will also enable ${parentDef.label} if needed.`
            : ' Turn it back on anytime to restore full access immediately.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
        <button
          type="button"
          data-testid="feature-disabled-enable-btn"
          onClick={handleEnable}
          disabled={enabling}
          className="min-h-[44px] px-4 py-2.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Power className="w-4 h-4" strokeWidth={1.75} />
          <span>{enabling ? 'Turning on...' : `Turn on ${label}`}</span>
        </button>

        <Link
          to="/settings"
          data-testid="feature-disabled-settings-link"
          className="min-h-[44px] px-4 py-2.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-[var(--text-primary)] text-sm font-medium inline-flex items-center gap-2 transition-colors"
        >
          <Settings className="w-4 h-4" strokeWidth={1.75} />
          <span>Open Settings</span>
        </Link>

        <Link
          to="/"
          data-testid="feature-disabled-dashboard-link"
          className="min-h-[44px] px-4 py-2.5 rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          <span>Dashboard</span>
        </Link>
      </div>
    </div>
  );
}
