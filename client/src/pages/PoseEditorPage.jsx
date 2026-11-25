import React, { useState, useMemo, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Copy,
  Download,
  Check,
  Sparkles,
  Sliders,
  Layers,
  Shield,
  Eye,
  Plus,
  Trash2,
  ChevronRight,
} from 'lucide-react';
import { EXERCISE_ANIMATIONS } from '../config/exerciseAnimations.js';
import {
  solve2BoneIK,
  enforceLimbConstraintsAndPins,
  validateKinematicPose,
  SEGMENT_LENGTHS,
} from '../utils/kinematicsIK.js';
import ExerciseAnimator, { Figure2DSVG, MUSCLE_PALETTE } from '../components/ExerciseAnimator.jsx';

const ALL_KEYS = Object.keys(EXERCISE_ANIMATIONS);

export default function PoseEditorPage() {
  const [selectedKey, setSelectedKey] = useState(ALL_KEYS[0] || 'standard_pushup');
  const initialAnim = EXERCISE_ANIMATIONS[selectedKey] || EXERCISE_ANIMATIONS.standard_pushup;

  // Working state for the active rig
  const [animData, setAnimData] = useState(() => JSON.parse(JSON.stringify(initialAnim)));
  const [activeKfIndex, setActiveKfIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewSpeed, setPreviewSpeed] = useState(1.0);
  const [pinHands, setPinHands] = useState(true);
  const [pinFeet, setPinFeet] = useState(true);

  // Switch exercise
  const handleSelectExercise = (key) => {
    setSelectedKey(key);
    const ex = EXERCISE_ANIMATIONS[key];
    if (ex) {
      setAnimData(JSON.parse(JSON.stringify(ex)));
      setActiveKfIndex(0);
    }
  };

  const keyframes = animData.keyframes || [];
  const currentKeyframe = keyframes[activeKfIndex] || keyframes[0];
  const currentPose = currentKeyframe?.pose || animData.startPose;

  // Update a single joint coordinate
  const handleJointChange = (joint, axis, value) => {
    const val = Number(value);
    if (isNaN(val)) return;

    setAnimData((prev) => {
      const copy = JSON.parse(JSON.stringify(prev));
      const kf = copy.keyframes[activeKfIndex];
      if (kf && kf.pose && kf.pose[joint]) {
        kf.pose[joint][axis] = val;

        // Apply IK pinning if active
        const pins = {};
        if (pinHands) {
          pins.hands = [kf.pose.wrist[0], 148];
        }
        if (pinFeet) {
          pins.feet = [kf.pose.ankle[0], 148];
        }
        kf.pose = enforceLimbConstraintsAndPins(kf.pose, pins, copy.environment || 'floor');

        // Also sync startPose or endPose if index 0 or mid
        if (activeKfIndex === 0) copy.startPose = kf.pose;
        if (activeKfIndex === 1) copy.endPose = kf.pose;
      }
      return copy;
    });
  };

  // Toggle prop
  const handleToggleProp = (propName) => {
    setAnimData((prev) => {
      const copy = { ...prev };
      const currentProps = copy.props || ['floor'];
      if (currentProps.includes(propName)) {
        copy.props = currentProps.filter((p) => p !== propName);
      } else {
        copy.props = [...currentProps, propName];
      }
      return copy;
    });
  };

  // Copy JSON to clipboard
  const handleCopyJson = () => {
    const formatted = JSON.stringify(animData, null, 2);
    navigator.clipboard.writeText(formatted).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // Download JSON file
  const handleDownloadJson = () => {
    const formatted = JSON.stringify(animData, null, 2);
    const blob = new Blob([formatted], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${animData.exerciseId || 'exercise'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Validation
  const validation = useMemo(() => {
    return validateKinematicPose(currentPose);
  }, [currentPose]);

  const JOINTS = ['head', 'neck', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans p-4 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-orange-500/10 text-orange-400 border border-orange-500/30">
              <Sliders size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black font-mono tracking-tight text-white">
                  Kinematic Pose & Rig Editor
                </h1>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  DEV TOOL
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Tune joint keyframes, test two-bone analytical IK pinning, and export clean JSON rigs.
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyJson}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            >
              {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              <span>{copied ? 'Copied JSON!' : 'Copy JSON'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono font-bold bg-orange-600 hover:bg-orange-500 text-white shadow-lg shadow-orange-600/20 transition-colors"
            >
              <Download size={14} />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Main Grid: Viewport + Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left / Center: Interactive SVG Viewport & Live Playback Preview */}
          <div className="lg:col-span-7 space-y-6">
            {/* Live Playback Animator Card */}
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold uppercase text-slate-400">
                    Live Playback Preview
                  </span>
                  <span className="text-[10px] font-mono text-orange-400 bg-orange-500/10 px-2 py-0.5 rounded border border-orange-500/20">
                    Tempo: {animData.tempo || '2-1-2-0'}
                  </span>
                </div>
              </div>
              <ExerciseAnimator
                animData={animData}
                className="w-full"
                paused={!previewPlaying}
                speed={previewSpeed}
              />
            </div>

            {/* Pose Canvas for Current Keyframe */}
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="text-xs font-mono font-bold uppercase text-slate-400">
                  Keyframe Canvas: Frame {activeKfIndex + 1} ({currentKeyframe?.label || 'Pose'})
                </span>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                    validation.valid
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                  }`}
                >
                  {validation.valid ? 'IK Biomechanically Valid' : 'Bounds Error'}
                </span>
              </div>

              <div className="h-64 sm:h-80 w-full flex items-center justify-center bg-slate-950/80 rounded-2xl border border-slate-800 p-3">
                <Figure2DSVG
                  pose={currentPose}
                  animData={animData}
                  muscleHighlightIntensity={0.8}
                  showMuscleHighlight={true}
                  className="w-full h-full"
                />
              </div>

              {!validation.valid && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono space-y-1">
                  {validation.errors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Inspector & Kinematic Controls */}
          <div className="lg:col-span-5 space-y-6">
            {/* Exercise Selector */}
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
              <label className="text-xs font-mono font-bold uppercase text-slate-400 block">
                Select Exercise Rig
              </label>
              <select
                value={selectedKey}
                onChange={(e) => handleSelectExercise(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:outline-none focus:border-orange-500"
              >
                {ALL_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {EXERCISE_ANIMATIONS[k]?.name || k} ({EXERCISE_ANIMATIONS[k]?.primaryMuscle})
                  </option>
                ))}
              </select>

              {/* View & Mode Settings */}
              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">View Mode</label>
                  <select
                    value={animData.view || 'side'}
                    onChange={(e) => setAnimData({ ...animData, view: e.target.value })}
                    className="w-full p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs"
                  >
                    <option value="side">Side View</option>
                    <option value="front">Front View</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Tempo String</label>
                  <input
                    type="text"
                    value={animData.tempo || '2-1-2-0'}
                    onChange={(e) => setAnimData({ ...animData, tempo: e.target.value })}
                    className="w-full p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Props Toggles */}
              <div>
                <label className="text-[10px] font-mono text-slate-400 block mb-1.5 uppercase font-bold">
                  Apparatus & Props
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['floor', 'wall', 'bench', 'table', 'door', 'towel', 'backpack'].map((p) => {
                    const active = (animData.props || []).includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handleToggleProp(p)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold capitalize transition-colors border ${
                          active
                            ? 'bg-orange-500/20 text-orange-400 border-orange-500/40'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* IK Pinning Toggles */}
              <div className="pt-2 border-t border-slate-800 flex items-center gap-4 text-xs font-mono">
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={pinHands}
                    onChange={(e) => setPinHands(e.target.checked)}
                    className="rounded text-orange-500 focus:ring-0"
                  />
                  <span>Pin Hands (IK)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={pinFeet}
                    onChange={(e) => setPinFeet(e.target.checked)}
                    className="rounded text-orange-500 focus:ring-0"
                  />
                  <span>Pin Feet (IK)</span>
                </label>
              </div>
            </div>

            {/* Keyframe Selector */}
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase text-slate-400">
                  Keyframes ({keyframes.length})
                </span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {keyframes.map((kf, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveKfIndex(idx)}
                    className={`px-3 py-2 rounded-xl text-xs font-mono font-bold shrink-0 transition-colors border ${
                      idx === activeKfIndex
                        ? 'bg-orange-500 text-white border-orange-400'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span>F{idx + 1}: {kf.label}</span>
                    <span className="block text-[9px] opacity-70">t={kf.t}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Joint Coordinates Sliders */}
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
              <span className="text-xs font-mono font-bold uppercase text-slate-400 block">
                Joint Coordinates (Frame {activeKfIndex + 1})
              </span>
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {JOINTS.map((j) => {
                  const coords = currentPose[j] || [0, 0];
                  return (
                    <div key={j} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="capitalize font-bold text-slate-300">{j}</span>
                        <span className="text-[11px] text-orange-400">
                          [{coords[0]}, {coords[1]}]
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-400">
                        <div>
                          <span>X: </span>
                          <input
                            type="range"
                            min="20"
                            max="240"
                            value={coords[0]}
                            onChange={(e) => handleJointChange(j, 0, e.target.value)}
                            className="w-full h-1 bg-slate-800 rounded accent-orange-500"
                          />
                        </div>
                        <div>
                          <span>Y: </span>
                          <input
                            type="range"
                            min="20"
                            max="160"
                            value={coords[1]}
                            onChange={(e) => handleJointChange(j, 1, e.target.value)}
                            className="w-full h-1 bg-slate-800 rounded accent-orange-500"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
