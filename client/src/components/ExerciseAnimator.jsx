import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Zap,
  Activity,
  Layers,
  Eye,
  ArrowRight,
  Shield,
  Gauge,
  Sparkles,
} from 'lucide-react';
import { EXERCISE_ANIMATIONS } from '../config/exerciseAnimations.js';
import {
  solve2BoneIK,
  enforceLimbConstraintsAndPins,
  SEGMENT_LENGTHS,
} from '../utils/kinematicsIK.js';

// Cubic ease-in-out helper
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Linear interpolation helper
function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Interpolates between two joint coordinate poses
function interpolatePoses(poseA, poseB, t) {
  if (!poseA || !poseB) return poseA || poseB;
  const eased = easeInOutCubic(t);
  const result = {};

  const joints = ['head', 'neck', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];
  for (const j of joints) {
    if (poseA[j] && poseB[j]) {
      result[j] = [
        lerp(poseA[j][0], poseB[j][0], eased),
        lerp(poseA[j][1], poseB[j][1], eased),
      ];
    } else {
      result[j] = poseA[j] || poseB[j];
    }
  }
  return result;
}

// Muscle color palette matching White Room design tokens
export const MUSCLE_PALETTE = {
  chest: '#f97316',        // Orange
  triceps: '#fb923c',      // Light orange
  shoulders: '#38bdf8',    // Sky blue
  back: '#818cf8',         // Indigo
  biceps: '#a855f7',       // Purple
  abs: '#ec4899',          // Pink
  legs: '#10b981',         // Emerald
  glutes: '#14b8a6',       // Teal
  conditioning: '#f59e0b', // Amber
};

/**
 * Pure Flat 2D SVG Figure Renderer
 * Renders the biomechanical stick figure, flat props, and muscle glow overlays.
 */
