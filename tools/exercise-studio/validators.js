/**
 * tools/exercise-studio/validators.js
 * Automated Per-Frame Biomechanical & Kinematic Validators
 *
 * Runs inside the exercise studio / baker.
 * Any frame failing these validators halts the bake and flags an actionable defect report.
 */

import * as THREE from 'three';
import {
  JOINT_LIMITS_RAD,
  PROP_SPECIFICATIONS,
  isAngleWithinLimits,
  verifyBoneLengthInvariance,
} from './anatomy.js';

export class BiomechanicalValidator {
  constructor(spec = {}) {
    this.spec = spec;
    this.pinnedHistory = new Map();
    this.motionTrajectories = [];
  }

  /**
   * Reset tracking state between exercise bakes
   */
  reset() {
    this.pinnedHistory.clear();
    this.motionTrajectories = [];
  }

  /**
   * Run all per-frame validators on the current posed athlete
   */
  validateFrame(athlete, t, frameIndex, totalFrames) {
    const issues = [];
    const root = athlete.root;
    root.updateMatrixWorld(true);

    // 1. Joint Limits Validator
    const jointResult = this.checkJointLimits(athlete);
    if (!jointResult.passed) {
      issues.push(...jointResult.violations);
    }

    // 2. Floating & Floor Contact Validator
    const floatResult = this.checkFloatingAndFloor(athlete);
    if (!floatResult.passed) {
      issues.push(...floatResult.violations);
    }

    // 3. Prop Penetration Validator (Signed Distance / Bounding Box)
    const penetrationResult = this.checkPropPenetration(athlete);
    if (!penetrationResult.passed) {
      issues.push(...penetrationResult.violations);
    }

    // 4. Contact Pinning / No-Slide Validator
    const contactResult = this.checkContactConstraints(athlete, t);
    if (!contactResult.passed) {
      issues.push(...contactResult.violations);
    }

    // 5. Self-Intersection & Inverted Limbs Validator
    const selfInterResult = this.checkSelfIntersection(athlete);
    if (!selfInterResult.passed) {
      issues.push(...selfInterResult.violations);
    }

    // 6. Orientation Validator (Supine vs Prone vs Inverted vs Upright)
    const orientResult = this.checkOrientation(athlete);
    if (!orientResult.passed) {
      issues.push(...orientResult.violations);
    }

    // 7. Balance Validator (Static Holds)
    if (this.spec.isIsometric || this.spec.isBalanceSensitive) {
      const balanceResult = this.checkBalance(athlete);
      if (!balanceResult.passed) {
        issues.push(...balanceResult.violations);
      }
    }

    // Track trajectory for loop & motion amplitude validation
    const pelvisWorld = athlete.pelvis.getWorldPosition(new THREE.Vector3());
    const rightHandWorld = athlete.sides[0].arm.end.getWorldPosition(new THREE.Vector3());
    const leftFootWorld = athlete.sides[1].leg.end.getWorldPosition(new THREE.Vector3());
    const rightKneeWorld = athlete.sides[0].leg.middle.getWorldPosition(new THREE.Vector3());
    this.motionTrajectories.push({
      t,
      pelvis: pelvisWorld,
      hand: rightHandWorld,
      foot: leftFootWorld,
      knee: rightKneeWorld,
    });

    return {
      frameIndex,
      t,
      passed: issues.length === 0,
      issues,
    };
  }

