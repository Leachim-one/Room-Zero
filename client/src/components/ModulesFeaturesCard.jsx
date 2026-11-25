import React, { useMemo } from 'react';
import { SlidersHorizontal, RotateCcw, Info } from 'lucide-react';
import {
  getParentFeatureGroups,
  getVisibleNavItems,
} from '../config/featureRegistry';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useToast } from '../context/ToastContext';

function FeatureSwitch({ checked, disabled, onClick, testId, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`Toggle ${label}`}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      } ${
        checked
          ? 'bg-sky-600 border-sky-500'
          : 'bg-slate-300 dark:bg-slate-700 border-slate-400/50 dark:border-slate-600'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export default function ModulesFeaturesCard() {
  const {
    disabledFeatureIds,
    effectiveDisabledFeatureIds,
    isFeatureEnabled,
    setFeatureEnabled,
    enableAllFeatures,
    saving,
  } = useFeatureToggles();
  const toast = useToast();

  const parentGroups = useMemo(() => getParentFeatureGroups(), []);
  const previewNavItems = useMemo(
    () => getVisibleNavItems(effectiveDisabledFeatureIds),
    [effectiveDisabledFeatureIds]
  );

  const handleToggle = async (feat, nextEnabled) => {
    const ok = await setFeatureEnabled(feat.id, nextEnabled);
    if (ok) {
      toast.success(
        nextEnabled
          ? `${feat.label} turned on.`
          : `${feat.label} turned off. Your saved data is preserved.`
      );
    }
  };

  const handleEnableAll = async () => {
    const ok = await enableAllFeatures();
    if (ok) {
      toast.success('All modules and sections turned back on.');
    }
  };

  return (
    <div
      data-testid="settings-features-card"
      className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <SlidersHorizontal className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-mono text-sm font-bold uppercase tracking-wider">
              Modules and Features
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Show or hide optional modules and sections across the navigation bar, Dashboard, Calendar, and mentor context without deleting any progress.
            </p>
          </div>
        </div>

        {disabledFeatureIds.length > 0 && (
          <button
            type="button"
            data-testid="feature-enable-all-btn"
            disabled={saving}
            onClick={handleEnableAll}
            className="px-3 py-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-300 font-mono text-xs font-bold uppercase flex items-center gap-1.5 disabled:opacity-50 shrink-0 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Enable All</span>
          </button>
        )}
      </div>

      {/* Live Navigation Preview */}
      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-500">
          <span>Live Navigation Preview</span>
          <span>
            {previewNavItems.length} item{previewNavItems.length === 1 ? '' : 's'} visible + Settings
          </span>
        </div>
        <div
          data-testid="settings-nav-preview"
          className="flex flex-wrap items-center gap-1.5"
        >
          {previewNavItems.map((item) => (
            <span
              key={item.id}
              data-testid={`nav-preview-${item.key}`}
              className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200"
            >
              {item.label}
            </span>
          ))}
          <span className="px-2.5 py-1 rounded-md bg-slate-200/70 dark:bg-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400">
            Settings
          </span>
        </div>
      </div>

      {/* Grouped Parent & Child Feature Switches (Core Dashboard, CS Track, Calendar are never listed) */}
      <div className="space-y-3">
        {parentGroups.map((group) => {
          const parentEnabled = isFeatureEnabled(group.id);
          return (
            <div
              key={group.id}
              data-testid={`feature-group-${group.id}`}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {group.label}
                    </span>
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {group.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {group.description}
                  </p>
                </div>

                <FeatureSwitch
                  checked={parentEnabled}
                  disabled={saving}
                  onClick={() => handleToggle(group, !parentEnabled)}
                  testId={`feature-toggle-${group.id}`}
                  label={group.label}
                />
              </div>

              {group.children.length > 0 && (
                <div className="pl-3 sm:pl-4 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {group.children.map((child) => {
                    const childEffectiveEnabled = isFeatureEnabled(child.id);
                    const disabledReason = !parentEnabled
                      ? `Turn on ${group.label} first`
                      : null;
                    return (
                      <div
                        key={child.id}
                        data-testid={`feature-item-${child.id}`}
                        className={`p-3 rounded-lg border flex items-start justify-between gap-3 transition-opacity ${
                          parentEnabled
                            ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                            : 'border-slate-200/60 dark:border-slate-800/50 bg-slate-100/60 dark:bg-slate-900/40 opacity-75'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {child.shortLabel || child.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                            {disabledReason || child.description}
                          </div>
                        </div>

                        <FeatureSwitch
                          checked={childEffectiveEnabled}
                          disabled={!parentEnabled || saving}
                          onClick={() => handleToggle(child, !childEffectiveEnabled)}
                          testId={`feature-toggle-${child.id}`}
                          label={child.label}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Orthogonal Clarity Note: Toggles (Your Choice) vs Progression Unlocks */}
      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-start gap-2.5 text-[11px] text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
        <span>
          <strong>Feature Toggles vs. Progression Unlocks:</strong> These switches reflect your personal workspace layout choice and work independently of crucible day-based progression unlocks (or <code className="font-mono">UNLOCK_ALL</code>). Resetting training data keeps your toggles unchanged unless you explicitly check &ldquo;Also reset settings&rdquo;.
        </span>
      </div>
    </div>
  );
}
