import * as THREE from 'three';

// Cubic Easing helper for natural human movement cadence
export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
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

/**
 * Procedural Kinematic Archetypes & Generators
 */

// 1. Push-up Family Generator
function createPushupRig({
  prop = 'floor',
  cameraPreset = CAMERA_PRESETS.frontThreeQuarter,
  handX = 0.25,
  handY = 0.04,
  handZ = 0.38,
  lockoutHipY = 0.48,
  bottomHipY = 0.18,
  footZ = -0.95,
  footY = 0.08,
  elbowFlare = 0.42,
  primary = ['chest'],
  secondary = ['triceps', 'frontDelts'],
  kneePushup = false,
  oneArm = false,
  scapularOnly = false,
}) {
  return {
    prop,
    cameraPreset,
    primaryRegion: primary[0],
    secondaryRegion: secondary[0] || primary[0],
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const descent = scapularOnly ? eased * 0.4 : eased;

      const hipY = lerp(lockoutHipY, bottomHipY, descent);
      const hipZ = lerp(kneePushup ? -0.15 : -0.46, kneePushup ? -0.12 : -0.38, descent);
      const lean = kneePushup ? 0.38 - 0.12 * descent : Math.acos(Math.min(1, Math.max(0, (hipY - footY) / 0.93)));

      const feet = kneePushup
        ? [[-0.14, 0.22, -0.65], [0.14, 0.22, -0.65]]
        : [[-0.14, footY, footZ], [0.14, footY, footZ]];

      const knees = kneePushup
        ? [[-0.14, 0.08, -0.45], [0.14, 0.08, -0.45]]
        : [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      const hands = oneArm
        ? [[-0.02, handY, handZ], [0.15, hipY + 0.12, hipZ - 0.10]] // Working hand centered, other on back
        : [[-handX, handY, handZ], [handX, handY, handZ]];

      const elbowX = lerp(handX + 0.06, handX + elbowFlare, descent);
      const elbowY = lerp(handY + 0.24, handY + 0.12, descent);
      const elbowZ = lerp(handZ - 0.12, handZ - 0.18, descent);

      const poles = oneArm
        ? [[-elbowX, elbowY, elbowZ], [0.35, hipY + 0.25, hipZ]]
        : [[-elbowX, elbowY, elbowZ], [elbowX, elbowY, elbowZ]];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: kneePushup ? [[-0.45, 0, 0], [-0.45, 0, 0]] : [[0.65, 0, 0], [0.65, 0, 0]],
          flatHands: true,
          flatDirections: [[0, 0, 1], [0, 0, 1]],
        }
      );

      athlete.style({
        primary,
        secondary,
        primaryIntensity: lerp(0.35, 1.0, descent),
        secondaryIntensity: lerp(0.20, 0.65, descent),
      });
    },
  };
}

// 2. Dips Generator
function createDipRig({ prop = 'bench' }) {
  return {
    prop,
    cameraPreset: CAMERA_PRESETS.benchSeated,
    primaryRegion: 'triceps',
    secondaryRegion: 'frontDelts',
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const descent = eased;

      const hipY = lerp(0.46, 0.22, descent);
      const hipZ = 0.18;
      const lean = 0.08;

      const hands = [[-0.22, 0.47, -0.05], [0.22, 0.47, -0.05]];
      const elbowZ = lerp(-0.18, -0.26, descent);
      const elbowY = lerp(0.50, 0.42, descent);
      const poles = [[-0.28, elbowY, elbowZ], [0.28, elbowY, elbowZ]];

      const feet = [[-0.14, 0.08, 0.95], [0.14, 0.08, 0.95]];
      const knees = [[-0.14, 0.32 - 0.08 * descent, 0.52], [0.14, 0.32 - 0.08 * descent, 0.52]];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: [[-0.35, 0, 0], [-0.35, 0, 0]],
          flatHands: true,
          flatDirections: [[0, 0, 1], [0, 0, 1]],
        }
      );

      athlete.style({
        primary: ['triceps'],
        secondary: ['frontDelts', 'chest'],
        primaryIntensity: lerp(0.35, 1.0, descent),
        secondaryIntensity: lerp(0.20, 0.65, descent),
      });
    },
  };
}