export function Figure2DSVG({
  pose,
  animData,
  muscleHighlightIntensity = 0.8,
  showMuscleHighlight = true,
  view = 'side',
  className = '',
  width = '100%',
  height = '100%',
}) {
  if (!pose || !pose.head) return null;

  const { head, neck, shoulder, elbow, wrist, hip, knee, ankle } = pose;
  const props = animData?.props || ['floor'];
  const primaryMuscle = animData?.primaryMuscle || 'chest';
  const muscleColor = MUSCLE_PALETTE[primaryMuscle] || '#f97316';
  const region = animData?.muscleRegion || { cx: 100, cy: 100, rx: 12, ry: 8 };

  const hasWall = props.includes('wall');
  const hasBench = props.includes('bench');
  const hasTable = props.includes('table');
  const hasDoor = props.includes('door');
  const hasTowel = props.includes('towel');
  const hasBackpack = props.includes('backpack');

  return (
    <svg
      viewBox="0 0 260 180"
      className={`select-none overflow-visible ${className}`}
      style={{ width, height }}
      aria-label={`${animData?.name || 'Exercise'} animation`}
    >
      <defs>
        {/* Muscle Glow Filter */}
        <filter id={`muscle-glow-${primaryMuscle}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>

        {/* Floor Shadow Gradient */}
        <radialGradient id="ground-shadow-grad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ── Environment Apparatus & Props ── */}

      {/* 1. Floor Baseline */}
      <line
        x1="12"
        y1="148"
        x2="248"
        y2="148"
        className="stroke-slate-300 dark:stroke-slate-700"
        strokeWidth="2.5"
        strokeDasharray="4 4"
      />
      <text
        x="16"
        y="164"
        className="fill-slate-400 dark:fill-slate-600 font-mono text-[7px] font-bold tracking-wider"
      >
        GROUND BASELINE
      </text>

      {/* 2. Wall Prop */}
      {hasWall && (
        <g>
          <line
            x1="38"
            y1="10"
            x2="38"
            y2="155"
            className="stroke-slate-400 dark:stroke-slate-600"
            strokeWidth="4"
          />
          {[20, 40, 60, 80, 100, 120, 140].map((y) => (
            <line
              key={y}
              x1="26"
              y1={y}
              x2="38"
              y2={y + 5}
              className="stroke-slate-300 dark:stroke-slate-700"
              strokeWidth="1.5"
            />
          ))}
          <text
            x="14"
            y="25"
            className="fill-slate-400 dark:fill-slate-500 font-mono text-[7px] font-bold"
          >
            WALL
          </text>
        </g>
      )}

      {/* 3. Bench / Chair Prop */}
      {hasBench && (
        <g>
          {/* Bench Top Pad */}
          <rect
            x="60"
            y="114"
            width="55"
            height="7"
            rx="2"
            className="fill-slate-300 dark:fill-slate-700 stroke-slate-400 dark:stroke-slate-600"
            strokeWidth="1.5"
          />
          {/* Bench Legs */}
          <line x1="68" y1="121" x2="68" y2="148" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="2.5" />
          <line x1="107" y1="121" x2="107" y2="148" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="2.5" />
          <text
            x="64"
            y="136"
            className="fill-slate-400 dark:fill-slate-500 font-mono text-[6.5px] font-bold"
          >
            BENCH
          </text>
        </g>
      )}

      {/* 4. Table Prop */}
      {hasTable && (
        <g>
          {/* Table Surface */}
          <rect
            x="50"
            y="92"
            width="75"
            height="8"
            rx="2"
            className="fill-slate-300 dark:fill-slate-700 stroke-slate-400 dark:stroke-slate-600"
            strokeWidth="2"
          />
          {/* Sturdy Table Legs */}
          <line x1="58" y1="100" x2="58" y2="148" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="3" />
          <line x1="117" y1="100" x2="117" y2="148" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="3" />
          <text
            x="60"
            y="110"
            className="fill-slate-400 dark:fill-slate-500 font-mono text-[7px] font-bold"
          >
            TABLE APPARATUS
          </text>
        </g>
      )}

      {/* 5. Doorframe Prop */}
      {hasDoor && (
        <g>
          <line x1="42" y1="12" x2="42" y2="152" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="5" />
          <line x1="32" y1="14" x2="52" y2="14" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="4" />
          <text
            x="14"
            y="30"
            className="fill-slate-400 dark:fill-slate-500 font-mono text-[7px] font-bold"
          >
            DOORFRAME
          </text>
        </g>
      )}

      {/* 6. Towel Strap Prop */}
      {hasTowel && (
        <path
          d={`M 42 75 Q ${wrist[0] - 15} ${wrist[1] - 5} ${wrist[0]} ${wrist[1]}`}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2.5"
          strokeDasharray="3 2"
        />
      )}

      {/* Ground Contact Shadow */}
      <ellipse
        cx={lerp(shoulder[0], hip[0], 0.5)}
        cy="149"
        rx="36"
        ry="4.5"
        fill="url(#ground-shadow-grad)"
      />

      {/* ── Working Muscle Activation Overlay ── */}
      {showMuscleHighlight && region && (
        <g filter={`url(#muscle-glow-${primaryMuscle})`}>
          <ellipse
            cx={region.cx}
            cy={region.cy}
            rx={region.rx}
            ry={region.ry}
            fill={muscleColor}
            fillOpacity={0.25 + 0.55 * muscleHighlightIntensity}
            stroke={muscleColor}
            strokeWidth="1.5"
            strokeOpacity={0.4 + 0.6 * muscleHighlightIntensity}
          />
        </g>
      )}

      {/* ── Biomechanical 2D Figure Anatomy ── */}

      {/* Backpack Prop on Torso */}
      {hasBackpack && (
        <rect
          x={hip[0] + 4}
          y={shoulder[1] + 2}
          width="16"
          height="24"
          rx="4"
          fill="#334155"
          stroke="#0284c7"
          strokeWidth="1.5"
        />
      )}

      {/* Spine / Torso Trunk */}
      <line
        x1={shoulder[0]}
        y1={shoulder[1]}
        x2={hip[0]}
        y2={hip[1]}
        className="stroke-slate-800 dark:stroke-slate-100"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Legs: Thigh & Shin */}
      <line
        x1={hip[0]}
        y1={hip[1]}
        x2={knee[0]}
        y2={knee[1]}
        className="stroke-slate-700 dark:stroke-slate-200"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1={knee[0]}
        y1={knee[1]}
        x2={ankle[0]}
        y2={ankle[1]}
        className="stroke-slate-700 dark:stroke-slate-200"
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Foot segment */}
      <line
        x1={ankle[0]}
        y1={ankle[1]}
        x2={ankle[0] + 12}
        y2={ankle[1]}
        className="stroke-slate-800 dark:stroke-slate-300"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Arms: Upper Arm & Forearm */}
      <line
        x1={shoulder[0]}
        y1={shoulder[1]}
        x2={elbow[0]}
        y2={elbow[1]}
        className="stroke-slate-700 dark:stroke-slate-200"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <line
        x1={elbow[0]}
        y1={elbow[1]}
        x2={wrist[0]}
        y2={wrist[1]}
        className="stroke-slate-700 dark:stroke-slate-200"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Neck */}
      <line
        x1={shoulder[0]}
        y1={shoulder[1]}
        x2={neck[0]}
        y2={neck[1]}
        className="stroke-slate-800 dark:stroke-slate-100"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Head */}
      <circle
        cx={head[0]}
        cy={head[1]}
        r="10"
        className="fill-slate-800 dark:fill-slate-100 stroke-slate-900 dark:stroke-white"
        strokeWidth="1.5"
      />
      {/* Visor / Directional Eye Stripe */}
      <line
        x1={head[0] - 5}
        y1={head[1] - 1}
        x2={head[0] + 5}
        y2={head[1] - 1}
        className="stroke-sky-400"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Biomechanical Joint Hinges (Hips, Knees, Shoulders, Elbows, Ankles, Wrists) */}
      {[
        { pt: shoulder, r: 3.5 },
        { pt: elbow, r: 2.8 },
        { pt: wrist, r: 2.4 },
        { pt: hip, r: 3.8 },
        { pt: knee, r: 3.2 },
        { pt: ankle, r: 2.6 },
      ].map((joint, idx) => (
        <circle
          key={idx}
          cx={joint.pt[0]}
          cy={joint.pt[1]}
          r={joint.r}
          className="fill-white dark:fill-slate-900 stroke-slate-700 dark:stroke-slate-300"
          strokeWidth="1.5"
        />
      ))}
    </svg>
  );
}

