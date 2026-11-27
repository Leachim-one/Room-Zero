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
      className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
          checked
            ? 'bg-[var(--accent)] border-[var(--accent)]'
            : 'bg-[var(--bg-inset)] border-[var(--border-default)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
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
      className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <SlidersHorizontal className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
              Modules and Features
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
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
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] text-[var(--accent)] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 shrink-0 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Enable All</span>
          </button>
        )}
      </div>

      {/* Live Navigation Preview */}
      <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
          <span>Live Navigation Preview</span>
          <span className="tabular-nums">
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
              className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
            >
              {item.label}
            </span>
          ))}
          <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-inset)] text-xs text-[var(--text-muted)]">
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
              className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {group.label}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                      {group.category}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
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
                <div className="pl-3 sm:pl-4 pt-2.5 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {group.children.map((child) => {
                    const childEffectiveEnabled = isFeatureEnabled(child.id);
                    const disabledReason = !parentEnabled
                      ? `Turn on ${group.label} first`
                      : null;
                    return (
                      <div
                        key={child.id}
                        data-testid={`feature-item-${child.id}`}
                        className={`p-3 rounded-xl border flex items-start justify-between gap-2 transition-opacity ${
                          parentEnabled
                            ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] opacity-75'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {child.shortLabel || child.label}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] leading-snug mt-0.5">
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
      <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <span className="leading-relaxed">
          <strong className="text-[var(--text-primary)]">Feature Toggles vs. Progression Unlocks:</strong> These switches reflect your personal workspace layout choice and work independently of crucible day-based progression unlocks (or <code className="font-mono">UNLOCK_ALL</code>). Resetting training data keeps your toggles unchanged unless you explicitly check &ldquo;Also reset settings&rdquo;.
        </span>
      </div>
    </div>
  );
}