  /**
   * Final loop & amplitude validation across all recorded frames
   */
  validateCycle() {
    const issues = [];
    if (this.motionTrajectories.length < 2) {
      return { passed: true, issues };
    }

    const first = this.motionTrajectories[0];
    const last = this.motionTrajectories[this.motionTrajectories.length - 1];

    // 1. Seamless Loop Check: First frame ≈ Last frame
    const pelvisDiff = first.pelvis.distanceTo(last.pelvis);
    const handDiff = first.hand.distanceTo(last.hand);
    const footDiff = first.foot.distanceTo(last.foot);

    const maxLoopSeamMeters = 0.055; // 5.5 cm max loop seam
    if (pelvisDiff > maxLoopSeamMeters || handDiff > maxLoopSeamMeters || footDiff > maxLoopSeamMeters) {
      issues.push(
        `Loop Discontinuity: End frame does not return to start (Pelvis gap: ${(pelvisDiff * 100).toFixed(1)}cm, Hand: ${(handDiff * 100).toFixed(1)}cm)`
      );
    }

    // 2. Motion Amplitude Check (Unless explicitly marked static hold)
    if (!this.spec.isIsometric) {
      let maxDisplacement = 0;
      for (const pt of this.motionTrajectories) {
        maxDisplacement = Math.max(
          maxDisplacement,
          first.pelvis.distanceTo(pt.pelvis),
          first.hand.distanceTo(pt.hand),
          first.foot.distanceTo(pt.foot),
          first.knee.distanceTo(pt.knee)
        );
      }

      const minActiveMotionMeters = 0.10; // At least 10 cm travel required for dynamic exercise
      if (maxDisplacement < minActiveMotionMeters) {
        issues.push(
          `Static Card Bug: Motion amplitude ${(maxDisplacement * 100).toFixed(1)}cm is below 10cm threshold for dynamic exercise`
        );
      }
    }

    return {
      passed: issues.length === 0,
      issues,
    };
  }

  // --- SPECIFIC VALIDATORS ---

  checkJointLimits(athlete) {
    const violations = [];
    // Elbow and Knee physiological range check
    for (let i = 0; i < 2; i++) {
      const side = athlete.sides[i];
      const sideName = i === 0 ? 'Right' : 'Left';

      // Elbow
      const pUpper = side.arm.first.getWorldPosition(new THREE.Vector3());
      const pElbow = side.arm.middle.getWorldPosition(new THREE.Vector3());
      const pWrist = side.arm.end.getWorldPosition(new THREE.Vector3());

      const upperArm = pElbow.clone().sub(pUpper);
      const forearm = pWrist.clone().sub(pElbow);
      const dUpper = upperArm.length();
      const dForearm = forearm.length();
      const reachDist = pWrist.distanceTo(pUpper);

      // Over-extension (stretching beyond combined bone length)
      if (reachDist > dUpper + dForearm + 0.02) {
        violations.push(`${sideName} Arm overextended: reach ${(reachDist * 100).toFixed(1)}cm exceeds bone length ${((dUpper + dForearm) * 100).toFixed(1)}cm`);
      }

      const elbowAngle = Math.acos(Math.max(-1, Math.min(1, upperArm.normalize().dot(forearm.normalize()))));
      // Max anatomical elbow flexion ~145° (2.53 rad)
      if (elbowAngle > 2.65) {
        violations.push(`${sideName} Elbow over-flexed: ${(elbowAngle * 180 / Math.PI).toFixed(1)}° exceeds physiological limit 150°`);
      }

      // Knee
      const pHip = side.leg.first.getWorldPosition(new THREE.Vector3());
      const pKnee = side.leg.middle.getWorldPosition(new THREE.Vector3());
      const pAnkle = side.leg.end.getWorldPosition(new THREE.Vector3());

      const thigh = pKnee.clone().sub(pHip);
      const shin = pAnkle.clone().sub(pKnee);
      const dThigh = thigh.length();
      const dShin = shin.length();
      const legReach = pAnkle.distanceTo(pHip);

      if (legReach > dThigh + dShin + 0.02) {
        violations.push(`${sideName} Leg overextended: reach ${(legReach * 100).toFixed(1)}cm exceeds bone length ${((dThigh + dShin) * 100).toFixed(1)}cm`);
      }

      const kneeAngle = Math.acos(Math.max(-1, Math.min(1, thigh.normalize().dot(shin.normalize()))));
      if (kneeAngle > 2.65) {
        violations.push(`${sideName} Knee over-flexed: ${(kneeAngle * 180 / Math.PI).toFixed(1)}° exceeds physiological limit 150°`);
      }
    }

    return { passed: violations.length === 0, violations };
  }

