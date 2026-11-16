import {
  FLOOR_Y,
  STANDING_ANKLE_Y,
  interpolateKeyframes,
  degToRad,
  lerp,
  buildPoseFromAnchors,
} from './poseHelpers.js';

function createDoorLeanSpec({
  id,
  label,
  duration = 2.6,
  peakT = 0.5,
  primaryMuscles,
  secondaryMuscles,
  useTowel = false,
  keyframes,
}) {
  return {
    id,
    label,
    duration,
    peakT,
    faceDir: -1,
    expectedFootForward: [-1, 0],
    props: [{ type: 'doorframe', side: 'left', x: 76, width: 16 }],
    primaryMuscles,
    secondaryMuscles,
    groundContactParts: ['nearFoot', 'farFoot'],
    phases: [
      { name: 'START', t0: 0, t1: duration * 0.2 },
      { name: 'PULL', t0: duration * 0.2, t1: duration * 0.5 },
      { name: 'PEAK SQUEEZE', t0: duration * 0.5, t1: duration * 0.65 },
      { name: 'LOWER', t0: duration * 0.65, t1: duration },
    ],
    keyframes,
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      const hip = [v.hipX, v.hipY];
      const trunkRad = degToRad(v.trunkDeg);
      const wristNear = [v.wristX, v.wristY];
      const wristFar = [v.wristX + 2, v.wristY - 3];
      const pose = buildPoseFromAnchors({
        hip,
        trunkAngleRad: trunkRad,
        neckAngleRad: trunkRad + degToRad(-6),
        headAngleRad: trunkRad + degToRad(-12),
        faceDir: -1,
        nearArmTarget: wristNear,
        farArmTarget: wristFar,
        armBendSign: 1,
        nearHandAngleRad: degToRad(180),
        farHandAngleRad: degToRad(175),
        nearAnkleTarget: [v.footX, STANDING_ANKLE_Y],
        farAnkleTarget: [v.footX + 10, STANDING_ANKLE_Y - 1],
        legBendSign: -1,
        nearFootAngleRad: Math.PI,
        farFootAngleRad: Math.PI,
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
        propLinks: useTowel
          ? [
              { from: [92, v.wristY], to: [v.wristX, v.wristY], kind: 'towel', width: 4.5 },
            ]
          : null,
      });
      return pose;
    },
  };
}

