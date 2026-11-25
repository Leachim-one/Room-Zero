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
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-bold text-lg flex items-center gap-2 text-slate-900 dark:text-white">
            <Compass className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            Realistic Timeline & Milestones Roadmap
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Deterministic projections based on physiological adaptation rates and conservative weekly limits.
          </p>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 text-xs font-bold self-start sm:self-auto">
          Goal: {primaryGoal?.replace('_', ' ').toUpperCase()}
        </div>
      </div>

      {/* Underweight Clinical Caution / Deficit Pause */}
      {pausedForSafety ? (
        <div
          data-testid="timeline-safety-paused"
          className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-3"
        >
          <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <div className="font-bold text-sm">Deficit Targets & Weight-Loss Milestones Paused for Safety</div>
            <p>{safetyWarning}</p>
            <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
              Your wellbeing comes before scale projections. Shift focus toward nourishing balanced meals, restorative sleep, and progressive skill practice, or review your goal weight with a qualified clinician.
            </p>
          </div>
        </div>
      ) : (
        <>
          {safetyWarning && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">Health & Safety Priority Notice</div>
                <p>{safetyWarning}</p>
              </div>
            </div>
          )}

          {/* Fast / Likely / Slow Estimate Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* Fast Pace */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <span>Fast Pace</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">{formatRate(rates?.fastRate)}</span>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {formatWeeks(estimates?.fastWeeks)} <span className="text-sm font-bold text-slate-400">weeks</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Optimal recovery, high adherence, peak sleep kinetics.
              </p>
            </div>

            {/* Likely Realistic Pace (Highlighted) */}
            <div className="p-4 rounded-xl bg-orange-500/10 border border-orange-500/30 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-orange-600 dark:text-orange-400 uppercase tracking-wider">
                <span>Most Likely Pace</span>
                <span className="font-bold">{formatRate(rates?.likelyRate)}</span>
              </div>
              <div className="text-2xl font-black text-orange-600 dark:text-orange-400">
                {formatWeeks(estimates?.likelyWeeks)} <span className="text-sm font-bold text-orange-400">weeks</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                Sustainable trajectory with scheduled deloads and routine life demands.
              </p>
            </div>

            {/* Slow / Conservative Pace */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <span>Conservative Pace</span>
                <span className="text-slate-400 font-bold">{formatRate(rates?.slowRate)}</span>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {formatWeeks(estimates?.slowWeeks)} <span className="text-sm font-bold text-slate-400">weeks</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Gradual adaptation protecting joints and preserving high cognitive energy.
              </p>
            </div>
          </div>

          {/* Multi-Year Marathon Transformation Phased Stages */}
          {isMultiYear && stages && stages.length > 0 && (
            <div className="p-5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-3">
              <div className="flex items-start gap-2.5 text-indigo-900 dark:text-indigo-200 text-xs">
                <Sparkles className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Multi-Stage Transformation Architecture:</strong>{' '}
                  {multiYearNotice}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                {stages.map((stg) => (
                  <div
                    key={stg.stageNumber}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-500/20 space-y-1 text-xs"
                  >
                    <div className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center justify-between">
                      <span>{stg.title}</span>
                      <span className="text-[11px] font-mono text-slate-400">{stg.weeksDuration} wks</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 text-[11px]">{stg.focus}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4-Week Milestone Roadmap */}
          {milestones?.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Calendar className="w-4 h-4 text-orange-500" />
                4-Week Milestone Checkpoints
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {milestones.map((ms) => (
                  <div
                    key={ms.week}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2 hover:border-orange-500/40 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-bold">
                        Week {ms.week}
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                        {toDisplayUnit(ms.projectedWeight)} {unitLabel}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {ms.benchmark}
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {ms.milestoneFocus}
                    </div>

                    <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 text-[10px] font-mono text-slate-400 flex items-center justify-between">
                      <span>Adaptive Volume Scale:</span>
                      <span className="font-bold text-orange-600 dark:text-orange-400">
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
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
        <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Info className="w-4 h-4 text-slate-400" />
          Model Assumptions & Scientific Safety Basis
        </div>
        <ul className="space-y-1 text-slate-600 dark:text-slate-400 list-disc list-inside">
          {assumptions?.map((assump, idx) => (
            <li key={idx}>{assump}</li>
          ))}
        </ul>
        <p className="text-[11px] text-slate-400 italic pt-1">
          * Antigravity never promises fixed clinical outcomes. Deterministic models re-estimate continually as new weight logs and workout performance are recorded.
        </p>
      </div>
    </div>
  );
};

export default TimelineEstimatorView;