/**
 * ExerciseAnimator
 * Main BF-1 Component: Data-driven flat 2D vector animation with IK contact pinning,
 * tempo parsing, loop modes, muscle highlights, speed toggles, and reduced motion fallback.
 */
export default function ExerciseAnimator({
  exercise,
  exerciseId,
  animData: propAnimData,
  compact = false,
  showControls = true,
  speed: controlledSpeed = null,
  paused = false,
  viewMode = null,
  className = '',
  width = '100%',
  height = '100%',
}) {
  const exKey = exercise?.key || exerciseId || (typeof exercise === 'string' ? exercise : null);
  const animData = useMemo(() => {
    return propAnimData || (exKey ? EXERCISE_ANIMATIONS[exKey] : null);
  }, [propAnimData, exKey]);

  // Motion preferences
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [manualStaticMode, setManualStaticMode] = useState(false);

  // Animation state
  const [isPlaying, setIsPlaying] = useState(!paused);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const effectiveSpeed = controlledSpeed !== null ? controlledSpeed : speedMultiplier;

  const [showMuscles, setShowMuscles] = useState(true);
  const [currentProgress, setCurrentProgress] = useState(0); // 0.0 to 1.0
  const [phaseLabel, setPhaseLabel] = useState('Start');
  const [muscleIntensity, setMuscleIntensity] = useState(0.5);

  const requestRef = useRef(null);
  const lastTimeRef = useRef(null);

  // Check system prefers-reduced-motion
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      setPrefersReducedMotion(mediaQuery.matches);
      const listener = (e) => setPrefersReducedMotion(e.matches);
      mediaQuery.addEventListener?.('change', listener);
      return () => mediaQuery.removeEventListener?.('change', listener);
    }
  }, []);

  const isStaticMode = manualStaticMode || prefersReducedMotion;

  // Determine duration in ms from tempo string
  const repDurationMs = useMemo(() => {
    const tempo = animData?.tempo || '2-1-2-0';
    if (tempo === 'HOLD') return 4000;
    const parts = String(tempo).split('-').map(Number);
    const sum = parts.reduce((acc, n) => acc + (isNaN(n) ? 1 : n), 0);
    return Math.max(2000, (sum > 0 ? sum : 4) * 1000);
  }, [animData?.tempo]);

  // Loop & Keyframe Interpolation
  useEffect(() => {
    if (isStaticMode || !isPlaying) return;

    const animate = (timestamp) => {
      if (lastTimeRef.current === null) {
        lastTimeRef.current = timestamp;
      }
      const delta = timestamp - lastTimeRef.current;
      lastTimeRef.current = timestamp;

      setCurrentProgress((prev) => {
        const step = (delta / (repDurationMs / effectiveSpeed)) % 1.0;
        const next = (prev + step) % 1.0;

        // Phase labels based on progress
        const isIso = animData?.mode === 'hold' || animData?.isIsometric;
        if (isIso) {
          setPhaseLabel('Hold');
          setMuscleIntensity(0.85);
        } else {
          if (next < 0.42) {
            setPhaseLabel('Lower');
            setMuscleIntensity(lerp(0.3, 0.95, next / 0.42));
          } else if (next < 0.58) {
            setPhaseLabel('Hold');
            setMuscleIntensity(1.0);
          } else {
            setPhaseLabel('Push');
            setMuscleIntensity(lerp(0.95, 0.3, (next - 0.58) / 0.42));
          }
        }

        return next;
      });

      requestRef.current = requestAnimationFrame(animate);
    };

    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      lastTimeRef.current = null;
    };
  }, [isPlaying, effectiveSpeed, isStaticMode, repDurationMs, animData?.mode, animData?.isIsometric]);

  // Interpolate current pose from keyframes
  const currentPose = useMemo(() => {
    if (!animData?.startPose) return null;
    if (isStaticMode) return animData.startPose;

    const keyframes = animData.keyframes || [
      { t: 0.0, pose: animData.startPose },
      { t: 0.5, pose: animData.endPose },
      { t: 1.0, pose: animData.startPose },
    ];

    // Find keyframe interval
    let idxA = 0;
    for (let i = 0; i < keyframes.length - 1; i++) {
      if (currentProgress >= keyframes[i].t && currentProgress <= keyframes[i + 1].t) {
        idxA = i;
        break;
      }
    }
    const kfA = keyframes[idxA];
    const kfB = keyframes[idxA + 1] || keyframes[0];
    const tSpan = Math.max(0.001, kfB.t - kfA.t);
    const localT = Math.max(0, Math.min(1, (currentProgress - kfA.t) / tSpan));

    const rawInterpolated = interpolatePoses(kfA.pose, kfB.pose, localT);

    // Apply analytical 2-bone IK contact pinning
    return enforceLimbConstraintsAndPins(rawInterpolated, {}, animData.environment || 'floor');
  }, [animData, currentProgress, isStaticMode]);

  const primaryMuscle = animData?.primaryMuscle || 'chest';
  const muscleColor = MUSCLE_PALETTE[primaryMuscle] || '#f97316';
  const isIsometric = animData?.mode === 'hold' || animData?.isIsometric;
  const currentView = viewMode || animData?.view || 'side';

  // ── Render ──

  if (compact) {
    // 100px compact card view
    return (
      <div className={`relative w-full h-full flex items-center justify-center ${className}`}>
        <Figure2DSVG
          pose={isStaticMode ? animData.startPose : currentPose}
          animData={animData}
          muscleHighlightIntensity={muscleIntensity}
          showMuscleHighlight={showMuscles}
          view={currentView}
          width={width}
          height={height}
        />
        {/* Compact Phase Indicator */}
        <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded text-[8px] font-mono font-bold bg-slate-900/80 text-slate-300 border border-slate-700/60">
          {isIsometric ? 'HOLD' : phaseLabel}
        </div>
      </div>
    );
  }

  // Full Chamber & Modal View (300px+)
  return (
    <div
      className={`flex flex-col bg-slate-900/70 border border-slate-800 rounded-2xl p-4 shadow-xl select-none ${className}`}
      data-testid="exercise-animator"
    >
      {/* Header Bar: Exercise info, Phase badge, and Controls */}
      <div className="flex items-center justify-between gap-3 mb-3 pb-2 border-b border-slate-800/80">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: muscleColor }}
            title={`Primary target: ${primaryMuscle}`}
          />
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-slate-100 truncate">
              {animData?.name || exercise?.name || 'Exercise Motion'}
            </h4>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
              <span className="uppercase text-orange-400 font-bold">{primaryMuscle}</span>
              <span>•</span>
              <span>Tempo: {animData?.tempo || '2-1-2-0'}</span>
              <span>•</span>
              <span className="capitalize">{currentView} View</span>
            </div>
          </div>
        </div>

        {/* Phase / Hold Progress Badge */}
        <div className="flex items-center gap-2 shrink-0">
          {isIsometric ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-400 font-mono text-xs font-bold">
              <svg className="w-3.5 h-3.5 transform -rotate-90">
                <circle cx="7" cy="7" r="5" fill="none" stroke="#334155" strokeWidth="2" />
                <circle
                  cx="7"
                  cy="7"
                  r="5"
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="2"
                  strokeDasharray="31.4"
                  strokeDashoffset={31.4 * (1 - currentProgress)}
                  className="transition-all duration-75"
                />
              </svg>
              <span>HOLD</span>
            </div>
          ) : (
            <div
              className={`px-2.5 py-1 rounded-full font-mono text-xs font-bold transition-all border ${
                phaseLabel === 'Hold'
                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  : phaseLabel === 'Lower'
                  ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
              }`}
            >
              {phaseLabel}
            </div>
          )}
        </div>
      </div>

      {/* Main Vector Stage */}
      <div className="relative flex-1 min-h-[200px] sm:min-h-[240px] flex items-center justify-center bg-slate-950/60 rounded-xl overflow-hidden border border-slate-800/80 p-2">
        {isStaticMode ? (
          /* Reduced Motion: Side-by-Side Start and Peak Contraction Frames with Arrow */
          <div className="w-full h-full flex flex-col sm:flex-row items-center justify-around gap-3 p-2">
            <div className="flex-1 flex flex-col items-center">
              <span className="text-[10px] font-mono uppercase font-bold text-slate-400 mb-1">
                Start Pose
              </span>
              <div className="w-full h-36 flex items-center justify-center bg-slate-900/40 rounded-lg p-1 border border-slate-800/60">
                <Figure2DSVG
                  pose={animData.startPose}
                  animData={animData}
                  muscleHighlightIntensity={0.5}
                  showMuscleHighlight={showMuscles}
                  view={currentView}
                />
              </div>
            </div>

            <div className="flex flex-col items-center justify-center px-2 py-1 text-slate-500">
              <ArrowRight className="w-5 h-5 text-orange-400 animate-pulse hidden sm:block" />
              <span className="text-[9px] font-mono text-slate-400 uppercase mt-0.5">Motion</span>
            </div>

            <div className="flex-1 flex flex-col items-center">
              <span className="text-[10px] font-mono uppercase font-bold text-orange-400 mb-1">
                Peak Contraction
              </span>
              <div className="w-full h-36 flex items-center justify-center bg-slate-900/40 rounded-lg p-1 border border-slate-800/60">
                <Figure2DSVG
                  pose={animData.endPose}
                  animData={animData}
                  muscleHighlightIntensity={1.0}
                  showMuscleHighlight={showMuscles}
                  view={currentView}
                />
              </div>
            </div>
          </div>
        ) : (
          /* Continuous Smooth Animated Figure */
          <div className="w-full h-full flex items-center justify-center">
            <Figure2DSVG
              pose={currentPose}
              animData={animData}
              muscleHighlightIntensity={muscleIntensity}
              showMuscleHighlight={showMuscles}
              view={currentView}
              width={width}
              height={height}
            />
          </div>
        )}
      </div>

      {/* Form Cues & Controls Bar */}
      {showControls && (
        <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Form Cue */}
          <div className="flex items-center gap-1.5 text-slate-300 text-[11px] max-w-sm truncate">
            <Sparkles className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            <span className="truncate italic">
              {animData?.cues?.[0] || 'Maintain rigid core and track joint alignment.'}
            </span>
          </div>

          {/* Interactive Player Controls */}
          <div className="flex items-center gap-1.5">
            {/* Play/Pause */}
            {!isStaticMode && (
              <button
                type="button"
                onClick={() => setIsPlaying(!isPlaying)}
                className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700 text-slate-200 transition-colors"
                title={isPlaying ? 'Pause animation' : 'Play animation'}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              </button>
            )}

            {/* Speed Multiplier (0.5x, 1x, 1.5x, 2x) */}
            {!isStaticMode && (
              <button
                type="button"
                onClick={() => {
                  setSpeedMultiplier((curr) => {
                    if (curr === 1.0) return 1.5;
                    if (curr === 1.5) return 2.0;
                    if (curr === 2.0) return 0.5;
                    return 1.0;
                  });
                }}
                className="px-2 py-1 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700 text-slate-200 font-mono text-[10px] font-bold"
                title="Adjust playback speed"
              >
                {speedMultiplier}x
              </button>
            )}

            {/* Muscle Glow Toggle */}
            <button
              type="button"
              onClick={() => setShowMuscles(!showMuscles)}
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold font-mono transition-colors ${
                showMuscles
                  ? 'border-orange-500/50 bg-orange-500/10 text-orange-400'
                  : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:bg-slate-700'
              }`}
              title="Toggle target muscle activation highlight"
            >
              Muscles
            </button>

            {/* Reduced Motion Toggle */}
            <button
              type="button"
              onClick={() => setManualStaticMode(!manualStaticMode)}
              className={`p-1.5 rounded-lg border text-[10px] font-bold font-mono transition-colors ${
                isStaticMode
                  ? 'border-sky-500/50 bg-sky-500/10 text-sky-400'
                  : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:bg-slate-700'
              }`}
              title={isStaticMode ? 'Enable continuous animation' : 'View static start/end poses (Reduced Motion)'}
              aria-label="Toggle static reduced-motion view"
            >
              <Eye size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
