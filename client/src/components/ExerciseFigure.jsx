import React, { useState, useEffect, useRef } from 'react';
import { resolveExerciseKey, getExercise } from '../config/exerciseRegistry.js';
import { globalVideoManager } from '../utils/videoConcurrency.js';
import { ExerciseVideoStage } from './exercise/ExerciseVideoStage.jsx';

/**
 * ExerciseFigure
 * Seamless wrapper component delegating to pre-baked 3D realistic studio assets.
 * Compact cards: Inline looping HTML5 video with global 6-stream concurrency manager.
 * Full view: Complete interactive ExerciseVideoStage with biomechanical cues.
 */
export default function ExerciseFigure({
  exercise,
  exerciseKey,
  compact = false,
  showControls = true,
  paused = false,
  className = '',
  width = '100%',
  height = '100%',
}) {
  const key = resolveExerciseKey(exerciseKey || exercise);
  const exMeta = getExercise(key);

  const [manifest, setManifest] = useState(null);
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef(null);

  // 1. Concurrency registration for compact video card
  useEffect(() => {
    const videoEl = videoRef.current;
    if (compact && videoEl && !videoError) {
      globalVideoManager.register(videoEl);
      return () => {
        globalVideoManager.unregister(videoEl);
      };
    }
  }, [compact, videoError, key]);

  // 2. Fetch manifest for full view
  useEffect(() => {
    if (!compact && key) {
      let active = true;
      fetch(`/media/exercises/${key}/manifest.json`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data) {
            setManifest(data);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
  }, [key, compact]);

  if (!key || !exMeta) {
    return (
      <div
        className={`relative aspect-square w-full rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center p-4 text-center ${className}`}
        style={{ width, height }}
      >
        <span className="text-xs font-mono font-medium text-slate-400">Exercise Unavailable</span>
      </div>
    );
  }

  // COMPACT CARD VIEW: Inline looping video managed by global concurrency manager
  if (compact) {
    return (
      <div
        className={`relative aspect-square w-full rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center shadow-sm group ${className}`}
        style={{ width, height }}
      >
        {!videoError ? (
          <video
            ref={videoRef}
            src={`/media/exercises/${key}/loop.mp4`}
            poster={`/media/exercises/${key}/poster.webp`}
            loop
            muted
            playsInline
            onError={() => setVideoError(true)}
            className="w-full h-full object-contain p-1 transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <img
            src={`/media/exercises/${key}/poster.webp`}
            alt={exMeta.name}
            className="w-full h-full object-contain p-1"
            loading="lazy"
          />
        )}
        <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-white/90 dark:bg-slate-900/90 text-orange-600 dark:text-orange-400 border border-slate-200 dark:border-slate-700 shadow-xs pointer-events-none">
          3D
        </div>
      </div>
    );
  }

  // FULL VIDEO STAGE VIEW
  const activeManifest = manifest || {
    exerciseId: key,
    name: exMeta.name,
    videoSources: { mp4: `/media/exercises/${key}/loop.mp4` },
    poster: `/media/exercises/${key}/poster.webp`,
    stills: exMeta.media,
    muscles: exMeta.muscles,
    steps: exMeta.steps,
    breathing: exMeta.breathing,
    mistakes: exMeta.mistakes,
    safetyNote: exMeta.safetyNote,
    tempo: exMeta.tempo,
    duration: exMeta.duration,
  };

  return (
    <div className={`w-full h-full flex items-center justify-center ${className}`}>
      <ExerciseVideoStage
        manifest={activeManifest}
        autoPlay={!paused}
        showControls={showControls}
        className="w-full max-w-[420px]"
      />
    </div>
  );
}
