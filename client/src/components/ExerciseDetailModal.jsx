import React, { useState, useEffect } from 'react';
import {
  X,
  Zap,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Play,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { resolveExerciseKey, getExercise } from '../config/exerciseRegistry.js';
import { ExerciseVideoStage } from './exercise/ExerciseVideoStage.jsx';
import { MiniMuscleMap } from './exercise/MiniMuscleMap.jsx';
import { ExerciseDescriptionBlock } from './exercise/ExerciseDescriptionBlock.jsx';

export default function ExerciseDetailModal({ exercise, isOpen, onClose, onStartWorkout }) {
  if (!isOpen || !exercise) return null;

  const exKey = resolveExerciseKey(exercise);
  const exMeta = getExercise(exKey);

  const [manifest, setManifest] = useState(null);
  const [loadingManifest, setLoadingManifest] = useState(true);

  // Fetch pre-baked 3D realistic video manifest
  useEffect(() => {
    if (!exKey) return;
    let active = true;
    setLoadingManifest(true);
    fetch(`/media/exercises/${exKey}/manifest.json`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active) {
          setManifest(data);
          setLoadingManifest(false);
        }
      })
      .catch(() => {
        if (active) {
          setManifest(null);
          setLoadingManifest(false);
        }
      });

    return () => {
      active = false;
    };
  }, [exKey]);

  // Handle Escape key to close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeData = manifest || (exMeta ? {
    exerciseId: exKey,
    name: exMeta.name,
    summary: exMeta.summary,
    duration: exMeta.duration,
    tempo: exMeta.tempo,
    phases: exMeta.phases,
    muscles: exMeta.muscles,
    steps: exMeta.steps,
    breathing: exMeta.breathing,
    mistakes: exMeta.mistakes,
    safetyNote: exMeta.safetyNote,
    variations: exMeta.variations,
    videoSources: { mp4: `/media/exercises/${exKey}/loop.mp4` },
    poster: `/media/exercises/${exKey}/poster.webp`,
    stills: exMeta.media,
  } : null);

  const primaryMuscle = activeData?.muscles?.primary?.[0] || 'chest';

  return (
    <div
      data-testid="exercise-detail-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in"
    >
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              data-testid="back-to-catalogue-btn"
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors shadow-xs"
              title="Return to Exercise Catalogue"
            >
              <ArrowLeft size={14} className="text-orange-500" />
              <span>Back to Catalogue</span>
            </button>
            <div className="hidden sm:block h-6 w-px bg-slate-200 dark:border-slate-800" />
            <div className="hidden sm:flex p-1.5 rounded-xl border bg-orange-500/15 border-orange-500/30 text-orange-500">
              <Zap size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mono font-bold text-base text-slate-900 dark:text-white">
                  {activeData?.name || exercise.name || 'Calisthenic Movement'}
                </h2>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                  {exercise.tier || 'Adaptive'}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-mono">
                {activeData?.summary || 'Standard calisthenics movement pattern.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {activeData ? (
            <div className="space-y-6">
              <div className="w-full flex justify-center">
                <div className="w-full max-w-xl">
                  <ExerciseVideoStage
                    manifest={activeData}
                    studioVariant="white"
                    className="w-full"
                  />
                </div>
              </div>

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
              Loading movement specification...
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
          <div className="text-[11px] font-mono text-slate-500">
            <span>Loop: {activeData?.duration || 2.4}s · Tempo: {activeData?.tempo || '2-1-2-0'} · 3D Biomechanical Studio</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-mono font-bold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Close
            </button>
            {onStartWorkout && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartWorkout(exercise);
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
    </div>
  );
}
