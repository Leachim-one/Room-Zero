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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-6 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="pb-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                <CheckCircle2 className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-black text-base text-slate-900 dark:text-white">
                  Post-Workout Adaptation Survey
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Takes &lt;30 seconds. Your biomechanical feedback directly tunes next week's exercises.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono text-orange-500 font-bold px-2.5 py-1 rounded-full bg-orange-500/10">
              Deterministic
            </span>
          </div>
        </div>

        {/* Scrollable Questions Form */}
        <form id="post-workout-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-5 pr-1">
          {/* Per-Exercise Evaluation Cards */}
          <div className="space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
              1. Exercise-by-Exercise Form & Cadence
            </span>

            {exercises.map((ex) => {
              const fb = exerciseFeedbacks[ex.exerciseKey] || {};

              return (
                <div
                  key={ex.exerciseKey}
                  data-testid={`feedback-card-${ex.exerciseKey}`}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm font-bold text-slate-900 dark:text-white">
                      {ex.name}
                    </strong>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono">
                      {ex.exerciseEffort != null && (
                        <span className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold">
                          Effort {ex.exerciseEffort}/10
                        </span>
                      )}
                      {ex.formBrokeDown && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 font-bold">
                          Form broke down
                        </span>
                      )}
                      {ex.verificationStatus === 'unverified_as_prescribed' && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 font-bold">
                          Unverified: as prescribed
                        </span>
                      )}
                      <span className="text-slate-400">{ex.muscleGroup}</span>
                    </div>
                  </div>

                  {/* Difficulty Chips */}
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Perceived Difficulty:
                    </span>
                    <div className="grid grid-cols-3 gap-2">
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
                          className={`py-2 px-2 rounded-xl text-center font-bold text-[11px] border transition-all ${
                            fb.difficulty === d.key
                              ? d.key === 'too_easy'
                                ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                                : d.key === 'too_hard'
                                ? 'bg-amber-600 text-white border-amber-500 shadow-sm'
                                : 'bg-blue-600 text-white border-blue-500 shadow-sm'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Discomfort & Pain Guardrail */}
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      Joint / Tissue Discomfort:
                    </span>
                    <div className="grid grid-cols-3 gap-2">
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
                          className={`py-1.5 px-2 rounded-xl text-center font-bold text-[11px] border transition-all ${
                            fb.discomfort === dc.key
                              ? dc.key === 'sharp'
                                ? 'bg-rose-600 text-white border-rose-500'
                                : dc.key === 'mild'
                                ? 'bg-amber-600 text-white border-amber-500'
                                : 'bg-emerald-600 text-white border-emerald-500'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {dc.label}
                        </button>
                      ))}
                    </div>

                    {/* Discomfort Area Dropdown if mild or sharp */}
                    {fb.discomfort !== 'none' && (
                      <div className="pt-2 animate-fadeIn flex items-center gap-2">
                        <span className="text-[11px] text-rose-500 font-bold">Location:</span>
                        <select
                          value={fb.discomfortArea}
                          onChange={(e) => updateExField(ex.exerciseKey, 'discomfortArea', e.target.value)}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono"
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
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-200/60 dark:border-slate-800/60">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Enjoyment:</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => updateExField(ex.exerciseKey, 'enjoyment', star)}
                            className={`p-1 rounded-lg transition-colors ${
                              fb.enjoyment >= star ? 'text-amber-400' : 'text-slate-300 dark:text-slate-700'
                            }`}
                          >
                            <Star className="w-4 h-4 fill-current" />
                          </button>
                        ))}
                      </div>
                      {fb.enjoyment <= 2 && (
                        <span className="text-[10px] font-mono text-blue-500 bg-blue-500/10 px-1.5 py-0.5 rounded">
                          Will Swap
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Reps:</span>
                      {['yes', 'mostly', 'no'].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => updateExField(ex.exerciseKey, 'completedReps', val)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase border transition-all ${
                            fb.completedReps === val
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent'
                              : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800'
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
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
              2. Overall Exertion & Energy
            </span>

            {/* RPE Selector (1-10) + Foster Training Load */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Overall Session RPE (Duration-Weighted Prefill · 1-tap edit):
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowExertionHelp((p) => !p)}
                    className="text-slate-400 hover:text-orange-500 transition-colors"
                    title="How Exertion & Foster Load Work"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2 font-mono font-bold">
                  <span className="text-orange-500">{overallRPE} / 10</span>
                  <span className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[10px]">
                    Load: {fosterTrainingLoad} AU
                  </span>
                </div>
              </div>
              {showExertionHelp && (
                <div className="p-2.5 rounded-xl border border-orange-500/20 bg-orange-500/5 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">{EXERTION_HELP_COPY.title}</p>
                  <p>{EXERTION_HELP_COPY.whyTwoLevels}</p>
                </div>
              )}
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setOverallRPE(n)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      overallRPE === n
                        ? 'bg-orange-600 text-white border-orange-500 shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Energy Level (1-5) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Post-Workout Energy Level:
                </span>
                <span className="font-mono font-bold text-blue-500">{overallEnergy} / 5</span>
              </div>
              <div className="flex items-center gap-2">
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
                    className={`flex-1 py-1.5 rounded-xl text-center font-bold text-[11px] border transition-all ${
                      overallEnergy === e.lvl
                        ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {e.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Note */}
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Optional Notes for Next Session Tuning:
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Felt strong balance on pistol squats, clean lockout."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
              />
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <button
            type="submit"
            form="post-workout-form"
            data-testid="submit-post-workout-feedback-btn"
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-orange-600/25 transition-all disabled:opacity-50"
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
