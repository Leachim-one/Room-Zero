import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Blocks,
  RotateCcw,
  Info,
  Target,
  Wallet,
  BookOpen,
  FlaskConical,
  ArrowUpRight,
} from 'lucide-react';
import { getParentFeatureGroups } from '../config/featureRegistry';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useModuleRegistry } from '../modules/navigation/ModuleRegistryContext';
import { useToast } from '../context/ToastContext';

const EXPANSION_ICON_MAP = {
  Target,
  Wallet,
  BookOpen,
  FlaskConical,
};

function ModuleSwitch({ checked, disabled, onClick, testId, label }) {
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
    isFeatureEnabled,
    setFeatureEnabled,
    enableAllFeatures,
    saving: featureSaving,
  } = useFeatureToggles();
  const {
    expansionModules,
    visibleNavItems: previewNavItems,
    setModuleEnabled,
    saving: moduleSaving,
  } = useModuleRegistry();
  const toast = useToast();

  const saving = featureSaving || moduleSaving;
  const parentGroups = useMemo(() => getParentFeatureGroups(), []);

  const trainingGroups = useMemo(
    () => parentGroups.filter((g) => g.id !== 'cs.opportunities'),
    [parentGroups]
  );
  const careerFeatureGroups = useMemo(
    () => parentGroups.filter((g) => g.id === 'cs.opportunities'),
    [parentGroups]
  );

  // Deduplicate: 'igbo_studio' maps to 'languages.igbo', already displayed under Languages children
  const standaloneExpansionModules = useMemo(
    () => (expansionModules || []).filter((m) => m.id !== 'igbo_studio'),
    [expansionModules]
  );

  const anyDisabled =
    disabledFeatureIds.length > 0 || standaloneExpansionModules.some((m) => !m.enabled);

  const handleFeatureToggle = async (feat, nextEnabled) => {
    const ok = await setFeatureEnabled(feat.id, nextEnabled);
    if (ok) {
      toast.success(
        nextEnabled
          ? `${feat.label} turned on.`
          : `${feat.label} turned off. Your saved data is preserved.`
      );
    }
  };

  const handleExpansionToggle = async (mod) => {
    const nextEnabled = !mod.enabled;
    const ok = await setModuleEnabled(mod.flagKey, nextEnabled);
    if (ok) {
      toast.success(
        nextEnabled
          ? `${mod.label} turned on.`
          : `${mod.label} turned off. Hidden from navbar and saved data is preserved.`
      );
    }
  };

  const handleEnableAll = async () => {
    const okFeatures = disabledFeatureIds.length > 0 ? await enableAllFeatures() : true;
    let okExp = true;
    for (const mod of standaloneExpansionModules) {
      if (!mod.enabled) {
        const res = await setModuleEnabled(mod.flagKey, true);
        if (!res) okExp = false;
      }
    }
    if (okFeatures && okExp) {
      toast.success('All modules and sections turned back on.');
    }
  };

  return (
    <section
      data-testid="settings-features-card"
      aria-labelledby="settings-modules-heading"
      className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Blocks className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <h2
              id="settings-modules-heading"
              className="text-base font-bold text-[var(--text-primary)] font-display"
            >
              Modules
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              Manage every module and sub-section across the navbar, Dashboard, Calendar, and mentor context without losing any saved data.
            </p>
          </div>
        </div>

        {anyDisabled && (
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

      {/* Single Live Navigation Preview honoring Navigation Law */}
      <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] font-medium">
          <span>Active Navigation Preview (Dashboard first · Treasury beside Calendar · Calendar last)</span>
          <span className="tabular-nums font-mono">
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
              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                item.pinned
                  ? 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)]'
                  : item.source === 'expansion'
                  ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--accent-text)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </span>
          ))}
          <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-inset)] text-xs text-[var(--text-muted)]">
            Settings
          </span>
        </div>
      </div>

      {/* Group 1: Core Training & Skill Modules (with Sub-Features) */}
      <div className="space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] px-1">
          Core Training &amp; Skill Modules
        </div>
        {trainingGroups.map((group) => {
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

                <ModuleSwitch
                  checked={parentEnabled}
                  disabled={saving}
                  onClick={() => handleFeatureToggle(group, !parentEnabled)}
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

                        <ModuleSwitch
                          checked={childEffectiveEnabled}
                          disabled={!parentEnabled || saving}
                          onClick={() => handleFeatureToggle(child, !childEffectiveEnabled)}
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

      {/* Group 2: Reading, Career & Personal Modules */}
      <div className="space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] px-1">
          Reading, Career &amp; Personal Modules
        </div>

        {careerFeatureGroups.map((group) => {
          const enabled = isFeatureEnabled(group.id);
          return (
            <div
              key={group.id}
              data-testid={`feature-group-${group.id}`}
              className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-start sm:items-center justify-between gap-4"
            >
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
              <ModuleSwitch
                checked={enabled}
                disabled={saving}
                onClick={() => handleFeatureToggle(group, !enabled)}
                testId={`feature-toggle-${group.id}`}
                label={group.label}
              />
            </div>
          );
        })}

        {standaloneExpansionModules.map((mod) => {
          const IconComp = EXPANSION_ICON_MAP[mod.icon] || Blocks;
          const placementNote =
            mod.id === 'treasury'
              ? 'Beside Calendar · Telegram /finance'
              : mod.defaultEnabled
              ? 'Default On'
              : 'Navbar Module';

          return (
            <div
              key={mod.id}
              data-testid={`module-row-${mod.id}`}
              className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-start sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--accent-text)] flex items-center justify-center shrink-0 mt-0.5">
                  <IconComp className="w-4 h-4" strokeWidth={1.8} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {mod.label}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                      {placementNote}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                    {mod.description}
                  </p>
                  {mod.enabled && (
                    <div className="mt-2">
                      <Link
                        to={mod.route}
                        data-testid={`module-open-${mod.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline no-underline"
                      >
                        <span>Open {mod.label}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              <ModuleSwitch
                checked={mod.enabled}
                disabled={saving}
                onClick={() => handleExpansionToggle(mod)}
                testId={`module-toggle-${mod.id}`}
                label={mod.label}
              />
            </div>
          );
        })}
      </div>

      {/* Unified Notes: Progression Unlocks + Navigation Law */}
      <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <span className="leading-relaxed">
          <strong className="text-[var(--text-primary)]">Toggles, Progression Unlocks &amp; Navigation Law:</strong>{' '}
          These switches reflect your workspace visibility choice independently of crucible progression unlocks (or <code className="font-mono">UNLOCK_ALL</code>) and never delete saved data. Core items stay pinned: Dashboard first, Calendar last, Treasury beside Calendar when enabled, and Igbo under Languages.
        </span>
      </div>
    </section>
  );
}
