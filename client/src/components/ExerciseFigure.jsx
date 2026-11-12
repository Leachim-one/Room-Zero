import React, { useState } from 'react';
import ExerciseAnimator, { Figure2DSVG, MUSCLE_PALETTE } from './ExerciseAnimator.jsx';

export { Figure2DSVG, Figure2DSVG as FigureSVG, MUSCLE_PALETTE };

/**
 * ExerciseFigure
 * Seamless wrapper component delegating to pre-baked 3D realistic studio assets
 * with graceful fallback to ExerciseAnimator (BF-1 2D SVG).
 */
export default function ExerciseFigure({
  exercise,
  exerciseKey,
  animData,
  compact = false,
  showControls = true,
  speed = null,
  paused = false,
  viewMode = null,
  className = '',
  width = '100%',
  height = '100%',
}) {
  const key = exerciseKey || exercise?.key || exercise?.exerciseId;
  const known3DKeys = ['bench_seated_knee_tuck', 'incline_pushup', 'wall_pushup'];
  const [has3D, setHas3D] = useState(known3DKeys.includes(key));

  if (has3D && compact) {
    return (
      <div
        className={`relative aspect-square w-full rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center shadow-sm group ${className}`}
        style={{ width, height }}
      >
        <img
          src={`/media/exercises/${key}/poster.webp`}
          alt={exercise?.name || key}
          className="w-full h-full object-contain p-1 transition-transform duration-300 group-hover:scale-105"
          onError={() => setHas3D(false)}
          loading="lazy"
        />
        <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-white/90 dark:bg-slate-900/90 text-orange-600 dark:text-orange-400 border border-slate-200 dark:border-slate-700 shadow-xs">
          3D
        </div>
      </div>
    );
  }

  return (
    <ExerciseAnimator
      exercise={exercise}
      exerciseId={key}
      animData={animData}
      compact={compact}
      showControls={showControls}
      speed={speed}
      paused={paused}
      viewMode={viewMode}
      className={className}
      width={width}
      height={height}
    />
  );
}
