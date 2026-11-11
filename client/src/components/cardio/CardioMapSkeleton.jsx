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
      className={`relative w-full h-full min-h-[380px] bg-slate-100 dark:bg-[#070a12] flex flex-col items-center justify-center overflow-hidden select-none ${className}`}
      aria-label="Loading Vector Map"
    >
      {/* Background Radar Grid Pattern */}
      <div
        className="absolute inset-0 opacity-[0.06] dark:opacity-[0.12] pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(to right, #ea580c 1px, transparent 1px),
            linear-gradient(to bottom, #ea580c 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px',
        }}
      />

      {/* Concentric Radar Rings */}
      <div className="absolute w-72 h-72 rounded-full border border-orange-500/10 dark:border-orange-500/20 animate-ping pointer-events-none" />
      <div className="absolute w-48 h-48 rounded-full border border-cyan-500/20 dark:border-cyan-500/30 pointer-events-none" />
      <div className="absolute w-24 h-24 rounded-full border border-slate-300 dark:border-slate-800 pointer-events-none" />

      {/* Center Radar Scanner Icon & Status */}
      <div className="relative z-10 flex flex-col items-center text-center px-4 space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 shadow-lg flex items-center justify-center text-orange-600 dark:text-orange-400">
          <Compass className="w-6 h-6 animate-spin" style={{ animationDuration: '6s' }} />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2">
            <Radio className="w-3.5 h-3.5 text-cyan-500 animate-pulse" />
            <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 tracking-widest uppercase">
              Initializing Vector Cartography
            </span>
          </div>
          <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            OpenFreeMap Engine // Foot-Walking Vector Hierarchy
          </p>
        </div>

        {/* Telemetry Indicator Pill */}
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/60 dark:bg-slate-900/60 border border-slate-300/80 dark:border-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-400">
          <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
          <span>STREAMING TILES // LAT 6.435°N LON 3.448°E</span>
        </div>
      </div>
    </div>
  );
};

export default CardioMapSkeleton;
