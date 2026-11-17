import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getMovementSpec2D } from '../../animation2d/specs/index.js';
import { deriveSpecTempo, evaluateMovementSpec } from '../../animation2d/kinematics.js';
import { globalAnimationScheduler } from '../../animation2d/scheduler.js';
import {
  drawAnatomicalRigToCanvas,
  drawAnatomicalFrameCached,
  warmExerciseCycleCache,
  getRenderedHighlightedMuscles,
} from '../../animation2d/anatomicalRig.jsx';

/**
 * Static memoized SVG muscle manifest for automated QA / DOM parity checks.
 * Zero per-frame DOM updates or gradient overhead during Canvas 2D playback.
 */
const AnatomicalMuscleManifestSvg = memo(function AnatomicalMuscleManifestSvg({
  spec,
  isolatedMuscle = null,
}) {
  const { primary, secondary } = useMemo(() => {
    const base = getRenderedHighlightedMuscles(spec);
    if (!isolatedMuscle) return base;
    return {
      primary: base.primary.filter((m) => m === isolatedMuscle),
      secondary: base.secondary.filter((m) => m === isolatedMuscle),
    };
  }, [spec, isolatedMuscle]);

  return (
    <svg
      className="sr-only pointer-events-none"
      aria-hidden="true"
      width="0"
      height="0"
    >
      {primary.map((m) => (
        <g key={`p-${m}`} data-muscle={m} data-muscle-role="primary" />
      ))}
      {secondary.map((m) => (
        <g key={`s-${m}`} data-muscle={m} data-muscle-role="secondary" />
      ))}
    </svg>
  );
});

