/**
 * client/src/animation2d/kinematics.js
 * Analytical 2-bone Inverse Kinematics (IK), 3-segment spine FK,
 * smooth C1-loop keyframe interpolation, contraction pulse curves, and biomechanical metrics.
 */

import { BODY_PROPORTIONS } from './proportions.js';

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const radToDeg = (r) => (r * 180) / Math.PI;
export const degToRad = (d) => (d * Math.PI) / 180;
export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export const smoothstep = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

/**
 * Computes internal angle at vertex B (in degrees, 0..180) formed by A-B-C.
 */
export function angleAtVertexDeg(a, b, c) {
  const v1x = a[0] - b[0];
  const v1y = a[1] - b[1];
  const v2x = c[0] - b[0];
  const v2y = c[1] - b[1];
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 180;
  const cos = clamp((v1x * v2x + v1y * v2y) / (mag1 * mag2), -1, 1);
  return radToDeg(Math.acos(cos));
}

/**
 * Computes signed angle difference in degrees (-180..180) between vectors (p1->p2) and (p2->p3).
 */
export function signedSegmentBendDeg(p1, p2, p3) {
  const a1 = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
  const a2 = Math.atan2(p3[1] - p2[1], p3[0] - p2[0]);
  let diff = radToDeg(a2 - a1);
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return diff;
}

/**
 * Analytical two-bone IK solver preserving exact bone lengths `l1` and `l2`.
 */
export function solve2BoneIK(origin, target, l1, l2, bendSign = 1) {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  const rawDist = Math.hypot(dx, dy);
  const maxReach = l1 + l2 - 0.01;
  const minReach = Math.abs(l1 - l2) + 0.01;
  const d = clamp(rawDist, minReach, maxReach);
  const baseAngle = rawDist > 1e-6 ? Math.atan2(dy, dx) : 0;

  const cosAlpha = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const proximalAngle = baseAngle + bendSign * alpha;

  const mid = [
    origin[0] + Math.cos(proximalAngle) * l1,
    origin[1] + Math.sin(proximalAngle) * l1,
  ];
  const end =
    rawDist <= maxReach && rawDist >= minReach
      ? [target[0], target[1]]
      : [origin[0] + Math.cos(baseAngle) * d, origin[1] + Math.sin(baseAngle) * d];

  return {
    mid,
    end,
    clamped: rawDist > maxReach || rawDist < minReach,
  };
}

/**
 * Evaluates a point offset from `origin` at `angleRad` (radians from +X right) and `length`.
 */
export function fkPoint(origin, angleRad, length) {
  return [
    origin[0] + Math.cos(angleRad) * length,
    origin[1] + Math.sin(angleRad) * length,
  ];
}

/**
 * Builds 3-segment spinal landmarks (lumbar L1-L5, thoracic T1-T12, cervical C7) between hip & shoulder.
 */
export function buildSpineSegments(hip, shoulder, offsetPerp = [0, 0]) {
  const rLumbar = BODY_PROPORTIONS.spineLumbar / BODY_PROPORTIONS.trunk; // ~0.354
  const rThoracic = (BODY_PROPORTIONS.spineLumbar + BODY_PROPORTIONS.spineThoracic) / BODY_PROPORTIONS.trunk; // ~0.792
  const spineLumbar = [
    lerp(hip[0], shoulder[0], rLumbar) + offsetPerp[0] * 0.72,
    lerp(hip[1], shoulder[1], rLumbar) + offsetPerp[1] * 0.72,
  ];
  const spineMid = [
    lerp(hip[0], shoulder[0], 0.52) + offsetPerp[0],
    lerp(hip[1], shoulder[1], 0.52) + offsetPerp[1],
  ];
  const spineThoracic = [
    lerp(hip[0], shoulder[0], rThoracic) + offsetPerp[0] * 0.58,
    lerp(hip[1], shoulder[1], rThoracic) + offsetPerp[1] * 0.58,
  ];
  return { spineLumbar, spineMid, spineThoracic };
}

