import React, { useState } from 'react';
import {
  Activity,
  HelpCircle,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  Minus,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { PressureGauge } from './PressureGauge';

const BAND_PILLS = {
  underloaded: 'bg-[var(--info-soft)] text-[var(--info)] border-[var(--border-subtle)]',
  balanced: 'bg-[var(--success-soft)] text-[var(--success)] border-[var(--border-subtle)]',
  high: 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--border-subtle)]',
  overload: 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--border-subtle)]',
};

const BREAKDOWN_STORAGE_KEY = 'rz_crucible_breakdown_open';

export default function CrucibleIndexCard({ crucibleIndex, loading = false }) {
  const [explainOpen, setExplainOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem(BREAKDOWN_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleBreakdown = () => {
    setBreakdownOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(BREAKDOWN_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  if (loading && !crucibleIndex) {
    return (
      <div
        data-testid="crucible-index-card"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 animate-pulse space-y-4"
      >
        <div className="h-5 w-44 rounded bg-[var(--bg-elevated)]" />
        <div className="h-28 w-full rounded-[10px] bg-[var(--bg-inset)]" />
      </div>
    );
  }

  const idx = crucibleIndex || {
    score: 25,
    band: 'underloaded',
    bandLabel: 'Underloaded',
    advice: 'Log a focus session or training block to compute your full multi-module load.',
    recoveryGuardrailActive: false,
    recoveryReasons: [],
    trend: { direction: 'steady', deltaPts: 0 },
    breakdown: [],
  };

  const TrendIcon =
    idx.trend?.direction === 'up'
      ? TrendingUp
      : idx.trend?.direction === 'down'
      ? TrendingDown
      : Minus;

  return (
    <div
      data-testid="crucible-index-card"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-[var(--shadow-sm)] space-y-4 sm:space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Activity className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)] tracking-tight">
            Crucible Pressure Index
          </h2>
          <span
            data-testid="crucible-band-badge"
            className={`px-2.5 py-0.5 rounded-[6px] border text-xs font-semibold ${BAND_PILLS[idx.band] || BAND_PILLS.balanced}`}
          >
            {idx.bandLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[var(--text-secondary)]">
            <TrendIcon className="w-3.5 h-3.5" />
            <span>
              {idx.trend?.deltaPts > 0 ? `+${idx.trend.deltaPts}` : idx.trend?.deltaPts || 0} vs 7d
            </span>
          </span>
          <button
            type="button"
            data-testid="crucible-what-is-this-btn"
            onClick={() => setExplainOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-[var(--info)] shrink-0" />
            <span>What is this?</span>
            {explainOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {explainOpen && (
        <div
          data-testid="crucible-what-is-this-panel"
          className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 text-xs sm:text-sm text-[var(--text-primary)] space-y-2"
        >
          <div className="font-semibold text-[var(--text-primary)]">
            Plain-Language Formula (0–100 Composite)
          </div>
          <p className="leading-relaxed text-[var(--text-secondary)]">
            The Crucible Pressure Index combines your real workload across active Room Zero modules — CS pace & revisions (28%), Cognitive Drills (16%), Languages (16%), Body Forge workouts (16%), Chess tactics (12%), and 72h Calendar commitments (12%). Disabled modules are excluded automatically and remaining weights renormalize to 100%.
          </p>
          <p className="text-xs text-[var(--text-tertiary)]">
            Safety rule: If sleep is under 7 hours or wellbeing logs high soreness/fatigue, advice always shifts toward recovery instead of pushing harder.
          </p>
        </div>
      )}

      {idx.recoveryGuardrailActive && (
        <div
          data-testid="crucible-recovery-banner"
          className="rounded-[12px] border border-[var(--border-default)] bg-[var(--warning-soft)] p-3.5 flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-[var(--warning)] mt-0.5" />
          <div>
            <div className="font-semibold">Recovery Guardrail Active</div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">{idx.advice}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-4 flex flex-col items-center justify-center">
          <PressureGauge
            value={idx.score}
            max={100}
            label={`${idx.score} / 100`}
            sublabel={idx.bandLabel}
            size={164}
          />
          {!idx.recoveryGuardrailActive && (
            <p className="text-xs text-[var(--text-secondary)] text-center mt-2 leading-relaxed">
              {idx.advice}
            </p>
          )}
        </div>

        <div className="md:hidden w-full">
          <button
            type="button"
            data-testid="crucible-breakdown-toggle"
            aria-expanded={breakdownOpen}
            onClick={toggleBreakdown}
            className="w-full min-h-[48px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-2 transition-colors"
          >
            <span>Breakdown ({(idx.breakdown || []).length} modules)</span>
            {breakdownOpen ? <ChevronUp className="w-4 h-4 text-[var(--text-secondary)]" /> : <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />}
          </button>
        </div>

        <div
          className={`md:col-span-8 space-y-3 ${breakdownOpen ? 'block' : 'hidden md:block'}`}
          data-testid="crucible-module-bars"
        >
          {(idx.breakdown || []).map((mod) => (
            <div key={mod.key} data-testid={`crucible-bar-${mod.key}`} className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {mod.label}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[var(--text-tertiary)] shrink-0">
                    ({mod.normalizedWeightPct}% weight)
                  </span>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)] shrink-0">
                  {mod.score}/100
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    mod.score >= 50 ? 'bg-[var(--accent)]' : 'bg-[var(--text-secondary)]'
                  }`}
                  style={{ width: `${Math.max(4, mod.score)}%` }}
                />
              </div>
              <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {mod.summary}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
