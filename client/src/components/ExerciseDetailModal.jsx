import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Zap,
  Activity,
  Play,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { resolveExerciseKey, getExercise, EXERCISE_REGISTRY } from '../config/exerciseRegistry.js';
import { getMuscle } from '../config/muscleTaxonomy.js';
import Exercise2DStage from './exercise/Exercise2DStage.jsx';
import { MiniMuscleMap } from './exercise/MiniMuscleMap.jsx';
import { ExerciseDescriptionBlock } from './exercise/ExerciseDescriptionBlock.jsx';

/**
 * ExerciseDetailModal (Supports both route-embedded "page" mode and overlay "modal" mode)
 * - Route mode renders cleanly in normal document flow inside /bodyweight/catalogue/:exerciseKey
 * - Displays contextual Back button (Back to Catalogue / Weekly Split / Workout)
 * - Supports Escape key, Browser Back, and Previous/Next progression chain navigation
 */
export default function ExerciseDetailModal({
  exercise,
  isOpen = true,
  mode = 'modal',
  backLabel = 'Back to Catalogue',
  chainExercises = [],
  onNavigateExercise,
  onClose,
  onStartWorkout,
}) {
  const [isolatedMuscle, setIsolatedMuscle] = useState(null);
  const exKey = isOpen && exercise ? resolveExerciseKey(exercise) : null;
  const exMeta = exKey ? getExercise(exKey) : null;

  useEffect(() => {
    setIsolatedMuscle(null);
  }, [exKey]);

  // Handle Escape key to return
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeData = exMeta
    ? {
        exerciseId: exKey,
        name: exMeta.name,
        summary: exMeta.summary,
        duration: exMeta.duration,
        tempo: exMeta.tempo,
        tempoNotation: exMeta.tempoNotation,
        phases: exMeta.phases,
        muscles: exMeta.muscles,
        props: exMeta.props || [],
        sources: exMeta.sources || [],
        noiseLevel: exMeta.noiseLevel,
        impact: exMeta.impact,
        spaceNeeded: exMeta.spaceNeeded,
        difficulty: exMeta.difficulty,
        movementPattern: exMeta.movementPattern,
        durationEstimate: exMeta.durationEstimate,
        steps: exMeta.steps,
        breathing: exMeta.breathing,
        mistakes: exMeta.mistakes,
        safetyNote: exMeta.safetyNote,
        variations: exMeta.variations,
      }
    : null;

  // Determine Previous and Next within the progression chain
  const { prevExercise, nextExercise, chainPositionText } = useMemo(() => {
    if (!exMeta) return { prevExercise: null, nextExercise: null, chainPositionText: null };
    if (Array.isArray(chainExercises) && chainExercises.length > 0) {
      const idx = chainExercises.findIndex((c) => (c.key || c.exerciseKey || c.exerciseId) === exKey);
      if (idx !== -1) {
        const prev = idx > 0 ? chainExercises[idx - 1] : null;
        const next = idx < chainExercises.length - 1 ? chainExercises[idx + 1] : null;
        return {
          prevExercise: prev
            ? { key: prev.key || prev.exerciseKey || prev.exerciseId, name: prev.name }
            : null,
          nextExercise: next
            ? { key: next.key || next.exerciseKey || next.exerciseId, name: next.name }
            : null,
          chainPositionText: `Step ${idx + 1} of ${chainExercises.length}`,
        };
      }
    }

    // Fallback to SSOT registry variation links
    const easierKey =
      exMeta?.variations?.easier && EXERCISE_REGISTRY[exMeta.variations.easier]
        ? exMeta.variations.easier
        : null;
    const harderKey =
      exMeta?.variations?.harder && EXERCISE_REGISTRY[exMeta.variations.harder]
        ? exMeta.variations.harder
        : null;

    return {
      prevExercise: easierKey
        ? { key: easierKey, name: EXERCISE_REGISTRY[easierKey].name }
        : null,
      nextExercise: harderKey
        ? { key: harderKey, name: EXERCISE_REGISTRY[harderKey].name }
        : null,
      chainPositionText: exercise?.progressionOrder ? `Step #${exercise.progressionOrder}` : null,
    };
  }, [chainExercises, exKey, exMeta, exercise?.progressionOrder]);

  if (!isOpen || !exercise) return null;

  const cardInner = (
    <div
      data-testid="exercise-detail-view"
      data-exercise-id={exKey || ''}
      className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--r-xl)] w-full flex flex-col shadow-[var(--shadow-sm)] overflow-hidden ${
        mode === 'modal' ? 'max-w-4xl max-h-[92dvh] shadow-[var(--shadow-md)]' : 'max-w-full'
      }`}
    >
      {/* Header Bar with Contextual Back Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            data-testid="back-to-catalogue-btn"
            className="min-h-[44px] self-start px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 transition-colors shrink-0"
            title={`${backLabel} (Esc or Browser Back)`}
          >
            <ArrowLeft size={16} className="text-[var(--accent-text)]" />
            <span>{backLabel}</span>
          </button>

          <div className="hidden sm:block h-6 w-px bg-[var(--border-subtle)] shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                data-testid="detail-exercise-title"
                className="font-display font-bold text-lg text-[var(--text-primary)]"
              >
                {activeData?.name || exercise.name || 'Exercise'}
              </h2>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] capitalize shrink-0">
                {exercise.tier || 'Adaptive'}
              </span>
              {chainPositionText && (
                <span className="text-xs font-mono text-[var(--text-muted)] shrink-0">
                  {chainPositionText}
                </span>
              )}
            </div>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              {activeData?.summary || 'Calisthenics movement guide.'}
            </p>
          </div>
        </div>

        {mode === 'modal' && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--r-md)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors shrink-0"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Body Grid (Bounded Media Stage + Anatomy/Form Cues) */}
      <div className={`${mode === 'modal' ? 'flex-1 overflow-y-auto' : ''} p-4 sm:p-6 space-y-6`}>
        {activeData ? (
          <div className="space-y-6">
            {/* CSS Grid Bounded Animation Container */}
            <div className="grid grid-cols-1 place-items-center w-full">
              <div
                data-testid="exercise-media-box"
                style={{ contain: 'layout paint' }}
                className="w-full max-w-[440px] aspect-square overflow-hidden rounded-[var(--r-xl)]"
              >
                <Exercise2DStage
                  exerciseId={exKey}
                  showControls={true}
                  isolatedMuscle={isolatedMuscle}
                  className="w-full h-full"
                />
              </div>

              {/* Interactive Muscle Legend & Required Props Bar */}
              <div className="w-full max-w-2xl mt-4 space-y-2.5">
                <div
                  data-testid="detail-muscle-legend"
                  className="flex flex-wrap items-center justify-center gap-2"
                >
                  {(activeData.muscles?.primary || []).map((m) => {
                    const info = getMuscle(m);
                    const isIso = isolatedMuscle === m;
                    return (
                      <button
                        key={`leg-p-${m}`}
                        type="button"
                        data-muscle-chip={m}
                        data-muscle-role="primary"
                        aria-pressed={isIso}
                        onClick={() => setIsolatedMuscle((prev) => (prev === m ? null : m))}
                        className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          isIso
                            ? 'bg-[var(--danger)] text-[var(--accent-fg)] border-[var(--danger)] font-semibold shadow-[var(--shadow-sm)]'
                            : 'bg-[var(--danger-tint)] text-[var(--danger-text)] border-[var(--danger-border)] hover:opacity-90'
                        }`}
                        title="Click to isolate muscle highlight on rig"
                      >
                        <span className="w-2 h-2 rounded-full bg-[var(--danger)] shrink-0" />
                        <span>{info?.anatomicalName || m}</span>
                      </button>
                    );
                  })}
                  {(activeData.muscles?.secondary || []).map((m) => {
                    const info = getMuscle(m);
                    const isIso = isolatedMuscle === m;
                    return (
                      <button
                        key={`leg-s-${m}`}
                        type="button"
                        data-muscle-chip={m}
                        data-muscle-role="secondary"
                        aria-pressed={isIso}
                        onClick={() => setIsolatedMuscle((prev) => (prev === m ? null : m))}
                        className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          isIso
                            ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)] font-semibold shadow-[var(--shadow-sm)]'
                            : 'bg-[var(--accent-tint)] text-[var(--accent-text)] border-[var(--accent-border)] hover:opacity-90'
                        }`}
                        title="Click to isolate muscle highlight on rig"
                      >
                        <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0" />
                        <span>{info?.anatomicalName || m}</span>
                      </button>
                    );
                  })}
                  {isolatedMuscle && (
                    <button
                      type="button"
                      data-testid="detail-reset-isolation-btn"
                      onClick={() => setIsolatedMuscle(null)}
                      className="min-h-[44px] px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]"
                    >
                      Show all muscles
                    </button>
                  )}
                </div>

                {Array.isArray(activeData.props) && activeData.props.length > 0 && (
                  <div
                    data-testid="detail-props-list"
                    className="flex flex-wrap items-center justify-center gap-2"
                  >
                    {activeData.props.map((p) => {
                      const d = p.dimensionsCm || {};
                      const dimText = d.heightCm
                        ? `${d.heightCm} cm H`
                        : d.seatHeightCm
                        ? `${d.seatHeightCm} cm seat`
                        : d.lengthCm
                        ? `${d.lengthCm} cm L`
                        : d.widthCm
                        ? `${d.widthCm} cm`
                        : '';
                      return (
                        <span
                          key={`dp-${p.type}`}
                          data-prop-chip={p.type}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
                        >
                          <span className="font-semibold text-[var(--text-primary)]">{p.label}</span>
                          {dimText && <span className="text-[var(--text-muted)] font-mono">· {dimText}</span>}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Previous & Next in Progression Chain Bar */}
            {(prevExercise || nextExercise) && onNavigateExercise && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--border-subtle)]">
                <div>
                  {prevExercise ? (
                    <button
                      type="button"
                      data-testid="chain-prev-btn"
                      onClick={() => onNavigateExercise(prevExercise.key)}
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-border)] text-left flex items-center justify-between gap-2 transition-colors group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ChevronLeft size={16} className="text-[var(--accent-text)] shrink-0" />
                        <div className="min-w-0">
                          <span className="block text-xs text-[var(--text-muted)]">
                            Previous (easier)
                          </span>
                          <span className="block text-sm font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-text)]">
                            {prevExercise.name}
                          </span>
                        </div>
                      </div>
                    </button>
                  ) : (
                    <div className="min-h-[48px] px-4 py-2.5 rounded-[var(--r-md)] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)] flex items-center">
                      Starting exercise in chain
                    </div>
                  )}
                </div>

                <div>
                  {nextExercise ? (
                    <button
                      type="button"
                      data-testid="chain-next-btn"
                      onClick={() => onNavigateExercise(nextExercise.key)}
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-border)] text-right flex items-center justify-end gap-2 transition-colors group"
                    >
                      <div className="min-w-0">
                        <span className="block text-xs text-[var(--text-muted)]">
                          Next (harder)
                        </span>
                        <span className="block text-sm font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-text)]">
                          {nextExercise.name}
                        </span>
                      </div>
                      <ChevronRight size={16} className="text-[var(--accent-text)] shrink-0" />
                    </button>
                  ) : (
                    <div className="min-h-[48px] px-4 py-2.5 rounded-[var(--r-md)] border border-dashed border-[var(--border-subtle)] text-right text-xs text-[var(--text-muted)] flex items-center justify-end">
                      Final exercise in chain
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mini Muscle Map & Form Description Suite */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-3 border-t border-[var(--border-subtle)]">
              <div className="md:col-span-1 p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col items-center">
                <span className="text-sm font-semibold text-[var(--text-primary)] mb-2 flex items-center gap-1.5 self-start">
                  <Activity size={16} className="text-[var(--accent-text)]" />
                  Target muscles
                </span>
                <MiniMuscleMap
                  primaryMuscles={activeData.muscles?.primary}
                  secondaryMuscles={activeData.muscles?.secondary}
                />
              </div>

              <div className="md:col-span-2 p-5 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <ExerciseDescriptionBlock
                  exerciseData={{
                    ...activeData,
                    primaryMuscles: activeData.muscles?.primary,
                    secondaryMuscles: activeData.muscles?.secondary,
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-[var(--text-secondary)] text-sm">
            Exercise guide unavailable.
          </div>
        )}
      </div>

      {/* Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
        <div className="text-xs font-mono text-[var(--text-muted)]">
          <span>
            Loop: {activeData?.duration || 2.4}s · Tempo: {activeData?.tempoNotation || (typeof activeData?.tempo === 'string' ? activeData.tempo : activeData?.tempo?.notation) || '2-1-2-0'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] text-sm font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors"
          >
            {backLabel}
          </button>
          {onStartWorkout && (
            <button
              type="button"
              onClick={() => {
                onStartWorkout(
                  exercise.primaryMuscle || exercise.muscleGroups?.[0] || 'chest',
                  exKey
                );
              }}
              className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] text-sm font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] flex items-center gap-1.5 transition-colors shadow-[var(--shadow-sm)]"
            >
              <Play size={14} />
              <span>Practice now</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (mode === 'page') {
    return (
      <div data-testid="exercise-detail-modal" className="w-full animate-fade-in">
        {cardInner}
      </div>
    );
  }

  return (
    <div
      data-testid="exercise-detail-modal"
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-3 sm:p-5 bg-[var(--bg-scrim)] overflow-y-auto animate-fade-in"
    >
      {cardInner}
    </div>
  );
}