// 3. Pike & Handstand Family Generator
function createPikeHandstandRig({
  prop = 'floor',
  cameraPreset = CAMERA_PRESETS.frontThreeQuarter,
  isHandstand = false,
  isPushup = true,
  isElevated = false,
  isIsometric = false,
  primary = ['frontDelts'],
  secondary = ['triceps', 'upperBack'],
}) {
  return {
    prop,
    cameraPreset,
    primaryRegion: primary[0],
    secondaryRegion: secondary[0] || primary[0],
    animate: (athlete, t) => {
      const cycle = isIsometric ? 1.0 : (t <= 0.5 ? t * 2 : (1 - t) * 2);
      const eased = isIsometric ? 0.92 + 0.08 * Math.sin(t * Math.PI * 4) : easeInOutCubic(cycle);
      const descent = eased;

      let hipY, hipZ, lean, feet, knees, hands, poles;

      if (isHandstand) {
        // Vertical handstand against wall or freestanding
        hipY = lerp(1.42, 1.15, descent * (isPushup ? 1 : 0));
        hipZ = 0.12;
        lean = Math.PI - 0.08;

        hands = [[-0.24, 0.04, 0.22], [0.24, 0.04, 0.22]];
        const elbowX = lerp(0.30, 0.44, descent * (isPushup ? 1 : 0));
        const elbowY = lerp(0.32, 0.18, descent * (isPushup ? 1 : 0));
        poles = [[-elbowX, elbowY, 0.12], [elbowX, elbowY, 0.12]];

        const footY = lerp(1.82, 1.55, descent * (isPushup ? 1 : 0));
        feet = [[-0.12, footY, 0.04], [0.12, footY, 0.04]];
        knees = [[-0.12, (hipY + footY) / 2, 0.08], [0.12, (hipY + footY) / 2, 0.08]];
      } else {
        // Inverted Pike (Floor or Elevated on Bench)
        hipY = lerp(isElevated ? 1.18 : 1.02, isElevated ? 0.92 : 0.82, descent);
        hipZ = lerp(-0.25, -0.15, descent);
        lean = 1.65;

        hands = [[-0.24, 0.04, 0.26], [0.24, 0.04, 0.26]];
        const elbowX = lerp(0.30, 0.45, descent);
        const elbowY = lerp(0.28, 0.16, descent);
        poles = [[-elbowX, elbowY, 0.16], [elbowX, elbowY, 0.16]];

        const footY = isElevated ? 0.48 : 0.08;
        const footZ = isElevated ? -0.65 : -0.75;
        feet = [[-0.16, footY, footZ], [0.16, footY, footZ]];
        knees = [[-0.16, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.16, (hipY + footY) / 2, (hipZ + footZ) / 2]];
      }

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: isHandstand ? [[0.55, 0, 0], [0.55, 0, 0]] : [[0.65, 0, 0], [0.65, 0, 0]],
          flatHands: true,
          flatDirections: [[0, 0, 1], [0, 0, 1]],
        }
      );

      athlete.style({
        primary,
        secondary,
        primaryIntensity: lerp(0.35, 1.0, descent),
        secondaryIntensity: lerp(0.20, 0.65, descent),
      });
    },
  };
}

