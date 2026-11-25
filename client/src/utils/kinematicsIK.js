/**
 * kinematicsIK.js
 * Biomechanical 2D Kinematics and Analytical Two-Bone Inverse Kinematics (IK) Engine.
 *
 * Provides:
 * - Constant limb segment definitions (guarantees limbs never stretch or compress).
 * - Analytical 2-bone IK solver: Given shoulder/hip origin and target wrist/ankle contact,
 *   solves elbow/knee position using the Law of Cosines with natural bend orientation.
 * - Pinned contact enforcement: Locks hands and feet to apparatus surfaces (floor, wall, bench, table)
 *   so limbs never slide during push-ups, squats, planks, or dips.
 * - Forward kinematics from joint angles.
 */

// Fixed segment lengths for standard calisthenic 2D human rig (viewBox 0 0 260 180)
export const SEGMENT_LENGTHS = {
  headRadius: 10,
  neck: 12,
  torso: 46,       // Shoulder to hip
  upperArm: 30,    // Shoulder to elbow
  forearm: 30,     // Elbow to wrist
  thigh: 42,       // Hip to knee
  shin: 42,        // Knee to ankle
  foot: 14,        // Ankle to toe
};

/**
 * Analytical Two-Bone Inverse Kinematics (IK) Solver
 *
 * @param {[number, number]} origin - [x, y] of root joint (e.g. shoulder or hip)
 * @param {[number, number]} target - [x, y] of target contact point (e.g. wrist or ankle)
 * @param {number} l1 - Length of proximal segment (e.g. upperArm or thigh)
 * @param {number} l2 - Length of distal segment (e.g. forearm or shin)
 * @param {number} bendDir - Bend direction multiplier: +1 (positive/standard bend) or -1 (inverted)
 * @returns {{ joint: [number, number], end: [number, number], reachable: boolean, distance: number }}
 */
export function solve2BoneIK(origin, target, l1, l2, bendDir = 1) {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  let dist = Math.hypot(dx, dy);

  const maxReach = l1 + l2 - 0.001;
  const minReach = Math.abs(l1 - l2) + 0.001;
  let reachable = true;

  // Clamp distance if target is out of reach or folded too tightly
  if (dist > maxReach) {
    dist = maxReach;
    reachable = false;
  } else if (dist < minReach) {
    dist = minReach;
    reachable = false;
  }

  // Base direction angle from origin to target
  const baseAngle = Math.atan2(dy, dx);

  // Law of Cosines for angle at origin between base line and proximal segment
  // cos(alpha) = (l1^2 + dist^2 - l2^2) / (2 * l1 * dist)
  const cosAlpha = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const alpha = Math.acos(cosAlpha);

  // Intermediate joint angle
  const jointAngle = baseAngle + bendDir * alpha;

  const jointX = origin[0] + l1 * Math.cos(jointAngle);
  const jointY = origin[1] + l1 * Math.sin(jointAngle);

  // Target endpoint adjusted if clamped
  const endX = origin[0] + dist * Math.cos(baseAngle);
  const endY = origin[1] + dist * Math.sin(baseAngle);

  return {
    joint: [Number(jointX.toFixed(2)), Number(jointY.toFixed(2))],
    end: [Number(endX.toFixed(2)), Number(endY.toFixed(2))],
    reachable,
    distance: dist,
  };
}

/**
 * Enforces pinned contact points (hands on floor/wall/bench, feet on floor)
 * and recalculates intermediate joints (elbows, knees) using 2-bone IK.
 *
 * @param {Object} pose - Cartesian joint coordinates { head, neck, shoulder, elbow, wrist, hip, knee, ankle }
 * @param {Object} [pins] - Contact pinning configuration
 * @param {string} [apparatus='floor'] - Apparatus context ('floor', 'wall', 'bench', 'table', 'bar', 'door')
 * @returns {Object} Corrected pose with constant limb segments and non-sliding contacts
 */
