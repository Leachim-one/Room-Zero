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
    <div className={`space-y-6 text-sm text-slate-700 dark:text-slate-300 font-sans ${className}`} data-testid="exercise-description-block">
      {/* 1. Summary & Review State */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 italic">
            "{summary}"
          </p>
          {!reviewed && (
            <span
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0"
              title="Awaiting final technical review by head coach"
            >
              PENDING REVIEW
            </span>
          )}
        </div>
      </div>

      {/* 2. FEEL IT IN: Primary & Secondary Muscles with Plain Aliases */}
      <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2">
        <span className="text-[10px] font-mono uppercase font-bold text-slate-600 dark:text-slate-400 tracking-wider block">
          Feel It In (Target Musculature)
        </span>
        <div className="flex flex-wrap gap-2">
          {primaryMuscles.map((id) => {
            const m = getMuscle(id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 font-mono text-xs font-semibold"
              >
                <span className="w-2 h-2 rounded-full bg-orange-600 dark:bg-orange-500" />
                {m.anatomicalName} <span className="opacity-75 font-normal">({m.plainAlias})</span>
              </span>
            );
          })}
          {secondaryMuscles.map((id) => {
            const m = getMuscle(id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-mono text-xs font-medium"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 opacity-75" />
                {m.anatomicalName} <span className="opacity-75 font-normal">({m.plainAlias})</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* 3. Numbered Execution Steps (Synchronized with animation phases) */}
      <div className="space-y-3">
        <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-2">
          Execution Steps
        </h4>
        <ol className="space-y-2.5">
          {steps.map((step, idx) => (
            <li key={idx} className="flex items-start gap-3 text-xs leading-relaxed">
              <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-bold flex items-center justify-center shrink-0 text-[11px] mt-0.5">
                {idx + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* 4. Tempo & Breathing Cadence */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 text-[10px] font-mono uppercase font-bold">
            <Gauge className="w-3.5 h-3.5 text-orange-500" />
            <span>Target Tempo</span>
          </div>
          <p className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
            {tempoText}
          </p>
          <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-mono">
            Down — Hold — Up — Reset
          </span>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 text-[10px] font-mono uppercase font-bold">
            <Wind className="w-3.5 h-3.5 text-sky-500" />
            <span>Breathing Cue</span>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
            {breathing}
          </p>
        </div>
      </div>

      {/* 5. Common Biomechanical Mistakes */}
      {mistakes.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Fault Lines (Avoid)</span>
          </h4>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
            {mistakes.map((m, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-rose-500 font-bold shrink-0">•</span>
                <span>{m}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 6. Progressive Calisthenics Variations (Easier / Harder) */}
      {(easierVariation || harderVariation) && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
            Progressive Crucible Ladder
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {easierVariation && (
              <button
                type="button"
                onClick={() => onSelectVariation?.(easierVariation.key)}
                className="p-2.5 rounded-xl text-left bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 transition-colors flex items-center justify-between group"
              >
                <div>
                  <span className="text-[9px] font-mono uppercase text-slate-600 dark:text-slate-400 block">
                    Regression (Easier)
                  </span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-orange-500 transition-colors">
                    {easierVariation.name}
                  </span>
                </div>
                <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-orange-500 group-hover:-translate-x-0.5 transition-transform" />
              </button>
            )}
            {harderVariation && (
              <button
                type="button"
                onClick={() => onSelectVariation?.(harderVariation.key)}
                className="p-2.5 rounded-xl text-left bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 transition-colors flex items-center justify-between group"
              >
                <div>
                  <span className="text-[9px] font-mono uppercase text-slate-600 dark:text-slate-400 block">
                    Progression (Harder)
                  </span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-orange-500 transition-colors">
                    {harderVariation.name}
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-orange-500 group-hover:translate-x-0.5 transition-transform" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 7. Safety & Biomechanical Guardrail */}
      {safetyNote && (
        <div className="p-3 rounded-xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
          <Shield className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{safetyNote}</p>
        </div>
      )}

      {/* 8. Adaptive Context Tags & Reputable Biomechanics Sources (TG3/TG4) */}
      {(difficulty || noiseLevel || impact || spaceNeeded || durationEstimate?.label) && (
        <div
          data-testid="detail-adaptive-tags"
          className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800/80 text-[10px] font-mono"
        >
          {difficulty && (
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase">
              {difficulty}
            </span>
          )}
          {movementPattern && (
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {movementPattern.replace(/_/g, ' ')}
            </span>
          )}
          {noiseLevel && (
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              noise: {noiseLevel}
            </span>
          )}
          {impact && (
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              impact: {impact}
            </span>
          )}
          {spaceNeeded && (
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              space: {spaceNeeded}
            </span>
          )}
          {durationEstimate?.label && (
            <span className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 font-semibold">
              est: {durationEstimate.label}
            </span>
          )}
        </div>
      )}

      {Array.isArray(sources) && sources.length > 0 && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1.5">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Fact-Checked Sources
          </span>
          <div className="flex flex-wrap gap-2">
            {sources.map((src, sIdx) => (
              <a
                key={sIdx}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-mono text-sky-600 dark:text-sky-400 hover:underline bg-sky-500/5 border border-sky-500/20 px-2 py-0.5 rounded"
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