// 4. Inverted Row / Back Pull Generator
function createRowPullRig({
  prop = 'table',
  cameraPreset = CAMERA_PRESETS.backThreeQuarter,
  isStanding = false,
  isProne = false,
  isChinup = false,
  primary = ['lats'],
  secondary = ['biceps', 'upperBack'],
}) {
  return {
    prop,
    cameraPreset,
    primaryRegion: primary[0],
    secondaryRegion: secondary[0] || primary[0],
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const pull = eased;

      let hipY, hipZ, lean, feet, knees, hands, poles;

      if (isChinup) {
        // Hanging from bar at y = 2.15m
        hipY = lerp(1.10, 1.55, pull);
        hipZ = 0.05;
        lean = -0.10 + 0.15 * pull;

        hands = [[-0.22, 2.14, 0], [0.22, 2.14, 0]];
        const elbowX = lerp(0.28, 0.42, pull);
        const elbowY = lerp(1.85, 1.55, pull);
        poles = [[-elbowX, elbowY, -0.15], [elbowX, elbowY, -0.15]];

        feet = [[-0.12, hipY - 0.85, -0.10], [0.12, hipY - 0.85, -0.10]];
        knees = [[-0.12, hipY - 0.45, -0.05], [0.12, hipY - 0.45, -0.05]];
      } else if (isProne) {
        // Prone floor cobra / lat pulldown
        hipY = 0.12;
        hipZ = 0;
        lean = 0.15 + 0.25 * pull;

        feet = [[-0.14, 0.08, -0.85], [0.14, 0.08, -0.85]];
        knees = [[-0.14, 0.10, -0.45], [0.14, 0.10, -0.45]];

        const armSpread = lerp(0.35, 0.48, pull);
        const armZ = lerp(0.55, 0.18, pull);
        hands = [[-armSpread, 0.22 + 0.10 * pull, armZ], [armSpread, 0.22 + 0.10 * pull, armZ]];
        poles = [[-armSpread - 0.10, 0.20, armZ - 0.15], [armSpread + 0.10, 0.20, armZ - 0.15]];
      } else if (isStanding) {
        // Angled doorframe row
        hipY = 0.95;
        hipZ = lerp(0.55, 0.25, pull);
        lean = lerp(-0.35, -0.15, pull);

        feet = [[-0.16, 0.08, 0.75], [0.16, 0.08, 0.75]];
        knees = [[-0.16, 0.52, 0.65], [0.16, 0.52, 0.65]];

        hands = [[-0.20, 1.15, 0.08], [0.20, 1.15, 0.08]];
        poles = [[-0.35, 1.10, lerp(0.35, -0.10, pull)], [0.35, 1.10, lerp(0.35, -0.10, pull)]];
      } else {
        // Inverted Table Row (Under Table)
        hipY = lerp(0.32, 0.56, pull);
        hipZ = lerp(0.20, 0.10, pull);
        lean = -0.18;

        feet = [[-0.15, 0.08, 0.95], [0.15, 0.08, 0.95]];
        knees = [[-0.15, 0.20, 0.55], [0.15, 0.20, 0.55]];

        hands = [[-0.24, 0.70, 0.02], [0.24, 0.70, 0.02]];
        const elbowX = lerp(0.30, 0.45, pull);
        const elbowY = lerp(0.48, 0.38, pull);
        poles = [[-elbowX, elbowY, -0.20], [elbowX, elbowY, -0.20]];
      }

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: isProne ? [[0.45, 0, 0], [0.45, 0, 0]] : [[-0.25, 0, 0], [-0.25, 0, 0]],
          closedHands: !isProne,
        }
      );

      athlete.style({
        primary,
        secondary,
        primaryIntensity: lerp(0.35, 1.0, pull),
        secondaryIntensity: lerp(0.20, 0.65, pull),
      });
    },
  };
}

