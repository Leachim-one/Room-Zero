import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Layers,
  Activity,
  Award,
  Zap,
  Clock,
  Briefcase,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  ChevronRight,
  TrendingUp,
  Send,
  Target,
  CheckCircle2,
} from 'lucide-react';
import api from '../../api/axios';
import WeeklyReviewCard from './WeeklyReviewCard.jsx';
import DevFeedbackReportModal from './DevFeedbackReportModal.jsx';

export const WeeklyProgramPlanner = ({
  program,
  onRegenerateProgram,
  onUpdateCombine,
  onInspectExercise,
  isLoading = false,
}) => {
  const [showCombineModal, setShowCombineModal] = useState(false);
  const [showDevReportModal, setShowDevReportModal] = useState(false);
  const [showWeeklyReview, setShowWeeklyReview] = useState(false);
  const [trainerAssessment, setTrainerAssessment] = useState(null);
  const [trainerBriefState, setTrainerBriefState] = useState({
    loading: false,
    message: '',
    telegramSent: false,
    briefText: '',
  });
  const [combineInputs, setCombineInputs] = useState({
    pushupsMax: 20,
    pullupsMax: 6,
    squatsMax: 30,
    plankSec: 60,
  });

  useEffect(() => {
    let active = true;
    const loadTrainerAssessment = async () => {
      try {
        const res = await api.get('/bodyweight/trainer/assessment');
        if (active && res.data?.data) {
          setTrainerAssessment(res.data.data);
        }
      } catch {
        // Non-blocking enrichment
      }
    };
    loadTrainerAssessment();
    return () => {
      active = false;
    };
  }, [program?._id, program?.weekStartDate]);

  const handleSendTrainerBrief = async () => {
    try {
      setTrainerBriefState((prev) => ({ ...prev, loading: true, message: '' }));
      const res = await api.post('/bodyweight/trainer/coaching-brief', {
        sendTelegram: true,
      });
      const payload = res.data?.data || {};
      const tgSent = Boolean(payload.telegramResult?.ok);
      const briefText = payload.narrative
        ? `${payload.narrative.headline || ''}\n${payload.narrative.coachingMessage || ''}`.trim()
        : payload.briefText || '';
      setTrainerBriefState({
        loading: false,
        telegramSent: tgSent,
        briefText,
        message: tgSent
          ? 'Trainer brief sent to Telegram ([Body Forge])'
          : res.data?.message || 'Trainer brief generated (Telegram dispatch ready)',
      });
    } catch (err) {
      setTrainerBriefState({
        loading: false,
        telegramSent: false,
        briefText: '',
        message: err?.response?.data?.message || 'Unable to generate trainer brief',
      });
    }
  };

  if (!program) {
    return (
      <div className="p-12 text-center text-xs text-slate-400 font-mono animate-pulse">
        Generating calibrated weekly calisthenic schedule...
      </div>
    );
  }

  const {
    goal = 'superhuman',
    schedule = [],
    muscleCoverage = {},
    consistency = {},
    weeklyReview = {},
  } = program;

  const neglected = muscleCoverage.neglectedGroups || [];
  const coverageScore = muscleCoverage.overallCoverageScore || 100;

  const handleCombineSubmit = (e) => {
    e.preventDefault();
    onUpdateCombine(combineInputs);
    setShowCombineModal(false);
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* 1. Header Bar: Goal, Consistency & Controls */}
      <div className="planner-card p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-2 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
              <Calendar className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              Weekly Calisthenic Program Planner
            </h2>
            <span className="px-3 py-1 rounded-xl text-xs font-mono font-bold bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 uppercase">
              {goal.replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Individually scaled to your internship schedule (Mon/Wed/Fri 30-35 min, Tue/Thu 40-45 min, Sun Rest).
          </p>
        </div>

        <div
          role="group"
          aria-label="Planner actions"
          className="planner-actions"
        >
          <button
            type="button"
            data-testid="open-combine-modal-btn"
            onClick={() => setShowCombineModal(true)}
            className="planner-btn planner-btn-secondary"
          >
            <Activity className="w-4 h-4 text-orange-500 shrink-0" />
            <span>Combine Test</span>
          </button>

          <button
            type="button"
            data-testid="open-dev-report-btn"
            onClick={() => setShowDevReportModal(true)}
            className="planner-btn planner-btn-secondary"
          >
            <Sparkles className="w-4 h-4 text-blue-500 shrink-0" />
            <span>Improve Body Forge</span>
          </button>

          <button
            type="button"
            data-testid="regenerate-program-btn"
            onClick={onRegenerateProgram}
            disabled={isLoading}
            className="planner-btn planner-btn-primary is-primary"
          >
            <RotateCcw className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Regenerate</span>
          </button>
        </div>
      </div>

      {/* 1.5 Personal Trainer Hypertrophy Brain & Physique Gap Strip (Phase Q6 / R8) */}
      <div
        data-testid="trainer-priority-strip"
        className="p-5 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/90 text-white border border-indigo-500/30 shadow-md space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                <Target className="w-3 h-3" />
                System Hypertrophy Trainer Brain
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                {trainerAssessment?.assessment?.archetypeName || 'Lean Athletic V-Taper Blueprint'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/20 text-orange-300 border border-orange-400/30">
                {trainerAssessment?.assessment?.activeMilestone?.title || 'Milestone 1 — Lean Foundation & Core Control'}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Full-body hybrid split: the system schedules every major muscle group <strong className="text-white">≥ 2–3×/week</strong> with <strong className="text-white">≥ 6–15 sets/week</strong> (including direct triceps, lateral deltoid, upper chest, V-taper lats & core definition) while respecting joint contraindications and the ≤10% weekly volume cap.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="trainer-send-telegram-btn"
              disabled={trainerBriefState.loading}
              onClick={handleSendTrainerBrief}
              className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              {trainerBriefState.loading ? 'Dispatching...' : 'Send Trainer Brief to Telegram'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300">
            System Priority Focus:
          </span>
          {(
            trainerAssessment?.assessment?.priorityMuscles?.slice(0, 5) || [
              { muscle: 'shoulders', priorityScore: 10 },
              { muscle: 'back', priorityScore: 10 },
              { muscle: 'chest', priorityScore: 9 },
              { muscle: 'triceps', priorityScore: 9 },
              { muscle: 'abs', priorityScore: 9 },
            ]
          ).map((item) => (
            <span
              key={item.muscle}
              data-testid={`trainer-priority-pill-${item.muscle}`}
              className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-bold text-white border border-white/10"
            >
              {String(item.muscle).toUpperCase()} · ≥2×/wk
            </span>
          ))}
          {trainerAssessment?.assessment?.stallAlerts?.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-[11px] font-bold text-amber-300 border border-amber-400/30">
              Stall Intervention Active ({trainerAssessment.assessment.stallAlerts.length} exercise{trainerAssessment.assessment.stallAlerts.length > 1 ? 's' : ''})
            </span>
          )}
        </div>

        {trainerBriefState.message && (
          <div
            data-testid="trainer-brief-status"
            className="p-3 rounded-2xl bg-white/5 border border-indigo-400/30 space-y-1.5 text-xs"
          >
            <div className="flex items-center gap-1.5 font-bold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{trainerBriefState.message}</span>
            </div>
            {trainerBriefState.briefText && (
              <p className="text-[11px] text-slate-200 whitespace-pre-line leading-relaxed">
                {trainerBriefState.briefText}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Muscle Coverage Tracker & Alert Bar */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-orange-500" />
              Weekly Muscle Coverage & Volume Balance
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluates total working sets across all 10 kinetic muscle groups to guarantee structural balance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-slate-400">Coverage Score:</span>
            <span
              data-testid="weekly-coverage-score"
              className="text-sm font-mono font-bold text-slate-900 dark:text-white"
            >
              {coverageScore}%
            </span>
          </div>
        </div>

        {/* Neglected Warning Alert */}
        {neglected.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
            <span>
              <strong>Neglected Muscle Alert:</strong> {neglected.join(', ').toUpperCase()} has fewer than 3 working sets planned. The program generator will prioritize these groups in subsequent overload cycles.
            </span>
          </div>
        )}

        {/* 10 Kinetic Muscle Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs font-mono">
          {[
            'chest',
            'back',
            'shoulders',
            'biceps',
            'triceps',
            'legs',
            'glutes',
            'abs',
            'conditioning',
            'mobility',
          ].map((grp) => {
            const item = muscleCoverage[grp] || { sets: 0, status: 'adequate' };
            const isOpt = item.status === 'optimal';
            const isNeg = item.status === 'neglected';

            return (
              <div
                key={grp}
                data-testid={`coverage-badge-${grp}`}
                className={`p-3 rounded-2xl border text-center transition-all ${
                  isOpt
                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : isNeg
                    ? 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  {grp}
                </div>
                <div className="text-base font-black mt-0.5">
                  {item.sets} <span className="text-[10px] font-normal text-slate-400">sets</span>
                </div>
                <div
                  className={`text-[9px] uppercase font-bold mt-1 inline-block px-1.5 py-0.5 rounded ${
                    isOpt
                      ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                      : isNeg
                      ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {item.status}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. 7-Day Schedule Matrix */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-orange-500" />
          7-Day Calisthenic Microcycle Split
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {schedule.map((day) => (
            <div
              key={day.dayIndex}
              data-testid={`schedule-day-card-${day.dayName.toLowerCase()}`}
              className={`p-5 rounded-3xl border flex flex-col justify-between space-y-4 transition-all shadow-sm ${
                day.isRest
                  ? 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 opacity-90'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              {/* Day Header */}
              <div className="space-y-1.5 border-b border-slate-100 dark:border-slate-800/80 pb-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-orange-600 dark:text-orange-400 uppercase">
                    {day.dayName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {day.isInternshipDay && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1">
                        <Briefcase className="w-3 h-3" /> Internship
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {day.targetDurationMin}m
                    </span>
                  </div>
                </div>

                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  {day.sessionType}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                  {day.tagline}
                </p>
              </div>

              {/* Planned Exercises */}
              <div className="space-y-2 flex-1">
                {day.isRest ? (
                  <div className="p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 space-y-1">
                    <strong className="block font-bold">Mandatory Active Rest</strong>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Zero strenuous loading. Focus on restorative walking, hydration, and joint lubrication.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {day.exercises.map((ex, exIdx) => {
                      const exKey = ex.exerciseKey || ex.key;
                      const canInspect = Boolean(onInspectExercise && exKey);
                      return (
                        <div
                          key={exIdx}
                          className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/60 dark:border-slate-800/60 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            {canInspect ? (
                              <button
                                type="button"
                                data-testid={`weekly-inspect-${exKey}`}
                                onClick={() => onInspectExercise(exKey, ex.name)}
                                className="text-left font-bold text-slate-900 dark:text-white text-xs hover:text-orange-500 transition-colors inline-flex items-center gap-1"
                              >
                                <span>{ex.name}</span>
                                <ChevronRight className="w-3 h-3 opacity-60 shrink-0" />
                              </button>
                            ) : (
                              <strong className="text-slate-900 dark:text-white text-xs">
                                {ex.name}
                              </strong>
                            )}
                            <span className="text-[10px] font-mono text-orange-500 font-bold shrink-0">
                              {ex.targetSets} sets
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                            <span>
                              {ex.isIsometric ? `${ex.targetHoldSec}s hold` : `${ex.targetReps} reps`} • {ex.tempo}
                            </span>
                            <span>Rest: {ex.restSec}s</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Cardio & Mobility Blocks */}
                {day.cardioBlock && day.cardioBlock.type !== 'none' && (
                  <div className="p-2.5 rounded-xl bg-orange-500/5 border border-orange-500/10 text-xs flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400 uppercase truncate">
                      Cardio: {day.cardioBlock.title}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-orange-500 shrink-0">
                      {day.cardioBlock.durationMin}m
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Weekly Review & Instructor Comments (Collapsible unless urgent adaptation active) */}
      {(weeklyReview?.drillInstructorSilent || (weeklyReview?.changesApplied && weeklyReview.changesApplied.length > 0)) ? (
        <WeeklyReviewCard weeklyReview={weeklyReview} consistency={consistency} />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            data-testid="toggle-weekly-review-btn"
            onClick={() => setShowWeeklyReview((prev) => !prev)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <span>Weekly Adaptation &amp; Coach Review</span>
            <span className="text-[11px] font-mono text-orange-600 dark:text-orange-400">
              {showWeeklyReview ? 'Hide Review' : 'Show Review'}
            </span>
          </button>
          {showWeeklyReview && (
            <div className="p-4 pt-0">
              <WeeklyReviewCard weeklyReview={weeklyReview} consistency={consistency} />
            </div>
          )}
        </div>
      )}

      {/* Combine Assessment Modal */}
      {showCombineModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-orange-500" />
                Calisthenic Combine Assessment
              </h3>
              <button
                type="button"
                onClick={() => setShowCombineModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCombineSubmit} className="space-y-4 text-xs">
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                  Max Push-Ups (Continuous Form):
                </label>
                <input
                  type="number"
                  min="0"
                  max="150"
                  value={combineInputs.pushupsMax}
                  onChange={(e) => setCombineInputs({ ...combineInputs, pushupsMax: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                  Max Inverted Rows or Pull-Ups:
                </label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={combineInputs.pullupsMax}
                  onChange={(e) => setCombineInputs({ ...combineInputs, pullupsMax: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                  Max Bodyweight Squats:
                </label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={combineInputs.squatsMax}
                  onChange={(e) => setCombineInputs({ ...combineInputs, squatsMax: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                  Plank Hold (Seconds):
                </label>
                <input
                  type="number"
                  min="0"
                  max="600"
                  value={combineInputs.plankSec}
                  onChange={(e) => setCombineInputs({ ...combineInputs, plankSec: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCombineModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="submit-combine-assessment-btn"
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow-sm"
                >
                  Save & Tune Program
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Dev Feedback Report Modal */}
      {showDevReportModal && typeof document !== 'undefined' && createPortal(
        <DevFeedbackReportModal
          isOpen={showDevReportModal}
          onClose={() => setShowDevReportModal(false)}
        />,
        document.body
      )}
    </div>
  );
};

export default WeeklyProgramPlanner;
