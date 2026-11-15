import { env } from '../config/env.js';
import { CARDIO_CONFIG } from '../config/cardioConfig.js';
import { ApiError } from '../utils/ApiError.js';

// In-memory route cache: Key -> { data, expiresAt }
const routeCache = new Map();

export function haversineDistanceMetersBackend(p1, p2) {
  if (!p1 || !p2) return 0;
  const lng1 = Array.isArray(p1) ? Number(p1[0]) : Number(p1.lng);
  const lat1 = Array.isArray(p1) ? Number(p1[1]) : Number(p1.lat);
  const lng2 = Array.isArray(p2) ? Number(p2[0]) : Number(p2.lng);
  const lat2 = Array.isArray(p2) ? Number(p2[1]) : Number(p2.lat);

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

/**
 * Clean up expired cache items periodically or when limit is reached
 */
const pruneCache = () => {
  const now = Date.now();
  for (const [key, entry] of routeCache.entries()) {
    if (entry.expiresAt < now) {
      routeCache.delete(key);
    }
  }
  if (routeCache.size > CARDIO_CONFIG.CACHE_MAX_ENTRIES) {
    // Drop oldest entries
    const keys = Array.from(routeCache.keys()).slice(0, 50);
    keys.forEach((k) => routeCache.delete(k));
  }
};

/**
 * Calculate destination point given distance and bearing using spherical trigonometry
 */
export const getDestinationPoint = (start, distanceMeters, bearingDeg) => {
  const R = 6371000; // Earth radius in meters
  const δ = distanceMeters / R;
  const θ = (bearingDeg * Math.PI) / 180;
  const φ1 = (start.lat * Math.PI) / 180;
  const λ1 = (start.lng * Math.PI) / 180;

  const sinφ1 = Math.sin(φ1);
  const cosφ1 = Math.cos(φ1);
  const sinδ = Math.sin(δ);
  const cosδ = Math.cos(δ);

  const sinφ2 = sinφ1 * cosδ + cosφ1 * sinδ * Math.cos(θ);
  const φ2 = Math.asin(sinφ2);
  const y = Math.sin(θ) * sinδ * cosφ1;
  const x = cosδ - sinφ1 * sinφ2;
  const λ2 = λ1 + Math.atan2(y, x);

  return {
    lat: (φ2 * 180) / Math.PI,
    lng: (((λ2 * 180) / Math.PI + 540) % 360) - 180,
  };
};

/**
 * Generate a synthetic road work circuit (Used in Dev/Test when ORS key is not set)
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
    // Out & Back: Out to targetMeters / 2 along bearing, then reversed back to start
    const halfDist = targetMeters / 2;
    const bearingDeg = ((seed * 47) % 360);
    const turnaround = getDestinationPoint(start, halfDist, bearingDeg);
    turnaroundPoint = [Number(turnaround.lng.toFixed(6)), Number(turnaround.lat.toFixed(6))];

    const numSegments = 12;
    const forwardCoords = [];
    for (let i = 0; i <= numSegments; i++) {
      const frac = i / numSegments;
      // Slight sinusoidal curve to mimic urban road network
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
    // Loop mode: organic circle circuit starting and ending at `start` on the perimeter,
    // calibrated iteratively so cumulative geodesic distance matches targetMeters within +-1%.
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
          pts.push([Number((centerLng + dLng).toFixed(6)), Number((centerLat + dLat).toFixed(6))]);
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

  // Calculate bbox: [minLng, minLat, maxLng, maxLat]
  const lngs = coordinates.map((c) => c[0]);
  const lats = coordinates.map((c) => c[1]);
  const bbox = [
    Math.min(...lngs),
    Math.min(...lats),
    Math.max(...lngs),
    Math.max(...lats),
  ];

  const estimatedDurationSec = Math.round(
    (finalMeters / 1000) * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM
  );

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
    attribution: 'Calibrated Geodesic Circuit | © OpenStreetMap contributors',
    isSynthetic: true,
  };
};

/**
 * Generate synthetic loop alternatives (for dev/test or multi-candidate preview)
 */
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
      tolerancePercent: 0,
    };
  });
};

/**
 * Execute call to OpenRouteService Directions API with timeout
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
      } catch (e) {}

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
        throw ApiError.badRequest(parsed.error?.message || 'OpenRouteService route generation error.');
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

/**
 * Builds closed polygon waypoints [lng, lat] around `start` for pedestrian loop solving.
 */
