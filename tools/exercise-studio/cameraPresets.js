/**
 * tools/exercise-studio/cameraPresets.js
 * Standard Camera Presets & Interpolation Utilities for Studio Rendering
 */

export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// Standard Camera Presets (with 12% padding, complete body in frame)
export const CAMERA_PRESETS = {
  frontThreeQuarter: { pos: [2.75, 1.45, 2.30], target: [0, 0.60, 0.10] },
  backThreeQuarter: { pos: [2.75, 1.45, -2.15], target: [0, 0.60, -0.10] },
  standingFront: { pos: [2.85, 1.55, 2.35], target: [0, 0.88, 0.10] },
  standingBack: { pos: [2.85, 1.55, -2.25], target: [0, 0.88, -0.10] },
  overheadBar: { pos: [3.10, 1.70, 2.45], target: [0, 1.35, 0.05] },
  benchSeated: { pos: [2.85, 1.38, 1.60], target: [0, 0.55, 0.25] },
  wallPushup: { pos: [2.90, 1.40, 2.35], target: [0, 0.88, 0.35] },
  wallHandstand: { pos: [3.20, 1.50, 2.40], target: [0, 1.05, 0.20] },
  floorLow: { pos: [2.65, 1.30, 2.20], target: [0, 0.40, 0.05] },
};
