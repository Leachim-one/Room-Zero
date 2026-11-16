import { STAGE_VIEWBOX, BODY_PROPORTIONS } from '../proportions.js';
import {
  solve2BoneIK,
  fkPoint,
  buildFootPoints,
  interpolateKeyframes,
  degToRad,
  lerp,
} from '../kinematics.js';

const {
  trunk: TRUNK,
  neck: NECK,
  headLength: HEAD_LEN,
  upperArm: UA,
  forearm: FA,
  hand: HAND,
  thigh: THIGH,
  shank: SHANK,
} = BODY_PROPORTIONS;

const FLOOR_Y = STAGE_VIEWBOX.floorY; // 225

function solveArmIK(shoulder, target, bendSign = -1) {
  const maxReach = UA + FA - 0.35;
  const minReach = Math.abs(UA - FA) + 1.5;
  const dx = target[0] - shoulder[0];
  const dy = target[1] - shoulder[1];
  const d = Math.hypot(dx, dy) || 1;
  let clampedTarget = target;
  if (d > maxReach) {
    clampedTarget = [shoulder[0] + (dx / d) * maxReach, shoulder[1] + (dy / d) * maxReach];
  } else if (d < minReach) {
    clampedTarget = [shoulder[0] + (dx / d) * minReach, shoulder[1] + (dy / d) * minReach];
  }
  const res = solve2BoneIK(shoulder, clampedTarget, UA, FA, bendSign);
  return { shoulder, elbow: res.mid, wrist: res.end };
}

function solveLegIK(hip, ankleTarget, bendSign = 1) {
  const maxReach = THIGH + SHANK - 0.35;
  const minReach = Math.abs(THIGH - SHANK) + 1.5;
  const dx = ankleTarget[0] - hip[0];
  const dy = ankleTarget[1] - hip[1];
  const d = Math.hypot(dx, dy) || 1;
  let clampedTarget = ankleTarget;
  if (d > maxReach) {
    clampedTarget = [hip[0] + (dx / d) * maxReach, hip[1] + (dy / d) * maxReach];
  } else if (d < minReach) {
    clampedTarget = [hip[0] + (dx / d) * minReach, hip[1] + (dy / d) * minReach];
  }
  const res = solve2BoneIK(hip, clampedTarget, THIGH, SHANK, bendSign);
  return { hip, knee: res.mid, ankle: res.end };
}

function buildHeadChain(shoulder, neckAngleRad, headAngleRad) {
  const neck = fkPoint(shoulder, neckAngleRad, NECK);
  const head = fkPoint(neck, headAngleRad, HEAD_LEN);
  return { neck, head };
}

function buildHandTip(wrist, handAngleRad) {
  return fkPoint(wrist, handAngleRad, HAND * 0.8);
}

function buildSpineMid(hip, shoulder, offsetPerp = [0, 0]) {
  return [
    lerp(hip[0], shoulder[0], 0.52) + offsetPerp[0],
    lerp(hip[1], shoulder[1], 0.52) + offsetPerp[1],
  ];
}

