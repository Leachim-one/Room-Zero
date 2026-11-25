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
  underloaded: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  balanced: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  high: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  overload: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

const BAR_COLORS = {
  sky: 'bg-sky-500',
  amber: 'bg-amber-500',
  indigo: 'bg-indigo-500',
  orange: 'bg-orange-500',
  emerald: 'bg-emerald-500',
  rose: 'bg-rose-500',
};

export default function CrucibleIndexCard({ crucibleIndex, loading = false }) {
  const [explainOpen, setExplainOpen] = useState(false);

  if (loading && !crucibleIndex) {
    return (
      <div
        data-testid="crucible-index-card"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 animate-pulse space-y-4"
      >
        <div className="h-5 w-44 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-28 w-full rounded-xl bg-slate-100 dark:bg-slate-900" />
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
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-5 sm:p-6 shadow-card space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-orange-500 shrink-0" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
            Crucible Pressure Index
          </h2>
          <span
            data-testid="crucible-band-badge"
            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${BAND_PILLS[idx.band] || BAND_PILLS.balanced}`}
          >
            {idx.bandLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <TrendIcon className="w-3.5 h-3.5" />
            <span>
              {idx.trend?.deltaPts > 0 ? `+${idx.trend.deltaPts}` : idx.trend?.deltaPts || 0} vs 7d
            </span>
          </span>
          <button
            type="button"
            data-testid="crucible-what-is-this-btn"
            onClick={() => setExplainOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-sky-400 text-[11px] text-slate-600 dark:text-slate-300"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-500" />
            <span>What is this?</span>
            {explainOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {explainOpen && (
        <div
          data-testid="crucible-what-is-this-panel"
          className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-slate-700 dark:text-slate-200 space-y-1.5"
        >
          <div className="font-semibold text-sky-800 dark:text-sky-300">
            Plain-Language Formula (0–100 Composite)
          </div>
          <p className="leading-relaxed">
            The Crucible Pressure Index combines your real workload across active Room Zero modules — CS pace & revisions (28%), Cognitive Drills (16%), Languages (16%), Body Forge workouts (16%), Chess tactics (12%), and 72h Calendar commitments (12%). Disabled modules are excluded automatically and remaining weights renormalize to 100%.
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Safety rule: If sleep is under 7 hours or wellbeing logs high soreness/fatigue, advice always shifts toward recovery instead of pushing harder.
          </p>
        </div>
      )}

      {idx.recoveryGuardrailActive && (
        <div
          data-testid="crucible-recovery-banner"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
          <div>
            <div className="font-semibold">Recovery Guardrail Active</div>
            <p className="text-[11px] mt-0.5">{idx.advice}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        <div className="sm:col-span-4 flex flex-col items-center justify-center">
          <PressureGauge
            value={idx.score}
            max={100}
            label={`${idx.score} / 100`}
            sublabel={idx.bandLabel}
            size={164}
          />
          {!idx.recoveryGuardrailActive && (
            <p className="text-[11px] text-slate-600 dark:text-slate-300 text-center mt-2 leading-snug">
              {idx.advice}
            </p>
          )}
        </div>

        <div className="sm:col-span-8 space-y-2.5" data-testid="crucible-module-bars">
          {(idx.breakdown || []).map((mod) => (
            <div key={mod.key} data-testid={`crucible-bar-${mod.key}`} className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {mod.label}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    ({mod.normalizedWeightPct}% weight)
                  </span>
                </div>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0">
                  {mod.score}/100
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${BAR_COLORS[mod.accentColor] || 'bg-sky-500'}`}
                  style={{ width: `${Math.max(4, mod.score)}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {mod.summary}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