function createUnderTableSpec({
  id,
  label,
  duration = 2.8,
  peakT = 0.5,
  primaryMuscles,
  secondaryMuscles,
  elevatedFeet = false,
  keyframes,
}) {
  return {
    id,
    label,
    duration,
    peakT,
    faceDir: -1,
    expectedFootForward: [1, 0],
    props: elevatedFeet
      ? [
          { type: 'table', x: 56, width: 250, height: 112 },
          { type: 'bench', x: 220, width: 54, height: 42 },
        ]
      : [{ type: 'table', x: 58, width: 238, height: 100 }],
    primaryMuscles,
    secondaryMuscles,
    groundContactParts: elevatedFeet ? [] : ['nearFoot', 'farFoot'],
    allowsGroundSlide: elevatedFeet ? [] : ['nearFoot', 'farFoot'],
    propSupportContacts: elevatedFeet
      ? [{ part: 'nearFoot', propLabel: 'bench_top', maxGap: 14 }]
      : undefined,
    phases: [
      { name: 'HANG', t0: 0, t1: duration * 0.2 },
      { name: 'PULL UP', t0: duration * 0.2, t1: duration * 0.5 },
      { name: 'HOLD', t0: duration * 0.5, t1: duration * 0.66 },
      { name: 'LOWER', t0: duration * 0.66, t1: duration },
    ],
    keyframes,
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      const hip = [v.hipX, v.hipY];
      const trunkRad = degToRad(v.trunkDeg); // ~ -155..-170 deg (body facing up, head left)
      const gripY = elevatedFeet ? 123 : 134;
      const footY = elevatedFeet ? 180 : STANDING_ANKLE_Y - 1;
      return buildPoseFromAnchors({
        hip,
        trunkAngleRad: trunkRad,
        neckAngleRad: trunkRad - degToRad(14),
        headAngleRad: trunkRad - degToRad(26),
        faceDir: 1,
        nearArmTarget: [v.gripX, gripY],
        farArmTarget: [v.gripX + 4, gripY],
        armBendSign: 1,
        nearHandAngleRad: degToRad(-95),
        farHandAngleRad: degToRad(-90),
        nearAnkleTarget: [v.footX, footY],
        farAnkleTarget: [v.footX + 7, footY],
        legBendSign: -1,
        nearFootAngleRad: degToRad(-28),
        farFootAngleRad: degToRad(-24),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  };
}

function createChinupSpec({ id, label, duration, peakT, keyframes }) {
  return {
    id,
    label,
    duration,
    peakT,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [{ type: 'doorframe', side: 'left', x: 76, width: 16, hasBar: true, barY: 32, barWidth: 122 }],
    primaryMuscles: ['biceps', 'back', 'lats'],
    secondaryMuscles: ['core'],
    groundContactParts: [],
    phases: [
      { name: 'START', t0: 0, t1: duration * 0.2 },
      { name: 'MOVE', t0: duration * 0.2, t1: duration * 0.7 },
      { name: 'FINISH', t0: duration * 0.7, t1: duration },
    ],
    keyframes,
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [164, v.hipY],
        trunkAngleRad: degToRad(v.trunkDeg),
        neckAngleRad: degToRad(-92),
        headAngleRad: degToRad(-90),
        faceDir: 1,
        nearArmTarget: [164, 38],
        farArmTarget: [170, 38],
        armBendSign: -1,
        nearHandAngleRad: degToRad(-90),
        farHandAngleRad: degToRad(-90),
        nearAnkleTarget: [v.ankleX, v.ankleY],
        farAnkleTarget: [v.ankleX + 5, v.ankleY - 2],
        legBendSign: 1,
        nearFootAngleRad: degToRad(24),
        farFootAngleRad: degToRad(26),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  };
}

export const PULL_AND_BICEPS_SPECS = {
  doorframe_row: createDoorLeanSpec({
    id: 'doorframe_row',
    label: 'Doorframe Calisthenic Row',
    primaryMuscles: ['back', 'lats'],
    secondaryMuscles: ['biceps', 'core'],
    keyframes: [
      { t: 0.0, values: { hipX: 138, hipY: 160, trunkDeg: -60, wristX: 102, wristY: 122, footX: 118 } },
      { t: 0.45, values: { hipX: 120, hipY: 155, trunkDeg: -80, wristX: 102, wristY: 120, footX: 118 } },
      { t: 0.6, values: { hipX: 120, hipY: 155, trunkDeg: -80, wristX: 102, wristY: 120, footX: 118 } },
      { t: 1.0, values: { hipX: 138, hipY: 160, trunkDeg: -60, wristX: 102, wristY: 122, footX: 118 } },
    ],
  }),

  doorframe_biceps_curl: createDoorLeanSpec({
    id: 'doorframe_biceps_curl',
    label: 'Bodyweight Doorframe Biceps Curl',
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['back'],
    keyframes: [
      { t: 0.0, values: { hipX: 132, hipY: 162, trunkDeg: -65, wristX: 98, wristY: 112, footX: 114 } },
      { t: 0.45, values: { hipX: 108, hipY: 156, trunkDeg: -88, wristX: 96, wristY: 108, footX: 114 } },
      { t: 0.62, values: { hipX: 108, hipY: 156, trunkDeg: -88, wristX: 96, wristY: 108, footX: 114 } },
      { t: 1.0, values: { hipX: 132, hipY: 162, trunkDeg: -65, wristX: 98, wristY: 112, footX: 114 } },
    ],
  }),

  doorframe_row_curl: createDoorLeanSpec({
    id: 'doorframe_row_curl',
    label: 'Doorframe Isometric Arm Flexion',
    duration: 2.4,
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['back', 'core'],
    keyframes: [
      { t: 0.0, values: { hipX: 124, hipY: 158, trunkDeg: -72, wristX: 98, wristY: 116, footX: 110 } },
      { t: 0.45, values: { hipX: 110, hipY: 155, trunkDeg: -86, wristX: 96, wristY: 112, footX: 110 } },
      { t: 0.68, values: { hipX: 110, hipY: 155, trunkDeg: -86, wristX: 96, wristY: 112, footX: 110 } },
      { t: 1.0, values: { hipX: 124, hipY: 158, trunkDeg: -72, wristX: 98, wristY: 116, footX: 110 } },
    ],
  }),

  towel_door_row: {
    id: 'towel_door_row',
    label: 'Towel-in-Door Horizontal Row',
    cameraView: 'side',
    duration: 2.8,
    peakT: 0.5,
    faceDir: -1,
    expectedFootForward: [-1, 0],
    props: [
      { type: 'floor', x: 24, width: 312 },
      { type: 'doorframe', side: 'left', x: 76, width: 14, handleY: 130 },
    ],
    primaryMuscles: ['lats', 'rhomboids_mid_back', 'biceps'],
    secondaryMuscles: ['posterior_deltoid', 'forearms', 'erector_spinae', 'rectus_abdominis'],
    groundContactParts: ['nearFoot', 'farFoot'],
    tempo: { down: 1.0, hold: 0.4, up: 1.0, pause: 0.4, notation: '1-0.4-1-0.4' },
    phases: [
      { name: 'START', t0: 0.0, t1: 0.4 },
      { name: 'PULL', t0: 0.4, t1: 1.4 },
      { name: 'PEAK SQUEEZE', t0: 1.4, t1: 1.8 },
      { name: 'LOWER', t0: 1.8, t1: 2.8 },
    ],
    keyframes: [
      { t: 0.0, contraction: 0.28, values: { hipX: 155, hipY: 155, trunkDeg: -56, wristX: 130, wristY: 124, footX: 112, towelTension: 0.74 } },
      { t: 0.1429, contraction: 0.30, values: { hipX: 155, hipY: 155, trunkDeg: -56, wristX: 130, wristY: 124, footX: 112, towelTension: 0.74 } },
      { t: 0.5, contraction: 0.96, values: { hipX: 132, hipY: 147, trunkDeg: -73, wristX: 134, wristY: 123, footX: 112, towelTension: 0.99 } },
      { t: 0.6429, contraction: 1.0, values: { hipX: 132, hipY: 147, trunkDeg: -73, wristX: 134, wristY: 123, footX: 112, towelTension: 0.99 } },
      { t: 1.0, contraction: 0.28, values: { hipX: 155, hipY: 155, trunkDeg: -56, wristX: 130, wristY: 124, footX: 112, towelTension: 0.74 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      const trunkRad = degToRad(v.trunkDeg);
      const wristNear = [v.wristX, v.wristY];
      const wristFar = [v.wristX + 2, v.wristY - 3];
      return buildPoseFromAnchors({
        hip: [v.hipX, v.hipY],
        trunkAngleRad: trunkRad,
        neckAngleRad: trunkRad + degToRad(-8),
        headAngleRad: trunkRad + degToRad(-14),
        faceDir: -1,
        nearArmTarget: wristNear,
        farArmTarget: wristFar,
        armBendSign: -1,
        nearHandAngleRad: degToRad(180),
        farHandAngleRad: degToRad(175),
        nearHandPose: 'grip',
        farHandPose: 'grip',
        nearAnkleTarget: [v.footX, STANDING_ANKLE_Y],
        farAnkleTarget: [v.footX + 7, STANDING_ANKLE_Y - 1],
        legBendSign: 1,
        nearFootAngleRad: Math.PI,
        farFootAngleRad: Math.PI,
        nearToeHingeDeg: 0,
        farToeHingeDeg: 0,
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
        propLinks: [
          {
            from: [90, 128],
            to: [v.wristX - 2, v.wristY],
            kind: 'towel',
            width: 5.8,
            restLength: 46,
            tension: v.towelTension,
          },
        ],
      });
    },
  },

  towel_door_hammer_row: createDoorLeanSpec({
    id: 'towel_door_hammer_row',
    label: 'Towel-in-Door Neutral Grip Arm Curl',
    useTowel: true,
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['back'],
    keyframes: [
      { t: 0.0, values: { hipX: 160, hipY: 170, trunkDeg: -50, wristX: 138, wristY: 130, footX: 122 } },
      { t: 0.45, values: { hipX: 138, hipY: 160, trunkDeg: -74, wristX: 136, wristY: 126, footX: 122 } },
      { t: 0.62, values: { hipX: 138, hipY: 160, trunkDeg: -74, wristX: 136, wristY: 126, footX: 122 } },
      { t: 1.0, values: { hipX: 160, hipY: 170, trunkDeg: -50, wristX: 138, wristY: 130, footX: 122 } },
    ],
  }),

  seated_towel_hammer_curl: {
    id: 'seated_towel_hammer_curl',
    label: 'Seated Foot-Looped Towel Hammer Curl',
    duration: 2.5,
    peakT: 0.5,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [{ type: 'chair', x: 104, width: 52, height: 56, backrestSide: 'left' }],
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['back'],
    groundContactParts: ['farFoot'],
    propSupportContacts: [{ part: 'hip', propLabel: 'chair_seat', maxGap: 10 }],
    phases: [
      { name: 'LOWER', t0: 0, t1: 0.5 },
      { name: 'CURL UP', t0: 0.5, t1: 1.5 },
      { name: 'LOWER', t0: 1.5, t1: 2.5 },
    ],
    keyframes: [
      { t: 0.0, values: { wristX: 192, wristY: 152, footX: 200, footY: 214 } },
      { t: 0.48, values: { wristX: 184, wristY: 122, footX: 198, footY: 198 } },
      { t: 0.62, values: { wristX: 184, wristY: 122, footX: 198, footY: 198 } },
      { t: 1.0, values: { wristX: 192, wristY: 152, footX: 200, footY: 214 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [152, 165],
        trunkAngleRad: degToRad(-92),
        neckAngleRad: degToRad(-90),
        headAngleRad: degToRad(-86),
        faceDir: 1,
        nearArmTarget: [v.wristX, v.wristY],
        farArmTarget: [v.wristX + 4, v.wristY - 2],
        armBendSign: 1,
        nearHandAngleRad: degToRad(-15),
        farHandAngleRad: degToRad(-15),
        nearAnkleTarget: [v.footX, v.footY],
        farAnkleTarget: [204, STANDING_ANKLE_Y],
        legBendSign: 1,
        nearFootAngleRad: 0,
        farFootAngleRad: 0,
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
        propLinks: [
          { from: [v.footX + 6, v.footY + 2], to: [v.wristX + 6, v.wristY], kind: 'towel', width: 4.5 },
        ],
      });
    },
  },

  towel_isometric_curl: {
    id: 'towel_isometric_curl',
    label: 'Towel Maximal Biceps Isometric',
    duration: 2.2,
    peakT: 0.5,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [{ type: 'floor_mat', x: 56, width: 248 }],
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['core'],
    groundContactParts: ['nearFoot', 'farFoot'],
    phases: [
      { name: 'SET TENSION', t0: 0, t1: 0.5 },
      { name: 'MAX PULL', t0: 0.5, t1: 1.6 },
      { name: 'BREATHE', t0: 1.6, t1: 2.2 },
    ],
    keyframes: [
      { t: 0.0, values: { wristX: 192, wristY: 128, hipY: 146, trunkDeg: -86 } },
      { t: 0.5, values: { wristX: 196, wristY: 118, hipY: 145, trunkDeg: -91 } },
      { t: 1.0, values: { wristX: 192, wristY: 128, hipY: 146, trunkDeg: -86 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [168, v.hipY],
        trunkAngleRad: degToRad(v.trunkDeg),
        neckAngleRad: degToRad(-90),
        headAngleRad: degToRad(-86),
        faceDir: 1,
        nearArmTarget: [v.wristX, v.wristY],
        farArmTarget: [v.wristX + 3, v.wristY - 2],
        armBendSign: 1,
        nearHandAngleRad: degToRad(-25),
        farHandAngleRad: degToRad(-25),
        nearAnkleTarget: [188, STANDING_ANKLE_Y],
        farAnkleTarget: [164, STANDING_ANKLE_Y],
        legBendSign: 1,
        nearFootAngleRad: 0,
        farFootAngleRad: 0,
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
        propLinks: [
          { from: [194, FLOOR_Y - 1], to: [v.wristX + 5, v.wristY], kind: 'towel', width: 4.5 },
        ],
      });
    },
  },

  backpack_biceps_curl: {
    id: 'backpack_biceps_curl',
    label: 'Loaded Backpack Concentric Biceps Curl',
    duration: 2.6,
    peakT: 0.5,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [{ type: 'floor_mat', x: 56, width: 248 }],
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['core'],
    groundContactParts: ['nearFoot', 'farFoot'],
    phases: [
      { name: 'HANG', t0: 0, t1: 0.45 },
      { name: 'CURL UP', t0: 0.45, t1: 1.35 },
      { name: 'SQUEEZE', t0: 1.35, t1: 1.75 },
      { name: 'LOWER', t0: 1.75, t1: 2.6 },
    ],
    keyframes: [
      { t: 0.0, values: { wristX: 180, wristY: 150, packAngle: 4 } },
      { t: 0.48, values: { wristX: 194, wristY: 110, packAngle: -10 } },
      { t: 0.62, values: { wristX: 194, wristY: 110, packAngle: -10 } },
      { t: 1.0, values: { wristX: 180, wristY: 150, packAngle: 4 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [168, 146],
        trunkAngleRad: degToRad(-88),
        neckAngleRad: degToRad(-90),
        headAngleRad: degToRad(-86),
        faceDir: 1,
        nearArmTarget: [v.wristX, v.wristY],
        farArmTarget: [v.wristX + 4, v.wristY - 2],
        armBendSign: 1,
        nearHandAngleRad: degToRad(-12),
        farHandAngleRad: degToRad(-12),
        nearAnkleTarget: [176, STANDING_ANKLE_Y],
        farAnkleTarget: [164, STANDING_ANKLE_Y],
        legBendSign: 1,
        nearFootAngleRad: 0,
        farFootAngleRad: 0,
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
        handProp: {
          kind: 'backpack',
          x: v.wristX + 12,
          y: v.wristY + 14,
          angleDeg: v.packAngle,
        },
      });
    },
  },

  table_inverted_row: createUnderTableSpec({
    id: 'table_inverted_row',
    label: 'Table Inverted Row (Under Sturdy Table)',
    primaryMuscles: ['back', 'lats'],
    secondaryMuscles: ['biceps', 'core'],
    keyframes: [
      { t: 0.0, values: { hipX: 192, hipY: 194, trunkDeg: -162, gripX: 154, footX: 254 } },
      { t: 0.48, values: { hipX: 188, hipY: 174, trunkDeg: -152, gripX: 154, footX: 254 } },
      { t: 0.62, values: { hipX: 188, hipY: 174, trunkDeg: -152, gripX: 154, footX: 254 } },
      { t: 1.0, values: { hipX: 192, hipY: 194, trunkDeg: -162, gripX: 154, footX: 254 } },
    ],
  }),

  table_underhand_curl: createUnderTableSpec({
    id: 'table_underhand_curl',
    label: 'Sturdy Table Underhand Biceps Curl',
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['back'],
    keyframes: [
      { t: 0.0, values: { hipX: 190, hipY: 206, trunkDeg: -145, gripX: 160, footX: 252 } },
      { t: 0.48, values: { hipX: 188, hipY: 196, trunkDeg: -128, gripX: 162, footX: 252 } },
      { t: 0.64, values: { hipX: 188, hipY: 196, trunkDeg: -128, gripX: 162, footX: 252 } },
      { t: 1.0, values: { hipX: 190, hipY: 206, trunkDeg: -145, gripX: 160, footX: 252 } },
    ],
  }),

  close_grip_table_row: createUnderTableSpec({
    id: 'close_grip_table_row',
    label: 'Close-Grip Inverted Table Row',
    primaryMuscles: ['biceps', 'back'],
    secondaryMuscles: ['core'],
    keyframes: [
      { t: 0.0, values: { hipX: 190, hipY: 196, trunkDeg: -158, gripX: 158, footX: 252 } },
      { t: 0.48, values: { hipX: 186, hipY: 172, trunkDeg: -150, gripX: 160, footX: 252 } },
      { t: 0.62, values: { hipX: 186, hipY: 172, trunkDeg: -150, gripX: 160, footX: 252 } },
      { t: 1.0, values: { hipX: 190, hipY: 196, trunkDeg: -158, gripX: 158, footX: 252 } },
    ],
  }),

  slow_eccentric_table_curl: createUnderTableSpec({
    id: 'slow_eccentric_table_curl',
    label: '5-Second Slow Eccentric Inverted Curl',
    duration: 3.6,
    peakT: 0.12,
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['back', 'core'],
    keyframes: [
      { t: 0.0, values: { hipX: 188, hipY: 192, trunkDeg: -130, gripX: 160, footX: 252 } },
      { t: 0.15, values: { hipX: 188, hipY: 192, trunkDeg: -130, gripX: 160, footX: 252 } },
      { t: 0.78, values: { hipX: 190, hipY: 206, trunkDeg: -146, gripX: 160, footX: 252 } },
      { t: 1.0, values: { hipX: 188, hipY: 192, trunkDeg: -130, gripX: 160, footX: 252 } },
    ],
  }),

  supinated_inverted_row_elevated: createUnderTableSpec({
    id: 'supinated_inverted_row_elevated',
    label: 'Feet-Elevated Underhand Table Row',
    elevatedFeet: true,
    primaryMuscles: ['biceps', 'back'],
    secondaryMuscles: ['core'],
    keyframes: [
      { t: 0.0, values: { hipX: 176, hipY: 176, trunkDeg: -176, gripX: 144, footX: 248 } },
      { t: 0.48, values: { hipX: 174, hipY: 148, trunkDeg: -174, gripX: 146, footX: 248 } },
      { t: 0.62, values: { hipX: 174, hipY: 148, trunkDeg: -174, gripX: 146, footX: 248 } },
      { t: 1.0, values: { hipX: 176, hipY: 176, trunkDeg: -176, gripX: 144, footX: 248 } },
    ],
  }),

  prone_cobra: {
    id: 'prone_cobra',
    label: 'Prone Cobra & Scapular Squeeze',
    duration: 2.6,
    peakT: 0.5,
    faceDir: 1,
    expectedFootForward: [-1, 0],
    props: [{ type: 'floor_mat', x: 56, width: 248 }],
    primaryMuscles: ['back', 'lats'],
    secondaryMuscles: ['glutes', 'shoulders'],
    groundContactParts: ['hip', 'nearFoot', 'farFoot'],
    phases: [
      { name: 'PRONE REST', t0: 0, t1: 0.5 },
      { name: 'CHEST LIFT', t0: 0.5, t1: 1.3 },
      { name: 'SQUEEZE', t0: 1.3, t1: 1.7 },
      { name: 'LOWER', t0: 1.7, t1: 2.6 },
    ],
    keyframes: [
      { t: 0.0, values: { hipY: 215, trunkDeg: -6, wristX: 186, wristY: 213, headDeg: -4 } },
      { t: 0.46, values: { hipY: 215, trunkDeg: -22, wristX: 158, wristY: 210, headDeg: -16 } },
      { t: 0.64, values: { hipY: 215, trunkDeg: -22, wristX: 158, wristY: 210, headDeg: -16 } },
      { t: 1.0, values: { hipY: 215, trunkDeg: -6, wristX: 186, wristY: 213, headDeg: -4 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [168, v.hipY],
        trunkAngleRad: degToRad(v.trunkDeg),
        neckAngleRad: degToRad(v.headDeg),
        headAngleRad: degToRad(v.headDeg),
        faceDir: 1,
        nearArmTarget: [v.wristX, v.wristY],
        farArmTarget: [v.wristX + 3, v.wristY - 2],
        armBendSign: 1,
        nearHandAngleRad: degToRad(175),
        farHandAngleRad: degToRad(175),
        nearAnkleTarget: [87, 219],
        farAnkleTarget: [91, 218],
        legBendSign: 1,
        nearFootAngleRad: degToRad(174),
        farFootAngleRad: degToRad(174),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  },

  floor_lat_pulldown: {
    id: 'floor_lat_pulldown',
    label: 'Floor Prone Lat Slide',
    duration: 2.8,
    peakT: 0.5,
    faceDir: 1,
    expectedFootForward: [-1, 0],
    props: [{ type: 'floor_mat', x: 56, width: 248 }],
    primaryMuscles: ['back', 'lats'],
    secondaryMuscles: ['shoulders', 'biceps'],
    groundContactParts: ['hip', 'nearFoot', 'farFoot'],
    phases: [
      { name: 'REACH OVERHEAD', t0: 0, t1: 0.6 },
      { name: 'PULL ELBOWS', t0: 0.6, t1: 1.4 },
      { name: 'SQUEEZE LATS', t0: 1.4, t1: 1.85 },
      { name: 'EXTEND', t0: 1.85, t1: 2.8 },
    ],
    keyframes: [
      { t: 0.0, values: { trunkDeg: -10, wristX: 256, wristY: 215 } },
      { t: 0.48, values: { trunkDeg: -18, wristX: 218, wristY: 212 } },
      { t: 0.64, values: { trunkDeg: -18, wristX: 218, wristY: 212 } },
      { t: 1.0, values: { trunkDeg: -10, wristX: 256, wristY: 215 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [164, 215],
        trunkAngleRad: degToRad(v.trunkDeg),
        neckAngleRad: degToRad(v.trunkDeg),
        headAngleRad: degToRad(v.trunkDeg + 4),
        faceDir: 1,
        nearArmTarget: [v.wristX, v.wristY],
        farArmTarget: [v.wristX + 4, v.wristY - 2],
        armBendSign: -1,
        nearHandAngleRad: degToRad(4),
        farHandAngleRad: degToRad(4),
        nearAnkleTarget: [86, 219],
        farAnkleTarget: [90, 218],
        legBendSign: 1,
        nearFootAngleRad: degToRad(174),
        farFootAngleRad: degToRad(174),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  },

  chin_up_strict: createChinupSpec({
    id: 'chin_up_strict',
    label: 'Strict Bodyweight Supinated Chin-Up',
    duration: 2.8,
    peakT: 0.5,
    keyframes: [
      { t: 0.0, values: { hipY: 132, trunkDeg: -90, ankleX: 152, ankleY: 204 } },
      { t: 0.48, values: { hipY: 102, trunkDeg: -92, ankleX: 156, ankleY: 176 } },
      { t: 0.62, values: { hipY: 102, trunkDeg: -92, ankleX: 156, ankleY: 176 } },
      { t: 1.0, values: { hipY: 132, trunkDeg: -90, ankleX: 152, ankleY: 204 } },
    ],
  }),

  chinup_negatives: createChinupSpec({
    id: 'chinup_negatives',
    label: 'Eccentric Chin-Up Negatives (5-8s Descent)',
    duration: 3.6,
    peakT: 0.1,
    keyframes: [
      { t: 0.0, values: { hipY: 102, trunkDeg: -92, ankleX: 156, ankleY: 176 } },
      { t: 0.15, values: { hipY: 102, trunkDeg: -92, ankleX: 156, ankleY: 176 } },
      { t: 0.82, values: { hipY: 132, trunkDeg: -90, ankleX: 152, ankleY: 204 } },
      { t: 1.0, values: { hipY: 102, trunkDeg: -92, ankleX: 156, ankleY: 176 } },
    ],
  }),
};
