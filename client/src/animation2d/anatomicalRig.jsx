/**
 * client/src/animation2d/anatomicalRig.jsx
 * Shared 175 cm (160 SVG units) Bald Athletic Male Anatomical Rig & Soft-Grey Prop Renderer.
 * Provides both an imperative zero-GC HiDPI Canvas 2D renderer (`drawAnatomicalRigToCanvas`)
 * for >=55 fps mobile/desktop playback AND a matching SVG renderer (`AnatomicalFigureSvg`).
 *
 * Matches the Style Bible:
 * - Clean white studio backdrop (#ffffff) with soft ground contact shadow
 * - Volumetric neutral-grey musculature with internal white/grey muscle-fibre striations
 * - Bald expressionless head with cranial/jaw planes & sternocleidomastoid neck
 * - Tailored black shorts, articulated hands (open, flat_palm, grip), barefoot feet with 5 defined toes
 * - 21 named shared muscles (red primary, red-orange secondary, grey inactive) pulsing with contraction
 */

import {
  STAGE_VIEWBOX,
  SHARED_MUSCLE_NAMES,
  normalizeMuscleList,
} from './proportions.js';
import { buildPropsList } from './props.js';
import { solveTowelGeometry } from './towelPhysics.js';
import { evaluateMovementSpec } from './kinematics.js';

/**
 * Normalizes and returns the exact rendered highlighted muscles for an exercise spec.
 */
export function getRenderedHighlightedMuscles(spec) {
  const primary = normalizeMuscleList(spec?.primaryMuscles || []);
  const primarySet = new Set(primary);
  const secondary = normalizeMuscleList(spec?.secondaryMuscles || []).filter(
    (m) => !primarySet.has(m)
  );
  return { primary, secondary };
}

function lerpPt(p1, p2, t) {
  return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
}

/**
 * Computes anatomical muscle-belly contour control points between A -> B
 * with realistic belly swell `rBelly` centered around `bellyFrac` [0..1].
 */
function computeBellyPoints(a, b, rProx, rBelly, rDist, bellyFrac = 0.45) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const ux = dx / len;
  const uy = dy / len;

  const mid = [a[0] + ux * len * bellyFrac, a[1] + uy * len * bellyFrac];

  return {
    thetaN: Math.atan2(ny, nx),
    a1: [a[0] + nx * rProx, a[1] + ny * rProx],
    m1: [mid[0] + nx * rBelly, mid[1] + ny * rBelly],
    b1: [b[0] + nx * rDist, b[1] + ny * rDist],
    a2: [a[0] - nx * rProx, a[1] - ny * rProx],
    m2: [mid[0] - nx * rBelly, mid[1] - ny * rBelly],
    b2: [b[0] - nx * rDist, b[1] - ny * rDist],
  };
}

function buildBellyPath(a, b, rProx, rBelly, rDist, bellyFrac = 0.45) {
  const { a1, m1, b1, a2, m2, b2 } = computeBellyPoints(a, b, rProx, rBelly, rDist, bellyFrac);
  return [
    `M ${a1[0].toFixed(1)} ${a1[1].toFixed(1)}`,
    `Q ${m1[0].toFixed(1)} ${m1[1].toFixed(1)} ${b1[0].toFixed(1)} ${b1[1].toFixed(1)}`,
    `A ${rDist.toFixed(1)} ${rDist.toFixed(1)} 0 0 0 ${b2[0].toFixed(1)} ${b2[1].toFixed(1)}`,
    `Q ${m2[0].toFixed(1)} ${m2[1].toFixed(1)} ${a2[0].toFixed(1)} ${a2[1].toFixed(1)}`,
    `A ${rProx.toFixed(1)} ${rProx.toFixed(1)} 0 0 0 ${a1[0].toFixed(1)} ${a1[1].toFixed(1)} Z`,
  ].join(' ');
}

function traceBellyCanvas(ctx, a, b, rProx, rBelly, rDist, bellyFrac = 0.45) {
  const { thetaN, a1, m1, b1, a2, m2, b2 } = computeBellyPoints(a, b, rProx, rBelly, rDist, bellyFrac);
  ctx.beginPath();
  ctx.moveTo(a1[0], a1[1]);
  ctx.quadraticCurveTo(m1[0], m1[1], b1[0], b1[1]);
  ctx.arc(b[0], b[1], rDist, thetaN, thetaN - Math.PI, true);
  ctx.quadraticCurveTo(m2[0], m2[1], a2[0], a2[1]);
  ctx.arc(a[0], a[1], rProx, thetaN - Math.PI, thetaN - Math.PI * 2, true);
  ctx.closePath();
}

/**
 * Computes longitudinal muscle-fibre striation bezier tuples inside segment A -> B.
 */
function computeStriationSegments(a, b, halfSpread = 2.6, count = 3) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const startFrac = 0.16;
  const endFrac = 0.84;
  const midFrac = 0.48;
  const segments = [];
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const offEdge = frac * halfSpread * 0.62;
    const offMid = frac * halfSpread * 1.15;
    segments.push([
      a[0] + dx * startFrac + nx * offEdge,
      a[1] + dy * startFrac + ny * offEdge,
      a[0] + dx * midFrac + nx * offMid,
      a[1] + dy * midFrac + ny * offMid,
      a[0] + dx * endFrac + nx * offEdge,
      a[1] + dy * endFrac + ny * offEdge,
    ]);
  }
  return segments;
}