/**
 * Builds foot Heel, Ankle, Ball-of-foot (MTP hinge), and Toe tip geometry.
 * Preserves exact `toeForwardOffset = footArchLength + toeLength` when `toeHingeDeg === 0`.
 */
export function buildFootPoints(ankle, footAngleRad, toeHingeDeg = 0) {
  const ux = Math.cos(footAngleRad);
  const uy = Math.sin(footAngleRad);
  const heel = [
    ankle[0] - ux * BODY_PROPORTIONS.heelBackOffset,
    ankle[1] - uy * BODY_PROPORTIONS.heelBackOffset,
  ];
  const ball = [
    ankle[0] + ux * BODY_PROPORTIONS.footArchLength,
    ankle[1] + uy * BODY_PROPORTIONS.footArchLength,
  ];
  const toeAngleRad = footAngleRad + degToRad(toeHingeDeg || 0);
  const toe = [
    ball[0] + Math.cos(toeAngleRad) * BODY_PROPORTIONS.toeLength,
    ball[1] + Math.sin(toeAngleRad) * BODY_PROPORTIONS.toeLength,
  ];
  return {
    ankle,
    heel,
    ball,
    toe,
    toeHingeDeg: Number(toeHingeDeg || 0),
    heading: [ux, uy],
  };
}

/**
 * Samples interpolated numeric channels from keyframe array `[{ t, values }]` with smooth cubic easing.
 */
export function interpolateKeyframes(keyframes, tNorm) {
  const t = ((tNorm % 1) + 1) % 1;
  if (!keyframes || keyframes.length === 0) return {};
  if (keyframes.length === 1) return { ...keyframes[0].values };

  let prev = keyframes[0];
  let next = keyframes[keyframes.length - 1];
  for (let i = 0; i < keyframes.length - 1; i += 1) {
    if (t >= keyframes[i].t && t <= keyframes[i + 1].t) {
      prev = keyframes[i];
      next = keyframes[i + 1];
      break;
    }
  }

  const span = Math.max(1e-5, next.t - prev.t);
  const localT = smoothstep((t - prev.t) / span);
  const out = {};
  const keys = Object.keys(prev.values);
  for (const k of keys) {
    const a = prev.values[k];
    const b = next.values[k] ?? a;
    if (Array.isArray(a) && Array.isArray(b)) {
      out[k] = [lerp(a[0], b[0], localT), lerp(a[1], b[1], localT)];
    } else if (typeof a === 'number' && typeof b === 'number') {
      out[k] = lerp(a, b, localT);
    } else {
      out[k] = a;
    }
  }
  if (typeof prev.contraction === 'number' && typeof next.contraction === 'number') {
    out.__contraction = lerp(prev.contraction, next.contraction, localT);
  }
  return out;
}

/**
 * Derives canonical { down, hold, up, pause, total } tempo durations from spec.tempo or spec.phases.
 */
export function deriveSpecTempo(spec) {
  if (spec?.tempo && typeof spec.tempo === 'object') {
    const down = Number(spec.tempo.down ?? spec.tempo.eccentricSec ?? 0);
    const hold = Number(spec.tempo.hold ?? spec.tempo.bottomHoldSec ?? 0);
    const up = Number(spec.tempo.up ?? spec.tempo.concentricSec ?? 0);
    const pause = Number(spec.tempo.pause ?? spec.tempo.topPauseSec ?? 0);
    return {
      down,
      hold,
      up,
      pause,
      total: Number((down + hold + up + pause).toFixed(3)),
    };
  }
  const phases = spec?.phases || [];
  const total = Number(spec?.duration || 2.6);
  if (phases.length >= 4) {
    return {
      pause: Number((phases[0].t1 - phases[0].t0).toFixed(3)),
      down: Number((phases[1].t1 - phases[1].t0).toFixed(3)),
      hold: Number((phases[2].t1 - phases[2].t0).toFixed(3)),
      up: Number((phases[3].t1 - phases[3].t0).toFixed(3)),
      total,
    };
  }
  return { down: total * 0.4, hold: total * 0.15, up: total * 0.35, pause: total * 0.1, total };
}