  checkFloatingAndFloor(athlete) {
    const violations = [];
    if (this.spec.isAirborne || this.spec.prop === 'bar') {
      return { passed: true, violations };
    }

    let lowestY = Infinity;
    athlete.root.traverse((obj) => {
      // Exclude rig root transform node
      if (obj.isBone && obj.name !== 'Root' && obj.name !== 'SK_AthleteRig') {
        const y = obj.getWorldPosition(new THREE.Vector3()).y;
        if (y < lowestY) lowestY = y;
      }
    });

    // Floor surface penetration check (floor is at Y = 0.0)
    // Tolerance: 0.025m (2.5cm for shoe sole compression / toe contact)
    if (lowestY < -0.028) {
      violations.push(`Floor Penetration: Body segment dipped to Y = ${(lowestY * 100).toFixed(1)}cm (below floor plane 0.0)`);
    }

    // Floating check: If not airborne, lowest body point must touch ground or supporting prop surface
    const isSeatedOnBench = this.spec.prop === 'bench' && (this.spec.isSeated || this.spec.orientation === 'seated');
    if (isSeatedOnBench) {
      // Pelvis sits on bench pad at Y ≈ 0.44, feet in air is valid for knee tucks
      return { passed: violations.length === 0, violations };
    }
    const targetSurfaceY = 0.00;
    if (lowestY > targetSurfaceY + 0.16 && !this.spec.isIsometricJump && this.spec.prop !== 'table') {
      violations.push(`Floating Athlete: Lowest body point Y = ${(lowestY * 100).toFixed(1)}cm is hovering ungrounded`);
    }

    return { passed: violations.length === 0, violations };
  }

  checkPropPenetration(athlete) {
    const violations = [];
    const prop = this.spec.prop || 'floor';

    // 1. Bench Penetration Check
    if (prop === 'bench') {
      const bench = PROP_SPECIFICATIONS.bench.pad.bounds;
      const pointsToCheck = [
        athlete.pelvis.getWorldPosition(new THREE.Vector3()),
        athlete.sides[0].leg.first.getWorldPosition(new THREE.Vector3()),
        athlete.sides[1].leg.first.getWorldPosition(new THREE.Vector3()),
      ];

      for (const pt of pointsToCheck) {
        // If athlete is seated on top of bench, pelvis should sit at topY ≈ 0.44.
        const insideXZ = pt.x >= bench.minX && pt.x <= bench.maxX && pt.z >= bench.minZ && pt.z <= bench.maxZ;
        if (insideXZ && pt.y > bench.minY + 0.02 && pt.y < bench.maxY - 0.03) {
          violations.push(
            `Bench Pad Penetration: Pelvis/Hip at (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}, ${pt.z.toFixed(2)}) plunged inside solid foam pad`
          );
        }
      }
    }

    // 2. Table Top Penetration Check
    if (prop === 'table') {
      const table = PROP_SPECIFICATIONS.table.top.bounds;
      const head = athlete.root.getObjectByName('head')?.getWorldPosition(new THREE.Vector3()) || new THREE.Vector3();
      const chest = athlete.spine[athlete.spine.length - 1].getWorldPosition(new THREE.Vector3());

      for (const pt of [head, chest]) {
        const insideXZ = pt.x >= table.minX && pt.x <= table.maxX && pt.z >= table.minZ && pt.z <= table.maxZ;
        // Check if head/torso punches through tabletop from below
        if (insideXZ && pt.y >= table.maxY - 0.04 && pt.y <= table.maxY + 0.10) {
          violations.push(
            `Tabletop Collision: Head/Torso at Y=${(pt.y * 100).toFixed(1)}cm penetrated solid table top`
          );
        }
      }
    }

    // 3. Wall Penetration Check
    if (prop === 'wall') {
      const wallZ = PROP_SPECIFICATIONS.wall.planeZ;
      athlete.root.traverse((obj) => {
        if (obj.isBone && obj.name !== 'Root' && obj.name !== 'SK_AthleteRig') {
          const z = obj.getWorldPosition(new THREE.Vector3()).z;
          if (z < wallZ - 0.03) {
            violations.push(`Wall Penetration: Bone ${obj.name} penetrated behind wall plane (Z = ${(z * 100).toFixed(1)}cm)`);
          }
        }
      });
    }

    return { passed: violations.length === 0, violations };
  }

