import { env } from '../config/env.js';
import { CARDIO_CONFIG } from '../config/cardioConfig.js';
import { CardioRoute } from '../models/CardioRoute.js';
import { ApiError } from '../utils/ApiError.js';

// In-memory route cache: Key -> { data, expiresAt }
const routeCache = new Map();

// Per-provider unhealthy circuit-breaker cooldown (prevents timeout storms across retries)
const PROVIDER_COOLDOWN_MS = 45000;
const providerCooldownUntil = new Map();

export function resetProviderHealthState() {
  providerCooldownUntil.clear();
}

const NETWORK_FATAL_REGEX = /aborted|timeout|timed out|fetch failed|econnreset|etimedout|enotfound|eai_again|socket/i;

export function isProviderFatalError(err) {
  if (!err) return false;
  if (err.name === 'AbortError') return true;
  if (
    err.statusCode === 429 ||
    err.statusCode === 403 ||
    err.statusCode === 503 ||
    err.statusCode === 504 ||
    (err.statusCode === 400 && !String(err.message || '').toLowerCase().includes('roundtrip'))
  ) {
    return true;
  }
  if (err.httpStatus === 429 || (Number.isFinite(err.httpStatus) && err.httpStatus >= 500)) {
    return true;
  }
  return NETWORK_FATAL_REGEX.test(String(err.message || ''));
}

const shouldCooldownProvider = (err) => {
  if (!err) return false;
  if (err.name === 'AbortError') return true;
  if (err.statusCode === 429 || err.statusCode === 503 || err.statusCode === 504) return true;
  if (err.httpStatus === 429 || (Number.isFinite(err.httpStatus) && err.httpStatus >= 500)) {
    return true;
  }
  return NETWORK_FATAL_REGEX.test(String(err.message || ''));
};

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const toCoordPair = (p) => {
  if (!p) return null;
  const lng = Array.isArray(p) ? Number(p[0]) : Number(p.lng);
  const lat = Array.isArray(p) ? Number(p[1]) : Number(p.lat);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return [lng, lat];
};

export function haversineDistanceMetersBackend(p1, p2) {
  if (!p1 || !p2) return 0;
  const lng1 = Array.isArray(p1) ? Number(p1[0]) : Number(p1.lng);
  const lat1 = Array.isArray(p1) ? Number(p1[1]) : Number(p1.lat);
  const lng2 = Array.isArray(p2) ? Number(p2[0]) : Number(p2.lng);
  const lat2 = Array.isArray(p2) ? Number(p2[1]) : Number(p2.lat);

  if (
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng2) ||
    !Number.isFinite(lat2)
  ) {
    return 0;
  }

  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function measurePolylineMeters(coordinates = []) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return 0;
  let sum = 0;
  for (let i = 0; i < coordinates.length - 1; i++) {
    sum += haversineDistanceMetersBackend(coordinates[i], coordinates[i + 1]);
  }
  return sum;
}