// ============================================================================
// 1. MOUNTAIN CLIMBERS (mountain_climbers)
// ============================================================================
const mountainClimbersSpec = {
  id: 'mountain_climbers',
  label: 'Pacing Mountain Climbers',
  duration: 1.7,
  peakT: 0.5,
  faceDir: 1,
  expectedFootForward: [1, 0],
  props: [{ type: 'floor_mat', x: 56, width: 248 }],
  primaryMuscles: ['core', 'abs', 'hip_flexors', 'quads'],
  secondaryMuscles: ['shoulders', 'chest'],
  groundContactParts: ['nearPalm', 'farPalm'],
  flightWindows: {
    nearFoot: [[0.0, 0.5]],
    farFoot: [[0.5, 1.0]],
  },
  phases: [
    { name: 'START', t0: 0, t1: 0.35 },
    { name: 'DRIVE', t0: 0.35, t1: 0.85 },
    { name: 'PEAK', t0: 0.85, t1: 1.35 },
    { name: 'SWITCH', t0: 1.35, t1: 1.71 },
  ],
  keyframes: [
    { t: 0.0, values: { hipX: 146, hipY: 175, trunkDeg: -8, nearAnkle: [148, 212], farAnkle: [82, 209], nearFootDeg: 32, farFootDeg: 52 } },
    { t: 0.25, values: { hipX: 147, hipY: 174, trunkDeg: -7, nearAnkle: [122, 210], farAnkle: [130, 210], nearFootDeg: 44, farFootDeg: 38 } },
    { t: 0.5, values: { hipX: 146, hipY: 175, trunkDeg: -8, nearAnkle: [82, 209], farAnkle: [148, 212], nearFootDeg: 52, farFootDeg: 32 } },
    { t: 0.75, values: { hipX: 147, hipY: 174, trunkDeg: -7, nearAnkle: [130, 210], farAnkle: [122, 210], nearFootDeg: 38, farFootDeg: 44 } },
    { t: 1.0, values: { hipX: 146, hipY: 175, trunkDeg: -8, nearAnkle: [148, 212], farAnkle: [82, 209], nearFootDeg: 32, farFootDeg: 52 } },
  ],
  solvePose(tNorm) {
    const ch = interpolateKeyframes(this.keyframes, tNorm);
    const hip = [ch.hipX, ch.hipY];
    const shoulder = fkPoint(hip, degToRad(ch.trunkDeg), TRUNK);
    const spineMid = buildSpineMid(hip, shoulder, [0, -2]);
    const { neck, head } = buildHeadChain(shoulder, degToRad(-24), degToRad(-12));

    const nearShoulder = shoulder;
    const farShoulder = [shoulder[0] - 5, shoulder[1] - 2];
    const nearArm = solveArmIK(nearShoulder, [212, FLOOR_Y - 5], 1);
    const farArm = solveArmIK(farShoulder, [204, FLOOR_Y - 5], 1);

    const nearHip = hip;
    const farHip = [hip[0] - 4, hip[1] - 2];
    const nearLeg = solveLegIK(nearHip, ch.nearAnkle, -1);
    const farLeg = solveLegIK(farHip, ch.farAnkle, -1);

    return {
      hip: nearHip,
      shoulder: nearShoulder,
      neck,
      head,
      faceDir: 1,
      spineMid,
      nearShoulder: nearArm.shoulder,
      nearElbow: nearArm.elbow,
      nearWrist: nearArm.wrist,
      nearPalm: buildHandTip(nearArm.wrist, 0.08),
      farShoulder: farArm.shoulder,
      farElbow: farArm.elbow,
      farWrist: farArm.wrist,
      farPalm: buildHandTip(farArm.wrist, 0.08),
      nearHip: nearLeg.hip,
      nearKnee: nearLeg.knee,
      nearFoot: buildFootPoints(nearLeg.ankle, degToRad(ch.nearFootDeg)),
      farHip: farLeg.hip,
      farKnee: farLeg.knee,
      farFoot: buildFootPoints(farLeg.ankle, degToRad(ch.farFootDeg)),
      primaryMuscles: this.primaryMuscles,
      secondaryMuscles: this.secondaryMuscles,
    };
  },
};