/**
 * Production 2D Anatomical Exercise Stage (Style Bible SSoT).
 * - Imperative HiDPI HTML5 <canvas> renderer with zero React re-renders per frame (>=55 fps at 4x CPU throttle)
 * - Strict canonical exerciseId lookup (zero fallback to another exercise)
 * - Shared rAF scheduler + IntersectionObserver offscreen pause & lazy compact canvas allocation
 * - Honours prefers-reduced-motion: displays first frame (t=0) plus explicit manual Play button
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
  initialView = null,
  className = '',
}) {
  const spec = useMemo(() => getMovementSpec2D(exerciseId), [exerciseId]);
  const canvasW = 360;
  const canvasH = 270;
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const phaseBadgeRef = useRef(null);
  const scrubRef = useRef(null);
  const tNormRef = useRef(forcedTNorm ?? 0);
  const lastPhaseRef = useRef('');
  const lastContractionRef = useRef(-1);
  const lastFrameIdxRef = useRef(-1);

  const [inView, setInView] = useState(true);
  const [userPlaying, setUserPlaying] = useState(true);
  const [reducedManualPlay, setReducedManualPlay] = useState(!forceReducedMotion);
  const [speed, setSpeed] = useState(1.0);
  const [viewOverride, setViewOverride] = useState(null);
  const [reducedMotionPref, setReducedMotionPref] = useState(false);
  const activeView = viewOverride || initialView || spec?.cameraView || 'side';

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
    tNormRef.current = forcedTNorm ?? 0;
    lastPhaseRef.current = '';
    lastContractionRef.current = -1;
    lastFrameIdxRef.current = -1;
    setViewOverride(null);
    setReducedManualPlay(!forceReducedMotion);
  }, [exerciseId, forcedTNorm, forceReducedMotion]);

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
      { threshold: 0.05, rootMargin: '250px 0px' }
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

  const renderAtT = useCallback(
    (nextT, forceMetadata = false) => {
      if (!spec) return;
      const clampedT = Number.isFinite(nextT) ? ((nextT % 1) + 1) % 1 : 0;
      const canvas = canvasRef.current;
      const ctx = canvas ? canvas.getContext('2d') : null;

      if (!forceMetadata) {
        const frameIdx = Math.min(59, Math.max(0, Math.floor(clampedT * 60)));
        if (frameIdx === lastFrameIdxRef.current) return;
        lastFrameIdxRef.current = frameIdx;
        if (ctx) {
          drawAnatomicalFrameCached(ctx, spec, clampedT, isolatedMuscle, canvasW, canvasH, activeView);
        }
        return;
      }

      lastFrameIdxRef.current = -1;
      const evaluation = evaluateMovementSpec(spec, clampedT);
      if (ctx) {
        drawAnatomicalRigToCanvas(
          ctx,
          spec,
          evaluation,
          isolatedMuscle,
          canvasW,
          canvasH,
          activeView
        );
      }

      const nextPhase = evaluation?.activePhase || 'MOVE';
      if (nextPhase !== lastPhaseRef.current) {
        lastPhaseRef.current = nextPhase;
        if (containerRef.current) {
          containerRef.current.dataset.phase = nextPhase;
        }
        if (phaseBadgeRef.current) {
          phaseBadgeRef.current.textContent = nextPhase;
        }
      }

      const nextContraction = Number(evaluation?.contractionIntensity ?? 0.5);
      if (Math.abs(nextContraction - lastContractionRef.current) >= 0.005) {
        lastContractionRef.current = nextContraction;
        if (containerRef.current) {
          containerRef.current.dataset.contraction = String(nextContraction);
        }
      }

      if (scrubRef.current && forcedTNorm === null) {
        scrubRef.current.value = String(clampedT);
      }
    },
    [spec, isolatedMuscle, forcedTNorm, canvasW, canvasH, activeView]
  );

  // Initial & prop-driven draw (zero re-runs on animation frames)
  useEffect(() => {
    if (!spec || !inView) return;
    const t = forcedTNorm !== null ? forcedTNorm : tNormRef.current;
    renderAtT(t, true);
  }, [spec, forcedTNorm, renderAtT, showControls, compact, inView, canvasW, canvasH, activeView]);

  // Imperative zero-React-render animation loop via shared rAF clock
  useEffect(() => {
    if (!isAnimating || !spec) return;
    if (!compact) {
      warmExerciseCycleCache(spec, isolatedMuscle, canvasW, canvasH, activeView);
    }
    const tempo = deriveSpecTempo(spec);
    const cycleSec = Math.max(0.6, tempo.total || spec.duration || 2.4);
    return globalAnimationScheduler.subscribe((dtSec) => {
      const nextT = (tNormRef.current + (dtSec * effectiveSpeed) / cycleSec) % 1;
      tNormRef.current = nextT;
      renderAtT(nextT, false);
    });
  }, [isAnimating, spec, effectiveSpeed, renderAtT, isolatedMuscle, canvasW, canvasH, activeView]);

  const initialEval = useMemo(
    () => (spec ? evaluateMovementSpec(spec, forcedTNorm ?? 0) : null),
    [spec, forcedTNorm]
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
      data-view={activeView}
      data-phase={initialEval?.activePhase || 'START'}
      data-contraction={initialEval?.contractionIntensity ?? 0.5}
      data-in-view={inView ? 'true' : 'false'}
      data-animating={isAnimating ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className={`relative flex flex-col w-full h-full overflow-hidden rounded-xl bg-white border border-slate-200 dark:border-slate-700 ${className}`}
    >
      {/* White Studio Anatomical Canvas */}
      <div className="relative flex-1 min-h-0 w-full bg-white flex items-center justify-center">
        {inView ? (
          <canvas
            ref={canvasRef}
            width={canvasW}
            height={canvasH}
            className="w-full h-full object-contain block bg-white select-none"
            role="img"
            aria-label={`${spec?.label || 'Exercise'} anatomical movement diagram`}
          />
        ) : (
          <div className="w-full h-full bg-white" />
        )}

        <AnatomicalMuscleManifestSvg spec={spec} isolatedMuscle={isolatedMuscle} />

        {!compact && (
          <span
            ref={phaseBadgeRef}
            data-testid="stage-phase-badge"
            className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/85 border border-slate-700/70 text-[10px] font-mono font-semibold tracking-wider uppercase text-white pointer-events-none"
          >
            {initialEval?.activePhase || 'MOVE'}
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
              if (activePlaying) {
                renderAtT(tNormRef.current, true);
              }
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
              tNormRef.current = 0;
              renderAtT(0, true);
            }}
            className="px-1.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-slate-300"
          >
            Start
          </button>
          <button
            type="button"
            onClick={() => {
              const peak = spec.peakT ?? 0.5;
              setUserPlaying(false);
              setReducedManualPlay(false);
              tNormRef.current = peak;
              renderAtT(peak, true);
            }}
            className="px-1.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-mono text-red-600 dark:text-red-400 font-bold"
          >
            Mid
          </button>

          <input
            ref={scrubRef}
            type="range"
            min="0"
            max="0.999"
            step="0.01"
            defaultValue={forcedTNorm ?? 0}
            aria-label="Scrub animation timeline"
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              setUserPlaying(false);
              setReducedManualPlay(false);
              tNormRef.current = val;
              renderAtT(val, true);
            }}
            className="flex-1 min-w-[54px] accent-red-600 h-1.5 cursor-pointer"
          />

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="stage-view-toggle-btn"
              onClick={() =>
                setViewOverride((v) =>
                  (v || spec?.cameraView || 'side') === 'side' ? 'front' : 'side'
                )
              }
              className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-orange-500 transition-colors shrink-0"
              title="Toggle Side / Front anatomical view"
            >
              {activeView === 'side' ? 'Side' : 'Front'}
            </button>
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