export function computeBearingDeg(p1, p2) {
  const c1 = toCoordPair(p1);
  const c2 = toCoordPair(p2);
  if (!c1 || !c2) return 0;
  const lon1 = (c1[0] * Math.PI) / 180;
  const lat1 = (c1[1] * Math.PI) / 180;
  const lon2 = (c2[0] * Math.PI) / 180;
  const lat2 = (c2[1] * Math.PI) / 180;
  const dLon = lon2 - lon1;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

const angularDiffDeg = (a, b) => {
  const diff = Math.abs(((a - b + 540) % 360) - 180);
  return diff;
};

/**
 * Trims a [lng, lat] GeoJSON polyline cleanly to exact cumulative targetMeters.
 */
export function trimPolylineToDistance(coordinates = [], targetMeters = 0) {
  if (!Array.isArray(coordinates) || coordinates.length < 2 || targetMeters <= 0) {
    return {
      coordinates: coordinates || [],
      distanceMeters: Math.round(measurePolylineMeters(coordinates || [])),
      endPoint: coordinates?.[coordinates.length - 1] || null,
    };
  }

  const trimmed = [[coordinates[0][0], coordinates[0][1]]];
  let accumulated = 0;

  for (let i = 0; i < coordinates.length - 1; i++) {
    const p1 = coordinates[i];
    const p2 = coordinates[i + 1];
    const segDist = haversineDistanceMetersBackend(p1, p2);
    if (segDist <= 0.01) continue;

    if (accumulated + segDist >= targetMeters) {
      const ratio = clamp((targetMeters - accumulated) / segDist, 0, 1);
      const endLng = Number((p1[0] + ratio * (p2[0] - p1[0])).toFixed(6));
      const endLat = Number((p1[1] + ratio * (p2[1] - p1[1])).toFixed(6));
      const endPt = [endLng, endLat];
      const prevPt = trimmed[trimmed.length - 1];
      if (!prevPt || prevPt[0] !== endPt[0] || prevPt[1] !== endPt[1]) {
        trimmed.push(endPt);
      }
      return {
        coordinates: trimmed,
        distanceMeters: Math.round(measurePolylineMeters(trimmed)),
        endPoint: endPt,
      };
    }

    trimmed.push([p2[0], p2[1]]);
    accumulated += segDist;
  }

  return {
    coordinates: trimmed,
    distanceMeters: Math.round(accumulated),
    endPoint: trimmed[trimmed.length - 1] || null,
  };
}

/**
 * Estimates fraction of route distance spent immediately doubling back along the opposite bearing.
 */
export function computeBacktrackingRatio(coordinates = []) {
  if (!Array.isArray(coordinates) || coordinates.length < 4) return 0;

  const cellMeters = 25;
  const degPerCellLat = cellMeters / 111320;
  const midLat = coordinates[0]?.[1] ?? 6.45;
  const degPerCellLng = cellMeters / (111320 * Math.max(0.2, Math.cos((midLat * Math.PI) / 180)));

  const segments = [];
  let totalMeters = 0;

  for (let i = 0; i < coordinates.length - 1; i++) {
    const a = coordinates[i];
    const b = coordinates[i + 1];
    const len = haversineDistanceMetersBackend(a, b);
    totalMeters += len;
    if (len < 3) continue;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const bearing = computeBearingDeg(a, b);
    segments.push({ idx: i, len, mid, bearing });
  }

  if (totalMeters <= 0 || segments.length < 4) return 0;

  const grid = new Map();
  let backtrackedMeters = 0;

  for (const seg of segments) {
    const gx = Math.floor(seg.mid[0] / degPerCellLng);
    const gy = Math.floor(seg.mid[1] / degPerCellLat);
    let matchedOpposite = false;

    for (let dx = -1; dx <= 1 && !matchedOpposite; dx++) {
      for (let dy = -1; dy <= 1 && !matchedOpposite; dy++) {
        const bucket = grid.get(`${gx + dx}:${gy + dy}`);
        if (!bucket) continue;
        for (const prev of bucket) {
          if (Math.abs(seg.idx - prev.idx) < 3) continue;
          const midDist = haversineDistanceMetersBackend(seg.mid, prev.mid);
          if (midDist < 18 && angularDiffDeg(seg.bearing, prev.bearing) >= 140) {
            matchedOpposite = true;
            break;
          }
        }
      }
    }

    if (matchedOpposite) {
      backtrackedMeters += seg.len;
    }

    const key = `${gx}:${gy}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(seg);
  }

  return Number(clamp(backtrackedMeters / totalMeters, 0, 1).toFixed(3));
}

/**
 * Counts significant directional turns (>= 35 deg across >= 25m chords) and turns/km.
 */
export function computeTurnsMetrics(coordinates = [], maneuverCount = null) {
  const distKm = measurePolylineMeters(coordinates) / 1000;
  if (!Array.isArray(coordinates) || coordinates.length < 3 || distKm <= 0) {
    return { turnsCount: 0, turnsPerKm: 0 };
  }

  let geometryTurns = 0;
  let lastBearing = null;
  let chordStart = coordinates[0];

  for (let i = 1; i < coordinates.length; i++) {
    const segLen = haversineDistanceMetersBackend(chordStart, coordinates[i]);
    if (segLen < 25 && i < coordinates.length - 1) continue;
    if (segLen >= 8) {
      const brg = computeBearingDeg(chordStart, coordinates[i]);
      if (lastBearing !== null && angularDiffDeg(brg, lastBearing) >= 35) {
        geometryTurns += 1;
      }
      lastBearing = brg;
      chordStart = coordinates[i];
    }
  }

  const turnsCount =
    Number.isFinite(maneuverCount) && maneuverCount > 0 ? maneuverCount : geometryTurns;
  return {
    turnsCount,
    turnsPerKm: Number((turnsCount / Math.max(0.25, distKm)).toFixed(1)),
  };
}

const perpDistanceMeters = (pt, lineStart, lineEnd) => {
  const midLatRad = (((lineStart[1] + lineEnd[1]) / 2) * Math.PI) / 180;
  const cosLat = Math.max(0.2, Math.cos(midLatRad));
  const x = (pt[0] - lineStart[0]) * cosLat * 111320;
  const y = (pt[1] - lineStart[1]) * 111320;
  const dx = (lineEnd[0] - lineStart[0]) * cosLat * 111320;
  const dy = (lineEnd[1] - lineStart[1]) * 111320;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(x, y);
  const t = clamp((x * dx + y * dy) / lenSq, 0, 1);
  return Math.hypot(x - t * dx, y - t * dy);
};

export function simplifyCoordinatesRdp(coordsLngLat = [], epsilonMeters = 4) {
  if (!Array.isArray(coordsLngLat) || coordsLngLat.length <= 2) return coordsLngLat || [];
  let maxDist = 0;
  let maxIdx = 0;
  const start = coordsLngLat[0];
  const end = coordsLngLat[coordsLngLat.length - 1];
  for (let i = 1; i < coordsLngLat.length - 1; i++) {
    const d = perpDistanceMeters(coordsLngLat[i], start, end);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > epsilonMeters) {
    const left = simplifyCoordinatesRdp(coordsLngLat.slice(0, maxIdx + 1), epsilonMeters);
    const right = simplifyCoordinatesRdp(coordsLngLat.slice(maxIdx), epsilonMeters);
    return left.slice(0, -1).concat(right);
  }
  return [start, end];
}

/**
 * Computes cumulative distance markers (e.g. 1 km, 2 km...) along [lng, lat] coordinates.
 */
export function computeCumulativeDistanceMarkers(coordinates = [], stepMeters = 1000) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
  const markers = [];
  let accumulated = 0;
  let nextMilestone = stepMeters;

  for (let i = 0; i < coordinates.length - 1; i++) {
    const p1 = coordinates[i];
    const p2 = coordinates[i + 1];
    const segDist = haversineDistanceMetersBackend(p1, p2);
    if (segDist <= 0) continue;

    while (accumulated + segDist >= nextMilestone) {
      const ratio = (nextMilestone - accumulated) / segDist;
      const lng = p1[0] + ratio * (p2[0] - p1[0]);
      const lat = p1[1] + ratio * (p2[1] - p1[1]);
      markers.push({
        distanceMeters: nextMilestone,
        distanceKm: Number((nextMilestone / 1000).toFixed(2)),
        label:
          nextMilestone >= 1000
            ? `${(nextMilestone / 1000).toFixed(nextMilestone % 1000 === 0 ? 0 : 1)} km`
            : `${Math.round(nextMilestone)} m`,
        coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
      });
      nextMilestone += stepMeters;
    }
    accumulated += segDist;
  }

  return markers;
}

/**
 * Decodes Google/Valhalla encoded polyline into GeoJSON [lng, lat] array.
 */
export function decodePolyline(encoded = '', precision = 6) {
  const factor = Math.pow(10, precision);
  const coords = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    coords.push([Number((lng / factor).toFixed(6)), Number((lat / factor).toFixed(6))]);
  }

  return coords;
}

const pruneCache = () => {
  const now = Date.now();
  for (const [key, entry] of routeCache.entries()) {
    if (entry.expiresAt < now) {
      routeCache.delete(key);
    }
  }
  if (routeCache.size > CARDIO_CONFIG.CACHE_MAX_ENTRIES) {
    const keys = Array.from(routeCache.keys()).slice(0, 50);
    keys.forEach((k) => routeCache.delete(k));
  }
};

const computeBbox = (coordinates = []) => {
  if (!coordinates.length) return [0, 0, 0, 0];
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of coordinates) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLng, minLat, maxLng, maxLat];
};

const buildRouteMetrics = ({
  coordinates = [],
  distanceMeters,
  providerDistanceMeters = null,
  targetMeters = 0,
  provider = 'cached-circuit',
  isSynthetic = false,
  streetNames = [],
  maneuverCount = null,
  backtrackingRatio = null,
  latencyMs = null,
}) => {
  const geometryLengthMeters = Math.round(measurePolylineMeters(coordinates));
  const resolvedDist = Math.round(distanceMeters || geometryLengthMeters);
  const resolvedProviderDist = Math.round(providerDistanceMeters || resolvedDist);
  const effectiveTarget = Math.max(1, targetMeters || resolvedDist);
  const distanceErrorPercent = Number(
    ((Math.abs(resolvedDist - effectiveTarget) / effectiveTarget) * 100).toFixed(2)
  );
  const geometryDriftPercent =
    geometryLengthMeters > 0
      ? Number(
          (
            (Math.abs(resolvedDist - geometryLengthMeters) / geometryLengthMeters) *
            100
          ).toFixed(2)
        )
      : 0;
  const computedBacktrack =
    backtrackingRatio !== null && backtrackingRatio !== undefined
      ? backtrackingRatio
      : computeBacktrackingRatio(coordinates);
  const { turnsCount, turnsPerKm } = computeTurnsMetrics(coordinates, maneuverCount);
  const uniqueStreets = Array.from(new Set((streetNames || []).filter(Boolean)));

  return {
    geometryLengthMeters,
    providerDistanceMeters: resolvedProviderDist,
    distanceErrorPercent,
    geometryDriftPercent,
    isSnappedToNetwork: !isSynthetic && provider !== 'cached-circuit',
    streetCount: uniqueStreets.length,
    sampleStreets: uniqueStreets.slice(0, 6),
    backtrackingRatio: computedBacktrack,
    turnsCount,
    turnsPerKm,
    latencyMs: latencyMs !== null ? Math.round(latencyMs) : null,
  };
};

/**
 * Calculate destination point given distance and bearing using spherical trigonometry.
 */
export const getDestinationPoint = (start, distanceMeters, bearingDeg) => {
  const R = 6371000;
  const d = distanceMeters / R;
  const t = (bearingDeg * Math.PI) / 180;
  const p1 = (start.lat * Math.PI) / 180;
  const l1 = (start.lng * Math.PI) / 180;

  const sinP1 = Math.sin(p1);
  const cosP1 = Math.cos(p1);
  const sinD = Math.sin(d);
  const cosD = Math.cos(d);

  const sinP2 = sinP1 * cosD + cosP1 * sinD * Math.cos(t);
  const p2 = Math.asin(sinP2);
  const y = Math.sin(t) * sinD * cosP1;
  const x = cosD - sinP1 * sinP2;
  const l2 = l1 + Math.atan2(y, x);

  return {
    lat: (p2 * 180) / Math.PI,
    lng: (((l2 * 180) / Math.PI + 540) % 360) - 180,
  };
};

/**
 * Generate a calibrated offline/test synthetic circuit (used strictly in offline unit tests).
 */
export const generateSyntheticRoute = ({ start, targetMeters, mode, seed = 1 }) => {
  const coordinates = [];
  const startLat = start.lat;
  const startLng = start.lng;
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((startLat * Math.PI) / 180);

  let turnaroundPoint = null;
  let turnaroundIndex = null;

  if (mode === 'out-and-back') {
    const halfDist = targetMeters / 2;
    const bearingDeg = (seed * 47) % 360;
    const turnaround = getDestinationPoint(start, halfDist, bearingDeg);
    turnaroundPoint = [Number(turnaround.lng.toFixed(6)), Number(turnaround.lat.toFixed(6))];

    const numSegments = 12;
    const forwardCoords = [];
    for (let i = 0; i <= numSegments; i++) {
      const frac = i / numSegments;
      const lateralWiggleMeters = Math.sin(frac * Math.PI) * (halfDist * 0.08) * Math.sin(seed);
      const perpAngle = ((bearingDeg + 90) * Math.PI) / 180;
      const dLatWiggle = (lateralWiggleMeters * Math.cos(perpAngle)) / metersPerDegLat;
      const dLngWiggle = (lateralWiggleMeters * Math.sin(perpAngle)) / metersPerDegLng;

      const baseLat = startLat + frac * (turnaround.lat - startLat);
      const baseLng = startLng + frac * (turnaround.lng - startLng);

      if (i === 0) {
        forwardCoords.push([startLng, startLat]);
      } else if (i === numSegments) {
        forwardCoords.push(turnaroundPoint);
      } else {
        forwardCoords.push([
          Number((baseLng + dLngWiggle).toFixed(6)),
          Number((baseLat + dLatWiggle).toFixed(6)),
        ]);
      }
    }

    turnaroundIndex = forwardCoords.length - 1;
    const returnCoords = [...forwardCoords].reverse().slice(1);
    coordinates.push(...forwardCoords, ...returnCoords);
  } else {
    let radius = targetMeters / (2 * Math.PI);
    const numPoints = 24;
    const rotationOffset = ((seed * 37) % 360) * (Math.PI / 180);

    const buildPerimeterLoop = (r) => {
      const centerLat = startLat - (r * Math.cos(rotationOffset)) / metersPerDegLat;
      const centerLng = startLng - (r * Math.sin(rotationOffset)) / metersPerDegLng;
      const pts = [];
      for (let i = 0; i <= numPoints; i++) {
        if (i === 0 || i === numPoints) {
          pts.push([startLng, startLat]);
        } else {
          const angle = (i / numPoints) * 2 * Math.PI + rotationOffset;
          const rWiggle = r * (1 + 0.04 * Math.sin(angle * 3 + seed));
          const dLat = (rWiggle * Math.cos(angle)) / metersPerDegLat;
          const dLng = (rWiggle * Math.sin(angle)) / metersPerDegLng;
          pts.push([
            Number((centerLng + dLng).toFixed(6)),
            Number((centerLat + dLat).toFixed(6)),
          ]);
        }
      }
      return pts;
    };

    let candidateCoords = buildPerimeterLoop(radius);
    const measuredOnce = measurePolylineMeters(candidateCoords);
    if (measuredOnce > 0) {
      radius = radius * (targetMeters / measuredOnce);
      candidateCoords = buildPerimeterLoop(radius);
    }
    coordinates.push(...candidateCoords);
  }

  const rawMeasuredMeters = measurePolylineMeters(coordinates);
  const finalMeters = Math.round(rawMeasuredMeters || targetMeters);
  const tolerancePercent = Number(
    ((Math.abs(finalMeters - targetMeters) / Math.max(1, targetMeters)) * 100).toFixed(2)
  );
  const distanceMarkers = computeCumulativeDistanceMarkers(coordinates, 1000);
  const bbox = computeBbox(coordinates);
  const estimatedDurationSec = Math.round(
    (finalMeters / 1000) * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM
  );
  const metrics = buildRouteMetrics({
    coordinates,
    distanceMeters: finalMeters,
    providerDistanceMeters: finalMeters,
    targetMeters,
    provider: 'cached-circuit',
    isSynthetic: true,
    backtrackingRatio: mode === 'out-and-back' ? 0 : 0,
    latencyMs: 1,
  });

  return {
    routeId: `route_sim_${Date.now()}_${seed}`,
    mode,
    seed,
    provider: 'cached-circuit',
    distanceMeters: finalMeters,
    distanceKm: Number((finalMeters / 1000).toFixed(2)),
    targetMeters,
    tolerancePercent,
    estimatedDurationSec,
    geometry: {
      type: 'LineString',
      coordinates,
    },
    distanceMarkers,
    turnaroundPoint,
    turnaroundIndex,
    bbox,
    attribution: 'Offline Test Circuit | © OpenStreetMap contributors',
    isSynthetic: true,
    metrics,
  };
};

export const generateSyntheticAlternatives = ({ start, targetMeters, mode, baseSeed = 42 }) => {
  const seeds = [baseSeed, (baseSeed + 19) % 10000, (baseSeed + 41) % 10000];
  const labels = ['Loop A', 'Loop B', 'Loop C'];
  return seeds.map((s, idx) => {
    const syn = generateSyntheticRoute({ start, targetMeters, mode, seed: s });
    return {
      id: `alt_${idx}_${s}`,
      label: labels[idx],
      seed: s,
      distanceMeters: syn.distanceMeters,
      distanceKm: syn.distanceKm,
      estimatedDurationSec: syn.estimatedDurationSec,
      geometry: syn.geometry,
      bbox: syn.bbox,
      tolerancePercent: syn.tolerancePercent,
      provider: syn.provider,
      metrics: syn.metrics,
    };
  });
};

/**
 * Execute call to OpenRouteService Directions API with timeout.
 */
const callOrsDirections = async (body, apiKey) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CARDIO_CONFIG.ORS_TIMEOUT_MS);

  try {
    const res = await fetch(CARDIO_CONFIG.ORS_DIRECTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const errText = await res.text();
      let parsed = {};
      try {
        parsed = JSON.parse(errText);
      } catch {}

      const errorCode = parsed.error?.code;

      if (errorCode === 2010) {
        throw ApiError.badRequest(
          'ORS: Starting point is farther than 350m from a walkable road. Move closer to a street or road.'
        );
      } else if (errorCode === 2004) {
        throw ApiError.badRequest(
          'ORS: Target distance or point count exceeds OpenRouteService limits.'
        );
      } else if (res.status === 400) {
        throw ApiError.badRequest(
          parsed.error?.message ||
            'ORS: No walkable path found near starting location. Try adjusting your start position or use Free Run.'
        );
      } else if (res.status === 403) {
        throw new ApiError(
          403,
          'OpenRouteService daily quota exhausted or invalid API key. You can continue road work with Free Run or offline estimation.'
        );
      } else if (res.status === 404) {
        throw ApiError.notFound('ORS: No walkable route found between specified points.');
      } else if (res.status === 429) {
        const retryAfter = res.headers?.get ? res.headers.get('retry-after') : null;
        const err = new ApiError(
          429,
          'OpenRouteService rate limit exceeded. Please wait a few seconds before trying again.'
        );
        err.retryAfter = retryAfter ? parseInt(retryAfter, 10) : 60;
        throw err;
      } else if (res.status >= 500) {
        throw new ApiError(
          503,
          'OpenRouteService is temporarily unavailable. You can continue road work with Free Run mode.'
        );
      } else {
        throw ApiError.badRequest(
          parsed.error?.message || 'OpenRouteService route generation error.'
        );
      }
    }

    return await res.json();
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new ApiError(
        504,
        'OpenRouteService request timed out after 8s. You can proceed in Free Run mode.'
      );
    }
    throw err;
  }
};

const loopPointsCountForTarget = (targetMeters = 3000) => {
  if (targetMeters <= 3500) return 4;
  if (targetMeters <= 12000) return 5;
  return 6;
};

/**
 * Builds perimeter polygon waypoints [lng, lat] with `start` strictly on the loop perimeter.
 */
export function buildLoopWaypoints({
  start,
  radiusMeters,
  pointsCount = 4,
  seed = 1,
  bearingDeg = null,
  direction = 1,
  elongation = 1.0,
}) {
  const safeCount = Math.max(3, Math.min(6, pointsCount));
  const heading =
    bearingDeg !== null && bearingDeg !== undefined
      ? ((bearingDeg % 360) + 360) % 360
      : (seed * 37) % 360;
  const loopCenter = getDestinationPoint(start, radiusMeters * elongation, heading);
  const startAngleOnCircle = (heading + 180) % 360;
  const dirSign = direction < 0 ? -1 : 1;

  const waypoints = [[Number(start.lng), Number(start.lat)]];
  for (let k = 1; k < safeCount; k++) {
    const angleDeg = (startAngleOnCircle + dirSign * ((k * 360) / safeCount) + 360) % 360;
    const wiggle = 1 + 0.04 * Math.sin(k * 1.7 + seed);
    const pt = getDestinationPoint(loopCenter, radiusMeters * wiggle, angleDeg);
    waypoints.push([Number(pt.lng.toFixed(6)), Number(pt.lat.toFixed(6))]);
  }
  waypoints.push([Number(start.lng), Number(start.lat)]);
  return waypoints;
}

/**
 * Tier 1: OSRM Foot pedestrian router (free OSM, strong Nigerian street/footpath network coverage).
 */
export async function fetchOsrmFootRoute(
  coordsLngLat = [],
  { timeoutMs = CARDIO_CONFIG.PROVIDER_TIMEOUT_MS, fetchImpl = fetch } = {}
) {
  const coordStr = coordsLngLat.map((c) => `${c[0]},${c[1]}`).join(';');
  const url = `${CARDIO_CONFIG.OSRM_FOOT_URL}/${coordStr}?overview=full&geometries=geojson&steps=true&continue_straight=true`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      const err = new Error(`OSRM Foot HTTP ${res.status}`);
      err.httpStatus = res.status;
      if (res.status === 429 && res.headers?.get) {
        const ra = parseInt(res.headers.get('retry-after') || '', 10);
        if (Number.isFinite(ra)) err.retryAfter = ra;
      }
      throw err;
    }
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) {
      throw new Error('OSRM Foot returned empty route geometry');
    }
    const coordinates = route.geometry.coordinates;
    const streetNames = [];
    let maneuverCount = 0;
    for (const leg of route.legs || []) {
      for (const step of leg.steps || []) {
        if (step.name && typeof step.name === 'string' && step.name.trim()) {
          streetNames.push(step.name.trim());
        }
        const mType = step.maneuver?.type;
        if (mType && mType !== 'depart' && mType !== 'arrive') {
          maneuverCount += 1;
        }
      }
    }
    const providerDistanceMeters = Math.round(route.distance || 0);
    const geometryLengthMeters = Math.round(measurePolylineMeters(coordinates));
    const distanceMeters =
      coordinates.length > 4
        ? geometryLengthMeters
        : providerDistanceMeters || geometryLengthMeters;

    return {
      coordinates,
      distanceMeters,
      providerDistanceMeters: providerDistanceMeters || distanceMeters,
      durationSec: Math.round(route.duration || 0),
      streetNames,
      maneuverCount,
      provider: 'osrm-foot',
      attribution: 'OSRM Foot | © OpenStreetMap contributors',
    };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

/**
 * Tier 2: Valhalla Pedestrian router (free OSM Valhalla routing with precision-6 polyline geometry).
 */
export async function fetchValhallaPedestrianRoute(
  coordsLngLat = [],
  { timeoutMs = CARDIO_CONFIG.PROVIDER_TIMEOUT_MS, fetchImpl = fetch } = {}
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(CARDIO_CONFIG.VALHALLA_PEDESTRIAN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        locations: coordsLngLat.map(([lon, lat]) => ({ lon, lat })),
        costing: 'pedestrian',
        costing_options: {
          pedestrian: {
            walkway_factor: 0.85,
            use_ferry: 0,
            use_hills: 0.3,
          },
        },
        directions_options: { units: 'kilometers' },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      const err = new Error(`Valhalla HTTP ${res.status}`);
      err.httpStatus = res.status;
      if (res.status === 429 && res.headers?.get) {
        const ra = parseInt(res.headers.get('retry-after') || '', 10);
        if (Number.isFinite(ra)) err.retryAfter = ra;
      }
      throw err;
    }
    const data = await res.json();
    const legs = data?.trip?.legs || [];
    if (legs.length === 0) throw new Error('Valhalla returned empty trip legs');
    const coords = [];
    const streetNames = [];
    let maneuverCount = 0;
    for (const leg of legs) {
      if (leg.shape) {
        const decoded = decodePolyline(leg.shape, 6);
        if (coords.length > 0 && decoded.length > 0) coords.push(...decoded.slice(1));
        else coords.push(...decoded);
      }
      for (const m of leg.maneuvers || []) {
        if (Array.isArray(m.street_names)) {
          m.street_names.forEach((s) => s && streetNames.push(String(s).trim()));
        }
        if (m.type > 1 && m.type < 25) maneuverCount += 1;
      }
    }
    if (coords.length < 2) throw new Error('Valhalla decoded empty polyline');
    const summaryKm = data?.trip?.summary?.length;
    const providerDistanceMeters = summaryKm ? Math.round(summaryKm * 1000) : 0;
    const geometryLengthMeters = Math.round(measurePolylineMeters(coords));
    const distanceMeters =
      coords.length > 4
        ? geometryLengthMeters
        : providerDistanceMeters || geometryLengthMeters;

    return {
      coordinates: coords,
      distanceMeters,
      providerDistanceMeters: providerDistanceMeters || distanceMeters,
      durationSec: Math.round(data?.trip?.summary?.time || 0),
      streetNames,
      maneuverCount,
      provider: 'valhalla-pedestrian',
      attribution: 'Valhalla Pedestrian | © OpenStreetMap contributors',
    };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

/**
 * Tier 2b: BRouter OSM pedestrian/shortest router (reliable OSM GeoJSON waypoints router).
 */
export async function fetchBrouterRoute(
  coordsLngLat = [],
  { timeoutMs = CARDIO_CONFIG.PROVIDER_TIMEOUT_MS, fetchImpl = fetch } = {}
) {
  const lonlats = coordsLngLat.map((c) => `${c[0]},${c[1]}`).join('|');
  const params = new URLSearchParams({
    lonlats,
    profile: 'shortest',
    alternativeidx: '0',
    format: 'geojson',
  });
  const url = `${CARDIO_CONFIG.BROUTER_URL}?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      const err = new Error(`BRouter HTTP ${res.status}`);
      err.httpStatus = res.status;
      if (res.status === 429 && res.headers?.get) {
        const ra = parseInt(res.headers.get('retry-after') || '', 10);
        if (Number.isFinite(ra)) err.retryAfter = ra;
      }
      throw err;
    }

    const data = await res.json();
    const feat = data?.features?.[0];
    const props = feat?.properties || {};
    const hasBrouterSignature =
      props['track-length'] !== undefined || String(props.creator || '').includes('BRouter');
    if (!hasBrouterSignature) {
      throw new Error('Not a BRouter GeoJSON response');
    }

    const rawCoords = feat?.geometry?.coordinates || [];
    const coordinates = rawCoords
      .map((c) => [Number(c[0]), Number(c[1])])
      .filter((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]));
    if (coordinates.length < 2) {
      throw new Error('BRouter returned empty geometry');
    }

    const streetNames = [];
    const messages = Array.isArray(props.messages) ? props.messages : [];
    if (messages.length > 1) {
      const header = messages[0].map((col) => String(col || '').toLowerCase());
      const tagsIdx = header.indexOf('waytags');
      for (let i = 1; i < messages.length; i++) {
        const row = messages[i];
        const wayTags = String((tagsIdx >= 0 ? row[tagsIdx] : row[row.length - 2]) || '');
        if (!wayTags) continue;
        const nameMatch = wayTags.match(/(?:^|\s)name=([^\s].*?)(?=\s+[a-z0-9_:-]+=|$)/i);
        const highwayMatch = wayTags.match(/(?:^|\s)highway=([^\s]+)/i);
        if (nameMatch?.[1]) streetNames.push(nameMatch[1].trim());
        else if (highwayMatch?.[1]) streetNames.push(`osm:${highwayMatch[1].trim()}`);
      }
    }

    const providerDistanceMeters = Math.round(Number(props['track-length']) || 0);
    const geometryLengthMeters = Math.round(measurePolylineMeters(coordinates));
    const distanceMeters =
      coordinates.length > 4
        ? geometryLengthMeters
        : providerDistanceMeters || geometryLengthMeters;

    return {
      coordinates,
      distanceMeters,
      providerDistanceMeters: providerDistanceMeters || distanceMeters,
      durationSec: Math.round(Number(props['total-time']) || 0),
      streetNames,
      maneuverCount: null,
      provider: 'brouter-pedestrian',
      attribution: 'BRouter | © OpenStreetMap contributors',
    };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

/**
 * Multi-sector quality-aware loop solver: calibrates street loop radius and compares compass sectors
 * so loops follow real walkable streets cleanly with low distance error and low backtracking.
 */
export async function solveCalibratedLoopCircuit({
  start,
  targetMeters,
  seed = 1,
  bearingDeg = null,
  direction = 1,
  routeWaypointsFn,
  maxIterations = 4,
  tolerancePercentLimit = CARDIO_CONFIG.LOOP_TOLERANCE_PRIMARY || 5,
  maxSectors = 3,
}) {
  const baseHeading =
    bearingDeg !== null && bearingDeg !== undefined
      ? ((bearingDeg % 360) + 360) % 360
      : (seed * 37) % 360;
  const sectorOffsets = [0, 90, 180, 270, 45, 225];
  const pointsCount = loopPointsCountForTarget(targetMeters);

  let best = null;
  let bestScore = Infinity;
  let sectorsSucceeded = 0;
  let lastLoopError = null;

  for (let sIdx = 0; sIdx < sectorOffsets.length && sectorsSucceeded < maxSectors; sIdx++) {
    const sectorBearing = (baseHeading + sectorOffsets[sIdx]) % 360;
    let radiusMeters = Math.max(80, targetMeters / (2 * Math.PI * 1.42));
    let sectorHadRoute = false;

    for (let iter = 0; iter < maxIterations; iter++) {
      const loopWaypoints = buildLoopWaypoints({
        start,
        radiusMeters,
        pointsCount,
        seed: seed + iter * 7 + sIdx * 11,
        bearingDeg: sectorBearing,
        direction,
      });

      let routed;
      try {
        routed = await routeWaypointsFn(loopWaypoints, radiusMeters, iter);
      } catch (err) {
        lastLoopError = err;
        // Hard API, timeout, or network errors propagate immediately without wasting retries across sectors.
        if (isProviderFatalError(err)) {
          throw err;
        }
        // Retry once on transient roundtrip/400 before advancing sectors
        if (sIdx === 0 && iter === 0) {
          radiusMeters = Math.max(80, radiusMeters * 0.8);
          continue;
        }
        break;
      }

      if (!routed?.coordinates?.length || !routed.distanceMeters) continue;
      sectorHadRoute = true;

      const diff = Math.abs(routed.distanceMeters - targetMeters);
      const pctDiff = (diff / Math.max(1, targetMeters)) * 100;
      const backtrackingRatio =
        routed.coordinates.length > 4 ? computeBacktrackingRatio(routed.coordinates) : 0;
      const score = pctDiff + backtrackingRatio * 45;

      if (score < bestScore) {
        bestScore = score;
        best = {
          ...routed,
          tolerancePercent: Number(pctDiff.toFixed(2)),
          backtrackingRatio,
          iterationsUsed: iter + 1,
          sectorBearing,
        };
      }

      if (pctDiff <= tolerancePercentLimit && backtrackingRatio <= 0.22) {
        return best;
      }

      const scaleFactor = clamp(targetMeters / Math.max(1, routed.distanceMeters), 0.4, 2.5);
      radiusMeters = Math.max(80, radiusMeters * scaleFactor);
    }

    if (sectorHadRoute) {
      sectorsSucceeded += 1;
      if (
        best &&
        best.tolerancePercent <= tolerancePercentLimit * 1.5 &&
        (best.backtrackingRatio ?? 0) <= 0.25
      ) {
        break;
      }
    }
  }

  if (!best && lastLoopError) {
    throw lastLoopError;
  }

  return best;
}

/**
 * Calibrates a pedestrian Out & Back route along real streets and trims the outbound leg to exact
 * targetMeters / 2 so turnaround `T` sits cleanly on the street network with minimal target error.
 */
export async function solveCalibratedOutAndBack({
  start,
  targetMeters,
  destination = null,
  bearing = null,
  seed = 1,
  routeWaypointsFn,
}) {
  const halfTarget = Math.max(50, targetMeters / 2);

  if (destination && destination.lat !== undefined && destination.lng !== undefined) {
    const oneWay = await routeWaypointsFn([
      [Number(start.lng), Number(start.lat)],
      [Number(destination.lng), Number(destination.lat)],
    ]);
    if (!oneWay?.coordinates?.length || oneWay.coordinates.length < 2) return null;
    const rev = [...oneWay.coordinates].reverse().slice(1);
    const fullCoords = [...oneWay.coordinates, ...rev];
    const measuredFull =
      fullCoords.length > 4
        ? Math.round(measurePolylineMeters(fullCoords))
        : Math.round(oneWay.distanceMeters * 2);
    return {
      ...oneWay,
      coordinates: fullCoords,
      distanceMeters: measuredFull,
      providerDistanceMeters: Math.round((oneWay.providerDistanceMeters || oneWay.distanceMeters) * 2),
      turnaroundPoint: oneWay.coordinates[oneWay.coordinates.length - 1],
      turnaroundIndex: oneWay.coordinates.length - 1,
      backtrackingRatio: 0,
    };
  }

  const baseBearing =
    bearing !== null && bearing !== undefined ? ((bearing % 360) + 360) % 360 : (seed * 47) % 360;
  const candidateBearings = [0, 75, 160, 250].map((off) => (baseBearing + off) % 360);

  let bestOneWay = null;
  let bestScore = Infinity;
  let lastOutError = null;

  for (const brg of candidateBearings) {
    let crowMeters = Math.max(80, halfTarget / 1.12);
    let reachedHalf = false;

    for (let attempt = 0; attempt < 3; attempt++) {
      const dest = getDestinationPoint(start, crowMeters, brg);
      let oneWay;
      try {
        oneWay = await routeWaypointsFn([
          [Number(start.lng), Number(start.lat)],
          [Number(dest.lng.toFixed(6)), Number(dest.lat.toFixed(6))],
        ]);
      } catch (err) {
        lastOutError = err;
        if (isProviderFatalError(err)) {
          throw err;
        }
        break;
      }

      if (!oneWay?.coordinates?.length || oneWay.coordinates.length < 2) break;
      const polyLen = measurePolylineMeters(oneWay.coordinates) || oneWay.distanceMeters;
      const shortfall = polyLen < halfTarget ? halfTarget - polyLen : 0;
      const excessPenalty = polyLen > halfTarget * 2.5 ? polyLen * 0.05 : 0;
      const score = shortfall + excessPenalty;

      if (score < bestScore) {
        bestScore = score;
        bestOneWay = oneWay;
      }

      if (polyLen >= halfTarget) {
        bestOneWay = oneWay;
        reachedHalf = true;
        break;
      }

      crowMeters = clamp(crowMeters * (halfTarget / Math.max(50, polyLen)) * 1.18, 100, halfTarget * 1.8);
    }

    if (reachedHalf) break;
  }

  if (!bestOneWay?.coordinates?.length || bestOneWay.coordinates.length < 2) {
    if (lastOutError) throw lastOutError;
    return null;
  }

  const outboundLen = measurePolylineMeters(bestOneWay.coordinates);
  const outboundCoords =
    outboundLen > halfTarget
      ? trimPolylineToDistance(bestOneWay.coordinates, halfTarget).coordinates
      : bestOneWay.coordinates;

  const returnCoords = [...outboundCoords].reverse().slice(1);
  const fullCoords = [...outboundCoords, ...returnCoords];
  const fullDist =
    fullCoords.length > 4
      ? Math.round(measurePolylineMeters(fullCoords))
      : Math.round((bestOneWay.distanceMeters || outboundLen) * 2);

  return {
    ...bestOneWay,
    coordinates: fullCoords,
    distanceMeters: fullDist,
    providerDistanceMeters: fullDist,
    turnaroundPoint: outboundCoords[outboundCoords.length - 1],
    turnaroundIndex: outboundCoords.length - 1,
    backtrackingRatio: 0,
  };
}

/**
 * Executes 3-provider live OSM pedestrian routing chain (OSRM Foot -> Valhalla Pedestrian -> OpenRouteService),
 * falling back to deterministic geodesic routes ONLY when `skipLiveNetwork === true` in offline tests.
 */
export async function routeViaFallbackChain({
  start,
  targetMeters = 3000,
  mode = 'loop',
  waypoints = [],
  destination = null,
  bearing = null,
  direction = 1,
  seed = 1,
  preferences = {},
  fetchImpl = fetch,
  skipLiveNetwork = false,
  customProviders = null,
  allowSyntheticFallback = null,
  loopMaxIterations = 4,
  loopMaxSectors = 3,
} = {}) {
  const startedMs = Date.now();
  const apiKey = env.ORS_API_KEY;
  const hasOrsKey = Boolean(apiKey && apiKey.trim() !== '' && apiKey !== 'your_ors_api_key_here');
  const chainTried = [];

  const avoidFeatures = [];
  if (preferences.avoidSteps !== false) avoidFeatures.push('steps');
  avoidFeatures.push('ferries', 'fords');

  const osrmCaller =
    customProviders?.osrm ||
    ((coords) =>
      fetchOsrmFootRoute(coords, { timeoutMs: CARDIO_CONFIG.PROVIDER_TIMEOUT_MS, fetchImpl }));
  const valhallaCaller =
    customProviders?.valhalla ||
    ((coords) =>
      fetchValhallaPedestrianRoute(coords, {
        timeoutMs: CARDIO_CONFIG.PROVIDER_TIMEOUT_MS,
        fetchImpl,
      }));
  const brouterCaller =
    customProviders?.brouter ||
    ((coords) =>
      fetchBrouterRoute(coords, {
        timeoutMs: CARDIO_CONFIG.PROVIDER_TIMEOUT_MS,
        fetchImpl,
      }));
  const orsCaller =
    customProviders?.ors ||
    (async (coords, extraBody = {}) => {
      const geojson = await callOrsDirections(
        {
          coordinates: coords,
          options: { avoid_features: avoidFeatures, ...extraBody },
        },
        apiKey
      );
      const feat = geojson?.features?.[0];
      if (!feat) throw new Error('ORS empty feature');
      const coordsOut = feat.geometry?.coordinates || [];
      const summaryDist = Math.round(feat.properties?.summary?.distance || 0);
      const geomDist = Math.round(measurePolylineMeters(coordsOut));
      const streetNames = [];
      for (const seg of feat.properties?.segments || []) {
        for (const st of seg.steps || []) {
          if (st.name && st.name !== '-') streetNames.push(st.name);
        }
      }
      return {
        coordinates: coordsOut,
        distanceMeters: coordsOut.length > 4 ? geomDist : summaryDist || geomDist,
        providerDistanceMeters: summaryDist || geomDist,
        streetNames,
        provider: 'ors-foot',
        attribution: 'openrouteservice.org | © OpenStreetMap contributors',
      };
    });

  const buildCustomCoords = () => {
    const raw = [
      [Number(start.lng), Number(start.lat)],
      ...(waypoints || [])
        .filter((w) => w?.lng !== undefined && w?.lat !== undefined)
        .map((w) => [Number(w.lng), Number(w.lat)]),
    ];
    const deduped = [];
    for (const pt of raw) {
      if (
        deduped.length === 0 ||
        haversineDistanceMetersBackend(deduped[deduped.length - 1], pt) >= 5
      ) {
        deduped.push(pt);
      }
    }
    return deduped;
  };

  if (skipLiveNetwork) {
    chainTried.push('cached-circuit');
    const fallbackRoute = generateSyntheticRoute({ start, targetMeters, mode, seed });
    return {
      ...fallbackRoute,
      provider: 'cached-circuit',
      fallbackChainTried: chainTried,
    };
  }

  const hasCustom = Boolean(customProviders && Object.keys(customProviders).length > 0);
  const useCooldown =
    !hasCustom && fetchImpl === fetch && env.ORS_API_KEY !== 'mock_ors_key_for_testing_123';

  const providerMap = {
    osrm: { name: 'osrm-foot', caller: osrmCaller },
    valhalla: { name: 'valhalla-pedestrian', caller: valhallaCaller },
    brouter: { name: 'brouter-pedestrian', caller: brouterCaller },
    ors: { name: 'ors-foot', caller: orsCaller },
  };

  let providerEntries;
  if (hasCustom) {
    providerEntries = Object.keys(customProviders)
      .filter((k) => Boolean(customProviders[k]) && Boolean(providerMap[k]))
      .map((k) => providerMap[k]);
  } else {
    const baseEntries = [
      { name: 'valhalla-pedestrian', enabled: true, caller: valhallaCaller },
      { name: 'brouter-pedestrian', enabled: true, caller: brouterCaller },
      { name: 'osrm-foot', enabled: true, caller: osrmCaller },
      { name: 'ors-foot', enabled: Boolean(hasOrsKey), caller: orsCaller },
    ].filter((p) => p.enabled);

    if (useCooldown) {
      const now = Date.now();
      const healthy = baseEntries.filter((p) => (providerCooldownUntil.get(p.name) || 0) <= now);
      const cooled = baseEntries
        .filter((p) => (providerCooldownUntil.get(p.name) || 0) > now)
        .sort(
          (a, b) =>
            (providerCooldownUntil.get(a.name) || 0) - (providerCooldownUntil.get(b.name) || 0)
        );
      providerEntries = [...healthy, ...cooled];
    } else {
      providerEntries = baseEntries;
    }
  }

  let lastApiError = null;
  let lastRateLimitRetryAfter = null;
  let lastError = null;

  for (const provider of providerEntries) {
    chainTried.push(provider.name);

    try {
      let rawResult = null;
      if (mode === 'loop') {
        rawResult = await solveCalibratedLoopCircuit({
          start,
          targetMeters,
          seed,
          bearingDeg: bearing,
          direction,
          routeWaypointsFn: async (coords) => provider.caller(coords),
          maxIterations: loopMaxIterations,
          maxSectors: loopMaxSectors,
        });
      } else if (mode === 'out-and-back') {
        rawResult = await solveCalibratedOutAndBack({
          start,
          targetMeters,
          destination,
          bearing,
          seed,
          routeWaypointsFn: async (coords) => provider.caller(coords),
        });
      } else {
        const directCoords = buildCustomCoords();
        if (directCoords.length >= 2) {
          rawResult = await provider.caller(directCoords);
        }
      }

      if (rawResult?.coordinates?.length >= 2) {
        if (useCooldown) {
          providerCooldownUntil.delete(provider.name);
        }
        const bbox = computeBbox(rawResult.coordinates);
        const distanceMeters = Math.round(rawResult.distanceMeters);
        const tolerancePercent = Number(
          ((Math.abs(distanceMeters - targetMeters) / Math.max(1, targetMeters)) * 100).toFixed(2)
        );
        const metrics = buildRouteMetrics({
          coordinates: rawResult.coordinates,
          distanceMeters,
          providerDistanceMeters: rawResult.providerDistanceMeters || distanceMeters,
          targetMeters,
          provider: provider.name,
          isSynthetic: false,
          streetNames: rawResult.streetNames || [],
          maneuverCount: rawResult.maneuverCount ?? null,
          backtrackingRatio: rawResult.backtrackingRatio ?? null,
          latencyMs: Date.now() - startedMs,
        });

        return {
          routeId: `route_${provider.name}_${Date.now()}_${seed}`,
          mode,
          seed,
          provider: provider.name,
          fallbackChainTried: chainTried,
          distanceMeters,
          distanceKm: Number((distanceMeters / 1000).toFixed(2)),
          targetMeters,
          tolerancePercent,
          estimatedDurationSec: Math.round(
            (distanceMeters / 1000) * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM
          ),
          geometry: {
            type: 'LineString',
            coordinates: rawResult.coordinates,
          },
          distanceMarkers: computeCumulativeDistanceMarkers(rawResult.coordinates, 1000),
          turnaroundPoint: rawResult.turnaroundPoint || null,
          turnaroundIndex: rawResult.turnaroundIndex ?? null,
          bbox,
          attribution: rawResult.attribution,
          isSynthetic: false,
          metrics,
        };
      }
    } catch (err) {
      lastError = err;
      if (useCooldown && shouldCooldownProvider(err)) {
        providerCooldownUntil.set(provider.name, Date.now() + PROVIDER_COOLDOWN_MS);
      }
      if (err instanceof ApiError || err?.statusCode) {
        lastApiError = err;
      }
      if (err?.httpStatus === 429 || err?.statusCode === 429) {
        lastRateLimitRetryAfter = err.retryAfter || 30;
      }
    }
  }

  if (lastApiError) {
    throw lastApiError;
  }
  if (lastRateLimitRetryAfter !== null) {
    const rateErr = new ApiError(
      429,
      'Public pedestrian routing servers are temporarily rate-limited. Wait a moment or continue in Free Run mode.'
    );
    rateErr.retryAfter = lastRateLimitRetryAfter;
    throw rateErr;
  }

  const useSyntheticFallback =
    allowSyntheticFallback === true || (hasCustom && allowSyntheticFallback !== false);
  if (useSyntheticFallback) {
    chainTried.push('cached-circuit');
    const fallbackRoute = generateSyntheticRoute({ start, targetMeters, mode, seed });
    return {
      ...fallbackRoute,
      provider: 'cached-circuit',
      fallbackChainTried: chainTried,
    };
  }

  throw new ApiError(
    503,
    `Walkable routing services (${chainTried.join(', ') || 'OSM'}) are temporarily unreachable${
      lastError?.message ? `: ${lastError.message}` : ''
    }. Switch to Free Run mode or retry shortly.`
  );
}

/**
 * Main Route Generation Service.
 */
export const generateCardioRoute = async ({
  start,
  targetMeters = 3000,
  mode = 'loop',
  preferences = {},
  seed = Math.floor(Math.random() * 1000),
  waypoints = [],
  destination = null,
  bearing = null,
  fetchImpl = fetch,
  customProviders = null,
  includeAlternatives = true,
}) => {
  pruneCache();

  const cacheKey = `${start.lat.toFixed(4)}_${start.lng.toFixed(4)}_${targetMeters}_${mode}_${seed}_${Boolean(
    preferences.avoidSteps
  )}_${Boolean(preferences.green)}_${bearing ?? ''}_${(waypoints || []).length}`;

  if (!customProviders && routeCache.has(cacheKey)) {
    const cached = routeCache.get(cacheKey);
    if (cached.expiresAt > Date.now()) {
      return {
        ...cached.data,
        fromCache: true,
        fallbackChainTried: ['cache'],
      };
    }
  }

  const hasOrsKey = Boolean(
    env.ORS_API_KEY &&
      env.ORS_API_KEY.trim() !== '' &&
      env.ORS_API_KEY !== 'your_ors_api_key_here'
  );
  const skipLiveNetwork = env.NODE_ENV === 'test' && !customProviders && !hasOrsKey;

  const primary = await routeViaFallbackChain({
    start,
    targetMeters,
    mode,
    waypoints,
    destination,
    bearing,
    direction: 1,
    seed,
    preferences,
    fetchImpl,
    skipLiveNetwork,
    customProviders,
  });

  if (mode === 'loop' && includeAlternatives && !primary.alternatives) {
    if (skipLiveNetwork || primary.isSynthetic) {
      primary.alternatives = generateSyntheticAlternatives({
        start,
        targetMeters,
        mode,
        baseSeed: seed,
      });
      primary.selectedAlternativeIndex = 0;
    } else {
      const baseHeading =
        bearing !== null && bearing !== undefined ? bearing : (seed * 37) % 360;
      const altSpecs = [
        { label: 'Loop B', bearing: (baseHeading + 120) % 360, direction: -1, seed: (seed + 19) % 10000 },
        { label: 'Loop C', bearing: (baseHeading + 240) % 360, direction: 1, seed: (seed + 41) % 10000 },
      ];
      const settled = await Promise.allSettled(
        altSpecs.map((spec) =>
          routeViaFallbackChain({
            start,
            targetMeters,
            mode: 'loop',
            preferences,
            bearing: spec.bearing,
            direction: spec.direction,
            seed: spec.seed,
            fetchImpl,
            skipLiveNetwork: false,
            customProviders,
            loopMaxIterations: 3,
            loopMaxSectors: 1,
          })
        )
      );

      const toAltEntry = (route, idx, label) => ({
        id: `alt_${idx}_${route.seed}`,
        label,
        seed: route.seed,
        distanceMeters: route.distanceMeters,
        distanceKm: route.distanceKm,
        estimatedDurationSec: route.estimatedDurationSec,
        geometry: route.geometry,
        bbox: route.bbox,
        tolerancePercent: route.tolerancePercent,
        provider: route.provider,
        metrics: route.metrics,
      });

      const realAlts = [toAltEntry(primary, 0, 'Loop A')];
      settled.forEach((res, idx) => {
        if (res.status === 'fulfilled' && res.value?.geometry?.coordinates?.length >= 2) {
          realAlts.push(toAltEntry(res.value, idx + 1, altSpecs[idx].label));
        }
      });
      primary.alternatives = realAlts;
      primary.selectedAlternativeIndex = 0;
    }
  }

  routeCache.set(cacheKey, {
    data: primary,
    expiresAt: Date.now() + CARDIO_CONFIG.CACHE_TTL_MS,
  });

  return primary;
};

const snapPointOsrm = async (coord, radius, fetchImpl) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetchImpl(
      `${CARDIO_CONFIG.OSRM_NEAREST_URL}/${coord[0]},${coord[1]}?number=1`,
      { method: 'GET', signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const wp = data?.waypoints?.[0];
    if (
      Array.isArray(wp?.location) &&
      wp.location.length >= 2 &&
      (wp.distance === undefined || wp.distance <= radius)
    ) {
      return [Number(wp.location[0].toFixed(6)), Number(wp.location[1].toFixed(6))];
    }
    return null;
  } catch {
    clearTimeout(timer);
    return null;
  }
};

/**
 * Snap coordinates to nearest walkable street using Valhalla Locate (batch) -> OSRM Foot Nearest -> ORS Snap.
 */
export const snapCoordinatesToRoads = async ({
  coordinates = [],
  radius = 350,
  fetchImpl = fetch,
}) => {
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    return { snappedCoordinates: [], snappedCount: 0, originalCount: 0 };
  }

  const inputCoords = coordinates.slice(0, 50);
  const apiKey = env.ORS_API_KEY;
  const hasOrsKey = Boolean(apiKey && apiKey.trim() !== '' && apiKey !== 'your_ors_api_key_here');

  if (env.NODE_ENV === 'test' && !hasOrsKey) {
    return {
      snappedCoordinates: inputCoords,
      snappedCount: inputCoords.length,
      originalCount: inputCoords.length,
      provider: 'test-synthetic',
      isSynthetic: true,
    };
  }

  const useSnapCooldown =
    fetchImpl === fetch && env.ORS_API_KEY !== 'mock_ors_key_for_testing_123';

  // Tier 1: Valhalla Locate (single batch POST request for up to 50 points)
  if (!useSnapCooldown || (providerCooldownUntil.get('valhalla-pedestrian') || 0) <= Date.now()) {
    const vController = new AbortController();
    const vTimer = setTimeout(() => vController.abort(), CARDIO_CONFIG.PROVIDER_TIMEOUT_MS);
    try {
      const res = await fetchImpl(CARDIO_CONFIG.VALHALLA_LOCATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locations: inputCoords.map(([lon, lat]) => ({ lon, lat })),
          costing: 'pedestrian',
        }),
        signal: vController.signal,
      });
      clearTimeout(vTimer);
      if (res.ok) {
        const locateData = await res.json();
        if (Array.isArray(locateData)) {
          const vSnapped = [];
          let vCount = 0;
          locateData.forEach((item, idx) => {
            const edge = item?.edges?.[0];
            const snapLat = edge?.correlated_lat;
            const snapLon = edge?.correlated_lon;
            if (Number.isFinite(snapLat) && Number.isFinite(snapLon)) {
              const pt = [Number(snapLon.toFixed(6)), Number(snapLat.toFixed(6))];
              if (haversineDistanceMetersBackend(pt, inputCoords[idx]) <= radius) {
                vSnapped.push(pt);
                vCount += 1;
                return;
              }
            }
            vSnapped.push(inputCoords[idx]);
          });
          if (vCount > 0) {
            if (useSnapCooldown) providerCooldownUntil.delete('valhalla-pedestrian');
            return {
              snappedCoordinates: vSnapped,
              snappedCount: vCount,
              originalCount: inputCoords.length,
              provider: 'valhalla-locate',
            };
          }
        }
      } else if (useSnapCooldown && (res.status === 429 || res.status >= 500)) {
        providerCooldownUntil.set('valhalla-pedestrian', Date.now() + PROVIDER_COOLDOWN_MS);
      }
    } catch (err) {
      clearTimeout(vTimer);
      if (useSnapCooldown && shouldCooldownProvider(err)) {
        providerCooldownUntil.set('valhalla-pedestrian', Date.now() + PROVIDER_COOLDOWN_MS);
      }
    }
  }

  // Tier 2: OSRM Foot Nearest batched at concurrency 5 (skip when osrm-foot is in cooldown)
  if (!useSnapCooldown || (providerCooldownUntil.get('osrm-foot') || 0) <= Date.now()) {
    const snapped = new Array(inputCoords.length);
    let snappedCount = 0;
    const batchSize = 5;
    for (let i = 0; i < inputCoords.length; i += batchSize) {
      const batch = inputCoords.slice(i, i + batchSize);
      const settled = await Promise.all(batch.map((pt) => snapPointOsrm(pt, radius, fetchImpl)));
      settled.forEach((resPt, offset) => {
        if (resPt) {
          snapped[i + offset] = resPt;
          snappedCount += 1;
        } else {
          snapped[i + offset] = inputCoords[i + offset];
        }
      });
      // Abort early if first batch got zero snaps so we don't stall on a down server
      if (i === 0 && snappedCount === 0) break;
    }

    if (snappedCount > 0) {
      if (useSnapCooldown) providerCooldownUntil.delete('osrm-foot');
      return {
        snappedCoordinates: snapped,
        snappedCount,
        originalCount: inputCoords.length,
        provider: 'osrm-nearest',
      };
    }
  }

  // Tier 3: ORS Snap (when configured)
  if (hasOrsKey) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CARDIO_CONFIG.ORS_TIMEOUT_MS);
    try {
      const res = await fetchImpl(CARDIO_CONFIG.ORS_SNAP_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: apiKey,
        },
        body: JSON.stringify({
          locations: inputCoords,
          radius,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        const geojson = await res.json();
        if (geojson.features && Array.isArray(geojson.features)) {
          const orsSnapped = [];
          let orsCount = 0;
          for (let i = 0; i < inputCoords.length; i++) {
            const feat = geojson.features[i];
            if (feat?.geometry && Array.isArray(feat.geometry.coordinates)) {
              orsSnapped.push(feat.geometry.coordinates);
              orsCount += 1;
            } else {
              orsSnapped.push(inputCoords[i]);
            }
          }
          return {
            snappedCoordinates: orsSnapped,
            snappedCount: orsCount,
            originalCount: inputCoords.length,
            provider: 'ors-snap',
          };
        }
      }
    } catch {
      clearTimeout(timeoutId);
    }
  }

  return {
    snappedCoordinates: inputCoords,
    snappedCount: 0,
    originalCount: inputCoords.length,
    fallback: true,
  };
};

