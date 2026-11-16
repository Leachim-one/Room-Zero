/**
 * client/src/animation2d/anatomicalRig.js
 * Shared 175 cm (160 SVG units) Bald Athletic Male Anatomical Rig & Soft-Grey Prop Renderer.
 * Matches the Style Bible:
 * - Clean white studio backdrop (#ffffff) with soft ground contact shadow
 * - Volumetric neutral-grey musculature with internal white/grey muscle-fibre striations
 * - Bald expressionless head with cranial/jaw planes & sternocleidomastoid neck
 * - Black shorts, articulated hands (open, flat_palm, grip), barefoot feet with 5 defined toes
 * - 21 named shared muscles (red primary, red-orange secondary, grey inactive) pulsing with contraction
 */

import {
  STAGE_VIEWBOX,
  SHARED_MUSCLE_NAMES,
  normalizeMuscleList,
} from './proportions.js';
import { buildPropsList } from './props.js';
import { solveTowelGeometry } from './towelPhysics.js';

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

/**
 * Generates an anatomical muscle-belly contour path between joints A -> B
 * with realistic belly swell `rBelly` centered around fraction `bellyFrac` [0..1].
 */
function buildBellyPath(a, b, rProx, rBelly, rDist, bellyFrac = 0.45) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const ux = dx / len;
  const uy = dy / len;

  const mid = [a[0] + ux * len * bellyFrac, a[1] + uy * len * bellyFrac];

  const a1 = [a[0] + nx * rProx, a[1] + ny * rProx];
  const m1 = [mid[0] + nx * rBelly, mid[1] + ny * rBelly];
  const b1 = [b[0] + nx * rDist, b[1] + ny * rDist];

  const a2 = [a[0] - nx * rProx, a[1] - ny * rProx];
  const m2 = [mid[0] - nx * rBelly, mid[1] - ny * rBelly];
  const b2 = [b[0] - nx * rDist, b[1] - ny * rDist];

  return [
    `M ${a1[0].toFixed(1)} ${a1[1].toFixed(1)}`,
    `Q ${m1[0].toFixed(1)} ${m1[1].toFixed(1)} ${b1[0].toFixed(1)} ${b1[1].toFixed(1)}`,
    `A ${rDist.toFixed(1)} ${rDist.toFixed(1)} 0 0 1 ${b2[0].toFixed(1)} ${b2[1].toFixed(1)}`,
    `Q ${m2[0].toFixed(1)} ${m2[1].toFixed(1)} ${a2[0].toFixed(1)} ${a2[1].toFixed(1)}`,
    `A ${rProx.toFixed(1)} ${rProx.toFixed(1)} 0 0 1 ${a1[0].toFixed(1)} ${a1[1].toFixed(1)} Z`,
  ].join(' ');
}

/**
 * Builds subtle longitudinal muscle-fibre striation splines inside segment A -> B.
 */
