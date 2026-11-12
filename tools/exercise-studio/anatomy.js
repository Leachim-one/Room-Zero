/**
 * tools/exercise-studio/anatomy.js
 * Comprehensive Biomechanical & Anthropometric Foundation for Body Forge
 *
 * Defines:
 * 1. Anatomical Range-of-Motion (ROM) joint limit tables in degrees and radians.
 * 2. Standard human anthropometric proportions relative to total stature H.
 * 3. Prop geometry and contact constraint definitions tied to human anthropometry.
 * 4. Biomechanical validation utilities to enforce natural movement and constant bone lengths.
 */

export const ATHLETE_HEIGHT_METERS = 1.82; // Reference Stature (H = 1.82m)

/**
 * 1. Anatomical Joint Range of Motion (ROM) Limits
 * Based on American Academy of Orthopaedic Surgeons (AAOS) & Kendall et al.
 * Angles in degrees [min, max].
 */
export const JOINT_LIMITS_DEG = {
  // Cervical Spine / Neck
  neck: {
    flexion: [-15, 60],       // chin to chest: 0 to +60°, slight retraction: -15°
    lateralBend: [-45, 45],   // ear to shoulder
    rotation: [-75, 75],      // look over shoulder
  },

  // Thoracic & Lumbar Spine
  spine: {
    flexion: [-25, 75],       // extension (arching back): -25°, forward bend: +75°
    lateralBend: [-35, 35],
    rotation: [-40, 40],
  },

  // Pelvis / Sacroiliac
  pelvis: {
    anteriorTilt: [-25, 35],  // posterior tilt (-) to anterior tilt (+)
    lateralTilt: [-15, 15],
  },

  // Glenohumeral (Shoulder) Joint
  shoulder: {
    flexion: [-50, 180],      // extension behind body: -50°, overhead reach: +180°
    abduction: [-10, 180],    // adduction across chest: -10°, lateral raise to overhead: +180°
    internalRotation: [-45, 90],
    externalRotation: [-45, 90],
  },

  // Elbow Joint (Hinge)
  elbow: {
    flexion: [0, 150],        // 0° = full extension/lockout, 150° = full flexion. Hyperextension: max -3°
    hyperextension: [-4, 0],
    pronationSupination: [-90, 90], // forearm roll
  },

  // Radiocarpal (Wrist) Joint
  wrist: {
    flexion: [-75, 80],       // extension (press up): -75°, flexion: +80°
    radialUlnarDeviation: [-25, 35],
  },

  // Acetabulofemoral (Hip) Joint
  hip: {
    flexion: [-30, 135],      // extension behind body: -30°, thigh to chest: +135°
    abduction: [-20, 50],     // adduction: -20°, lateral split: +50°
    rotation: [-45, 45],      // internal/external rotation
  },

  // Tibiofemoral (Knee) Joint (Hinge)
  knee: {
    flexion: [0, 155],        // 0° = straight leg lockout, 155° = deep squat compression.
    hyperextension: [-3, 0],  // max 3° recurvatum
    axialRotation: [-15, 15], // slight rotation allowed only when knee is flexed > 30°
  },

  // Talocrural & Subtalar (Ankle) Joint
  ankle: {
    dorsiflexion: [-15, 35],  // toes pointing up: max 35°
    plantarflexion: [-10, 60],// toes pointed like gymnast: up to 60°
    inversionEversion: [-25, 25],
  },
};

/**
 * Convert degree limits to radians for fast runtime Three.js checks
 */
export const JOINT_LIMITS_RAD = Object.fromEntries(
  Object.entries(JOINT_LIMITS_DEG).map(([joint, axes]) => [
    joint,
    Object.fromEntries(
      Object.entries(axes).map(([axis, [minDeg, maxDeg]]) => [
        axis,
        [(minDeg * Math.PI) / 180, (maxDeg * Math.PI) / 180],
      ])
    ),
  ])
);

/**
 * 2. Anthropometric Proportions (Winter / Drillis & Contini Standard)
 * Expressed as fractions of total body stature H = 1.82m
 */
