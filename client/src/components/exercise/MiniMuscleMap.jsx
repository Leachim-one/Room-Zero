import React from 'react';
import { MUSCLE_TAXONOMY, MUSCLE_PALETTE, getMuscle } from '../../config/muscleTaxonomy.js';

/**
 * MiniMuscleMap
 * Original front and back anatomical silhouettes rendered in pure SVG.
 * Highlights primary worked muscles in saturated red-orange and secondary in amber.
 */
export const MiniMuscleMap = ({
  primaryMuscles = [],
  secondaryMuscles = [],
  className = '',
  showLegend = true,
}) => {
  const primarySet = new Set(primaryMuscles);
  const secondarySet = new Set(secondaryMuscles);

  const getFillForMuscle = (muscleId) => {
    if (primarySet.has(muscleId)) return MUSCLE_PALETTE.primary.hex;
    if (secondarySet.has(muscleId)) return MUSCLE_PALETTE.secondary.hex;
    return 'currentColor';
  };

  const getOpacityForMuscle = (muscleId) => {
    if (primarySet.has(muscleId)) return 0.95;
    if (secondarySet.has(muscleId)) return 0.55;
    return 0.15;
  };

  // Base humanoid body silhouettes (simplified anatomical contours)
  // ViewBox: 0 0 100 200
  const baseSilhouette = {
    head: 'M 50,8 C 44,8 41,13 41,20 C 41,27 44,32 50,32 C 56,32 59,27 59,20 C 59,13 56,8 50,8 Z',
    neck: 'M 46,32 L 54,32 L 56,42 L 44,42 Z',
    torsoArmsLegs: `
      M 44,42 L 32,48 L 22,58 L 18,92 L 15,118 L 18,122 L 22,96 L 28,68 L 32,74 L 32,118 L 36,124 L 34,166 L 35,194 L 40,195 L 42,166 L 46,128 L 50,128 L 54,128 L 58,166 L 60,195 L 65,194 L 66,166 L 64,124 L 68,118 L 68,74 L 72,68 L 78,96 L 82,122 L 85,118 L 82,92 L 78,58 L 68,48 L 56,42 Z
    `,
  };

  return (
    <div className={`flex flex-col items-center select-none ${className}`} data-testid="mini-muscle-map">
      <div className="flex items-center justify-center gap-4 py-2">
        {/* FRONT ANATOMICAL SILHOUETTE */}
        <div className="flex flex-col items-center">
          <span className="text-xs font-medium text-[var(--text-secondary)] mb-1">
            Front
          </span>
          <svg
            viewBox="0 0 100 200"
            className="w-20 h-40 text-[var(--text-muted)] transition-colors"
            role="img"
            aria-label="Front muscle map silhouette"
          >
            {/* Neutral Body Base */}
            <path d={baseSilhouette.head} fill="currentColor" opacity="0.28" />
            <path d={baseSilhouette.neck} fill="currentColor" opacity="0.28" />
            <path d={baseSilhouette.torsoArmsLegs} fill="currentColor" opacity="0.22" />

            {/* Muscle Overlays */}
            {Object.values(MUSCLE_TAXONOMY).map((m) => {
              const pathData = m.bodyMap2D?.front;
              if (!pathData) return null;
              const isTarget = primarySet.has(m.id) || secondarySet.has(m.id);
              if (!isTarget) return null;

              return (
                <path
                  key={`front-${m.id}`}
                  d={pathData}
                  fill={getFillForMuscle(m.id)}
                  opacity={getOpacityForMuscle(m.id)}
                  className="transition-all duration-300"
                />
              );
            })}
          </svg>
        </div>

        {/* BACK ANATOMICAL SILHOUETTE */}
        <div className="flex flex-col items-center">
          <span className="text-xs font-medium text-[var(--text-secondary)] mb-1">
            Back
          </span>
          <svg
            viewBox="0 0 100 200"
            className="w-20 h-40 text-[var(--text-muted)] transition-colors"
            role="img"
            aria-label="Back muscle map silhouette"
          >
            {/* Neutral Body Base */}
            <path d={baseSilhouette.head} fill="currentColor" opacity="0.28" />
            <path d={baseSilhouette.neck} fill="currentColor" opacity="0.28" />
            <path d={baseSilhouette.torsoArmsLegs} fill="currentColor" opacity="0.22" />

            {/* Muscle Overlays */}
            {Object.values(MUSCLE_TAXONOMY).map((m) => {
              const pathData = m.bodyMap2D?.back;
              if (!pathData) return null;
              const isTarget = primarySet.has(m.id) || secondarySet.has(m.id);
              if (!isTarget) return null;

              return (
                <path
                  key={`back-${m.id}`}
                  d={pathData}
                  fill={getFillForMuscle(m.id)}
                  opacity={getOpacityForMuscle(m.id)}
                  className="transition-all duration-300"
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Legend & Plain Aliases */}
      {showLegend && (
        <div className="w-full mt-2 pt-2.5 border-t border-[var(--border-subtle)] text-xs space-y-1.5">
          {primaryMuscles.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0" />
              <span className="font-semibold text-[var(--text-secondary)]">Primary:</span>
              <span className="text-[var(--text-primary)]">
                {primaryMuscles.map((id) => `${getMuscle(id).anatomicalName} (${getMuscle(id).plainAlias})`).join(', ')}
              </span>
            </div>
          )}
          {secondaryMuscles.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="w-2 h-2 rounded-full bg-[var(--warning)] shrink-0 opacity-85" />
              <span className="font-semibold text-[var(--text-secondary)]">Secondary:</span>
              <span className="text-[var(--text-secondary)]">
                {secondaryMuscles.map((id) => `${getMuscle(id).anatomicalName} (${getMuscle(id).plainAlias})`).join(', ')}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MiniMuscleMap;