export function enforceLimbConstraintsAndPins(pose, pins = {}, apparatus = 'floor') {
  if (!pose || !pose.shoulder || !pose.hip) return pose;

  const corrected = {
    head: [...pose.head],
    neck: [...pose.neck],
    shoulder: [...pose.shoulder],
    elbow: [...pose.elbow],
    wrist: [...pose.wrist],
    hip: [...pose.hip],
    knee: [...pose.knee],
    ankle: [...pose.ankle],
  };

  const { upperArm, forearm, thigh, shin } = SEGMENT_LENGTHS;

  // 1. Arm Contact Pinning (e.g. hands pinned to floor at y=148, wall at x=38, or bench at y=118)
  const pinHands = pins.hands || (
    apparatus === 'floor' && Math.abs(pose.wrist[1] - 148) < 8 ? [pose.wrist[0], 148] :
    apparatus === 'wall' && Math.abs(pose.wrist[0] - 38) < 10 ? [38, pose.wrist[1]] :
    apparatus === 'bench' && Math.abs(pose.wrist[1] - 118) < 10 ? [pose.wrist[0], 118] :
    apparatus === 'table' && Math.abs(pose.wrist[1] - 95) < 10 ? [pose.wrist[0], 95] :
    null
  );

  if (pinHands) {
    corrected.wrist = [pinHands[0], pinHands[1]];
    // Determine bend direction from original elbow offset relative to shoulder-wrist line
    const dx = corrected.wrist[0] - corrected.shoulder[0];
    const dy = corrected.wrist[1] - corrected.shoulder[1];
    const elbowDx = pose.elbow[0] - corrected.shoulder[0];
    const elbowDy = pose.elbow[1] - corrected.shoulder[1];
    // Cross product to find which side elbow was originally on
    const cross = dx * elbowDy - dy * elbowDx;
    const bendDir = cross >= 0 ? 1 : -1;

    const armIK = solve2BoneIK(corrected.shoulder, corrected.wrist, upperArm, forearm, bendDir);
    corrected.elbow = armIK.joint;
    if (!armIK.reachable) {
      corrected.wrist = armIK.end;
    }
  }

  // 2. Leg Contact Pinning (e.g. feet pinned to floor at y=148 or bench)
  const pinFeet = pins.feet || (
    apparatus !== 'wall_handstand_hold' && apparatus !== 'wall_handstand_pushup' && Math.abs(pose.ankle[1] - 148) < 8
      ? [pose.ankle[0], 148]
      : null
  );

  if (pinFeet) {
    corrected.ankle = [pinFeet[0], pinFeet[1]];
    // Determine knee bend direction
    const dx = corrected.ankle[0] - corrected.hip[0];
    const dy = corrected.ankle[1] - corrected.hip[1];
    const kneeDx = pose.knee[0] - corrected.hip[0];
    const kneeDy = pose.knee[1] - corrected.hip[1];
    const cross = dx * kneeDy - dy * kneeDx;
    const bendDir = cross >= 0 ? 1 : -1;

    const legIK = solve2BoneIK(corrected.hip, corrected.ankle, thigh, shin, bendDir);
    corrected.knee = legIK.joint;
    if (!legIK.reachable) {
      corrected.ankle = legIK.end;
    }
  }

  return corrected;
}

/**
 * Computes Cartesian joint coordinates from root position and joint angles (Forward Kinematics)
 * with optional contact pinning via 2-bone IK.
 */
