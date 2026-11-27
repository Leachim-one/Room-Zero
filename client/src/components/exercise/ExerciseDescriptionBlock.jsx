import React from 'react';
import { Shield, AlertCircle, Wind, Gauge, ArrowRight, ArrowLeft } from 'lucide-react';
import { getMuscle } from '../../config/muscleTaxonomy.js';

/**
 * ExerciseDescriptionBlock
 * Comprehensive, static biomechanical instruction block for calisthenics form cues.
 * Follows strict progressive calisthenics principles with easier/harder variations.
 */
export const ExerciseDescriptionBlock = ({
  exerciseData,
  onSelectVariation,
  className = '',
}) => {
  if (!exerciseData) return null;

  const {
    summary,
    primaryMuscles = [],
    secondaryMuscles = [],
    steps = [],
    tempo = '2-1-2-0',
    tempoNotation = null,
    breathing = 'Inhale on eccentric lowering, exhale forcefully through pursed lips on concentric drive.',
    mistakes = [],
    easierVariation = null,
    harderVariation = null,
    safetyNote = '',
    reviewed = false,
    sources = [],
    noiseLevel = null,
    impact = null,
    spaceNeeded = null,
    difficulty = null,
    movementPattern = null,
    durationEstimate = null,
  } = exerciseData;

  const tempoText =
    tempoNotation || (typeof tempo === 'string' ? tempo : tempo?.notation) || '2-1-2-0';

  return (
    <div className={`space-y-6 text-sm text-[var(--text-secondary)] ${className}`} data-testid="exercise-description-block">
      {/* 1. Summary & Review State */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            “{summary}”
          </p>
          {!reviewed && (
            <span
              className="text-xs px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--warning-tint)] text-[var(--warning-text)] border border-[var(--warning-border)] shrink-0 font-medium"
              title="Awaiting final technical review"
            >
              In review
            </span>
          )}
        </div>
      </div>

      {/* 2. Target Muscles */}
      <div className="p-4 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
        <span className="text-xs font-semibold text-[var(--text-secondary)] block">
          Muscles worked
        </span>
        <div className="flex flex-wrap gap-2">
          {primaryMuscles.map((id) => {
            const m = getMuscle(id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-semibold"
              >
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                {m.anatomicalName} <span className="opacity-80 font-normal">({m.plainAlias})</span>
              </span>
            );
          })}
          {secondaryMuscles.map((id) => {
            const m = getMuscle(id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--warning-tint)] text-[var(--warning-text)] border border-[var(--warning-border)] text-xs font-medium"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--warning)]" />
                {m.anatomicalName} <span className="opacity-80 font-normal">({m.plainAlias})</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* 3. Numbered Execution Steps */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-[var(--text-primary)]">
          How to perform
        </h4>
        <ol className="space-y-2.5">
          {steps.map((step, idx) => (
            <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-[var(--text-secondary)]">
              <span className="w-6 h-6 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-mono font-bold flex items-center justify-center shrink-0 text-xs mt-0.5">
                {idx + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* 4. Tempo & Breathing Cadence */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="p-3.5 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
          <div className="flex items-center gap-1.5 text-[var(--text-secondary)] text-xs font-semibold">
            <Gauge className="w-4 h-4 text-[var(--accent-text)]" />
            <span>Target tempo</span>
          </div>
          <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
            {tempoText}
          </p>
          <span className="text-xs text-[var(--text-muted)] block">
            Down — Hold — Up — Reset
          </span>
        </div>

        <div className="p-3.5 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
          <div className="flex items-center gap-1.5 text-[var(--text-secondary)] text-xs font-semibold">
            <Wind className="w-4 h-4 text-[var(--info)]" />
            <span>Breathing</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {breathing}
          </p>
        </div>
      </div>

      {/* 5. Common Mistakes */}
      {mistakes.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-[var(--danger-text)] flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" />
            <span>Common mistakes to avoid</span>
          </h4>
          <ul className="space-y-1.5 text-sm text-[var(--text-secondary)]">
            {mistakes.map((m, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-[var(--danger)] font-bold shrink-0">•</span>
                <span>{m}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 6. Easier / Harder Variations */}
      {(easierVariation || harderVariation) && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
          <span className="text-xs font-semibold text-[var(--text-secondary)] block">
            Progression variations
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {easierVariation && (
              <button
                type="button"
                onClick={() => onSelectVariation?.(easierVariation.key)}
                className="min-h-[44px] p-3 rounded-[var(--r-md)] text-left bg-[var(--bg-elevated)] hover:border-[var(--accent-border)] border border-[var(--border-subtle)] transition-colors flex items-center justify-between group"
              >
                <div>
                  <span className="text-xs text-[var(--text-muted)] block">
                    Easier step
                  </span>
                  <span className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors">
                    {easierVariation.name}
                  </span>
                </div>
                <ArrowLeft className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent-text)] shrink-0" />
              </button>
            )}
            {harderVariation && (
              <button
                type="button"
                onClick={() => onSelectVariation?.(harderVariation.key)}
                className="min-h-[44px] p-3 rounded-[var(--r-md)] text-left bg-[var(--bg-elevated)] hover:border-[var(--accent-border)] border border-[var(--border-subtle)] transition-colors flex items-center justify-between group"
              >
                <div>
                  <span className="text-xs text-[var(--text-muted)] block">
                    Harder step
                  </span>
                  <span className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors">
                    {harderVariation.name}
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent-text)] shrink-0" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 7. Safety Note */}
      {safetyNote && (
        <div className="p-3.5 rounded-[var(--r-md)] bg-[var(--warning-tint)] border border-[var(--warning-border)] text-xs text-[var(--warning-text)] flex items-start gap-2.5">
          <Shield className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{safetyNote}</p>
        </div>
      )}

      {/* 8. Context Tags & Sources */}
      {(difficulty || noiseLevel || impact || spaceNeeded || durationEstimate?.label) && (
        <div
          data-testid="detail-adaptive-tags"
          className="flex flex-wrap gap-2 pt-3 border-t border-[var(--border-subtle)] text-xs"
        >
          {difficulty && (
            <span className="px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] capitalize">
              {difficulty}
            </span>
          )}
          {movementPattern && (
            <span className="px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              {movementPattern.replace(/_/g, ' ')}
            </span>
          )}
          {noiseLevel && (
            <span className="px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Noise: {noiseLevel}
            </span>
          )}
          {impact && (
            <span className="px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Impact: {impact}
            </span>
          )}
          {spaceNeeded && (
            <span className="px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Space: {spaceNeeded}
            </span>
          )}
          {durationEstimate?.label && (
            <span className="px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] font-semibold">
              Est: {durationEstimate.label}
            </span>
          )}
        </div>
      )}

      {Array.isArray(sources) && sources.length > 0 && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)] block">
            References
          </span>
          <div className="flex flex-wrap gap-2">
            {sources.map((src, sIdx) => (
              <a
                key={sIdx}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center text-xs text-[var(--info-text)] hover:underline bg-[var(--info-tint)] border border-[var(--info-border)] px-3 py-1.5 rounded-[var(--r-md)]"
              >
                {src.organisation || 'Reference'}: {src.title}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ExerciseDescriptionBlock;
