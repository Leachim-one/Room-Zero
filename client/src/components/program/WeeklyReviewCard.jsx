import React from 'react';
import { MessageSquare, Shield, Award, AlertCircle, ArrowUpRight, ArrowDownRight, RefreshCw } from 'lucide-react';

export const WeeklyReviewCard = ({ weeklyReview, consistency }) => {
  if (!weeklyReview) return null;

  const {
    summary = '',
    changesApplied = [],
    mentorComment = '',
    drillInstructorComment = '',
    drillInstructorSilent = false,
  } = weeklyReview;

  return (
    <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              Weekly Crucible Review & Program Evolution
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Deterministic adaptations applied from your post-workout feedback and recovery data.
            </p>
          </div>
        </div>

        {consistency && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-400">4-Wk Consistency:</span>
            <span
              className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold border ${
                consistency.scorePercent >= 80
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
              }`}
            >
              {consistency.scorePercent}% ({consistency.status})
            </span>
          </div>
        )}
      </div>

      {/* Program Summary */}
      <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
        {summary}
      </p>

      {/* Changes Applied in Weekly Plan */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5 text-orange-500" />
          Plan Adaptations & Rationale
        </h4>

        {changesApplied.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Baseline calibration maintained. Complete follow-along sessions and submit post-workout feedback to trigger progressive overload.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {changesApplied.map((ch, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                  ch.action === 'progressed'
                    ? 'bg-emerald-500/5 border-emerald-500/20'
                    : ch.action === 'regressed'
                    ? 'bg-amber-500/5 border-amber-500/20'
                    : ch.action === 'swapped'
                    ? 'bg-blue-500/5 border-blue-500/20'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                    {ch.action === 'progressed' && <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500" />}
                    {ch.action === 'regressed' && <ArrowDownRight className="w-3.5 h-3.5 text-amber-500" />}
                    {ch.exerciseName || ch.exerciseKey}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold uppercase ${
                      ch.action === 'progressed'
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                        : ch.action === 'regressed'
                        ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                        : 'bg-blue-500/20 text-blue-600 dark:text-blue-400'
                    }`}
                  >
                    {ch.action}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {ch.reason}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Instructor Commentary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        {/* Mentor Voice */}
        <div className="p-4 rounded-2xl bg-orange-500/5 dark:bg-orange-500/10 border border-orange-500/20 space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-orange-500" />
            <span className="text-xs font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider">
              The Mentor // 1% Better
            </span>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed italic">
            "{mentorComment || 'Consistency compounds. Focus on crisp mechanical execution and full range of motion.'}"
          </p>
        </div>

        {/* Drill Instructor Voice */}
        <div
          className={`p-4 rounded-2xl border space-y-2 ${
            drillInstructorSilent
              ? 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-60'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${drillInstructorSilent ? 'bg-slate-400' : 'bg-red-500'}`} />
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Drill Instructor // The Standard
              </span>
            </div>
            {drillInstructorSilent && (
              <span className="text-[10px] font-mono text-slate-400 bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded">
                Standing Down for Rest
              </span>
            )}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed italic">
            {drillInstructorSilent
              ? 'Stand down. Trainee recovery takes priority over high-density demands.'
              : `"${drillInstructorComment || 'The standard does not shift. Execute the reps with full lockouts.'}"`}
          </p>
        </div>
      </div>
    </div>
  );
};

export default WeeklyReviewCard;