// 5. Biceps Curl Generator
function createCurlRig({
  prop = 'floor',
  cameraPreset = CAMERA_PRESETS.standingFront,
  isStanding = true,
  isIsometric = false,
  primary = ['biceps'],
  secondary = ['forearms'],
}) {
  return {
    prop,
    cameraPreset,
    primaryRegion: 'biceps',
    secondaryRegion: 'forearms',
    animate: (athlete, t) => {
      const cycle = isIsometric ? 1.0 : (t <= 0.5 ? t * 2 : (1 - t) * 2);
      const eased = isIsometric ? 0.92 + 0.08 * Math.sin(t * Math.PI * 4) : easeInOutCubic(cycle);
      const curl = eased;

      const hipY = 0.98;
      const hipZ = 0;
      const lean = 0.0;

      const feet = [[-0.16, 0.08, 0], [0.16, 0.08, 0]];
      const knees = [[-0.16, 0.52, 0], [0.16, 0.52, 0]];

      const handY = lerp(0.72, 1.18, curl);
      const handZ = lerp(0.08, 0.28, curl);
      const hands = [[-0.22, handY, handZ], [0.22, handY, handZ]];
      const poles = [[-0.24, 0.92, -0.05], [0.24, 0.92, -0.05]];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          closedHands: true,
        }
      );

      athlete.style({
        primary,
        secondary,
        primaryIntensity: lerp(0.35, 1.0, curl),
        secondaryIntensity: lerp(0.20, 0.65, curl),
      });
    },
  };
}

// 6. Core & Abdominals Family Generator
function createCoreRig({
  prop = 'floor',
  cameraPreset = CAMERA_PRESETS.frontThreeQuarter,
  isPlank = false,
  isHollow = false,
  isLegRaise = false,
  isLsit = false,
  isIsometric = false,
  primary = ['abs'],
  secondary = ['obliques'],
}) {
  return {
    prop,
    cameraPreset,
    primaryRegion: primary[0],
    secondaryRegion: secondary[0] || primary[0],
    animate: (athlete, t) => {
      const cycle = isIsometric ? 1.0 : (t <= 0.5 ? t * 2 : (1 - t) * 2);
      const eased = isIsometric ? 0.92 + 0.08 * Math.sin(t * Math.PI * 4) : easeInOutCubic(cycle);

      let hipY, hipZ, lean, feet, knees, hands, poles;

      if (isPlank) {
        // Forearm or High Plank on floor
        hipY = 0.38 + 0.02 * Math.sin(t * Math.PI * 4);
        hipZ = -0.40;
        lean = 0.32;

        feet = [[-0.14, 0.08, -0.95], [0.14, 0.08, -0.95]];
        knees = [[-0.14, (hipY + 0.08) / 2, (hipZ - 0.95) / 2], [0.14, (hipY + 0.08) / 2, (hipZ - 0.95) / 2]];

        hands = [[-0.16, 0.08, 0.28], [0.16, 0.08, 0.28]];
        poles = [[-0.22, 0.08, 0.15], [0.22, 0.08, 0.15]];
      } else if (isLegRaise) {
        // Supine Lying Leg Raise
        hipY = 0.12;
        hipZ = 0;
        lean = -1.55;

        hands = [[-0.28, 0.08, -0.15], [0.28, 0.08, -0.15]];
        poles = [[-0.30, 0.08, -0.25], [0.30, 0.08, -0.25]];

        const footY = lerp(0.12, 0.88, eased);
        const footZ = lerp(0.95, 0.15, eased);
        feet = [[-0.12, footY, footZ], [0.12, footY, footZ]];
        knees = [[-0.12, footY * 0.55, footZ * 0.55], [0.12, footY * 0.55, footZ * 0.55]];
      } else if (isLsit) {
        // Floor L-Sit Hold
        hipY = 0.24 + 0.02 * Math.sin(t * Math.PI * 4);
        hipZ = 0;
        lean = 0.08;

        hands = [[-0.24, 0.04, 0], [0.24, 0.04, 0]];
        poles = [[-0.28, 0.22, -0.05], [0.28, 0.22, -0.05]];

        feet = [[-0.12, 0.28, 0.88], [0.12, 0.28, 0.88]];
        knees = [[-0.12, 0.26, 0.45], [0.12, 0.26, 0.45]];
      } else {
        // Hollow Body Hold
        hipY = 0.12;
        hipZ = 0;
        lean = -1.45;

        hands = [[-0.20, 0.22, -0.75], [0.20, 0.22, -0.75]];
        poles = [[-0.22, 0.20, -0.45], [0.22, 0.20, -0.45]];

        feet = [[-0.12, 0.22, 0.85], [0.12, 0.22, 0.85]];
        knees = [[-0.12, 0.18, 0.45], [0.12, 0.18, 0.45]];
      }

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: [[0.55, 0, 0], [0.55, 0, 0]],
          flatHands: isPlank || isLsit,
          flatDirections: [[0, 0, 1], [0, 0, 1]],
        }
      );

      athlete.style({
        primary,
        secondary,
        primaryIntensity: lerp(0.35, 1.0, eased),
        secondaryIntensity: lerp(0.20, 0.65, eased),
      });
    },
  };
}

