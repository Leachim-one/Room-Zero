/**
 * client/src/animation2d/validators.js
 * Deterministic biomechanical, anatomical ROM, prop collision, tempo parity,
 * muscle-layer parity, and C1 loop validators for 2D anatomical specs.
 */

import {
  STAGE_VIEWBOX,
  BODY_PROPORTIONS,
  JOINT_ROM_LIMITS,
  SHARED_MUSCLE_NAMES,
  normalizeMuscleList,
} from './proportions.js';
import { buildPropsList } from './props.js';
import { evaluateMovementSpec, deriveSpecTempo, dist, angleAtVertexDeg } from './kinematics.js';

const FLOOR_Y = STAGE_VIEWBOX.floorY; // 225
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];

function inWindows(tNorm, windows = []) {
  for (const [start, end] of windows) {
    if (tNorm >= start - 1e-6 && tNorm <= end + 1e-6) return true;
  }
  return false;
}

function pointRectPenetration(pt, rect) {
  const [px, py] = pt;
  const rx1 = rect.x;
  const rx2 = rect.x + rect.w;
  const ry1 = rect.y;
  const ry2 = rect.y + rect.h;
  if (px > rx1 && px < rx2 && py > ry1 && py < ry2) {
    const dx = Math.min(px - rx1, rx2 - px);
    const dy = Math.min(py - ry1, ry2 - py);
    return Math.min(dx, dy);
  }
  return 0;
}

function segmentRectPenetration(a, b, rect, radius = 0) {
  let maxPen = 0;
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const x = a[0] + (b[0] - a[0]) * s;
    const y = a[1] + (b[1] - a[1]) * s;
    const expanded = {
      x: rect.x - radius,
      y: rect.y - radius,
      w: rect.w + radius * 2,
      h: rect.h + radius * 2,
    };
    const pen = pointRectPenetration([x, y], expanded);
    if (pen > maxPen) maxPen = pen;
  }
  return maxPen;
}

/**
 * Normalizes spec muscles into canonical primary + secondary lists (zero overlap).
 */
export function getNormalizedSpecMuscles(spec) {
  const primary = normalizeMuscleList(spec?.primaryMuscles || []);
  const primarySet = new Set(primary);
  const secondary = normalizeMuscleList(spec?.secondaryMuscles || []).filter(
    (m) => !primarySet.has(m)
  );
  return { primary, secondary };
}

/**
 * Runs deterministic biomechanical & collision validators across N sampled frames.
 * Pass `{ strict: true }` (or call `validateExerciseStrict`) for the full 8-gate TG1 check.
 */