// ============================================================================
// 2. HOLLOW BODY HOLD (hollow_body_hold)
// ============================================================================
const hollowBodyHoldSpec = {
  id: 'hollow_body_hold',
  label: 'Gymnastic Hollow Body Hold',
  duration: 2.6,
  peakT: 0.5,
  faceDir: 1,
  expectedFootForward: [1, -1],
  props: [{ type: 'floor_mat', x: 46, width: 268 }],
  primaryMuscles: ['abs', 'core'],
  secondaryMuscles: ['hip_flexors', 'quads'],
  groundContactParts: ['hip'],
  flightWindows: {
    nearFoot: [[0, 1]],
    farFoot: [[0, 1]],
    nearPalm: [[0, 1]],
    farPalm: [[0, 1]],
  },
  phases: [
    { name: 'BRACE', t0: 0, t1: 0.8 },
    { name: 'PEAK', t0: 0.8, t1: 1.8 },
    { name: 'HOLD', t0: 1.8, t1: 2.61 },
  ],
  keyframes: [
    { t: 0.0, values: { hip: [176, 217], trunkDeg: -165, armAngleDeg: -162, elbowBentDeg: 170, legRaiseDeg: -13 } },
    { t: 0.5, values: { hip: [176, 217], trunkDeg: -153, armAngleDeg: -150, elbowBentDeg: 172, legRaiseDeg: -22 } },
    { t: 1.0, values: { hip: [176, 217], trunkDeg: -165, armAngleDeg: -162, elbowBentDeg: 170, legRaiseDeg: -13 } },
  ],
  solvePose(tNorm) {
    const ch = interpolateKeyframes(this.keyframes, tNorm);
    const hip = [ch.hip[0], ch.hip[1]];
    const shoulder = fkPoint(hip, degToRad(ch.trunkDeg), TRUNK);
    const spineMid = buildSpineMid(hip, shoulder, [0, 3]);
    const neck = fkPoint(shoulder, degToRad(-146), NECK);
    const head = fkPoint(neck, degToRad(-112), HEAD_LEN);

    const nearShoulder = shoulder;
    const farShoulder = [shoulder[0] + 3, shoulder[1] - 4];

    const nearElbow = fkPoint(nearShoulder, degToRad(ch.armAngleDeg), UA);
    const nearWrist = fkPoint(nearElbow, degToRad(ch.armAngleDeg + (180 - ch.elbowBentDeg) * 0.3), FA);
    const farElbow = fkPoint(farShoulder, degToRad(ch.armAngleDeg - 4), UA);
    const farWrist = fkPoint(farElbow, degToRad(ch.armAngleDeg - 2), FA);

    const nearHip = hip;
    const farHip = [hip[0] + 2, hip[1] - 4];
    const nearKnee = fkPoint(nearHip, degToRad(ch.legRaiseDeg), THIGH);
    const nearAnkle = fkPoint(nearKnee, degToRad(ch.legRaiseDeg + 3), SHANK);
    const farKnee = fkPoint(farHip, degToRad(ch.legRaiseDeg - 2), THIGH);
    const farAnkle = fkPoint(farKnee, degToRad(ch.legRaiseDeg + 1), SHANK);

    return {
      hip: nearHip,
      shoulder: nearShoulder,
      neck,
      head,
      faceDir: 1,
      spineMid,
      nearShoulder,
      nearElbow,
      nearWrist,
      nearPalm: buildHandTip(nearWrist, degToRad(ch.armAngleDeg)),
      farShoulder,
      farElbow,
      farWrist,
      farPalm: buildHandTip(farWrist, degToRad(ch.armAngleDeg)),
      nearHip,
      nearKnee,
      nearFoot: buildFootPoints(nearAnkle, degToRad(-28)),
      farHip,
      farKnee,
      farFoot: buildFootPoints(farAnkle, degToRad(-30)),
      primaryMuscles: this.primaryMuscles,
      secondaryMuscles: this.secondaryMuscles,
    };
  },
};