export const ANTHROPOMETRIC_RATIOS = {
  headAndNeck: 0.130,      // 0.237m
  trunk: 0.288,            // 0.524m (C7 to hip axis)
  pelvisHeight: 0.085,     // 0.155m
  biacromialBreadth: 0.230,// 0.419m (shoulder width)
  bitrochantericBreadth: 0.191, // 0.348m (hip width)

  // Upper Extremity
  clavicle: 0.100,         // 0.182m
  upperArm: 0.186,         // 0.339m (humerus)
  forearm: 0.146,          // 0.266m (radius/ulna)
  handLength: 0.108,       // 0.197m
  handBreadth: 0.052,      // 0.095m

  // Lower Extremity
  thigh: 0.245,            // 0.446m (femur)
  shank: 0.246,            // 0.448m (tibia/fibula)
  footHeight: 0.039,       // 0.071m (floor to malleolus center)
  footLength: 0.152,       // 0.277m (heel to toe)
  footBreadth: 0.055,      // 0.100m
};

/**
 * Segment lengths in meters for reference athlete (H = 1.82m)
 */
export const ATHLETE_SEGMENTS = Object.fromEntries(
  Object.entries(ANTHROPOMETRIC_RATIOS).map(([segment, ratio]) => [
    segment,
    ratio * ATHLETE_HEIGHT_METERS,
  ])
);

/**
 * 3. Studio Prop Dimensions & Contact Zones
 * Perfectly aligned to standard gym equipment & human anthropometry
 */
export const PROP_SPECIFICATIONS = {
  floor: {
    surfaceY: 0.00,
    frictionCoefficient: 0.85,
  },
  bench: {
    pad: {
      widthX: 0.30,          // 30 cm wide vinyl cushion
      thicknessY: 0.08,      // 8 cm thick high-density foam
      lengthZ: 1.20,         // 120 cm long
      topY: 0.44,            // standard flat utility bench height: 44 cm
      bottomY: 0.36,
      bounds: {
        minX: -0.15, maxX: 0.15,
        minY: 0.36,  maxY: 0.44,
        minZ: -0.60, maxZ: 0.60,
      },
    },
    frame: {
      spineWidth: 0.08,
      spineHeight: 0.08,
      legHeight: 0.36,
    },
  },
  table: {
    top: {
      widthX: 1.10,          // 110 cm wide sturdy tabletop
      thicknessY: 0.05,      // 5 cm thick wood
      depthZ: 0.75,          // 75 cm deep
      topY: 0.74,            // table surface height
      bottomY: 0.69,         // underside grip edge
      bounds: {
        minX: -0.55, maxX: 0.55,
        minY: 0.69,  maxY: 0.74,
        minZ: -0.375, maxZ: 0.375,
      },
    },
    clearanceY: 0.69,        // space underneath for athlete torso in inverted row
  },
  wall: {
    surfaceZ: 0.00,          // wall face at Z = 0
    baseboardHeight: 0.10,
    baseboardThickness: 0.03,
  },
  bar: {
    radius: 0.016,           // 32mm standard calisthenic bar diameter
    length: 1.30,
    center: [0, 2.15, 0],    // 2.15m height (comfortably clears 1.82m athlete with overhead reach)
    gripY: 2.15,
  },
};

/**
 * 4. Helper: Check if an angle is within bounds
 */
export function isAngleWithinLimits(angleRad, [minRad, maxRad], toleranceRad = 0.05) {
  return angleRad >= (minRad - toleranceRad) && angleRad <= (maxRad + toleranceRad);
}

/**
 * 5. Helper: Clamp angle to natural anatomical limit
 */
export function clampToAnatomicalLimit(angleRad, [minRad, maxRad]) {
  return Math.max(minRad, Math.min(maxRad, angleRad));
}

/**
 * 6. Bone Invariance Checker
 * Ensures two-bone IK never stretches or compresses real human bone lengths.
 */
export function verifyBoneLengthInvariance(pStart, pJoint, pEnd, expectedUpper, expectedLower, toleranceMeters = 0.015) {
  const actualUpper = pStart.distanceTo(pJoint);
  const actualLower = pJoint.distanceTo(pEnd);
  const upperDiff = Math.abs(actualUpper - expectedUpper);
  const lowerDiff = Math.abs(actualLower - expectedLower);

  return {
    valid: upperDiff <= toleranceMeters && lowerDiff <= toleranceMeters,
    upperDiff,
    lowerDiff,
    actualUpper,
    actualLower,
  };
}
