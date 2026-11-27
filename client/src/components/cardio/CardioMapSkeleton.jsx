import React from 'react';
import { Compass, Navigation, Radio } from 'lucide-react';

/**
 * CardioMapSkeleton
 * High-tech cartographic skeleton loader displayed while MapLibre GL JS
 * initializes and vector tiles stream in.
 */
export const CardioMapSkeleton = ({ className = '' }) => {
  return (
    <div
      data-testid="cardio-map-skeleton"
      className={`relative w-full h-full min-h-[380px] bg-[var(--bg-canvas)] flex flex-col items-center justify-center overflow-hidden select-none ${className}`}
      aria-label="Loading Vector Map"
    >
      {/* Background Subtle Coordinate Grid */}
      <div
        className="absolute inset-0 opacity-[0.05] pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(to right, var(--accent) 1px, transparent 1px),
            linear-gradient(to bottom, var(--accent) 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px',
        }}
      />

      {/* Concentric Reference Rings */}
      <div className="absolute w-72 h-72 rounded-full border border-[var(--border-subtle)] pointer-events-none" />
      <div className="absolute w-48 h-48 rounded-full border border-[var(--border-subtle)] pointer-events-none" />
      <div className="absolute w-24 h-24 rounded-full border border-[var(--border-subtle)] pointer-events-none" />

      {/* Center Cartography Status */}
      <div className="relative z-10 flex flex-col items-center text-center px-4 space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] flex items-center justify-center text-[var(--accent)]">
          <Compass className="w-6 h-6" />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2">
            <Radio className="w-4 h-4 text-[var(--info)]" />
            <span className="text-xs font-semibold text-[var(--text-primary)] tracking-wide">
              Initializing vector cartography
            </span>
          </div>
          <p className="font-mono text-xs text-[var(--text-secondary)]">
            OpenFreeMap • Pedestrian street network
          </p>
        </div>

        {/* Telemetry Indicator Pill */}
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-secondary)]">
          <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
          <span>Loading map tiles • 6.435°N 3.448°E</span>
        </div>
      </div>
    </div>
  );
};

export default CardioMapSkeleton;