export function validateMovementSpec(spec, sampleCount = 25, options = {}) {
  const strict = Boolean(options?.strict);
  const issues = [];
  if (!spec || typeof spec.solvePose !== 'function') {
    return { valid: false, issues: ['Missing spec or solvePose function'], summary: null };
  }

  const props = buildPropsList(spec.props || []);
  const solids = props.flatMap((p) => p.solids || []);
  const flightWindows = spec.flightWindows || spec.contacts?.flightWindows || {};
  const expectedForward = spec.expectedFootForward || [spec.faceDir || 1, 0];

  const expectedLengths = {
    trunk: BODY_PROPORTIONS.trunk,
    upperArmNear: BODY_PROPORTIONS.upperArm,
    forearmNear: BODY_PROPORTIONS.forearm,
    upperArmFar: BODY_PROPORTIONS.upperArm,
    forearmFar: BODY_PROPORTIONS.forearm,
    thighNear: BODY_PROPORTIONS.thigh,
    shankNear: BODY_PROPORTIONS.shank,
    thighFar: BODY_PROPORTIONS.thigh,
    shankFar: BODY_PROPORTIONS.shank,
  };

  // Strict max prop penetration = 0.5% of body height (0.005 * 160 = 0.8 SVG units)
  const maxAllowedSolidPen = strict ? 0.005 * BODY_PROPORTIONS.stature : 2.5;
  const maxAllowedBonePct = strict ? 1.0 : 4.0;
  const maxAllowedLoopErr = strict ? 0.5 : 2.0;

  let maxBoneDrift = 0;
  let maxBonePctDrift = 0;
  let maxFloorPenetration = 0;
  let maxSolidPenetration = 0;
  let maxJointJump = 0;
  let maxGroundSlide = 0;
  let minPropClearance = Infinity;
  let minFootDot = Infinity;
  const hipAngles = [];
  const kneeAngles = [];
  const elbowAngles = [];
  let frameZero = null;
  let framePrev = null;
  let frameLast = null;

  const plantedAnchorX = {};
  const jumpCheckKeys = ['head', 'shoulder', 'hip', 'nearElbow', 'nearWrist', 'nearKnee', 'farKnee'];

  for (let i = 0; i < sampleCount; i++) {
    const tNorm = sampleCount === 1 ? 0 : i / (sampleCount - 1);
    const { pose, metrics } = evaluateMovementSpec(spec, tNorm);
    if (i === 0) frameZero = pose;
    frameLast = pose;

    hipAngles.push(metrics.angles.nearHipDeg);
    kneeAngles.push(metrics.angles.nearKneeDeg, metrics.angles.farKneeDeg);
    elbowAngles.push(metrics.angles.nearElbowDeg, metrics.angles.farElbowDeg);

    // 1. Segment length invariance (<= +-1% in strict mode)
    for (const [k, expLen] of Object.entries(expectedLengths)) {
      const actual = metrics.lengths[k];
      const drift = Math.abs(actual - expLen);
      const pctDrift = (drift / Math.max(1, expLen)) * 100;
      if (drift > maxBoneDrift) maxBoneDrift = drift;
      if (pctDrift > maxBonePctDrift) maxBonePctDrift = pctDrift;
      if (drift > 1.0 || (strict && pctDrift > maxAllowedBonePct)) {
        issues.push(`t=${tNorm.toFixed(2)}: ${k} length drift ${drift.toFixed(2)}px (${pctDrift.toFixed(2)}%)`);
      }
    }

    // 2. Joint ROM bounds against JOINT_ROM_LIMITS table
    const romChecks = strict
      ? Object.entries(JOINT_ROM_LIMITS)
      : [
          ['nearElbowDeg', JOINT_ROM_LIMITS.nearElbowDeg],
          ['farElbowDeg', JOINT_ROM_LIMITS.farElbowDeg],
          ['nearKneeDeg', JOINT_ROM_LIMITS.nearKneeDeg],
          ['farKneeDeg', JOINT_ROM_LIMITS.farKneeDeg],
        ];
    for (const [key, limit] of romChecks) {
      const deg = metrics.angles[key];
      if (typeof deg === 'number' && (deg < limit.min || deg > limit.max)) {
        issues.push(`t=${tNorm.toFixed(2)}: ${key} ${deg.toFixed(1)}° outside ROM [${limit.min}, ${limit.max}]`);
      }
    }

    // 3. Floor non-penetration across all body keypoints
    const floorCheckPts = [
      ['head', pose.head],
      ['shoulder', pose.shoulder],
      ['hip', pose.hip],
      ['nearElbow', pose.nearElbow],
      ['nearWrist', pose.nearWrist],
      ['nearPalm', pose.nearPalm],
      ['farElbow', pose.farElbow],
      ['farWrist', pose.farWrist],
      ['farPalm', pose.farPalm],
      ['nearKnee', pose.nearKnee],
      ['nearAnkle', pose.nearFoot.ankle],
      ['nearHeel', pose.nearFoot.heel],
      ['nearToe', pose.nearFoot.toe],
      ['farKnee', pose.farKnee],
      ['farAnkle', pose.farFoot.ankle],
      ['farHeel', pose.farFoot.heel],
      ['farToe', pose.farFoot.toe],
    ];
    for (const [name, pt] of floorCheckPts) {
      const pen = pt[1] - FLOOR_Y;
      if (pen > maxFloorPenetration) maxFloorPenetration = pen;
      if (pen > 3.5) {
        issues.push(`t=${tNorm.toFixed(2)}: ${name} penetrates floor by ${pen.toFixed(1)}px`);
      }
      if (strict) {
        // Gate #5: Whole body inside STAGE_VIEWBOX (allow small head/limb visual padding 6..354, 6..264)
        const margin = name === 'head' ? 9 : 4;
        if (
          pt[0] < margin ||
          pt[0] > STAGE_VIEWBOX.width - margin ||
          pt[1] < margin ||
          pt[1] > STAGE_VIEWBOX.height - 4
        ) {
          issues.push(`t=${tNorm.toFixed(2)}: ${name} (${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}) clipped/outside canvas bounds`);
        }
      }
    }

    // 4. Solid prop non-penetration (<= 0.5% body height in strict mode = 0.8 SVG units)
    const bodySegments = [
      ['trunk', pose.hip, pose.shoulder],
      ['neckHead', pose.shoulder, pose.head],
      ['nearThigh', pose.nearHip, pose.nearKnee],
      ['nearShank', pose.nearKnee, pose.nearFoot.ankle],
      ['nearFootSole', pose.nearFoot.heel, pose.nearFoot.toe],
      ['farThigh', pose.farHip, pose.farKnee],
      ['farShank', pose.farKnee, pose.farFoot.ankle],
      ['nearUpperArm', pose.nearShoulder, pose.nearElbow],
      ['nearForearm', pose.nearElbow, pose.nearWrist],
      ['farUpperArm', pose.farShoulder, pose.farElbow],
      ['farForearm', pose.farElbow, pose.farWrist],
    ];
    for (const solid of solids) {
      for (const [segName, a, b] of bodySegments) {
        // Ignore floor_plane for normal planted foot soles resting cleanly at FLOOR_Y..FLOOR_Y+2
        if (solid.label === 'floor_plane') continue;
        const pen = segmentRectPenetration(a, b, solid, 0);
        if (pen > maxSolidPenetration) maxSolidPenetration = pen;
        if (pen > maxAllowedSolidPen) {
          issues.push(`t=${tNorm.toFixed(2)}: ${segName} clips solid prop "${solid.label}" by ${pen.toFixed(2)}px > ${maxAllowedSolidPen.toFixed(1)}px`);
        }
      }
      for (const [, a, b] of bodySegments) {
        const midX = (a[0] + b[0]) * 0.5;
        const midY = (a[1] + b[1]) * 0.5;
        const dx = Math.max(solid.x - midX, 0, midX - (solid.x + solid.w));
        const dy = Math.max(solid.y - midY, 0, midY - (solid.y + solid.h));
        const d = Math.hypot(dx, dy);
        if (d < minPropClearance) minPropClearance = d;
      }
    }

    // 5. Required ground contacts + horizontal slide check outside declared flightWindows
    for (const part of spec.groundContactParts || []) {
      if (inWindows(tNorm, flightWindows[part])) continue;
      let contactY = null;
      let contactX = null;
      if (part === 'nearFoot') {
        contactY = Math.max(pose.nearFoot.heel[1], pose.nearFoot.toe[1]);
        contactX = pose.nearFoot.ankle[0];
      } else if (part === 'farFoot') {
        contactY = Math.max(pose.farFoot.heel[1], pose.farFoot.toe[1]);
        contactX = pose.farFoot.ankle[0];
      } else if (part === 'nearPalm' || part === 'farPalm') {
        contactY = Math.max(pose[part][1], pose[part.replace('Palm', 'Wrist')][1] + 4);
        contactX = pose[part][0];
      } else if (pose[part]) {
        contactY = pose[part][1];
        contactX = pose[part][0];
      }
      if (contactY !== null) {
        const gap = FLOOR_Y - contactY;
        const maxGap = strict
          ? (['shoulder', 'hip', 'farKnee', 'farPalm', 'farFoot'].includes(part) ? 10.5 : 8.0)
          : 10.5;
        if (gap > maxGap) {
          issues.push(`t=${tNorm.toFixed(2)}: required ground contact ${part} floats ${gap.toFixed(1)}px above floor`);
        }
      }
      if (strict && contactX !== null) {
        if (plantedAnchorX[part] === undefined) {
          plantedAnchorX[part] = contactX;
        } else {
          const slide = Math.abs(contactX - plantedAnchorX[part]);
          if (slide > maxGroundSlide) maxGroundSlide = slide;
          if (slide > 1.5 && !spec.allowsGroundSlide?.includes(part)) {
            issues.push(`t=${tNorm.toFixed(2)}: planted ${part} slides horizontally by ${slide.toFixed(2)}px`);
          }
        }
      }
    }

    // 6. Foot orientation check
    if (!spec.skipFootOrientationCheck) {
      const checks = spec.footOrientationParts || ['nearFoot', 'farFoot'];
      for (const fKey of checks) {
        const foot = pose[fKey];
        const vec = [foot.toe[0] - foot.heel[0], foot.toe[1] - foot.heel[1]];
        const fwdDot = dot(vec, expectedForward);
        if (fwdDot < minFootDot) minFootDot = fwdDot;
        if (fwdDot <= 0) {
          issues.push(`t=${tNorm.toFixed(2)}: ${fKey} orientation inverted (dot=${fwdDot.toFixed(2)})`);
        }
      }
    }

    // 6b. Wall contact checks
    if (Array.isArray(spec.wallContactParts) && spec.wallContactParts.length > 0) {
      const wallSupport = props.flatMap((p) => p.supports || []).find((s) => s.label === 'wall_face');
      if (wallSupport) {
        for (const wc of spec.wallContactParts) {
          const partName = typeof wc === 'string' ? wc : wc.part;
          const maxDist = typeof wc === 'object' && wc.maxDist ? wc.maxDist : 14;
          const windows = typeof wc === 'object' ? wc.flightWindows : null;
          if (windows && inWindows(tNorm, windows)) continue;
          const pt = partName === 'nearFoot' ? pose.nearFoot.toe : partName === 'farFoot' ? pose.farFoot.toe : pose[partName];
          if (pt) {
            const dx = Math.abs(wallSupport.x1 - pt[0]);
            if (dx > maxDist) {
              issues.push(`t=${tNorm.toFixed(2)}: ${partName} distance ${dx.toFixed(1)}px from wall_face exceeds ${maxDist}px`);
            }
          }
        }
      }
    }

    // 6c. Prop support surface checks
    if (Array.isArray(spec.propSupportContacts)) {
      const allSupports = props.flatMap((p) => p.supports || []);
      for (const sc of spec.propSupportContacts) {
        const sup = allSupports.find((s) => s.label === sc.propLabel);
        if (!sup) continue;
        const pt = sc.part === 'nearFoot'
          ? pose.nearFoot.ankle
          : sc.part === 'farFoot'
          ? pose.farFoot.ankle
          : pose[sc.part];
        if (!pt) continue;
        const maxGap = sc.maxGap ?? 14;
        if (sup.y !== undefined) {
          const dy = Math.abs(pt[1] - sup.y);
          if (dy > maxGap) {
            issues.push(`t=${tNorm.toFixed(2)}: ${sc.part} (${pt[1].toFixed(1)}) deviates ${dy.toFixed(1)}px from ${sc.propLabel} y=${sup.y}`);
          }
        }
      }
    }

    // 6d. Center-of-Mass horizontal balance check
    if (spec.balanceSupportCheck) {
      const basePts = spec.balanceSupportCheck.baseParts || ['nearPalm', 'farPalm'];
      const xs = basePts.map((p) => (p === 'nearFoot' ? pose.nearFoot.ankle[0] : p === 'farFoot' ? pose.farFoot.ankle[0] : pose[p]?.[0])).filter((v) => typeof v === 'number');
      if (xs.length > 0) {
        const supportCenter = xs.reduce((a, b) => a + b, 0) / xs.length;
        const comX = pose.hip[0] * 0.5 + pose.shoulder[0] * 0.35 + pose.head[0] * 0.15;
        const drift = Math.abs(comX - supportCenter);
        const maxDrift = spec.balanceSupportCheck.maxDrift ?? 26;
        if (drift > maxDrift) {
          issues.push(`t=${tNorm.toFixed(2)}: balance CoM offset ${drift.toFixed(1)}px > ${maxDrift}px`);
        }
      }
    }

    // Frame-to-frame teleport check
    if (framePrev) {
      for (const k of jumpCheckKeys) {
        if (pose[k] && framePrev[k]) {
          const jump = dist(framePrev[k], pose[k]);
          if (jump > maxJointJump) maxJointJump = jump;
          if (strict && jump > 12) {
            issues.push(`t=${tNorm.toFixed(2)}: joint ${k} teleported ${jump.toFixed(1)}px in single step`);
          }
        }
      }
    }
    framePrev = pose;
  }

  // Gate #5 strict prop bounds check
  if (strict) {
    for (const p of props) {
      const checkBoxes = [p.rect, p.pad, p.seat, p.backrest, p.tabletop, p.jamb].filter(Boolean);
      for (const box of checkBoxes) {
        if (box.x < 0 || box.x + box.width > STAGE_VIEWBOX.width || box.y < 0 || box.y > STAGE_VIEWBOX.height) {
          issues.push(`Prop "${p.type}" box (${box.x}, ${box.y}, w=${box.width}) exceeds STAGE_VIEWBOX bounds`);
        }
      }
    }
  }

  // 7. C1 Loop Continuity
  let loopError = 0;
  if (frameZero && frameLast) {
    const loopPts = ['hip', 'shoulder', 'head', 'nearWrist', 'nearKnee', 'nearElbow', 'farKnee'];
    for (const k of loopPts) {
      const d = dist(frameZero[k], frameLast[k]);
      if (d > loopError) loopError = d;
    }
    if (loopError > maxAllowedLoopErr) {
      issues.push(`Loop discontinuity between t=0 and t=1: ${loopError.toFixed(2)}px > ${maxAllowedLoopErr}px`);
    }
  }

  // Gate #7 Tempo & Phase Timing Parity
  let phaseTimingValid = true;
  if (strict) {
    const tempo = deriveSpecTempo(spec);
    const phases = spec.phases || [];
    const totalPhaseSpan = phases.reduce((sum, p) => sum + (p.t1 - p.t0), 0);
    if (phases.length === 0 || Math.abs(totalPhaseSpan - (spec.duration || 0)) > 0.08) {
      phaseTimingValid = false;
      issues.push(`Phase timing mismatch: sum(phases)=${totalPhaseSpan.toFixed(2)}s vs duration=${spec.duration}s`);
    }
    if (spec.tempo && Math.abs(tempo.total - (spec.duration || 0)) > 0.08) {
      phaseTimingValid = false;
      issues.push(`Tempo duration mismatch: tempo total=${tempo.total}s vs spec.duration=${spec.duration}s`);
    }
  }

  // Gate #8 Highlighted Muscle Layer Parity
  let muscleParityValid = true;
  const renderedMuscles = getNormalizedSpecMuscles(spec);
  if (strict) {
    const rawPrimary = spec.primaryMuscles || [];
    const rawSecondary = spec.secondaryMuscles || [];
    for (const m of [...rawPrimary, ...rawSecondary]) {
      if (!SHARED_MUSCLE_NAMES.includes(m)) {
        muscleParityValid = false;
        issues.push(`Muscle "${m}" is not in canonical 21-muscle SHARED_MUSCLE_NAMES table`);
      }
    }
    if (renderedMuscles.primary.length === 0) {
      muscleParityValid = false;
      issues.push('Spec must declare at least 1 canonical primary muscle');
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    summary: {
      id: spec.id,
      sampleCount,
      strict,
      maxBoneDrift: Number(maxBoneDrift.toFixed(3)),
      maxBonePctDrift: Number(maxBonePctDrift.toFixed(3)),
      maxFloorPenetration: Number(maxFloorPenetration.toFixed(2)),
      maxSolidPenetration: Number(maxSolidPenetration.toFixed(2)),
      maxGroundSlide: Number(maxGroundSlide.toFixed(2)),
      maxJointJump: Number(maxJointJump.toFixed(2)),
      propClearance: minPropClearance === Infinity ? null : Number(minPropClearance.toFixed(1)),
      minFootDot: minFootDot === Infinity ? null : Number(minFootDot.toFixed(2)),
      hipDegRange: [
        Number(Math.min(...hipAngles).toFixed(1)),
        Number(Math.max(...hipAngles).toFixed(1)),
      ],
      kneeDegRange: [
        Number(Math.min(...kneeAngles).toFixed(1)),
        Number(Math.max(...kneeAngles).toFixed(1)),
      ],
      elbowDegRange: [
        Number(Math.min(...elbowAngles).toFixed(1)),
        Number(Math.max(...elbowAngles).toFixed(1)),
      ],
      loopError: Number(loopError.toFixed(3)),
      phaseTimingValid,
      muscleParityValid,
      renderedMuscles,
    },
  };
}

/**
 * Full 8-gate strict TG1/TG5 validator entry point used by `npm run validate:exercise -- <id>`.
 */
export function validateExerciseStrict(spec, sampleCount = 61) {
  return validateMovementSpec(spec, sampleCount, { strict: true });
}

export function validateExercisePairDiscrimination(pikeSpec, diamondSpec) {
  const issues = [];
  if (!pikeSpec || !diamondSpec) {
    return { valid: false, issues: ['Missing pike_pushup or diamond_pushup spec'] };
  }

  let maxPikeHipDeg = 0;
  let minDiamondHipDeg = 180;

  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const pPose = pikeSpec.solvePose(t);
    const pHipDeg = angleAtVertexDeg(pPose.shoulder, pPose.hip, pPose.nearFoot.ankle);
    if (pHipDeg > maxPikeHipDeg) maxPikeHipDeg = pHipDeg;

    const dPose = diamondSpec.solvePose(t);
    const dHipDeg = angleAtVertexDeg(dPose.shoulder, dPose.hip, dPose.nearFoot.ankle);
    if (dHipDeg < minDiamondHipDeg) minDiamondHipDeg = dHipDeg;
  }

  if (maxPikeHipDeg > 100) {
    issues.push(`pike_pushup max hip angle ${maxPikeHipDeg.toFixed(1)}° exceeds 100° pike threshold`);
  }
  if (minDiamondHipDeg < 165) {
    issues.push(`diamond_pushup min hip angle ${minDiamondHipDeg.toFixed(1)}° below 165° plank threshold`);
  }

  return {
    valid: issues.length === 0,
    issues,
    maxPikeHipDeg: Number(maxPikeHipDeg.toFixed(1)),
    minDiamondHipDeg: Number(minDiamondHipDeg.toFixed(1)),
  };
}
