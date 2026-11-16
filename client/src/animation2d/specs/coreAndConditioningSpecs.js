import {
  FLOOR_Y,
  STANDING_ANKLE_Y,
  PLANK_TOE_ANKLE_Y,
  interpolateKeyframes,
  degToRad,
  buildPoseFromAnchors,
} from './poseHelpers.js';

export const CORE_AND_CONDITIONING_SPECS = {
  deadbug: {
    id: 'deadbug',
    label: 'Deadbug Spinal Neutral',
    duration: 2.8,
    peakT: 0.25,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [{ type: 'floor_mat', x: 56, width: 248 }],
    primaryMuscles: ['abs', 'core'],
    secondaryMuscles: ['hip_flexors'],
    groundContactParts: ['hip', 'shoulder'],
    phases: [
      { name: 'EXTEND R/L', t0: 0, t1: 0.7 },
      { name: 'RETURN', t0: 0.7, t1: 1.4 },
      { name: 'EXTEND L/R', t0: 1.4, t1: 2.1 },
      { name: 'RETURN', t0: 2.1, t1: 2.8 },
    ],
    keyframes: [
      { t: 0.0, values: { nWristX: 132, nWristY: 168, fWristX: 136, fWristY: 168, nAnkleX: 204, nAnkleY: 174, fAnkleX: 208, fAnkleY: 174 } },
      { t: 0.25, values: { nWristX: 90, nWristY: 206, fWristX: 136, fWristY: 168, nAnkleX: 204, nAnkleY: 174, fAnkleX: 250, fAnkleY: 208 } },
      { t: 0.5, values: { nWristX: 132, nWristY: 168, fWristX: 136, fWristY: 168, nAnkleX: 204, nAnkleY: 174, fAnkleX: 208, fAnkleY: 174 } },
      { t: 0.75, values: { nWristX: 132, nWristY: 168, fWristX: 90, fWristY: 206, nAnkleX: 250, nAnkleY: 208, fAnkleX: 208, fAnkleY: 174 } },
      { t: 1.0, values: { nWristX: 132, nWristY: 168, fWristX: 136, fWristY: 168, nAnkleX: 204, nAnkleY: 174, fAnkleX: 208, fAnkleY: 174 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [176, 217],
        trunkAngleRad: degToRad(-178),
        neckAngleRad: degToRad(-168),
        headAngleRad: degToRad(-160),
        faceDir: 1,
        nearArmTarget: [v.nWristX, v.nWristY],
        farArmTarget: [v.fWristX, v.fWristY],
        armBendSign: 1,
        nearHandAngleRad: degToRad(-90),
        farHandAngleRad: degToRad(-90),
        nearAnkleTarget: [v.nAnkleX, v.nAnkleY],
        farAnkleTarget: [v.fAnkleX, v.fAnkleY],
        legBendSign: -1,
        nearFootAngleRad: degToRad(-80),
        farFootAngleRad: degToRad(-80),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  },

  bench_seated_knee_tuck: {
    id: 'bench_seated_knee_tuck',
    label: 'Seated Bench Knee Tuck (In-and-Outs)',
    duration: 2.2,
    peakT: 0.5,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [{ type: 'bench', x: 108, width: 80, height: 54 }],
    primaryMuscles: ['abs', 'rectus_abdominis', 'hip_flexors'],
    secondaryMuscles: ['quads', 'core'],
    groundContactParts: [],
    propSupportContacts: [{ part: 'hip', propLabel: 'bench_top', maxGap: 10 }],
    phases: [
      { name: 'EXTEND', t0: 0, t1: 0.5 },
      { name: 'TUCK IN', t0: 0.5, t1: 1.25 },
      { name: 'EXTEND OUT', t0: 1.25, t1: 2.2 },
    ],
    keyframes: [
      { t: 0.0, values: { trunkDeg: -124, ankleX: 256, ankleY: 178, wristX: 170, wristY: 171 } },
      { t: 0.46, values: { trunkDeg: -92, ankleX: 214, ankleY: 172, wristX: 172, wristY: 171 } },
      { t: 0.6, values: { trunkDeg: -92, ankleX: 214, ankleY: 172, wristX: 172, wristY: 171 } },
      { t: 1.0, values: { trunkDeg: -124, ankleX: 256, ankleY: 178, wristX: 170, wristY: 171 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [188, 166],
        trunkAngleRad: degToRad(v.trunkDeg),
        neckAngleRad: degToRad(-76),
        headAngleRad: degToRad(-72),
        faceDir: 1,
        nearArmTarget: [v.wristX, v.wristY],
        farArmTarget: [v.wristX + 4, v.wristY],
        armBendSign: -1,
        nearHandAngleRad: degToRad(170),
        farHandAngleRad: degToRad(170),
        nearAnkleTarget: [v.ankleX, v.ankleY],
        farAnkleTarget: [v.ankleX + 4, v.ankleY - 2],
        legBendSign: 1,
        nearFootAngleRad: degToRad(-18),
        farFootAngleRad: degToRad(-16),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  },

  plank_hold: {
    id: 'plank_hold',
    label: 'Rigid Forearm Plank Hold',
    duration: 2.4,
    peakT: 0.5,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [{ type: 'floor_mat', x: 56, width: 248 }],
    primaryMuscles: ['abs', 'core'],
    secondaryMuscles: ['shoulders', 'glutes'],
    groundContactParts: ['nearFoot', 'farFoot', 'nearWrist', 'nearElbow'],
    phases: [
      { name: 'BRACE CORE', t0: 0, t1: 0.8 },
      { name: 'PROTRACT HOLD', t0: 0.8, t1: 1.6 },
      { name: 'BREATHE', t0: 1.6, t1: 2.4 },
    ],
    keyframes: [
      { t: 0.0, values: { hipY: 192, trunkDeg: -1 } },
      { t: 0.5, values: { hipY: 189.5, trunkDeg: -2.5 } },
      { t: 1.0, values: { hipY: 192, trunkDeg: -1 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [148, v.hipY],
        trunkAngleRad: degToRad(v.trunkDeg),
        neckAngleRad: degToRad(4),
        headAngleRad: degToRad(12),
        faceDir: 1,
        nearArmTarget: [219, 219],
        farArmTarget: [223, 218],
        armBendSign: 1,
        nearHandAngleRad: 0,
        farHandAngleRad: 0,
        nearAnkleTarget: [76, PLANK_TOE_ANKLE_Y],
        farAnkleTarget: [81, PLANK_TOE_ANKLE_Y - 1],
        legBendSign: 1,
        nearFootAngleRad: degToRad(62),
        farFootAngleRad: degToRad(60),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  },

  burpee_no_pushup: {
    id: 'burpee_no_pushup',
    label: 'Calisthenic Burpee (Chest to Floor)',
    duration: 3.2,
    peakT: 0.85,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [{ type: 'floor_mat', x: 56, width: 248 }],
    primaryMuscles: ['conditioning', 'quads', 'chest'],
    secondaryMuscles: ['core', 'shoulders'],
    groundContactParts: ['nearFoot', 'farFoot'],
    flightWindows: {
      nearFoot: [[0.1, 0.97]],
      farFoot: [[0.1, 0.97]],
    },
    phases: [
      { name: 'SQUAT DROP', t0: 0, t1: 0.65 },
      { name: 'SPRAWL DOWN', t0: 0.65, t1: 1.6 },
      { name: 'SNAP UP', t0: 1.6, t1: 2.35 },
      { name: 'VERTICAL JUMP', t0: 2.35, t1: 3.2 },
    ],
    keyframes: [
      { t: 0.0, values: { hipX: 168, hipY: 146, trunkDeg: -88, neckDeg: -90, nWristX: 194, nWristY: 140, ankleX: 168, ankleY: STANDING_ANKLE_Y, footDeg: 0 } },
      { t: 0.22, values: { hipX: 158, hipY: 184, trunkDeg: -48, neckDeg: -38, nWristX: 194, nWristY: 221, ankleX: 166, ankleY: STANDING_ANKLE_Y, footDeg: 0 } },
      { t: 0.40, values: { hipX: 148, hipY: 184, trunkDeg: -10, neckDeg: 6, nWristX: 198, nWristY: 221, ankleX: 82, ankleY: PLANK_TOE_ANKLE_Y, footDeg: 58 } },
      { t: 0.50, values: { hipX: 148, hipY: 210, trunkDeg: -6, neckDeg: 6, nWristX: 204, nWristY: 221, ankleX: 74, ankleY: PLANK_TOE_ANKLE_Y, footDeg: 62 } },
      { t: 0.70, values: { hipX: 158, hipY: 180, trunkDeg: -56, neckDeg: -48, nWristX: 194, nWristY: 214, ankleX: 166, ankleY: STANDING_ANKLE_Y, footDeg: 0 } },
      { t: 0.87, values: { hipX: 168, hipY: 141, trunkDeg: -88, neckDeg: -88, nWristX: 196, nWristY: 142, ankleX: 168, ankleY: 196, footDeg: 18 } },
      { t: 1.0, values: { hipX: 168, hipY: 146, trunkDeg: -88, neckDeg: -90, nWristX: 194, nWristY: 140, ankleX: 168, ankleY: STANDING_ANKLE_Y, footDeg: 0 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      return buildPoseFromAnchors({
        hip: [v.hipX, v.hipY],
        trunkAngleRad: degToRad(v.trunkDeg),
        neckAngleRad: degToRad(v.neckDeg),
        headAngleRad: degToRad(v.neckDeg + 4),
        faceDir: 1,
        nearArmTarget: [v.nWristX, v.nWristY],
        farArmTarget: [v.nWristX + 5, v.nWristY - 1],
        armBendSign: -1,
        nearHandAngleRad: v.nWristY > 200 ? 0 : degToRad(-75),
        farHandAngleRad: v.nWristY > 200 ? 0 : degToRad(-75),
        nearAnkleTarget: [v.ankleX, v.ankleY],
        farAnkleTarget: [v.ankleX + 7, v.ankleY],
        legBendSign: 1,
        nearFootAngleRad: degToRad(v.footDeg),
        farFootAngleRad: degToRad(v.footDeg),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  },

  dragon_flag_negatives: {
    id: 'dragon_flag_negatives',
    label: 'Dragon Flag Negatives',
    duration: 3.4,
    peakT: 0.72,
    faceDir: 1,
    expectedFootForward: [1, 0],
    props: [
      { type: 'floor_mat', x: 56, width: 248 },
      { type: 'bench', x: 56, width: 42, height: 48 },
    ],
    primaryMuscles: ['abs', 'core'],
    secondaryMuscles: ['lats', 'hip_flexors'],
    groundContactParts: [],
    phases: [
      { name: 'CANDLESTICK', t0: 0, t1: 0.6 },
      { name: 'SLOW NEGATIVE', t0: 0.6, t1: 2.5 },
      { name: 'RESET UP', t0: 2.5, t1: 3.4 },
    ],
    keyframes: [
      { t: 0.0, values: { trunkDeg: -82 } },
      { t: 0.16, values: { trunkDeg: -82 } },
      { t: 0.74, values: { trunkDeg: -16 } },
      { t: 1.0, values: { trunkDeg: -82 } },
    ],
    solvePose(tNorm) {
      const v = interpolateKeyframes(this.keyframes, tNorm);
      // Anchor shoulder on floor mat clear of bench edge; rigid torso+legs lower along trunkDeg
      const shoulder = [138, 214];
      const trunkRad = degToRad(v.trunkDeg);
      const hip = [shoulder[0] + Math.cos(trunkRad) * 46.08, shoulder[1] + Math.sin(trunkRad) * 46.08];
      const legRad = degToRad(v.trunkDeg + 4);
      const ankle = [hip[0] + Math.cos(legRad) * 76, hip[1] + Math.sin(legRad) * 76];
      return buildPoseFromAnchors({
        hip,
        trunkAngleRad: degToRad(v.trunkDeg + 180),
        neckAngleRad: degToRad(172),
        headAngleRad: degToRad(165),
        faceDir: 1,
        nearArmTarget: [102, 180],
        farArmTarget: [104, 180],
        armBendSign: 1,
        nearHandAngleRad: degToRad(180),
        farHandAngleRad: degToRad(180),
        nearAnkleTarget: ankle,
        farAnkleTarget: [ankle[0] + 4, ankle[1] - 2],
        legBendSign: 1,
        nearFootAngleRad: degToRad(v.trunkDeg + 18),
        farFootAngleRad: degToRad(v.trunkDeg + 18),
        primaryMuscles: this.primaryMuscles,
        secondaryMuscles: this.secondaryMuscles,
      });
    },
  },
};