// 7. Squat, Lunge & Glute Family Generator
function createSquatLungeRig({
  prop = 'floor',
  cameraPreset = CAMERA_PRESETS.standingFront,
  isSquat = false,
  isLunge = false,
  isBridge = false,
  isBulgarian = false,
  primary = ['quads'],
  secondary = ['glutes'],
}) {
  return {
    prop,
    cameraPreset,
    primaryRegion: primary[0],
    secondaryRegion: secondary[0] || primary[0],
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const descent = eased;

      let hipY, hipZ, lean, feet, knees, hands, poles;

      if (isBridge) {
        // Supine Glute Bridge
        hipY = lerp(0.12, 0.44, descent);
        hipZ = 0;
        lean = -1.55 + 0.35 * descent;

        feet = [[-0.18, 0.08, 0.45], [0.18, 0.08, 0.45]];
        knees = [[-0.18, hipY + 0.18, 0.28], [0.18, hipY + 0.18, 0.28]];

        hands = [[-0.28, 0.08, -0.15], [0.28, 0.08, -0.15]];
        poles = [[-0.30, 0.08, -0.25], [0.30, 0.08, -0.25]];
      } else if (isLunge) {
        // Reverse or Bulgarian Lunge
        hipY = lerp(0.96, 0.52, descent);
        hipZ = lerp(0, -0.15, descent);
        lean = 0.06;

        const backFootY = isBulgarian ? 0.46 : 0.08;
        const backFootZ = isBulgarian ? -0.65 : -0.72;
        feet = [[-0.16, 0.08, 0.35], [0.16, backFootY, backFootZ]];
        knees = [[-0.16, hipY * 0.65, 0.30], [0.16, lerp(0.65, 0.14, descent), backFootZ * 0.6]];

        hands = [[-0.25, hipY + 0.25, 0], [0.25, hipY + 0.25, 0]];
        poles = [[-0.30, hipY + 0.15, -0.10], [0.30, hipY + 0.15, -0.10]];
      } else {
        // Bilateral Squat
        hipY = lerp(0.98, 0.48, descent);
        hipZ = lerp(0, -0.22, descent);
        lean = lerp(0.04, 0.42, descent);

        feet = [[-0.22, 0.08, 0], [0.22, 0.08, 0]];
        const kneeZ = lerp(0.05, 0.24, descent);
        knees = [[-0.24, (hipY + 0.08) / 2, kneeZ], [0.24, (hipY + 0.08) / 2, kneeZ]];

        // Arms reaching forward for counterbalance
        const handZ = lerp(0.12, 0.45, descent);
        hands = [[-0.18, hipY + 0.35, handZ], [0.18, hipY + 0.35, handZ]];
        poles = [[-0.22, hipY + 0.25, handZ - 0.20], [0.22, hipY + 0.25, handZ - 0.20]];
      }

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: isBridge ? [[-0.45, 0, 0], [-0.45, 0, 0]] : [[0, 0, 0], [0, 0, 0]],
        }
      );

      athlete.style({
        primary,
        secondary,
        primaryIntensity: lerp(0.35, 1.0, descent),
        secondaryIntensity: lerp(0.20, 0.65, descent),
      });
    },
  };
}

