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
      className="max-w-xl mx-auto my-12 p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm text-center space-y-5 font-mono"
    >
      <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-300">
        <Power className="w-6 h-6" />
      </div>

      <div className="space-y-2">
        <span className="inline-block px-2.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase tracking-widest">
          Feature Turned Off
        </span>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          {label} is currently turned off
        </h1>
        <p className="text-xs sm:text-sm font-sans text-slate-600 dark:text-slate-400 leading-relaxed">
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
          className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
        >
          <Power className="w-3.5 h-3.5" />
          <span>{enabling ? 'Turning on...' : `Turn on ${label}`}</span>
        </button>

        <Link
          to="/settings"
          data-testid="feature-disabled-settings-link"
          className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Open Settings</span>
        </Link>

        <Link
          to="/"
          data-testid="feature-disabled-dashboard-link"
          className="px-4 py-2.5 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Dashboard</span>
        </Link>
      </div>
    </div>
  );
}
