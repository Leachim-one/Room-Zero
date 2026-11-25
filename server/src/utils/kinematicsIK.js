/**
 * kinematicsIK.js (Server utility)
 * Biomechanical 2D Kinematics and Analytical Two-Bone Inverse Kinematics (IK) Engine.
 */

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

export function solve2BoneIK(origin, target, l1, l2, bendDir = 1) {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  let dist = Math.hypot(dx, dy);

  const maxReach = l1 + l2 - 0.001;
  const minReach = Math.abs(l1 - l2) + 0.001;
  let reachable = true;

  if (dist > maxReach) {
    dist = maxReach;
    reachable = false;
  } else if (dist < minReach) {
    dist = minReach;
    reachable = false;
  }

  const baseAngle = Math.atan2(dy, dx);
  const cosAlpha = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const alpha = Math.acos(cosAlpha);

  const jointAngle = baseAngle + bendDir * alpha;

  const jointX = origin[0] + l1 * Math.cos(jointAngle);
  const jointY = origin[1] + l1 * Math.sin(jointAngle);

  const endX = origin[0] + dist * Math.cos(baseAngle);
  const endY = origin[1] + dist * Math.sin(baseAngle);

  return {
    joint: [Number(jointX.toFixed(2)), Number(jointY.toFixed(2))],
    end: [Number(endX.toFixed(2)), Number(endY.toFixed(2))],
    reachable,
    distance: dist,
  };
}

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

  const pinHands = pins.hands || (
    apparatus === 'floor' && Math.abs(pose.wrist[1] - 148) < 8 ? [pose.wrist[0], 148] :
    apparatus === 'wall' && Math.abs(pose.wrist[0] - 38) < 10 ? [38, pose.wrist[1]] :
    apparatus === 'bench' && Math.abs(pose.wrist[1] - 118) < 10 ? [pose.wrist[0], 118] :
    apparatus === 'table' && Math.abs(pose.wrist[1] - 95) < 10 ? [pose.wrist[0], 95] :
    null
  );

  if (pinHands) {
    corrected.wrist = [pinHands[0], pinHands[1]];
    const dx = corrected.wrist[0] - corrected.shoulder[0];
    const dy = corrected.wrist[1] - corrected.shoulder[1];
    const elbowDx = pose.elbow[0] - corrected.shoulder[0];
    const elbowDy = pose.elbow[1] - corrected.shoulder[1];
    const cross = dx * elbowDy - dy * elbowDx;
    const bendDir = cross >= 0 ? 1 : -1;

    const armIK = solve2BoneIK(corrected.shoulder, corrected.wrist, upperArm, forearm, bendDir);
    corrected.elbow = armIK.joint;
    if (!armIK.reachable) {
      corrected.wrist = armIK.end;
    }
  }

  const pinFeet = pins.feet || (
    apparatus !== 'wall_handstand_hold' && apparatus !== 'wall_handstand_pushup' && Math.abs(pose.ankle[1] - 148) < 8
      ? [pose.ankle[0], 148]
      : null
  );

  if (pinFeet) {
    corrected.ankle = [pinFeet[0], pinFeet[1]];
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

export function validateKinematicPose(pose) {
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
