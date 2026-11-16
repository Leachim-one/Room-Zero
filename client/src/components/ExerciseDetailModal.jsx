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
      className={`bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-3xl w-full flex flex-col shadow-card overflow-hidden ${
        mode === 'modal' ? 'max-w-4xl max-h-[92vh] shadow-2xl' : 'max-w-full'
      }`}
    >
      {/* Header Bar with Contextual Back Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/60 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            data-testid="back-to-catalogue-btn"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors shadow-xs shrink-0"
            title={`${backLabel} (Esc or Browser Back)`}
          >
            <ArrowLeft size={14} className="text-orange-500" />
            <span>{backLabel}</span>
          </button>

          <div className="hidden sm:block h-6 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
          <div className="hidden sm:flex p-1.5 rounded-xl border bg-orange-500/15 border-orange-500/30 text-orange-500 shrink-0">
            <Zap size={16} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                data-testid="detail-exercise-title"
                className="font-mono font-bold text-base text-slate-900 dark:text-white truncate"
              >
                {activeData?.name || exercise.name || 'Calisthenic Movement'}
              </h2>
              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 shrink-0">
                {exercise.tier || 'Adaptive'}
              </span>
              {chainPositionText && (
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                  {chainPositionText}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 font-mono truncate">
              {activeData?.summary || 'Standard calisthenics movement pattern.'}
            </p>
          </div>
        </div>

        {mode === 'modal' && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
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
            {/* CSS Grid Bounded Animation Container (N1: prevents overlap at any viewport width) */}
            <div className="grid grid-cols-1 place-items-center w-full">
              <div
                data-testid="exercise-media-box"
                style={{ contain: 'layout paint' }}
                className="w-full max-w-[440px] aspect-square overflow-hidden rounded-3xl"
              >
                <Exercise2DStage
                  exerciseId={exKey}
                  showControls={true}
                  isolatedMuscle={isolatedMuscle}
                  className="w-full h-full"
                />
              </div>

              {/* Interactive Muscle Legend & Required Props Bar (TG4) */}
              <div className="w-full max-w-2xl mt-4 space-y-2.5">
                <div
                  data-testid="detail-muscle-legend"
                  className="flex flex-wrap items-center justify-center gap-1.5"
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
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition-colors ${
                          isIso
                            ? 'bg-red-600 text-white border-red-500 font-bold shadow-sm'
                            : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30 hover:bg-red-500/20'
                        }`}
                        title="Click to isolate muscle highlight on rig"
                      >
                        <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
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
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition-colors ${
                          isIso
                            ? 'bg-orange-500 text-white border-orange-400 font-bold shadow-sm'
                            : 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/30 hover:bg-orange-500/20'
                        }`}
                        title="Click to isolate muscle highlight on rig"
                      >
                        <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                        <span>{info?.anatomicalName || m}</span>
                      </button>
                    );
                  })}
                  {isolatedMuscle && (
                    <button
                      type="button"
                      data-testid="detail-reset-isolation-btn"
                      onClick={() => setIsolatedMuscle(null)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-slate-800 text-slate-200 border border-slate-700 hover:border-slate-500"
                    >
                      All Active
                    </button>
                  )}
                </div>

                {Array.isArray(activeData.props) && activeData.props.length > 0 && (
                  <div
                    data-testid="detail-props-list"
                    className="flex flex-wrap items-center justify-center gap-1.5"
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
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-slate-300"
                        >
                          <span className="font-semibold">{p.label}</span>
                          {dimText && <span className="text-slate-500 dark:text-slate-400">· {dimText}</span>}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Previous & Next in Progression Chain Bar (C5) */}
            {(prevExercise || nextExercise) && onNavigateExercise && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  {prevExercise ? (
                    <button
                      type="button"
                      data-testid="chain-prev-btn"
                      onClick={() => onNavigateExercise(prevExercise.key)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 hover:border-orange-500/40 text-left flex items-center justify-between gap-2 transition-colors group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ChevronLeft size={16} className="text-orange-500 shrink-0" />
                        <div className="min-w-0">
                          <span className="block text-[10px] font-mono uppercase text-slate-400">
                            Previous (Easier Step)
                          </span>
                          <span className="block text-xs font-mono font-bold text-slate-800 dark:text-slate-100 truncate group-hover:text-orange-500">
                            {prevExercise.name}
                          </span>
                        </div>
                      </div>
                    </button>
                  ) : (
                    <div className="px-4 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-400">
                      Entry step in progression chain
                    </div>
                  )}
                </div>

                <div>
                  {nextExercise ? (
                    <button
                      type="button"
                      data-testid="chain-next-btn"
                      onClick={() => onNavigateExercise(nextExercise.key)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 hover:border-orange-500/40 text-right flex items-center justify-end gap-2 transition-colors group"
                    >
                      <div className="min-w-0">
                        <span className="block text-[10px] font-mono uppercase text-slate-400">
                          Next (Harder Progression)
                        </span>
                        <span className="block text-xs font-mono font-bold text-slate-800 dark:text-slate-100 truncate group-hover:text-orange-500">
                          {nextExercise.name}
                        </span>
                      </div>
                      <ChevronRight size={16} className="text-orange-500 shrink-0" />
                    </button>
                  ) : (
                    <div className="px-4 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-right text-[11px] font-mono text-slate-400">
                      Top progression node in chain
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mini Muscle Map & Form Description Suite */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-slate-200 dark:border-slate-800">
              {/* 1. Mini Muscle Map Column */}
              <div className="md:col-span-1 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col items-center">
                <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5 self-start">
                  <Activity size={14} className="text-orange-500" />
                  Target Anatomy Map
                </span>
                <MiniMuscleMap
                  primaryMuscles={activeData.muscles?.primary}
                  secondaryMuscles={activeData.muscles?.secondary}
                />
              </div>

              {/* 2. Structured Biomechanical Instructions */}
              <div className="md:col-span-2 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm">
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
          <div className="p-8 text-center text-slate-500 font-mono text-xs">
            Exercise specification unavailable.
          </div>
        )}
      </div>

      {/* Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
        <div className="text-[11px] font-mono text-slate-500">
          <span>
            Loop: {activeData?.duration || 2.4}s · Tempo: {activeData?.tempoNotation || (typeof activeData?.tempo === 'string' ? activeData.tempo : activeData?.tempo?.notation) || '2-1-2-0'} · Press Esc or {backLabel} to return
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-mono font-bold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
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
              className="px-4 py-2 rounded-xl text-xs font-mono font-bold bg-orange-500 hover:bg-orange-600 text-white flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Play size={13} />
              <span>Practice Now</span>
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in"
    >
      {cardInner}
    </div>
  );
}
