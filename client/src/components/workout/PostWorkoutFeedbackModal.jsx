import React, { useState } from 'react';
import { Star, ShieldAlert, HeartHandshake, CheckCircle2, ChevronRight, Zap, HelpCircle } from 'lucide-react';
import {
  computeDurationWeightedRPE,
  computeFosterTrainingLoad,
  EXERTION_HELP_COPY,
} from '../../utils/exertion.js';

const BODY_AREAS = [
  'wrists',
  'shoulders',
  'elbows',
  'lower_back',
  'knees',
  'ankles',
  'neck',
  'hips',
  'chest',
  'other',
];

export const PostWorkoutFeedbackModal = ({
  isOpen,
  session,
  onSubmitFeedback,
  isSubmitting = false,
}) => {
  if (!isOpen || !session) return null;

  const exercises = session.exercises || [];

  // Feedback states per exercise
  const [exerciseFeedbacks, setExerciseFeedbacks] = useState(() => {
    const initial = {};
    for (const ex of exercises) {
      initial[ex.exerciseKey] = {
        exerciseKey: ex.exerciseKey,
        name: ex.name,
        difficulty: 'right', // 'too_easy', 'right', 'too_hard'
        enjoyment: 4,
        discomfort: 'none', // 'none', 'mild', 'sharp'
        discomfortArea: 'wrists',
        completedReps: 'yes', // 'yes', 'mostly', 'no'
      };
    }
    return initial;
  });

  const [overallRPE, setOverallRPE] = useState(() =>
    computeDurationWeightedRPE(exercises, session.overallRPE || 7)
  );
  const [overallEnergy, setOverallEnergy] = useState(3);
  const [notes, setNotes] = useState(session.notes || '');
  const [showExertionHelp, setShowExertionHelp] = useState(false);

  const fosterTrainingLoad = computeFosterTrainingLoad(overallRPE, session.durationMin || 30);

  const updateExField = (exKey, field, val) => {
    setExerciseFeedbacks((prev) => ({
      ...prev,
      [exKey]: {
        ...prev[exKey],
        [field]: val,
      },
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      sessionId: session._id,
      overallRPE,
      overallEnergy,
      exerciseFeedbacks: Object.values(exerciseFeedbacks),
      notes,
    };
    onSubmitFeedback(payload);
  };

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="w-full max-w-2xl rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 shadow-[var(--shadow-lg)] space-y-5 max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="pb-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-bold text-base text-[var(--text-primary)]">
                  Post-Workout Adaptation Survey
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Takes under 30 seconds. Your biomechanical feedback directly tunes next week&apos;s exercises.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-[var(--accent)] font-semibold px-2.5 py-1 rounded-md bg-[var(--accent-soft)]">
              Deterministic
            </span>
          </div>
        </div>

        {/* Scrollable Questions Form */}
        <form id="post-workout-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-5 pr-1">
          {/* Per-Exercise Evaluation Cards */}
          <div className="space-y-4">
            <span className="text-xs font-semibold text-[var(--text-secondary)] block">
              1. Exercise-by-exercise form &amp; cadence
            </span>

            {exercises.map((ex) => {
              const fb = exerciseFeedbacks[ex.exerciseKey] || {};

              return (
                <div
                  key={ex.exerciseKey}
                  data-testid={`feedback-card-${ex.exerciseKey}`}
                  className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm font-bold text-[var(--text-primary)]">
                      {ex.name}
                    </strong>
                    <div className="flex items-center flex-wrap gap-1.5 text-xs font-mono">
                      {ex.exerciseEffort != null && (
                        <span className="px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                          Effort {ex.exerciseEffort}/10
                        </span>
                      )}
                      {ex.formBrokeDown && (
                        <span className="px-2 py-0.5 rounded bg-[var(--danger-soft)] text-[var(--danger)] font-semibold">
                          Form broke down
                        </span>
                      )}
                      {ex.verificationStatus === 'unverified_as_prescribed' && (
                        <span className="px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)] font-semibold">
                          Unverified: as prescribed
                        </span>
                      )}
                      <span className="text-[var(--text-secondary)] font-sans">{ex.muscleGroup}</span>
                    </div>
                  </div>

                  {/* Difficulty Chips */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)] block">
                      Perceived difficulty:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        { key: 'too_easy', label: 'Too Easy (Progress)' },
                        { key: 'right', label: 'Right on Target' },
                        { key: 'too_hard', label: 'Too Hard (Regress)' },
                      ].map((d) => (
                        <button
                          key={d.key}
                          type="button"
                          data-testid={`diff-btn-${ex.exerciseKey}-${d.key}`}
                          onClick={() => updateExField(ex.exerciseKey, 'difficulty', d.key)}
                          className={`min-h-[44px] py-2 px-3 rounded-xl text-center font-semibold text-xs border transition-colors ${
                            fb.difficulty === d.key
                              ? d.key === 'too_easy'
                                ? 'bg-[var(--success)] text-[var(--accent-fg)] border-[var(--success)]'
                                : d.key === 'too_hard'
                                ? 'bg-[var(--warning)] text-[var(--accent-fg)] border-[var(--warning)]'
                                : 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Discomfort & Pain Guardrail */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)] block">
                      Joint / tissue discomfort:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        { key: 'none', label: 'None' },
                        { key: 'mild', label: 'Mild Fatigue' },
                        { key: 'sharp', label: 'Sharp Pain (Alert)' },
                      ].map((dc) => (
                        <button
                          key={dc.key}
                          type="button"
                          data-testid={`discomfort-btn-${ex.exerciseKey}-${dc.key}`}
                          onClick={() => updateExField(ex.exerciseKey, 'discomfort', dc.key)}
                          className={`min-h-[44px] py-2 px-3 rounded-xl text-center font-semibold text-xs border transition-colors ${
                            fb.discomfort === dc.key
                              ? dc.key === 'sharp'
                                ? 'bg-[var(--danger)] text-[var(--accent-fg)] border-[var(--danger)]'
                                : dc.key === 'mild'
                                ? 'bg-[var(--warning)] text-[var(--accent-fg)] border-[var(--warning)]'
                                : 'bg-[var(--success)] text-[var(--accent-fg)] border-[var(--success)]'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {dc.label}
                        </button>
                      ))}
                    </div>

                    {/* Discomfort Area Dropdown if mild or sharp */}
                    {fb.discomfort !== 'none' && (
                      <div className="pt-2 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-[var(--danger)] font-semibold">Location:</span>
                        <select
                          value={fb.discomfortArea}
                          onChange={(e) => updateExField(ex.exerciseKey, 'discomfortArea', e.target.value)}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                          {BODY_AREAS.map((area) => (
                            <option key={area} value={area}>
                              {area.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Enjoyment Stars (1-5) & Completed Reps */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="text-xs text-[var(--text-secondary)]">Enjoyment:</span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => updateExField(ex.exerciseKey, 'enjoyment', star)}
                            className={`min-h-[44px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                              fb.enjoyment >= star ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'
                            }`}
                            aria-label={`Rate enjoyment ${star} out of 5`}
                          >
                            <Star className="w-4 h-4 fill-current" />
                          </button>
                        ))}
                      </div>
                      {fb.enjoyment <= 2 && (
                        <span className="text-xs font-medium text-[var(--info)] bg-[var(--info-soft)] px-2 py-0.5 rounded-md">
                          Will Swap
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs text-[var(--text-secondary)]">Reps:</span>
                      {['yes', 'mostly', 'no'].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => updateExField(ex.exerciseKey, 'completedReps', val)}
                          className={`min-h-[44px] px-3 py-1 rounded-xl text-xs font-semibold uppercase border transition-colors ${
                            fb.completedReps === val
                              ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {val}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. Overall Session Exertion & Energy */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-4">
            <span className="text-xs font-semibold text-[var(--text-secondary)] block">
              2. Overall exertion &amp; energy
            </span>

            {/* RPE Selector (1-10) + Foster Training Load */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Overall Session RPE (Duration-Weighted Prefill · 1-tap edit):
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowExertionHelp((p) => !p)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
                    title="How Exertion & Foster Load Work"
                    aria-label="How Exertion and Foster Load Work"
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2 font-mono tabular-nums font-semibold">
                  <span className="text-[var(--accent)]">{overallRPE} / 10</span>
                  <span className="px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-xs">
                    Load: {fosterTrainingLoad} AU
                  </span>
                </div>
              </div>
              {showExertionHelp && (
                <div className="p-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-xs text-[var(--text-secondary)] space-y-1">
                  <p className="font-semibold text-[var(--text-primary)]">{EXERTION_HELP_COPY.title}</p>
                  <p>{EXERTION_HELP_COPY.whyTwoLevels}</p>
                </div>
              )}
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setOverallRPE(n)}
                    className={`min-h-[44px] rounded-xl text-xs font-mono font-semibold border transition-colors ${
                      overallRPE === n
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Energy Level (1-5) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Post-workout energy level:
                </span>
                <span className="font-mono tabular-nums font-semibold text-[var(--info)]">{overallEnergy} / 5</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { lvl: 1, label: 'Depleted' },
                  { lvl: 2, label: 'Low' },
                  { lvl: 3, label: 'Steady' },
                  { lvl: 4, label: 'High' },
                  { lvl: 5, label: 'Surging' },
                ].map((e) => (
                  <button
                    key={e.lvl}
                    type="button"
                    onClick={() => setOverallEnergy(e.lvl)}
                    className={`min-h-[44px] rounded-xl text-center font-semibold text-xs border transition-colors ${
                      overallEnergy === e.lvl
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {e.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Note */}
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                Optional notes for next session tuning:
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Felt strong balance on pistol squats, clean lockout."
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-subtle)] shrink-0">
          <button
            type="submit"
            form="post-workout-form"
            data-testid="submit-post-workout-feedback-btn"
            disabled={isSubmitting}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <span>{isSubmitting ? 'Tuning Program...' : 'Submit Feedback & Adapt Plan'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default PostWorkoutFeedbackModal;
