/**
 * cardioKmMarkers.js
 * Pure viewport-aware kilometre pointer & direction chevron math for Room Zero Cardio.
 * Zero React/DOM dependencies so unit tests and MapLibre share exact geometry.
 */

const EARTH_RADIUS_METERS = 6371000;

const toLngLatPair = (pt) => {
  if (!pt) return null;
  if (Array.isArray(pt)) {
    const a = Number(pt[0]);
    const b = Number(pt[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return [a, b];
  }
  const lng = Number(pt.lng ?? pt.lon ?? pt.longitude);
  const lat = Number(pt.lat ?? pt.latitude);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return [lng, lat];
};

const havMeters = (p1, p2) => {
  const c1 = toLngLatPair(p1);
  const c2 = toLngLatPair(p2);
  if (!c1 || !c2) return 0;
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180;
  const dLng = ((c2[0] - c1[0]) * Math.PI) / 180;
  const phi1 = (c1[1] * Math.PI) / 180;
  const phi2 = (c2[1] * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const computeBearingDeg = (p1, p2) => {
  const c1 = toLngLatPair(p1);
  const c2 = toLngLatPair(p2);
  if (!c1 || !c2) return 0;
  const lon1 = (c1[0] * Math.PI) / 180;
  const lat1 = (c1[1] * Math.PI) / 180;
  const lon2 = (c2[0] * Math.PI) / 180;
  const lat2 = (c2[1] * Math.PI) / 180;
  const dLon = lon2 - lon1;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

export const destinationPointLngLat = (lngLat, distanceMeters, bearingDeg) => {
  const c = toLngLatPair(lngLat);
  if (!c) return [3.448, 6.435];
  const d = distanceMeters / EARTH_RADIUS_METERS;
  const t = (bearingDeg * Math.PI) / 180;
  const p1 = (c[1] * Math.PI) / 180;
  const l1 = (c[0] * Math.PI) / 180;
  const p2 = Math.asin(
    Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(t)
  );
  const l2 =
    l1 +
    Math.atan2(
      Math.sin(t) * Math.sin(d) * Math.cos(p1),
      Math.cos(d) - Math.sin(p1) * Math.sin(p2)
    );
  return [
    (((l2 * 180) / Math.PI + 540) % 360) - 180,
    (p2 * 180) / Math.PI,
  ];
};

/**
 * Determines km step interval by camera zoom level and route length.
 * Thins labels progressively (1 km -> 2 km -> 5 km) as zoom decreases.
 */
export const getZoomTierStepKm = (zoom = 15, totalDistanceKm = 0) => {
  const z = Number(zoom) || 15;
  const distKm = Number(totalDistanceKm) || 0;
  if (z >= 14.2) return 1;
  if (z >= 13.0 && distKm <= 3.5) return 1;
  if (z >= 12.5) return 2;
  return 5;
};

/**
 * Returns zoom-scaled visual sizing for route anchors, callout pills, offsets, and chevrons.
 */
export const computeZoomScaledMarkerStyle = (zoom = 15) => {
  const z = Math.max(10, Math.min(18, Number(zoom) || 15));
  const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

  if (z <= 12) {
    return { scale: 0.82, fontSize: 10, offsetPx: 24, dotRadius: 3.0, chevronScale: 0.72 };
  }
  if (z <= 14.5) {
    const t = (z - 12) / 2.5;
    return {
      scale: Number(lerp(0.82, 0.96, t).toFixed(3)),
      fontSize: Number(lerp(10, 11, t).toFixed(1)),
      offsetPx: Number(lerp(24, 25.5, t).toFixed(1)),
      dotRadius: Number(lerp(3.0, 3.6, t).toFixed(2)),
      chevronScale: Number(lerp(0.72, 0.88, t).toFixed(3)),
    };
  }
  const t = (z - 14.5) / 2.0;
  return {
    scale: Number(lerp(0.96, 1.08, t).toFixed(3)),
    fontSize: Number(lerp(11, 12, t).toFixed(1)),
    offsetPx: Number(lerp(25.5, 27, t).toFixed(1)),
    dotRadius: Number(lerp(3.6, 4.2, t).toFixed(2)),
    chevronScale: Number(lerp(0.88, 1.0, t).toFixed(3)),
  };
};

/**
 * Places exact distance markers along a polyline [lng, lat] array using cumulative arc distance.
 */
export const computeExactKmPoints = (
  coordinates = [],
  { mode = 'loop', turnaroundIndex = null, stepMeters = 1000 } = {}
) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
  const pts = coordinates.map(toLngLatPair).filter(Boolean);
  if (pts.length < 2) return [];

  let totalDist = 0;
  let turnaroundDistMeters = null;
  const segLengths = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const seg = havMeters(pts[i], pts[i + 1]);
    segLengths.push(seg);
    totalDist += seg;
    if (
      mode === 'out-and-back' &&
      turnaroundIndex !== null &&
      turnaroundIndex !== undefined &&
      i + 1 === turnaroundIndex
    ) {
      turnaroundDistMeters = totalDist;
    }
  }

  if (mode === 'out-and-back' && (turnaroundDistMeters === null || turnaroundDistMeters <= 0)) {
    turnaroundDistMeters = totalDist / 2;
  }

  if (totalDist < stepMeters) return [];

  const candidates = [];
  let accumulated = 0;
  let nextMilestone = stepMeters;

  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const segDist = segLengths[i];
    if (segDist <= 0.01) continue;

    while (accumulated + segDist >= nextMilestone) {
      const ratio = (nextMilestone - accumulated) / segDist;
      const lng = p1[0] + ratio * (p2[0] - p1[0]);
      const lat = p1[1] + ratio * (p2[1] - p1[1]);
      const bearingDeg = computeBearingDeg(p1, p2);
      const km = Math.round(nextMilestone / 1000);

      const nearStart = nextMilestone < 55;
      const nearFinish = mode !== 'free' && Math.abs(totalDist - nextMilestone) < 55;
      const nearTurnaround =
        mode === 'out-and-back' &&
        turnaroundDistMeters !== null &&
        Math.abs(nextMilestone - turnaroundDistMeters) < 55;

      if (!nearStart && !nearFinish && !nearTurnaround) {
        let leg = mode;
        if (mode === 'out-and-back') {
          leg = nextMilestone <= turnaroundDistMeters ? 'outbound' : 'return';
        }
        const label = nextMilestone >= 1000 ? `${km} km` : `${Math.round(nextMilestone)} m`;
        const displayText = leg === 'return' ? `↩ ${label}` : label;

        candidates.push({
          id: `km-${nextMilestone}-${leg}`,
          km,
          distanceMeters: nextMilestone,
          coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
          bearingDeg: Number(bearingDeg.toFixed(2)),
          leg,
          visualSide: leg === 'return' ? -1 : 1,
          label,
          displayText,
        });
      }

      nextMilestone += stepMeters;
    }

    accumulated += segDist;
  }

  return candidates;
};

/**
 * Generates evenly spaced direction-of-travel chevron anchors along the polyline.
 */
export const computeDirectionChevrons = (
  coordinates = [],
  { zoom = 15, mode = 'loop', turnaroundIndex = null } = {}
) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
  const pts = coordinates.map(toLngLatPair).filter(Boolean);
  if (pts.length < 2) return [];

  const z = Number(zoom) || 15;
  const spacingMeters =
    z >= 15.5 ? 250 : z >= 13.5 ? 450 : z >= 12 ? 900 : 1800;

  let totalDist = 0;
  let turnaroundDistMeters = null;
  const segLengths = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = havMeters(pts[i], pts[i + 1]);
    segLengths.push(seg);
    totalDist += seg;
    if (
      mode === 'out-and-back' &&
      turnaroundIndex !== null &&
      i + 1 === turnaroundIndex
    ) {
      turnaroundDistMeters = totalDist;
    }
  }
  if (mode === 'out-and-back' && !turnaroundDistMeters) {
    turnaroundDistMeters = totalDist / 2;
  }

  if (totalDist < 180) return [];

  const chevrons = [];
  let accumulated = 0;
  let nextMark = Math.min(180, spacingMeters * 0.6);

  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const segDist = segLengths[i];
    if (segDist <= 0.5) continue;

    while (accumulated + segDist >= nextMark && nextMark < totalDist - 90) {
      const ratio = (nextMark - accumulated) / segDist;
      const lng = p1[0] + ratio * (p2[0] - p1[0]);
      const lat = p1[1] + ratio * (p2[1] - p1[1]);
      const bearingDeg = computeBearingDeg(p1, p2);
      let leg = mode;
      if (mode === 'out-and-back') {
        leg = nextMark <= turnaroundDistMeters ? 'outbound' : 'return';
      }
      chevrons.push({
        id: `chev-${Math.round(nextMark)}`,
        distanceMeters: Math.round(nextMark),
        coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
        bearingDeg: Number(bearingDeg.toFixed(2)),
        leg,
      });
      nextMark += spacingMeters;
    }
    accumulated += segDist;
  }

  return chevrons;
};

