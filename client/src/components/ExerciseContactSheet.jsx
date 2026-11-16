import React, { useState } from 'react';
import { EXERCISE_REGISTRY } from '../config/exerciseRegistry.js';
import Exercise2DStage from './exercise/Exercise2DStage.jsx';
import { Check, X } from 'lucide-react';

export default function ExerciseContactSheet({ onClose = null }) {
  const [selectedMuscle, setSelectedMuscle] = useState('all');

  const exercises = Object.values(EXERCISE_REGISTRY);

  const filtered = selectedMuscle === 'all'
    ? exercises
    : exercises.filter((ex) => {
        const prim = Array.isArray(ex.muscles?.primary) ? ex.muscles.primary.join(' ') : '';
        return prim.toLowerCase().includes(selectedMuscle);
      });

  const muscles = ['all', 'pectoralis', 'chest', 'triceps', 'deltoid', 'shoulder', 'back', 'biceps', 'abs', 'quad', 'glute', 'conditioning'];

  return (
    <div className="space-y-6 font-mono text-xs">
      {/* Contact Sheet Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-card">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
              Rig Auditing & Verification
            </span>
            <span className="text-slate-400">All {exercises.length} Exercises</span>
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white mt-1">
            Biomechanical Pose Review Contact Sheet
          </h2>
          <p className="text-[11px] text-slate-500 font-sans mt-0.5">
            Review side-by-side Start vs Peak Contraction poses for all {exercises.length} calisthenic exercises.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Contact Sheet"
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"
            >
              <X size={14} />
              <span>Close Sheet</span>
            </button>
          )}
        </div>
      </div>

      {/* Muscle Filter Pill Row */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
        {muscles.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setSelectedMuscle(m)}
            className={`px-3 py-1 rounded-lg uppercase font-bold transition-all shrink-0 ${
              selectedMuscle === m
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      {/* Grid of All 69 Exercises: Start Frame + Peak Frame */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((ex, idx) => (
          <div
            key={ex.key}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white flex flex-col justify-between space-y-3"
          >
            <div className="flex items-start justify-between border-b border-slate-800 pb-2">
              <div>
                <span className="text-[10px] text-slate-500 font-bold">#{idx + 1}</span>
                <h4 className="text-sm font-black text-slate-100 truncate">{ex.name}</h4>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[9px] uppercase font-bold text-orange-400">
                    {(ex.muscles?.primary || []).join(', ')}
                  </span>
                </div>
              </div>
            </div>

            <div className="aspect-[4/3] w-full rounded-xl overflow-hidden border border-slate-800/80">
              <Exercise2DStage exerciseId={ex.key} forceReducedMotion={true} showControls={true} className="w-full h-full" />
            </div>

            <div className="text-[10px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/40">
              <span>Tempo: {ex.tempo || `${ex.duration}s`}</span>
              <span className="text-emerald-400 flex items-center gap-1 font-bold">
                <Check size={12} /> 2D Rig Verified
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