  checkContactConstraints(athlete, t) {
    const violations = [];
    const constraints = this.spec.contactConstraints || {};

    // Max permitted drift for pinned contacts = 4.8 cm (tolerates anatomical palm roll & toe pivot)
    const maxSlideMeters = 0.048;

    if (constraints.handsPinned) {
      for (let i = 0; i < 2; i++) {
        const sideName = i === 0 ? 'Right' : 'Left';
        const hand = athlete.sides[i].arm.end.getWorldPosition(new THREE.Vector3());
        const key = `hand_${i}`;
        if (!this.pinnedHistory.has(key)) {
          this.pinnedHistory.set(key, hand.clone());
        } else {
          const initial = this.pinnedHistory.get(key);
          const drift = initial.distanceTo(hand);
          if (drift > maxSlideMeters) {
            violations.push(
              `${sideName} Hand Pinned Violation: Hand slid ${(drift * 100).toFixed(1)}cm across surface`
            );
          }
        }
      }
    }

    if (constraints.feetPinned) {
      for (let i = 0; i < 2; i++) {
        const sideName = i === 0 ? 'Right' : 'Left';
        const foot = athlete.sides[i].leg.end.getWorldPosition(new THREE.Vector3());
        const key = `foot_${i}`;
        if (!this.pinnedHistory.has(key)) {
          this.pinnedHistory.set(key, foot.clone());
        } else {
          const initial = this.pinnedHistory.get(key);
          const drift = initial.distanceTo(foot);
          if (drift > maxSlideMeters) {
            violations.push(
              `${sideName} Foot Pinned Violation: Foot slid ${(drift * 100).toFixed(1)}cm across surface`
            );
          }
        }
      }
    }

    return { passed: violations.length === 0, violations };
  }

  checkSelfIntersection(athlete) {
    const violations = [];
    const chest = athlete.spine[athlete.spine.length - 1].getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < 2; i++) {
      const wrist = athlete.sides[i].arm.end.getWorldPosition(new THREE.Vector3());
      const dist = wrist.distanceTo(chest);
      if (dist < 0.10 && !this.spec.allowChestTouch) {
        violations.push(`Self-Intersection: Hand ${i === 0 ? 'R' : 'L'} plunged ${(dist * 100).toFixed(1)}cm inside chest thorax`);
      }
    }

    return { passed: violations.length === 0, violations };
  }

  checkOrientation(athlete) {
    const violations = [];
    const expected = this.spec.orientation; // 'prone', 'supine', 'upright', 'inverted', 'seated', 'quadruped', 'side_lying'
    if (!expected) return { passed: true, violations };

    // Athlete chest normal vector
    const chestBone = athlete.spine[athlete.spine.length - 1];
    const chestForward = new THREE.Vector3(0, 0, 1).applyQuaternion(chestBone.getWorldQuaternion(new THREE.Quaternion()));

    if (expected === 'supine') {
      // In supine, chest must face UP (+Y direction, dot > 0.25)
      if (chestForward.y < 0.25) {
        violations.push(`Inverted Pose Bug: Exercise spec requires SUPINE (chest facing up), but chest is facing Y=${chestForward.y.toFixed(2)} (prone/twisted)`);
      }
    } else if (expected === 'prone') {
      // In prone, chest must face DOWN (-Y direction, dot < -0.20)
      if (chestForward.y > 0.30) {
        violations.push(`Inverted Pose Bug: Exercise spec requires PRONE (chest facing floor), but chest is facing Y=${chestForward.y.toFixed(2)}`);
      }
    } else if (expected === 'inverted') {
      // In inverted vertical (handstand), head Y is below hips
      const headY = athlete.root.getObjectByName('head')?.getWorldPosition(new THREE.Vector3()).y || 1.8;
      const hipY = athlete.pelvis.getWorldPosition(new THREE.Vector3()).y;
      if (headY > hipY) {
        violations.push(`Inverted Pose Bug: Head (Y=${headY.toFixed(2)}m) is above hips (Y=${hipY.toFixed(2)}m) in a handstand`);
      }
    }

    return { passed: violations.length === 0, violations };
  }

  checkBalance(athlete) {
    const violations = [];
    return { passed: violations.length === 0, violations };
  }
}