// ============================================================================
// 3. FLOOR L-SIT PROGRESSION (lsit_floor)
// ============================================================================
const lsitFloorSpec = {
  id: 'lsit_floor',
  label: 'Floor L-Sit Progression',
  duration: 2.4,
  peakT: 0.5,
  faceDir: 1,
  expectedFootForward: [1, -1],
  props: [{ type: 'floor_mat', x: 70, width: 220 }],
  primaryMuscles: ['abs', 'hip_flexors', 'triceps'],
  secondaryMuscles: ['shoulders', 'quads'],
  groundContactParts: ['nearPalm', 'farPalm'],
  flightWindows: {
    nearFoot: [[0, 1]],
    farFoot: [[0, 1]],
  },
  phases: [
    { name: 'PRESS', t0: 0, t1: 0.8 },
    { name: 'PEAK', t0: 0.8, t1: 1.6 },
    { name: 'HOLD', t0: 1.6, t1: 2.41 },
  ],
  keyframes: [
    { t: 0.0, values: { lockedSpan: 49.5, legDeg: -8 } },
    { t: 0.5, values: { lockedSpan: 52.3, legDeg: -4 } },
    { t: 1.0, values: { lockedSpan: 49.5, legDeg: -8 } },
  ],
  solvePose(tNorm) {
    const ch = interpolateKeyframes(this.keyframes, tNorm);
    const wristY = FLOOR_Y - 5; // 220
    const nearShoulder = [156, wristY - ch.lockedSpan];
    const farShoulder = [150, nearShoulder[1] - 3];
    const hip = fkPoint(nearShoulder, degToRad(95), TRUNK);
    const spineMid = buildSpineMid(hip, nearShoulder, [-2, 0]);
    const { neck, head } = buildHeadChain(nearShoulder, degToRad(-88), degToRad(-82));

    const nearArm = solveArmIK(nearShoulder, [160, wristY], -1);
    const farArm = solveArmIK(farShoulder, [152, wristY], -1);

    const nearHip = hip;
    const farHip = [hip[0] - 3, hip[1] - 3];
    const nearKnee = fkPoint(nearHip, degToRad(ch.legDeg), THIGH);
    const nearAnkle = fkPoint(nearKnee, degToRad(ch.legDeg + 2), SHANK);
    const farKnee = fkPoint(farHip, degToRad(ch.legDeg - 2), THIGH);
    const farAnkle = fkPoint(farKnee, degToRad(ch.legDeg), SHANK);

    return {
      hip: nearHip,
      shoulder: nearShoulder,
      neck,
      head,
      faceDir: 1,
      spineMid,
      nearShoulder: nearArm.shoulder,
      nearElbow: nearArm.elbow,
      nearWrist: nearArm.wrist,
      nearPalm: buildHandTip(nearArm.wrist, 0.2),
      farShoulder: farArm.shoulder,
      farElbow: farArm.elbow,
      farWrist: farArm.wrist,
      farPalm: buildHandTip(farArm.wrist, 0.2),
      nearHip,
      nearKnee,
      nearFoot: buildFootPoints(nearAnkle, degToRad(-22)),
      farHip,
      farKnee,
      farFoot: buildFootPoints(farAnkle, degToRad(-24)),
      primaryMuscles: this.primaryMuscles,
      secondaryMuscles: this.secondaryMuscles,
    };
  },
};

// ============================================================================
// 4. LYING LEG RAISE WITH HIP LIFT (lying_leg_raise)
// ============================================================================
const lyingLegRaiseSpec = {
  id: 'lying_leg_raise',
  label: 'Lying Leg Raise with Hip Lift',
  duration: 2.6,
  peakT: 0.5,
  faceDir: 1,
  expectedFootForward: [1, -1],
  props: [{ type: 'floor_mat', x: 48, width: 264 }],
  primaryMuscles: ['abs', 'lower_abs', 'core'],
  secondaryMuscles: ['hip_flexors', 'quads'],
  groundContactParts: ['shoulder', 'nearPalm', 'farPalm'],
  flightWindows: {
    nearFoot: [[0, 1]],
    farFoot: [[0, 1]],
  },
  phases: [
    { name: 'START', t0: 0, t1: 0.4 },
    { name: 'LIFT', t0: 0.4, t1: 1.0 },
    { name: 'PEAK', t0: 1.0, t1: 1.6 },
    { name: 'LOWER', t0: 1.6, t1: 2.61 },
  ],
  keyframes: [
    { t: 0.0, values: { hipOffsetY: 0, legDeg: -10, kneeBend: 4 } },
    { t: 0.28, values: { hipOffsetY: -1, legDeg: -58, kneeBend: 5 } },
    { t: 0.50, values: { hipOffsetY: -14, legDeg: -92, kneeBend: 6 } },
    { t: 0.75, values: { hipOffsetY: -1, legDeg: -52, kneeBend: 5 } },
    { t: 1.0, values: { hipOffsetY: 0, legDeg: -10, kneeBend: 4 } },
  ],
  solvePose(tNorm) {
    const ch = interpolateKeyframes(this.keyframes, tNorm);
    const shoulder = [132, 215];
    const farShoulder = [134, 211];
    const trunkAngleRad = Math.atan2(2 + ch.hipOffsetY, TRUNK);
    const hip = fkPoint(shoulder, trunkAngleRad, TRUNK);
    const spineMid = buildSpineMid(hip, shoulder, [0, 3]);
    const neck = fkPoint(shoulder, degToRad(-176), NECK);
    const head = fkPoint(neck, degToRad(-170), HEAD_LEN);

    const nearArm = solveArmIK(shoulder, [182, FLOOR_Y - 4], -1);
    const farArm = solveArmIK(farShoulder, [176, FLOOR_Y - 4], -1);

    const nearHip = hip;
    const farHip = [hip[0] + 2, hip[1] - 3];
    const nearKnee = fkPoint(nearHip, degToRad(ch.legDeg), THIGH);
    const nearAnkle = fkPoint(nearKnee, degToRad(ch.legDeg + ch.kneeBend), SHANK);
    const farKnee = fkPoint(farHip, degToRad(ch.legDeg - 2), THIGH);
    const farAnkle = fkPoint(farKnee, degToRad(ch.legDeg + ch.kneeBend - 2), SHANK);

    return {
      hip: nearHip,
      shoulder,
      neck,
      head,
      faceDir: 1,
      spineMid,
      nearShoulder: nearArm.shoulder,
      nearElbow: nearArm.elbow,
      nearWrist: nearArm.wrist,
      nearPalm: buildHandTip(nearArm.wrist, 0.04),
      farShoulder: farArm.shoulder,
      farElbow: farArm.elbow,
      farWrist: farArm.wrist,
      farPalm: buildHandTip(farArm.wrist, 0.04),
      nearHip,
      nearKnee,
      nearFoot: buildFootPoints(nearAnkle, degToRad(Math.max(-85, ch.legDeg + 28))),
      farHip,
      farKnee,
      farFoot: buildFootPoints(farAnkle, degToRad(Math.max(-85, ch.legDeg + 26))),
      primaryMuscles: this.primaryMuscles,
      secondaryMuscles: this.secondaryMuscles,
    };
  },
};

