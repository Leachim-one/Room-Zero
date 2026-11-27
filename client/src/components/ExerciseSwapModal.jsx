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
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-[var(--bg-scrim)] animate-fade-in"
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--r-xl)] w-full max-w-4xl max-h-[88dvh] flex flex-col shadow-[var(--shadow-md)] overflow-hidden">
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 p-4 sm:p-5 border-b border-[var(--border-subtle)] shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                Smart swap &amp; alternatives
              </span>
              {sessionContext?.quietMode && (
                <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] text-xs font-semibold bg-[var(--info-tint)] text-[var(--info-text)] border border-[var(--info-border)] flex items-center gap-1">
                  <VolumeX size={12} /> Quiet mode
                </span>
              )}
              {sessionContext?.spaceAvailable === 'compact' && (
                <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] text-xs font-semibold bg-[var(--info-tint)] text-[var(--info-text)] border border-[var(--info-border)] flex items-center gap-1">
                  <Maximize2 size={12} /> Compact space
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-bold font-display text-[var(--text-primary)] mt-1.5">
              Alternative for {currentExercise?.name}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Variation Swapper"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--r-md)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-[var(--border-subtle)] flex items-center gap-2 overflow-x-auto rz-tabs-scroller shrink-0">
          <button
            type="button"
            data-testid="swap-tab-adaptive"
            onClick={() => setMode('adaptive')}
            className={`min-h-[44px] shrink-0 px-3.5 py-2 rounded-[var(--r-md)] text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'adaptive'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
            }`}
          >
            Can&apos;t Do This Right Now
          </button>
          <button
            type="button"
            data-testid="swap-tab-chain"
            onClick={() => setMode('chain')}
            className={`min-h-[44px] shrink-0 px-3.5 py-2 rounded-[var(--r-md)] text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'chain'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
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
              <div className="space-y-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                  Why swap right now?
                </span>
                <div className="flex flex-wrap gap-2">
                  {ADAPTIVE_SWAP_REASONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      data-testid={`swap-reason-${r.id}`}
                      onClick={() => setReason(r.id)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] text-xs font-semibold border transition-colors ${
                        reason === r.id
                          ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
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
                      className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--success-tint)] text-[var(--success-text)] border border-[var(--success-border)] text-xs font-medium capitalize">
                            Noise: {alt.noiseLevel}
                          </span>
                          <span className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--info-tint)] text-[var(--info-text)] border border-[var(--info-border)] text-xs font-medium capitalize">
                            Space: {alt.spaceNeeded}
                          </span>
                          <span className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] text-xs font-medium capitalize">
                            {alt.difficulty}
                          </span>
                        </div>

                        <ExerciseFigure
                          exerciseKey={alt.key}
                          compact={true}
                          showControls={false}
                          className="h-[140px]"
                        />

                        <h4 className="text-sm font-bold font-display text-[var(--text-primary)]">
                          {alt.name}
                        </h4>
                        <p
                          data-testid={`adaptive-alt-why-${alt.key}`}
                          className="text-xs text-[var(--text-secondary)] leading-relaxed"
                        >
                          {alt.why}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid={`adaptive-select-${alt.key}`}
                        onClick={() => onSelectVariation(alt)}
                        className="w-full min-h-[44px] py-2 px-3 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Shuffle size={14} />
                        <span>Swap In (Counts as Adherence)</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  data-testid="adaptive-honest-empty"
                  className="p-4 rounded-[var(--r-md)] border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)] space-y-2 text-sm"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertCircle size={16} />
                    <span>No direct match under all constraints</span>
                  </div>
                  <p className="text-xs leading-relaxed">{adaptiveResult.honestEmptyReason}</p>
                </div>
              )}

              {/* Honest No-Penalty Skip */}
              {onSkipWithoutPenalty && (
                <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-secondary)]">
                    Constraint won&apos;t allow any alternative? Skipping records no streak penalty.
                  </span>
                  <button
                    type="button"
                    data-testid="swap-no-penalty-skip-btn"
                    onClick={() => onSkipWithoutPenalty(reason)}
                    className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] font-semibold text-xs text-[var(--text-primary)]"
                  >
                    Skip Exercise Without Penalty
                  </button>
                </div>
              )}
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-[var(--text-secondary)]">
              <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mr-3" />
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
                    className={`rounded-[var(--r-lg)] border p-3.5 flex flex-col justify-between transition-colors ${
                      isCurrent
                        ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
                        : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-mono font-semibold text-[var(--text-secondary)]">
                            Step #{ex.progressionOrder}
                          </span>
                          <span className="text-xs capitalize font-medium px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                            {ex.tier}
                          </span>
                        </div>
                        {isCurrent ? (
                          <span className="text-xs font-semibold text-[var(--accent-text)] flex items-center gap-1">
                            <Check size={14} /> Current
                          </span>
                        ) : isEasier ? (
                          <span className="text-xs text-[var(--info-text)] font-semibold flex items-center gap-1">
                            <ArrowLeft size={12} /> Easier
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--warning-text)] font-semibold flex items-center gap-1">
                            Harder <ArrowRight size={12} />
                          </span>
                        )}
                      </div>

                      <div className="mb-2.5">
                        <ExerciseFigure
                          exerciseKey={ex.key}
                          compact={true}
                          showControls={false}
                          className="h-[140px]"
                        />
                      </div>

                      <h4 className="text-sm font-bold font-display text-[var(--text-primary)] truncate">
                        {ex.name}
                      </h4>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                        {ex.cues?.[0] || 'Standard calisthenic form checkpoints.'}
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex justify-end">
                      {isCurrent ? (
                        <span className="min-h-[44px] inline-flex items-center px-3 py-1.5 rounded-[var(--r-md)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] font-semibold text-xs">
                          Currently Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectVariation(ex)}
                          className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center gap-1.5 transition-colors"
                        >
                          <Shuffle size={14} />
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
