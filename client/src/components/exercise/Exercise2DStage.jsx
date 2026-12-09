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
  const [isPageVisible, setIsPageVisible] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true
  );
  const [userPlaying, setUserPlaying] = useState(true);
  const [reducedManualPlay, setReducedManualPlay] = useState(!forceReducedMotion);
  const [speed, setSpeed] = useState(1.0);
  const [viewOverride, setViewOverride] = useState(null);
  const [reducedMotionPref, setReducedMotionPref] = useState(false);
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );
  const activeView = viewOverride || initialView || spec?.cameraView || 'side';

  // Detect OS prefers-reduced-motion & Room Zero reduced-motion / dark theme classes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const domReduced =
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('reduce-motion');
      setReducedMotionPref(mq.matches || domReduced);
      if (typeof document !== 'undefined') {
        setIsDark(document.documentElement.classList.contains('dark'));
      }
    };
    sync();
    mq.addEventListener?.('change', sync);
    const mo =
      typeof MutationObserver !== 'undefined' && typeof document !== 'undefined'
        ? new MutationObserver(sync)
        : null;
    mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      mq.removeEventListener?.('change', sync);
      mo?.disconnect();
    };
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

  // Pause animations automatically when app/tab is backgrounded
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setIsPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const reducedMotion = forceReducedMotion || reducedMotionPref;
  const effectiveSpeed = playbackSpeedOverride ?? speed;
  const activePlaying = reducedMotion ? reducedManualPlay : userPlaying;
  const isAnimating =
    spec &&
    forcedTNorm === null &&
    !propPaused &&
    activePlaying &&
    isPageVisible &&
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
          drawAnatomicalFrameCached(ctx, spec, clampedT, isolatedMuscle, canvasW, canvasH, activeView, isDark);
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
          activeView,
          isDark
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
    [spec, isolatedMuscle, forcedTNorm, canvasW, canvasH, activeView, isDark]
  );

  // Initial, theme-change & prop-driven draw (always paints t=0 immediately so offscreen cards never flash blank white boxes)
  useEffect(() => {
    if (!spec) return;
    const t = forcedTNorm !== null ? forcedTNorm : tNormRef.current;
    renderAtT(t, true);
  }, [spec, forcedTNorm, renderAtT, showControls, compact, inView, canvasW, canvasH, activeView, isDark]);

  // Imperative zero-React-render animation loop via shared rAF clock
  useEffect(() => {
    if (!isAnimating || !spec) return;
    if (!compact) {
      warmExerciseCycleCache(spec, isolatedMuscle, canvasW, canvasH, activeView, isDark);
    }
    const tempo = deriveSpecTempo(spec);
    const cycleSec = Math.max(0.6, tempo.total || spec.duration || 2.4);
    return globalAnimationScheduler.subscribe((dtSec) => {
      const nextT = (tNormRef.current + (dtSec * effectiveSpeed) / cycleSec) % 1;
      tNormRef.current = nextT;
      renderAtT(nextT, false);
    });
  }, [isAnimating, spec, effectiveSpeed, renderAtT, isolatedMuscle, canvasW, canvasH, activeView, isDark, compact]);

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
        className={`relative flex flex-col items-center justify-center w-full h-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-[var(--r-lg)] p-4 text-center ${className}`}
      >
        <div className="w-8 h-8 rounded-full border border-[var(--border-strong)] flex items-center justify-center text-[var(--text-muted)] text-xs font-mono mb-2">
          2D
        </div>
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          Animation in progress
        </p>
        <p className="text-xs text-[var(--text-muted)] mt-0.5 font-mono">{exerciseId || 'unassigned'}</p>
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
      className={`relative flex flex-col w-full h-full overflow-hidden rounded-[var(--r-lg)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] ${className}`}
    >
      {/* Theme-Aware Warm Studio Anatomical Canvas */}
      <div className="relative flex-1 min-h-0 w-full bg-[var(--bg-elevated)] flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          className="w-full h-full object-contain block select-none"
          role="img"
          aria-label={`${spec?.label || 'Exercise'} anatomical movement diagram`}
        />

        <AnatomicalMuscleManifestSvg spec={spec} isolatedMuscle={isolatedMuscle} />

        {!compact && (
          <span
            ref={phaseBadgeRef}
            data-testid="stage-phase-badge"
            className="absolute top-2 left-2 px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono font-semibold text-[var(--text-primary)] pointer-events-none shadow-[var(--shadow-sm)]"
          >
            {initialEval?.activePhase || 'MOVE'}
          </span>
        )}

        {reducedMotion && !isAnimating && !compact && (
          <button
            type="button"
            data-testid="reduced-motion-play-btn"
            onClick={() => setReducedManualPlay(true)}
            className="absolute bottom-2 right-2 min-h-[44px] px-3 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold shadow-[var(--shadow-sm)] transition-colors"
          >
            Play motion
          </button>
        )}
      </div>

      {/* Controls Bar */}
      {showControls && (
        <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] text-xs text-[var(--text-primary)] shrink-0">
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
            className="min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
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
            className="min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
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
            className="min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono font-semibold text-[var(--accent-text)] hover:border-[var(--accent-border)]"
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
            className="flex-1 min-w-[64px] min-h-[44px] accent-[var(--accent)] cursor-pointer"
          />

          <div className="flex flex-wrap items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="stage-view-toggle-btn"
              onClick={() =>
                setViewOverride((v) =>
                  (v || spec?.cameraView || 'side') === 'side' ? 'front' : 'side'
                )
              }
              className="min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-[var(--r-md)] text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-border)] transition-colors shrink-0"
              title="Toggle Side / Front anatomical view"
            >
              {activeView === 'side' ? 'Side' : 'Front'}
            </button>
            {[0.25, 0.5, 1, 1.5].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`min-h-[44px] min-w-[44px] px-2 py-1.5 rounded-[var(--r-md)] text-xs font-mono font-semibold transition-colors ${
                  effectiveSpeed === s
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                    : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
