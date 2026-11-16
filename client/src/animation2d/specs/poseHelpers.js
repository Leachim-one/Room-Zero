import { STAGE_VIEWBOX, BODY_PROPORTIONS } from '../proportions.js';
import {
  solve2BoneIK,
  fkPoint,
  buildFootPoints,
  buildSpineSegments,
  interpolateKeyframes,
  degToRad,
  lerp,
} from '../kinematics.js';

export const FLOOR_Y = STAGE_VIEWBOX.floorY; // 225
export const STANDING_ANKLE_Y = FLOOR_Y - 5.5; // 219.5 (barefoot calcaneus + forefoot plant cleanly on floor line)
export const PLANK_TOE_ANKLE_Y = FLOOR_Y - 17.5; // 207.5 (toe tip plants cleanly at ~224.5)

export const {
  trunk: TRUNK,
  neck: NECK,
  headLength: HEAD_LEN,
  upperArm: UA,
  forearm: FA,
  hand: HAND,
  thigh: THIGH,
  shank: SHANK,
} = BODY_PROPORTIONS;

export { interpolateKeyframes, degToRad, lerp, fkPoint, buildFootPoints, buildSpineSegments };

export function solveArmIK(shoulder, target, bendSign = -1) {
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

export function solveLegIK(hip, ankleTarget, bendSign = 1) {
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

export function buildHeadChain(shoulder, neckAngleRad, headAngleRad) {
  const neck = fkPoint(shoulder, neckAngleRad, NECK);
  const head = fkPoint(neck, headAngleRad, HEAD_LEN);
  return { neck, head };
}

export function buildHandTip(wrist, handAngleRad, scale = 0.8) {
  return fkPoint(wrist, handAngleRad, HAND * scale);
}

export function buildSpineMid(hip, shoulder, offsetPerp = [0, 0]) {
  return [
    lerp(hip[0], shoulder[0], 0.52) + offsetPerp[0],
    lerp(hip[1], shoulder[1], 0.52) + offsetPerp[1],
  ];
}

/**
 * Helper to derive a complete anatomical pose with 3-segment spine, ball-of-foot toe hinges,
 * and hand articulation states (`open` | `flat_palm` | `grip`) with exact segment lengths.
 */
export function buildPoseFromAnchors({
  hip,
  trunkAngleRad,
  spinePerp = [0, 0],
  neckAngleRad,
  headAngleRad,
  faceDir = 1,
  nearShoulderOffset = [0, 0],
  farShoulderOffset = [2, -2],
  nearHipOffset = [0, 0],
  farHipOffset = [2, -1],
  nearArmTarget,
  farArmTarget,
  armBendSign = 1,
  farArmBendSign = armBendSign,
  nearHandAngleRad = 0,
  farHandAngleRad = nearHandAngleRad,
  nearHandPose = 'open',
  farHandPose = nearHandPose,
  nearAnkleTarget,
  farAnkleTarget,
  legBendSign = 1,
  farLegBendSign = legBendSign,
  nearFootAngleRad = 0,
  farFootAngleRad = nearFootAngleRad,
  nearToeHingeDeg = 0,
  farToeHingeDeg = nearToeHingeDeg,
  primaryMuscles = [],
  secondaryMuscles = [],
  propLinks = null,
  handProp = null,
}) {
  const shoulder = fkPoint(hip, trunkAngleRad, TRUNK);
  const { spineLumbar, spineMid, spineThoracic } = buildSpineSegments(hip, shoulder, spinePerp);
  const { neck, head } = buildHeadChain(shoulder, neckAngleRad, headAngleRad);

  const nearShoulder = [shoulder[0] + nearShoulderOffset[0], shoulder[1] + nearShoulderOffset[1]];
  const farShoulder = [shoulder[0] + farShoulderOffset[0], shoulder[1] + farShoulderOffset[1]];
  const nearHip = [hip[0] + nearHipOffset[0], hip[1] + nearHipOffset[1]];
  const farHip = [hip[0] + farHipOffset[0], hip[1] + farHipOffset[1]];

  const nearArm = solveArmIK(nearShoulder, nearArmTarget, armBendSign);
  const farArm = solveArmIK(farShoulder, farArmTarget, farArmBendSign);
  const nearLeg = solveLegIK(nearHip, nearAnkleTarget, legBendSign);
  const farLeg = solveLegIK(farHip, farAnkleTarget, farLegBendSign);

  return {
    hip,
    shoulder,
    spineLumbar,
    spineMid,
    spineThoracic,
    neck,
    head,
    faceDir,
    nearShoulder,
    farShoulder,
    nearHip,
    farHip,
    nearElbow: nearArm.elbow,
    nearWrist: nearArm.wrist,
    nearPalm: buildHandTip(nearArm.wrist, nearHandAngleRad),
    nearHandAngleRad,
    nearHandPose,
    farElbow: farArm.elbow,
    farWrist: farArm.wrist,
    farPalm: buildHandTip(farArm.wrist, farHandAngleRad),
    farHandAngleRad,
    farHandPose,
    nearKnee: nearLeg.knee,
    nearFoot: buildFootPoints(nearLeg.ankle, nearFootAngleRad, nearToeHingeDeg),
    farKnee: farLeg.knee,
    farFoot: buildFootPoints(farLeg.ankle, farFootAngleRad, farToeHingeDeg),
    primaryMuscles,
    secondaryMuscles,
    ...(propLinks ? { propLinks } : {}),
    ...(handProp ? { handProp } : {}),
  };
}
