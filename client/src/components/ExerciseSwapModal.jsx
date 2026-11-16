import React, { useState, useEffect, useMemo } from 'react';
import { X, ArrowRight, ArrowLeft, Check, Shuffle, AlertCircle, VolumeX, Maximize2 } from 'lucide-react';
import ExerciseFigure from './ExerciseFigure.jsx';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  ADAPTIVE_SWAP_REASONS,
  findAdaptiveAlternatives,
} from '../services/exerciseAlternatives.js';
import { EXERCISE_REGISTRY } from '../config/exerciseRegistry.js';

export default function ExerciseSwapModal({
  currentExercise,
  cachedExercises = [],
  initialMode = 'adaptive',
  sessionContext = {},
  onSelectVariation,
  onSkipWithoutPenalty,
  onClose,
}) {
  const toast = useToast();
  const [mode, setMode] = useState(initialMode); // 'adaptive' | 'chain'
  const [reason, setReason] = useState(sessionContext?.quietMode ? 'too_noisy' : 'too_noisy');
  const [chainExercises, setChainExercises] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!currentExercise?.progressionChain) {
      setLoading(false);
      return;
    }

    if (cachedExercises?.length > 0) {
      const inChain = cachedExercises
        .filter((e) => e.progressionChain === currentExercise.progressionChain)
        .sort((a, b) => (a.progressionOrder || 0) - (b.progressionOrder || 0));
      if (inChain.length > 0) {
        setChainExercises(inChain);
        setLoading(false);
        return;
      }
    }

    api
      .get(`/bodyweight/exercises?progressionChain=${currentExercise.progressionChain}`)
      .then((res) => {
        const raw = res.data.data;
        const all = Array.isArray(raw) ? raw : raw?.exercises || [];
        const inChain = all
          .filter((e) => e.progressionChain === currentExercise.progressionChain)
          .sort((a, b) => (a.progressionOrder || 0) - (b.progressionOrder || 0));
        setChainExercises(inChain);
      })
      .catch(() => {
        toast.error('Failed to load progression chain variations');
      })
      .finally(() => setLoading(false));
  }, [currentExercise, cachedExercises, toast]);

  const adaptiveResult = useMemo(() => {
    if (!currentExercise?.exerciseKey) return { alternatives: [], honestEmptyReason: null };
    return findAdaptiveAlternatives(
      currentExercise.exerciseKey,
      {
        reason,
        quietMode: Boolean(sessionContext?.quietMode),
        spaceAvailable: sessionContext?.spaceAvailable || 'standard',
        availableEquipment: sessionContext?.availableEquipment || 'all',
      },
      EXERCISE_REGISTRY
    );
  }, [currentExercise?.exerciseKey, reason, sessionContext]);

  return (
    <div
      data-testid="adaptive-swap-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in font-mono"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                Smart Swap &amp; Alternatives
              </span>
              {sessionContext?.quietMode && (
                <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center gap-1">
                  <VolumeX size={11} /> Quiet Mode
                </span>
              )}
              {sessionContext?.spaceAvailable === 'compact' && (
                <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center gap-1">
                  <Maximize2 size={11} /> Compact Space
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1 truncate">
              Alternative for {currentExercise?.name}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Variation Swapper"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="swap-tab-adaptive"
            onClick={() => setMode('adaptive')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-colors ${
              mode === 'adaptive'
                ? 'bg-orange-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Can&apos;t Do This Right Now
          </button>
          <button
            type="button"
            data-testid="swap-tab-chain"
            onClick={() => setMode('chain')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-colors ${
              mode === 'chain'
                ? 'bg-orange-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Progression Ladder
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {mode === 'adaptive' ? (
            <div className="space-y-4">
              {/* Reason Chips */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase text-slate-400 block">
                  Why swap right now?
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ADAPTIVE_SWAP_REASONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      data-testid={`swap-reason-${r.id}`}
                      onClick={() => setReason(r.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        reason === r.id
                          ? 'bg-indigo-600 text-white border-indigo-500'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ranked Alternatives or Honest Empty State */}
              {adaptiveResult.alternatives.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {adaptiveResult.alternatives.map((alt) => (
                    <div
                      key={alt.key}
                      data-testid={`adaptive-alt-card-${alt.key}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 flex flex-col justify-between space-y-2.5"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold uppercase">
                            Noise: {alt.noiseLevel}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[9px] font-bold uppercase">
                            Space: {alt.spaceNeeded}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9px] font-bold uppercase">
                            {alt.difficulty}
                          </span>
                        </div>

                        <ExerciseFigure
                          exerciseKey={alt.key}
                          compact={true}
                          showControls={false}
                          className="h-[130px]"
                        />

                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                          {alt.name}
                        </h4>
                        <p
                          data-testid={`adaptive-alt-why-${alt.key}`}
                          className="text-[11px] font-sans text-slate-600 dark:text-slate-300 leading-relaxed"
                        >
                          {alt.why}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid={`adaptive-select-${alt.key}`}
                        onClick={() => onSelectVariation(alt)}
                        className="w-full py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Shuffle size={13} />
                        <span>Swap In (Counts as Adherence)</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  data-testid="adaptive-honest-empty"
                  className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 space-y-2 text-xs font-sans"
                >
                  <div className="flex items-center gap-2 font-mono font-bold uppercase text-amber-700 dark:text-amber-300">
                    <AlertCircle size={15} />
                    <span>No Direct Match Under All Constraints</span>
                  </div>
                  <p>{adaptiveResult.honestEmptyReason}</p>
                </div>
              )}

              {/* Honest No-Penalty Skip */}
              {onSkipWithoutPenalty && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 font-sans">
                    Constraint won&apos;t allow any alternative? Skipping records no streak penalty.
                  </span>
                  <button
                    type="button"
                    data-testid="swap-no-penalty-skip-btn"
                    onClick={() => onSkipWithoutPenalty(reason)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs text-slate-700 dark:text-slate-200"
                  >
                    Skip Exercise Without Penalty
                  </button>
                </div>
              )}
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-slate-400">
              <div className="w-5 h-5 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mr-3" />
              <span>Loading progression steps…</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {chainExercises.map((ex) => {
                const isCurrent = ex.key === currentExercise.exerciseKey;
                const isEasier = (ex.progressionOrder || 0) < (currentExercise.progressionOrder || 0);

                return (
                  <div
                    key={ex.key}
                    className={`rounded-xl border p-3 flex flex-col justify-between transition-all ${
                      isCurrent
                        ? 'border-orange-500 ring-2 ring-orange-500/30 bg-orange-500/5'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-700 bg-slate-50 dark:bg-slate-950/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-500">
                            Step #{ex.progressionOrder}
                          </span>
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {ex.tier}
                          </span>
                        </div>
                        {isCurrent ? (
                          <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400 flex items-center gap-1">
                            <Check size={12} /> Current
                          </span>
                        ) : isEasier ? (
                          <span className="text-[10px] text-sky-500 font-bold flex items-center gap-1">
                            <ArrowLeft size={10} /> Easier
                          </span>
                        ) : (
                          <span className="text-[10px] text-amber-500 font-bold flex items-center gap-1">
                            Harder <ArrowRight size={10} />
                          </span>
                        )}
                      </div>

                      <div className="mb-2">
                        <ExerciseFigure
                          exerciseKey={ex.key}
                          compact={true}
                          showControls={false}
                          className="h-[140px]"
                        />
                      </div>

                      <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {ex.name}
                      </h4>
                      <p className="text-[10px] text-slate-500 font-sans mt-0.5 line-clamp-2">
                        {ex.cues?.[0] || 'Standard calisthenic form checkpoints.'}
                      </p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                      {isCurrent ? (
                        <span className="px-3 py-1 rounded-lg bg-orange-500/20 text-orange-600 dark:text-orange-400 font-bold text-[11px]">
                          Currently Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectVariation(ex)}
                          className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
                        >
                          <Shuffle size={12} />
                          <span>Select Variation</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