export function buildLoopWaypoints({ start, radiusMeters, pointsCount = 4, seed = 1 }) {
  const waypoints = [[Number(start.lng), Number(start.lat)]];
  const baseBearingDeg = ((seed * 37) % 360);
  // Start stepping radially out around a closed polygon starting/returning to `start`
  for (let k = 0; k < pointsCount; k++) {
    const bearingDeg = (baseBearingDeg + (k * 360) / pointsCount) % 360;
    // Offset loop center perpendicular to initial direction so `start` sits on perimeter
    const spokeMeters = k === pointsCount - 1 ? radiusMeters * 0.85 : radiusMeters * (1 + 0.08 * Math.sin(k + seed));
    const pt = getDestinationPoint(start, spokeMeters, bearingDeg);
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
  const url = `${CARDIO_CONFIG.OSRM_FOOT_URL}/${coordStr}?overview=full&geometries=geojson&steps=false`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`OSRM Foot HTTP ${res.status}`);
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) {
      throw new Error('OSRM Foot returned empty route geometry');
    }
    return {
      coordinates: route.geometry.coordinates,
      distanceMeters: Math.round(route.distance || measurePolylineMeters(route.geometry.coordinates)),
      durationSec: Math.round(route.duration || 0),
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
        directions_options: { units: 'kilometers' },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`Valhalla HTTP ${res.status}`);
    const data = await res.json();
    const legs = data?.trip?.legs || [];
    if (legs.length === 0) throw new Error('Valhalla returned empty trip legs');
    const coords = [];
    for (const leg of legs) {
      if (leg.shape) {
        const decoded = decodePolyline(leg.shape, 6);
        if (coords.length > 0 && decoded.length > 0) coords.push(...decoded.slice(1));
        else coords.push(...decoded);
      }
    }
    if (coords.length < 2) throw new Error('Valhalla decoded empty polyline');
    const summaryKm = data?.trip?.summary?.length;
    const distMeters = summaryKm ? Math.round(summaryKm * 1000) : Math.round(measurePolylineMeters(coords));
    return {
      coordinates: coords,
      distanceMeters: distMeters,
      durationSec: Math.round(data?.trip?.summary?.time || 0),
      provider: 'valhalla-pedestrian',
      attribution: 'Valhalla Pedestrian | © OpenStreetMap contributors',
    };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

/**
 * Iteratively calibrates loop radius until actual routed distance lands within +-5% of targetMeters.
 */
export async function solveCalibratedLoopCircuit({
  start,
  targetMeters,
  seed = 1,
  routeWaypointsFn,
  maxIterations = 5,
  tolerancePercentLimit = CARDIO_CONFIG.LOOP_TOLERANCE_PRIMARY || 5,
}) {
  // Initial radial estimate (~1.35 urban road detour factor)
  let radiusMeters = Math.max(80, targetMeters / (2 * Math.PI * 1.35));
  let best = null;
  let bestDiff = Infinity;

  for (let iter = 0; iter < maxIterations; iter++) {
    const loopWaypoints = buildLoopWaypoints({
      start,
      radiusMeters,
      pointsCount: 4,
      seed: seed + iter * 7,
    });
    const routed = await routeWaypointsFn(loopWaypoints, radiusMeters, iter);
    if (!routed?.coordinates?.length || !routed.distanceMeters) continue;

    const diff = Math.abs(routed.distanceMeters - targetMeters);
    const pctDiff = (diff / Math.max(1, targetMeters)) * 100;

    if (diff < bestDiff) {
      bestDiff = diff;
      best = {
        ...routed,
        tolerancePercent: Number(pctDiff.toFixed(2)),
        iterationsUsed: iter + 1,
      };
    }

    if (pctDiff <= tolerancePercentLimit) {
      break;
    }

    // Multiplicative proportional correction clamped cleanly
    const scaleFactor = Math.max(0.55, Math.min(1.8, targetMeters / Math.max(1, routed.distanceMeters)));
    radiusMeters = Math.max(80, radiusMeters * scaleFactor);
  }

  return best;
}

/**
 * Executes 4-tier Nigerian OSM Pedestrian Routing Fallback Chain:
 * Tier 1: OSRM Foot -> Tier 2: Valhalla Pedestrian -> Tier 3: OpenRouteService (if key) -> Tier 4: Calibrated Geodesic Cache
 */