function buildStriationPaths(a, b, halfSpread = 2.6, count = 3) {
  return computeStriationSegments(a, b, halfSpread, count).map(
    ([sx, sy, cx, cy, ex, ey]) =>
      `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
  );
}

/**
 * Shared torso contour points along the 3-segment anatomical spine.
 */
function computeTorsoContour(pose, lumbar, thoracic) {
  const dx = pose.shoulder[0] - pose.hip[0];
  const dy = pose.shoulder[1] - pose.hip[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return {
    hL: [pose.hip[0] + nx * 7.6, pose.hip[1] + ny * 7.6],
    hR: [pose.hip[0] - nx * 7.6, pose.hip[1] - ny * 7.6],
    lumL: [lumbar[0] + nx * 6.9, lumbar[1] + ny * 6.9],
    lumR: [lumbar[0] - nx * 6.9, lumbar[1] - ny * 6.9],
    thoL: [thoracic[0] + nx * 9.6, thoracic[1] + ny * 9.6],
    thoR: [thoracic[0] - nx * 9.6, thoracic[1] - ny * 9.6],
    sL: [pose.shoulder[0] + nx * 9.8, pose.shoulder[1] + ny * 9.8],
    sR: [pose.shoulder[0] - nx * 9.8, pose.shoulder[1] - ny * 9.8],
  };
}

function buildTorsoSvgPath(c, shoulderPt) {
  return [
    `M ${c.hL[0].toFixed(1)} ${c.hL[1].toFixed(1)}`,
    `Q ${c.lumL[0].toFixed(1)} ${c.lumL[1].toFixed(1)} ${c.thoL[0].toFixed(1)} ${c.thoL[1].toFixed(1)}`,
    `Q ${c.sL[0].toFixed(1)} ${c.sL[1].toFixed(1)} ${shoulderPt[0].toFixed(1)} ${shoulderPt[1].toFixed(1)}`,
    `Q ${c.sR[0].toFixed(1)} ${c.sR[1].toFixed(1)} ${c.thoR[0].toFixed(1)} ${c.thoR[1].toFixed(1)}`,
    `Q ${c.lumR[0].toFixed(1)} ${c.lumR[1].toFixed(1)} ${c.hR[0].toFixed(1)} ${c.hR[1].toFixed(1)} Z`,
  ].join(' ');
}

function traceTorsoCanvas(ctx, c, shoulderPt) {
  ctx.beginPath();
  ctx.moveTo(c.hL[0], c.hL[1]);
  ctx.quadraticCurveTo(c.lumL[0], c.lumL[1], c.thoL[0], c.thoL[1]);
  ctx.quadraticCurveTo(c.sL[0], c.sL[1], shoulderPt[0], shoulderPt[1]);
  ctx.quadraticCurveTo(c.sR[0], c.sR[1], c.thoR[0], c.thoR[1]);
  ctx.quadraticCurveTo(c.lumR[0], c.lumR[1], c.hR[0], c.hR[1]);
  ctx.closePath();
}

/**
 * Tailored athletic shorts pelvis contour (replaces round hip ball).
 */
function computeShortsPelvisPoints(pose, dirSign) {
  const dx = pose.shoulder[0] - pose.hip[0];
  const dy = pose.shoulder[1] - pose.hip[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -dy / len;
  const ny = dx / len;
  const fwdX = nx * dirSign;
  const fwdY = ny * dirSign;
  const h = pose.hip;

  return {
    waistBack: [h[0] - fwdX * 7.6 + ux * 4.2, h[1] - fwdY * 7.6 + uy * 4.2],
    waistFront: [h[0] + fwdX * 7.2 + ux * 4.2, h[1] + fwdY * 7.2 + uy * 4.2],
    frontHip: [h[0] + fwdX * 6.8 - ux * 1.4, h[1] + fwdY * 6.8 - uy * 1.4],
    groin: [h[0] + fwdX * 3.8 - ux * 5.8, h[1] + fwdY * 3.8 - uy * 5.8],
    glutePeak: [h[0] - fwdX * 9.2 - ux * 1.2, h[1] - fwdY * 9.2 - uy * 1.2],
    gluteFold: [h[0] - fwdX * 7.4 - ux * 5.6, h[1] - fwdY * 7.4 - uy * 5.6],
  };
}

/**
 * Barefoot foot anatomy control points with 5 defined articulated toes.
 */
const TOE_SPECS = [
  { lenScale: 1.0, yOff: 1.6, r: 1.35 },
  { lenScale: 0.94, yOff: 0.8, r: 1.1 },
  { lenScale: 0.84, yOff: 0.0, r: 1.0 },
  { lenScale: 0.72, yOff: -0.7, r: 0.9 },
  { lenScale: 0.58, yOff: -1.35, r: 0.8 },
];

function computeBarefootData(foot, faceDir = 1) {
  const { ankle, heel, ball, toe } = foot;
  const ballPt = ball || [ankle[0] + (toe[0] - ankle[0]) * 0.7, ankle[1] + (toe[1] - ankle[1]) * 0.7];
  const dx = ballPt[0] - heel[0];
  const dy = ballPt[1] - heel[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const dirSign = faceDir >= 0 ? 1 : -1;
  const upX = dirSign * uy;
  const upY = dirSign * -ux;

  const heelBack = [heel[0] + upX * 0.5, heel[1] + upY * 0.5 + 1.2];
  const heelTop = [ankle[0] - ux * 4.5 + upX * 3.8, ankle[1] - uy * 4.5 + upY * 3.8];
  const ankleTop = [ankle[0] + upX * 4.2, ankle[1] + upY * 4.2];
  const instep = [ankle[0] + ux * 6.5 + upX * 3.4, ankle[1] + uy * 6.5 + upY * 3.4];
  const ballTop = [ballPt[0] + upX * 2.4, ballPt[1] + upY * 2.4];
  const ballBot = [ballPt[0] - upX * 2.5, ballPt[1] - upY * 2.5];
  const heelBot = [heel[0] - upX * 2.8, heel[1] - upY * 2.8];
  const soleMid = [(heelBot[0] + ballBot[0]) * 0.5 + upX * 0.6, (heelBot[1] + ballBot[1]) * 0.5 + upY * 0.6];
  const heelBackCtrl = [heel[0] - ux * 1.5, heel[1]];

  const tdx = toe[0] - ballPt[0];
  const tdy = toe[1] - ballPt[1];
  const tLen = Math.hypot(tdx, tdy) || 5.5;
  const tux = tdx / tLen;
  const tuy = tdy / tLen;
  const tUpX = dirSign * tuy;
  const tUpY = dirSign * -tux;

  const toes = [4, 3, 2, 1, 0].map((idx) => {
    const spec = TOE_SPECS[idx];
    const bPt = [ballPt[0] + tUpX * spec.yOff, ballPt[1] + tUpY * spec.yOff];
    const tipPt = [bPt[0] + tux * tLen * spec.lenScale, bPt[1] + tuy * tLen * spec.lenScale];
    return { idx, r: spec.r, start: bPt, end: tipPt };
  });

  const tendon = [
    ankle[0] + ux * 2,
    ankle[1] + upY * 1.4,
    ballPt[0] - ux * 1.5,
    ballPt[1] + upY * 0.6,
  ];

  return { heelBack, heelTop, ankleTop, instep, ballTop, ballBot, soleMid, heelBot, heelBackCtrl, toes, tendon, ankle };
}

function AnatomicalBarefootSvg({ foot, isFar = false, faceDir = 1 }) {
  const f = computeBarefootData(foot, faceDir);
  const footBodyPath = [
    `M ${f.heelBack[0].toFixed(1)} ${f.heelBack[1].toFixed(1)}`,
    `Q ${f.heelTop[0].toFixed(1)} ${f.heelTop[1].toFixed(1)} ${f.ankleTop[0].toFixed(1)} ${f.ankleTop[1].toFixed(1)}`,
    `Q ${f.instep[0].toFixed(1)} ${f.instep[1].toFixed(1)} ${f.ballTop[0].toFixed(1)} ${f.ballTop[1].toFixed(1)}`,
    `L ${f.ballBot[0].toFixed(1)} ${f.ballBot[1].toFixed(1)}`,
    `Q ${f.soleMid[0].toFixed(1)} ${f.soleMid[1].toFixed(1)} ${f.heelBot[0].toFixed(1)} ${f.heelBot[1].toFixed(1)}`,
    `Q ${f.heelBackCtrl[0].toFixed(1)} ${f.heelBackCtrl[1].toFixed(1)} ${f.heelBack[0].toFixed(1)} ${f.heelBack[1].toFixed(1)} Z`,
  ].join(' ');
  const baseFill = isFar ? '#94a3b8' : '#cbd5e1';
  const strokeCol = isFar ? '#475569' : '#334155';

  return (
    <g className={isFar ? 'anatomical-foot-far' : 'anatomical-foot-near'}>
      {f.toes.map((t) => (
        <line
          key={`toe-${t.idx}`}
          x1={t.start[0].toFixed(1)}
          y1={t.start[1].toFixed(1)}
          x2={t.end[0].toFixed(1)}
          y2={t.end[1].toFixed(1)}
          stroke={t.idx === 0 ? baseFill : '#b8c4d4'}
          strokeWidth={t.r * 2}
          strokeLinecap="round"
        />
      ))}
      {f.toes.map((t) => (
        <line
          key={`toe-outline-${t.idx}`}
          x1={t.start[0].toFixed(1)}
          y1={t.start[1].toFixed(1)}
          x2={t.end[0].toFixed(1)}
          y2={t.end[1].toFixed(1)}
          stroke={strokeCol}
          strokeWidth="0.6"
          strokeLinecap="round"
          opacity="0.72"
        />
      ))}
      <path d={footBodyPath} fill={baseFill} stroke={strokeCol} strokeWidth="0.9" strokeLinejoin="round" />
      <line
        x1={f.tendon[0].toFixed(1)}
        y1={f.tendon[1].toFixed(1)}
        x2={f.tendon[2].toFixed(1)}
        y2={f.tendon[3].toFixed(1)}
        stroke="#f8fafc"
        strokeWidth="0.8"
        strokeLinecap="round"
        opacity="0.85"
      />
      {/* Soft un-stroked ankle malleolus anatomical highlight (no mechanical pin-joint ring) */}
      <circle cx={f.ankle[0].toFixed(1)} cy={f.ankle[1].toFixed(1)} r="1.9" fill="#f1f5f9" opacity="0.6" />
    </g>
  );
}

function drawBarefootCanvas(ctx, foot, isFar = false, faceDir = 1) {
  const f = computeBarefootData(foot, faceDir);
  const baseFill = isFar ? '#94a3b8' : '#cbd5e1';
  const strokeCol = isFar ? '#475569' : '#334155';

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < f.toes.length; i++) {
    const t = f.toes[i];
    ctx.beginPath();
    ctx.moveTo(t.start[0], t.start[1]);
    ctx.lineTo(t.end[0], t.end[1]);
    ctx.strokeStyle = t.idx === 0 ? baseFill : '#b8c4d4';
    ctx.lineWidth = t.r * 2;
    ctx.stroke();

    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 0.6;
    ctx.globalAlpha = isFar ? 0.66 : 0.72;
    ctx.stroke();
    ctx.globalAlpha = isFar ? 0.92 : 1;
  }

  ctx.beginPath();
  ctx.moveTo(f.heelBack[0], f.heelBack[1]);
  ctx.quadraticCurveTo(f.heelTop[0], f.heelTop[1], f.ankleTop[0], f.ankleTop[1]);
  ctx.quadraticCurveTo(f.instep[0], f.instep[1], f.ballTop[0], f.ballTop[1]);
  ctx.lineTo(f.ballBot[0], f.ballBot[1]);
  ctx.quadraticCurveTo(f.soleMid[0], f.soleMid[1], f.heelBot[0], f.heelBot[1]);
  ctx.quadraticCurveTo(f.heelBackCtrl[0], f.heelBackCtrl[1], f.heelBack[0], f.heelBack[1]);
  ctx.closePath();
  ctx.fillStyle = baseFill;
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(f.tendon[0], f.tendon[1]);
  ctx.lineTo(f.tendon[2], f.tendon[3]);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 0.8;
  ctx.globalAlpha = isFar ? 0.75 : 0.85;
  ctx.stroke();

  // Soft un-stroked ankle malleolus anatomical highlight
  ctx.beginPath();
  ctx.arc(f.ankle[0], f.ankle[1], 1.9, 0, Math.PI * 2);
  ctx.fillStyle = '#f1f5f9';
  ctx.globalAlpha = isFar ? 0.5 : 0.6;
  ctx.fill();
  ctx.globalAlpha = isFar ? 0.92 : 1;
}

/**
 * Articulated Hand with wrist carpus, metacarpal palm, thumb, and 4 fingers.
 */
function AnatomicalHandSvg({ wrist, palm, handPose = 'open', isFar = false, faceDir = 1 }) {
  const dx = palm[0] - wrist[0];
  const dy = palm[1] - wrist[1];
  const len = Math.hypot(dx, dy) || 10;
  const ux = dx / len;
  const uy = dy / len;
  const sign = faceDir >= 0 ? 1 : -1;
  const nx = -uy * sign;
  const ny = ux * sign;

  const baseFill = isFar ? '#94a3b8' : '#cbd5e1';
  const strokeCol = isFar ? '#475569' : '#334155';
  const knuckPt = [wrist[0] + ux * (len * 0.56), wrist[1] + uy * (len * 0.56)];

  if (handPose === 'grip') {
    const gripPath = buildBellyPath(wrist, knuckPt, 2.3, 3.0, 2.6, 0.5);
    return (
      <g className={isFar ? 'anatomical-hand-far' : 'anatomical-hand-near'}>
        <path d={gripPath} fill={baseFill} stroke={strokeCol} strokeWidth="0.85" />
        {[-1.5, -0.5, 0.5, 1.5].map((off, idx) => (
          <path
            key={`gf-${idx}`}
            d={`M ${(knuckPt[0] + ux * 1.2 + nx * off).toFixed(1)} ${(knuckPt[1] + uy * 1.2 + ny * off).toFixed(1)} Q ${(palm[0] + nx * off * 0.8).toFixed(1)} ${(palm[1] + ny * off * 0.8).toFixed(1)} ${(knuckPt[0] - ux * 0.8 + nx * (off - 0.6)).toFixed(1)} ${(knuckPt[1] - uy * 0.8 + ny * (off - 0.6)).toFixed(1)}`}
            fill="none"
            stroke={baseFill}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        ))}
        <path
          d={`M ${(wrist[0] + ux * 2.5 + nx * 1.8).toFixed(1)} ${(wrist[1] + uy * 2.5 + ny * 1.8).toFixed(1)} Q ${(knuckPt[0] + nx * 3.1).toFixed(1)} ${(knuckPt[1] + ny * 3.1).toFixed(1)} ${(knuckPt[0] + ux * 2.2 - nx * 0.4).toFixed(1)} ${(knuckPt[1] + uy * 2.2 - ny * 0.4).toFixed(1)}`}
          fill="none"
          stroke={strokeCol}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx={wrist[0].toFixed(1)} cy={wrist[1].toFixed(1)} r="1.7" fill="#e2e8f0" opacity="0.55" />
      </g>
    );
  }

  const isFlat = handPose === 'flat_palm';
  const spread = isFlat ? 0.9 : 1.15;
  const fingerTips = [
    { off: -1.65 * spread, scale: 0.92 },
    { off: -0.55 * spread, scale: 1.05 },
    { off: 0.55 * spread, scale: 0.96 },
    { off: 1.55 * spread, scale: 0.78 },
  ];
  const palmPath = buildBellyPath(wrist, knuckPt, 2.2, 2.8, 2.7, 0.55);

  return (
    <g className={isFar ? 'anatomical-hand-far' : 'anatomical-hand-near'}>
      <line
        x1={(wrist[0] + ux * 2.4 + nx * 1.6).toFixed(1)}
        y1={(wrist[1] + uy * 2.4 + ny * 1.6).toFixed(1)}
        x2={(knuckPt[0] + ux * 1.4 + nx * (isFlat ? 2.8 : 3.6)).toFixed(1)}
        y2={(knuckPt[1] + uy * 1.4 + ny * (isFlat ? 2.8 : 3.6)).toFixed(1)}
        stroke={baseFill}
        strokeWidth="2.0"
        strokeLinecap="round"
      />
      <line
        x1={(wrist[0] + ux * 2.4 + nx * 1.6).toFixed(1)}
        y1={(wrist[1] + uy * 2.4 + ny * 1.6).toFixed(1)}
        x2={(knuckPt[0] + ux * 1.4 + nx * (isFlat ? 2.8 : 3.6)).toFixed(1)}
        y2={(knuckPt[1] + uy * 1.4 + ny * (isFlat ? 2.8 : 3.6)).toFixed(1)}
        stroke={strokeCol}
        strokeWidth="0.65"
        strokeLinecap="round"
        opacity="0.7"
      />
      {fingerTips.map((f, idx) => {
        const kX = knuckPt[0] + nx * f.off;
        const kY = knuckPt[1] + ny * f.off;
        const tipLen = len * 0.52 * f.scale;
        const tX = kX + ux * tipLen + nx * (f.off * 0.22);
        const tY = kY + uy * tipLen + ny * (f.off * 0.22);
        return (
          <g key={`f-${idx}`}>
            <line x1={kX.toFixed(1)} y1={kY.toFixed(1)} x2={tX.toFixed(1)} y2={tY.toFixed(1)} stroke={baseFill} strokeWidth="1.65" strokeLinecap="round" />
            <line x1={kX.toFixed(1)} y1={kY.toFixed(1)} x2={tX.toFixed(1)} y2={tY.toFixed(1)} stroke={strokeCol} strokeWidth="0.5" strokeLinecap="round" opacity="0.68" />
          </g>
        );
      })}
      <path d={palmPath} fill={baseFill} stroke={strokeCol} strokeWidth="0.85" />
      <circle cx={wrist[0].toFixed(1)} cy={wrist[1].toFixed(1)} r="1.7" fill="#e2e8f0" opacity="0.55" />
    </g>
  );
}

function drawHandCanvas(ctx, wrist, palm, handPose = 'open', isFar = false, faceDir = 1) {
  const dx = palm[0] - wrist[0];
  const dy = palm[1] - wrist[1];
  const len = Math.hypot(dx, dy) || 10;
  const ux = dx / len;
  const uy = dy / len;
  const sign = faceDir >= 0 ? 1 : -1;
  const nx = -uy * sign;
  const ny = ux * sign;
  const baseFill = isFar ? '#94a3b8' : '#cbd5e1';
  const strokeCol = isFar ? '#475569' : '#334155';
  const knuckPt = [wrist[0] + ux * (len * 0.56), wrist[1] + uy * (len * 0.56)];
  const baseAlpha = isFar ? 0.92 : 1;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (handPose === 'grip') {
    traceBellyCanvas(ctx, wrist, knuckPt, 2.3, 3.0, 2.6, 0.5);
    ctx.fillStyle = baseFill;
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    const offsets = [-1.5, -0.5, 0.5, 1.5];
    ctx.strokeStyle = baseFill;
    ctx.lineWidth = 2.1;
    for (let i = 0; i < offsets.length; i++) {
      const off = offsets[i];
      ctx.beginPath();
      ctx.moveTo(knuckPt[0] + ux * 1.2 + nx * off, knuckPt[1] + uy * 1.2 + ny * off);
      ctx.quadraticCurveTo(
        palm[0] + nx * off * 0.8,
        palm[1] + ny * off * 0.8,
        knuckPt[0] - ux * 0.8 + nx * (off - 0.6),
        knuckPt[1] - uy * 0.8 + ny * (off - 0.6)
      );
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(wrist[0] + ux * 2.5 + nx * 1.8, wrist[1] + uy * 2.5 + ny * 1.8);
    ctx.quadraticCurveTo(
      knuckPt[0] + nx * 3.1,
      knuckPt[1] + ny * 3.1,
      knuckPt[0] + ux * 2.2 - nx * 0.4,
      knuckPt[1] + uy * 2.2 - ny * 0.4
    );
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(wrist[0], wrist[1], 1.7, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.globalAlpha = baseAlpha * 0.55;
    ctx.fill();
    ctx.globalAlpha = baseAlpha;
    return;
  }

  const isFlat = handPose === 'flat_palm';
  const spread = isFlat ? 0.9 : 1.15;
  const fingerTips = [
    { off: -1.65 * spread, scale: 0.92 },
    { off: -0.55 * spread, scale: 1.05 },
    { off: 0.55 * spread, scale: 0.96 },
    { off: 1.55 * spread, scale: 0.78 },
  ];

  // Thumb
  const thX1 = wrist[0] + ux * 2.4 + nx * 1.6;
  const thY1 = wrist[1] + uy * 2.4 + ny * 1.6;
  const thX2 = knuckPt[0] + ux * 1.4 + nx * (isFlat ? 2.8 : 3.6);
  const thY2 = knuckPt[1] + uy * 1.4 + ny * (isFlat ? 2.8 : 3.6);
  ctx.beginPath();
  ctx.moveTo(thX1, thY1);
  ctx.lineTo(thX2, thY2);
  ctx.strokeStyle = baseFill;
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 0.65;
  ctx.globalAlpha = baseAlpha * 0.7;
  ctx.stroke();
  ctx.globalAlpha = baseAlpha;

  for (let i = 0; i < fingerTips.length; i++) {
    const f = fingerTips[i];
    const kX = knuckPt[0] + nx * f.off;
    const kY = knuckPt[1] + ny * f.off;
    const tipLen = len * 0.52 * f.scale;
    const tX = kX + ux * tipLen + nx * (f.off * 0.22);
    const tY = kY + uy * tipLen + ny * (f.off * 0.22);
    ctx.beginPath();
    ctx.moveTo(kX, kY);
    ctx.lineTo(tX, tY);
    ctx.strokeStyle = baseFill;
    ctx.lineWidth = 1.65;
    ctx.stroke();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 0.5;
    ctx.globalAlpha = baseAlpha * 0.68;
    ctx.stroke();
    ctx.globalAlpha = baseAlpha;
  }

  traceBellyCanvas(ctx, wrist, knuckPt, 2.2, 2.8, 2.7, 0.55);
  ctx.fillStyle = baseFill;
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(wrist[0], wrist[1], 1.7, 0, Math.PI * 2);
  ctx.fillStyle = '#e2e8f0';
  ctx.globalAlpha = baseAlpha * 0.55;
  ctx.fill();
  ctx.globalAlpha = baseAlpha;
}

/**
 * Renders Style Bible soft-grey studio props (SVG).
 * Wall prop renders as a clean broad studio panel behind/at the contact line (no face overlap).
 */
export function renderAnatomicalPropsSvg(propsList, pose, { includeTowelLinks = true } = {}) {
  const elems = [];

  for (let idx = 0; idx < propsList.length; idx++) {
    const prop = propsList[idx];

    if (prop.type === 'floor' && prop.rect) {
      elems.push(
        <g key={`prop-floor-${idx}`} className="exercise-prop-floor">
          <line
            x1="14"
            y1={STAGE_VIEWBOX.floorY}
            x2={STAGE_VIEWBOX.width - 14}
            y2={STAGE_VIEWBOX.floorY}
            stroke="#cbd5e1"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </g>
      );
    }

    if (prop.type === 'floor_mat' && prop.rect) {
      const r = prop.rect;
      elems.push(
        <g key={`prop-mat-${idx}`} className="exercise-prop-mat">
          <rect x={r.x} y={r.y} width={r.width} height={r.height + 1} rx={2.5} fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1" />
          <line x1={r.x + 6} y1={r.y + 1.5} x2={r.x + r.width - 6} y2={r.y + 1.5} stroke="#f1f5f9" strokeWidth="0.9" />
        </g>
      );
    }

    if (prop.type === 'wall' && prop.rect) {
      const w = prop.rect;
      const isRight = prop.side !== 'left';
      const topOuterY = w.y - 6;
      const wallPolygon = isRight
        ? `${w.x},${w.y} ${w.x + w.width},${topOuterY} ${w.x + w.width},${STAGE_VIEWBOX.floorY - 4} ${w.x},${STAGE_VIEWBOX.floorY}`
        : `${w.x},${topOuterY} ${w.x + w.width},${w.y} ${w.x + w.width},${STAGE_VIEWBOX.floorY} ${w.x},${STAGE_VIEWBOX.floorY - 4}`;

      elems.push(
        <g key={`prop-wall-${idx}`} className="exercise-prop-wall">
          <polygon points={wallPolygon} fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
          <line
            x1={isRight ? w.x : w.x + w.width}
            y1={w.y}
            x2={isRight ? w.x : w.x + w.width}
            y2={STAGE_VIEWBOX.floorY}
            stroke="#64748b"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <rect
            x={isRight ? w.x : w.x}
            y={STAGE_VIEWBOX.floorY - 8}
            width={w.width}
            height="8"
            fill="#cbd5e1"
            stroke="#94a3b8"
            strokeWidth="0.6"
          />
        </g>
      );
    }

    if (prop.type === 'bench' && prop.pad) {
      const { pad, frame, legs = [], feet = [] } = prop;
      elems.push(
        <g key={`prop-bench-${idx}`} className="exercise-prop-bench">
          {legs.map((leg, lIdx) => (
            <rect key={`leg-${lIdx}`} x={leg.x} y={leg.y} width={leg.width} height={leg.height} rx={1.2} fill="#94a3b8" stroke="#64748b" strokeWidth="0.9" />
          ))}
          {feet.map((foot, fIdx) => (
            <rect key={`foot-${fIdx}`} x={foot.x} y={foot.y} width={foot.width} height={foot.height} rx={1} fill="#64748b" stroke="#475569" strokeWidth="0.6" />
          ))}
          {frame && <rect x={frame.x} y={frame.y} width={frame.width} height={frame.height} rx={1} fill="#cbd5e1" stroke="#64748b" strokeWidth="0.8" />}
          <rect x={pad.x} y={pad.y} width={pad.width} height={pad.height} rx={3} fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
          <line x1={pad.x + 4} y1={pad.y + 2.5} x2={pad.x + pad.width - 4} y2={pad.y + 2.5} stroke="#ffffff" strokeWidth="1.1" />
        </g>
      );
    }

    if (prop.type === 'chair' && prop.seat) {
      const { seat, backrest, legs = [] } = prop;
      elems.push(
        <g key={`prop-chair-${idx}`} className="exercise-prop-chair">
          {legs.map((leg, lIdx) => (
            <rect key={`c-leg-${lIdx}`} x={leg.x} y={leg.y} width={leg.width} height={leg.height} fill="#94a3b8" stroke="#475569" strokeWidth="0.9" />
          ))}
          {backrest && <rect x={backrest.x} y={backrest.y} width={backrest.width} height={backrest.height} rx={2} fill="#cbd5e1" stroke="#475569" strokeWidth="1.1" />}
          <rect x={seat.x} y={seat.y} width={seat.width} height={seat.height} rx={2.5} fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
        </g>
      );
    }

    if (prop.type === 'table' && prop.tabletop) {
      const { tabletop, apron, legs = [] } = prop;
      elems.push(
        <g key={`prop-table-${idx}`} className="exercise-prop-table">
          {legs.map((leg, lIdx) => (
            <rect key={`t-leg-${lIdx}`} x={leg.x} y={leg.y} width={leg.width} height={leg.height} fill="#94a3b8" stroke="#475569" strokeWidth="0.9" />
          ))}
          {apron && <rect x={apron.x} y={apron.y} width={apron.width} height={apron.height} fill="#cbd5e1" stroke="#64748b" strokeWidth="0.7" />}
          <rect x={tabletop.x} y={tabletop.y} width={tabletop.width} height={tabletop.height} rx={2.5} fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
          <line x1={tabletop.x + 4} y1={tabletop.y + 2} x2={tabletop.x + tabletop.width - 4} y2={tabletop.y + 2} stroke="#ffffff" strokeWidth="1" />
        </g>
      );
    }

    if (prop.type === 'step' && prop.deck) {
      const { deck, risers = [], baseFeet = [] } = prop;
      elems.push(
        <g key={`prop-step-${idx}`} className="exercise-prop-step">
          {risers.map((r, rIdx) => (
            <rect key={`s-riser-${rIdx}`} x={r.x} y={r.y} width={r.width} height={r.height} rx={1.5} fill="#cbd5e1" stroke="#64748b" strokeWidth="0.9" />
          ))}
          {baseFeet.map((bf, bIdx) => (
            <rect key={`s-foot-${bIdx}`} x={bf.x} y={bf.y} width={bf.width} height={bf.height} rx={1} fill="#64748b" />
          ))}
          <rect x={deck.x} y={deck.y} width={deck.width} height={deck.height} rx={2.5} fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
          <line x1={deck.x + 5} y1={deck.y + 2} x2={deck.x + deck.width - 5} y2={deck.y + 2} stroke="#94a3b8" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );
    }

    if ((prop.type === 'doorframe' || prop.type === 'door_pullup_bar') && prop.jamb) {
      const { jamb, trim, header, hinges = [], doorLeaf, handle, bar } = prop;
      const isLeft = prop.side !== 'right';
      const leafX2 = doorLeaf
        ? isLeft
          ? jamb.x - doorLeaf.width * 0.72
          : jamb.x + jamb.width + doorLeaf.width * 0.72
        : jamb.x;
      const leafYTop = doorLeaf ? doorLeaf.topY + 8 : jamb.y;
      const leafYBot = doorLeaf ? STAGE_VIEWBOX.floorY - 6 : STAGE_VIEWBOX.floorY;
      const leafPoly = doorLeaf
        ? `${doorLeaf.hingeX},${doorLeaf.topY} ${leafX2},${leafYTop} ${leafX2},${leafYBot} ${doorLeaf.hingeX},${STAGE_VIEWBOX.floorY}`
        : null;
      const insetX1 = doorLeaf ? doorLeaf.hingeX + (leafX2 - doorLeaf.hingeX) * 0.18 : 0;
      const insetX2 = doorLeaf ? doorLeaf.hingeX + (leafX2 - doorLeaf.hingeX) * 0.82 : 0;

      elems.push(
        <g key={`prop-door-${idx}`} className="exercise-prop-doorframe">
          {leafPoly && (
            <>
              <polygon points={leafPoly} fill="#f1f5f9" stroke="#64748b" strokeWidth="1.1" />
              <polygon
                points={`${insetX1},${leafYTop + 14} ${insetX2},${leafYTop + 18} ${insetX2},${leafYTop + 82} ${insetX1},${leafYTop + 80}`}
                fill="#e2e8f0"
                stroke="#94a3b8"
                strokeWidth="0.7"
              />
              <polygon
                points={`${insetX1},${leafYTop + 100} ${insetX2},${leafYTop + 102} ${insetX2},${leafYBot - 16} ${insetX1},${leafYBot - 14}`}
                fill="#e2e8f0"
                stroke="#94a3b8"
                strokeWidth="0.7"
              />
            </>
          )}
          {header && <rect x={header.x} y={header.y} width={header.width} height={header.height} rx={1} fill="#cbd5e1" stroke="#475569" strokeWidth="1" />}
          <rect x={jamb.x} y={jamb.y} width={jamb.width} height={jamb.height} rx={1} fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          {trim && <rect x={trim.x} y={trim.y} width={trim.width} height={trim.height} fill="#94a3b8" stroke="#64748b" strokeWidth="0.7" />}
          {hinges.map((h, hIdx) => (
            <rect key={`hinge-${hIdx}`} x={h.x} y={h.y} width={h.width} height={h.height} rx={1} fill="#475569" />
          ))}
          {handle && (
            <g className="exercise-prop-door-handle">
              <rect x={handle.x - 1.5} y={handle.y - 4} width="3" height="8" rx="1" fill="#64748b" stroke="#334155" strokeWidth="0.6" />
              <line
                x1={handle.x}
                y1={handle.y}
                x2={isLeft ? handle.x + 8 : handle.x - 8}
                y2={handle.y}
                stroke="#334155"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </g>
          )}
          {bar && (
            <g className="exercise-prop-pullup-bar">
              <rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} rx={3} fill="#94a3b8" stroke="#334155" strokeWidth="1" />
              <circle cx={jamb.x + jamb.width * 0.5} cy={bar.y + 3} r="3.8" fill="#64748b" stroke="#334155" strokeWidth="0.8" />
            </g>
          )}
        </g>
      );
    }

    if (prop.type === 'dumbbell') {
      const halfL = (prop.length || 28) * 0.5;
      const plateR = prop.plateR || 7.2;
      elems.push(
        <g key={`prop-db-${idx}`} className="exercise-prop-dumbbell" transform={`translate(${prop.cx}, ${prop.cy})`}>
          <rect x={-halfL + 3} y="-1.8" width={(halfL - 3) * 2} height="3.6" rx="1.2" fill="#94a3b8" stroke="#334155" strokeWidth="0.9" />
          <rect x={-halfL} y={-plateR} width="6" height={plateR * 2} rx="2" fill="#64748b" stroke="#334155" strokeWidth="1" />
          <rect x={halfL - 6} y={-plateR} width="6" height={plateR * 2} rx="2" fill="#64748b" stroke="#334155" strokeWidth="1" />
          <rect x={-halfL - 2.2} y={-plateR * 0.7} width="2.5" height={plateR * 1.4} rx="1" fill="#cbd5e1" stroke="#475569" strokeWidth="0.7" />
          <rect x={halfL - 0.3} y={-plateR * 0.7} width="2.5" height={plateR * 1.4} rx="1" fill="#cbd5e1" stroke="#475569" strokeWidth="0.7" />
        </g>
      );
    }

    if (prop.type === 'backpack' && prop.rect) {
      const r = prop.rect;
      elems.push(
        <g key={`prop-pack-${idx}`} className="exercise-prop-backpack">
          <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={5} fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          <rect x={r.x + 4} y={r.y + r.height * 0.4} width={r.width - 8} height={r.height * 0.42} rx={2.5} fill="#94a3b8" stroke="#475569" strokeWidth="0.9" />
          <path d={`M ${r.x + r.width * 0.32} ${r.y} Q ${r.x + r.width * 0.5} ${r.y - 7} ${r.x + r.width * 0.68} ${r.y}`} fill="none" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    }

    if (prop.type === 'towel' && prop.towel) {
      const towel = prop.towel;
      elems.push(
        <g key={`prop-towel-${idx}`} className="exercise-prop-towel" data-prop-type="towel">
          <path d={towel.hangingTailPath} fill="none" stroke="#cbd5e1" strokeWidth="4.2" strokeLinecap="round" />
          <path d={towel.hangingTailPath} fill="none" stroke="#64748b" strokeWidth="1" strokeLinecap="round" />
          <path d={towel.bodyRibbonPath} fill="#e2e8f0" stroke="#475569" strokeWidth="1.1" strokeLinejoin="round" />
          {towel.foldLines.map((fp, fIdx) => (
            <path key={`tf-${fIdx}`} d={fp} fill="none" stroke="#94a3b8" strokeWidth="0.85" strokeLinecap="round" />
          ))}
          <circle cx={towel.anchorKnot.x} cy={towel.anchorKnot.y} r={towel.anchorKnot.r} fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
          <circle cx={towel.gripWrap.x} cy={towel.gripWrap.y} r={towel.gripWrap.r} fill="#e2e8f0" stroke="#475569" strokeWidth="0.9" />
        </g>
      );
    }
  }

  if (includeTowelLinks && Array.isArray(pose?.propLinks)) {
    pose.propLinks.forEach((lnk, idx) => {
      if (lnk.kind === 'towel' || !lnk.kind) {
        const towel = solveTowelGeometry(lnk.from, lnk.to, {
          width: lnk.width || 5.5,
          tension: lnk.tension,
          restLength: lnk.restLength,
        });
        elems.push(
          <g key={`towel-${idx}`} className="exercise-prop-towel" data-prop-type="towel">
            <path d={towel.hangingTailPath} fill="none" stroke="#cbd5e1" strokeWidth="4.2" strokeLinecap="round" />
            <path d={towel.hangingTailPath} fill="none" stroke="#64748b" strokeWidth="1" strokeLinecap="round" />
            <path d={towel.bodyRibbonPath} fill="#e2e8f0" stroke="#475569" strokeWidth="1.1" strokeLinejoin="round" />
            {towel.foldLines.map((fp, fIdx) => (
              <path key={`tf-${fIdx}`} d={fp} fill="none" stroke="#94a3b8" strokeWidth="0.85" strokeLinecap="round" />
            ))}
            <circle cx={towel.anchorKnot.x} cy={towel.anchorKnot.y} r={towel.anchorKnot.r} fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
            <circle cx={towel.gripWrap.x} cy={towel.gripWrap.y} r={towel.gripWrap.r} fill="#e2e8f0" stroke="#475569" strokeWidth="0.9" />
          </g>
        );
      }
    });
  }

  return elems;
}

function fillRoundedRectCanvas(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function isStudioDarkMode() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

function drawPropsCanvas(ctx, propsList, wallGrad, isDark = false) {
  const floorStroke = isDark ? '#3B3732' : '#C7BFB2';
  for (let idx = 0; idx < propsList.length; idx++) {
    const prop = propsList[idx];

    if (prop.type === 'floor' && prop.rect) {
      ctx.beginPath();
      ctx.moveTo(14, STAGE_VIEWBOX.floorY);
      ctx.lineTo(STAGE_VIEWBOX.width - 14, STAGE_VIEWBOX.floorY);
      ctx.strokeStyle = floorStroke;
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    if (prop.type === 'floor_mat' && prop.rect) {
      const r = prop.rect;
      fillRoundedRectCanvas(ctx, r.x, r.y, r.width, r.height + 1, 2.5, '#cbd5e1', '#94a3b8', 1);
      ctx.beginPath();
      ctx.moveTo(r.x + 6, r.y + 1.5);
      ctx.lineTo(r.x + r.width - 6, r.y + 1.5);
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    if (prop.type === 'wall' && prop.rect) {
      const w = prop.rect;
      const isRight = prop.side !== 'left';
      const topOuterY = w.y - 6;

      ctx.beginPath();
      if (isRight) {
        ctx.moveTo(w.x, w.y);
        ctx.lineTo(w.x + w.width, topOuterY);
        ctx.lineTo(w.x + w.width, STAGE_VIEWBOX.floorY - 4);
        ctx.lineTo(w.x, STAGE_VIEWBOX.floorY);
      } else {
        ctx.moveTo(w.x, topOuterY);
        ctx.lineTo(w.x + w.width, w.y);
        ctx.lineTo(w.x + w.width, STAGE_VIEWBOX.floorY);
        ctx.lineTo(w.x, STAGE_VIEWBOX.floorY - 4);
      }
      ctx.closePath();
      ctx.fillStyle = wallGrad;
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Contact surface edge
      const contactX = isRight ? w.x : w.x + w.width;
      ctx.beginPath();
      ctx.moveTo(contactX, w.y);
      ctx.lineTo(contactX, STAGE_VIEWBOX.floorY);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Baseboard seated cleanly along wall foot
      fillRoundedRectCanvas(ctx, w.x, STAGE_VIEWBOX.floorY - 8, w.width, 8, 0, '#cbd5e1', '#94a3b8', 0.6);
    }

    if (prop.type === 'bench' && prop.pad) {
      const { pad, frame, legs = [], feet = [] } = prop;
      for (let i = 0; i < legs.length; i++) {
        fillRoundedRectCanvas(ctx, legs[i].x, legs[i].y, legs[i].width, legs[i].height, 1.2, '#94a3b8', '#64748b', 0.9);
      }
      for (let i = 0; i < feet.length; i++) {
        fillRoundedRectCanvas(ctx, feet[i].x, feet[i].y, feet[i].width, feet[i].height, 1, '#64748b', '#475569', 0.6);
      }
      if (frame) {
        fillRoundedRectCanvas(ctx, frame.x, frame.y, frame.width, frame.height, 1, '#cbd5e1', '#64748b', 0.8);
      }
      fillRoundedRectCanvas(ctx, pad.x, pad.y, pad.width, pad.height, 3, '#e2e8f0', '#475569', 1.2);
      ctx.beginPath();
      ctx.moveTo(pad.x + 4, pad.y + 2.5);
      ctx.lineTo(pad.x + pad.width - 4, pad.y + 2.5);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    if (prop.type === 'chair' && prop.seat) {
      const { seat, backrest, legs = [] } = prop;
      for (let i = 0; i < legs.length; i++) {
        fillRoundedRectCanvas(ctx, legs[i].x, legs[i].y, legs[i].width, legs[i].height, 0, '#94a3b8', '#475569', 0.9);
      }
      if (backrest) {
        fillRoundedRectCanvas(ctx, backrest.x, backrest.y, backrest.width, backrest.height, 2, '#cbd5e1', '#475569', 1.1);
      }
      fillRoundedRectCanvas(ctx, seat.x, seat.y, seat.width, seat.height, 2.5, '#e2e8f0', '#475569', 1.2);
    }

    if (prop.type === 'table' && prop.tabletop) {
      const { tabletop, apron, legs = [] } = prop;
      for (let i = 0; i < legs.length; i++) {
        fillRoundedRectCanvas(ctx, legs[i].x, legs[i].y, legs[i].width, legs[i].height, 0, '#94a3b8', '#475569', 0.9);
      }
      if (apron) {
        fillRoundedRectCanvas(ctx, apron.x, apron.y, apron.width, apron.height, 0, '#cbd5e1', '#64748b', 0.7);
      }
      fillRoundedRectCanvas(ctx, tabletop.x, tabletop.y, tabletop.width, tabletop.height, 2.5, '#e2e8f0', '#475569', 1.2);
      ctx.beginPath();
      ctx.moveTo(tabletop.x + 4, tabletop.y + 2);
      ctx.lineTo(tabletop.x + tabletop.width - 4, tabletop.y + 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    if (prop.type === 'step' && prop.deck) {
      const { deck, risers = [], baseFeet = [] } = prop;
      for (let i = 0; i < risers.length; i++) {
        fillRoundedRectCanvas(ctx, risers[i].x, risers[i].y, risers[i].width, risers[i].height, 1.5, '#cbd5e1', '#64748b', 0.9);
      }
      for (let i = 0; i < baseFeet.length; i++) {
        fillRoundedRectCanvas(ctx, baseFeet[i].x, baseFeet[i].y, baseFeet[i].width, baseFeet[i].height, 1, '#64748b', null, 0);
      }
      fillRoundedRectCanvas(ctx, deck.x, deck.y, deck.width, deck.height, 2.5, '#e2e8f0', '#475569', 1.2);
      ctx.beginPath();
      ctx.moveTo(deck.x + 5, deck.y + 2);
      ctx.lineTo(deck.x + deck.width - 5, deck.y + 2);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    if ((prop.type === 'doorframe' || prop.type === 'door_pullup_bar') && prop.jamb) {
      const { jamb, trim, header, hinges = [], doorLeaf, handle, bar } = prop;
      const isLeft = prop.side !== 'right';
      const leafX2 = doorLeaf
        ? isLeft
          ? jamb.x - doorLeaf.width * 0.72
          : jamb.x + jamb.width + doorLeaf.width * 0.72
        : jamb.x;
      const leafYTop = doorLeaf ? doorLeaf.topY + 8 : jamb.y;
      const leafYBot = doorLeaf ? STAGE_VIEWBOX.floorY - 6 : STAGE_VIEWBOX.floorY;

      if (doorLeaf) {
        ctx.beginPath();
        ctx.moveTo(doorLeaf.hingeX, doorLeaf.topY);
        ctx.lineTo(leafX2, leafYTop);
        ctx.lineTo(leafX2, leafYBot);
        ctx.lineTo(doorLeaf.hingeX, STAGE_VIEWBOX.floorY);
        ctx.closePath();
        ctx.fillStyle = '#f1f5f9';
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        const insetX1 = doorLeaf.hingeX + (leafX2 - doorLeaf.hingeX) * 0.18;
        const insetX2 = doorLeaf.hingeX + (leafX2 - doorLeaf.hingeX) * 0.82;
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 0.7;

        ctx.beginPath();
        ctx.moveTo(insetX1, leafYTop + 14);
        ctx.lineTo(insetX2, leafYTop + 18);
        ctx.lineTo(insetX2, leafYTop + 82);
        ctx.lineTo(insetX1, leafYTop + 80);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(insetX1, leafYTop + 100);
        ctx.lineTo(insetX2, leafYTop + 102);
        ctx.lineTo(insetX2, leafYBot - 16);
        ctx.lineTo(insetX1, leafYBot - 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      if (header) {
        fillRoundedRectCanvas(ctx, header.x, header.y, header.width, header.height, 1, '#cbd5e1', '#475569', 1);
      }
      fillRoundedRectCanvas(ctx, jamb.x, jamb.y, jamb.width, jamb.height, 1, '#cbd5e1', '#475569', 1.2);
      if (trim) {
        fillRoundedRectCanvas(ctx, trim.x, trim.y, trim.width, trim.height, 0, '#94a3b8', '#64748b', 0.7);
      }
      for (let hIdx = 0; hIdx < hinges.length; hIdx++) {
        const h = hinges[hIdx];
        fillRoundedRectCanvas(ctx, h.x, h.y, h.width, h.height, 1, '#475569', null, 0);
      }
      if (handle) {
        fillRoundedRectCanvas(ctx, handle.x - 1.5, handle.y - 4, 3, 8, 1, '#64748b', '#334155', 0.6);
        ctx.beginPath();
        ctx.moveTo(handle.x, handle.y);
        ctx.lineTo(isLeft ? handle.x + 8 : handle.x - 8, handle.y);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      if (bar) {
        fillRoundedRectCanvas(ctx, bar.x, bar.y, bar.width, bar.height, 3, '#94a3b8', '#334155', 1);
        ctx.beginPath();
        ctx.arc(jamb.x + jamb.width * 0.5, bar.y + 3, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#64748b';
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    if (prop.type === 'dumbbell') {
      const halfL = (prop.length || 28) * 0.5;
      const plateR = prop.plateR || 7.2;
      ctx.save();
      ctx.translate(prop.cx, prop.cy);
      fillRoundedRectCanvas(ctx, -halfL + 3, -1.8, (halfL - 3) * 2, 3.6, 1.2, '#94a3b8', '#334155', 0.9);
      fillRoundedRectCanvas(ctx, -halfL, -plateR, 6, plateR * 2, 2, '#64748b', '#334155', 1);
      fillRoundedRectCanvas(ctx, halfL - 6, -plateR, 6, plateR * 2, 2, '#64748b', '#334155', 1);
      fillRoundedRectCanvas(ctx, -halfL - 2.2, -plateR * 0.7, 2.5, plateR * 1.4, 1, '#cbd5e1', '#475569', 0.7);
      fillRoundedRectCanvas(ctx, halfL - 0.3, -plateR * 0.7, 2.5, plateR * 1.4, 1, '#cbd5e1', '#475569', 0.7);
      ctx.restore();
    }

    if (prop.type === 'backpack' && prop.rect) {
      const r = prop.rect;
      fillRoundedRectCanvas(ctx, r.x, r.y, r.width, r.height, 5, '#cbd5e1', '#475569', 1.2);
      fillRoundedRectCanvas(ctx, r.x + 4, r.y + r.height * 0.4, r.width - 8, r.height * 0.42, 2.5, '#94a3b8', '#475569', 0.9);
      ctx.beginPath();
      ctx.moveTo(r.x + r.width * 0.32, r.y);
      ctx.quadraticCurveTo(r.x + r.width * 0.5, r.y - 7, r.x + r.width * 0.68, r.y);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    if (prop.type === 'towel' && prop.towel && typeof Path2D !== 'undefined') {
      const towel = prop.towel;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const tailP = new Path2D(towel.hangingTailPath);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4.2;
      ctx.stroke(tailP);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.stroke(tailP);
      const bodyP = new Path2D(towel.bodyRibbonPath);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill(bodyP);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.1;
      ctx.stroke(bodyP);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.85;
      for (let fIdx = 0; fIdx < towel.foldLines.length; fIdx++) {
        ctx.stroke(new Path2D(towel.foldLines[fIdx]));
      }
      ctx.beginPath();
      ctx.arc(towel.anchorKnot.x, towel.anchorKnot.y, towel.anchorKnot.r, 0, Math.PI * 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(towel.gripWrap.x, towel.gripWrap.y, towel.gripWrap.r, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }
}

function drawTowelLinksCanvas(ctx, pose) {
  if (!Array.isArray(pose?.propLinks) || typeof Path2D === 'undefined') return;
  for (let idx = 0; idx < pose.propLinks.length; idx++) {
    const lnk = pose.propLinks[idx];
    if (lnk.kind === 'towel' || !lnk.kind) {
      const towel = solveTowelGeometry(lnk.from, lnk.to, {
        width: lnk.width || 5.5,
        tension: lnk.tension,
        restLength: lnk.restLength,
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const tailP = new Path2D(towel.hangingTailPath);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4.2;
      ctx.stroke(tailP);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.stroke(tailP);

      const bodyP = new Path2D(towel.bodyRibbonPath);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill(bodyP);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.1;
      ctx.stroke(bodyP);

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.85;
      for (let fIdx = 0; fIdx < towel.foldLines.length; fIdx++) {
        ctx.stroke(new Path2D(towel.foldLines[fIdx]));
      }

      ctx.beginPath();
      ctx.arc(towel.anchorKnot.x, towel.anchorKnot.y, towel.anchorKnot.r, 0, Math.PI * 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(towel.gripWrap.x, towel.gripWrap.y, towel.gripWrap.r, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }
}

/**
 * Shared palette gradient cache per Canvas2D context + theme mode (zero per-frame allocations).
 */
const CANVAS_PALETTE_CACHE = new WeakMap();

function getCanvasPalette(ctx, isDark = isStudioDarkMode()) {
  let themeCache = CANVAS_PALETTE_CACHE.get(ctx);
  if (!themeCache) {
    themeCache = {};
    CANVAS_PALETTE_CACHE.set(ctx, themeCache);
  }
  const cacheKey = isDark ? 'dark' : 'light';
  if (themeCache[cacheKey]) return themeCache[cacheKey];

  const bg = ctx.createLinearGradient(0, 0, 0, STAGE_VIEWBOX.height);
  if (isDark) {
    bg.addColorStop(0, '#23211E');
    bg.addColorStop(0.86, '#23211E');
    bg.addColorStop(1, '#1C1A18');
  } else {
    bg.addColorStop(0, '#F3EFE8');
    bg.addColorStop(0.86, '#F3EFE8');
    bg.addColorStop(1, '#EAE5DC');
  }

  const wallGrad = ctx.createLinearGradient(0, 20, 0, STAGE_VIEWBOX.floorY);
  if (isDark) {
    wallGrad.addColorStop(0, '#2E2B27');
    wallGrad.addColorStop(0.65, '#272420');
    wallGrad.addColorStop(1, '#201E1B');
  } else {
    wallGrad.addColorStop(0, '#EAE5DC');
    wallGrad.addColorStop(0.65, '#DFD9CE');
    wallGrad.addColorStop(1, '#D1C9BC');
  }

  const greyNear = ctx.createLinearGradient(60, 40, 260, 230);
  greyNear.addColorStop(0, '#e2e8f0');
  greyNear.addColorStop(0.55, '#cbd5e1');
  greyNear.addColorStop(1, '#94a3b8');

  const greyFar = ctx.createLinearGradient(60, 40, 260, 230);
  greyFar.addColorStop(0, '#cbd5e1');
  greyFar.addColorStop(0.6, '#94a3b8');
  greyFar.addColorStop(1, '#64748b');

  const redGrad = ctx.createLinearGradient(80, 40, 250, 220);
  redGrad.addColorStop(0, '#ef4444');
  redGrad.addColorStop(0.55, '#dc2626');
  redGrad.addColorStop(1, '#b91c1c');

  const orangeGrad = ctx.createLinearGradient(80, 40, 250, 220);
  orangeGrad.addColorStop(0, '#fb923c');
  orangeGrad.addColorStop(0.6, '#f97316');
  orangeGrad.addColorStop(1, '#ea580c');

  const pal = {
    bg,
    wallGrad,
    greyNear,
    greyFar,
    redGrad,
    orangeGrad,
    isDark,
    shortsFill: isDark ? '#3B3732' : '#1E1B18',
    shortsFarFill: isDark ? '#2E2A26' : '#332E29',
    shortsStroke: isDark ? '#57514A' : '#14110F',
    shortsFarStroke: isDark ? '#46413B' : '#1C1A17',
    shortsSeam: isDark ? '#6E675E' : '#4E4942',
    shadowCore: isDark ? 'rgba(0, 0, 0, 0.36)' : 'rgba(28, 26, 23, 0.22)',
    shadowMid: isDark ? 'rgba(0, 0, 0, 0.14)' : 'rgba(28, 26, 23, 0.08)',
    shadowEdge: isDark ? 'rgba(35, 33, 30, 0)' : 'rgba(243, 239, 232, 0)',
  };
  themeCache[cacheKey] = pal;
  return pal;
}

function drawAnatomicalFrontViewCanvas(
  ctx,
  spec,
  evaluation,
  isolatedMuscle = null,
  pixelW = 360,
  pixelH = 270,
  isDark = isStudioDarkMode()
) {
  const { pose, contractionIntensity = 0.7 } = evaluation;
  const propsList = buildPropsList(spec?.props || []);
  const pal = getCanvasPalette(ctx, isDark);
  const sx = pixelW / STAGE_VIEWBOX.width;
  const sy = pixelH / STAGE_VIEWBOX.height;

  ctx.save();
  ctx.setTransform(sx, 0, 0, sy, 0, 0);

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, STAGE_VIEWBOX.width, STAGE_VIEWBOX.height);

  // Centered frontal ground shadow
  ctx.save();
  ctx.translate(180, STAGE_VIEWBOX.floorY + 3.5);
  ctx.scale(38, 5.5);
  const shGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shGrad.addColorStop(0, pal.shadowCore);
  shGrad.addColorStop(0.7, pal.shadowMid);
  shGrad.addColorStop(1, pal.shadowEdge);
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawPropsCanvas(ctx, propsList, pal.wallGrad, pal.isDark);

  const { primary, secondary } = getRenderedHighlightedMuscles(spec);
  const primarySet = new Set(primary);
  const secondarySet = new Set(secondary);
  const muscleRole = (mName) => {
    if (isolatedMuscle && mName !== isolatedMuscle) return null;
    if (primarySet.has(mName)) return 'primary';
    if (secondarySet.has(mName)) return 'secondary';
    return null;
  };
  const primaryAlpha = 0.62 + contractionIntensity * 0.36;
  const secondaryAlpha = 0.36 + contractionIntensity * 0.38;
  const fillFor = (role) => (role === 'primary' ? pal.redGrad : role === 'secondary' ? pal.orangeGrad : null);
  const alphaFor = (role) => (role === 'primary' ? primaryAlpha : role === 'secondary' ? secondaryAlpha : 0);

  const cx = 180;
  const ankleY = Math.min(STAGE_VIEWBOX.floorY - 6, (pose.nearFoot.ankle[1] + pose.farFoot.ankle[1]) * 0.5);
  const kneeY = Math.min(ankleY - 6, (pose.nearKnee[1] + pose.farKnee[1]) * 0.5);
  const hipY = Math.min(kneeY - 8, pose.hip[1]);
  const shoulderY = Math.min(hipY - 12, pose.shoulder[1]);
  const neckY = shoulderY - 6;
  const headY = (pose.neck[1] + pose.head[1]) * 0.52;
  const elbowY = (pose.nearElbow[1] + pose.farElbow[1]) * 0.5;
  const wristY = (pose.nearWrist[1] + pose.farWrist[1]) * 0.5;

  const depthFactor = Math.max(0, (hipY - 128) / 48);
  const shHalf = 18.5;
  const hipHalf = 11.2;
  const kneeHalf = 13.5 + depthFactor * 8.5;
  const ankleHalf = 13 + depthFactor * 2.5;
  const elbowHalf = 22.5 + Math.min(10, Math.abs(pose.nearElbow[0] - pose.shoulder[0]) * 0.25);
  const wristHalf = 23.5 + Math.min(12, Math.abs(pose.nearWrist[0] - pose.shoulder[0]) * 0.22);

  const outlineCol = '#334155';

  // Bilateral legs
  for (const s of [-1, 1]) {
    const hp = [cx + s * hipHalf, hipY];
    const kn = [cx + s * kneeHalf, kneeY];
    const ak = [cx + s * ankleHalf, ankleY];

    traceBellyCanvas(ctx, hp, kn, 6.4, 7.1, 4.6, 0.44);
    ctx.fillStyle = pal.greyNear;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    const qRole = muscleRole('quadriceps');
    if (qRole) {
      traceBellyCanvas(ctx, lerpPt(hp, kn, 0.14), lerpPt(hp, kn, 0.88), 4.2, 5.2, 3.0, 0.46);
      ctx.fillStyle = fillFor(qRole);
      ctx.globalAlpha = alphaFor(qRole);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const addRole = muscleRole('adductors');
    if (addRole) {
      traceBellyCanvas(ctx, [hp[0] - s * 2.2, hp[1] + 2], lerpPt(hp, kn, 0.62), 2.8, 3.0, 1.5, 0.42);
      ctx.fillStyle = fillFor(addRole);
      ctx.globalAlpha = alphaFor(addRole);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    traceBellyCanvas(ctx, kn, ak, 4.4, 5.0, 2.6, 0.36);
    ctx.fillStyle = pal.greyNear;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    const calfRole = muscleRole('calves');
    if (calfRole) {
      traceBellyCanvas(ctx, [kn[0] + s * 1.4, kn[1] + 4], [ak[0] + s * 1.0, ak[1] - 6], 2.5, 3.4, 1.5, 0.38);
      ctx.fillStyle = fillFor(calfRole);
      ctx.globalAlpha = alphaFor(calfRole);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const tibRole = muscleRole('tibialis_anterior');
    if (tibRole) {
      traceBellyCanvas(ctx, [kn[0] - s * 0.8, kn[1] + 4], [ak[0] - s * 0.6, ak[1] - 5], 1.8, 2.2, 1.1, 0.4);
      ctx.fillStyle = fillFor(tibRole);
      ctx.globalAlpha = alphaFor(tibRole);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Soft patella oval
    ctx.beginPath();
    ctx.ellipse(kn[0], kn[1], 3.3, 3.9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f1f5f9';
    ctx.globalAlpha = 0.6;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Symmetrical 5-toe barefoot frontal foot
    const fBaseY = Math.min(STAGE_VIEWBOX.floorY - 1, ak[1] + 5.5);
    ctx.beginPath();
    ctx.ellipse(ak[0] + s * 1.2, fBaseY, 4.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.85;
    ctx.stroke();
    for (let t = 0; t < 5; t++) {
      const tx = ak[0] - s * 2.2 + s * t * 1.65;
      ctx.beginPath();
      ctx.arc(tx, fBaseY + 1.8, t === 0 ? 1.15 : 0.88, 0, Math.PI * 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 0.55;
      ctx.stroke();
    }
  }

  // Sculpted Frontal Torso
  ctx.beginPath();
  ctx.moveTo(cx - hipHalf - 1.5, hipY);
  ctx.quadraticCurveTo(cx - 12.5, (hipY + shoulderY) * 0.56, cx - shHalf - 1.5, shoulderY);
  ctx.lineTo(cx + shHalf + 1.5, shoulderY);
  ctx.quadraticCurveTo(cx + 12.5, (hipY + shoulderY) * 0.56, cx + hipHalf + 1.5, hipY);
  ctx.closePath();
  ctx.fillStyle = pal.greyNear;
  ctx.fill();
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 0.95;
  ctx.stroke();

  // Trapezius neck bridge
  traceBellyCanvas(ctx, [cx, shoulderY - 2], [cx, headY + 4], 8.5, 5.2, 4.5, 0.5);
  ctx.fillStyle = pal.greyNear;
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  const trapRole = muscleRole('trapezius');
  if (trapRole) {
    ctx.beginPath();
    ctx.moveTo(cx - 14, shoulderY);
    ctx.lineTo(cx, neckY - 3);
    ctx.lineTo(cx + 14, shoulderY);
    ctx.closePath();
    ctx.fillStyle = fillFor(trapRole);
    ctx.globalAlpha = alphaFor(trapRole);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Bilateral Pectorals
  const pecRole = muscleRole('pectorals');
  for (const s of [-1, 1]) {
    fillRoundedRectCanvas(
      ctx,
      s < 0 ? cx - 15 : cx + 1.2,
      shoulderY + 2,
      13.8,
      11.5,
      3.5,
      pecRole ? fillFor(pecRole) : '#cbd5e1',
      '#475569',
      0.6
    );
  }
  ctx.globalAlpha = 1;

  // Rectus Abdominis 6-pack & Obliques
  const absRole = muscleRole('rectus_abdominis');
  fillRoundedRectCanvas(
    ctx,
    cx - 6.5,
    shoulderY + 15,
    13,
    Math.max(12, hipY - shoulderY - 19),
    3,
    absRole ? fillFor(absRole) : '#e2e8f0',
    '#64748b',
    0.55
  );
  const obRole = muscleRole('obliques');
  if (obRole) {
    for (const s of [-1, 1]) {
      traceBellyCanvas(ctx, [cx + s * 9.5, shoulderY + 16], [cx + s * 10, hipY - 4], 2.5, 3.0, 2.3, 0.5);
      ctx.fillStyle = fillFor(obRole);
      ctx.globalAlpha = alphaFor(obRole);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Lats lateral V-sweep
  const latRole = muscleRole('lats');
  if (latRole) {
    for (const s of [-1, 1]) {
      traceBellyCanvas(ctx, [cx + s * 15, shoulderY + 6], [cx + s * 10.5, (shoulderY + hipY) * 0.62], 3.2, 4.0, 2.2, 0.45);
      ctx.fillStyle = fillFor(latRole);
      ctx.globalAlpha = alphaFor(latRole);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Tailored black athletic shorts pelvis
  ctx.beginPath();
  ctx.moveTo(cx - hipHalf - 2, hipY - 4);
  ctx.lineTo(cx + hipHalf + 2, hipY - 4);
  ctx.lineTo(cx + hipHalf + 4.5, hipY + 15);
  ctx.lineTo(cx + 2, hipY + 15);
  ctx.lineTo(cx, hipY + 9);
  ctx.lineTo(cx - 2, hipY + 15);
  ctx.lineTo(cx - hipHalf - 4.5, hipY + 15);
  ctx.closePath();
  ctx.fillStyle = pal.shortsFill;
  ctx.fill();
  ctx.strokeStyle = pal.shortsStroke;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  const gluteOrHipRole = muscleRole('glutes') || muscleRole('hip_abductors') || muscleRole('hip_flexors');
  if (gluteOrHipRole) {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * (hipHalf - 2), hipY + 3, 4.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = fillFor(gluteOrHipRole);
      ctx.globalAlpha = alphaFor(gluteOrHipRole) * 0.85;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Bilateral Arms (Deltoids + Biceps/Triceps + Forearms + Hands)
  for (const s of [-1, 1]) {
    const sh = [cx + s * shHalf, shoulderY + 2];
    const el = [cx + s * elbowHalf, elbowY];
    const wr = [cx + s * wristHalf, wristY];

    traceBellyCanvas(ctx, sh, el, 4.4, 4.9, 3.2, 0.45);
    ctx.fillStyle = pal.greyNear;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    const armRole = muscleRole('biceps') || muscleRole('triceps');
    if (armRole) {
      traceBellyCanvas(ctx, lerpPt(sh, el, 0.16), lerpPt(sh, el, 0.86), 2.5, 3.3, 1.9, 0.5);
      ctx.fillStyle = fillFor(armRole);
      ctx.globalAlpha = alphaFor(armRole);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    traceBellyCanvas(ctx, el, wr, 3.6, 3.9, 2.2, 0.32);
    ctx.fillStyle = pal.greyNear;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    const faRole = muscleRole('forearms');
    if (faRole) {
      traceBellyCanvas(ctx, el, wr, 3.4, 3.8, 2.1, 0.32);
      ctx.fillStyle = fillFor(faRole);
      ctx.globalAlpha = alphaFor(faRole);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Deltoid Cap
    ctx.beginPath();
    ctx.ellipse(sh[0], sh[1], 5.3, 5.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.greyNear;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    const dRole = muscleRole('anterior_deltoid') || muscleRole('lateral_deltoid') || muscleRole('posterior_deltoid');
    if (dRole) {
      ctx.fillStyle = fillFor(dRole);
      ctx.globalAlpha = alphaFor(dRole);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    drawHandCanvas(ctx, wr, [wr[0] + s * 1.5, wr[1] + 9], pose.nearHandPose || 'open', false, s);
  }

  // Symmetric Bald Expressionless Cranium
  ctx.beginPath();
  ctx.ellipse(cx, headY, 7.6, 9.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 0.95;
  ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + s * 7.6, headY + 0.5, 1.2, 2.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.65;
    ctx.stroke();
  }
  // Subtle coronal brow/cheek plane
  ctx.beginPath();
  ctx.moveTo(cx - 4.2, headY - 1.8);
  ctx.lineTo(cx + 4.2, headY - 1.8);
  ctx.moveTo(cx, headY - 1.6);
  ctx.lineTo(cx, headY + 2.4);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 0.75;
  ctx.stroke();

  ctx.restore();
}

/**
 * Imperative HiDPI Canvas 2D Anatomical Rig Renderer (zero React renders per frame).
 */
export function drawAnatomicalRigToCanvas(
  ctx,
  spec,
  evaluation,
  isolatedMuscle = null,
  pixelW = 720,
  pixelH = 540,
  viewMode = 'side',
  isDark = isStudioDarkMode()
) {
  if (!ctx || !spec || !evaluation?.pose) return;
  if (viewMode === 'front') {
    drawAnatomicalFrontViewCanvas(ctx, spec, evaluation, isolatedMuscle, pixelW, pixelH, isDark);
    return;
  }

  const { pose, contractionIntensity = 0.7 } = evaluation;
  const propsList = buildPropsList(spec?.props || []);
  const pal = getCanvasPalette(ctx, isDark);

  const sx = pixelW / STAGE_VIEWBOX.width;
  const sy = pixelH / STAGE_VIEWBOX.height;

  ctx.save();
  ctx.setTransform(sx, 0, 0, sy, 0, 0);

  // 1. Clean studio backdrop
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, STAGE_VIEWBOX.width, STAGE_VIEWBOX.height);

  // 2. Dynamic ground contact shadow ellipse
  const shadowLeft =
    Math.min(
      pose.nearFoot.heel[0],
      pose.nearFoot.toe[0],
      pose.farFoot.heel[0],
      pose.farFoot.toe[0],
      pose.nearWrist[0],
      pose.hip[0]
    ) - 8;
  const shadowRight =
    Math.max(
      pose.nearFoot.heel[0],
      pose.nearFoot.toe[0],
      pose.nearWrist[0],
      pose.nearPalm[0],
      pose.hip[0],
      pose.head[0]
    ) + 8;
  const shadowCx = (shadowLeft + shadowRight) * 0.5;
  const shadowRx = Math.max(26, (shadowRight - shadowLeft) * 0.48);

  ctx.save();
  ctx.translate(shadowCx, STAGE_VIEWBOX.floorY + 3.5);
  ctx.scale(shadowRx, 5.5);
  const shGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shGrad.addColorStop(0, pal.shadowCore);
  shGrad.addColorStop(0.7, pal.shadowMid);
  shGrad.addColorStop(1, pal.shadowEdge);
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Soft-grey environment props
  drawPropsCanvas(ctx, propsList, pal.wallGrad, pal.isDark);

  // Muscle role & pulse setup
  const { primary, secondary } = getRenderedHighlightedMuscles(spec);
  const primarySet = new Set(primary);
  const secondarySet = new Set(secondary);
  const muscleRole = (mName) => {
    if (isolatedMuscle && mName !== isolatedMuscle) return null;
    if (primarySet.has(mName)) return 'primary';
    if (secondarySet.has(mName)) return 'secondary';
    return null;
  };
  const primaryAlpha = 0.62 + contractionIntensity * 0.36;
  const secondaryAlpha = 0.36 + contractionIntensity * 0.38;
  const fillFor = (role) => (role === 'primary' ? pal.redGrad : role === 'secondary' ? pal.orangeGrad : null);
  const alphaFor = (role) => (role === 'primary' ? primaryAlpha : role === 'secondary' ? secondaryAlpha : 0);

  const dirSign = pose.faceDir >= 0 ? 1 : -1;
  const lumbar = pose.spineLumbar || lerpPt(pose.hip, pose.shoulder, 0.35);
  const thoracic = pose.spineThoracic || lerpPt(pose.hip, pose.shoulder, 0.78);
  const sternalBase = [
    pose.shoulder[0] - (pose.neck[0] - pose.shoulder[0]) * 0.45,
    pose.shoulder[1] - (pose.neck[1] - pose.shoulder[1]) * 0.45,
  ];
  const headCx = (pose.neck[0] + pose.head[0]) * 0.52;
  const headCy = (pose.neck[1] + pose.head[1]) * 0.52;
  const headAngleDeg = (Math.atan2(pose.head[1] - pose.neck[1], pose.head[0] - pose.neck[0]) * 180) / Math.PI + 90;
  const hipMusclesActive = Boolean(
    muscleRole('glutes') || muscleRole('hip_abductors') || muscleRole('hip_flexors') || muscleRole('adductors')
  );

  const drawSegmentMuscleCanvas = (mName, aM, bM, rP, rB, rD, fracM, sA, sB, spread, count, isFar) => {
    const role = muscleRole(mName);
    const baseAlpha = isFar ? 0.92 : 1;
    if (role) {
      traceBellyCanvas(ctx, aM, bM, rP, rB, rD, fracM);
      ctx.fillStyle = fillFor(role);
      ctx.globalAlpha = baseAlpha * alphaFor(role) * (isFar ? 0.78 : 1);
      ctx.fill();
    }
    const segs = computeStriationSegments(sA, sB, spread, count);
    ctx.strokeStyle =
      role === 'primary' ? '#991b1b' : role === 'secondary' ? '#c2410c' : isFar ? '#64748b' : '#f8fafc';
    ctx.lineWidth = 0.65;
    ctx.lineCap = 'round';
    ctx.globalAlpha = baseAlpha * (role ? 0.55 : isFar ? 0.45 : 0.72);
    ctx.beginPath();
    for (let i = 0; i < segs.length; i++) {
      const [sx0, sy0, cx0, cy0, ex0, ey0] = segs[i];
      ctx.moveTo(sx0, sy0);
      ctx.quadraticCurveTo(cx0, cy0, ex0, ey0);
    }
    ctx.stroke();
    ctx.globalAlpha = baseAlpha;
  };

  const drawLimbCanvas = (shoulderPt, elbowPt, wristPt, palmPt, handPose, hipPt, kneePt, footObj, isFar) => {
    const baseAlpha = isFar ? 0.92 : 1;
    const grayFill = isFar ? pal.greyFar : pal.greyNear;
    const outlineCol = isFar ? '#475569' : '#334155';
    ctx.globalAlpha = baseAlpha;

    // 1. Thigh + Quad / Ham / Adductor
    traceBellyCanvas(ctx, hipPt, kneePt, isFar ? 6.2 : 6.9, isFar ? 6.7 : 7.4, isFar ? 4.3 : 4.7, 0.42);
    ctx.fillStyle = grayFill;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    const thighMidTop = lerpPt(hipPt, kneePt, 0.14);
    const thighMidBot = lerpPt(hipPt, kneePt, 0.9);
    const qA = [thighMidTop[0] + dirSign * 1.4, thighMidTop[1]];
    const qB = [thighMidBot[0] + dirSign * 1.2, thighMidBot[1]];
    drawSegmentMuscleCanvas('quadriceps', qA, qB, 3.8, 5.0, 2.9, 0.46, thighMidTop, thighMidBot, 2.8, 3, isFar);

    const hA = [thighMidTop[0] - dirSign * 1.6, thighMidTop[1]];
    const hB = [thighMidBot[0] - dirSign * 1.4, thighMidBot[1]];
    drawSegmentMuscleCanvas('hamstrings', hA, hB, 3.4, 4.2, 2.4, 0.46, hA, hB, 1.9, 2, isFar);

    if (muscleRole('adductors')) {
      const addA = [hipPt[0] + dirSign * 0.4, hipPt[1] + 2];
      const addB = lerpPt(hipPt, kneePt, 0.65);
      drawSegmentMuscleCanvas('adductors', addA, addB, 2.8, 3.1, 1.5, 0.42, hipPt, addB, 1.4, 2, isFar);
    }

    // 2. Shank + Calf / Tibialis Anterior (soft un-stroked patella blend!)
    traceBellyCanvas(ctx, kneePt, footObj.ankle, isFar ? 4.2 : 4.6, isFar ? 4.7 : 5.3, isFar ? 2.5 : 2.7, 0.36);
    ctx.fillStyle = grayFill;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Soft un-stroked patellar tendon bridge over knee
    ctx.beginPath();
    ctx.ellipse(kneePt[0], kneePt[1], isFar ? 3.2 : 3.6, isFar ? 3.8 : 4.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f1f5f9';
    ctx.globalAlpha = baseAlpha * 0.58;
    ctx.fill();
    ctx.globalAlpha = baseAlpha;

    const calfTop = lerpPt(kneePt, footObj.ankle, 0.16);
    const calfBot = lerpPt(kneePt, footObj.ankle, 0.78);
    drawSegmentMuscleCanvas(
      'calves',
      [calfTop[0] - dirSign * 1.1, calfTop[1]],
      [calfBot[0] - dirSign * 0.9, calfBot[1]],
      2.8,
      3.8,
      1.6,
      0.36,
      calfTop,
      calfBot,
      2.0,
      2,
      isFar
    );
    if (muscleRole('tibialis_anterior')) {
      drawSegmentMuscleCanvas(
        'tibialis_anterior',
        [calfTop[0] + dirSign * 1.3, calfTop[1]],
        [calfBot[0] + dirSign * 1.1, calfBot[1]],
        1.7,
        2.1,
        1.1,
        0.38,
        calfTop,
        calfBot,
        1.2,
        1,
        isFar
      );
    }

    // 3. Barefoot 5-toe foot
    drawBarefootCanvas(ctx, footObj, isFar, pose.faceDir);

    // 4. Upper arm + Biceps / Triceps
    traceBellyCanvas(ctx, shoulderPt, elbowPt, isFar ? 4.2 : 4.6, isFar ? 4.6 : 5.1, isFar ? 3.1 : 3.4, 0.44);
    ctx.fillStyle = grayFill;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    const biA = lerpPt(shoulderPt, elbowPt, 0.18);
    const biB = lerpPt(shoulderPt, elbowPt, 0.88);
    drawSegmentMuscleCanvas('biceps', biA, biB, 2.5, 3.4, 1.9, 0.5, shoulderPt, elbowPt, 1.7, 2, isFar);

    const trA0 = lerpPt(shoulderPt, elbowPt, 0.16);
    const trB0 = lerpPt(shoulderPt, elbowPt, 0.86);
    drawSegmentMuscleCanvas(
      'triceps',
      [trA0[0] - dirSign * 1.4, trA0[1]],
      [trB0[0] - dirSign * 1.2, trB0[1]],
      2.4,
      3.3,
      1.8,
      0.4,
      shoulderPt,
      elbowPt,
      1.7,
      2,
      isFar
    );

    // 5. Forearm + Soft un-stroked elbow highlight
    traceBellyCanvas(ctx, elbowPt, wristPt, isFar ? 3.4 : 3.8, isFar ? 3.6 : 4.1, isFar ? 2.1 : 2.3, 0.3);
    ctx.fillStyle = grayFill;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(elbowPt[0], elbowPt[1], isFar ? 2.4 : 2.7, 0, Math.PI * 2);
    ctx.fillStyle = '#f1f5f9';
    ctx.globalAlpha = baseAlpha * 0.52;
    ctx.fill();
    ctx.globalAlpha = baseAlpha;

    drawSegmentMuscleCanvas('forearms', elbowPt, wristPt, isFar ? 3.4 : 3.8, isFar ? 3.6 : 4.1, isFar ? 2.1 : 2.3, 0.3, elbowPt, wristPt, 1.5, 2, isFar);

    // 6. Deltoid cap (soft contoured shoulder cap)
    ctx.beginPath();
    ctx.ellipse(shoulderPt[0], shoulderPt[1] + 0.6, isFar ? 4.9 : 5.6, isFar ? 5.1 : 5.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = grayFill;
    ctx.fill();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    const drawDelt = (mName, dxOff, dyOff, rx, ry) => {
      const role = muscleRole(mName);
      if (!role) return;
      ctx.beginPath();
      ctx.ellipse(shoulderPt[0] + dxOff, shoulderPt[1] + dyOff, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = fillFor(role);
      ctx.globalAlpha = baseAlpha * alphaFor(role);
      ctx.fill();
      ctx.globalAlpha = baseAlpha;
    };
    drawDelt('anterior_deltoid', dirSign * 1.8, 0.5, 3.3, 4.7);
    drawDelt('lateral_deltoid', 0, 0.8, 3.6, 5.0);
    drawDelt('posterior_deltoid', -dirSign * 1.8, 0.4, 3.2, 4.6);

    // 7. Articulated Hand
    drawHandCanvas(ctx, wristPt, palmPt, handPose, isFar, pose.faceDir);
  };

  // ---------------- FAR LAYER ----------------
  drawLimbCanvas(
    pose.farShoulder,
    pose.farElbow,
    pose.farWrist,
    pose.farPalm,
    pose.farHandPose || 'open',
    pose.farHip,
    pose.farKnee,
    pose.farFoot,
    true
  );

  // Far Shorts Leg Sleeve
  const farThighShortsEnd = lerpPt(pose.farHip, pose.farKnee, 0.37);
  traceBellyCanvas(ctx, pose.farHip, farThighShortsEnd, 6.8, 6.9, 5.9, 0.5);
  ctx.fillStyle = pal.shortsFarFill;
  ctx.globalAlpha = 0.92;
  ctx.fill();
  ctx.strokeStyle = pal.shortsFarStroke;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Cloth towel links drawn between far hand and near hand grip!
  drawTowelLinksCanvas(ctx, pose);

  // ---------------- TORSO, 3-SEGMENT SPINE, NECK & BALD HEAD ----------------
  // Neck cylinder
  traceBellyCanvas(ctx, sternalBase, [headCx, headCy], 5.2, 4.6, 4.3, 0.5);
  ctx.fillStyle = pal.greyNear;
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(sternalBase[0], sternalBase[1]);
  ctx.lineTo(headCx - dirSign * 1.4, headCy + 2);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 0.7;
  ctx.globalAlpha = 0.65;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Sculpted athletic torso
  const torsoC = computeTorsoContour(pose, lumbar, thoracic);
  traceTorsoCanvas(ctx, torsoC, pose.shoulder);
  ctx.fillStyle = pal.greyNear;
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 0.95;
  ctx.stroke();

  // Pectorals
  {
    const pecTop = lerpPt(pose.shoulder, thoracic, 0.25);
    const pecA = [pecTop[0] - dirSign * 1.2, pecTop[1]];
    const pecB = [pecTop[0] + dirSign * 4.5, pecTop[1] + 2.8];
    const role = muscleRole('pectorals');
    traceBellyCanvas(ctx, pecA, pecB, 4.1, 4.8, 3.4, 0.5);
    ctx.fillStyle = role ? fillFor(role) : '#cbd5e1';
    ctx.globalAlpha = role ? alphaFor(role) : 0.62;
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.6;
    ctx.globalAlpha = 1;
    ctx.stroke();

    const segs = computeStriationSegments(pecA, pecB, 2.3, 3);
    ctx.strokeStyle = role ? '#991b1b' : '#f8fafc';
    ctx.lineWidth = 0.65;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    for (let i = 0; i < segs.length; i++) {
      ctx.moveTo(segs[i][0], segs[i][1]);
      ctx.quadraticCurveTo(segs[i][2], segs[i][3], segs[i][4], segs[i][5]);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Rectus Abdominis (6-pack aponeurosis)
  {
    const absTop = lerpPt(pose.hip, thoracic, 0.86);
    const absBot = lerpPt(pose.hip, lumbar, 0.35);
    const absA = [absTop[0] + dirSign * 2.6, absTop[1]];
    const absB = [absBot[0] + dirSign * 2.6, absBot[1]];
    const role = muscleRole('rectus_abdominis');
    traceBellyCanvas(ctx, absA, absB, 3.4, 3.8, 3.1, 0.5);
    ctx.fillStyle = role ? fillFor(role) : '#e2e8f0';
    ctx.globalAlpha = role ? alphaFor(role) : 0.72;
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.55;
    ctx.globalAlpha = 1;
    ctx.stroke();

    ctx.strokeStyle = role ? '#991b1b' : '#64748b';
    ctx.lineWidth = 0.6;
    ctx.globalAlpha = 0.6;
    const tFrac = [0.28, 0.54, 0.78];
    ctx.beginPath();
    for (let i = 0; i < tFrac.length; i++) {
      const segPt = lerpPt(absA, absB, tFrac[i]);
      ctx.moveTo(segPt[0] - 2.3, segPt[1]);
      ctx.lineTo(segPt[0] + 2.3, segPt[1]);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Obliques + Posterior Chain
  {
    const obA = lerpPt(pose.hip, thoracic, 0.76);
    const obB = lerpPt(pose.hip, lumbar, 0.25);
    drawSegmentMuscleCanvas('obliques', obA, obB, 2.8, 3.2, 2.6, 0.5, obA, obB, 1.5, 2, false);

    const backShift = -dirSign * 4.0;
    drawSegmentMuscleCanvas(
      'trapezius',
      [pose.shoulder[0] - dirSign * 2, pose.shoulder[1] - 1],
      [thoracic[0] + backShift, thoracic[1]],
      3.8,
      4.3,
      3.0,
      0.45,
      pose.shoulder,
      thoracic,
      1.8,
      2,
      false
    );
    drawSegmentMuscleCanvas(
      'rhomboids_mid_back',
      [thoracic[0] + backShift, thoracic[1] - 2],
      [lumbar[0] + backShift, lumbar[1] - 2],
      3.0,
      3.4,
      2.7,
      0.5,
      thoracic,
      lumbar,
      1.5,
      2,
      false
    );
    drawSegmentMuscleCanvas(
      'lats',
      [pose.shoulder[0] - dirSign * 1.5, pose.shoulder[1] + 5],
      [lumbar[0] + backShift * 0.5, lumbar[1]],
      4.1,
      4.8,
      3.0,
      0.48,
      thoracic,
      pose.hip,
      2.1,
      3,
      false
    );
    drawSegmentMuscleCanvas(
      'erector_spinae',
      [lumbar[0] + backShift, lumbar[1]],
      [pose.hip[0] - dirSign * 2.5, pose.hip[1]],
      2.8,
      3.1,
      2.6,
      0.5,
      lumbar,
      pose.hip,
      1.4,
      2,
      false
    );
  }

  // Bald, Expressionless Sculpted Head
  ctx.save();
  ctx.translate(headCx, headCy);
  ctx.rotate((headAngleDeg * Math.PI) / 180);

  ctx.beginPath();
  ctx.ellipse(0, 0, 7.8, 10.0, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 0.95;
  ctx.stroke();

  // Jawline & zygomatic shadow plane
  ctx.beginPath();
  ctx.moveTo(dirSign * 1.2, -7.6);
  ctx.quadraticCurveTo(dirSign * 7.2, -1.5, dirSign * 5.6, 5.8);
  ctx.quadraticCurveTo(dirSign * 1.2, 9.6, -dirSign * 2.6, 8.2);
  ctx.quadraticCurveTo(dirSign * 0.6, 3.4, dirSign * 1.2, -7.6);
  ctx.closePath();
  ctx.fillStyle = '#cbd5e1';
  ctx.globalAlpha = 0.72;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Nose bridge & neutral brow line
  ctx.beginPath();
  ctx.moveTo(dirSign * 4.0, -2.3);
  ctx.lineTo(dirSign * 7.3, -0.8);
  ctx.lineTo(dirSign * 6.5, 1.7);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Ear contour
  ctx.beginPath();
  ctx.ellipse(-dirSign * 1.5, 0.6, 1.35, 2.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#cbd5e1';
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 0.65;
  ctx.stroke();
  ctx.restore();

  // ---------------- PELVIS / TAILORED BLACK SHORTS & NEAR LAYER ----------------
  const shortsPts = computeShortsPelvisPoints(pose, dirSign);
  ctx.beginPath();
  ctx.moveTo(shortsPts.waistBack[0], shortsPts.waistBack[1]);
  ctx.lineTo(shortsPts.waistFront[0], shortsPts.waistFront[1]);
  ctx.lineTo(shortsPts.frontHip[0], shortsPts.frontHip[1]);
  ctx.lineTo(shortsPts.groin[0], shortsPts.groin[1]);
  ctx.lineTo(shortsPts.gluteFold[0], shortsPts.gluteFold[1]);
  ctx.quadraticCurveTo(shortsPts.glutePeak[0], shortsPts.glutePeak[1], shortsPts.waistBack[0], shortsPts.waistBack[1]);
  ctx.closePath();
  ctx.fillStyle = pal.shortsFill;
  ctx.fill();
  ctx.strokeStyle = pal.shortsStroke;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  const nearThighShortsEnd = lerpPt(pose.nearHip, pose.nearKnee, 0.37);
  traceBellyCanvas(ctx, pose.nearHip, nearThighShortsEnd, 7.2, 7.3, 6.1, 0.5);
  ctx.fillStyle = pal.shortsFill;
  ctx.globalAlpha = hipMusclesActive ? 0.82 : 1;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = pal.shortsStroke;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Shorts Waistband seam highlight
  ctx.beginPath();
  ctx.moveTo(shortsPts.waistBack[0], shortsPts.waistBack[1]);
  ctx.lineTo(shortsPts.waistFront[0], shortsPts.waistFront[1]);
  ctx.strokeStyle = pal.shortsSeam;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Hip / Gluteal Cutaway Highlights
  if (muscleRole('glutes')) {
    const r = muscleRole('glutes');
    ctx.beginPath();
    ctx.ellipse(pose.nearHip[0] - dirSign * 3.0, pose.nearHip[1] + 0.6, 5.2, 5.9, 0, 0, Math.PI * 2);
    ctx.fillStyle = fillFor(r);
    ctx.globalAlpha = alphaFor(r) * 0.9;
    ctx.fill();
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 0.6;
    ctx.globalAlpha = 1;
    ctx.stroke();
  }
  if (muscleRole('hip_abductors')) {
    const r = muscleRole('hip_abductors');
    ctx.beginPath();
    ctx.ellipse(pose.nearHip[0] - dirSign * 0.8, pose.nearHip[1] - 1.2, 3.5, 4.1, 0, 0, Math.PI * 2);
    ctx.fillStyle = fillFor(r);
    ctx.globalAlpha = alphaFor(r) * 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (muscleRole('hip_flexors')) {
    const r = muscleRole('hip_flexors');
    ctx.beginPath();
    ctx.ellipse(pose.nearHip[0] + dirSign * 2.2, pose.nearHip[1] + 1.8, 2.7, 4.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = fillFor(r);
    ctx.globalAlpha = alphaFor(r) * 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Near Leg & Near Arm (over towel end!)
  drawLimbCanvas(
    pose.nearShoulder,
    pose.nearElbow,
    pose.nearWrist,
    pose.nearPalm,
    pose.nearHandPose || 'open',
    pose.nearHip,
    pose.nearKnee,
    pose.nearFoot,
    false
  );

  // Handheld equipment (loaded backpack or dumbbell)
  if (pose.handProp && pose.handProp.kind === 'backpack') {
    ctx.save();
    ctx.translate(pose.handProp.x, pose.handProp.y);
    ctx.rotate(((pose.handProp.angleDeg || 0) * Math.PI) / 180);
    fillRoundedRectCanvas(ctx, -12, -3, 24, 28, 5, '#cbd5e1', '#475569', 1.2);
    fillRoundedRectCanvas(ctx, -8, 8, 16, 12, 2.5, '#94a3b8', '#475569', 0.9);
    ctx.beginPath();
    ctx.moveTo(-5, -3);
    ctx.quadraticCurveTo(0, -9, 5, -3);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }
  if (pose.handProp && pose.handProp.kind === 'dumbbell') {
    const halfL = (pose.handProp.length || 26) * 0.5;
    const plateR = pose.handProp.plateR || 6.8;
    ctx.save();
    ctx.translate(pose.handProp.x, pose.handProp.y);
    ctx.rotate(((pose.handProp.angleDeg || 0) * Math.PI) / 180);
    fillRoundedRectCanvas(ctx, -halfL + 3, -1.6, (halfL - 3) * 2, 3.2, 1, '#94a3b8', '#334155', 0.85);
    fillRoundedRectCanvas(ctx, -halfL, -plateR, 5.5, plateR * 2, 1.8, '#64748b', '#334155', 0.95);
    fillRoundedRectCanvas(ctx, halfL - 5.5, -plateR, 5.5, plateR * 2, 1.8, '#64748b', '#334155', 0.95);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Style Bible 175 cm Anatomical Male SVG Component (visual parity with Canvas 2D renderer).
 */
export function AnatomicalFigureSvg({
  spec,
  evaluation,
  uid,
  isolatedMuscle = null,
}) {
  const { pose, contractionIntensity = 0.7 } = evaluation;
  const propsList = buildPropsList(spec?.props || []);

  const { primary, secondary } = getRenderedHighlightedMuscles(spec);
  const primarySet = new Set(primary);
  const secondarySet = new Set(secondary);

  const muscleRole = (mName) => {
    if (isolatedMuscle && mName !== isolatedMuscle) return null;
    if (primarySet.has(mName)) return 'primary';
    if (secondarySet.has(mName)) return 'secondary';
    return null;
  };

  const primaryOpacity = Number((0.62 + contractionIntensity * 0.36).toFixed(3));
  const secondaryOpacity = Number((0.36 + contractionIntensity * 0.38).toFixed(3));

  const fillFor = (role) => {
    if (role === 'primary') return `url(#anat-red-${uid})`;
    if (role === 'secondary') return `url(#anat-orange-${uid})`;
    return null;
  };
  const opacityFor = (role) => (role === 'primary' ? primaryOpacity : role === 'secondary' ? secondaryOpacity : 0);

  const headCx = (pose.neck[0] + pose.head[0]) * 0.52;
  const headCy = (pose.neck[1] + pose.head[1]) * 0.52;
  const headAngleDeg = (Math.atan2(pose.head[1] - pose.neck[1], pose.head[0] - pose.neck[0]) * 180) / Math.PI + 90;
  const dirSign = pose.faceDir >= 0 ? 1 : -1;

  const lumbar = pose.spineLumbar || lerpPt(pose.hip, pose.shoulder, 0.35);
  const thoracic = pose.spineThoracic || lerpPt(pose.hip, pose.shoulder, 0.78);
  const sternalBase = [
    pose.shoulder[0] - (pose.neck[0] - pose.shoulder[0]) * 0.45,
    pose.shoulder[1] - (pose.neck[1] - pose.shoulder[1]) * 0.45,
  ];

  const shadowLeft =
    Math.min(pose.nearFoot.heel[0], pose.nearFoot.toe[0], pose.farFoot.heel[0], pose.farFoot.toe[0], pose.nearWrist[0], pose.hip[0]) - 8;
  const shadowRight =
    Math.max(pose.nearFoot.heel[0], pose.nearFoot.toe[0], pose.nearWrist[0], pose.nearPalm[0], pose.hip[0], pose.head[0]) + 8;

  const hipMusclesActive =
    Boolean(muscleRole('glutes') || muscleRole('hip_abductors') || muscleRole('hip_flexors') || muscleRole('adductors'));

  const renderSegmentHighlightAndStriations = (mName, pathD, a, b, spread, count, isFar = false) => {
    const role = muscleRole(mName);
    const striations = buildStriationPaths(a, b, spread, count);
    return (
      <g
        key={`${mName}-${isFar ? 'far' : 'near'}`}
        data-muscle={role ? mName : undefined}
        data-muscle-role={role || undefined}
      >
        {role && (
          <path
            d={pathD}
            fill={fillFor(role)}
            fillOpacity={isFar ? opacityFor(role) * 0.78 : opacityFor(role)}
          />
        )}
        {striations.map((sPath, idx) => (
          <path
            key={idx}
            d={sPath}
            fill="none"
            stroke={role === 'primary' ? '#991b1b' : role === 'secondary' ? '#c2410c' : isFar ? '#64748b' : '#f8fafc'}
            strokeWidth="0.65"
            strokeOpacity={role ? 0.55 : isFar ? 0.45 : 0.72}
            strokeLinecap="round"
          />
        ))}
      </g>
    );
  };

  const renderLimbMuscles = (sidePrefix, shoulderPt, elbowPt, wristPt, palmPt, handPose, hipPt, kneePt, footObj, isFar) => {
    const thighBase = buildBellyPath(hipPt, kneePt, isFar ? 6.2 : 6.9, isFar ? 6.7 : 7.4, isFar ? 4.3 : 4.7, 0.42);
    const shankBase = buildBellyPath(kneePt, footObj.ankle, isFar ? 4.2 : 4.6, isFar ? 4.7 : 5.3, isFar ? 2.5 : 2.7, 0.36);
    const uArmBase = buildBellyPath(shoulderPt, elbowPt, isFar ? 4.2 : 4.6, isFar ? 4.6 : 5.1, isFar ? 3.1 : 3.4, 0.44);
    const fArmBase = buildBellyPath(elbowPt, wristPt, isFar ? 3.4 : 3.8, isFar ? 3.6 : 4.1, isFar ? 2.1 : 2.3, 0.3);

    const grayFill = isFar ? `url(#anat-grey-far-${uid})` : `url(#anat-grey-near-${uid})`;
    const outlineCol = isFar ? '#475569' : '#334155';

    const thighMidTop = lerpPt(hipPt, kneePt, 0.14);
    const thighMidBot = lerpPt(hipPt, kneePt, 0.9);
    const quadPath = buildBellyPath(
      [thighMidTop[0] + dirSign * 1.4, thighMidTop[1]],
      [thighMidBot[0] + dirSign * 1.2, thighMidBot[1]],
      3.8, 5.0, 2.9, 0.46
    );
    const hamPath = buildBellyPath(
      [thighMidTop[0] - dirSign * 1.6, thighMidTop[1]],
      [thighMidBot[0] - dirSign * 1.4, thighMidBot[1]],
      3.4, 4.2, 2.4, 0.46
    );
    const adductorPath = buildBellyPath(
      [hipPt[0] + dirSign * 0.4, hipPt[1] + 2],
      lerpPt(hipPt, kneePt, 0.65),
      2.8, 3.1, 1.5, 0.42
    );

    const calfTop = lerpPt(kneePt, footObj.ankle, 0.16);
    const calfBot = lerpPt(kneePt, footObj.ankle, 0.78);
    const calfPath = buildBellyPath(
      [calfTop[0] - dirSign * 1.1, calfTop[1]],
      [calfBot[0] - dirSign * 0.9, calfBot[1]],
      2.8, 3.8, 1.6, 0.36
    );
    const tibPath = buildBellyPath(
      [calfTop[0] + dirSign * 1.3, calfTop[1]],
      [calfBot[0] + dirSign * 1.1, calfBot[1]],
      1.7, 2.1, 1.1, 0.38
    );

    const bicepsPath = buildBellyPath(lerpPt(shoulderPt, elbowPt, 0.18), lerpPt(shoulderPt, elbowPt, 0.88), 2.5, 3.4, 1.9, 0.5);
    const tricepsPath = buildBellyPath(
      [lerpPt(shoulderPt, elbowPt, 0.16)[0] - dirSign * 1.4, lerpPt(shoulderPt, elbowPt, 0.16)[1]],
      [lerpPt(shoulderPt, elbowPt, 0.86)[0] - dirSign * 1.2, lerpPt(shoulderPt, elbowPt, 0.86)[1]],
      2.4, 3.3, 1.8, 0.4
    );

    return (
      <g className={`anatomical-limb-${sidePrefix}`} opacity={isFar ? 0.92 : 1}>
        <path d={thighBase} fill={grayFill} stroke={outlineCol} strokeWidth="0.9" />
        {renderSegmentHighlightAndStriations('quadriceps', quadPath, thighMidTop, thighMidBot, 2.8, 3, isFar)}
        {renderSegmentHighlightAndStriations('hamstrings', hamPath, [thighMidTop[0] - dirSign * 1.6, thighMidTop[1]], [thighMidBot[0] - dirSign * 1.4, thighMidBot[1]], 1.9, 2, isFar)}
        {muscleRole('adductors') && renderSegmentHighlightAndStriations('adductors', adductorPath, hipPt, lerpPt(hipPt, kneePt, 0.65), 1.4, 2, isFar)}

        <path d={shankBase} fill={grayFill} stroke={outlineCol} strokeWidth="0.85" />
        <ellipse cx={kneePt[0].toFixed(1)} cy={kneePt[1].toFixed(1)} rx={isFar ? 3.2 : 3.6} ry={isFar ? 3.8 : 4.2} fill="#f1f5f9" opacity="0.58" />
        {renderSegmentHighlightAndStriations('calves', calfPath, calfTop, calfBot, 2.0, 2, isFar)}
        {muscleRole('tibialis_anterior') && renderSegmentHighlightAndStriations('tibialis_anterior', tibPath, calfTop, calfBot, 1.2, 1, isFar)}

        <AnatomicalBarefootSvg foot={footObj} isFar={isFar} faceDir={pose.faceDir} />

        <path d={uArmBase} fill={grayFill} stroke={outlineCol} strokeWidth="0.85" />
        {renderSegmentHighlightAndStriations('biceps', bicepsPath, shoulderPt, elbowPt, 1.7, 2, isFar)}
        {renderSegmentHighlightAndStriations('triceps', tricepsPath, shoulderPt, elbowPt, 1.7, 2, isFar)}

        <path d={fArmBase} fill={grayFill} stroke={outlineCol} strokeWidth="0.8" />
        <circle cx={elbowPt[0].toFixed(1)} cy={elbowPt[1].toFixed(1)} r={isFar ? 2.4 : 2.7} fill="#f1f5f9" opacity="0.52" />
        {renderSegmentHighlightAndStriations('forearms', fArmBase, elbowPt, wristPt, 1.5, 2, isFar)}

        <ellipse cx={shoulderPt[0].toFixed(1)} cy={(shoulderPt[1] + 0.6).toFixed(1)} rx={isFar ? 4.9 : 5.6} ry={isFar ? 5.1 : 5.8} fill={grayFill} stroke={outlineCol} strokeWidth="0.8" />
        {muscleRole('anterior_deltoid') && (
          <ellipse cx={(shoulderPt[0] + dirSign * 1.8).toFixed(1)} cy={(shoulderPt[1] + 0.5).toFixed(1)} rx="3.3" ry="4.7" fill={fillFor(muscleRole('anterior_deltoid'))} fillOpacity={opacityFor(muscleRole('anterior_deltoid'))} data-muscle="anterior_deltoid" data-muscle-role={muscleRole('anterior_deltoid')} />
        )}
        {muscleRole('lateral_deltoid') && (
          <ellipse cx={shoulderPt[0].toFixed(1)} cy={(shoulderPt[1] + 0.8).toFixed(1)} rx="3.6" ry="5.0" fill={fillFor(muscleRole('lateral_deltoid'))} fillOpacity={opacityFor(muscleRole('lateral_deltoid'))} data-muscle="lateral_deltoid" data-muscle-role={muscleRole('lateral_deltoid')} />
        )}
        {muscleRole('posterior_deltoid') && (
          <ellipse cx={(shoulderPt[0] - dirSign * 1.8).toFixed(1)} cy={(shoulderPt[1] + 0.4).toFixed(1)} rx="3.2" ry="4.6" fill={fillFor(muscleRole('posterior_deltoid'))} fillOpacity={opacityFor(muscleRole('posterior_deltoid'))} data-muscle="posterior_deltoid" data-muscle-role={muscleRole('posterior_deltoid')} />
        )}

        <AnatomicalHandSvg wrist={wristPt} palm={palmPt} handPose={handPose} isFar={isFar} faceDir={pose.faceDir} />
      </g>
    );
  };

  const torsoC = computeTorsoContour(pose, lumbar, thoracic);
  const torsoPath = buildTorsoSvgPath(torsoC, pose.shoulder);
  const shortsPts = computeShortsPelvisPoints(pose, dirSign);
  const pelvisPath = `M ${shortsPts.waistBack[0].toFixed(1)} ${shortsPts.waistBack[1].toFixed(1)} L ${shortsPts.waistFront[0].toFixed(1)} ${shortsPts.waistFront[1].toFixed(1)} L ${shortsPts.frontHip[0].toFixed(1)} ${shortsPts.frontHip[1].toFixed(1)} L ${shortsPts.groin[0].toFixed(1)} ${shortsPts.groin[1].toFixed(1)} L ${shortsPts.gluteFold[0].toFixed(1)} ${shortsPts.gluteFold[1].toFixed(1)} Q ${shortsPts.glutePeak[0].toFixed(1)} ${shortsPts.glutePeak[1].toFixed(1)} ${shortsPts.waistBack[0].toFixed(1)} ${shortsPts.waistBack[1].toFixed(1)} Z`;

  const nearThighShortsEnd = lerpPt(pose.nearHip, pose.nearKnee, 0.37);
  const farThighShortsEnd = lerpPt(pose.farHip, pose.farKnee, 0.37);

  return (
    <svg
      viewBox={`0 0 ${STAGE_VIEWBOX.width} ${STAGE_VIEWBOX.height}`}
      className="w-full h-full select-none block bg-white"
      role="img"
      aria-label={`${spec?.label || 'Exercise'} anatomical movement diagram`}
    >
      <defs>
        <linearGradient id={`anat-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="86%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f8fafc" />
        </linearGradient>
        <radialGradient id={`anat-shadow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0f172a" stopOpacity="0.24" />
          <stop offset="70%" stopColor="#334155" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`anat-grey-near-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="55%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
        <linearGradient id={`anat-grey-far-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="60%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id={`anat-red-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="55%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#b91c1c" />
        </linearGradient>
        <linearGradient id={`anat-orange-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fb923c" />
          <stop offset="60%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width={STAGE_VIEWBOX.width} height={STAGE_VIEWBOX.height} fill={`url(#anat-bg-${uid})`} />
      <ellipse cx={(shadowLeft + shadowRight) * 0.5} cy={STAGE_VIEWBOX.floorY + 3.5} rx={Math.max(26, (shadowRight - shadowLeft) * 0.48)} ry="5.5" fill={`url(#anat-shadow-${uid})`} />

      {renderAnatomicalPropsSvg(propsList, pose, { includeTowelLinks: false })}

      {renderLimbMuscles('far', pose.farShoulder, pose.farElbow, pose.farWrist, pose.farPalm, pose.farHandPose || 'open', pose.farHip, pose.farKnee, pose.farFoot, true)}
      <path d={buildBellyPath(pose.farHip, farThighShortsEnd, 6.8, 6.9, 5.9, 0.5)} fill="#1e293b" stroke="#0f172a" strokeWidth="0.8" opacity="0.92" />

      {renderAnatomicalPropsSvg([], pose, { includeTowelLinks: true })}

      <g className="anatomical-torso-head">
        <path d={buildBellyPath(sternalBase, [headCx, headCy], 5.2, 4.6, 4.3, 0.5)} fill={`url(#anat-grey-near-${uid})`} stroke="#475569" strokeWidth="0.8" />
        <line x1={sternalBase[0].toFixed(1)} y1={sternalBase[1].toFixed(1)} x2={(headCx - dirSign * 1.4).toFixed(1)} y2={(headCy + 2).toFixed(1)} stroke="#64748b" strokeWidth="0.7" opacity="0.65" />
        <path d={torsoPath} fill={`url(#anat-grey-near-${uid})`} stroke="#334155" strokeWidth="0.95" />

        {(() => {
          const pecTop = lerpPt(pose.shoulder, thoracic, 0.25);
          const pecFront = [pecTop[0] + dirSign * 4.5, pecTop[1] + 2.8];
          const pecPath = buildBellyPath([pecTop[0] - dirSign * 1.2, pecTop[1]], pecFront, 4.1, 4.8, 3.4, 0.5);
          const role = muscleRole('pectorals');
          return (
            <g data-muscle={role ? 'pectorals' : undefined} data-muscle-role={role || undefined}>
              <path d={pecPath} fill={role ? fillFor(role) : '#cbd5e1'} fillOpacity={role ? opacityFor(role) : 0.62} stroke="#475569" strokeWidth="0.6" />
              {buildStriationPaths([pecTop[0] - dirSign * 1.2, pecTop[1]], pecFront, 2.3, 3).map((sp, i) => (
                <path key={i} d={sp} fill="none" stroke={role ? '#991b1b' : '#f8fafc'} strokeWidth="0.65" strokeOpacity="0.65" />
              ))}
            </g>
          );
        })()}

        {(() => {
          const absTop = lerpPt(pose.hip, thoracic, 0.86);
          const absBot = lerpPt(pose.hip, lumbar, 0.35);
          const absA = [absTop[0] + dirSign * 2.6, absTop[1]];
          const absB = [absBot[0] + dirSign * 2.6, absBot[1]];
          const absPath = buildBellyPath(absA, absB, 3.4, 3.8, 3.1, 0.5);
          const role = muscleRole('rectus_abdominis');
          return (
            <g data-muscle={role ? 'rectus_abdominis' : undefined} data-muscle-role={role || undefined}>
              <path d={absPath} fill={role ? fillFor(role) : '#e2e8f0'} fillOpacity={role ? opacityFor(role) : 0.72} stroke="#64748b" strokeWidth="0.55" />
              {[0.28, 0.54, 0.78].map((t, i) => {
                const segPt = lerpPt(absA, absB, t);
                return (
                  <line key={i} x1={(segPt[0] - 2.3).toFixed(1)} y1={segPt[1].toFixed(1)} x2={(segPt[0] + 2.3).toFixed(1)} y2={segPt[1].toFixed(1)} stroke={role ? '#991b1b' : '#64748b'} strokeWidth="0.6" opacity="0.6" />
                );
              })}
            </g>
          );
        })()}

        {(() => {
          const obA = lerpPt(pose.hip, thoracic, 0.76);
          const obB = lerpPt(pose.hip, lumbar, 0.25);
          const obPath = buildBellyPath(obA, obB, 2.8, 3.2, 2.6, 0.5);
          return renderSegmentHighlightAndStriations('obliques', obPath, obA, obB, 1.5, 2, false);
        })()}

        {(() => {
          const backShift = -dirSign * 4.0;
          const trapPath = buildBellyPath([pose.shoulder[0] - dirSign * 2, pose.shoulder[1] - 1], [thoracic[0] + backShift, thoracic[1]], 3.8, 4.3, 3.0, 0.45);
          const rhomPath = buildBellyPath([thoracic[0] + backShift, thoracic[1] - 2], [lumbar[0] + backShift, lumbar[1] - 2], 3.0, 3.4, 2.7, 0.5);
          const latPath = buildBellyPath([pose.shoulder[0] - dirSign * 1.5, pose.shoulder[1] + 5], [lumbar[0] + backShift * 0.5, lumbar[1]], 4.1, 4.8, 3.0, 0.48);
          const erectorPath = buildBellyPath([lumbar[0] + backShift, lumbar[1]], [pose.hip[0] - dirSign * 2.5, pose.hip[1]], 2.8, 3.1, 2.6, 0.5);
          return (
            <>
              {renderSegmentHighlightAndStriations('trapezius', trapPath, pose.shoulder, thoracic, 1.8, 2, false)}
              {renderSegmentHighlightAndStriations('rhomboids_mid_back', rhomPath, thoracic, lumbar, 1.5, 2, false)}
              {renderSegmentHighlightAndStriations('lats', latPath, thoracic, pose.hip, 2.1, 3, false)}
              {renderSegmentHighlightAndStriations('erector_spinae', erectorPath, lumbar, pose.hip, 1.4, 2, false)}
            </>
          );
        })()}

        <g transform={`translate(${headCx.toFixed(1)}, ${headCy.toFixed(1)}) rotate(${headAngleDeg.toFixed(1)})`}>
          <ellipse cx="0" cy="0" rx="7.8" ry="10.0" fill="#e2e8f0" stroke="#475569" strokeWidth="0.95" />
          <path d={`M ${(dirSign * 1.2).toFixed(1)} -7.6 Q ${(dirSign * 7.2).toFixed(1)} -1.5 ${(dirSign * 5.6).toFixed(1)} 5.8 Q ${(dirSign * 1.2).toFixed(1)} 9.6 ${(-dirSign * 2.6).toFixed(1)} 8.2 Q ${(dirSign * 0.6).toFixed(1)} 3.4 ${(dirSign * 1.2).toFixed(1)} -7.6 Z`} fill="#cbd5e1" opacity="0.72" />
          <path d={`M ${(dirSign * 4.0).toFixed(1)} -2.3 L ${(dirSign * 7.3).toFixed(1)} -0.8 L ${(dirSign * 6.5).toFixed(1)} 1.7`} fill="none" stroke="#64748b" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx={(-dirSign * 1.5).toFixed(1)} cy="0.6" rx="1.35" ry="2.5" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.65" />
        </g>
      </g>

      <path d={pelvisPath} fill="#111827" stroke="#030712" strokeWidth="0.9" />
      <path d={buildBellyPath(pose.nearHip, nearThighShortsEnd, 7.2, 7.3, 6.1, 0.5)} fill="#111827" stroke="#030712" strokeWidth="0.9" fillOpacity={hipMusclesActive ? 0.82 : 1} />
      <line x1={shortsPts.waistBack[0].toFixed(1)} y1={shortsPts.waistBack[1].toFixed(1)} x2={shortsPts.waistFront[0].toFixed(1)} y2={shortsPts.waistFront[1].toFixed(1)} stroke="#374151" strokeWidth="1.1" />

      {muscleRole('glutes') && (
        <ellipse cx={(pose.nearHip[0] - dirSign * 3.0).toFixed(1)} cy={(pose.nearHip[1] + 0.6).toFixed(1)} rx="5.2" ry="5.9" fill={fillFor(muscleRole('glutes'))} fillOpacity={opacityFor(muscleRole('glutes')) * 0.9} stroke="#991b1b" strokeWidth="0.6" data-muscle="glutes" data-muscle-role={muscleRole('glutes')} />
      )}
      {muscleRole('hip_abductors') && (
        <ellipse cx={(pose.nearHip[0] - dirSign * 0.8).toFixed(1)} cy={(pose.nearHip[1] - 1.2).toFixed(1)} rx="3.5" ry="4.1" fill={fillFor(muscleRole('hip_abductors'))} fillOpacity={opacityFor(muscleRole('hip_abductors')) * 0.88} data-muscle="hip_abductors" data-muscle-role={muscleRole('hip_abductors')} />
      )}
      {muscleRole('hip_flexors') && (
        <ellipse cx={(pose.nearHip[0] + dirSign * 2.2).toFixed(1)} cy={(pose.nearHip[1] + 1.8).toFixed(1)} rx="2.7" ry="4.2" fill={fillFor(muscleRole('hip_flexors'))} fillOpacity={opacityFor(muscleRole('hip_flexors')) * 0.88} data-muscle="hip_flexors" data-muscle-role={muscleRole('hip_flexors')} />
      )}

      {renderLimbMuscles('near', pose.nearShoulder, pose.nearElbow, pose.nearWrist, pose.nearPalm, pose.nearHandPose || 'open', pose.nearHip, pose.nearKnee, pose.nearFoot, false)}

      {pose.handProp && pose.handProp.kind === 'backpack' && (
        <g className="exercise-prop-backpack" transform={`translate(${pose.handProp.x.toFixed(1)}, ${pose.handProp.y.toFixed(1)}) rotate(${(pose.handProp.angleDeg || 0).toFixed(1)})`}>
          <rect x="-12" y="-3" width="24" height="28" rx="5" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          <rect x="-8" y="8" width="16" height="12" rx="2.5" fill="#94a3b8" stroke="#475569" strokeWidth="0.9" />
          <path d="M -5 -3 Q 0 -9 5 -3" fill="none" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
      {pose.handProp && pose.handProp.kind === 'dumbbell' && (
        <g className="exercise-prop-dumbbell" transform={`translate(${pose.handProp.x.toFixed(1)}, ${pose.handProp.y.toFixed(1)}) rotate(${(pose.handProp.angleDeg || 0).toFixed(1)})`}>
          <rect x="-10" y="-1.6" width="20" height="3.2" rx="1" fill="#94a3b8" stroke="#334155" strokeWidth="0.85" />
          <rect x="-13" y="-6.8" width="5.5" height="13.6" rx="1.8" fill="#64748b" stroke="#334155" strokeWidth="0.95" />
          <rect x="7.5" y="-6.8" width="5.5" height="13.6" rx="1.8" fill="#64748b" stroke="#334155" strokeWidth="0.95" />
        </g>
      )}
    </svg>
  );
}

export { SHARED_MUSCLE_NAMES };

const CYCLE_FRAME_COUNT = 60;
const MAX_CACHED_KEYS = 48;
const CYCLE_CACHE = new Map();

function getCycleCacheKey(spec, isolatedMuscle, pixelW, pixelH, viewMode = 'side', isDark = isStudioDarkMode()) {
  return `${spec?.id || 'none'}::${viewMode}::${isolatedMuscle || 'all'}::${pixelW}x${pixelH}::${isDark ? 'dark' : 'light'}`;
}

function getOrCreateCycleEntry(spec, isolatedMuscle, pixelW, pixelH, viewMode = 'side', isDark = isStudioDarkMode()) {
  const key = getCycleCacheKey(spec, isolatedMuscle, pixelW, pixelH, viewMode, isDark);
  const existing = CYCLE_CACHE.get(key);
  if (existing) {
    CYCLE_CACHE.delete(key);
    CYCLE_CACHE.set(key, existing);
    return existing;
  }
  if (CYCLE_CACHE.size >= MAX_CACHED_KEYS) {
    const oldestKey = CYCLE_CACHE.keys().next().value;
    CYCLE_CACHE.delete(oldestKey);
  }
  const entry = {
    frames: new Array(CYCLE_FRAME_COUNT),
    evaluations: new Array(CYCLE_FRAME_COUNT),
  };
  CYCLE_CACHE.set(key, entry);
  return entry;
}

function renderFrameIntoCache(entry, frameIdx, spec, isolatedMuscle, pixelW, pixelH, viewMode = 'side', isDark = isStudioDarkMode()) {
  if (entry.frames[frameIdx]) return;
  const evalObj = evaluateMovementSpec(spec, frameIdx / CYCLE_FRAME_COUNT);
  const offCanvas = document.createElement('canvas');
  offCanvas.width = pixelW;
  offCanvas.height = pixelH;
  const offCtx = offCanvas.getContext('2d');
  drawAnatomicalRigToCanvas(offCtx, spec, evalObj, isolatedMuscle, pixelW, pixelH, viewMode, isDark);
  entry.frames[frameIdx] = offCanvas;
  entry.evaluations[frameIdx] = evalObj;
}

/**
 * Returns the cached offscreen frame canvas and evaluation for a quantized cycle phase.
 */
function getRenderedCycleFrame(
  spec,
  tNorm,
  isolatedMuscle = null,
  pixelW = 360,
  pixelH = 270,
  viewMode = 'side',
  isDark = isStudioDarkMode()
) {
  const entry = getOrCreateCycleEntry(spec, isolatedMuscle, pixelW, pixelH, viewMode, isDark);
  const wrapped = (((Number.isFinite(tNorm) ? tNorm : 0) % 1) + 1) % 1;
  const frameIdx = Math.min(
    CYCLE_FRAME_COUNT - 1,
    Math.max(0, Math.floor(wrapped * CYCLE_FRAME_COUNT))
  );
  if (!entry.frames[frameIdx]) {
    renderFrameIntoCache(entry, frameIdx, spec, isolatedMuscle, pixelW, pixelH, viewMode, isDark);
  }
  return {
    canvas: entry.frames[frameIdx],
    evaluation: entry.evaluations[frameIdx],
    frameIdx,
  };
}

/**
 * Pre-renders all 60 frames of an exercise cycle into the LRU offscreen canvas cache.
 */
export function warmExerciseCycleCache(
  spec,
  isolatedMuscle = null,
  pixelW = 360,
  pixelH = 270,
  viewMode = 'side',
  isDark = isStudioDarkMode()
) {
  if (!spec || typeof document === 'undefined') return;
  const entry = getOrCreateCycleEntry(spec, isolatedMuscle, pixelW, pixelH, viewMode, isDark);
  for (let i = 0; i < CYCLE_FRAME_COUNT; i++) {
    if (!entry.frames[i]) {
      renderFrameIntoCache(entry, i, spec, isolatedMuscle, pixelW, pixelH, viewMode, isDark);
    }
  }
}

/**
 * Draws a cached 360x270 frame onto `ctx` via 1:1 `drawImage` blit (<0.15ms per frame).
 */
export function drawAnatomicalFrameCached(
  ctx,
  spec,
  tNorm,
  isolatedMuscle = null,
  pixelW = 360,
  pixelH = 270,
  viewMode = 'side',
  isDark = isStudioDarkMode()
) {
  if (!ctx || !spec) return null;
  const frame = getRenderedCycleFrame(spec, tNorm, isolatedMuscle, pixelW, pixelH, viewMode, isDark);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pixelW, pixelH);
  ctx.drawImage(frame.canvas, 0, 0);
  ctx.restore();
  return frame.evaluation;
}