/**
 * Computes muscle contraction highlight intensity [0.22..1.0] so working muscles pulse brighter
 * through exertion and soften cleanly during start/reset pause phases.
 */
export function computeContractionIntensity(spec, tNorm) {
  const kf = interpolateKeyframes(spec?.keyframes, tNorm);
  if (typeof kf.__contraction === 'number') {
    return clamp(kf.__contraction, 0.18, 1.0);
  }
  const t = ((tNorm % 1) + 1) % 1;
  const peakT = clamp(spec?.peakT ?? 0.5, 0.15, 0.85);
  // Smooth bell curve peaking at peakT (1.0) and relaxing near 0 / 1 (0.28)
  const distToPeak = Math.abs(t - peakT);
  const spread = distToPeak / Math.max(peakT, 1 - peakT);
  const activation = 1 - smoothstep(clamp(spread, 0, 1));
  return Number((0.28 + 0.72 * activation).toFixed(3));
}

/**
 * Evaluates full pose + derived biomechanical measurements from a MovementSpec at normalized time `tNorm` [0..1].
 */
export function evaluateMovementSpec(spec, tNorm) {
  if (!spec || typeof spec.solvePose !== 'function') return null;
  const tClean = ((tNorm % 1) + 1) % 1;
  const pose = spec.solvePose(tClean);
  // Ensure 3-segment spine fields exist even for specs not yet updated to pass spineLumbar/spineThoracic explicitly
  if (!pose.spineLumbar || !pose.spineThoracic) {
    const segs = buildSpineSegments(pose.hip, pose.shoulder);
    pose.spineLumbar = pose.spineLumbar || segs.spineLumbar;
    pose.spineThoracic = pose.spineThoracic || segs.spineThoracic;
    pose.spineMid = pose.spineMid || segs.spineMid;
  }
  const metrics = computePoseMetrics(pose);
  const phases = spec.phases || [];
  const duration = spec.duration || 3.0;
  const sec = tClean * duration;
  const activePhaseObj =
    phases.find((p) => sec >= p.t0 && sec < p.t1) || phases[phases.length - 1] || { name: 'MOVE' };
  const contractionIntensity = computeContractionIntensity(spec, tClean);

  return {
    pose,
    metrics,
    activePhase: activePhaseObj.name,
    contractionIntensity,
  };
}

/**
 * Computes bone lengths, full ROM joint angles, Center of Mass, and segment geometry metrics.
 */