// ============================================================================
// 5. BULGARIAN SPLIT SQUAT (bulgarian_split_squat)
// Bench sits at x: 56..124, topY: 171. Rear ankle/instep rests cleanly ON TOP
// of bench (y = 166), toes point back cleanly along bench top without dipping into solid.
// ============================================================================
const bulgarianSplitSquatSpec = {
  id: 'bulgarian_split_squat',
  label: 'Bulgarian Split Squat',
  duration: 2.6,
  peakT: 0.5,
  faceDir: 1,
  expectedFootForward: [1, 0],
  footOrientationParts: ['nearFoot'], // Front stance foot points forward; rear dorsum rests backward onto bench
  props: [
    { type: 'floor_mat', x: 40, width: 280 },
    { type: 'bench', x: 56, width: 68, height: 54 }, // topY = 171, rightEdge = 124
  ],
  primaryMuscles: ['quads', 'glutes'],
  secondaryMuscles: ['hamstrings', 'core'],
  groundContactParts: ['nearFoot'],
  flightWindows: {
    farFoot: [[0, 1]],
  },
  phases: [
    { name: 'START', t0: 0, t1: 0.45 },
    { name: 'LOWER', t0: 0.45, t1: 1.05 },
    { name: 'PEAK', t0: 1.05, t1: 1.55 },
    { name: 'DRIVE', t0: 1.55, t1: 2.61 },
  ],
  keyframes: [
    { t: 0.0, values: { hip: [172, 155], trunkDeg: -82, frontAnkle: [204, 222], rearAnkle: [110, 165], elbowAngleDeg: 58 } },
    { t: 0.5, values: { hip: [176, 178], trunkDeg: -74, frontAnkle: [204, 222], rearAnkle: [110, 165], elbowAngleDeg: 78 } },
    { t: 1.0, values: { hip: [172, 155], trunkDeg: -82, frontAnkle: [204, 222], rearAnkle: [110, 165], elbowAngleDeg: 58 } },
  ],
  solvePose(tNorm) {
    const ch = interpolateKeyframes(this.keyframes, tNorm);
    const hip = [ch.hip[0], ch.hip[1]];
    const shoulder = fkPoint(hip, degToRad(ch.trunkDeg), TRUNK);
    const spineMid = buildSpineMid(hip, shoulder, [1, 0]);
    const { neck, head } = buildHeadChain(shoulder, degToRad(-86), degToRad(-84));

    const nearShoulder = shoulder;
    const farShoulder = [shoulder[0] + 4, shoulder[1] - 2];
    const nearElbow = fkPoint(nearShoulder, degToRad(98), UA);
    const nearWrist = fkPoint(nearElbow, degToRad(ch.elbowAngleDeg - 65), FA);
    const farElbow = fkPoint(farShoulder, degToRad(90), UA);
    const farWrist = fkPoint(farElbow, degToRad(ch.elbowAngleDeg - 75), FA);

    const nearHip = hip;
    const farHip = [hip[0] - 3, hip[1] - 2];
    const nearLeg = solveLegIK(nearHip, ch.frontAnkle, -1);
    const farLeg = solveLegIK(farHip, ch.rearAnkle, -1);

    return {
      hip: nearHip,
      shoulder: nearShoulder,
      neck,
      head,
      faceDir: 1,
      spineMid,
      nearShoulder,
      nearElbow,
      nearWrist,
      nearPalm: buildHandTip(nearWrist, degToRad(-20)),
      farShoulder,
      farElbow,
      farWrist,
      farPalm: buildHandTip(farWrist, degToRad(-25)),
      nearHip,
      nearKnee: nearLeg.knee,
      nearFoot: buildFootPoints(nearLeg.ankle, 0),
      farHip,
      farKnee: farLeg.knee,
      // Rear foot pointed backward along top of bench (~176 deg)
      farFoot: buildFootPoints(farLeg.ankle, degToRad(175)),
      primaryMuscles: this.primaryMuscles,
      secondaryMuscles: this.secondaryMuscles,
    };
  },
};