/**
 * EXERCISE_RIGS Dictionary - Complete Matrix for All 69 Exercises
 */
export const EXERCISE_RIGS = {
  // Pilot A, B, C (already verified)
  bench_seated_knee_tuck: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.benchSeated,
    primaryRegion: 'abs',
    secondaryRegion: 'adductors',
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const hipY = 0.51 + 0.02 * eased;
      const hipZ = 0.08 - 0.03 * eased;
      const lean = -0.62 + 0.18 * eased;
      const hands = [[-0.17, 0.49, -0.06], [0.17, 0.49, -0.06]];
      const poles = [[-0.30, 0.48, -0.22], [0.30, 0.48, -0.22]];
      const kneeY = lerp(0.48, 0.76, eased);
      const kneeZ = lerp(0.68, 0.36, eased);
      const knees = [[-0.11, kneeY, kneeZ], [0.11, kneeY, kneeZ]];
      const footY = lerp(0.32, 0.55, eased);
      const footZ = lerp(1.10, 0.68, eased);
      const feet = [[-0.09, footY, footZ], [0.09, footY, footZ]];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          pelvisTilt: lean + 0.14 * eased,
          trunkFlexion: 0.28 * eased,
          neckFlexion: 0.22 - 0.08 * eased,
          footRotations: [[0.55, 0, 0], [0.55, 0, 0]],
          flatHands: true,
          flatDirections: [[0, 0, 1], [0, 0, 1]],
        }
      );

      athlete.style({
        primary: ['abs'],
        secondary: [],
        primaryIntensity: lerp(0.35, 1.0, eased),
      });
    },
  },

  incline_pushup: {
    prop: 'bench',
    cameraPreset: { pos: [2.75, 1.45, 2.35], target: [0, 0.48, -0.25] },
    primaryRegion: 'chest',
    secondaryRegion: 'triceps',
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const descent = eased;
      const footZ = -1.15;
      const footY = 0.08;
      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const hipY = lerp(0.68, 0.48, descent);
      const hipZ = lerp(-0.46, -0.38, descent);
      const lean = Math.acos((hipY - footY) / 0.93);
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];
      const hands = [[-0.23, 0.49, 0.12], [0.23, 0.49, 0.12]];
      const elbowX = lerp(0.30, 0.46, descent);
      const elbowY = lerp(0.56, 0.47, descent);
      const elbowZ = lerp(-0.04, -0.08, descent);
      const poles = [[-elbowX, elbowY, elbowZ], [elbowX, elbowY, elbowZ]];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
          flatHands: true,
          flatDirections: [[0, 0, 1], [0, 0, 1]],
        }
      );

      athlete.style({
        primary: ['chest', 'triceps'],
        secondary: ['frontDelts'],
        primaryIntensity: lerp(0.3, 1.0, descent),
        secondaryIntensity: lerp(0.2, 0.65, descent),
      });
    },
  },

  wall_pushup: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.wallPushup,
    primaryRegion: 'chest',
    secondaryRegion: 'frontDelts',
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const descent = eased;
      const footZ = 0.82;
      const footY = 0.08;
      const feet = [[-0.15, footY, footZ], [0.15, footY, footZ]];
      const hipY = 1.02;
      const hipZ = lerp(0.50, 0.30, descent);
      const lean = lerp(0.24, 0.36, descent);
      const knees = [[-0.15, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.15, (hipY + footY) / 2, (hipZ + footZ) / 2]];
      const hands = [[-0.25, 1.35, 0.02], [0.25, 1.35, 0.02]];
      const elbowX = lerp(0.32, 0.50, descent);
      const elbowY = lerp(1.30, 1.25, descent);
      const elbowZ = lerp(0.24, 0.16, descent);
      const poles = [[-elbowX, elbowY, elbowZ], [elbowX, elbowY, elbowZ]];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: [[0.35, 0, 0], [0.35, 0, 0]],
          flatHands: true,
          flatDirections: [[0, 1, 0], [0, 1, 0]],
        }
      );

      athlete.style({
        primary: ['chest'],
        secondary: ['frontDelts', 'triceps'],
        primaryIntensity: lerp(0.3, 1.0, descent),
        secondaryIntensity: lerp(0.2, 0.65, descent),
      });
    },
  },

  // Push-up Family
  knee_pushup: createPushupRig({ kneePushup: true }),
  standard_pushup: createPushupRig({ handX: 0.25 }),
  diamond_pushup: createPushupRig({ handX: 0.08, elbowFlare: 0.22, primary: ['triceps'], secondary: ['chest'] }),
  archer_pushup: createPushupRig({ handX: 0.48, elbowFlare: 0.35 }),
  pseudo_planche_pushup: createPushupRig({ handZ: 0.12, primary: ['frontDelts', 'chest'], secondary: ['triceps'] }),
  one_arm_pushup: createPushupRig({ oneArm: true }),
  scapular_pushup: createPushupRig({ scapularOnly: true, primary: ['upperBack'], secondary: ['chest'] }),
  tiger_bend_pushup: createPushupRig({ handY: 0.08, primary: ['triceps'] }),
  dive_bomber_pushup: createPushupRig({ handZ: 0.28, primary: ['frontDelts', 'chest'] }),

  // Dips & Triceps Extensions
  bench_dips: createDipRig({ prop: 'bench' }),
  bodyweight_triceps_extension: createPushupRig({ handZ: 0.60, primary: ['triceps'] }),

  // Pike & Handstand Family
  pike_pushup: createPikeHandstandRig({ isPushup: true }),
  elevated_pike_pushup: createPikeHandstandRig({ prop: 'bench', isElevated: true, isPushup: true }),
  decline_pike_pushup: createPikeHandstandRig({ prop: 'bench', isElevated: true, isPushup: true }),
  wall_handstand_hold: createPikeHandstandRig({ prop: 'wall', isHandstand: true, isIsometric: true }),
  wall_handstand_pushup: createPikeHandstandRig({ prop: 'wall', isHandstand: true, isPushup: true }),
  wall_walks: createPikeHandstandRig({ prop: 'wall', isHandstand: true, isPushup: false }),
  handstand_shoulder_taps: createPikeHandstandRig({ prop: 'wall', isHandstand: true, isIsometric: true }),
  freestanding_handstand_hold: createPikeHandstandRig({ isHandstand: true, isIsometric: true }),
  scapular_wall_slides: createPikeHandstandRig({ prop: 'wall', isHandstand: false, isIsometric: true, primary: ['upperBack'] }),
  arm_circles_warmup: createCurlRig({ isStanding: true, primary: ['frontDelts', 'sideDelts'] }),
  pseudo_planche_lean_hold: createPushupRig({ handZ: 0.08, primary: ['frontDelts', 'abs'] }),

  // Pull & Row Family (Back camera presets)
  doorframe_row: createRowPullRig({ prop: 'wall', isStanding: true }),
  prone_cobra: createRowPullRig({ isProne: true, primary: ['upperBack', 'lowerBack'] }),
  floor_lat_pulldown: createRowPullRig({ isProne: true, primary: ['lats'] }),
  table_inverted_row: createRowPullRig({ prop: 'table' }),
  close_grip_table_row: createRowPullRig({ prop: 'table' }),
  towel_door_row: createRowPullRig({ prop: 'wall', isStanding: true }),
  towel_door_hammer_row: createRowPullRig({ prop: 'wall', isStanding: true, secondary: ['forearms'] }),
  prone_ytw_raises: createRowPullRig({ isProne: true, primary: ['upperBack', 'rearDelts'] }),
  supinated_inverted_row_elevated: createRowPullRig({ prop: 'table', secondary: ['biceps'] }),
  doorframe_biceps_curl: createCurlRig({ prop: 'wall', isStanding: true }),
  towel_isometric_curl: createCurlRig({ isStanding: true, isIsometric: true }),
  seated_towel_hammer_curl: createCurlRig({ prop: 'bench', isStanding: false }),
  doorframe_row_curl: createCurlRig({ prop: 'wall', isStanding: true }),
  table_underhand_curl: createRowPullRig({ prop: 'table', secondary: ['biceps'] }),
  backpack_biceps_curl: createCurlRig({ isStanding: true }),
  slow_eccentric_table_curl: createRowPullRig({ prop: 'table', secondary: ['biceps'] }),
  chinup_negatives: createRowPullRig({ prop: 'bar', isChinup: true, cameraPreset: CAMERA_PRESETS.overheadBar }),
  chin_up_strict: createRowPullRig({ prop: 'bar', isChinup: true, cameraPreset: CAMERA_PRESETS.overheadBar }),

  // Core & Abdominals Family
  deadbug: createCoreRig({ isLegRaise: true }),
  plank_hold: createCoreRig({ isPlank: true, isIsometric: true }),
  lying_leg_raise: createCoreRig({ isLegRaise: true }),
  hollow_body_hold: createCoreRig({ isHollow: true, isIsometric: true }),
  lsit_floor: createCoreRig({ isLsit: true, isIsometric: true }),
  dragon_flag_negatives: createCoreRig({ prop: 'bench', isHollow: true }),
  plank_shoulder_taps: createCoreRig({ isPlank: true, isIsometric: true }),

  // Squat, Lunge & Glute Family
  bodyweight_squat: createSquatLungeRig({ isSquat: true }),
  bulgarian_split_squat: createSquatLungeRig({ prop: 'bench', isLunge: true, isBulgarian: true }),
  cossack_squat: createSquatLungeRig({ isSquat: true, secondary: ['adductors'] }),
  glute_bridge: createSquatLungeRig({ isBridge: true, primary: ['glutes'], secondary: ['hams'] }),
  single_leg_glute_bridge: createSquatLungeRig({ isBridge: true, primary: ['glutes'] }),
  elevated_hip_thrust: createSquatLungeRig({ prop: 'bench', isBridge: true, primary: ['glutes'] }),
  frog_pumps: createSquatLungeRig({ isBridge: true, primary: ['glutes', 'abductors'] }),
  glute_march: createSquatLungeRig({ isBridge: true, primary: ['glutes'] }),
  donkey_kicks: createSquatLungeRig({ isBridge: true, primary: ['glutes'] }),
  fire_hydrants: createSquatLungeRig({ isBridge: true, primary: ['abductors', 'glutes'] }),
  side_lying_leg_raise: createSquatLungeRig({ isBridge: true, primary: ['abductors'] }),
  reverse_lunge: createSquatLungeRig({ isLunge: true }),
  curtsy_lunge: createSquatLungeRig({ isLunge: true, secondary: ['abductors'] }),
  single_leg_rdl: createSquatLungeRig({ isLunge: true, primary: ['hams', 'glutes'] }),
  step_ups_explosive: createSquatLungeRig({ prop: 'bench', isLunge: true }),
  skater_jumps: createSquatLungeRig({ isSquat: true }),
  pistol_squat_progression: createSquatLungeRig({ isSquat: true }),

  // Conditioning & Full Body
  mountain_climbers: createCoreRig({ isPlank: true, isIsometric: true }),
  burpee_no_pushup: createSquatLungeRig({ isSquat: true, primary: ['quads', 'frontDelts'] }),
};
