import React from 'react';
import { resolveExerciseKey, getExercise } from '../config/exerciseRegistry.js';
import Exercise2DStage from './exercise/Exercise2DStage.jsx';

/**
 * ExerciseFigure
 * Bounded media wrapper for Body Forge 2D illustrated exercise animations.
 * Enforces aspect-square geometry, overflow-hidden clipping, CSS layout/paint containment,
 * and strict canonical key -> visual SSOT (never silently falls back to another exercise).
 */
export default function ExerciseFigure({
  exercise,
  exerciseKey,
  compact = false,
  showControls = true,
  paused = false,
  onOpenDetail,
  className = '',
}) {
  const key = resolveExerciseKey(exerciseKey || exercise);
  const exMeta = getExercise(key);

  if (!key || !exMeta) {
    return (
      <div
        data-testid="exercise-media-box"
        data-exercise-id=""
        style={{ contain: 'layout paint' }}
        className={`relative aspect-square w-full max-w-full rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center p-4 text-center ${className}`}
      >
        <span className="text-xs font-mono font-medium text-slate-400">Exercise Unavailable</span>
      </div>
    );
  }

  if (compact) {
    const interactiveProps = onOpenDetail
      ? {
          role: 'button',
          tabIndex: 0,
          onClick: (e) => {
            e.stopPropagation();
            onOpenDetail(exercise || exMeta);
          },
          onKeyDown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenDetail(exercise || exMeta);
            }
          },
          'aria-label': `Inspect ${exMeta.name} form detail`,
        }
      : {};

    return (
      <div
        {...interactiveProps}
        data-testid="exercise-media-box"
        data-exercise-id={key}
        style={{ contain: 'layout paint' }}
        className={`relative aspect-square w-full max-w-full rounded-2xl overflow-hidden bg-white border border-slate-200 dark:border-slate-800 flex items-center justify-center shadow-sm group ${
          onOpenDetail ? 'cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-500' : ''
        } ${className}`}
      >
        <Exercise2DStage
          exerciseId={key}
          compact={true}
          showControls={false}
          paused={paused}
          className="w-full h-full"
        />
      </div>
    );
  }

  return (
    <div
      data-testid="exercise-media-box"
      data-exercise-id={key}
      style={{ contain: 'layout paint' }}
      className={`grid place-items-center w-full max-w-full overflow-hidden rounded-2xl ${className}`}
    >
      <Exercise2DStage
        exerciseId={key}
        compact={false}
        showControls={showControls}
        paused={paused}
        className="w-full max-w-[380px] aspect-square"
      />
    </div>
  );
}
