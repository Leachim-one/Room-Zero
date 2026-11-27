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
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6 shadow-[var(--shadow-sm)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Weekly Review &amp; Program Evolution
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Deterministic adaptations applied from your post-workout feedback and recovery data.
            </p>
          </div>
        </div>

        {consistency && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <span className="text-xs text-[var(--text-secondary)]">4-wk consistency:</span>
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums font-semibold border ${
                consistency.scorePercent >= 80
                  ? 'bg-[var(--success-soft)] text-[var(--success)] border-[var(--success-border)]'
                  : 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]'
              }`}
            >
              {consistency.scorePercent}% ({consistency.status})
            </span>
          </div>
        )}
      </div>

      {/* Program Summary */}
      <p className="text-xs font-mono text-[var(--text-secondary)]">
        {summary}
      </p>

      {/* Changes Applied in Weekly Plan */}
      <div className="space-y-3">
        <h4 className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          Plan adaptations &amp; rationale
        </h4>

        {changesApplied.length === 0 ? (
          <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            Baseline calibration maintained. Complete follow-along sessions and submit post-workout feedback to trigger progressive overload.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {changesApplied.map((ch, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                  ch.action === 'progressed'
                    ? 'bg-[var(--success-soft)] border-[var(--success-border)]'
                    : ch.action === 'regressed'
                    ? 'bg-[var(--warning-soft)] border-[var(--warning-border)]'
                    : ch.action === 'swapped'
                    ? 'bg-[var(--info-soft)] border-[var(--info-border)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1 min-w-0">
                    {ch.action === 'progressed' && <ArrowUpRight className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />}
                    {ch.action === 'regressed' && <ArrowDownRight className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" />}
                    <span className="truncate">{ch.exerciseName || ch.exerciseKey}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-mono font-semibold uppercase shrink-0 ${
                      ch.action === 'progressed'
                        ? 'bg-[var(--bg-surface)] text-[var(--success)]'
                        : ch.action === 'regressed'
                        ? 'bg-[var(--bg-surface)] text-[var(--warning)]'
                        : 'bg-[var(--bg-surface)] text-[var(--info)]'
                    }`}
                  >
                    {ch.action}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {ch.reason}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Instructor Commentary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
        {/* Mentor Voice */}
        <div className="p-4 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--accent)]">
              The Mentor — 1% Better
            </span>
          </div>
          <p className="text-xs text-[var(--text-primary)] leading-relaxed italic">
            &quot;{mentorComment || 'Consistency compounds. Focus on crisp mechanical execution and full range of motion.'}&quot;
          </p>
        </div>

        {/* Drill Instructor Voice */}
        <div
          className={`p-4 rounded-xl border space-y-2 ${
            drillInstructorSilent
              ? 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] opacity-75'
              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full shrink-0 ${drillInstructorSilent ? 'bg-[var(--text-muted)]' : 'bg-[var(--danger)]'}`} />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Drill Instructor — The Standard
              </span>
            </div>
            {drillInstructorSilent && (
              <span className="text-xs text-[var(--text-secondary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 rounded-md">
                Standing down for rest
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed italic">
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