// ============================================================================
// 6. PIKE PUSH-UP (pike_pushup)
// ============================================================================
const pikePushupSpec = {
  id: 'pike_pushup',
  label: 'Pike Push-Up',
  duration: 2.2,
  peakT: 0.5,
  faceDir: 1,
  expectedFootForward: [1, 0],
  props: [{ type: 'floor_mat', x: 56, width: 248 }],
  primaryMuscles: ['shoulders', 'triceps'],
  secondaryMuscles: ['upper_chest', 'core'],
  groundContactParts: ['nearPalm', 'farPalm', 'nearFoot', 'farFoot'],
  allowsGroundSlide: ['nearPalm', 'farPalm'],
  flightWindows: {},
  phases: [
    { name: 'START', t0: 0, t1: 0.4 },
    { name: 'LOWER', t0: 0.4, t1: 0.9 },
    { name: 'PEAK', t0: 0.9, t1: 1.3 },
    { name: 'PRESS', t0: 1.3, t1: 2.21 },
  ],
  keyframes: [
    { t: 0.0, values: { hip: [154, 145], shoulder: [195, 169] } },
    { t: 0.5, values: { hip: [164, 152], shoulder: [206, 195] } },
    { t: 1.0, values: { hip: [154, 145], shoulder: [195, 169] } },
  ],
  solvePose(tNorm) {
    const ch = interpolateKeyframes(this.keyframes, tNorm);
    const hip = [ch.hip[0], ch.hip[1]];
    const sAngle = Math.atan2(ch.shoulder[1] - hip[1], ch.shoulder[0] - hip[0]);
    const shoulder = fkPoint(hip, sAngle, TRUNK);
    const spineMid = buildSpineMid(hip, shoulder, [1, -1]);
    const neck = fkPoint(shoulder, sAngle + 0.12, NECK);
    const head = fkPoint(neck, sAngle + 0.16, HEAD_LEN);

    const nearShoulder = shoulder;
    const farShoulder = [shoulder[0] - 4, shoulder[1] - 3];
    const nearArm = solveArmIK(nearShoulder, [216, FLOOR_Y - 5], -1);
    const farArm = solveArmIK(farShoulder, [208, FLOOR_Y - 5], -1);

    const nearHip = hip;
    const farHip = [hip[0] - 4, hip[1] - 2];
    const nearLeg = solveLegIK(nearHip, [116, FLOOR_Y - 17], -1);
    const farLeg = solveLegIK(farHip, [110, FLOOR_Y - 17], -1);

    return {
      hip: nearHip,
      shoulder: nearShoulder,
      neck,
      head,
      faceDir: 1,
      spineMid,
      nearShoulder: nearArm.shoulder,
      nearElbow: nearArm.elbow,
      nearWrist: nearArm.wrist,
      nearPalm: buildHandTip(nearArm.wrist, 0.08),
      farShoulder: farArm.shoulder,
      farElbow: farArm.elbow,
      farWrist: farArm.wrist,
      farPalm: buildHandTip(farArm.wrist, 0.08),
      nearHip,
      nearKnee: nearLeg.knee,
      nearFoot: buildFootPoints(nearLeg.ankle, degToRad(62)),
      farHip,
      farKnee: farLeg.knee,
      farFoot: buildFootPoints(farLeg.ankle, degToRad(62)),
      primaryMuscles: this.primaryMuscles,
      secondaryMuscles: this.secondaryMuscles,
    };
  },
};