/**
 * Progressive enhancement: Get elevation profile for a route.
 */
export const getRouteElevation = async ({ coordinates = [] }) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return { available: false, elevationGainMeters: 0, profile: [] };
  }

  const step = Math.max(1, Math.floor(coordinates.length / 100));
  const sampleCoords = [];
  for (let i = 0; i < coordinates.length; i += step) {
    sampleCoords.push(coordinates[i]);
  }
  if (sampleCoords[sampleCoords.length - 1] !== coordinates[coordinates.length - 1]) {
    sampleCoords.push(coordinates[coordinates.length - 1]);
  }

  const apiKey = env.ORS_API_KEY;
  const isKeyMissingOrPlaceholder =
    !apiKey || apiKey.trim() === '' || apiKey === 'your_ors_api_key_here';

  if (isKeyMissingOrPlaceholder || env.NODE_ENV === 'test') {
    const profile = sampleCoords.map((c, i) => Math.round(10 + 4 * Math.sin(i / 5)));
    let gain = 0;
    for (let i = 1; i < profile.length; i++) {
      if (profile[i] > profile[i - 1]) gain += profile[i] - profile[i - 1];
    }
    return {
      available: true,
      elevationGainMeters: gain,
      profile,
      isSynthetic: true,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${CARDIO_CONFIG.OPEN_ELEVATION_URL}/line`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: apiKey,
      },
      body: JSON.stringify({
        format_in: 'geojson',
        geometry: {
          type: 'LineString',
          coordinates: sampleCoords,
        },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      return { available: false, elevationGainMeters: 0, profile: [] };
    }

    const data = await res.json();
    const eleCoords = data.geometry?.coordinates || [];
    const profile = eleCoords.map((c) => (c[2] !== undefined ? Math.round(c[2]) : 0));

    let elevationGainMeters = 0;
    for (let i = 1; i < profile.length; i++) {
      if (profile[i] > profile[i - 1]) {
        elevationGainMeters += profile[i] - profile[i - 1];
      }
    }

    return {
      available: true,
      elevationGainMeters,
      profile,
    };
  } catch {
    clearTimeout(timeoutId);
    return { available: false, elevationGainMeters: 0, profile: [] };
  }
};

const formatSavedRouteDoc = (doc) => {
  const coords = doc.geometry?.coordinates || [];
  const distanceMeters = Math.round(doc.distanceMeters || measurePolylineMeters(coords));
  return {
    _id: doc._id?.toString(),
    id: doc._id?.toString(),
    routeId: doc._id?.toString(),
    name: doc.name,
    mode: doc.mode || 'loop',
    distanceMeters,
    distanceKm: Number((distanceMeters / 1000).toFixed(2)),
    estimatedDurationSec: Math.round(
      (distanceMeters / 1000) * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM
    ),
    geometry: {
      type: 'LineString',
      coordinates: coords,
    },
    start: doc.start,
    bbox: doc.bbox?.length === 4 ? doc.bbox : computeBbox(coords),
    seed: doc.seed || 0,
    provider: doc.provider || 'saved-route',
    attribution: doc.attribution || 'Saved Road Work Route | © OpenStreetMap contributors',
    turnaroundPoint: doc.turnaroundPoint || null,
    turnaroundIndex: doc.turnaroundIndex ?? null,
    metrics: doc.metrics || null,
    savedAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
};

/**
 * Persists a generated or adequately long Free Run track as a reusable CardioRoute.
 */
export const saveUserCardioRoute = async ({ userId, payload }) => {
  const rawCoords = (payload.geometry?.coordinates || [])
    .map(toCoordPair)
    .filter(Boolean);

  if (rawCoords.length < 2) {
    throw ApiError.badRequest('Route geometry must contain at least 2 valid [lng, lat] points.');
  }

  const mode = payload.mode || 'loop';
  const rawMeasuredMeters = Math.round(measurePolylineMeters(rawCoords));

  if (mode === 'free') {
    if (
      rawCoords.length < CARDIO_CONFIG.FREE_RUN_MIN_SAVE_POINTS ||
      rawMeasuredMeters < CARDIO_CONFIG.FREE_RUN_MIN_SAVE_METERS
    ) {
      throw ApiError.badRequest(
        `Free Run track must cover at least ${CARDIO_CONFIG.FREE_RUN_MIN_SAVE_METERS}m across ${CARDIO_CONFIG.FREE_RUN_MIN_SAVE_POINTS}+ GPS fixes before saving as a route.`
      );
    }
  }

  const cleanCoords =
    rawCoords.length > 400 ? simplifyCoordinatesRdp(rawCoords, 4) : rawCoords;
  const distanceMeters = Math.round(measurePolylineMeters(cleanCoords) || rawMeasuredMeters);
  const startCoord = cleanCoords[0];
  const bbox = computeBbox(cleanCoords);
  const metrics =
    payload.metrics ||
    buildRouteMetrics({
      coordinates: cleanCoords,
      distanceMeters,
      providerDistanceMeters: distanceMeters,
      targetMeters: distanceMeters,
      provider: payload.provider || (mode === 'free' ? 'free-run-gps' : 'saved-route'),
      isSynthetic: false,
    });

  const created = await CardioRoute.create({
    user: userId,
    name: String(payload.name || '').trim() || `${(distanceMeters / 1000).toFixed(2)} km ${mode} Route`,
    distanceMeters,
    geometry: {
      type: 'LineString',
      coordinates: cleanCoords,
    },
    start: payload.start || { lat: startCoord[1], lng: startCoord[0] },
    mode,
    seed: Number(payload.seed) || 0,
    bbox,
    provider: payload.provider || (mode === 'free' ? 'free-run-gps' : 'saved-route'),
    attribution:
      payload.attribution ||
      (mode === 'free'
        ? 'Saved Free Run GPS Track | © OpenStreetMap contributors'
        : 'Saved Road Work Route | © OpenStreetMap contributors'),
    turnaroundPoint: payload.turnaroundPoint || null,
    turnaroundIndex: payload.turnaroundIndex ?? null,
    metrics,
  });

  return formatSavedRouteDoc(created);
};

export const getUserSavedCardioRoutes = async (userId) => {
  const docs = await CardioRoute.find({ user: userId }).sort({ createdAt: -1 }).lean();
  return docs.map(formatSavedRouteDoc);
};

export const deleteUserSavedCardioRoute = async (userId, routeId) => {
  const deleted = await CardioRoute.findOneAndDelete({ _id: routeId, user: userId });
  if (!deleted) {
    throw ApiError.notFound('Saved cardio route not found or not authorized to delete.');
  }
  return { deleted: true, routeId };
};

export default {
  generateCardioRoute,
  generateSyntheticRoute,
  generateSyntheticAlternatives,
  getDestinationPoint,
  snapCoordinatesToRoads,
  getRouteElevation,
  routeViaFallbackChain,
  solveCalibratedLoopCircuit,
  solveCalibratedOutAndBack,
  buildLoopWaypoints,
  computeBearingDeg,
  trimPolylineToDistance,
  computeBacktrackingRatio,
  computeTurnsMetrics,
  simplifyCoordinatesRdp,
  computeCumulativeDistanceMarkers,
  decodePolyline,
  saveUserCardioRoute,
  getUserSavedCardioRoutes,
  deleteUserSavedCardioRoute,
  fetchBrouterRoute,
  isProviderFatalError,
  resetProviderHealthState,
};
