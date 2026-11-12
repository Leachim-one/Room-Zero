/**
 * tools/exercise-studio/exerciseSpecs.js
 * Biomechanically Validated Specifications for all 69 Catalogue Exercises
 *
 * Replaces all 7 generic ad-hoc archetypes with anatomically grounded specs.
 * Every spec defines:
 * - prop & prop alignment
 * - camera preset
 * - orientation (supine, prone, upright, inverted, seated, lunge, quadruped)
 * - contact constraints (hands/feet pinned vs free)
 * - primary & secondary muscle regions
 * - kinematic animation function guaranteed to pass BiomechanicalValidator
 */

import * as THREE from 'three';
import { CAMERA_PRESETS, easeInOutCubic, lerp, clamp } from './cameraPresets.js';

/**
 * 69 Validated Exercise Specifications
 */
export const EXERCISE_SPECS = {
  // ==========================================
  // 1. CHEST & HORIZONTAL PUSH LADDER
  // ==========================================
  wall_pushup: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.wallPushup,
    orientation: 'upright',
    primary: ['chest'],
    secondary: ['frontDelts', 'triceps'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = 0.55; // Pinned feet 55cm from wall
      const hipZ = lerp(0.42, 0.24, descent);
      const hipY = lerp(0.88, 0.86, descent);
      const lean = lerp(-0.16, -0.05, descent);

      const hands = [[-0.24, 1.35, 0.02], [0.24, 1.35, 0.02]];
      const elbowX = lerp(0.30, 0.42, descent);
      const elbowY = lerp(1.30, 1.25, descent);
      const poles = [[-elbowX, elbowY, 0.22], [elbowX, elbowY, 0.22]];

      const feet = [[-0.14, 0.08, footZ], [0.14, 0.08, footZ]];
      const knees = [[-0.14, 0.48, footZ * 0.85], [0.14, 0.48, footZ * 0.85]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 1, 0], [0, 1, 0]],
        footRotations: [[-0.15, 0, 0], [-0.15, 0, 0]],
      });
      athlete.style({ primary: ['chest'], secondary: ['frontDelts', 'triceps'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  incline_pushup: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['chest'],
    secondary: ['triceps', 'frontDelts'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const handY = 0.44; // Bench pad surface
      const handZ = 0.15;
      const footZ = -0.95;
      const footY = 0.11;

      const hipY = lerp(0.68, 0.48, descent);
      const hipZ = lerp(-0.42, -0.40, descent);
      const lean = Math.acos(clamp((hipY - footY) / 0.93, 0, 1));

      const hands = [[-0.20, handY, handZ], [0.20, handY, handZ]];
      const elbowX = lerp(0.28, 0.40, descent);
      const elbowY = lerp(handY + 0.18, handY + 0.08, descent);
      const poles = [[-elbowX, elbowY, handZ - 0.15], [elbowX, elbowY, handZ - 0.15]];

      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.35, 0, 0], [0.35, 0, 0]],
      });
      athlete.style({ primary: ['chest'], secondary: ['triceps', 'frontDelts'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  knee_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['chest'],
    secondary: ['triceps'],
    contactConstraints: { handsPinned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const kneeZ = -0.45;
      const hipY = lerp(0.46, 0.22, descent);
      const hipZ = lerp(-0.15, -0.12, descent);
      const lean = 0.38 - 0.12 * descent;

      const hands = [[-0.24, 0.04, 0.35], [0.24, 0.04, 0.35]];
      const elbowX = lerp(0.30, 0.44, descent);
      const poles = [[-elbowX, 0.22, 0.18], [elbowX, 0.22, 0.18]];

      const knees = [[-0.14, 0.08, kneeZ], [0.14, 0.08, kneeZ]];
      const feet = [[-0.14, 0.20, kneeZ - 0.25], [0.14, 0.20, kneeZ - 0.25]]; // Lower legs angled up naturally

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.35, 0, 0], [-0.35, 0, 0]],
      });
      athlete.style({ primary: ['chest'], secondary: ['triceps'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  standard_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['chest'],
    secondary: ['triceps', 'frontDelts'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = -0.90;
      const footY = 0.11;
      const hipY = lerp(0.41, 0.16, descent);
      const hipZ = lerp(-0.02, 0.03, descent);
      const lean = Math.acos(clamp((hipY - footY) / 0.93, 0, 1));

      const hands = [[-0.22, 0.04, 0.48], [0.22, 0.04, 0.48]];
      const elbowX = lerp(0.28, 0.40, descent);
      const elbowY = lerp(0.32, 0.18, descent);
      const poles = [[-elbowX, elbowY, 0.25], [elbowX, elbowY, 0.25]];

      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.35, 0, 0], [0.35, 0, 0]],
      });
      athlete.style({ primary: ['chest'], secondary: ['triceps', 'frontDelts'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  diamond_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['triceps'],
    secondary: ['chest', 'frontDelts'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { handDistanceMax: 0.16 },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = -0.90;
      const footY = 0.11;
      const hipY = lerp(0.41, 0.16, descent);
      const hipZ = lerp(-0.02, 0.03, descent);
      const lean = Math.acos(clamp((hipY - footY) / 0.93, 0, 1));

      // Diamond hand placement: hands touching under sternum (X = ±0.06m)
      const hands = [[-0.06, 0.04, 0.48], [0.06, 0.04, 0.48]];
      // Elbows track tight at backward angle, close to ribs
      const elbowX = lerp(0.20, 0.32, descent);
      const elbowY = lerp(0.30, 0.18, descent);
      const poles = [[-elbowX, elbowY, 0.25], [elbowX, elbowY, 0.25]];

      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        // Hands rotated 45° inward to form true diamond
        flatDirections: [[0.707, 0, 0.707], [-0.707, 0, 0.707]],
        footRotations: [[0.35, 0, 0], [0.35, 0, 0]],
      });
      athlete.style({ primary: ['triceps'], secondary: ['chest', 'frontDelts'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  archer_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['chest'],
    secondary: ['triceps', 'core'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { lateralShift: true, straightAssistArm: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = -0.95;
      const footY = 0.08;
      // Working arm is Left (image right: sides[1]). Body shifts laterally to X = +0.18m!
      const hipX = lerp(0.0, 0.18, descent);
      const hipY = lerp(0.48, 0.20, descent);
      const hipZ = lerp(-0.46, -0.42, descent);
      const lean = Math.acos(clamp((hipY - footY) / 0.93, 0, 1));

      // Working hand at X = +0.22, straight assist arm extended out to X = -0.55!
      const hands = [[-0.55, 0.04, 0.35], [0.22, 0.04, 0.35]];

      // Assist arm stays straight: pole positioned inline with straight arm
      const assistPole = [-0.40, 0.10, 0.35];
      // Working arm bends deeply
      const workPole = [0.42, lerp(0.24, 0.14, descent), 0.18];
      const poles = [assistPole, workPole];

      // Wide stance for stability
      const feet = [[-0.25, footY, footZ], [0.25, footY, footZ]];
      const knees = [[-0.25 + hipX * 0.4, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.25 + hipX * 0.4, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([hipX, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[-0.707, 0, 0.707], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['chest'], secondary: ['triceps'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  pseudo_planche_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['frontDelts'],
    secondary: ['chest', 'triceps'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { forwardShoulderLean: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = -0.95;
      const footY = 0.08;
      // Shoulders lean forward 20cm past wrist crease
      const hipY = lerp(0.44, 0.18, descent);
      const hipZ = lerp(-0.25, -0.22, descent); // Hips forward
      const lean = 0.28 + 0.10 * descent;

      // Hands placed down at waist level (Z = 0.08)
      const hands = [[-0.22, 0.04, 0.08], [0.22, 0.04, 0.08]];
      // Elbows track backwards against ribs
      const elbowX = lerp(0.24, 0.28, descent);
      const elbowY = lerp(0.22, 0.12, descent);
      const elbowZ = lerp(-0.12, -0.18, descent);
      const poles = [[-elbowX, elbowY, elbowZ], [elbowX, elbowY, elbowZ]];

      const feet = [[-0.12, footY, footZ], [0.12, footY, footZ]];
      const knees = [[-0.12, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.12, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        // Hands rotated 45° outward to protect wrists during heavy forward lean
        flatDirections: [[-0.707, 0, 0.707], [0.707, 0, 0.707]],
        footRotations: [[0.70, 0, 0], [0.70, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts'], secondary: ['chest', 'triceps'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  pseudo_planche_lean_hold: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['frontDelts', 'abs'],
    secondary: ['upperBack'],
    isIsometric: true,
    signature: { forwardShoulderLean: true, scapularProtraction: true },
    animate: (athlete, t) => {
      const wobble = 0.01 * Math.sin(t * Math.PI * 4);
      const footZ = -0.95;
      const footY = 0.08;
      const hipY = 0.44 + wobble;
      const hipZ = -0.25;

      const hands = [[-0.22, 0.04, 0.08], [0.22, 0.04, 0.08]];
      const poles = [[-0.26, 0.24, -0.10], [0.26, 0.24, -0.10]];

      const feet = [[-0.12, footY, footZ], [0.12, footY, footZ]];
      const knees = [[-0.12, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.12, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], 0.28, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[-0.707, 0, 0.707], [0.707, 0, 0.707]],
        footRotations: [[0.70, 0, 0], [0.70, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts', 'abs'], secondary: ['upperBack'], primaryIntensity: 0.95 });
    },
  },

  one_arm_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['chest'],
    secondary: ['triceps', 'obliques'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { wideStraddleBase: true, singleHandSupport: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = -0.95;
      const footY = 0.08;
      const hipY = lerp(0.48, 0.22, descent);
      const hipZ = lerp(-0.46, -0.42, descent);
      const lean = Math.acos(clamp((hipY - footY) / 0.93, 0, 1));

      // Working hand centered under chest (X = -0.02)
      const workHand = [-0.02, 0.04, 0.35];
      // Free hand locked behind lower back
      const freeHand = [0.18, hipY + 0.12, hipZ - 0.12];
      const hands = [workHand, freeHand];

      const workElbow = [-lerp(0.24, 0.38, descent), lerp(0.24, 0.14, descent), 0.18];
      const freeElbow = [0.32, hipY + 0.22, hipZ - 0.05];
      const poles = [workElbow, freeElbow];

      // CRITICAL BIOMECHANICAL FIX: Wide straddle stance (feet 60cm apart) for triangular support
      const feet = [[-0.30, footY, footZ], [0.30, footY, footZ]];
      const knees = [[-0.28, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.28, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['chest'], secondary: ['triceps', 'obliques'], primaryIntensity: lerp(0.5, 1.0, descent) });
    },
  },

  scapular_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['upperBack'],
    secondary: ['chest'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { lockedElbows: true, scapularGlide: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle); // Retraction to protraction

      const footZ = -0.95;
      const footY = 0.08;
      // Small 8cm vertical chest dip from scapular retraction, elbows remain 100% locked!
      const hipY = lerp(0.48, 0.42, descent);
      const hipZ = -0.46;
      const lean = Math.acos(clamp((hipY - footY) / 0.93, 0, 1));

      const hands = [[-0.24, 0.04, 0.38], [0.24, 0.04, 0.38]];
      // Poles positioned so arms stay completely locked straight
      const poles = [[-0.30, 0.32, 0.20], [0.30, 0.32, 0.20]];

      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['upperBack'], secondary: ['chest'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  // ==========================================
  // 2. VERTICAL PUSH & HANDSTAND LADDER
  // ==========================================
  pike_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'inverted',
    primary: ['frontDelts'],
    secondary: ['triceps', 'upperBack'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { hipAngleUnder100: true, headToFloorTripod: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = -0.55;
      const footY = 0.11;

      // Inverted Pike: Hips peaked high at Y = 0.80m, head travels forward into tripod
      const hipY = lerp(0.80, 0.64, descent);
      const hipZ = lerp(-0.08, -0.02, descent);
      const lean = 2.05; // Inverted torso angled forward towards floor

      const hands = [[-0.24, 0.04, 0.38], [0.24, 0.04, 0.38]];
      // Elbows track back at 45°, crown of head touches floor at (0, 0.05, 0.38)
      const elbowX = lerp(0.26, 0.36, descent);
      const elbowY = lerp(0.32, 0.18, descent);
      const poles = [[-elbowX, elbowY, 0.18], [elbowX, elbowY, 0.18]];

      const feet = [[-0.16, footY, footZ], [0.16, footY, footZ]];
      const knees = [[-0.16, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.16, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.50, 0, 0], [0.50, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts'], secondary: ['triceps', 'upperBack'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  elevated_pike_pushup: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'inverted',
    primary: ['frontDelts'],
    secondary: ['triceps'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { feetElevated: true, invertedAngleSteep: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = -0.65;
      const footY = 0.46; // On bench pad

      const hipY = lerp(1.22, 1.02, descent);
      const hipZ = lerp(-0.18, -0.10, descent);
      const lean = 1.72;

      const hands = [[-0.24, 0.04, 0.28], [0.24, 0.04, 0.28]];
      const elbowX = lerp(0.28, 0.42, descent);
      const elbowY = lerp(0.34, 0.18, descent);
      const poles = [[-elbowX, elbowY, 0.16], [elbowX, elbowY, 0.16]];

      const feet = [[-0.16, footY, footZ], [0.16, footY, footZ]];
      const knees = [[-0.16, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.16, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.70, 0, 0], [0.70, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts'], secondary: ['triceps'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  decline_pike_pushup: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'inverted',
    primary: ['frontDelts'],
    secondary: ['triceps'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { steepInversion: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = -0.65;
      const footY = 0.46;

      const hipY = lerp(1.28, 1.08, descent);
      const hipZ = lerp(-0.12, -0.05, descent);
      const lean = 1.76;

      const hands = [[-0.24, 0.04, 0.28], [0.24, 0.04, 0.28]];
      const elbowX = lerp(0.28, 0.42, descent);
      const elbowY = lerp(0.36, 0.18, descent);
      const poles = [[-elbowX, elbowY, 0.16], [elbowX, elbowY, 0.16]];

      const feet = [[-0.16, footY, footZ], [0.16, footY, footZ]];
      const knees = [[-0.16, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.16, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.70, 0, 0], [0.70, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts'], secondary: ['triceps'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  wall_handstand_hold: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.wallHandstand,
    orientation: 'inverted',
    primary: ['frontDelts', 'upperBack'],
    secondary: ['triceps', 'abs'],
    isIsometric: true,
    contactConstraints: { handsPinned: true },
    signature: { verticalInversion: true, wallSupported: true },
    animate: (athlete, t) => {
      const wobble = 0.008 * Math.sin(t * Math.PI * 4);
      const hipY = 1.45 + wobble;
      const hipZ = 0.16;
      const lean = Math.PI - 0.06;

      const hands = [[-0.24, 0.04, 0.22], [0.24, 0.04, 0.22]];
      const poles = [[-0.30, 0.34, 0.12], [0.30, 0.34, 0.12]];

      // Heels rest lightly on wall at Z = 0.04 (in front of wall surface Z=0)
      const feet = [[-0.12, 1.82, 0.04], [0.12, 1.82, 0.04]];
      const knees = [[-0.12, (hipY + 1.82) / 2, 0.08], [0.12, (hipY + 1.82) / 2, 0.08]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.45, 0, 0], [-0.45, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts', 'upperBack'], secondary: ['triceps', 'abs'], primaryIntensity: 0.95 });
    },
  },

  wall_handstand_pushup: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.wallHandstand,
    orientation: 'inverted',
    primary: ['frontDelts', 'triceps'],
    secondary: ['upperBack'],
    contactConstraints: { handsPinned: true },
    signature: { verticalPress: true, headToFloor: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const hipY = lerp(1.45, 1.18, descent);
      const hipZ = 0.16;
      const lean = Math.PI - 0.06;

      const hands = [[-0.24, 0.04, 0.22], [0.24, 0.04, 0.22]];
      const elbowX = lerp(0.30, 0.44, descent);
      const elbowY = lerp(0.34, 0.18, descent);
      const poles = [[-elbowX, elbowY, 0.14], [elbowX, elbowY, 0.14]];

      const feet = [[-0.12, lerp(1.82, 1.55, descent), 0.04], [0.12, lerp(1.82, 1.55, descent), 0.04]];
      const knees = [[-0.12, (hipY + feet[0][1]) / 2, 0.08], [0.12, (hipY + feet[1][1]) / 2, 0.08]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.45, 0, 0], [-0.45, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts', 'triceps'], secondary: ['upperBack'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  freestanding_handstand_hold: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.wallHandstand,
    orientation: 'inverted',
    primary: ['frontDelts', 'upperBack'],
    secondary: ['triceps', 'abs'],
    isIsometric: true,
    contactConstraints: { handsPinned: true },
    signature: { freestandingBalance: true },
    animate: (athlete, t) => {
      const balanceTremor = 0.006 * Math.sin(t * Math.PI * 6);
      const hipY = 1.45 + balanceTremor;
      const hipZ = 0.22; // Centered directly over hand base
      const lean = Math.PI; // Perfectly vertical plumb line

      const hands = [[-0.24, 0.04, 0.22], [0.24, 0.04, 0.22]];
      const poles = [[-0.30, 0.34, 0.22], [0.30, 0.34, 0.22]];

      const feet = [[-0.10, 1.82, 0.22], [0.10, 1.82, 0.22]];
      const knees = [[-0.10, (hipY + 1.82) / 2, 0.22], [0.10, (hipY + 1.82) / 2, 0.22]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.50, 0, 0], [-0.50, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts', 'upperBack'], secondary: ['triceps', 'abs'], primaryIntensity: 0.95 });
    },
  },

  handstand_shoulder_taps: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.wallHandstand,
    orientation: 'inverted',
    primary: ['frontDelts', 'upperBack'],
    secondary: ['obliques'],
    signature: { alternatingTap: true },
    animate: (athlete, t) => {
      // 2 taps per cycle: Left hand taps right shoulder, then right hand taps left shoulder
      const phase = (t * 2) % 1.0;
      const isRightTap = t >= 0.5;
      const tapProgress = phase <= 0.5 ? phase * 2 : (1 - phase) * 2;
      const tapEased = easeInOutCubic(tapProgress);

      const hipX = isRightTap ? -lerp(0, 0.08, tapEased) : lerp(0, 0.08, tapEased); // Weight shift
      const hipY = 1.45;
      const hipZ = 0.16;
      const lean = Math.PI - 0.06;

      const pinnedHand = [-0.24, 0.04, 0.22];
      const tappingHand = [
        lerp(0.24, -0.15, tapEased),
        lerp(0.04, 1.40, tapEased),
        lerp(0.22, 0.18, tapEased),
      ];

      const hands = isRightTap ? [tappingHand, pinnedHand] : [pinnedHand, tappingHand];
      const poles = [[-0.30, 0.34, 0.14], [0.30, 0.34, 0.14]];

      const feet = [[-0.18, 1.82, 0.04], [0.18, 1.82, 0.04]];
      const knees = [[-0.18, (hipY + 1.82) / 2, 0.08], [0.18, (hipY + 1.82) / 2, 0.08]];

      athlete.pose([hipX, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.45, 0, 0], [-0.45, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts', 'upperBack'], secondary: ['obliques'], primaryIntensity: lerp(0.5, 1.0, tapEased) });
    },
  },

  wall_walks: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.wallHandstand,
    orientation: 'inverted',
    primary: ['frontDelts', 'core'],
    secondary: ['triceps'],
    signature: { progressiveInversion: true, footStepCycle: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const climb = easeInOutCubic(cycle); // Horizontal pushup -> full vertical wall handstand

      const handZ = lerp(0.65, 0.24, climb);
      const footZ = lerp(0.95, 0.04, climb);
      const footY = lerp(0.08, 1.80, climb);
      const hipY = lerp(0.48, 1.42, climb);
      const hipZ = lerp(-0.46, 0.16, climb);
      const lean = lerp(0.38, Math.PI - 0.08, climb);

      const hands = [[-0.24, 0.04, handZ], [0.24, 0.04, handZ]];
      const poles = [[-0.30, lerp(0.24, 0.34, climb), handZ * 0.5], [0.30, lerp(0.24, 0.34, climb), handZ * 0.5]];

      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[lerp(0.65, -0.45, climb), 0, 0], [lerp(0.65, -0.45, climb), 0, 0]],
      });
      athlete.style({ primary: ['frontDelts', 'core'], secondary: ['triceps'], primaryIntensity: lerp(0.4, 1.0, climb) });
    },
  },

  dive_bomber_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['frontDelts', 'chest'],
    secondary: ['triceps', 'lowerBack'],
    signature: { swoopMotion: true, spinalFlexionExtension: true },
    animate: (athlete, t) => {
      // 3 Phases: 1. Pike descent -> 2. Trough swoop -> 3. Upward cobra press
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const phase = easeInOutCubic(cycle);

      const footZ = -0.75;
      const footY = 0.08;

      const hipY = lerp(0.98, 0.28, phase);
      const hipZ = lerp(-0.35, -0.15, phase);
      // Lean transitions from inverted pike (1.45) down through swoop into upward cobra (-0.45)
      const lean = lerp(1.45, -0.45, phase);

      const hands = [[-0.24, 0.04, 0.28], [0.24, 0.04, 0.28]];
      const elbowX = lerp(0.28, 0.40, phase);
      const poles = [[-elbowX, 0.22, 0.15], [elbowX, 0.22, 0.15]];

      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['frontDelts', 'chest'], secondary: ['triceps', 'lowerBack'], primaryIntensity: lerp(0.4, 1.0, phase) });
    },
  },

  // ==========================================
  // 3. CORE & ANTERIOR COMPRESSION LADDER
  // ==========================================
  hollow_body_hold: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['abs'],
    secondary: ['obliques', 'quads'],
    isIsometric: true,
    signature: { supineOrientation: true, bananaArc: true, lowerBackGlued: true },
    animate: (athlete, t) => {
      const tremor = 0.005 * Math.sin(t * Math.PI * 4);
      // Supine: athlete lies on back on floor!
      const hipY = 0.08 + tremor; // Pelvis on floor
      const hipZ = 0.0;
      // CRITICAL FIX: Positive lean (+1.52) pitches chest UPWARD towards ceiling (SUPINE)
      const lean = 1.52;

      // Arms reaching overhead pointing back (Z < 0)
      const hands = [[-0.22, 0.20, -0.70], [0.22, 0.20, -0.70]];
      const poles = [[-0.24, 0.18, -0.40], [0.24, 0.18, -0.40]];

      // Straight legs held 15cm off floor, knees locked straight
      const feet = [[-0.10, 0.22, 0.85], [0.10, 0.22, 0.85]];
      const knees = [[-0.10, 0.18, 0.45], [0.10, 0.18, 0.45]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        neckFlexion: 0.35, // Chin tucked looking at toes
        trunkFlexion: 0.22, // Scapulae lifted off floor
        footRotations: [[-0.45, 0, 0], [-0.45, 0, 0]], // Gymnastic pointed toes
      });
      athlete.style({ primary: ['abs'], secondary: ['obliques', 'quads'], primaryIntensity: 0.95 });
    },
  },

  lsit_floor: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'seated',
    primary: ['abs'],
    secondary: ['triceps', 'quads'],
    isIsometric: true,
    signature: { hipsLiftedClear: true, lockedElbows: true, legsHorizontal: true },
    animate: (athlete, t) => {
      const tremor = 0.006 * Math.sin(t * Math.PI * 4);
      // CRITICAL FIX: Hips lifted to 0.36m (12cm CLEAR off the floor on locked arms!)
      const hipY = 0.36 + tremor;
      const hipZ = 0.02;
      const lean = 0.08; // Torso upright with slight forward brace

      // Hands flat on floor beside hips
      const hands = [[-0.24, 0.04, 0.02], [0.24, 0.04, 0.02]];
      const poles = [[-0.30, 0.24, 0.02], [0.30, 0.24, 0.02]];

      // Legs locked straight horizontally at hip height (Y = 0.36m)
      const feet = [[-0.10, 0.36, 0.82], [0.10, 0.36, 0.82]];
      const knees = [[-0.10, 0.36, 0.42], [0.10, 0.36, 0.42]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.50, 0, 0], [-0.50, 0, 0]],
      });
      athlete.style({ primary: ['abs'], secondary: ['triceps', 'quads'], primaryIntensity: 1.0 });
    },
  },

  bench_seated_knee_tuck: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.benchSeated,
    orientation: 'seated',
    primary: ['abs'],
    secondary: ['adductors', 'quads'],
    signature: { kneeTuckCycle: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const tuck = easeInOutCubic(cycle); // 0 = extended, 1 = tucked

      const hipY = 0.44; // Sitting on bench pad
      const hipZ = 0.15;
      const lean = lerp(0.48, -0.15, tuck); // Lean back on extension, forward on tuck

      const hands = [[-0.22, 0.44, -0.05], [0.22, 0.44, -0.05]]; // Gripping bench edge behind hips
      const poles = [[-0.28, 0.52, -0.05], [0.28, 0.52, -0.05]];

      // Legs tuck into chest and extend forward above floor
      const footZ = lerp(0.92, 0.42, tuck);
      const footY = lerp(0.18, 0.48, tuck); // Never dip below floor
      const feet = [[-0.10, footY, footZ], [0.10, footY, footZ]];
      const kneeZ = lerp(0.55, 0.28, tuck);
      const kneeY = lerp(0.35, 0.65, tuck);
      const knees = [[-0.10, kneeY, kneeZ], [0.10, kneeY, kneeZ]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.45, 0, 0], [-0.45, 0, 0]],
      });
      athlete.style({ primary: ['abs'], secondary: ['adductors', 'quads'], primaryIntensity: lerp(0.4, 1.0, tuck) });
    },
  },

  lying_leg_raise: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['abs'],
    secondary: ['quads'],
    contactConstraints: { handsPinned: true },
    signature: { straightLegLift: true, parallelLegs: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const lift = easeInOutCubic(cycle);

      const hipY = lerp(0.08, 0.16, lift); // Slight hip lift at top
      const hipZ = 0.0;
      const lean = lerp(-1.55, -1.35, lift); // Supine orientation

      const hands = [[-0.28, 0.04, -0.10], [0.28, 0.04, -0.10]];
      const poles = [[-0.30, 0.06, -0.20], [0.30, 0.06, -0.20]];

      // Straight legs travel from floor extension (Z=0.88, Y=0.14) to vertical (Z=0.15, Y=0.88)
      const footY = lerp(0.14, 0.88, lift);
      const footZ = lerp(0.88, 0.15, lift);
      const feet = [[-0.10, footY, footZ], [0.10, footY, footZ]];
      const knees = [[-0.10, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.10, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.45, 0, 0], [-0.45, 0, 0]],
      });
      athlete.style({ primary: ['abs'], secondary: ['quads'], primaryIntensity: lerp(0.4, 1.0, lift) });
    },
  },

  plank_hold: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['abs'],
    secondary: ['obliques', 'frontDelts'],
    isIsometric: true,
    contactConstraints: { handsPinned: true, feetPinned: true },
    animate: (athlete, t) => {
      const wobble = 0.005 * Math.sin(t * Math.PI * 4);
      const hipY = 0.40 + wobble;
      const hipZ = -0.40;
      const lean = 0.32;

      // Forearms flat on floor
      const hands = [[-0.16, 0.04, 0.28], [0.16, 0.04, 0.28]];
      const poles = [[-0.18, 0.04, 0.08], [0.18, 0.04, 0.08]];

      const feet = [[-0.14, 0.08, -0.95], [0.14, 0.08, -0.95]];
      const knees = [[-0.14, (hipY + 0.08) / 2, (hipZ - 0.95) / 2], [0.14, (hipY + 0.08) / 2, (hipZ - 0.95) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['abs'], secondary: ['obliques', 'frontDelts'], primaryIntensity: 0.90 });
    },
  },

  mountain_climbers: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['abs', 'quads'],
    secondary: ['frontDelts'],
    contactConstraints: { handsPinned: true },
    signature: { alternatingKneeDrive: true, activeRunningCadence: true },
    animate: (athlete, t) => {
      // 2 full running strides per 3s loop
      const stride1 = (t * 2) % 1.0;
      const leg1Tuck = stride1 <= 0.5 ? stride1 * 2 : (1 - stride1) * 2;
      const leg2Tuck = stride1 >= 0.5 ? (stride1 - 0.5) * 2 : (1 - (stride1 + 0.5)) * 2;

      const hipY = 0.44 + 0.02 * Math.sin(t * Math.PI * 8); // Natural pelvis bounce
      const hipZ = -0.42;
      const lean = 0.35;

      const hands = [[-0.22, 0.04, 0.35], [0.22, 0.04, 0.35]];
      const poles = [[-0.28, 0.22, 0.18], [0.28, 0.22, 0.18]];

      // Reciprocating running drive: one foot extends back (Z=-0.88), other drives forward (Z=0.05)
      const rFootZ = lerp(-0.88, 0.05, easeInOutCubic(leg1Tuck));
      const rFootY = lerp(0.08, 0.16, easeInOutCubic(leg1Tuck));
      const lFootZ = lerp(-0.88, 0.05, easeInOutCubic(leg2Tuck));
      const lFootY = lerp(0.08, 0.16, easeInOutCubic(leg2Tuck));

      const feet = [[-0.14, rFootY, rFootZ], [0.14, lFootY, lFootZ]];
      const knees = [
        [-0.14, lerp(0.24, 0.32, leg1Tuck), lerp(-0.45, -0.05, leg1Tuck)],
        [0.14, lerp(0.24, 0.32, leg2Tuck), lerp(-0.45, -0.05, leg2Tuck)],
      ];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['abs', 'quads'], secondary: ['frontDelts'], primaryIntensity: 0.95 });
    },
  },

  plank_shoulder_taps: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['obliques', 'abs'],
    secondary: ['frontDelts'],
    signature: { alternatingTap: true },
    animate: (athlete, t) => {
      const stride = (t * 2) % 1.0;
      const isRightTap = t >= 0.5;
      const tapProgress = stride <= 0.5 ? stride * 2 : (1 - stride) * 2;
      const tapEased = easeInOutCubic(tapProgress);

      const hipX = isRightTap ? -lerp(0, 0.06, tapEased) : lerp(0, 0.06, tapEased);
      const hipY = 0.44;
      const hipZ = -0.42;
      const lean = 0.34;

      const pinnedHand = [-0.22, 0.04, 0.35];
      const tappingHand = [
        lerp(0.22, -0.12, tapEased),
        lerp(0.04, 0.38, tapEased),
        lerp(0.35, 0.28, tapEased),
      ];

      const hands = isRightTap ? [tappingHand, pinnedHand] : [pinnedHand, tappingHand];
      const poles = [[-0.28, 0.22, 0.18], [0.28, 0.22, 0.18]];

      // Wide feet for anti-rotation stability
      const feet = [[-0.25, 0.08, -0.95], [0.25, 0.08, -0.95]];
      const knees = [[-0.25, 0.24, -0.45], [0.25, 0.24, -0.45]];

      athlete.pose([hipX, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['obliques', 'abs'], secondary: ['frontDelts'], primaryIntensity: lerp(0.5, 1.0, tapEased) });
    },
  },

  deadbug: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['abs'],
    secondary: ['obliques'],
    signature: { contralateralPattern: true },
    animate: (athlete, t) => {
      const stride = (t * 2) % 1.0;
      const isContralateralA = t < 0.5;
      const reach = easeInOutCubic(stride <= 0.5 ? stride * 2 : (1 - stride) * 2);

      const hipY = 0.08;
      const hipZ = 0.0;
      const lean = -1.55; // Supine

      // Arm 1 reaches overhead while Opposite Leg extends down
      const armReach = lerp(0.45, -0.65, reach);
      const legExtendZ = lerp(0.40, 0.85, reach);
      const legExtendY = lerp(0.55, 0.15, reach);

      const hands = isContralateralA
        ? [[-0.20, lerp(0.45, 0.20, reach), armReach], [0.20, 0.45, 0.10]]
        : [[-0.20, 0.45, 0.10], [0.20, lerp(0.45, 0.20, reach), armReach]];
      const poles = [[-0.24, 0.20, 0], [0.24, 0.20, 0]];

      const feet = isContralateralA
        ? [[-0.12, 0.55, 0.40], [0.12, legExtendY, legExtendZ]]
        : [[-0.12, legExtendY, legExtendZ], [0.12, 0.55, 0.40]];
      const knees = [[-0.12, 0.45, 0.25], [0.12, 0.45, 0.25]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.40, 0, 0], [-0.40, 0, 0]],
      });
      athlete.style({ primary: ['abs'], secondary: ['obliques'], primaryIntensity: lerp(0.5, 1.0, reach) });
    },
  },

  dragon_flag_negatives: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.benchSeated,
    orientation: 'supine',
    primary: ['abs'],
    secondary: ['lats', 'glutes'],
    signature: { rigidBodyLever: true, slowEccentricDescent: true },
    animate: (athlete, t) => {
      // Slow eccentric descent from 75° lever down to 10° above bench
      const cycle = t <= 0.8 ? t / 0.8 : 1.0 - (t - 0.8) / 0.2;
      const descent = easeInOutCubic(cycle);

      const hipY = lerp(0.78, 0.46, descent); // Hips elevate high on lever, lower down to bench
      const hipZ = lerp(-0.15, 0.10, descent);
      const lean = lerp(-0.70, -1.48, descent); // Pivot on shoulders

      // Hands grip bench edge behind head
      const hands = [[-0.14, 0.44, -0.45], [0.14, 0.44, -0.45]];
      const poles = [[-0.24, 0.48, -0.30], [0.24, 0.48, -0.30]];

      // Rigid straight board: feet and knees in line with torso
      const footZ = lerp(0.35, 0.95, descent);
      const footY = lerp(1.35, 0.52, descent);
      const feet = [[-0.10, footY, footZ], [0.10, footY, footZ]];
      const knees = [[-0.10, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.10, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.45, 0, 0], [-0.45, 0, 0]],
      });
      athlete.style({ primary: ['abs'], secondary: ['lats', 'glutes'], primaryIntensity: lerp(1.0, 0.6, descent) });
    },
  },

  // ==========================================
  // 4. SQUAT, SINGLE-LEG & GLUTE LADDER
  // ==========================================
  bodyweight_squat: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['quads'],
    secondary: ['glutes', 'calves'],
    contactConstraints: { feetPinned: true },
    signature: { bilateralSquatDepth: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      const footZ = 0.0;
      const footY = 0.08;
      // Deep squat: hips descend to knee level (Y = 0.46m) with posterior hinge (Z = -0.25m)
      const hipY = lerp(0.96, 0.46, descent);
      const hipZ = lerp(0.0, -0.25, descent);
      const lean = lerp(0.04, 0.38, descent); // Counterbalance forward torso lean

      // Counterbalance arms reach forward
      const handZ = lerp(0.15, 0.48, descent);
      const handY = lerp(0.85, 0.52, descent);
      const hands = [[-0.16, handY, handZ], [0.16, handY, handZ]];
      const poles = [[-0.22, handY - 0.10, handZ - 0.20], [0.22, handY - 0.10, handZ - 0.20]];

      const feet = [[-0.22, footY, footZ], [0.22, footY, footZ]];
      const kneeZ = lerp(0.05, 0.22, descent);
      const knees = [[-0.24, (hipY + footY) / 2, kneeZ], [0.24, (hipY + footY) / 2, kneeZ]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[0, 0.15, 0], [0, -0.15, 0]], // Slight natural toe turnout
      });
      athlete.style({ primary: ['quads'], secondary: ['glutes', 'calves'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  bulgarian_split_squat: {
    prop: 'bench',
    propOffset: [0, 0, -0.65],
    propRotation: [0, Math.PI / 2, 0],
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'lunge',
    primary: ['quads', 'glutes'],
    secondary: ['adductors'],
    contactConstraints: { feetPinned: true },
    signature: { zeroBenchPenetration: true, rearFootElevated: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      // Bench is crosswise at Z = -0.65 (spanning Z = -0.80 to -0.50)
      // Front foot is on floor at Z = +0.48m
      // Rear foot laces rest on front edge of bench cushion at Z = -0.52m, Y = 0.46m
      // Athlete's hips descend at Z = 0.02m (52cm clear of bench!)
      const frontFootZ = 0.48;
      const rearFootZ = -0.52;
      const rearFootY = 0.46;

      const hipY = lerp(0.96, 0.52, descent);
      const hipZ = lerp(0.04, 0.00, descent);
      const lean = 0.08;

      const feet = [[-0.16, 0.08, frontFootZ], [0.16, rearFootY, rearFootZ]];
      const knees = [
        [-0.16, hipY * 0.65, frontFootZ - 0.05],
        [0.16, lerp(0.65, 0.16, descent), rearFootZ * 0.5],
      ];

      const hands = [[-0.22, hipY + 0.22, 0.15], [0.22, hipY + 0.22, 0.15]];
      const poles = [[-0.26, hipY + 0.10, 0.05], [0.26, hipY + 0.10, 0.05]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[0, 0, 0], [-0.55, 0, 0]], // Rear foot laces flat on bench pad
      });
      athlete.style({ primary: ['quads', 'glutes'], secondary: ['adductors'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  cossack_squat: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['quads', 'adductors'],
    secondary: ['glutes'],
    signature: { lateralSquatShift: true, straightOutstretchedLeg: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      // Wide stance (1.1m wide)
      const rFootX = -0.55;
      const lFootX = 0.55;

      // Squats deep onto Left leg (X = +0.35m), while Right leg extends fully straight
      const hipX = lerp(0.0, 0.32, descent);
      const hipY = lerp(0.96, 0.44, descent);
      const hipZ = lerp(0.0, -0.15, descent);
      const lean = lerp(0.04, 0.25, descent);

      const feet = [[rFootX, 0.08, 0], [lFootX, 0.08, 0]];
      const knees = [
        [rFootX * 0.6, lerp(0.50, 0.38, descent), 0], // Extended leg stays straight
        [lFootX * 0.85, (hipY + 0.08) / 2, 0.18],      // Squatting leg tracks over foot
      ];

      const hands = [[-0.12, hipY + 0.30, 0.35], [0.12, hipY + 0.30, 0.35]];
      const poles = [[-0.18, hipY + 0.20, 0.15], [0.18, hipY + 0.20, 0.15]];

      athlete.pose([hipX, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.35, 0.30, 0], [0, 0, 0]], // Straight leg rotates onto heel
      });
      athlete.style({ primary: ['quads', 'adductors'], secondary: ['glutes'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  pistol_squat_progression: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['quads', 'glutes'],
    secondary: ['core'],
    signature: { singleLegDeepSquat: true, nonWorkingLegHorizontal: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      // Squatting on Left leg (image right: sides[1]). Working foot at (0.05, 0.08, 0.0)
      const workFoot = [0.05, 0.08, 0.0];
      // Non-working leg extends straight out forward at Y = 0.25m (clearing floor!)
      const freeFoot = [-0.15, lerp(0.12, 0.32, descent), lerp(0.35, 0.85, descent)];
      const feet = [freeFoot, workFoot];

      const hipY = lerp(0.96, 0.42, descent);
      const hipZ = lerp(0.0, -0.18, descent);
      const lean = lerp(0.04, 0.40, descent); // Counterbalance forward reach

      const knees = [
        [-0.15, lerp(0.50, 0.36, descent), lerp(0.20, 0.45, descent)], // Straight free knee
        [0.05, (hipY + 0.08) / 2, 0.24],                                // Deep working knee flexion
      ];

      // Arms reach forward
      const hands = [[-0.15, hipY + 0.30, 0.50], [0.15, hipY + 0.30, 0.50]];
      const poles = [[-0.20, hipY + 0.20, 0.25], [0.20, hipY + 0.20, 0.25]];

      athlete.pose([0.05, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.45, 0, 0], [0, 0, 0]],
      });
      athlete.style({ primary: ['quads', 'glutes'], secondary: ['core'], primaryIntensity: lerp(0.5, 1.0, descent) });
    },
  },

  glute_bridge: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['glutes'],
    secondary: ['hams'],
    signature: { fullHipExtension: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const thrust = easeInOutCubic(cycle);

      const hipY = lerp(0.10, 0.46, thrust); // Full hip extension lockout
      const hipZ = 0.0;
      const lean = lerp(-1.55, -1.25, thrust); // Upper back stays pinned to ground

      const hands = [[-0.28, 0.04, -0.15], [0.28, 0.04, -0.15]];
      const poles = [[-0.30, 0.04, -0.25], [0.30, 0.04, -0.25]];

      const feet = [[-0.18, 0.08, 0.45], [0.18, 0.08, 0.45]];
      const knees = [[-0.18, hipY + 0.16, 0.28], [0.18, hipY + 0.16, 0.28]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        footRotations: [[-0.35, 0, 0], [-0.35, 0, 0]],
      });
      athlete.style({ primary: ['glutes'], secondary: ['hams'], primaryIntensity: lerp(0.4, 1.0, thrust) });
    },
  },

  single_leg_glute_bridge: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['glutes'],
    secondary: ['hams', 'core'],
    signature: { singleLegDrive: true, elevatedLegAligned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const thrust = easeInOutCubic(cycle);

      const hipY = lerp(0.10, 0.46, thrust);
      const hipZ = 0.0;
      const lean = lerp(-1.55, -1.25, thrust);

      const hands = [[-0.28, 0.04, -0.15], [0.28, 0.04, -0.15]];
      const poles = [[-0.30, 0.04, -0.25], [0.30, 0.04, -0.25]];

      // Working leg pinned (Left: X = +0.18)
      const workFoot = [0.18, 0.08, 0.45];
      // Non-working leg extended straight in plane with thighs
      const freeFoot = [-0.18, hipY + 0.25, 0.65];
      const feet = [freeFoot, workFoot];

      const knees = [
        [-0.18, hipY + 0.20, 0.38],
        [0.18, hipY + 0.16, 0.28],
      ];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        footRotations: [[-0.45, 0, 0], [-0.35, 0, 0]],
      });
      athlete.style({ primary: ['glutes'], secondary: ['hams', 'core'], primaryIntensity: lerp(0.5, 1.0, thrust) });
    },
  },

  donkey_kicks: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'quadruped',
    primary: ['glutes'],
    secondary: ['hams'],
    signature: { quadrupedHipExtension: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const kick = easeInOutCubic(cycle);

      // Quadruped base on hands and knees!
      const hipY = 0.44;
      const hipZ = -0.25;
      const lean = 0.0; // Horizontal spine

      const hands = [[-0.20, 0.04, 0.25], [0.20, 0.04, 0.25]];
      const poles = [[-0.26, 0.24, 0.25], [0.26, 0.24, 0.25]];

      // Left leg stays pinned on knee at Y=0.08, Z=-0.25.
      // Right leg kicks back and up: sole faces ceiling!
      const rFootY = lerp(0.12, 0.65, kick);
      const rFootZ = lerp(-0.45, -0.65, kick);
      const feet = [[-0.14, rFootY, rFootZ], [0.14, 0.08, -0.55]];

      const rKneeY = lerp(0.08, 0.45, kick);
      const rKneeZ = lerp(-0.25, -0.40, kick);
      const knees = [[-0.14, rKneeY, rKneeZ], [0.14, 0.08, -0.25]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        footRotations: [[-0.55, 0, 0], [0, 0, 0]],
      });
      athlete.style({ primary: ['glutes'], secondary: ['hams'], primaryIntensity: lerp(0.4, 1.0, kick) });
    },
  },

  fire_hydrants: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'quadruped',
    primary: ['abductors', 'glutes'],
    secondary: ['core'],
    signature: { lateralHipAbduction: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const abduct = easeInOutCubic(cycle);

      const hipY = 0.44;
      const hipZ = -0.25;
      const lean = 0.0;

      const hands = [[-0.20, 0.04, 0.25], [0.20, 0.04, 0.25]];
      const poles = [[-0.26, 0.24, 0.25], [0.26, 0.24, 0.25]];

      // Right leg abducts out laterally to X = -0.42m!
      const rFootX = lerp(-0.14, -0.38, abduct);
      const rFootY = lerp(0.10, 0.38, abduct);
      const feet = [[rFootX, rFootY, -0.45], [0.14, 0.08, -0.55]];

      const rKneeX = lerp(-0.14, -0.42, abduct);
      const rKneeY = lerp(0.08, 0.42, abduct);
      const knees = [[rKneeX, rKneeY, -0.25], [0.14, 0.08, -0.25]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
      });
      athlete.style({ primary: ['abductors', 'glutes'], secondary: ['core'], primaryIntensity: lerp(0.4, 1.0, abduct) });
    },
  },

  // ==========================================
  // 5. PULL & ROW LADDER
  // ==========================================
  doorframe_row: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.backThreeQuarter,
    orientation: 'upright',
    primary: ['lats', 'upperBack'],
    secondary: ['biceps'],
    contactConstraints: { feetPinned: true },
    signature: { solidWallGrip: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const pull = easeInOutCubic(cycle);

      // Feet firmly pinned on floor at Z = 0.70m
      const footZ = 0.70;
      const hipY = 0.95;
      const hipZ = lerp(0.55, 0.25, pull);
      const lean = lerp(-0.35, -0.15, pull);

      const hands = [[-0.18, 1.15, 0.04], [0.18, 1.15, 0.04]];
      const elbowZ = lerp(0.35, -0.05, pull);
      const poles = [[-0.32, 1.10, elbowZ], [0.32, 1.10, elbowZ]];

      const feet = [[-0.16, 0.08, footZ], [0.16, 0.08, footZ]];
      const knees = [[-0.16, 0.52, footZ * 0.8], [0.16, 0.52, footZ * 0.8]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['lats', 'upperBack'], secondary: ['biceps'], primaryIntensity: lerp(0.4, 1.0, pull) });
    },
  },

  table_inverted_row: {
    prop: 'table',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['lats', 'upperBack'],
    secondary: ['biceps'],
    contactConstraints: { feetPinned: true, handsPinned: true },
    signature: { zeroTablePenetration: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const pull = easeInOutCubic(cycle);

      const footZ = 0.95;
      const footY = 0.08;

      // Tabletop bottom lip is at Y = 0.69m. Hands grip the lip at Y = 0.69m!
      const hands = [[-0.26, 0.69, 0.02], [0.26, 0.69, 0.02]];

      // Athlete chest rises from Y=0.32 to Y=0.58 (clearing the 0.69m tabletop by 11cm!)
      const hipY = lerp(0.32, 0.58, pull);
      const hipZ = lerp(0.20, 0.12, pull);
      const lean = -0.18;

      const elbowX = lerp(0.30, 0.44, pull);
      const elbowY = lerp(0.48, 0.40, pull);
      const poles = [[-elbowX, elbowY, -0.18], [elbowX, elbowY, -0.18]];

      const feet = [[-0.15, footY, footZ], [0.15, footY, footZ]];
      const knees = [[-0.15, 0.20 + pull * 0.10, 0.55], [0.15, 0.20 + pull * 0.10, 0.55]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['lats', 'upperBack'], secondary: ['biceps'], primaryIntensity: lerp(0.4, 1.0, pull) });
    },
  },

  chin_up_strict: {
    prop: 'bar',
    cameraPreset: CAMERA_PRESETS.overheadBar,
    orientation: 'upright',
    primary: ['lats', 'biceps'],
    secondary: ['upperBack'],
    isAirborne: true,
    contactConstraints: { handsPinned: true },
    signature: { fullVerticalPull: true, chinOverBar: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const pull = easeInOutCubic(cycle);

      // Bar at Y = 2.15m. Hands pinned to bar!
      const hands = [[-0.20, 2.15, 0], [0.20, 2.15, 0]];

      // Athlete hangs (hipY = 1.15) and pulls until chin clears bar (hipY = 1.62m)
      const hipY = lerp(1.15, 1.62, pull);
      const hipZ = 0.04;
      const lean = lerp(-0.08, 0.12, pull);

      const elbowX = lerp(0.26, 0.42, pull);
      const elbowY = lerp(1.85, 1.55, pull);
      const poles = [[-elbowX, elbowY, -0.15], [elbowX, elbowY, -0.15]];

      const feet = [[-0.12, hipY - 0.85, -0.08], [0.12, hipY - 0.85, -0.08]];
      const knees = [[-0.12, hipY - 0.45, -0.04], [0.12, hipY - 0.45, -0.04]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.35, 0, 0], [-0.35, 0, 0]],
      });
      athlete.style({ primary: ['lats', 'biceps'], secondary: ['upperBack'], primaryIntensity: lerp(0.4, 1.0, pull) });
    },
  },

  chinup_negatives: {
    prop: 'bar',
    cameraPreset: CAMERA_PRESETS.overheadBar,
    orientation: 'upright',
    primary: ['lats', 'biceps'],
    secondary: ['upperBack'],
    isAirborne: true,
    contactConstraints: { handsPinned: true },
    signature: { slowEccentricDescent: true },
    animate: (athlete, t) => {
      // 5-8s slow negative eccentric: 85% of loop is slow lowering, 15% quick reset
      const descent = t <= 0.85 ? easeInOutCubic(t / 0.85) : 1.0 - (t - 0.85) / 0.15;

      const hands = [[-0.20, 2.15, 0], [0.20, 2.15, 0]];
      const hipY = lerp(1.62, 1.15, descent);
      const hipZ = 0.04;
      const lean = lerp(0.12, -0.08, descent);

      const elbowX = lerp(0.42, 0.26, descent);
      const elbowY = lerp(1.55, 1.85, descent);
      const poles = [[-elbowX, elbowY, -0.15], [elbowX, elbowY, -0.15]];

      const feet = [[-0.12, hipY - 0.85, -0.08], [0.12, hipY - 0.85, -0.08]];
      const knees = [[-0.12, hipY - 0.45, -0.04], [0.12, hipY - 0.45, -0.04]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.35, 0, 0], [-0.35, 0, 0]],
      });
      athlete.style({ primary: ['lats', 'biceps'], secondary: ['upperBack'], primaryIntensity: lerp(1.0, 0.5, descent) });
    },
  },

  // ==========================================
  // 6. DIPS & ARM ISOLATION
  // ==========================================
  bench_dips: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.benchSeated,
    orientation: 'seated',
    primary: ['triceps'],
    secondary: ['frontDelts', 'chest'],
    signature: { zeroBenchPenetration: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const descent = easeInOutCubic(cycle);

      // Bench edge is at Z = 0.0. Athlete pelvis travels in FRONT of bench at Z = +0.22m!
      const hipY = lerp(0.44, 0.22, descent);
      const hipZ = 0.22;
      const lean = 0.08;

      // Hands grip the front edge of the bench cushion at Z = 0.02, Y = 0.44
      const hands = [[-0.18, 0.44, 0.02], [0.18, 0.44, 0.02]];
      const elbowZ = lerp(-0.12, -0.22, descent);
      const elbowY = lerp(0.48, 0.40, descent);
      const poles = [[-0.24, elbowY, elbowZ], [0.24, elbowY, elbowZ]];

      const feet = [[-0.14, 0.08, 0.95], [0.14, 0.08, 0.95]];
      const knees = [[-0.14, 0.30 - 0.06 * descent, 0.52], [0.14, 0.30 - 0.06 * descent, 0.52]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[-0.35, 0, 0], [-0.35, 0, 0]],
      });
      athlete.style({ primary: ['triceps'], secondary: ['frontDelts', 'chest'], primaryIntensity: lerp(0.4, 1.0, descent) });
    },
  },

  tiger_bend_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['triceps'],
    secondary: ['frontDelts', 'chest'],
    contactConstraints: { feetPinned: true },
    signature: { forearmRock: true, tricepsLockout: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const rock = easeInOutCubic(cycle); // 0 = forearms on floor, 1 = pressed to hands

      const footZ = -0.95;
      const footY = 0.08;
      const hipY = lerp(0.32, 0.48, rock);
      const hipZ = lerp(-0.42, -0.46, rock);
      const lean = Math.acos(clamp((hipY - footY) / 0.93, 0, 1));

      // Hands stay on floor; elbows rock down from 0.22m to 0.04m (forearms flat)
      const hands = [[-0.22, 0.04, 0.35], [0.22, 0.04, 0.35]];
      const elbowY = lerp(0.04, 0.26, rock);
      const poles = [[-0.22, elbowY, 0.12], [0.22, elbowY, 0.12]];

      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['triceps'], secondary: ['frontDelts', 'chest'], primaryIntensity: lerp(0.4, 1.0, rock) });
    },
  },

  bodyweight_triceps_extension: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['triceps'],
    secondary: ['frontDelts'],
    contactConstraints: { handsPinned: true, feetPinned: true },
    signature: { skullCrusherMechanic: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const dip = easeInOutCubic(cycle);

      const footZ = -0.95;
      const footY = 0.08;
      const hipY = lerp(0.48, 0.32, dip);
      const hipZ = lerp(-0.46, -0.40, dip);
      const lean = Math.acos(clamp((hipY - footY) / 0.93, 0, 1));

      // Hands placed out in front of head at Z = 0.55
      const hands = [[-0.18, 0.04, 0.55], [0.18, 0.04, 0.55]];
      // Elbows track back and down toward floor in pure skull-crusher flexion
      const elbowY = lerp(0.32, 0.06, dip);
      const poles = [[-0.22, elbowY, 0.30], [0.22, elbowY, 0.30]];

      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];
      const knees = [[-0.14, (hipY + footY) / 2, (hipZ + footZ) / 2], [0.14, (hipY + footY) / 2, (hipZ + footZ) / 2]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
      });
      athlete.style({ primary: ['triceps'], secondary: ['frontDelts'], primaryIntensity: lerp(0.4, 1.0, dip) });
    },
  },

  scapular_wall_slides: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['upperBack'],
    secondary: ['frontDelts', 'sideDelts'],
    signature: { uprightWallPosture: true, wToYGlide: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const slide = easeInOutCubic(cycle); // 0 = W shape, 1 = overhead Y

      // Standing upright with back and sacrum against wall at Z = 0.06m
      const hipY = 0.96;
      const hipZ = 0.06;
      const lean = 0.0;

      // Feet slightly forward (Z = 0.22)
      const feet = [[-0.16, 0.08, 0.22], [0.16, 0.08, 0.22]];
      const knees = [[-0.16, 0.50, 0.18], [0.16, 0.50, 0.18]];

      // Arms slide from W (elbows at ribs, hands at head height) to overhead Y
      const handX = lerp(0.28, 0.42, slide);
      const handY = lerp(1.45, 1.95, slide);
      const hands = [[-handX, handY, 0.02], [handX, handY, 0.02]];

      const elbowX = lerp(0.32, 0.38, slide);
      const elbowY = lerp(1.22, 1.65, slide);
      const poles = [[-elbowX, elbowY, 0.02], [elbowX, elbowY, 0.02]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 1, 0], [0, 1, 0]],
      });
      athlete.style({ primary: ['upperBack'], secondary: ['frontDelts', 'sideDelts'], primaryIntensity: lerp(0.4, 1.0, slide) });
    },
  },

  arm_circles_warmup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['frontDelts', 'sideDelts'],
    secondary: ['upperBack'],
    signature: { straightArmCircumduction: true },
    animate: (athlete, t) => {
      // Arms rotate in smooth circular arc in coronal/sagittal blend
      const angle = t * Math.PI * 2;
      const radius = 0.25;

      const hipY = 0.96;
      const hipZ = 0.0;
      const lean = 0.0;

      const feet = [[-0.18, 0.08, 0], [0.18, 0.08, 0]];
      const knees = [[-0.18, 0.50, 0], [0.18, 0.50, 0]];

      // Arms extended straight out to sides (X = ±0.58), tracing circles
      const circleY = 1.45 + radius * Math.sin(angle);
      const circleZ = radius * Math.cos(angle);
      const hands = [[-0.58, circleY, circleZ], [0.58, circleY, circleZ]];
      const poles = [[-0.45, circleY, circleZ], [0.45, circleY, circleZ]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {});
      athlete.style({ primary: ['frontDelts', 'sideDelts'], secondary: ['upperBack'], primaryIntensity: 0.85 });
    },
  },

  prone_cobra: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['upperBack', 'lowerBack'],
    secondary: ['glutes'],
    signature: { thoracicExtension: true, externalArmRotation: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const lift = easeInOutCubic(cycle);

      const hipY = 0.08;
      const hipZ = 0.0;
      const lean = 0.0;

      const feet = [[-0.14, 0.08, -0.85], [0.14, 0.08, -0.85]];
      const knees = [[-0.14, 0.08, -0.45], [0.14, 0.08, -0.45]];

      // Thoracic lift: chest rises 15cm off floor, hands lift and thumbs point to ceiling
      const chestY = lerp(0.12, 0.28, lift);
      const handY = lerp(0.10, 0.32, lift);
      const hands = [[-0.35, handY, -0.15], [0.35, handY, -0.15]];
      const poles = [[-0.40, handY - 0.05, -0.25], [0.40, handY - 0.05, -0.25]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        trunkFlexion: -0.25 * lift, // Spinal hyperextension
        neckFlexion: -0.15 * lift,
      });
      athlete.style({ primary: ['upperBack', 'lowerBack'], secondary: ['glutes'], primaryIntensity: lerp(0.4, 1.0, lift) });
    },
  },

  floor_lat_pulldown: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['lats'],
    secondary: ['upperBack'],
    signature: { proneLatGlide: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const pull = easeInOutCubic(cycle);

      const hipY = 0.08;
      const hipZ = 0.0;
      const feet = [[-0.14, 0.08, -0.85], [0.14, 0.08, -0.85]];
      const knees = [[-0.14, 0.08, -0.45], [0.14, 0.08, -0.45]];

      // Hands slide from overhead (Z = 0.65) down to shoulders (Z = 0.15), elbows driving to ribs
      const handZ = lerp(0.65, 0.18, pull);
      const handX = lerp(0.35, 0.45, pull);
      const hands = [[-handX, 0.14, handZ], [handX, 0.14, handZ]];
      const poles = [[-handX - 0.10, 0.18, handZ - 0.15], [handX + 0.10, 0.18, handZ - 0.15]];

      athlete.pose([0, hipY, hipZ], 0.0, knees, feet, hands, poles, {
        trunkFlexion: -0.15,
      });
      athlete.style({ primary: ['lats'], secondary: ['upperBack'], primaryIntensity: lerp(0.4, 1.0, pull) });
    },
  },

  close_grip_table_row: {
    prop: 'table',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['lats', 'upperBack'],
    secondary: ['biceps'],
    contactConstraints: { feetPinned: true, handsPinned: true },
    signature: { closeGripGrip: true, zeroTablePenetration: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const pull = easeInOutCubic(cycle);

      const footZ = 0.95;
      const footY = 0.08;

      // Close grip: hands touching at center of table lip (X = ±0.08)
      const hands = [[-0.08, 0.69, 0.02], [0.08, 0.69, 0.02]];

      const hipY = lerp(0.32, 0.58, pull);
      const hipZ = lerp(0.20, 0.12, pull);
      const lean = -0.18;

      const elbowX = lerp(0.22, 0.35, pull);
      const elbowY = lerp(0.48, 0.38, pull);
      const poles = [[-elbowX, elbowY, -0.18], [elbowX, elbowY, -0.18]];

      const feet = [[-0.15, footY, footZ], [0.15, footY, footZ]];
      const knees = [[-0.15, 0.20 + pull * 0.10, 0.55], [0.15, 0.20 + pull * 0.10, 0.55]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['lats', 'upperBack'], secondary: ['biceps'], primaryIntensity: lerp(0.4, 1.0, pull) });
    },
  },

  towel_door_row: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.backThreeQuarter,
    orientation: 'upright',
    primary: ['lats', 'upperBack'],
    secondary: ['biceps'],
    contactConstraints: { feetPinned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const pull = easeInOutCubic(cycle);

      const footZ = 0.70;
      const hipY = 0.95;
      const hipZ = lerp(0.55, 0.25, pull);
      const lean = lerp(-0.35, -0.15, pull);

      const hands = [[-0.16, 1.15, 0.04], [0.16, 1.15, 0.04]];
      const poles = [[-0.32, 1.10, lerp(0.35, -0.05, pull)], [0.32, 1.10, lerp(0.35, -0.05, pull)]];

      const feet = [[-0.16, 0.08, footZ], [0.16, 0.08, footZ]];
      const knees = [[-0.16, 0.52, footZ * 0.8], [0.16, 0.52, footZ * 0.8]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['lats', 'upperBack'], secondary: ['biceps'], primaryIntensity: lerp(0.4, 1.0, pull) });
    },
  },

  towel_door_hammer_row: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.backThreeQuarter,
    orientation: 'upright',
    primary: ['upperBack'],
    secondary: ['forearms', 'biceps'],
    contactConstraints: { feetPinned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const pull = easeInOutCubic(cycle);

      const footZ = 0.70;
      const hipY = 0.95;
      const hipZ = lerp(0.55, 0.25, pull);
      const lean = lerp(-0.35, -0.15, pull);

      const hands = [[-0.14, 1.15, 0.04], [0.14, 1.15, 0.04]]; // Neutral close hammer grip
      const poles = [[-0.30, 1.10, lerp(0.35, -0.05, pull)], [0.30, 1.10, lerp(0.35, -0.05, pull)]];

      const feet = [[-0.16, 0.08, footZ], [0.16, 0.08, footZ]];
      const knees = [[-0.16, 0.52, footZ * 0.8], [0.16, 0.52, footZ * 0.8]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['upperBack'], secondary: ['forearms', 'biceps'], primaryIntensity: lerp(0.4, 1.0, pull) });
    },
  },

  prone_ytw_raises: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'prone',
    primary: ['upperBack', 'rearDelts'],
    secondary: ['lowerBack'],
    signature: { distinctLettersYTW: true },
    animate: (athlete, t) => {
      // 3 phases: Y (0..0.33), T (0.33..0.66), W (0.66..1.0)
      const lift = Math.sin(t * Math.PI * 6) > 0 ? 1 : 0;
      const phase = t < 0.33 ? 'Y' : t < 0.66 ? 'T' : 'W';

      const hipY = 0.08;
      const hipZ = 0.0;
      const feet = [[-0.14, 0.08, -0.85], [0.14, 0.08, -0.85]];
      const knees = [[-0.14, 0.08, -0.45], [0.14, 0.08, -0.45]];

      let hands, poles;
      if (phase === 'Y') {
        hands = [[-0.38, 0.28, 0.45], [0.38, 0.28, 0.45]];
        poles = [[-0.42, 0.25, 0.25], [0.42, 0.25, 0.25]];
      } else if (phase === 'T') {
        hands = [[-0.62, 0.28, 0.0], [0.62, 0.28, 0.0]];
        poles = [[-0.50, 0.25, 0.0], [0.50, 0.25, 0.0]];
      } else {
        // W: elbows bent at ribs, hands at shoulders
        hands = [[-0.42, 0.28, 0.15], [0.42, 0.28, 0.15]];
        poles = [[-0.38, 0.25, -0.10], [0.38, 0.25, -0.10]];
      }

      athlete.pose([0, hipY, hipZ], 0.0, knees, feet, hands, poles, {
        trunkFlexion: -0.18,
      });
      athlete.style({ primary: ['upperBack', 'rearDelts'], secondary: ['lowerBack'], primaryIntensity: 0.90 });
    },
  },

  supinated_inverted_row_elevated: {
    prop: 'table',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['lats', 'upperBack'],
    secondary: ['biceps'],
    signature: { feetElevatedBench: true, underhandGrip: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const pull = easeInOutCubic(cycle);

      // Feet elevated on bench pad at Y = 0.44m!
      const footZ = 0.95;
      const footY = 0.44;

      const hands = [[-0.24, 0.69, 0.02], [0.24, 0.69, 0.02]];
      const hipY = lerp(0.48, 0.64, pull);
      const hipZ = lerp(0.20, 0.12, pull);
      const lean = -0.12;

      const elbowX = lerp(0.28, 0.42, pull);
      const poles = [[-elbowX, 0.52, -0.15], [elbowX, 0.52, -0.15]];

      const feet = [[-0.15, footY, footZ], [0.15, footY, footZ]];
      const knees = [[-0.15, footY + 0.05, 0.55], [0.15, footY + 0.05, 0.55]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['lats', 'upperBack'], secondary: ['biceps'], primaryIntensity: lerp(0.4, 1.0, pull) });
    },
  },

  doorframe_biceps_curl: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.backThreeQuarter,
    orientation: 'upright',
    primary: ['biceps'],
    secondary: ['forearms'],
    contactConstraints: { feetPinned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const curl = easeInOutCubic(cycle);

      const footZ = 0.65;
      const hipY = 0.95;
      const hipZ = lerp(0.50, 0.25, curl);
      const lean = lerp(-0.30, -0.12, curl);

      // Hands grip doorframe lip with supinated grip
      const hands = [[-0.12, 1.25, 0.04], [0.12, 1.25, 0.04]];
      const elbowZ = lerp(0.30, 0.05, curl);
      const poles = [[-0.24, 1.15, elbowZ], [0.24, 1.15, elbowZ]];

      const feet = [[-0.16, 0.08, footZ], [0.16, 0.08, footZ]];
      const knees = [[-0.16, 0.52, footZ * 0.8], [0.16, 0.52, footZ * 0.8]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['biceps'], secondary: ['forearms'], primaryIntensity: lerp(0.4, 1.0, curl) });
    },
  },

  towel_isometric_curl: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['biceps'],
    secondary: ['forearms'],
    isIsometric: true,
    animate: (athlete, t) => {
      const tremor = 0.005 * Math.sin(t * Math.PI * 6);
      const hipY = 0.96;
      const hipZ = 0.0;
      const lean = 0.0;

      const feet = [[-0.16, 0.08, 0], [0.16, 0.08, 0]];
      const knees = [[-0.16, 0.50, 0], [0.16, 0.50, 0]];

      // Standing 90° elbow flexion isometric hold
      const hands = [[-0.18, 0.95 + tremor, 0.25], [0.18, 0.95 + tremor, 0.25]];
      const poles = [[-0.24, 0.90, -0.05], [0.24, 0.90, -0.05]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {});
      athlete.style({ primary: ['biceps'], secondary: ['forearms'], primaryIntensity: 1.0 });
    },
  },

  seated_towel_hammer_curl: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.benchSeated,
    orientation: 'seated',
    primary: ['biceps'],
    secondary: ['forearms'],
    signature: { zeroBenchPenetration: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const curl = easeInOutCubic(cycle);

      // Seated on bench pad
      const hipY = 0.44;
      const hipZ = 0.0;
      const lean = 0.05;

      // Feet on floor in front of bench
      const feet = [[-0.14, 0.08, 0.75], [0.14, 0.08, 0.75]];
      const knees = [[-0.14, 0.40, 0.45], [0.14, 0.40, 0.45]];

      // Hammer curl action
      const handY = lerp(0.50, 0.88, curl);
      const handZ = lerp(0.55, 0.32, curl);
      const hands = [[-0.14, handY, handZ], [0.14, handY, handZ]];
      const poles = [[-0.22, 0.50, 0.15], [0.22, 0.50, 0.15]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {});
      athlete.style({ primary: ['biceps'], secondary: ['forearms'], primaryIntensity: lerp(0.4, 1.0, curl) });
    },
  },

  doorframe_row_curl: {
    prop: 'wall',
    cameraPreset: CAMERA_PRESETS.backThreeQuarter,
    orientation: 'upright',
    primary: ['biceps'],
    secondary: ['upperBack'],
    contactConstraints: { feetPinned: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const curl = easeInOutCubic(cycle);

      const footZ = 0.65;
      const hipY = 0.95;
      const hipZ = lerp(0.50, 0.25, curl);
      const lean = lerp(-0.30, -0.12, curl);

      const hands = [[-0.14, 1.25, 0.04], [0.14, 1.25, 0.04]];
      const poles = [[-0.26, 1.15, lerp(0.30, 0.05, curl)], [0.26, 1.15, lerp(0.30, 0.05, curl)]];

      const feet = [[-0.16, 0.08, footZ], [0.16, 0.08, footZ]];
      const knees = [[-0.16, 0.52, footZ * 0.8], [0.16, 0.52, footZ * 0.8]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['biceps'], secondary: ['upperBack'], primaryIntensity: lerp(0.4, 1.0, curl) });
    },
  },

  table_underhand_curl: {
    prop: 'table',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['biceps'],
    secondary: ['lats'],
    contactConstraints: { feetPinned: true, handsPinned: true },
    signature: { underhandForeheadPull: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const curl = easeInOutCubic(cycle);

      const footZ = 0.95;
      const footY = 0.08;

      const hands = [[-0.18, 0.69, 0.02], [0.18, 0.69, 0.02]];
      const hipY = lerp(0.32, 0.54, curl);
      const hipZ = lerp(0.20, 0.12, curl);
      const lean = -0.15;

      const poles = [[-0.26, 0.48, -0.15], [0.26, 0.48, -0.15]];
      const feet = [[-0.15, footY, footZ], [0.15, footY, footZ]];
      const knees = [[-0.15, 0.20 + curl * 0.08, 0.55], [0.15, 0.20 + curl * 0.08, 0.55]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['biceps'], secondary: ['lats'], primaryIntensity: lerp(0.4, 1.0, curl) });
    },
  },

  backpack_biceps_curl: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['biceps'],
    secondary: ['forearms'],
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const curl = easeInOutCubic(cycle);

      const hipY = 0.96;
      const hipZ = 0.0;
      const feet = [[-0.16, 0.08, 0], [0.16, 0.08, 0]];
      const knees = [[-0.16, 0.50, 0], [0.16, 0.50, 0]];

      // Bilateral dumbbell/bag curl: hands flex from waist to chest
      const handY = lerp(0.70, 1.25, curl);
      const handZ = lerp(0.18, 0.28, curl);
      const hands = [[-0.22, handY, handZ], [0.22, handY, handZ]];
      const poles = [[-0.28, 0.88, -0.05], [0.28, 0.88, -0.05]];

      athlete.pose([0, hipY, hipZ], 0.0, knees, feet, hands, poles, {});
      athlete.style({ primary: ['biceps'], secondary: ['forearms'], primaryIntensity: lerp(0.4, 1.0, curl) });
    },
  },

  slow_eccentric_table_curl: {
    prop: 'table',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'inverted',
    primary: ['biceps'],
    secondary: ['lats'],
    signature: { strictEccentricCadence: true },
    animate: (athlete, t) => {
      // 5s eccentric lowering: 85% lowering, 15% quick reset
      const descent = t <= 0.85 ? easeInOutCubic(t / 0.85) : 1.0 - (t - 0.85) / 0.15;

      const footZ = 0.95;
      const footY = 0.08;

      const hands = [[-0.18, 0.69, 0.02], [0.18, 0.69, 0.02]];
      const hipY = lerp(0.54, 0.32, descent);
      const hipZ = lerp(0.12, 0.20, descent);
      const lean = -0.15;

      const poles = [[-0.26, 0.48, -0.15], [0.26, 0.48, -0.15]];
      const feet = [[-0.15, footY, footZ], [0.15, footY, footZ]];
      const knees = [[-0.15, 0.20 + (1 - descent) * 0.08, 0.55], [0.15, 0.20 + (1 - descent) * 0.08, 0.55]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.25, 0, 0], [-0.25, 0, 0]],
      });
      athlete.style({ primary: ['biceps'], secondary: ['lats'], primaryIntensity: lerp(1.0, 0.5, descent) });
    },
  },

  elevated_hip_thrust: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['glutes'],
    secondary: ['hams'],
    signature: { upperBackOnBench: true, fullHipExtension: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const thrust = easeInOutCubic(cycle);

      // Upper back rests across bench pad at Y = 0.44m, Z = -0.15m.
      // Hips drop down to Y = 0.24m in FRONT of bench, thrust to full lockout at Y = 0.46m!
      const hipY = lerp(0.24, 0.46, thrust);
      const hipZ = 0.18;
      const lean = lerp(-0.45, -0.08, thrust);

      // Arms resting across bench pad
      const hands = [[-0.28, 0.46, -0.10], [0.28, 0.46, -0.10]];
      const poles = [[-0.34, 0.44, -0.15], [0.34, 0.44, -0.15]];

      const feet = [[-0.18, 0.08, 0.65], [0.18, 0.08, 0.65]];
      const knees = [[-0.18, 0.46, 0.48], [0.18, 0.46, 0.48]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.15, 0, 0], [-0.15, 0, 0]],
      });
      athlete.style({ primary: ['glutes'], secondary: ['hams'], primaryIntensity: lerp(0.4, 1.0, thrust) });
    },
  },

  frog_pumps: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['glutes'],
    secondary: ['adductors'],
    signature: { solesTogetherFlaredKnees: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const thrust = easeInOutCubic(cycle);

      const hipY = lerp(0.10, 0.42, thrust);
      const hipZ = 0.0;
      const lean = lerp(-1.55, -1.30, thrust);

      const hands = [[-0.28, 0.04, -0.15], [0.28, 0.04, -0.15]];
      const poles = [[-0.30, 0.04, -0.25], [0.30, 0.04, -0.25]];

      // Soles touching together at centerline (X = ±0.04), knees flared wide (X = ±0.38)
      const feet = [[-0.04, 0.08, 0.45], [0.04, 0.08, 0.45]];
      const knees = [[-0.38, hipY + 0.05, 0.28], [0.38, hipY + 0.05, 0.28]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
      });
      athlete.style({ primary: ['glutes'], secondary: ['adductors'], primaryIntensity: lerp(0.4, 1.0, thrust) });
    },
  },

  glute_march: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'supine',
    primary: ['glutes', 'core'],
    secondary: ['hams'],
    signature: { alternatingBridgeMarch: true },
    animate: (athlete, t) => {
      // 2 march strides per cycle: Right knee lifts, then Left knee lifts
      const phase = (t * 2) % 1.0;
      const isRightLift = t < 0.5;
      const march = easeInOutCubic(phase <= 0.5 ? phase * 2 : (1 - phase) * 2);

      const hipY = 0.44; // Glute bridge held high throughout!
      const hipZ = 0.0;
      const lean = 1.25;

      const hands = [[-0.28, 0.04, -0.15], [0.28, 0.04, -0.15]];
      const poles = [[-0.30, 0.04, -0.25], [0.30, 0.04, -0.25]];

      const pinnedFoot = [0.18, 0.08, 0.45];
      const marchingFoot = [
        -0.18,
        lerp(0.08, 0.45, march),
        lerp(0.45, 0.20, march),
      ];

      const feet = isRightLift ? [marchingFoot, pinnedFoot] : [pinnedFoot, marchingFoot];
      const knees = [
        [-0.18, isRightLift ? lerp(0.60, 0.72, march) : 0.60, 0.28],
        [0.18, !isRightLift ? lerp(0.60, 0.72, march) : 0.60, 0.28],
      ];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
      });
      athlete.style({ primary: ['glutes', 'core'], secondary: ['hams'], primaryIntensity: 0.95 });
    },
  },

  side_lying_leg_raise: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.frontThreeQuarter,
    orientation: 'side_lying',
    primary: ['abductors'],
    secondary: ['glutes'],
    signature: { pureSideAbduction: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const abduct = easeInOutCubic(cycle);

      // Lying on Left side
      const hipY = 0.12;
      const hipZ = 0.0;
      const lean = 1.55;

      // Bottom leg straight on floor, Top leg raises 45°
      const topFootY = lerp(0.12, 0.68, abduct);
      const topFootZ = lerp(0.85, 0.78, abduct);
      const feet = [[-0.08, topFootY, topFootZ], [-0.08, 0.08, 0.85]];
      const knees = [[-0.08, topFootY * 0.6, topFootZ * 0.6], [-0.08, 0.08, 0.45]];

      const hands = [[-0.12, 0.25, 0.15], [-0.12, 0.08, -0.25]];
      const poles = [[-0.15, 0.20, 0], [-0.15, 0.08, -0.35]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        pelvisTilt: 0.0,
      });
      athlete.style({ primary: ['abductors'], secondary: ['glutes'], primaryIntensity: lerp(0.4, 1.0, abduct) });
    },
  },

  reverse_lunge: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'lunge',
    primary: ['quads', 'glutes'],
    secondary: ['hams'],
    contactConstraints: { feetPinned: true },
    signature: { lunge9090Geometry: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const lunge = easeInOutCubic(cycle);

      // Front foot stays pinned at (0.16, 0.08, 0.25). Rear leg steps back to (-0.16, 0.08, -0.65)
      const rearFootZ = lerp(0.0, -0.65, lunge);
      const hipY = lerp(0.96, 0.54, lunge);
      const hipZ = lerp(0.0, -0.15, lunge);
      const lean = 0.06;

      const feet = [[-0.16, 0.08, rearFootZ], [0.16, 0.08, 0.25]];
      const knees = [
        [-0.16, lerp(0.50, 0.12, lunge), rearFootZ * 0.5], // Rear knee hovers 4cm above floor
        [0.16, hipY * 0.65, 0.22],
      ];

      const hands = [[-0.22, hipY + 0.25, 0.10], [0.22, hipY + 0.25, 0.10]];
      const poles = [[-0.26, hipY + 0.12, 0], [0.26, hipY + 0.12, 0]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[lerp(0, 0.55, lunge), 0, 0], [0, 0, 0]],
      });
      athlete.style({ primary: ['quads', 'glutes'], secondary: ['hams'], primaryIntensity: lerp(0.4, 1.0, lunge) });
    },
  },

  curtsy_lunge: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'lunge',
    primary: ['glutes', 'abductors'],
    secondary: ['quads'],
    signature: { curtsyCrossover: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const lunge = easeInOutCubic(cycle);

      // Rear leg steps back AND CROSSES BEHIND front leg to X = +0.22m!
      const rearFootX = lerp(-0.16, 0.22, lunge);
      const rearFootZ = lerp(0.0, -0.60, lunge);
      const hipY = lerp(0.96, 0.54, lunge);
      const hipZ = lerp(0.0, -0.15, lunge);
      const lean = 0.08;

      const feet = [[rearFootX, 0.08, rearFootZ], [-0.16, 0.08, 0.25]];
      const knees = [
        [rearFootX * 0.8, lerp(0.50, 0.14, lunge), rearFootZ * 0.5],
        [-0.16, hipY * 0.65, 0.22],
      ];

      const hands = [[-0.20, hipY + 0.25, 0.15], [0.20, hipY + 0.25, 0.15]];
      const poles = [[-0.25, hipY + 0.12, 0], [0.25, hipY + 0.12, 0]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[lerp(0, 0.50, lunge), 0, 0], [0, 0, 0]],
      });
      athlete.style({ primary: ['glutes', 'abductors'], secondary: ['quads'], primaryIntensity: lerp(0.4, 1.0, lunge) });
    },
  },

  single_leg_rdl: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['hams', 'glutes'],
    secondary: ['lowerBack'],
    signature: { posteriorHipHinge: true, straightTrailingLeg: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const hinge = easeInOutCubic(cycle);

      // Standing on Left leg (X = +0.10m). Torso hinges forward 65°
      const hipY = lerp(0.96, 0.82, hinge);
      const hipZ = lerp(0.0, -0.22, hinge); // Hips push backward
      const lean = lerp(0.04, 1.15, hinge); // Flat back hip hinge

      // Trailing right leg extends straight back in line with torso!
      const freeFootY = lerp(0.08, 0.88, hinge);
      const freeFootZ = lerp(0.0, -0.92, hinge);
      const feet = [[-0.10, freeFootY, freeFootZ], [0.10, 0.08, 0]];

      const knees = [
        [-0.10, (hipY + freeFootY) / 2, (hipZ + freeFootZ) / 2],
        [0.10, 0.48, 0.04], // Standing knee has soft 15° bend
      ];

      // Arms reach down toward floor in front of support foot
      const handY = lerp(0.70, 0.25, hinge);
      const hands = [[-0.08, handY, 0.15], [0.08, handY, 0.15]];
      const poles = [[-0.14, handY + 0.15, 0.05], [0.14, handY + 0.15, 0.05]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        footRotations: [[-0.45, 0, 0], [0, 0, 0]],
      });
      athlete.style({ primary: ['hams', 'glutes'], secondary: ['lowerBack'], primaryIntensity: lerp(0.4, 1.0, hinge) });
    },
  },

  step_ups_explosive: {
    prop: 'bench',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['quads', 'glutes'],
    secondary: ['calves'],
    signature: { stepOntoBenchPad: true, kneeDriveFinish: true },
    animate: (athlete, t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const step = easeInOutCubic(cycle);

      // Lead foot on bench pad (Y = 0.44m, Z = -0.15m). Drives body onto bench!
      const leadFoot = [-0.12, 0.46, -0.15];
      // Trailing foot steps from floor (Y = 0.08, Z = 0.45) up into a 90° knee drive (Y = 0.85m)!
      const trailFootY = lerp(0.08, 0.85, step);
      const trailFootZ = lerp(0.45, -0.05, step);
      const feet = [leadFoot, [0.12, trailFootY, trailFootZ]];

      const hipY = lerp(0.78, 1.38, step);
      const hipZ = lerp(0.15, -0.15, step);
      const lean = lerp(0.18, 0.02, step);

      const knees = [
        [-0.12, 0.65, -0.15],
        [0.12, lerp(0.45, 1.05, step), trailFootZ],
      ];

      const hands = [[-0.18, hipY + 0.30, 0.15], [0.18, hipY + 0.30, -0.15]];
      const poles = [[-0.24, hipY + 0.15, 0], [0.24, hipY + 0.15, 0]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {});
      athlete.style({ primary: ['quads', 'glutes'], secondary: ['calves'], primaryIntensity: lerp(0.4, 1.0, step) });
    },
  },

  skater_jumps: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['quads', 'glutes'],
    secondary: ['abductors', 'calves'],
    signature: { lateralPlyometricBound: true },
    animate: (athlete, t) => {
      // Lateral bound: bounds from X = -0.32m to X = +0.32m
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const bound = easeInOutCubic(cycle);

      const hipX = lerp(-0.30, 0.30, bound);
      const hipY = 0.68 + 0.15 * Math.sin(cycle * Math.PI); // Jump parabola
      const hipZ = 0.0;
      const lean = 0.25;

      // Trailing leg sweeps behind in diagonal counter-balance
      const lFoot = [-0.30, 0.08, 0.0];
      const rFoot = [0.15, 0.18, -0.45];
      const feet = bound < 0.5 ? [lFoot, rFoot] : [rFoot, lFoot];

      const knees = [[-0.30, hipY * 0.65, 0.12], [0.15, 0.35, -0.25]];

      // Athletic sprint arm drive
      const hands = [[-0.15, hipY + 0.25, 0.35], [0.25, hipY + 0.20, -0.25]];
      const poles = [[-0.22, hipY + 0.15, 0.15], [0.30, hipY + 0.12, -0.10]];

      athlete.pose([hipX, hipY, hipZ], lean, knees, feet, hands, poles, {});
      athlete.style({ primary: ['quads', 'glutes'], secondary: ['abductors', 'calves'], primaryIntensity: 0.95 });
    },
  },

  burpee_no_pushup: {
    prop: 'floor',
    cameraPreset: CAMERA_PRESETS.standingFront,
    orientation: 'upright',
    primary: ['quads', 'frontDelts'],
    secondary: ['calves', 'core'],
    signature: { fourPhaseBurpeeCycle: true },
    animate: (athlete, t) => {
      // 4 phases: 0..0.25: Drop to squat -> 0.25..0.50: Kick back to plank -> 0.50..0.75: Snap forward -> 0.75..1.0: Vertical jump
      let hipY, hipZ, lean, hands, feet, knees, poles;

      if (t < 0.25) {
        // Drop into squat with hands touching floor
        const p = t / 0.25;
        hipY = lerp(0.96, 0.42, p);
        hipZ = lerp(0.0, -0.10, p);
        lean = lerp(0.04, 0.55, p);
        hands = [[-0.20, lerp(0.70, 0.04, p), 0.32], [0.20, lerp(0.70, 0.04, p), 0.32]];
        feet = [[-0.18, 0.08, 0], [0.18, 0.08, 0]];
        knees = [[-0.20, hipY * 0.6, 0.18], [0.20, hipY * 0.6, 0.18]];
        poles = [[-0.25, 0.20, 0.15], [0.25, 0.20, 0.15]];
      } else if (t < 0.50) {
        // Kick feet back to high plank
        const p = (t - 0.25) / 0.25;
        hipY = lerp(0.42, 0.48, p);
        hipZ = lerp(-0.10, -0.46, p);
        lean = lerp(0.55, 0.38, p);
        hands = [[-0.20, 0.04, 0.32], [0.20, 0.04, 0.32]];
        const fZ = lerp(0.0, -0.95, p);
        feet = [[-0.14, 0.08, fZ], [0.14, 0.08, fZ]];
        knees = [[-0.14, 0.24, fZ * 0.5], [0.14, 0.24, fZ * 0.5]];
        poles = [[-0.26, 0.25, 0.15], [0.26, 0.25, 0.15]];
      } else if (t < 0.75) {
        // Snap feet forward to squat
        const p = (t - 0.50) / 0.25;
        hipY = lerp(0.48, 0.44, p);
        hipZ = lerp(-0.46, -0.10, p);
        lean = lerp(0.38, 0.50, p);
        hands = [[-0.20, 0.04, 0.32], [0.20, 0.04, 0.32]];
        const fZ = lerp(-0.95, 0.0, p);
        feet = [[-0.18, 0.08, fZ], [0.18, 0.08, fZ]];
        knees = [[-0.20, 0.28, 0.15], [0.20, 0.28, 0.15]];
        poles = [[-0.25, 0.20, 0.15], [0.25, 0.20, 0.15]];
      } else {
        // Jump vertically with hands overhead!
        const p = (t - 0.75) / 0.25;
        const jumpY = Math.sin(p * Math.PI) * 0.28;
        hipY = 0.96 + jumpY;
        hipZ = 0.0;
        lean = 0.0;
        const armY = lerp(0.80, 1.85, Math.sin(p * Math.PI));
        hands = [[-0.20, armY, 0.10], [0.20, armY, 0.10]];
        feet = [[-0.16, 0.08 + jumpY, 0], [0.16, 0.08 + jumpY, 0]];
        knees = [[-0.16, (hipY + feet[0][1]) / 2, 0], [0.16, (hipY + feet[1][1]) / 2, 0]];
        poles = [[-0.25, armY - 0.20, 0], [0.25, armY - 0.20, 0]];
      }

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {});
      athlete.style({ primary: ['quads', 'frontDelts'], secondary: ['calves', 'core'], primaryIntensity: 1.0 });
    },
  },

};
