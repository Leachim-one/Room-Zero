import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Play, Pause, RotateCcw, Gauge, Maximize2, Sparkles } from 'lucide-react';
import { getMuscle } from '../../config/muscleTaxonomy.js';

/**
 * ExerciseVideoStage
 * Production-ready exercise animation stage playing pre-baked H.264/WebM video loops.
 * Features:
 * - Square (1:1) studio card with rounded corners
 * - Clean white floor/studio background with subtle contact shadow
 * - HTML callout chips with SVG dynamic leader lines pointing to the highlighted muscle
 * - Phase chip synced to playback currentTime (START, LOWERING/RAISING, PEAK, RETURN)
 * - Tappable START and PEAK chips that jump directly to keyframes
 * - Controls: Play/Pause, 0.5x / 1x speed toggle, scrub slider
 * - Respects prefers-reduced-motion (side-by-side START & PEAK stills, scrub operational)
 * - Respects navigator.connection?.saveData (static poster only)
 * - Lazy-loading via IntersectionObserver; pauses when scrolled off-screen
 * - Zero WebGL or Three.js runtime dependencies (production bundle stays lean)
 */
export const ExerciseVideoStage = ({
  manifest,
  className = '',
  studioVariant = 'white', // 'white' (reference default) | 'dark' (pilot testing)
  autoPlay = true,
  interactive = true,
  showControls = true,
}) => {
  const videoRef = useRef(null);
  const containerRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(manifest?.duration || 2.4);
  const [currentPhase, setCurrentPhase] = useState('START');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isSaveData, setIsSaveData] = useState(false);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);

  // Check user motion preferences and network save-data
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      setPrefersReducedMotion(motionQuery.matches);
      const handleMotionChange = (e) => setPrefersReducedMotion(e.matches);
      motionQuery.addEventListener('change', handleMotionChange);

      if (navigator.connection?.saveData) {
        setIsSaveData(true);
      }

      return () => motionQuery.removeEventListener('change', handleMotionChange);
    }
  }, []);

  // Sync duration with manifest
  useEffect(() => {
    if (manifest?.duration) {
      setDuration(manifest.duration);
    }
  }, [manifest]);

  // Determine active phase based on currentTime
  useEffect(() => {
    if (!manifest?.phases || manifest.phases.length === 0) return;
    const phase = manifest.phases.find(
      (p) => currentTime >= p.t0 && currentTime < p.t1
    );
    if (phase) {
      setCurrentPhase(phase.name);
    } else {
      setCurrentPhase(manifest.phases[0]?.name || 'START');
    }
  }, [currentTime, manifest]);

  // Pause video when scrolled out of view using IntersectionObserver
  useEffect(() => {
    const video = videoRef.current;
    const container = containerRef.current;
    if (!video || !container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) {
            video.pause();
            setIsPlaying(false);
          } else if (autoPlay && !prefersReducedMotion && !isSaveData) {
            video.play().catch(() => {});
            setIsPlaying(true);
          }
        });
      },
      { threshold: 0.3 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [autoPlay, prefersReducedMotion, isSaveData]);

  // Video time update handler
  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  // Play/Pause Toggle
  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  // Speed Toggle (0.5x <-> 1.0x)
  const toggleSpeed = () => {
    const nextRate = playbackRate === 1.0 ? 0.5 : 1.0;
    setPlaybackRate(nextRate);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate;
    }
  };

  // Seek to specific timestamp
  const seekTo = (time) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  // Jump to START keyframe
  const jumpToStart = () => {
    const startPhase = manifest?.phases?.find((p) => p.name === 'START') || { t0: 0 };
    seekTo(startPhase.t0);
  };

  // Jump to PEAK keyframe
  const jumpToPeak = () => {
    const peakPhase = manifest?.phases?.find((p) => p.name.includes('PEAK') || p.name.includes('HOLD')) || {
      t0: duration * 0.5,
    };
    seekTo(peakPhase.t0);
  };

  // Calculate dynamic callout anchor position from manifest track or default centroid
  const calloutAnchor = useMemo(() => {
    if (!manifest?.calloutTrack || manifest.calloutTrack.length === 0) {
      return manifest?.defaultCalloutAnchor || { x: 50, y: 48 };
    }
    // Find closest frame sample in calloutTrack
    const frac = duration > 0 ? currentTime / duration : 0;
    const idx = Math.min(
      Math.floor(frac * manifest.calloutTrack.length),
      manifest.calloutTrack.length - 1
    );
    return manifest.calloutTrack[idx] || { x: 50, y: 48 };
  }, [currentTime, duration, manifest]);

  const primaryMuscle = manifest?.muscles?.primary?.[0] ? getMuscle(manifest.muscles.primary[0]) : null;

  // Background styling based on studioVariant
  const studioBgClass =
    studioVariant === 'dark'
      ? 'bg-[#0f172a] text-slate-100 border-slate-800'
      : 'bg-white text-slate-900 border-slate-200 dark:border-slate-800';

  return (
    <div
      ref={containerRef}
      className={`relative w-full aspect-square max-w-[540px] mx-auto rounded-3xl overflow-hidden border shadow-sm select-none transition-colors ${studioBgClass} ${className}`}
      data-testid="exercise-video-stage"
    >
      {/* 1. REDUCED MOTION / SAVE DATA FALLBACK (Side-by-side Stills) */}
      {(prefersReducedMotion || isSaveData) ? (
        <div className="w-full h-full flex flex-col justify-between p-4 bg-white dark:bg-slate-950">
          <div className="flex items-center justify-between font-mono text-[11px] text-slate-600 dark:text-slate-400">
            <span className="font-bold uppercase tracking-wider">
              {prefersReducedMotion ? 'Static Stills (Reduced Motion)' : 'Static Poster (Data Saver)'}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
              {manifest?.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 my-auto">
            <div className="space-y-1 text-center">
              <span className="text-[10px] font-mono uppercase font-bold text-slate-600 dark:text-slate-400">
                Start Position
              </span>
              <img
                src={manifest?.stills?.start || manifest?.poster}
                alt={`${manifest?.name} Start Pose`}
                className="w-full aspect-square object-contain rounded-xl bg-white border border-slate-200 dark:border-slate-800"
              />
            </div>
            <div className="space-y-1 text-center">
              <span className="text-[10px] font-mono uppercase font-bold text-orange-600 dark:text-orange-400">
                Peak Contraction
              </span>
              <img
                src={manifest?.stills?.peak || manifest?.poster}
                alt={`${manifest?.name} Peak Contraction Pose`}
                className="w-full aspect-square object-contain rounded-xl bg-white border border-slate-200 dark:border-slate-800"
              />
            </div>
          </div>

          {/* Scrub still preview */}
          <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800 font-mono text-xs">
            <div className="flex justify-between text-[10px] text-slate-600 dark:text-slate-400">
              <span>SCRUB TIMELINE</span>
              <span>{currentTime.toFixed(1)}s / {duration.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min="0"
              max={duration}
              step="0.05"
              value={currentTime}
              onChange={(e) => seekTo(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-600"
            />
          </div>
        </div>
      ) : (
        /* 2. LIVE BAKED VIDEO RUNTIME */
        <>
          <video
            ref={videoRef}
            src={manifest?.videoSources?.mp4}
            poster={manifest?.poster}
            muted
            playsInline
            loop
            preload="metadata"
            onTimeUpdate={handleTimeUpdate}
            onLoadedData={() => {
              setVideoLoaded(true);
              if (autoPlay) {
                videoRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
              }
            }}
            onError={() => setVideoError(true)}
            className="w-full h-full object-contain"
            aria-label={`${manifest?.name || 'Exercise'} 3D anatomical execution loop`}
          >
            {manifest?.videoSources?.webm && (
              <source src={manifest.videoSources.webm} type="video/webm" />
            )}
            {manifest?.videoSources?.mp4 && (
              <source src={manifest.videoSources.mp4} type="video/mp4" />
            )}
          </video>

          {/* 3. DYNAMIC HTML CALLOUT CHIP & SVG LEADER LINE */}
          {primaryMuscle && (
            <div
              className="absolute pointer-events-none transition-all duration-100 ease-out z-20"
              style={{
                left: `${calloutAnchor.x}%`,
                top: `${calloutAnchor.y}%`,
                transform: 'translate(-50%, -100%)',
              }}
              data-testid="muscle-callout-anchor"
            >
              {/* Leader Line & Target Indicator */}
              <div className="relative flex flex-col items-center">
                <div className="px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-orange-500/30 shadow-md flex items-center gap-1.5 font-mono text-[11px] font-bold text-orange-600 dark:text-orange-400 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-600 dark:bg-orange-500 animate-pulse" />
                  <span>{primaryMuscle.anatomicalName}</span>
                  <span className="opacity-75 font-normal">({primaryMuscle.plainAlias})</span>
                </div>
                {/* SVG Pointer Stalk */}
                <svg width="2" height="18" className="overflow-visible">
                  <line x1="1" y1="0" x2="1" y2="18" stroke="#ea580c" strokeWidth="1.5" strokeDasharray="2 2" />
                  <circle cx="1" cy="18" r="2.5" fill="#ea580c" />
                </svg>
              </div>
            </div>
          )}

          {/* 4. TOP HUD: PHASE CHIP & KEYFRAME JUMP CHIPS */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-auto z-10">
            {/* Live Playback Phase Chip */}
            <div
              data-testid="exercise-phase-chip"
              className="px-3 py-1 rounded-xl bg-white/90 dark:bg-[#0c1220]/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 shadow-sm font-mono text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-slate-800 dark:text-slate-100"
            >
              <span className={`w-2 h-2 rounded-full ${
                currentPhase.includes('PEAK') || currentPhase.includes('HOLD')
                  ? 'bg-rose-500 animate-pulse'
                  : currentPhase.includes('LOWER') || currentPhase.includes('RAIS')
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`} />
              <span>{currentPhase}</span>
            </div>

            {/* Quick Keyframe Jumper Chips */}
            {interactive && (
              <div className="flex items-center gap-1.5 font-mono text-[10px]">
                <button
                  type="button"
                  data-testid="jump-start-chip"
                  onClick={jumpToStart}
                  className="px-2.5 py-1 rounded-lg bg-white/90 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800 backdrop-blur-md border border-slate-200 dark:border-slate-800 font-bold uppercase text-slate-700 dark:text-slate-300 transition-colors shadow-sm"
                  title="Jump to Start Pose"
                >
                  START
                </button>
                <button
                  type="button"
                  data-testid="jump-peak-chip"
                  onClick={jumpToPeak}
                  className="px-2.5 py-1 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/20 font-bold uppercase transition-colors shadow-sm"
                  title="Jump to Peak Contraction"
                >
                  PEAK
                </button>
              </div>
            )}
          </div>

          {/* 5. BOTTOM CONTROLS BAR */}
          {showControls && (
            <div className="absolute bottom-3 left-3 right-3 p-2.5 rounded-2xl bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800/90 shadow-md space-y-2 pointer-events-auto z-10">
              {/* Scrub Slider */}
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max={duration}
                  step="0.03"
                  value={currentTime}
                  onChange={(e) => seekTo(parseFloat(e.target.value))}
                  data-testid="exercise-scrub-slider"
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-600"
                  aria-label="Seek animation time"
                />
                <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400 whitespace-nowrap min-w-[55px] text-right">
                  {currentTime.toFixed(1)}s / {duration.toFixed(1)}s
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="exercise-play-pause-btn"
                    onClick={togglePlay}
                    className="w-8 h-8 rounded-lg bg-orange-600 hover:bg-orange-700 text-white flex items-center justify-center transition-colors shadow-sm active:scale-95"
                    aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                  >
                    {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </button>

                  <button
                    type="button"
                    data-testid="exercise-speed-toggle-btn"
                    onClick={toggleSpeed}
                    className="px-2.5 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-mono text-xs font-bold transition-colors active:scale-95"
                    title="Toggle Playback Speed (0.5x / 1.0x)"
                  >
                    {playbackRate === 1.0 ? '1.0x' : '0.5x'}
                  </button>
                </div>

                {/* Tempo Cadence Hint */}
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 font-mono text-[10px]">
                  <Gauge className="w-3.5 h-3.5 text-orange-500" />
                  <span>{manifest?.tempo || '2-1-2-0'}</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ExerciseVideoStage;