export function computePoseFromAngles({
  root = [100, 100], // Hip position by default
  angles = {
    torso: -75,       // degrees from horizontal
    neck: 0,          // relative to torso
    shoulder: 110,    // upper arm relative to torso
    elbow: 45,        // forearm relative to upper arm
    hip: 45,          // thigh relative to torso
    knee: -40,        // shin relative to thigh
    ankle: 20,        // foot relative to shin
  },
  pins = {},
  apparatus = 'floor',
}) {
  const toRad = Math.PI / 180;
  const { headRadius, neck, torso, upperArm, forearm, thigh, shin } = SEGMENT_LENGTHS;

  const hip = [root[0], root[1]];

  // Torso vector
  const torsoAngle = angles.torso * toRad;
  const shoulder = [
    hip[0] + torso * Math.cos(torsoAngle),
    hip[1] + torso * Math.sin(torsoAngle),
  ];

  // Neck and head
  const neckAngle = (angles.torso + (angles.neck || 0)) * toRad;
  const neckPos = [
    shoulder[0] + neck * Math.cos(neckAngle),
    shoulder[1] + neck * Math.sin(neckAngle),
  ];
  const headPos = [
    neckPos[0] + headRadius * Math.cos(neckAngle),
    neckPos[1] + headRadius * Math.sin(neckAngle),
  ];

  // Arm forward kinematics
  const upperArmAngle = (angles.torso + angles.shoulder) * toRad;
  let elbow = [
    shoulder[0] + upperArm * Math.cos(upperArmAngle),
    shoulder[1] + upperArm * Math.sin(upperArmAngle),
  ];
  const forearmAngle = (angles.torso + angles.shoulder + angles.elbow) * toRad;
  let wrist = [
    elbow[0] + forearm * Math.cos(forearmAngle),
    elbow[1] + forearm * Math.sin(forearmAngle),
  ];

  // Leg forward kinematics
  const thighAngle = (angles.torso + 180 + angles.hip) * toRad;
  let knee = [
    hip[0] + thigh * Math.cos(thighAngle),
    hip[1] + thigh * Math.sin(thighAngle),
  ];
  const shinAngle = (angles.torso + 180 + angles.hip + angles.knee) * toRad;
  let ankle = [
    knee[0] + shin * Math.cos(shinAngle),
    knee[1] + shin * Math.sin(shinAngle),
  ];

  const rawPose = {
    head: headPos,
    neck: neckPos,
    shoulder,
    elbow,
    wrist,
    hip,
    knee,
    ankle,
  };

  // If pins specified, enforce via 2-bone IK
  return enforceLimbConstraintsAndPins(rawPose, pins, apparatus);
}

/**
 * Biomechanical validation helper: Checks that joint positions are within reachable canvas bounds
 * and segment lengths don't undergo unnatural distortion.
 */
export function validateKinematicPose(pose, options = {}) {
  const errors = [];
  const requiredJoints = ['head', 'neck', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];

  for (const j of requiredJoints) {
    if (!pose[j] || !Array.isArray(pose[j]) || pose[j].length !== 2) {
      errors.push(`Missing or invalid coordinate for joint: ${j}`);
      continue;
    }
    const [x, y] = pose[j];
    if (isNaN(x) || isNaN(y)) {
      errors.push(`NaN coordinate detected in joint: ${j}`);
    }
    if (x < -20 || x > 280 || y < -20 || y > 200) {
      errors.push(`Joint ${j} out of standard viewBox bounds: [${x}, ${y}]`);
    }
  }

  // Segment length variance check
  const armLen = Math.hypot(pose.shoulder[0] - pose.elbow[0], pose.shoulder[1] - pose.elbow[1]) +
                 Math.hypot(pose.elbow[0] - pose.wrist[0], pose.elbow[1] - pose.wrist[1]);
  if (armLen < 15 || armLen > 92) {
    errors.push(`Arm length out of anatomical reach: ${armLen.toFixed(1)}px`);
  }

  const legLen = Math.hypot(pose.hip[0] - pose.knee[0], pose.hip[1] - pose.knee[1]) +
                 Math.hypot(pose.knee[0] - pose.ankle[0], pose.knee[1] - pose.ankle[1]);
  if (legLen < 15 || legLen > 115) {
    errors.push(`Leg length out of anatomical reach: ${legLen.toFixed(1)}px`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
