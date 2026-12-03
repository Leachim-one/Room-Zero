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
      <div className="p-12 text-center text-xs text-[var(--text-secondary)] font-mono">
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
    <div className="space-y-8 animate-fadeIn min-w-0 max-w-full box-border">
      {/* 1. Header Bar: Goal, Consistency & Controls */}
      <div className="planner-card w-full max-w-full min-w-0 box-border p-4 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]">
        <div className="min-w-0 max-w-full">
          <div className="flex items-start sm:items-center gap-2.5 flex-wrap min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </span>
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
              Weekly Calisthenic Program Planner
            </h2>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] uppercase shrink-0">
              {goal.replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1.5 break-words [overflow-wrap:anywhere]">
            Individually scaled to your internship schedule (Mon/Wed/Fri 30–35 min, Tue/Thu 40–45 min, Sun Rest).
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
            className="planner-btn planner-btn-secondary min-h-[44px]"
          >
            <Activity className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Combine Test</span>
          </button>

          <button
            type="button"
            data-testid="open-dev-report-btn"
            onClick={() => setShowDevReportModal(true)}
            className="planner-btn planner-btn-secondary min-h-[44px]"
          >
            <Sparkles className="w-4 h-4 text-[var(--info)] shrink-0" />
            <span>Improve Body Forge</span>
          </button>

          <button
            type="button"
            data-testid="regenerate-program-btn"
            onClick={onRegenerateProgram}
            disabled={isLoading}
            className="planner-btn planner-btn-primary is-primary min-h-[44px]"
          >
            <RotateCcw className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Regenerate</span>
          </button>
        </div>
      </div>

      {/* 1.5 Personal Trainer Hypertrophy Brain & Physique Gap Strip (Phase Q6 / R8) */}
      <div
        data-testid="trainer-priority-strip"
        className="w-full max-w-full min-w-0 box-border p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] border-l-4 border-l-[var(--accent)] shadow-[var(--shadow-sm)] space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
          <div className="space-y-1.5 min-w-0 max-w-full">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] max-w-full break-words">
                <Target className="w-3.5 h-3.5 shrink-0" />
                System Hypertrophy Trainer Brain
              </span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)] max-w-full break-words">
                {trainerAssessment?.assessment?.archetypeName || 'Lean Athletic V-Taper Blueprint'}
              </span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] max-w-full break-words">
                {trainerAssessment?.assessment?.activeMilestone?.title || 'Milestone 1 — Lean Foundation & Core Control'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words [overflow-wrap:anywhere]">
              Full-body hybrid split: the system schedules every major muscle group <strong className="text-[var(--text-primary)]">≥ 2–3×/week</strong> with <strong className="text-[var(--text-primary)]">≥ 6–15 sets/week</strong> (including direct triceps, lateral deltoid, upper chest, V-taper lats &amp; core definition) while respecting joint contraindications and the ≤10% weekly volume cap.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              data-testid="trainer-send-telegram-btn"
              disabled={trainerBriefState.loading}
              onClick={handleSendTrainerBrief}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] font-semibold text-xs flex items-center justify-center gap-1.5 text-center transition-colors"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>{trainerBriefState.loading ? 'Dispatching...' : 'Send Trainer Brief to Telegram'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Priority muscles:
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
              className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] border border-[var(--border-subtle)]"
            >
              {String(item.muscle).toUpperCase()} · ≥2×/wk
            </span>
          ))}
          {trainerAssessment?.assessment?.stallAlerts?.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-[var(--warning-soft)] text-xs font-semibold text-[var(--warning)] border border-[var(--warning-border)]">
              Stall intervention active ({trainerAssessment.assessment.stallAlerts.length} exercise{trainerAssessment.assessment.stallAlerts.length > 1 ? 's' : ''})
            </span>
          )}
        </div>

        {trainerBriefState.message && (
          <div
            data-testid="trainer-brief-status"
            className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5 text-xs"
          >
            <div className="flex items-center gap-1.5 font-semibold text-[var(--success)]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{trainerBriefState.message}</span>
            </div>
            {trainerBriefState.briefText && (
              <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                {trainerBriefState.briefText}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Muscle Coverage Tracker & Alert Bar */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4 shadow-[var(--shadow-sm)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--accent)] shrink-0" />
              Weekly Muscle Coverage &amp; Volume Balance
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Evaluates total working sets across all 10 kinetic muscle groups to guarantee structural balance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs text-[var(--text-secondary)]">Coverage score:</span>
            <span
              data-testid="weekly-coverage-score"
              className="text-sm font-mono tabular-nums font-bold text-[var(--text-primary)]"
            >
              {coverageScore}%
            </span>
          </div>
        </div>

        {/* Neglected Warning Alert */}
        {neglected.length > 0 && (
          <div className="p-3.5 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-xs text-[var(--text-primary)] flex items-start sm:items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--warning)] mt-0.5 sm:mt-0" />
            <span>
              <strong>Low coverage:</strong> {neglected.join(', ').toUpperCase()} has fewer than 3 working sets planned. The program generator will prioritize these groups in subsequent overload cycles.
            </span>
          </div>
        )}

        {/* 10 Kinetic Muscle Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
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
                className={`p-3 rounded-xl border text-center transition-colors ${
                  isOpt
                    ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--text-primary)]'
                    : isNeg
                    ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                <div className="text-xs capitalize font-medium text-[var(--text-secondary)]">
                  {grp}
                </div>
                <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                  {item.sets} <span className="text-xs font-normal font-sans text-[var(--text-secondary)]">sets</span>
                </div>
                <div
                  className={`text-xs font-semibold capitalize mt-1 inline-block px-2 py-0.5 rounded-md ${
                    isOpt
                      ? 'bg-[var(--bg-surface)] text-[var(--success)]'
                      : isNeg
                      ? 'bg-[var(--bg-surface)] text-[var(--danger)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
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
        <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[var(--accent)] shrink-0" />
          7-Day Calisthenic Microcycle Split
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {schedule.map((day) => (
            <div
              key={day.dayIndex}
              data-testid={`schedule-day-card-${day.dayName.toLowerCase()}`}
              className={`p-5 rounded-2xl border flex flex-col justify-between space-y-4 transition-colors shadow-[var(--shadow-sm)] ${
                day.isRest
                  ? 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'
              }`}
            >
              {/* Day Header */}
              <div className="space-y-1.5 border-b border-[var(--border-subtle)] pb-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-mono font-bold text-[var(--accent)] uppercase">
                    {day.dayName}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {day.isInternshipDay && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--info-soft)] text-[var(--info)] border border-[var(--info-border)] flex items-center gap-1">
                        <Briefcase className="w-3 h-3 shrink-0" /> Internship
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md text-xs font-mono tabular-nums bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" /> {day.targetDurationMin}m
                    </span>
                  </div>
                </div>

                <h4 className="text-sm font-bold text-[var(--text-primary)]">
                  {day.sessionType}
                </h4>
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                  {day.tagline}
                </p>
              </div>

              {/* Planned Exercises */}
              <div className="space-y-2 flex-1">
                {day.isRest ? (
                  <div className="p-3 rounded-xl bg-[var(--success-soft)] border border-[var(--success-border)] text-xs space-y-1">
                    <strong className="block font-semibold text-[var(--success)]">Mandatory Active Rest</strong>
                    <p className="text-xs text-[var(--text-secondary)]">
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
                          className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            {canInspect ? (
                              <button
                                type="button"
                                data-testid={`weekly-inspect-${exKey}`}
                                onClick={() => onInspectExercise(exKey, ex.name)}
                                className="min-h-[44px] py-1 text-left font-semibold text-[var(--text-primary)] text-xs hover:text-[var(--accent)] transition-colors inline-flex items-center gap-1 flex-1 min-w-0"
                              >
                                <span className="truncate">{ex.name}</span>
                                <ChevronRight className="w-3.5 h-3.5 opacity-70 shrink-0" />
                              </button>
                            ) : (
                              <strong className="text-[var(--text-primary)] text-xs">
                                {ex.name}
                              </strong>
                            )}
                            <span className="text-xs font-mono tabular-nums text-[var(--accent)] font-semibold shrink-0">
                              {ex.targetSets} sets
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                            <span>
                              {ex.isIsometric ? `${ex.targetHoldSec}s hold` : `${ex.targetReps} reps`} • {ex.tempo}
                            </span>
                            <span>Rest {ex.restSec}s</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Cardio & Mobility Blocks */}
                {day.cardioBlock && day.cardioBlock.type !== 'none' && (
                  <div className="p-2.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--accent)] truncate">
                      Cardio: {day.cardioBlock.title}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-[var(--accent)] shrink-0">
                      {day.cardioBlock.durationMin}m
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Weekly Review & Instructor Comments */}
      {(weeklyReview?.drillInstructorSilent || (weeklyReview?.changesApplied && weeklyReview.changesApplied.length > 0)) ? (
        <WeeklyReviewCard weeklyReview={weeklyReview} consistency={consistency} />
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <button
            type="button"
            data-testid="toggle-weekly-review-btn"
            onClick={() => setShowWeeklyReview((prev) => !prev)}
            className="w-full min-h-[44px] px-5 py-3 flex items-center justify-between text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <span>Weekly Adaptation &amp; Coach Review</span>
            <span className="text-xs font-semibold text-[var(--accent)]">
              {showWeeklyReview ? 'Hide review' : 'Show review'}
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
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 shadow-[var(--shadow-lg)] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
              <h3 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--accent)] shrink-0" />
                Calisthenic Combine Assessment
              </h3>
              <button
                type="button"
                onClick={() => setShowCombineModal(false)}
                className="min-h-[44px] px-3 text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCombineSubmit} className="space-y-4 text-xs">
              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                  Max Push-Ups (Continuous Form):
                </label>
                <input
                  type="number"
                  min="0"
                  max="150"
                  value={combineInputs.pushupsMax}
                  onChange={(e) => setCombineInputs({ ...combineInputs, pushupsMax: Number(e.target.value) })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                  Max Inverted Rows or Pull-Ups:
                </label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={combineInputs.pullupsMax}
                  onChange={(e) => setCombineInputs({ ...combineInputs, pullupsMax: Number(e.target.value) })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                  Max Bodyweight Squats:
                </label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={combineInputs.squatsMax}
                  onChange={(e) => setCombineInputs({ ...combineInputs, squatsMax: Number(e.target.value) })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                  Plank Hold (Seconds):
                </label>
                <input
                  type="number"
                  min="0"
                  max="600"
                  value={combineInputs.plankSec}
                  onChange={(e) => setCombineInputs({ ...combineInputs, plankSec: Number(e.target.value) })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowCombineModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="submit-combine-assessment-btn"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                >
                  Save &amp; Tune Program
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