const dist2d = (a, b) => Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0));

/**
 * Viewport collision-free layout for km pointers and direction chevrons.
 * Enforces:
 * - zoom-tier thinning (1 / 2 / 5 km)
 * - orthogonal screen offset so markers never cover the route line
 * - >= 48px separation between kept km pills AND vs obstacles (start, finish, turnaround, live puck)
 * - chevron collision avoidance against km pills and obstacles
 */
export const layoutKmPointersForViewport = ({
  candidates = [],
  chevrons = [],
  projectFn,
  unprojectFn = null,
  zoom = 15,
  totalDistanceKm = 0,
  obstacles = [],
  minSpacingPx = 48,
  chevronClearancePx = 44,
  viewport = null,
}) => {
  const style = computeZoomScaledMarkerStyle(zoom);
  const stepKm = getZoomTierStepKm(zoom, totalDistanceKm);

  const projectedObstacles = (obstacles || [])
    .map((obs) => {
      if (!obs?.coordinates || typeof projectFn !== 'function') return null;
      const px = projectFn(obs.coordinates);
      if (!px || !Number.isFinite(px.x) || !Number.isFinite(px.y)) return null;
      return { ...obs, px };
    })
    .filter(Boolean);

  const tiered = (candidates || []).filter((c) => {
    const km = c.km || Math.round((c.distanceMeters || 0) / 1000);
    return km > 0 && km % stepKm === 0;
  });

  const visibleMarkers = [];
  let minObstaclePx = Infinity;
  let minPairwisePx = Infinity;

  for (const cand of tiered) {
    if (typeof projectFn !== 'function') break;
    const anchorPx = projectFn(cand.coordinates);
    if (!anchorPx || !Number.isFinite(anchorPx.x) || !Number.isFinite(anchorPx.y)) {
      continue;
    }

    if (
      viewport &&
      (anchorPx.x < -50 ||
        anchorPx.x > viewport.width + 50 ||
        anchorPx.y < -50 ||
        anchorPx.y > viewport.height + 50)
    ) {
      continue;
    }

    const aheadCoord = destinationPointLngLat(cand.coordinates, 25, cand.bearingDeg || 0);
    const aheadPx = projectFn(aheadCoord);
    const txRaw = (aheadPx?.x ?? anchorPx.x + 1) - anchorPx.x;
    const tyRaw = (aheadPx?.y ?? anchorPx.y) - anchorPx.y;
    const tLen = Math.hypot(txRaw, tyRaw);
    const tx = tLen > 0.01 ? txRaw / tLen : 1;
    const ty = tLen > 0.01 ? tyRaw / tLen : 0;

    // Right-hand perpendicular in screen coords (+x right, +y down).
    // On out-and-back routes, return heading is flipped ~180 deg, placing return pills on the opposite side.
    const nx = -ty;
    const ny = tx;

    const labelPx = {
      x: anchorPx.x + nx * style.offsetPx,
      y: anchorPx.y + ny * style.offsetPx,
    };

    if (
      viewport &&
      (labelPx.x < 18 ||
        labelPx.x > viewport.width - 18 ||
        labelPx.y < 18 ||
        labelPx.y > viewport.height - 18)
    ) {
      // Flip inside viewport edge if right-hand side pushed past viewport padding
      const flippedPx = {
        x: anchorPx.x - nx * style.offsetPx,
        y: anchorPx.y - ny * style.offsetPx,
      };
      if (
        flippedPx.x >= 18 &&
        flippedPx.x <= viewport.width - 18 &&
        flippedPx.y >= 18 &&
        flippedPx.y <= viewport.height - 18
      ) {
        labelPx.x = flippedPx.x;
        labelPx.y = flippedPx.y;
      } else {
        continue;
      }
    }

    // Check clearance against Start / Finish / Turnaround / Live Puck obstacles
    let blockedByObstacle = false;
    let localMinObs = Infinity;
    for (const obs of projectedObstacles) {
      const dLabel = dist2d(labelPx, obs.px);
      const dAnchor = dist2d(anchorPx, obs.px);
      const obsLabelFloor = obs.minSpacingPx ?? minSpacingPx;
      if (dLabel < obsLabelFloor || dAnchor < 28) {
        blockedByObstacle = true;
        break;
      }
      if (dLabel < localMinObs) localMinObs = dLabel;
    }
    if (blockedByObstacle) continue;

    // Check clearance against already-accepted km pointers
    let blockedByPeer = false;
    let localMinPeer = Infinity;
    for (const existing of visibleMarkers) {
      const d = dist2d(labelPx, existing.labelPx);
      if (d < minSpacingPx) {
        blockedByPeer = true;
        break;
      }
      if (d < localMinPeer) localMinPeer = d;
    }
    if (blockedByPeer) continue;

    let labelCoordinates = cand.coordinates;
    if (typeof unprojectFn === 'function') {
      const unproj = unprojectFn([labelPx.x, labelPx.y]);
      if (unproj && Number.isFinite(unproj.lng ?? unproj[0]) && Number.isFinite(unproj.lat ?? unproj[1])) {
        labelCoordinates = [
          Number((unproj.lng ?? unproj[0]).toFixed(6)),
          Number((unproj.lat ?? unproj[1]).toFixed(6)),
        ];
      }
    }

    if (localMinObs < minObstaclePx) minObstaclePx = localMinObs;
    if (localMinPeer < minPairwisePx) minPairwisePx = localMinPeer;

    visibleMarkers.push({
      ...cand,
      anchorPx,
      labelPx,
      labelCoordinates,
      scale: style.scale,
      offsetPx: style.offsetPx,
      dotRadius: style.dotRadius,
    });
  }

  // Filter direction chevrons away from obstacles, kept km pills, and neighboring chevrons
  const visibleChevrons = [];
  let minChevronKmPx = Infinity;
  for (const ch of chevrons || []) {
    if (typeof projectFn !== 'function') break;
    const chPx = projectFn(ch.coordinates);
    if (!chPx || !Number.isFinite(chPx.x) || !Number.isFinite(chPx.y)) continue;

    if (
      viewport &&
      (chPx.x < 10 || chPx.x > viewport.width - 10 || chPx.y < 10 || chPx.y > viewport.height - 10)
    ) {
      continue;
    }

    let tooClose = false;
    for (const obs of projectedObstacles) {
      if (dist2d(chPx, obs.px) < chevronClearancePx) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    let localKmDist = Infinity;
    for (const mk of visibleMarkers) {
      const d = dist2d(chPx, mk.labelPx);
      const dAnchor = dist2d(chPx, mk.anchorPx);
      if (d < chevronClearancePx || dAnchor < 26) {
        tooClose = true;
        break;
      }
      if (d < localKmDist) localKmDist = d;
    }
    if (tooClose) continue;

    for (const prevCh of visibleChevrons) {
      if (dist2d(chPx, prevCh.px) < 42) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    if (localKmDist < minChevronKmPx) minChevronKmPx = localKmDist;
    visibleChevrons.push({ ...ch, px: chPx, scale: style.chevronScale });
  }

  const normalizedPairwise = Number.isFinite(minPairwisePx) ? Number(minPairwisePx.toFixed(1)) : null;
  const normalizedObstacle = Number.isFinite(minObstaclePx) ? Number(minObstaclePx.toFixed(1)) : null;
  const normalizedChevron = Number.isFinite(minChevronKmPx) ? Number(minChevronKmPx.toFixed(1)) : null;

  const allClear48px =
    (normalizedPairwise === null || normalizedPairwise >= minSpacingPx) &&
    (normalizedObstacle === null || normalizedObstacle >= minSpacingPx);

  return {
    visibleMarkers,
    visibleChevrons,
    metrics: {
      zoom: Number((Number(zoom) || 15).toFixed(2)),
      stepKm,
      style,
      candidateCount: candidates.length,
      tieredCount: tiered.length,
      visibleCount: visibleMarkers.length,
      chevronsCount: visibleChevrons.length,
      minPairwisePx: normalizedPairwise,
      minObstaclePx: normalizedObstacle,
      minChevronKmPx: normalizedChevron,
      allClear48px,
    },
  };
};

export default {
  computeBearingDeg,
  destinationPointLngLat,
  getZoomTierStepKm,
  computeZoomScaledMarkerStyle,
  computeExactKmPoints,
  computeDirectionChevrons,
  layoutKmPointersForViewport,
};