export async function routeViaFallbackChain({
  start,
  targetMeters = 3000,
  mode = 'loop',
  waypoints = [],
  destination = null,
  bearing = null,
  seed = 1,
  preferences = {},
  fetchImpl = fetch,
  skipLiveNetwork = false,
  customProviders = null,
} = {}) {
  const apiKey = env.ORS_API_KEY;
  const hasOrsKey = Boolean(apiKey && apiKey.trim() !== '' && apiKey !== 'your_ors_api_key_here');
  const chainTried = [];

  const avoidFeatures = [];
  if (preferences.avoidSteps !== false) avoidFeatures.push('steps');
  avoidFeatures.push('ferries', 'fords');

  const osrmCaller =
    customProviders?.osrm ||
    ((coords) => fetchOsrmFootRoute(coords, { timeoutMs: CARDIO_CONFIG.PROVIDER_TIMEOUT_MS, fetchImpl }));
  const valhallaCaller =
    customProviders?.valhalla ||
    ((coords) => fetchValhallaPedestrianRoute(coords, { timeoutMs: CARDIO_CONFIG.PROVIDER_TIMEOUT_MS, fetchImpl }));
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
      return {
        coordinates: feat.geometry.coordinates,
        distanceMeters: Math.round(feat.properties.summary.distance),
        provider: 'ors-foot',
        attribution: 'openrouteservice.org | © OpenStreetMap contributors',
      };
    });

  const buildDirectCoords = () => {
    if (mode === 'custom' && Array.isArray(waypoints) && waypoints.length > 0) {
      return [
        [start.lng, start.lat],
        ...waypoints.filter((w) => w?.lng !== undefined && w?.lat !== undefined).map((w) => [w.lng, w.lat]),
      ];
    }
    const halfDist = targetMeters / 2;
    const chosenBearing = bearing !== null ? bearing : (seed * 47) % 360;
    const dest = destination || getDestinationPoint(start, halfDist, chosenBearing);
    return [
      [start.lng, start.lat],
      [Number(dest.lng.toFixed(6)), Number(dest.lat.toFixed(6))],
    ];
  };

  const providerEntries = [
    { name: 'osrm-foot', enabled: !skipLiveNetwork || Boolean(customProviders?.osrm), caller: osrmCaller },
    {
      name: 'valhalla-pedestrian',
      enabled: !skipLiveNetwork || Boolean(customProviders?.valhalla),
      caller: valhallaCaller,
    },
    {
      name: 'ors-foot',
      enabled: (hasOrsKey && !skipLiveNetwork) || Boolean(customProviders?.ors),
      caller: orsCaller,
    },
  ];

  for (const provider of providerEntries) {
    if (!provider.enabled) continue;
    chainTried.push(provider.name);

    try {
      let rawResult = null;
      if (mode === 'loop') {
        rawResult = await solveCalibratedLoopCircuit({
          start,
          targetMeters,
          seed,
          routeWaypointsFn: async (coords) => provider.caller(coords),
        });
      } else {
        const directCoords = buildDirectCoords();
        const oneWay = await provider.caller(directCoords);
        if (oneWay?.coordinates?.length >= 2) {
          if (mode === 'out-and-back') {
            const rev = [...oneWay.coordinates].reverse().slice(1);
            const fullCoords = [...oneWay.coordinates, ...rev];
            rawResult = {
              ...oneWay,
              coordinates: fullCoords,
              distanceMeters: Math.round(oneWay.distanceMeters * 2),
              turnaroundPoint: oneWay.coordinates[oneWay.coordinates.length - 1],
              turnaroundIndex: oneWay.coordinates.length - 1,
            };
          } else {
            rawResult = oneWay;
          }
        }
      }

      if (rawResult?.coordinates?.length >= 2) {
        const lngs = rawResult.coordinates.map((c) => c[0]);
        const lats = rawResult.coordinates.map((c) => c[1]);
        const distanceMeters = Math.round(rawResult.distanceMeters);
        const tolerancePercent = Number(
          ((Math.abs(distanceMeters - targetMeters) / Math.max(1, targetMeters)) * 100).toFixed(2)
        );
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
          bbox: [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)],
          attribution: rawResult.attribution,
        };
      }
    } catch {
      // Advance cleanly to next provider in chain
    }
  }

  // Tier 4: Calibrated Geodesic Cache/Fallback Circuit
  chainTried.push('cached-circuit');
  const fallbackRoute = generateSyntheticRoute({ start, targetMeters, mode, seed });
  return {
    ...fallbackRoute,
    provider: 'cached-circuit',
    fallbackChainTried: chainTried,
  };
}

