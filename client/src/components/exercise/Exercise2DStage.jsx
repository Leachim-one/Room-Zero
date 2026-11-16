import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getMovementSpec2D } from '../../animation2d/specs/index.js';
import { deriveSpecTempo, evaluateMovementSpec } from '../../animation2d/kinematics.js';
import { globalAnimationScheduler } from '../../animation2d/scheduler.js';
import { AnatomicalFigureSvg } from '../../animation2d/anatomicalRig.js';

/**
 * Production 2D Anatomical Exercise Stage (Style Bible SSoT).
 * - Strict canonical exerciseId lookup (zero fallback to another exercise)
 * - Shared rAF loop + IntersectionObserver offscreen pause
 * - Honours prefers-reduced-motion: displays first frame (t=0) plus explicit manual Play button
 * - Supports Play/Pause, Slow-Mo (0.25x, 0.5x, 1x, 1.5x), Scrubbing, and isolated muscle pulsing
 */
export default function Exercise2DStage({
  exerciseId,
  compact = false,
  showControls = false,
  paused: propPaused = false,
  forcedTNorm = null,
  forceReducedMotion = false,
  isolatedMuscle = null,
  playbackSpeedOverride = null,
  className = '',
}) {
  const spec = useMemo(() => getMovementSpec2D(exerciseId), [exerciseId]);
  const containerRef = useRef(null);
  const uid = useMemo(() => `ex2d-${Math.random().toString(36).slice(2, 8)}`, []);

  const [inView, setInView] = useState(true);
  const [userPlaying, setUserPlaying] = useState(true);
  const [reducedManualPlay, setReducedManualPlay] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [tNorm, setTNorm] = useState(0);
  const [reducedMotionPref, setReducedMotionPref] = useState(false);

  // Detect OS prefers-reduced-motion & Room Zero reduced-motion html class
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const domReduced =
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('reduce-motion');
      setReducedMotionPref(mq.matches || domReduced);
    };
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Reset phase cleanly when exerciseId changes
  useEffect(() => {
    setTNorm(0);
    setReducedManualPlay(false);
  }, [exerciseId]);

  // IntersectionObserver pauses offscreen animations automatically
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setInView(entries[0].isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const reducedMotion = forceReducedMotion || reducedMotionPref;
  const effectiveSpeed = playbackSpeedOverride ?? speed;
  const activePlaying = reducedMotion ? reducedManualPlay : userPlaying;
  const isAnimating =
    spec &&
    forcedTNorm === null &&
    !propPaused &&
    activePlaying &&
    inView;

  useEffect(() => {
    if (!isAnimating || !spec) return;
    const tempo = deriveSpecTempo(spec);
    const cycleSec = Math.max(0.6, tempo.total || spec.duration || 2.4);
    return globalAnimationScheduler.subscribe((dtSec) => {
      setTNorm((prev) => (prev + (dtSec * effectiveSpeed) / cycleSec) % 1);
    });
  }, [isAnimating, spec, effectiveSpeed]);

  const effectiveT = forcedTNorm !== null ? forcedTNorm : tNorm;
  const evaluation = useMemo(
    () => (spec ? evaluateMovementSpec(spec, effectiveT) : null),
    [spec, effectiveT]
  );

  // Missing spec -> explicit placeholder (ZERO fallback!)
  if (!spec) {
    return (
      <div
        ref={containerRef}
        data-exercise-id={exerciseId || ''}
        data-missing-spec="true"
        className={`relative flex flex-col items-center justify-center w-full h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-center ${className}`}
      >
        <div className="w-8 h-8 rounded-full border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-500 text-xs font-mono mb-2">
          2D
        </div>
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Animation in production
        </p>
        <p className="text-[11px] text-slate-400 mt-0.5 font-mono">{exerciseId || 'unassigned'}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-exercise-id={exerciseId}
      data-phase={evaluation?.activePhase || 'START'}
      data-contraction={evaluation?.contractionIntensity ?? 0.5}
      data-in-view={inView ? 'true' : 'false'}
      data-animating={isAnimating ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className={`relative flex flex-col w-full h-full overflow-hidden rounded-xl bg-white border border-slate-200 dark:border-slate-700 ${className}`}
    >
      {/* White Studio Anatomical Canvas */}
      <div className="relative flex-1 min-h-0 w-full bg-white">
        <AnatomicalFigureSvg
          spec={spec}
          evaluation={evaluation}
          uid={uid}
          isolatedMuscle={isolatedMuscle}
        />

        {!compact && (
          <span
            data-testid="stage-phase-badge"
            className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/85 border border-slate-700/70 text-[10px] font-mono font-semibold tracking-wider uppercase text-white pointer-events-none"
          >
            {evaluation?.activePhase || 'MOVE'}
          </span>
        )}

        {reducedMotion && !isAnimating && !compact && (
          <button
            type="button"
            data-testid="reduced-motion-play-btn"
            onClick={() => setReducedManualPlay(true)}
            className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-white text-[10px] font-mono font-bold border border-slate-700 shadow-sm transition-colors"
          >
            Reduced Motion · Play
          </button>
        )}
      </div>

      {/* Controls Bar (Play/Pause, Start/Mid/End, Timeline Scrub, Slow-Mo Speed) */}
      {showControls && (
        <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 shrink-0">
          <button
            type="button"
            data-testid="stage-play-pause-btn"
            onClick={() => {
              if (reducedMotion) {
                setReducedManualPlay((p) => !p);
              } else {
                setUserPlaying((p) => !p);
              }
            }}
            className="px-2 py-1 rounded bg-slate-900 text-white dark:bg-slate-800 hover:opacity-90 font-semibold transition-colors"
            aria-label={activePlaying ? 'Pause animation' : 'Play animation'}
          >
            {activePlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => {
              setUserPlaying(false);
              setReducedManualPlay(false);
              setTNorm(0);
            }}
            className="px-1.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-slate-300"
          >
            Start
          </button>
          <button
            type="button"
            onClick={() => {
              setUserPlaying(false);
              setReducedManualPlay(false);
              setTNorm(spec.peakT ?? 0.5);
            }}
            className="px-1.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-mono text-red-600 dark:text-red-400 font-bold"
          >
            Mid
          </button>

          <input
            type="range"
            min="0"
            max="0.999"
            step="0.01"
            value={effectiveT}
            aria-label="Scrub animation timeline"
            onChange={(e) => {
              setUserPlaying(false);
              setReducedManualPlay(false);
              setTNorm(parseFloat(e.target.value));
            }}
            className="flex-1 min-w-[54px] accent-red-600 h-1.5 cursor-pointer"
          />

          <div className="flex items-center gap-1 shrink-0">
            {[0.25, 0.5, 1, 1.5].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                  effectiveSpeed === s
                    ? 'bg-red-600 text-white font-bold'
                    : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
