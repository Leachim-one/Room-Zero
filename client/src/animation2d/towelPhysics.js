/**
 * client/src/animation2d/towelPhysics.js
 * Lightweight catenary & multi-fold cloth curve solver for towel props.
 * Models gravity sag when slack and taut tension straightening when pulled.
 */

export function solveTowelGeometry(fromPt, toPt, options = {}) {
  const [x1, y1] = fromPt;
  const [x2, y2] = toPt;
  const width = options.width ?? 5.5;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const span = Math.hypot(dx, dy) || 1;
  const restLength = options.restLength ?? Math.max(span * 1.08, 36);
  const slackRatio = Math.max(0, (restLength - span) / Math.max(1, restLength));

  // Explicit tension [0..1] reduces catenary sag proportionally
  const tension = Math.max(0, Math.min(1, options.tension ?? (1 - slackRatio * 1.6)));
  const maxSag = Math.min(18, Math.max(1.2, (1 - tension) * 14 + slackRatio * 22));

  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5 + maxSag;

  // Normal perpendicular to chord for cloth band thickness + drape taper toward grip knot
  const nx = -dy / span;
  const ny = dx / span;
  const halfStart = width * 0.52;
  const halfMid = width * (0.48 + (1 - tension) * 0.16);
  const halfEnd = width * 0.36;

  const centerCurvePath = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  const bodyRibbonPath = [
    `M ${(x1 + nx * halfStart).toFixed(1)} ${(y1 + ny * halfStart).toFixed(1)}`,
    `Q ${(mx + nx * halfMid).toFixed(1)} ${(my + ny * halfMid).toFixed(1)} ${(x2 + nx * halfEnd).toFixed(1)} ${(y2 + ny * halfEnd).toFixed(1)}`,
    `L ${(x2 - nx * halfEnd).toFixed(1)} ${(y2 - ny * halfEnd).toFixed(1)}`,
    `Q ${(mx - nx * halfMid).toFixed(1)} ${(my - ny * halfMid).toFixed(1)} ${(x1 - nx * halfStart).toFixed(1)} ${(y1 - ny * halfStart).toFixed(1)}`,
    'Z',
  ].join(' ');

  // Natural longitudinal fold ribs + anchor tail hanging below door knot
  const foldLine1 = `M ${(x1 + nx * (halfStart * 0.35)).toFixed(1)} ${(y1 + ny * (halfStart * 0.35)).toFixed(1)} Q ${(mx + nx * (halfMid * 0.3)).toFixed(1)} ${(my + ny * (halfMid * 0.3)).toFixed(1)} ${(x2 + nx * (halfEnd * 0.25)).toFixed(1)} ${(y2 + ny * (halfEnd * 0.25)).toFixed(1)}`;
  const foldLine2 = `M ${(x1 - nx * (halfStart * 0.32)).toFixed(1)} ${(y1 - ny * (halfStart * 0.32)).toFixed(1)} Q ${(mx - nx * (halfMid * 0.28)).toFixed(1)} ${(my - ny * (halfMid * 0.28)).toFixed(1)} ${(x2 - nx * (halfEnd * 0.22)).toFixed(1)} ${(y2 - ny * (halfEnd * 0.22)).toFixed(1)}`;

  // Hanging loose towel tail at grip end (or anchor side)
  const tailLen = 9 + (1 - tension) * 4;
  const tailSwayX = (1 - tension) * 2.5;
  const hangingTailPath = `M ${x2.toFixed(1)} ${y2.toFixed(1)} Q ${(x2 + tailSwayX).toFixed(1)} ${(y2 + tailLen * 0.55).toFixed(1)} ${(x2 + tailSwayX * 0.5).toFixed(1)} ${(y2 + tailLen).toFixed(1)}`;

  return {
    centerCurvePath,
    bodyRibbonPath,
    foldLines: [foldLine1, foldLine2],
    hangingTailPath,
    anchorKnot: { x: x1, y: y1, r: width * 0.62 },
    gripWrap: { x: x2, y: y2, r: width * 0.48 },
    sagPx: Number(maxSag.toFixed(2)),
    tension: Number(tension.toFixed(2)),
  };
}