// ============================================================================
// 7. DIAMOND PUSH-UP (diamond_pushup)
// ============================================================================
const diamondPushupSpec = {
  id: 'diamond_pushup',
  label: 'Diamond Push-Up',
  duration: 2.2,
  peakT: 0.5,
  faceDir: 1,
  expectedFootForward: [1, 0],
  props: [{ type: 'floor_mat', x: 56, width: 248 }],
  primaryMuscles: ['triceps', 'chest'],
  secondaryMuscles: ['shoulders', 'core'],
  groundContactParts: ['nearPalm', 'farPalm', 'nearFoot', 'farFoot'],
  allowsGroundSlide: ['nearPalm', 'farPalm'],
  flightWindows: {},
  phases: [
    { name: 'START', t0: 0, t1: 0.4 },
    { name: 'LOWER', t0: 0.4, t1: 0.9 },
    { name: 'PEAK', t0: 0.9, t1: 1.3 },
    { name: 'PRESS', t0: 1.3, t1: 2.21 },
  ],
  keyframes: [
    { t: 0.0, values: { plankDeg: -22 } },
    { t: 0.5, values: { plankDeg: -9 } },
    { t: 1.0, values: { plankDeg: -22 } },
  ],
  solvePose(tNorm) {
    const ch = interpolateKeyframes(this.keyframes, tNorm);
    const pRad = degToRad(ch.plankDeg);
    const ankleAnchor = [96, FLOOR_Y - 17];
    const hip = fkPoint(ankleAnchor, pRad, 77.5);
    const shoulder = fkPoint(hip, pRad, TRUNK);
    const spineMid = buildSpineMid(hip, shoulder, [0, -1]);
    const { neck, head } = buildHeadChain(shoulder, pRad - 0.14, pRad - 0.06);

    const nearShoulder = shoulder;
    const farShoulder = [shoulder[0] - 4, shoulder[1] - 3];

    const handX = Math.round(lerp(202, 206, (ch.plankDeg + 22) / 13));
    const nearArm = solveArmIK(nearShoulder, [handX, FLOOR_Y - 5], -1);
    const farArm = solveArmIK(farShoulder, [handX - 4, FLOOR_Y - 5], -1);

    const nearHip = hip;
    const farHip = [hip[0] - 3, hip[1] - 2];
    const nearLeg = solveLegIK(nearHip, ankleAnchor, 1);
    const farLeg = solveLegIK(farHip, [ankleAnchor[0] - 4, ankleAnchor[1]], 1);

    return {
      hip: nearHip,
      shoulder: nearShoulder,
      neck,
      head,
      faceDir: 1,
      spineMid,
      nearShoulder: nearArm.shoulder,
      nearElbow: nearArm.elbow,
      nearWrist: nearArm.wrist,
      nearPalm: buildHandTip(nearArm.wrist, 0.05),
      farShoulder: farArm.shoulder,
      farElbow: farArm.elbow,
      farWrist: farArm.wrist,
      farPalm: buildHandTip(farArm.wrist, 0.05),
      nearHip,
      nearKnee: nearLeg.knee,
      nearFoot: buildFootPoints(nearLeg.ankle, degToRad(62)),
      farHip,
      farKnee: farLeg.knee,
      farFoot: buildFootPoints(farLeg.ankle, degToRad(62)),
      primaryMuscles: this.primaryMuscles,
      secondaryMuscles: this.secondaryMuscles,
    };
  },
};

export const GOLDEN_SPECS_2D = Object.freeze({
  mountain_climbers: mountainClimbersSpec,
  hollow_body_hold: hollowBodyHoldSpec,
  lsit_floor: lsitFloorSpec,
  lying_leg_raise: lyingLegRaiseSpec,
  bulgarian_split_squat: bulgarianSplitSquatSpec,
  pike_pushup: pikePushupSpec,
  diamond_pushup: diamondPushupSpec,
});