export function computePoseMetrics(pose) {
  const lengths = {
    trunk: dist(pose.hip, pose.shoulder),
    neck: dist(pose.shoulder, pose.neck),
    head: dist(pose.neck, pose.head),
    upperArmNear: dist(pose.nearShoulder || pose.shoulder, pose.nearElbow),
    forearmNear: dist(pose.nearElbow, pose.nearWrist),
    upperArmFar: dist(pose.farShoulder || pose.shoulder, pose.farElbow),
    forearmFar: dist(pose.farElbow, pose.farWrist),
    thighNear: dist(pose.nearHip || pose.hip, pose.nearKnee),
    shankNear: dist(pose.nearKnee, pose.nearFoot.ankle),
    thighFar: dist(pose.farHip || pose.hip, pose.farKnee),
    shankFar: dist(pose.farKnee, pose.farFoot.ankle),
    footNear: dist(pose.nearFoot.heel, pose.nearFoot.ball || pose.nearFoot.toe) + (pose.nearFoot.ball ? dist(pose.nearFoot.ball, pose.nearFoot.toe) : 0),
    footFar: dist(pose.farFoot.heel, pose.farFoot.ball || pose.farFoot.toe) + (pose.farFoot.ball ? dist(pose.farFoot.ball, pose.farFoot.toe) : 0),
  };

  const nearLumbar = pose.spineLumbar || pose.spineMid || lerpPt(pose.hip, pose.shoulder, 0.35);
  const nearThoracic = pose.spineThoracic || pose.spineMid || lerpPt(pose.hip, pose.shoulder, 0.78);

  const angles = {
    nearElbowDeg: angleAtVertexDeg(
      pose.nearShoulder || pose.shoulder,
      pose.nearElbow,
      pose.nearWrist
    ),
    farElbowDeg: angleAtVertexDeg(
      pose.farShoulder || pose.shoulder,
      pose.farElbow,
      pose.farWrist
    ),
    nearWristDeg: pose.nearPalm
      ? angleAtVertexDeg(pose.nearElbow, pose.nearWrist, pose.nearPalm)
      : 180,
    farWristDeg: pose.farPalm
      ? angleAtVertexDeg(pose.farElbow, pose.farWrist, pose.farPalm)
      : 180,
    nearShoulderDeg: angleAtVertexDeg(
      pose.hip,
      pose.nearShoulder || pose.shoulder,
      pose.nearElbow
    ),
    farShoulderDeg: angleAtVertexDeg(
      pose.hip,
      pose.farShoulder || pose.shoulder,
      pose.farElbow
    ),
    nearKneeDeg: angleAtVertexDeg(
      pose.nearHip || pose.hip,
      pose.nearKnee,
      pose.nearFoot.ankle
    ),
    farKneeDeg: angleAtVertexDeg(
      pose.farHip || pose.hip,
      pose.farKnee,
      pose.farFoot.ankle
    ),
    nearAnkleDeg: angleAtVertexDeg(
      pose.nearKnee,
      pose.nearFoot.ankle,
      pose.nearFoot.ball || pose.nearFoot.toe
    ),
    farAnkleDeg: angleAtVertexDeg(
      pose.farKnee,
      pose.farFoot.ankle,
      pose.farFoot.ball || pose.farFoot.toe
    ),
    nearToeHingeDeg: Number(pose.nearFoot.toeHingeDeg || 0),
    farToeHingeDeg: Number(pose.farFoot.toeHingeDeg || 0),
    nearHipDeg: angleAtVertexDeg(
      pose.shoulder,
      pose.nearHip || pose.hip,
      pose.nearKnee
    ),
    farHipDeg: angleAtVertexDeg(
      pose.shoulder,
      pose.farHip || pose.hip,
      pose.farKnee
    ),
    spineLumbarDeg: signedSegmentBendDeg(pose.hip, nearLumbar, nearThoracic),
    spineThoracicDeg: signedSegmentBendDeg(nearLumbar, nearThoracic, pose.shoulder),
    neckBendDeg: signedSegmentBendDeg(nearThoracic, pose.shoulder, pose.neck),
  };

  // Weighted Center of Mass estimate (Winter 2009 segment mass weights)
  const midTrunk = [
    (pose.shoulder[0] + pose.hip[0]) / 2,
    (pose.shoulder[1] + pose.hip[1]) / 2,
  ];
  const comX =
    pose.head[0] * 0.08 +
    midTrunk[0] * 0.5 +
    (pose.nearKnee[0] + pose.farKnee[0]) * 0.14 +
    (pose.nearFoot.ankle[0] + pose.farFoot.ankle[0]) * 0.07;
  const comY =
    pose.head[1] * 0.08 +
    midTrunk[1] * 0.5 +
    (pose.nearKnee[1] + pose.farKnee[1]) * 0.14 +
    (pose.nearFoot.ankle[1] + pose.farFoot.ankle[1]) * 0.07;

  return {
    lengths,
    angles,
    com: [comX, comY],
  };
}

function lerpPt(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}
