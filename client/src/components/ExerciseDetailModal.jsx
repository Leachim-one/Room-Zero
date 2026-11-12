import React, { useState, useEffect } from 'react';
import {
  X,
  Zap,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Play,
  ArrowRight,
  Sparkles,
  ShieldAlert,
  Info,
} from 'lucide-react';
import ExerciseAnimator, { Figure2DSVG, MUSCLE_PALETTE } from './ExerciseAnimator.jsx';
import { EXERCISE_ANIMATIONS } from '../config/exerciseAnimations.js';
import { ExerciseVideoStage } from './exercise/ExerciseVideoStage.jsx';
import { MiniMuscleMap } from './exercise/MiniMuscleMap.jsx';
import { ExerciseDescriptionBlock } from './exercise/ExerciseDescriptionBlock.jsx';

export default function ExerciseDetailModal({ exercise, isOpen, onClose, onStartWorkout }) {
  if (!isOpen || !exercise) return null;

  const exKey = exercise.key || exercise.exerciseId || 'bench_seated_knee_tuck';
  const anim = EXERCISE_ANIMATIONS[exKey] || EXERCISE_ANIMATIONS.standard_pushup || {};

  const [manifest, setManifest] = useState(null);
  const [loadingManifest, setLoadingManifest] = useState(true);

  // Fetch pre-baked 3D realistic video manifest if available
  useEffect(() => {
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

  const checkpoints = exercise.cues && exercise.cues.length > 0
    ? exercise.cues
    : anim.cues || ['Maintain rigid core tension and controlled cadence.'];

  const mistakes = exercise.commonMistakes && exercise.commonMistakes.length > 0
    ? exercise.commonMistakes
    : ['Allowing hips or spine to lose tension during execution.'];

  const primaryMuscle = exercise.primaryMuscle || anim.primaryMuscle || 'chest';
  const muscleColor = MUSCLE_PALETTE[primaryMuscle] || '#ea580c';

  return (
    <div
      data-testid="exercise-detail-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in"
    >
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className="p-1.5 rounded-xl border"
              style={{
                backgroundColor: `${muscleColor}15`,
                borderColor: `${muscleColor}30`,
                color: muscleColor,
              }}
            >
              <Zap size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mono font-bold text-base text-slate-900 dark:text-white">
                  {exercise.name || manifest?.name || anim.name || 'Calisthenic Exercise'}
                </h2>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                  {exercise.tier || 'Intermediate'}
                </span>
                {manifest ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    3D Realistic Studio v2
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-slate-400">
                    2D Vector Rig
                  </span>
                )}
              </div>
              <p className="text-[11px] font-mono text-slate-500">
                Calisthenic Biomechanics & Form Inspection
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-detail-modal-btn"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {manifest ? (
            /* 3D Realistic Anatomy Video Stage & Description Suite */
            <div className="space-y-6">
              <div className="w-full flex justify-center">
                <div className="w-full max-w-xl">
                  <ExerciseVideoStage
                    manifest={manifest}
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
                    primaryMuscles={manifest.muscles?.primary}
                    secondaryMuscles={manifest.muscles?.secondary}
                  />
                </div>

                {/* 2. Structured Biomechanical Instructions */}
                <div className="md:col-span-2 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm">
                  <ExerciseDescriptionBlock
                    exerciseData={{
                      ...manifest,
                      primaryMuscles: manifest.muscles?.primary,
                      secondaryMuscles: manifest.muscles?.secondary,
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Fallback to legacy 2D animator for unmigrated exercises */
            <div className="space-y-5">
              <div className="w-full">
                <ExerciseAnimator
                  exercise={exercise}
                  exerciseId={exKey}
                  animData={anim}
                  className="w-full"
                />
              </div>

              {/* Legacy Checkpoints & Mistakes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                    <CheckCircle2 size={15} className="text-emerald-500" />
                    <span>Form Checkpoints</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    {checkpoints.map((cp, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-emerald-500 font-bold">•</span>
                        <span>{cp}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                    <AlertTriangle size={15} className="text-amber-500" />
                    <span>Common Mistakes</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    {mistakes.map((m, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-amber-500 font-bold">•</span>
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
          <div className="text-[11px] font-mono text-slate-500">
            {manifest ? (
              <span>Loop: {manifest.duration}s · Tempo: {manifest.tempo} · In-House 3D Baked</span>
            ) : (
              <span>2D Kinematic Model · Cadence 4.0s</span>
            )}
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