function buildStriationPaths(a, b, halfSpread = 2.6, count = 3) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const startFrac = 0.16;
  const endFrac = 0.84;
  const midFrac = 0.48;
  const lines = [];
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : (i / (count - 1)) * 2 - 1; // -1..1
    const offEdge = frac * halfSpread * 0.62;
    const offMid = frac * halfSpread * 1.15;
    const sx = a[0] + dx * startFrac + nx * offEdge;
    const sy = a[1] + dy * startFrac + ny * offEdge;
    const cx = a[0] + dx * midFrac + nx * offMid;
    const cy = a[1] + dy * midFrac + ny * offMid;
    const ex = a[0] + dx * endFrac + nx * offEdge;
    const ey = a[1] + dy * endFrac + ny * offEdge;
    lines.push(`M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
  }
  return lines;
}

/**
 * Barefoot foot anatomy with heel pad, medial arch, ankle malleolus, ball-of-foot hinge,
 * and 5 defined articulated toes.
 */
function AnatomicalBarefootSvg({ foot, isFar = false, faceDir = 1 }) {
  const { ankle, heel, ball, toe } = foot;
  const ballPt = ball || [ankle[0] + (toe[0] - ankle[0]) * 0.7, ankle[1] + (toe[1] - ankle[1]) * 0.7];
  const dx = ballPt[0] - heel[0];
  const dy = ballPt[1] - heel[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Plantar normal (downward along screen +Y when upright facing right)
  const dirSign = faceDir >= 0 ? 1 : -1;
  const upX = dirSign * uy;
  const upY = dirSign * -ux;

  const soleBaseYShift = 4.6;
  const heelBack = [heel[0] + upX * 0.5, heel[1] + upY * 0.5 + 1.2];
  const heelTop = [ankle[0] - ux * 4.5 + upX * 3.8, ankle[1] - uy * 4.5 + upY * 3.8];
  const instep = [
    ankle[0] + ux * 6.5 + upX * 3.4,
    ankle[1] + uy * 6.5 + upY * 3.4,
  ];
  const ballTop = [ballPt[0] + upX * 2.4, ballPt[1] + upY * 2.4];
  const ballBot = [ballPt[0] - upX * 2.5, ballPt[1] - upY * 2.5];
  const heelBot = [heel[0] - upX * 2.8, heel[1] - upY * 2.8];
  const soleMid = [
    (heelBot[0] + ballBot[0]) * 0.5 + upX * 0.6,
    (heelBot[1] + ballBot[1]) * 0.5 + upY * 0.6,
  ];

  // Foot arch + heel body
  const footBodyPath = [
    `M ${heelBack[0].toFixed(1)} ${heelBack[1].toFixed(1)}`,
    `Q ${heelTop[0].toFixed(1)} ${heelTop[1].toFixed(1)} ${(ankle[0] + upX * 4.2).toFixed(1)} ${(ankle[1] + upY * 4.2).toFixed(1)}`,
    `Q ${instep[0].toFixed(1)} ${instep[1].toFixed(1)} ${ballTop[0].toFixed(1)} ${ballTop[1].toFixed(1)}`,
    `L ${ballBot[0].toFixed(1)} ${ballBot[1].toFixed(1)}`,
    `Q ${soleMid[0].toFixed(1)} ${soleMid[1].toFixed(1)} ${heelBot[0].toFixed(1)} ${heelBot[1].toFixed(1)}`,
    `Q ${(heel[0] - ux * 1.5).toFixed(1)} ${heel[1].toFixed(1)} ${heelBack[0].toFixed(1)} ${heelBack[1].toFixed(1)} Z`,
  ].join(' ');

  // 5 defined toes branching slightly from ball-of-foot hinge toward toe tip
  const tdx = toe[0] - ballPt[0];
  const tdy = toe[1] - ballPt[1];
  const tLen = Math.hypot(tdx, tdy) || 5.5;
  const tux = tdx / tLen;
  const tuy = tdy / tLen;
  const tUpX = dirSign * tuy;
  const tUpY = dirSign * -tux;

  const baseFill = isFar ? '#94a3b8' : '#cbd5e1';
  const strokeCol = isFar ? '#475569' : '#334155';
  const toeOffsets = [
    { lenScale: 1.0, yOff: 1.6, r: 1.35 },  // 1st toe (Hallux / big toe)
    { lenScale: 0.94, yOff: 0.8, r: 1.1 },  // 2nd toe
    { lenScale: 0.84, yOff: 0.0, r: 1.0 },  // 3rd toe
    { lenScale: 0.72, yOff: -0.7, r: 0.9 }, // 4th toe
    { lenScale: 0.58, yOff: -1.35, r: 0.8 },// 5th toe (pinky toe)
  ];

  // Ensure sole sits flush down to ankle + ~5.2px so stance is grounded cleanly
  void soleBaseYShift;

  return (
    <g className={isFar ? 'anatomical-foot-far' : 'anatomical-foot-near'}>
      {/* 5 Defined Toes (rendered behind hallux forward edge cleanly) */}
      {[4, 3, 2, 1, 0].map((idx) => {
        const spec = toeOffsets[idx];
        const bPt = [ballPt[0] + tUpX * spec.yOff, ballPt[1] + tUpY * spec.yOff];
        const tipPt = [
          bPt[0] + tux * tLen * spec.lenScale,
          bPt[1] + tuy * tLen * spec.lenScale,
        ];
        return (
          <line
            key={`toe-${idx}`}
            x1={bPt[0].toFixed(1)}
            y1={bPt[1].toFixed(1)}
            x2={tipPt[0].toFixed(1)}
            y2={tipPt[1].toFixed(1)}
            stroke={idx === 0 ? baseFill : '#b8c4d4'}
            strokeWidth={spec.r * 2}
            strokeLinecap="round"
          />
        );
      })}
      {[4, 3, 2, 1, 0].map((idx) => {
        const spec = toeOffsets[idx];
        const bPt = [ballPt[0] + tUpX * spec.yOff, ballPt[1] + tUpY * spec.yOff];
        const tipPt = [
          bPt[0] + tux * tLen * spec.lenScale,
          bPt[1] + tuy * tLen * spec.lenScale,
        ];
        return (
          <line
            key={`toe-outline-${idx}`}
            x1={bPt[0].toFixed(1)}
            y1={bPt[1].toFixed(1)}
            x2={tipPt[0].toFixed(1)}
            y2={tipPt[1].toFixed(1)}
            stroke={strokeCol}
            strokeWidth="0.6"
            strokeLinecap="round"
            opacity="0.72"
          />
        );
      })}

      {/* Foot arch, heel & extensor tendons */}
      <path d={footBodyPath} fill={baseFill} stroke={strokeCol} strokeWidth="0.9" strokeLinejoin="round" />
      <line
        x1={(ankle[0] + ux * 2).toFixed(1)}
        y1={(ankle[1] + upY * 1.4).toFixed(1)}
        x2={(ballPt[0] - ux * 1.5).toFixed(1)}
        y2={(ballPt[1] + upY * 0.6).toFixed(1)}
        stroke="#f8fafc"
        strokeWidth="0.8"
        strokeLinecap="round"
        opacity="0.85"
      />
      {/* Ankle lateral malleolus highlight */}
      <circle cx={ankle[0].toFixed(1)} cy={ankle[1].toFixed(1)} r="2.2" fill="#f1f5f9" stroke={strokeCol} strokeWidth="0.6" />
    </g>
  );
}

/**
 * Articulated Hand with wrist carpus, metacarpal palm, thumb, and 4 fingers.
 * Supports 'open', 'flat_palm', and 'grip' (closed around handle/towel/bar).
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
    // Wrapped gripping hand: metacarpal back, thumb lock, 4 curled finger phalanges
    const gripPath = buildBellyPath(wrist, knuckPt, 2.3, 3.0, 2.6, 0.5);
    return (
      <g className={isFar ? 'anatomical-hand-far' : 'anatomical-hand-near'}>
        <path d={gripPath} fill={baseFill} stroke={strokeCol} strokeWidth="0.85" />
        {/* 4 wrapped fingers closing cleanly into palm */}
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
        {/* Thumb wrapping opposite side */}
        <path
          d={`M ${(wrist[0] + ux * 2.5 + nx * 1.8).toFixed(1)} ${(wrist[1] + uy * 2.5 + ny * 1.8).toFixed(1)} Q ${(knuckPt[0] + nx * 3.1).toFixed(1)} ${(knuckPt[1] + ny * 3.1).toFixed(1)} ${(knuckPt[0] + ux * 2.2 - nx * 0.4).toFixed(1)} ${(knuckPt[1] + uy * 2.2 - ny * 0.4).toFixed(1)}`}
          fill="none"
          stroke={strokeCol}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx={wrist[0].toFixed(1)} cy={wrist[1].toFixed(1)} r="1.8" fill="#e2e8f0" stroke={strokeCol} strokeWidth="0.6" />
      </g>
    );
  }

  // Open / Flat Palm hand with thumb + 4 articulated fingers
  const isFlat = handPose === 'flat_palm';
  const spread = isFlat ? 0.9 : 1.15;
  const fingerTips = [
    { off: -1.65 * spread, scale: 0.92 }, // index
    { off: -0.55 * spread, scale: 1.05 }, // middle
    { off: 0.55 * spread, scale: 0.96 },  // ring
    { off: 1.55 * spread, scale: 0.78 },  // pinky
  ];
  const palmPath = buildBellyPath(wrist, knuckPt, 2.2, 2.8, 2.7, 0.55);

  return (
    <g className={isFar ? 'anatomical-hand-far' : 'anatomical-hand-near'}>
      {/* Thumb */}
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

      {/* 4 Articulated Fingers */}
      {fingerTips.map((f, idx) => {
        const kX = knuckPt[0] + nx * f.off;
        const kY = knuckPt[1] + ny * f.off;
        const tipLen = len * 0.52 * f.scale;
        const tX = kX + ux * tipLen + nx * (f.off * 0.22);
        const tY = kY + uy * tipLen + ny * (f.off * 0.22);
        return (
          <g key={`f-${idx}`}>
            <line
              x1={kX.toFixed(1)}
              y1={kY.toFixed(1)}
              x2={tX.toFixed(1)}
              y2={tY.toFixed(1)}
              stroke={baseFill}
              strokeWidth="1.65"
              strokeLinecap="round"
            />
            <line
              x1={kX.toFixed(1)}
              y1={kY.toFixed(1)}
              x2={tX.toFixed(1)}
              y2={tY.toFixed(1)}
              stroke={strokeCol}
              strokeWidth="0.5"
              strokeLinecap="round"
              opacity="0.68"
            />
          </g>
        );
      })}

      {/* Palm metacarpal wedge + wrist carpus */}
      <path d={palmPath} fill={baseFill} stroke={strokeCol} strokeWidth="0.85" />
      <circle cx={wrist[0].toFixed(1)} cy={wrist[1].toFixed(1)} r="1.8" fill="#e2e8f0" stroke={strokeCol} strokeWidth="0.6" />
    </g>
  );
}

/**
 * Renders Style Bible soft-grey studio props + catenary towel geometry.
 */
export function renderAnatomicalPropsSvg(propsList, pose) {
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
          <rect
            x={r.x}
            y={r.y}
            width={r.width}
            height={r.height + 1}
            rx={2.5}
            fill="#cbd5e1"
            stroke="#94a3b8"
            strokeWidth="1"
          />
          <line
            x1={r.x + 6}
            y1={r.y + 1.5}
            x2={r.x + r.width - 6}
            y2={r.y + 1.5}
            stroke="#f1f5f9"
            strokeWidth="0.9"
          />
        </g>
      );
    }

    if (prop.type === 'wall' && prop.rect) {
      const w = prop.rect;
      const p = prop.perspectivePanel;
      const isRight = prop.side !== 'left';
      // Isometric angled light-grey studio wall matching reference image #2
      const topOuterY = w.y - 10;
      const wallPolygon = isRight
        ? `${w.x},${w.y} ${w.x + w.width},${topOuterY} ${w.x + w.width},${STAGE_VIEWBOX.floorY - 6} ${w.x},${STAGE_VIEWBOX.floorY}`
        : `${w.x},${topOuterY} ${w.x + w.width},${w.y} ${w.x + w.width},${STAGE_VIEWBOX.floorY} ${w.x},${STAGE_VIEWBOX.floorY - 6}`;
      const backWing = p
        ? isRight
          ? `${p.x},${p.y - 8} ${w.x},${w.y} ${w.x},${STAGE_VIEWBOX.floorY} ${p.x},${STAGE_VIEWBOX.floorY - 6}`
          : `${w.x + w.width},${w.y} ${p.x + p.width},${p.y - 8} ${p.x + p.width},${STAGE_VIEWBOX.floorY - 6} ${w.x + w.width},${STAGE_VIEWBOX.floorY}`
        : null;

      elems.push(
        <g key={`prop-wall-${idx}`} className="exercise-prop-wall">
          {backWing && (
            <polygon points={backWing} fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />
          )}
          <polygon points={wallPolygon} fill="#cbd5e1" stroke="#64748b" strokeWidth="1.2" />
          <line
            x1={isRight ? w.x : w.x + w.width}
            y1={w.y}
            x2={isRight ? w.x : w.x + w.width}
            y2={STAGE_VIEWBOX.floorY}
            stroke="#475569"
            strokeWidth="1.4"
          />
          {prop.baseboard && (
            <rect
              x={prop.baseboard.x}
              y={prop.baseboard.y}
              width={prop.baseboard.width}
              height={prop.baseboard.height}
              fill="#94a3b8"
              stroke="#64748b"
              strokeWidth="0.6"
            />
          )}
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
          {backrest && (
            <rect x={backrest.x} y={backrest.y} width={backrest.width} height={backrest.height} rx={2} fill="#cbd5e1" stroke="#475569" strokeWidth="1.1" />
          )}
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

    if (prop.type === 'doorframe' && prop.jamb) {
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
          {/* Slightly ajar paneled door leaf */}
          {leafPoly && (
            <>
              <polygon points={leafPoly} fill="#f1f5f9" stroke="#64748b" strokeWidth="1.1" />
              {/* Recessed top and bottom decorative door panels */}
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

          {/* Solid upright jamb casing & trim */}
          {header && (
            <rect x={header.x} y={header.y} width={header.width} height={header.height} rx={1} fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
          )}
          <rect x={jamb.x} y={jamb.y} width={jamb.width} height={jamb.height} rx={1} fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          {trim && <rect x={trim.x} y={trim.y} width={trim.width} height={trim.height} fill="#94a3b8" stroke="#64748b" strokeWidth="0.7" />}

          {/* Brass/steel hinge barrels */}
          {hinges.map((h, hIdx) => (
            <rect key={`hinge-${hIdx}`} x={h.x} y={h.y} width={h.width} height={h.height} rx={1} fill="#475569" />
          ))}

          {/* Lever door handle (100 cm height) */}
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

          {/* Optional overhead pullup bar */}
          {bar && (
            <g className="exercise-prop-pullup-bar">
              <rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} rx={3} fill="#94a3b8" stroke="#334155" strokeWidth="1" />
              <circle cx={jamb.x + jamb.width * 0.5} cy={bar.y + 3} r="3.8" fill="#64748b" stroke="#334155" strokeWidth="0.8" />
            </g>
          )}
        </g>
      );
    }
  }

  // Flexible cloth towel links (rendered with catenary sag & fold physics)
  if (Array.isArray(pose?.propLinks)) {
    pose.propLinks.forEach((lnk, idx) => {
      if (lnk.kind === 'towel' || !lnk.kind) {
        const towel = solveTowelGeometry(lnk.from, lnk.to, {
          width: lnk.width || 5.5,
          tension: lnk.tension,
          restLength: lnk.restLength,
        });
        elems.push(
          <g key={`towel-${idx}`} className="exercise-prop-towel" data-prop-type="towel">
            {/* Draped free end hanging from grip */}
            <path d={towel.hangingTailPath} fill="none" stroke="#cbd5e1" strokeWidth="4.2" strokeLinecap="round" />
            <path d={towel.hangingTailPath} fill="none" stroke="#64748b" strokeWidth="1" strokeLinecap="round" />
            {/* Main twisted towel body ribbon */}
            <path d={towel.bodyRibbonPath} fill="#e2e8f0" stroke="#475569" strokeWidth="1.1" strokeLinejoin="round" />
            {towel.foldLines.map((fp, fIdx) => (
              <path key={`tf-${fIdx}`} d={fp} fill="none" stroke="#94a3b8" strokeWidth="0.85" strokeLinecap="round" />
            ))}
            {/* Door stopper knot */}
            <circle cx={towel.anchorKnot.x} cy={towel.anchorKnot.y} r={towel.anchorKnot.r} fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
            <circle cx={towel.gripWrap.x} cy={towel.gripWrap.y} r={towel.gripWrap.r} fill="#e2e8f0" stroke="#475569" strokeWidth="0.9" />
          </g>
        );
      }
    });
  }

  return elems;
}

/**
 * Style Bible 175 cm Anatomical Male SVG Component.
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

  // Opacity modulates visibly with working contraction phase (brighter at peak squeeze, softer at reset)
  const primaryOpacity = Number((0.62 + contractionIntensity * 0.36).toFixed(3));
  const secondaryOpacity = Number((0.36 + contractionIntensity * 0.38).toFixed(3));

  const fillFor = (role) => {
    if (role === 'primary') return `url(#anat-red-${uid})`;
    if (role === 'secondary') return `url(#anat-orange-${uid})`;
    return null;
  };
  const opacityFor = (role) => (role === 'primary' ? primaryOpacity : role === 'secondary' ? secondaryOpacity : 0);

  // Mid-point helpers for sub-muscles along limb segments
  const lerpPt = (p1, p2, t) => [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];

  // Head & facial planes angle
  const headCx = (pose.neck[0] + pose.head[0]) * 0.52;
  const headCy = (pose.neck[1] + pose.head[1]) * 0.52;
  const headAngleDeg = (Math.atan2(pose.head[1] - pose.neck[1], pose.head[0] - pose.neck[0]) * 180) / Math.PI + 90;
  const dirSign = pose.faceDir >= 0 ? 1 : -1;

  // Spine segments (3-segment lumbar -> thoracic -> shoulder/cervical)
  const lumbar = pose.spineLumbar || lerpPt(pose.hip, pose.shoulder, 0.35);
  const thoracic = pose.spineThoracic || lerpPt(pose.hip, pose.shoulder, 0.78);
  const sternalBase = [
    pose.shoulder[0] - (pose.neck[0] - pose.shoulder[0]) * 0.45,
    pose.shoulder[1] - (pose.neck[1] - pose.shoulder[1]) * 0.45,
  ];

  // Dynamic shadow bounds
  const shadowLeft =
    Math.min(pose.nearFoot.heel[0], pose.nearFoot.toe[0], pose.farFoot.heel[0], pose.farFoot.toe[0], pose.nearWrist[0], pose.hip[0]) - 8;
  const shadowRight =
    Math.max(pose.nearFoot.heel[0], pose.nearFoot.toe[0], pose.nearWrist[0], pose.nearPalm[0], pose.hip[0], pose.head[0]) + 8;

  // Shorts cutaway visibility when hip muscles are active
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

  // Leg & Arm muscle overlays helper for Near or Far side
  const renderLimbMuscles = (sidePrefix, shoulderPt, elbowPt, wristPt, palmPt, handPose, hipPt, kneePt, footObj, isFar) => {
    const thighBase = buildBellyPath(hipPt, kneePt, isFar ? 5.6 : 6.1, isFar ? 6.0 : 6.6, isFar ? 4.1 : 4.4, 0.42);
    const shankBase = buildBellyPath(kneePt, footObj.ankle, isFar ? 4.0 : 4.3, isFar ? 4.4 : 4.8, isFar ? 2.4 : 2.6, 0.36);
    const uArmBase = buildBellyPath(shoulderPt, elbowPt, isFar ? 3.8 : 4.2, isFar ? 4.1 : 4.5, isFar ? 2.9 : 3.2, 0.44);
    const fArmBase = buildBellyPath(elbowPt, wristPt, isFar ? 3.1 : 3.4, isFar ? 3.2 : 3.5, isFar ? 2.0 : 2.2, 0.3);

    const grayFill = isFar ? `url(#anat-grey-far-${uid})` : `url(#anat-grey-near-${uid})`;
    const outlineCol = isFar ? '#475569' : '#334155';

    // Sub-muscle anterior/posterior offset perpendicular to thigh/shank/upperArm
    const thighMidTop = lerpPt(hipPt, kneePt, 0.14);
    const thighMidBot = lerpPt(hipPt, kneePt, 0.9);
    const quadPath = buildBellyPath(
      [thighMidTop[0] + dirSign * 1.4, thighMidTop[1]],
      [thighMidBot[0] + dirSign * 1.2, thighMidBot[1]],
      3.4, 4.4, 2.7, 0.46
    );
    const hamPath = buildBellyPath(
      [thighMidTop[0] - dirSign * 1.6, thighMidTop[1]],
      [thighMidBot[0] - dirSign * 1.4, thighMidBot[1]],
      3.1, 3.8, 2.2, 0.46
    );
    const adductorPath = buildBellyPath(
      [hipPt[0] + dirSign * 0.4, hipPt[1] + 2],
      lerpPt(hipPt, kneePt, 0.65),
      2.6, 2.8, 1.4, 0.42
    );

    const calfTop = lerpPt(kneePt, footObj.ankle, 0.16);
    const calfBot = lerpPt(kneePt, footObj.ankle, 0.78);
    const calfPath = buildBellyPath(
      [calfTop[0] - dirSign * 1.1, calfTop[1]],
      [calfBot[0] - dirSign * 0.9, calfBot[1]],
      2.6, 3.5, 1.5, 0.36
    );
    const tibPath = buildBellyPath(
      [calfTop[0] + dirSign * 1.3, calfTop[1]],
      [calfBot[0] + dirSign * 1.1, calfBot[1]],
      1.6, 2.0, 1.1, 0.38
    );

    const bicepsPath = buildBellyPath(
      lerpPt(shoulderPt, elbowPt, 0.18),
      lerpPt(shoulderPt, elbowPt, 0.88),
      2.3, 3.1, 1.8, 0.5
    );
    const tricepsPath = buildBellyPath(
      [lerpPt(shoulderPt, elbowPt, 0.16)[0] - dirSign * 1.4, lerpPt(shoulderPt, elbowPt, 0.16)[1]],
      [lerpPt(shoulderPt, elbowPt, 0.86)[0] - dirSign * 1.2, lerpPt(shoulderPt, elbowPt, 0.86)[1]],
      2.2, 3.0, 1.7, 0.4
    );

    return (
      <g className={`anatomical-limb-${sidePrefix}`} opacity={isFar ? 0.92 : 1}>
        {/* Thigh base & muscle overlays */}
        <path d={thighBase} fill={grayFill} stroke={outlineCol} strokeWidth="0.9" />
        {renderSegmentHighlightAndStriations('quadriceps', quadPath, thighMidTop, thighMidBot, 2.6, 3, isFar)}
        {renderSegmentHighlightAndStriations('hamstrings', hamPath, [thighMidTop[0] - dirSign * 1.6, thighMidTop[1]], [thighMidBot[0] - dirSign * 1.4, thighMidBot[1]], 1.8, 2, isFar)}
        {muscleRole('adductors') && renderSegmentHighlightAndStriations('adductors', adductorPath, hipPt, lerpPt(hipPt, kneePt, 0.65), 1.4, 2, isFar)}

        {/* Patella kneecap anatomical tendon bridge */}
        <circle cx={kneePt[0].toFixed(1)} cy={kneePt[1].toFixed(1)} r={isFar ? 3.5 : 3.9} fill="#f1f5f9" stroke={outlineCol} strokeWidth="0.75" />

        {/* Shank (calf + tibialis anterior) */}
        <path d={shankBase} fill={grayFill} stroke={outlineCol} strokeWidth="0.85" />
        {renderSegmentHighlightAndStriations('calves', calfPath, calfTop, calfBot, 1.9, 2, isFar)}
        {muscleRole('tibialis_anterior') && renderSegmentHighlightAndStriations('tibialis_anterior', tibPath, calfTop, calfBot, 1.2, 1, isFar)}

        {/* Barefoot 5-Toe Foot */}
        <AnatomicalBarefootSvg foot={footObj} isFar={isFar} faceDir={pose.faceDir} />

        {/* Upper Arm (biceps / triceps) + Deltoid Cap */}
        <path d={uArmBase} fill={grayFill} stroke={outlineCol} strokeWidth="0.85" />
        {renderSegmentHighlightAndStriations('biceps', bicepsPath, shoulderPt, elbowPt, 1.6, 2, isFar)}
        {renderSegmentHighlightAndStriations('triceps', tricepsPath, shoulderPt, elbowPt, 1.6, 2, isFar)}

        {/* Deltoid 3-head cap covering shoulder joint */}
        <circle cx={shoulderPt[0].toFixed(1)} cy={shoulderPt[1].toFixed(1)} r={isFar ? 4.6 : 5.2} fill={grayFill} stroke={outlineCol} strokeWidth="0.85" />
        {muscleRole('anterior_deltoid') && (
          <ellipse
            cx={(shoulderPt[0] + dirSign * 1.8).toFixed(1)}
            cy={(shoulderPt[1] + 0.5).toFixed(1)}
            rx="3.2"
            ry="4.5"
            fill={fillFor(muscleRole('anterior_deltoid'))}
            fillOpacity={opacityFor(muscleRole('anterior_deltoid'))}
            data-muscle="anterior_deltoid"
            data-muscle-role={muscleRole('anterior_deltoid')}
          />
        )}
        {muscleRole('lateral_deltoid') && (
          <ellipse
            cx={shoulderPt[0].toFixed(1)}
            cy={(shoulderPt[1] + 0.8).toFixed(1)}
            rx="3.4"
            ry="4.8"
            fill={fillFor(muscleRole('lateral_deltoid'))}
            fillOpacity={opacityFor(muscleRole('lateral_deltoid'))}
            data-muscle="lateral_deltoid"
            data-muscle-role={muscleRole('lateral_deltoid')}
          />
        )}
        {muscleRole('posterior_deltoid') && (
          <ellipse
            cx={(shoulderPt[0] - dirSign * 1.8).toFixed(1)}
            cy={(shoulderPt[1] + 0.4).toFixed(1)}
            rx="3.1"
            ry="4.4"
            fill={fillFor(muscleRole('posterior_deltoid'))}
            fillOpacity={opacityFor(muscleRole('posterior_deltoid'))}
            data-muscle="posterior_deltoid"
            data-muscle-role={muscleRole('posterior_deltoid')}
          />
        )}

        {/* Elbow olecranon cap + Forearm */}
        <circle cx={elbowPt[0].toFixed(1)} cy={elbowPt[1].toFixed(1)} r={isFar ? 2.6 : 2.9} fill="#f1f5f9" stroke={outlineCol} strokeWidth="0.65" />
        <path d={fArmBase} fill={grayFill} stroke={outlineCol} strokeWidth="0.8" />
        {renderSegmentHighlightAndStriations('forearms', fArmBase, elbowPt, wristPt, 1.4, 2, isFar)}

        {/* Articulated Hand */}
        <AnatomicalHandSvg wrist={wristPt} palm={palmPt} handPose={handPose} isFar={isFar} faceDir={pose.faceDir} />
      </g>
    );
  };

  // Sculpted Anatomical Torso Contour along 3-segment spine
  const torsoPath = (() => {
    const dx = pose.shoulder[0] - pose.hip[0];
    const dy = pose.shoulder[1] - pose.hip[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const hL = [pose.hip[0] + nx * 7.2, pose.hip[1] + ny * 7.2];
    const hR = [pose.hip[0] - nx * 7.2, pose.hip[1] - ny * 7.2];
    const lumL = [lumbar[0] + nx * 6.4, lumbar[1] + ny * 6.4];
    const lumR = [lumbar[0] - nx * 6.4, lumbar[1] - ny * 6.4];
    const thoL = [thoracic[0] + nx * 8.4, thoracic[1] + ny * 8.4];
    const thoR = [thoracic[0] - nx * 8.4, thoracic[1] - ny * 8.4];
    const sL = [pose.shoulder[0] + nx * 8.8, pose.shoulder[1] + ny * 8.8];
    const sR = [pose.shoulder[0] - nx * 8.8, pose.shoulder[1] - ny * 8.8];
    return [
      `M ${hL[0].toFixed(1)} ${hL[1].toFixed(1)}`,
      `Q ${lumL[0].toFixed(1)} ${lumL[1].toFixed(1)} ${thoL[0].toFixed(1)} ${thoL[1].toFixed(1)}`,
      `Q ${sL[0].toFixed(1)} ${sL[1].toFixed(1)} ${pose.shoulder[0].toFixed(1)} ${pose.shoulder[1].toFixed(1)}`,
      `Q ${sR[0].toFixed(1)} ${sR[1].toFixed(1)} ${thoR[0].toFixed(1)} ${thoR[1].toFixed(1)}`,
      `Q ${lumR[0].toFixed(1)} ${lumR[1].toFixed(1)} ${hR[0].toFixed(1)} ${hR[1].toFixed(1)} Z`,
    ].join(' ');
  })();

  // Shorts wrap over pelvis and proximal 34% of near/far thighs
  const nearThighShortsEnd = lerpPt(pose.nearHip, pose.nearKnee, 0.36);
  const farThighShortsEnd = lerpPt(pose.farHip, pose.farKnee, 0.36);

  return (
    <svg
      viewBox={`0 0 ${STAGE_VIEWBOX.width} ${STAGE_VIEWBOX.height}`}
      className="w-full h-full select-none block bg-white"
      role="img"
      aria-label={`${spec?.label || 'Exercise'} anatomical movement diagram`}
    >
      <defs>
        {/* Clean white studio backdrop & ground shadow */}
        <linearGradient id={`anat-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="86%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f8fafc" />
        </linearGradient>
        <radialGradient id={`anat-shadow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0f172a" stopOpacity="0.26" />
          <stop offset="70%" stopColor="#334155" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>

        {/* Neutral grey anatomical musculature gradients */}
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

        {/* Active Muscle Gradients (Red Primary & Red-Orange Secondary) */}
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

      {/* Clean White Studio Canvas */}
      <rect x="0" y="0" width={STAGE_VIEWBOX.width} height={STAGE_VIEWBOX.height} fill={`url(#anat-bg-${uid})`} />

      {/* Ground Contact Shadow Ellipse */}
      <ellipse
        cx={(shadowLeft + shadowRight) * 0.5}
        cy={STAGE_VIEWBOX.floorY + 3.5}
        rx={Math.max(26, (shadowRight - shadowLeft) * 0.48)}
        ry="5.5"
        fill={`url(#anat-shadow-${uid})`}
      />

      {/* Shared Soft-Grey Props & Cloth Layer */}
      {renderAnatomicalPropsSvg(propsList, pose)}

      {/* ---------------- FAR LAYER ---------------- */}
      {renderLimbMuscles(
        'far',
        pose.farShoulder,
        pose.farElbow,
        pose.farWrist,
        pose.farPalm,
        pose.farHandPose || 'open',
        pose.farHip,
        pose.farKnee,
        pose.farFoot,
        true
      )}

      {/* Far Shorts Leg Sleeve */}
      <path
        d={buildBellyPath(pose.farHip, farThighShortsEnd, 6.4, 6.4, 5.4, 0.5)}
        fill="#1e293b"
        stroke="#0f172a"
        strokeWidth="0.8"
        opacity="0.92"
      />

      {/* ---------------- TORSO, 3-SEGMENT SPINE, NECK & BALD HEAD ---------------- */}
      <g className="anatomical-torso-head">
        {/* Sternocleidomastoid Neck Cylinder anchored smoothly */}
        <path
          d={buildBellyPath(sternalBase, [headCx, headCy], 4.8, 4.3, 4.1, 0.5)}
          fill={`url(#anat-grey-near-${uid})`}
          stroke="#475569"
          strokeWidth="0.8"
        />
        <line
          x1={sternalBase[0].toFixed(1)}
          y1={sternalBase[1].toFixed(1)}
          x2={(headCx - dirSign * 1.4).toFixed(1)}
          y2={(headCy + 2).toFixed(1)}
          stroke="#64748b"
          strokeWidth="0.7"
          opacity="0.65"
        />

        {/* Sculpted Torso */}
        <path d={torsoPath} fill={`url(#anat-grey-near-${uid})`} stroke="#334155" strokeWidth="0.95" />

        {/* Torso Anatomical Lineation & 21-Muscle Groups */}
        {/* 1. Pectorals */}
        {(() => {
          const pecTop = lerpPt(pose.shoulder, thoracic, 0.25);
          const pecFront = [pecTop[0] + dirSign * 4.2, pecTop[1] + 2.5];
          const pecPath = buildBellyPath(
            [pecTop[0] - dirSign * 1.2, pecTop[1]],
            pecFront,
            3.8, 4.4, 3.2, 0.5
          );
          const role = muscleRole('pectorals');
          return (
            <g data-muscle={role ? 'pectorals' : undefined} data-muscle-role={role || undefined}>
              <path d={pecPath} fill={role ? fillFor(role) : '#cbd5e1'} fillOpacity={role ? opacityFor(role) : 0.6} stroke="#475569" strokeWidth="0.6" />
              {buildStriationPaths([pecTop[0] - dirSign * 1.2, pecTop[1]], pecFront, 2.2, 3).map((sp, i) => (
                <path key={i} d={sp} fill="none" stroke={role ? '#991b1b' : '#f8fafc'} strokeWidth="0.65" strokeOpacity="0.65" />
              ))}
            </g>
          );
        })()}

        {/* 2. Rectus Abdominis (6-pack aponeurosis + muscle overlay) */}
        {(() => {
          const absTop = lerpPt(pose.hip, thoracic, 0.86);
          const absBot = lerpPt(pose.hip, lumbar, 0.35);
          const absOff = [dirSign * 2.5, 0];
          const absA = [absTop[0] + absOff[0], absTop[1] + absOff[1]];
          const absB = [absBot[0] + absOff[0], absBot[1] + absOff[1]];
          const absPath = buildBellyPath(absA, absB, 3.2, 3.6, 2.9, 0.5);
          const role = muscleRole('rectus_abdominis');
          return (
            <g data-muscle={role ? 'rectus_abdominis' : undefined} data-muscle-role={role || undefined}>
              <path d={absPath} fill={role ? fillFor(role) : '#e2e8f0'} fillOpacity={role ? opacityFor(role) : 0.72} stroke="#64748b" strokeWidth="0.55" />
              {[0.28, 0.54, 0.78].map((t, i) => {
                const segPt = lerpPt(absA, absB, t);
                return (
                  <line
                    key={i}
                    x1={(segPt[0] - 2.3).toFixed(1)}
                    y1={segPt[1].toFixed(1)}
                    x2={(segPt[0] + 2.3).toFixed(1)}
                    y2={segPt[1].toFixed(1)}
                    stroke={role ? '#991b1b' : '#64748b'}
                    strokeWidth="0.6"
                    opacity="0.6"
                  />
                );
              })}
            </g>
          );
        })()}

        {/* 3. Obliques */}
        {(() => {
          const obA = lerpPt(pose.hip, thoracic, 0.76);
          const obB = lerpPt(pose.hip, lumbar, 0.25);
          const obPath = buildBellyPath(obA, obB, 2.6, 3.0, 2.4, 0.5);
          return renderSegmentHighlightAndStriations('obliques', obPath, obA, obB, 1.5, 2, false);
        })()}

        {/* 4. Trapezius, Rhomboids/Mid-Back, Lats, Erector Spinae (posterior trunk chain) */}
        {(() => {
          const backShift = -dirSign * 3.8;
          const trapPath = buildBellyPath([pose.shoulder[0] - dirSign * 2, pose.shoulder[1] - 1], [thoracic[0] + backShift, thoracic[1]], 3.6, 4.1, 2.8, 0.45);
          const rhomPath = buildBellyPath([thoracic[0] + backShift, thoracic[1] - 2], [lumbar[0] + backShift, lumbar[1] - 2], 2.8, 3.2, 2.5, 0.5);
          const latPath = buildBellyPath([pose.shoulder[0] - dirSign * 1.5, pose.shoulder[1] + 5], [lumbar[0] + backShift * 0.5, lumbar[1]], 3.8, 4.5, 2.8, 0.48);
          const erectorPath = buildBellyPath([lumbar[0] + backShift, lumbar[1]], [pose.hip[0] - dirSign * 2.5, pose.hip[1]], 2.6, 2.9, 2.4, 0.5);
          return (
            <>
              {renderSegmentHighlightAndStriations('trapezius', trapPath, pose.shoulder, thoracic, 1.8, 2, false)}
              {renderSegmentHighlightAndStriations('rhomboids_mid_back', rhomPath, thoracic, lumbar, 1.5, 2, false)}
              {renderSegmentHighlightAndStriations('lats', latPath, thoracic, pose.hip, 2.1, 3, false)}
              {renderSegmentHighlightAndStriations('erector_spinae', erectorPath, lumbar, pose.hip, 1.4, 2, false)}
            </>
          );
        })()}

        {/* Bald, Expressionless Sculpted Head with Cranial/Jaw/Brow Planes */}
        <g transform={`translate(${headCx.toFixed(1)}, ${headCy.toFixed(1)}) rotate(${headAngleDeg.toFixed(1)})`}>
          <ellipse cx="0" cy="0" rx="7.2" ry="9.5" fill="#e2e8f0" stroke="#475569" strokeWidth="0.95" />
          {/* Jawline & zygomatic shadow plane (subtle anatomical sculpting, neutral expression) */}
          <path
            d={`M ${(dirSign * 1.2).toFixed(1)} -7.2 Q ${(dirSign * 6.8).toFixed(1)} -1.5 ${(dirSign * 5.2).toFixed(1)} 5.6 Q ${(dirSign * 1.2).toFixed(1)} 9.2 ${(-dirSign * 2.5).toFixed(1)} 7.8 Q ${(dirSign * 0.6).toFixed(1)} 3.2 ${(dirSign * 1.2).toFixed(1)} -7.2 Z`}
            fill="#cbd5e1"
            opacity="0.72"
          />
          {/* Subtle brow plane & nose bridge cue */}
          <path
            d={`M ${(dirSign * 3.8).toFixed(1)} -2.2 L ${(dirSign * 6.9).toFixed(1)} -0.8 L ${(dirSign * 6.1).toFixed(1)} 1.6`}
            fill="none"
            stroke="#64748b"
            strokeWidth="0.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Ear contour */}
          <ellipse cx={(-dirSign * 1.4).toFixed(1)} cy="0.6" rx="1.3" ry="2.4" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.65" />
        </g>
      </g>

      {/* ---------------- PELVIS / BLACK SHORTS & NEAR LAYER ---------------- */}
      {/* Base Shorts Pelvis & Near Shorts Sleeve */}
      <circle cx={pose.hip[0].toFixed(1)} cy={pose.hip[1].toFixed(1)} r="7.4" fill="#111827" stroke="#030712" strokeWidth="0.9" />
      <path
        d={buildBellyPath(pose.nearHip, nearThighShortsEnd, 6.8, 6.8, 5.7, 0.5)}
        fill="#111827"
        stroke="#030712"
        strokeWidth="0.9"
        fillOpacity={hipMusclesActive ? 0.82 : 1}
      />

      {/* Hip / Gluteal Cutaway Highlights rendered cleanly when active */}
      {muscleRole('glutes') && (
        <ellipse
          cx={(pose.nearHip[0] - dirSign * 2.8).toFixed(1)}
          cy={(pose.nearHip[1] + 0.8).toFixed(1)}
          rx="4.8"
          ry="5.6"
          fill={fillFor(muscleRole('glutes'))}
          fillOpacity={opacityFor(muscleRole('glutes')) * 0.9}
          stroke="#991b1b"
          strokeWidth="0.6"
          data-muscle="glutes"
          data-muscle-role={muscleRole('glutes')}
        />
      )}
      {muscleRole('hip_abductors') && (
        <ellipse
          cx={(pose.nearHip[0] - dirSign * 0.8).toFixed(1)}
          cy={(pose.nearHip[1] - 1.2).toFixed(1)}
          rx="3.4"
          ry="4.0"
          fill={fillFor(muscleRole('hip_abductors'))}
          fillOpacity={opacityFor(muscleRole('hip_abductors')) * 0.88}
          data-muscle="hip_abductors"
          data-muscle-role={muscleRole('hip_abductors')}
        />
      )}
      {muscleRole('hip_flexors') && (
        <ellipse
          cx={(pose.nearHip[0] + dirSign * 2.2).toFixed(1)}
          cy={(pose.nearHip[1] + 1.8).toFixed(1)}
          rx="2.6"
          ry="4.2"
          fill={fillFor(muscleRole('hip_flexors'))}
          fillOpacity={opacityFor(muscleRole('hip_flexors')) * 0.88}
          data-muscle="hip_flexors"
          data-muscle-role={muscleRole('hip_flexors')}
        />
      )}

      {/* Shorts Waistband Highlight Seam */}
      <ellipse cx={pose.hip[0].toFixed(1)} cy={(pose.hip[1] - 4.2).toFixed(1)} rx="6.8" ry="1.8" fill="none" stroke="#374151" strokeWidth="1" />

      {/* Near Leg & Near Arm */}
      {renderLimbMuscles(
        'near',
        pose.nearShoulder,
        pose.nearElbow,
        pose.nearWrist,
        pose.nearPalm,
        pose.nearHandPose || 'open',
        pose.nearHip,
        pose.nearKnee,
        pose.nearFoot,
        false
      )}

      {/* Handheld equipment (loaded backpack / dumbbell) */}
      {pose.handProp && pose.handProp.kind === 'backpack' && (
        <g
          className="exercise-prop-backpack"
          transform={`translate(${pose.handProp.x.toFixed(1)}, ${pose.handProp.y.toFixed(1)}) rotate(${(pose.handProp.angleDeg || 0).toFixed(1)})`}
        >
          <rect x="-12" y="-3" width="24" height="28" rx="5" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          <rect x="-8" y="8" width="16" height="12" rx="2.5" fill="#94a3b8" stroke="#475569" strokeWidth="0.9" />
          <path d="M -5 -3 Q 0 -9 5 -3" fill="none" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export { SHARED_MUSCLE_NAMES };
