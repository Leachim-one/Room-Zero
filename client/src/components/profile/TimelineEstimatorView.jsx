import React from 'react';
import {
  Calendar,
  Clock,
  Compass,
  CheckCircle2,
  AlertTriangle,
  Info,
  Flame,
  ArrowRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

export const TimelineEstimatorView = ({ timeline, units = 'metric' }) => {
  if (!timeline) return null;

  const isImperial = units === 'imperial';
  const unitLabel = isImperial ? 'lbs' : 'kg';
  const toDisplayUnit = (kg) => (kg ? (isImperial ? Math.round(kg * 2.20462 * 10) / 10 : kg) : 0);

  const {
    primaryGoal,
    currentWeight,
    targetWeight,
    currentBmi,
    targetBmi,
    pausedForSafety,
    safetyWarning,
    rates,
    estimates,
    assumptions,
    milestones,
    isMultiYear,
    multiYearNotice,
    stages,
  } = timeline;

  const isTierProgression = rates?.unit === 'tier-progression';
  const formatRate = (rate) => {
    if (rate == null) return '--';
    if (isTierProgression) return `${rate} tier/wk`;
    return `~${toDisplayUnit(rate)} ${unitLabel}/wk`;
  };
  const formatWeeks = (weeks) => (weeks != null ? `~${weeks}` : '--');

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <h3 className="font-bold text-lg flex items-center gap-2 text-[var(--text-primary)]">
            <Compass className="w-5 h-5 text-[var(--accent)] shrink-0" />
            Realistic Timeline &amp; Milestones Roadmap
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Deterministic projections based on physiological adaptation rates and conservative weekly limits.
          </p>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-semibold self-start sm:self-auto shrink-0">
          Goal: {primaryGoal?.replace('_', ' ').toUpperCase()}
        </div>
      </div>

      {/* Underweight Clinical Caution / Deficit Pause */}
      {pausedForSafety ? (
        <div
          data-testid="timeline-safety-paused"
          className="p-5 rounded-2xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--text-primary)] text-xs flex items-start gap-3"
        >
          <ShieldCheck className="w-5 h-5 text-[var(--warning)] shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <div className="font-bold text-sm text-[var(--warning)]">Deficit Targets &amp; Weight-Loss Milestones Paused for Safety</div>
            <p className="text-[var(--text-primary)]">{safetyWarning}</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Your wellbeing comes before scale projections. Shift focus toward nourishing balanced meals, restorative sleep, and progressive skill practice, or review your goal weight with a qualified clinician.
            </p>
          </div>
        </div>
      ) : (
        <>
          {safetyWarning && (
            <div className="p-4 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--text-primary)] text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[var(--warning)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-[var(--warning)]">Health &amp; Safety Priority Notice</div>
                <p className="text-[var(--text-secondary)]">{safetyWarning}</p>
              </div>
            </div>
          )}

          {/* Fast / Likely / Slow Estimate Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* Fast Pace */}
            <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>Fast pace</span>
                <span className="text-[var(--success)] font-mono font-bold">{formatRate(rates?.fastRate)}</span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {formatWeeks(estimates?.fastWeeks)} <span className="text-sm font-semibold font-sans text-[var(--text-secondary)]">weeks</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Optimal recovery, high adherence, peak sleep kinetics.
              </p>
            </div>

            {/* Likely Realistic Pace (Highlighted) */}
            <div className="p-4 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent)]">
                <span>Most likely pace</span>
                <span className="font-mono font-bold">{formatRate(rates?.likelyRate)}</span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[var(--accent)]">
                {formatWeeks(estimates?.likelyWeeks)} <span className="text-sm font-semibold font-sans text-[var(--accent)]">weeks</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] font-medium">
                Sustainable trajectory with scheduled deloads and routine life demands.
              </p>
            </div>

            {/* Slow / Conservative Pace */}
            <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>Conservative pace</span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">{formatRate(rates?.slowRate)}</span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {formatWeeks(estimates?.slowWeeks)} <span className="text-sm font-semibold font-sans text-[var(--text-secondary)]">weeks</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Gradual adaptation protecting joints and preserving high cognitive energy.
              </p>
            </div>
          </div>

          {/* Multi-Year Marathon Transformation Phased Stages */}
          {isMultiYear && stages && stages.length > 0 && (
            <div className="p-5 rounded-2xl bg-[var(--info-soft)] border border-[var(--info-border)] space-y-3">
              <div className="flex items-start gap-2.5 text-[var(--text-primary)] text-xs">
                <Sparkles className="w-4 h-4 text-[var(--info)] shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold text-[var(--info)]">Multi-Stage Transformation Architecture:</strong>{' '}
                  <span className="text-[var(--text-secondary)]">{multiYearNotice}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {stages.map((stg) => (
                  <div
                    key={stg.stageNumber}
                    className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1 text-xs"
                  >
                    <div className="font-semibold text-[var(--info)] flex items-center justify-between gap-2">
                      <span>{stg.title}</span>
                      <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">{stg.weeksDuration} wks</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">{stg.focus}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4-Week Milestone Roadmap */}
          {milestones?.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--accent)] shrink-0" />
                4-Week Milestone Checkpoints
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {milestones.map((ms) => (
                  <div
                    key={ms.week}
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 hover:border-[var(--accent-border)] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold">
                        Week {ms.week}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                        {toDisplayUnit(ms.projectedWeight)} {unitLabel}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {ms.benchmark}
                    </div>

                    <div className="text-xs text-[var(--text-secondary)]">
                      {ms.milestoneFocus}
                    </div>

                    <div className="pt-2 border-t border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-secondary)] flex items-center justify-between">
                      <span className="font-sans">Adaptive volume scale:</span>
                      <span className="font-semibold text-[var(--accent)]">
                        {ms.projectedVolumeScale}x
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Transparent Assumptions & Safety Guardrails */}
      <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2 text-xs">
        <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
          <Info className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          Model Assumptions &amp; Scientific Safety Basis
        </div>
        <ul className="space-y-1 text-[var(--text-secondary)] list-disc list-inside">
          {assumptions?.map((assump, idx) => (
            <li key={idx}>{assump}</li>
          ))}
        </ul>
        <p className="text-xs text-[var(--text-secondary)] italic pt-1">
          * Antigravity never promises fixed clinical outcomes. Deterministic models re-estimate continually as new weight logs and workout performance are recorded.
        </p>
      </div>
    </div>
  );
};

export default TimelineEstimatorView;