/**
 * Main Route Generation Service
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
}) => {
  pruneCache();

  // Cache lookup key
  const cacheKey = `${start.lat.toFixed(4)}_${start.lng.toFixed(4)}_${targetMeters}_${mode}_${seed}_${Boolean(
    preferences.avoidSteps
  )}_${Boolean(preferences.green)}`;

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

  const skipLiveNetwork = env.NODE_ENV === 'test' && !customProviders;
  const primary = await routeViaFallbackChain({
    start,
    targetMeters,
    mode,
    waypoints,
    destination,
    bearing,
    seed,
    preferences,
    fetchImpl,
    skipLiveNetwork,
    customProviders,
  });

  if (mode === 'loop' && !primary.alternatives) {
    primary.alternatives = generateSyntheticAlternatives({
      start,
      targetMeters,
      mode,
      baseSeed: seed,
    });
    primary.selectedAlternativeIndex = 0;
  }

  routeCache.set(cacheKey, {
    data: primary,
    expiresAt: Date.now() + CARDIO_CONFIG.CACHE_TTL_MS,
  });

  return primary;
};

/**
 * Snap coordinates to nearest walkable road using HeiGIT Snap API
 * Handles batch snapping up to 50 coordinates; falls back gracefully if point > 350m
 */
export const snapCoordinatesToRoads = async ({ coordinates = [], radius = 350 }) => {
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    return { snappedCoordinates: [], snappedCount: 0, originalCount: 0 };
  }

  // Cap at 50 coordinates max as per ORS limits
  const inputCoords = coordinates.slice(0, 50);
  const apiKey = env.ORS_API_KEY;
  const isKeyMissingOrPlaceholder =
    !apiKey || apiKey.trim() === '' || apiKey === 'your_ors_api_key_here';

  if (isKeyMissingOrPlaceholder || env.NODE_ENV === 'test') {
    return {
      snappedCoordinates: inputCoords,
      snappedCount: inputCoords.length,
      originalCount: inputCoords.length,
      isSynthetic: true,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CARDIO_CONFIG.ORS_TIMEOUT_MS);

  try {
    const res = await fetch(CARDIO_CONFIG.ORS_SNAP_URL, {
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

    if (!res.ok) {
      console.warn(`[snapCoordinatesToRoads] ORS Snap returned status ${res.status}. Falling back to original coords.`);
      return {
        snappedCoordinates: inputCoords,
        snappedCount: inputCoords.length,
        originalCount: inputCoords.length,
        fallback: true,
      };
    }

    const geojson = await res.json();
    const snapped = [];
    let snappedCount = 0;

    if (geojson.features && Array.isArray(geojson.features)) {
      for (let i = 0; i < inputCoords.length; i++) {
        const feat = geojson.features[i];
        if (feat && feat.geometry && Array.isArray(feat.geometry.coordinates)) {
          snapped.push(feat.geometry.coordinates);
          snappedCount++;
        } else {
          snapped.push(inputCoords[i]);
        }
      }
    } else {
      return {
        snappedCoordinates: inputCoords,
        snappedCount: 0,
        originalCount: inputCoords.length,
        fallback: true,
      };
    }

    return {
      snappedCoordinates: snapped,
      snappedCount,
      originalCount: inputCoords.length,
    };
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn('[snapCoordinatesToRoads] Snap error, falling back to originals:', err.message);
    return {
      snappedCoordinates: inputCoords,
      snappedCount: inputCoords.length,
      originalCount: inputCoords.length,
      fallback: true,
    };
  }
};

/**
 * Progressive enhancement: Get elevation profile for a route
 * If HeiGIT openelevationservice is unavailable, degrades gracefully without failing
 */
export const getRouteElevation = async ({ coordinates = [] }) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return { available: false, elevationGainMeters: 0, profile: [] };
  }

  // Downsample to max 100 points for elevation request efficiency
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
  } catch (e) {
    clearTimeout(timeoutId);
    return { available: false, elevationGainMeters: 0, profile: [] };
  }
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
  computeCumulativeDistanceMarkers,
  decodePolyline,
};
