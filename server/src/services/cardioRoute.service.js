import { env } from '../config/env.js';
import { CARDIO_CONFIG } from '../config/cardioConfig.js';
import { ApiError } from '../utils/ApiError.js';

// In-memory route cache: Key -> { data, expiresAt }
const routeCache = new Map();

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
    // Loop mode: organic circle circuit starting and ending at start point
    const radius = targetMeters / (2 * Math.PI);
    const numPoints = 24;
    const rotationOffset = ((seed * 37) % 360) * (Math.PI / 180);

    for (let i = 0; i <= numPoints; i++) {
      const angle = (i / numPoints) * 2 * Math.PI + rotationOffset;
      // Add slight perturbation based on seed for organic loop shape
      const rWiggle = radius * (1 + 0.08 * Math.sin(angle * 3 + seed));
      const dLat = (rWiggle * Math.cos(angle)) / metersPerDegLat;
      const dLng = (rWiggle * Math.sin(angle)) / metersPerDegLng;

      if (i === 0 || i === numPoints) {
        coordinates.push([startLng, startLat]);
      } else {
        coordinates.push([Number((startLng + dLng).toFixed(6)), Number((startLat + dLat).toFixed(6))]);
      }
    }
  }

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
    (targetMeters / 1000) * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM
  );

  return {
    routeId: `route_sim_${Date.now()}_${seed}`,
    mode,
    seed,
    distanceMeters: Math.round(targetMeters),
    distanceKm: Number((targetMeters / 1000).toFixed(2)),
    targetMeters,
    estimatedDurationSec,
    geometry: {
      type: 'LineString',
      coordinates,
    },
    turnaroundPoint,
    turnaroundIndex,
    bbox,
    attribution: 'Synthetic Dev Track | © OpenStreetMap contributors',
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
}) => {
  pruneCache();

  // Cache lookup key
  const cacheKey = `${start.lat.toFixed(4)}_${start.lng.toFixed(4)}_${targetMeters}_${mode}_${seed}_${Boolean(
    preferences.avoidSteps
  )}_${Boolean(preferences.green)}`;

  if (routeCache.has(cacheKey)) {
    const cached = routeCache.get(cacheKey);
    if (cached.expiresAt > Date.now()) {
      return { ...cached.data, fromCache: true };
    }
  }

  const apiKey = env.ORS_API_KEY;
  const isKeyMissingOrPlaceholder =
    !apiKey || apiKey.trim() === '' || apiKey === 'your_ors_api_key_here';

  // If no ORS key is configured and in dev/test mode, provide high-fidelity synthetic circuit
  if (isKeyMissingOrPlaceholder) {
    if (env.NODE_ENV !== 'production') {
      const syntheticResult = generateSyntheticRoute({
        start,
        targetMeters,
        mode,
        seed,
      });

      if (mode === 'loop') {
        syntheticResult.alternatives = generateSyntheticAlternatives({
          start,
          targetMeters,
          mode,
          baseSeed: seed,
        });
        syntheticResult.selectedAlternativeIndex = 0;
      }

      routeCache.set(cacheKey, {
        data: syntheticResult,
        expiresAt: Date.now() + CARDIO_CONFIG.CACHE_TTL_MS,
      });

      return syntheticResult;
    }

    throw ApiError.badRequest(
      'OpenRouteService API key is not configured in server/.env. Please configure ORS_API_KEY or use Free Run mode.'
    );
  }

  // Avoid features mapping
  const avoidFeatures = [];
  if (preferences.avoidSteps !== false) {
    avoidFeatures.push('steps');
  }
  avoidFeatures.push('ferries', 'fords');

  // =========================================================
  // MODE 1: LOOP CIRCUIT (Multi-seed optimization)
  // =========================================================
  if (mode === 'loop') {
    let bestCandidate = null;
    let minDifference = Infinity;
    const candidates = [];

    for (let i = 0; i < CARDIO_CONFIG.MAX_SEEDS; i++) {
      const candidateSeed = (seed + i * 29) % 10000;
      const requestBody = {
        coordinates: [[start.lng, start.lat]],
        options: {
          round_trip: {
            length: targetMeters,
            points: CARDIO_CONFIG.DEFAULT_POINTS,
            seed: candidateSeed,
          },
          avoid_features: avoidFeatures,
        },
      };

      try {
        const geojson = await callOrsDirections(requestBody, apiKey);
        const feature = geojson.features?.[0];
        if (feature) {
          const actualDist = feature.properties.summary.distance;
          const diff = Math.abs(actualDist - targetMeters);
          const percentDiff = (diff / targetMeters) * 100;

          const candidateData = {
            id: `alt_${candidates.length}_${candidateSeed}`,
            label: `Loop ${String.fromCharCode(65 + candidates.length)}`,
            routeId: `route_loop_${Date.now()}_${candidateSeed}`,
            mode: 'loop',
            seed: candidateSeed,
            distanceMeters: Math.round(actualDist),
            distanceKm: Number((actualDist / 1000).toFixed(2)),
            targetMeters,
            estimatedDurationSec: Math.round(
              (actualDist / 1000) * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM
            ),
            geometry: feature.geometry,
            bbox: feature.bbox || geojson.bbox,
            attribution: 'openrouteservice.org | © OpenStreetMap contributors',
            tolerancePercent: Number(percentDiff.toFixed(1)),
          };

          candidates.push(candidateData);

          if (diff < minDifference) {
            minDifference = diff;
            bestCandidate = candidateData;
          }

          // If within target tolerance (+-15%) on first candidate, accept immediately
          if (percentDiff <= CARDIO_CONFIG.DEFAULT_TOLERANCE_PERCENT && i === 0) {
            break;
          }
          // If we gathered 3 candidates and at least one is within primary tolerance (+-10%), finish
          if (candidates.length >= (CARDIO_CONFIG.CANDIDATE_COUNT || 3) && percentDiff <= (CARDIO_CONFIG.LOOP_TOLERANCE_PRIMARY || 10)) {
            break;
          }
        }
      } catch (err) {
        // If this seed fails on ORS round-trip, try the next seed before giving up
        if (i === CARDIO_CONFIG.MAX_SEEDS - 1 && !bestCandidate) {
          throw err;
        }
      }
    }

    if (!bestCandidate) {
      throw ApiError.badRequest('Unable to generate a viable loop circuit with the given parameters.');
    }

    bestCandidate.alternatives = candidates.length > 0 ? candidates.slice(0, 3) : [bestCandidate];
    bestCandidate.selectedAlternativeIndex = bestCandidate.alternatives.findIndex((c) => c.seed === bestCandidate.seed);
    if (bestCandidate.selectedAlternativeIndex === -1) bestCandidate.selectedAlternativeIndex = 0;

    routeCache.set(cacheKey, {
      data: bestCandidate,
      expiresAt: Date.now() + CARDIO_CONFIG.CACHE_TTL_MS,
    });

    return bestCandidate;
  }

  // =========================================================
  // MODE 2: OUT & BACK
  // =========================================================
  if (mode === 'out-and-back') {
    const halfDistance = targetMeters / 2;
    let targetDest = destination;

    if (!targetDest) {
      const chosenBearing = bearing !== null ? bearing : (seed * 47) % 360;
      targetDest = getDestinationPoint(start, halfDistance, chosenBearing);
    }

    const requestBody = {
      coordinates: [
        [start.lng, start.lat],
        [targetDest.lng, targetDest.lat],
      ],
      options: {
        avoid_features: avoidFeatures,
      },
    };

    const geojson = await callOrsDirections(requestBody, apiKey);
    const feature = geojson.features?.[0];

    if (!feature) {
      throw ApiError.badRequest('Unable to route out-and-back path to target turnaround.');
    }

    const forwardCoords = feature.geometry.coordinates;
    const returnCoords = [...forwardCoords].reverse().slice(1);
    const fullCoordinates = [...forwardCoords, ...returnCoords];
    const forwardDistance = feature.properties.summary.distance;
    const totalDistance = forwardDistance * 2;

    const result = {
      routeId: `route_outback_${Date.now()}_${seed}`,
      mode: 'out-and-back',
      seed,
      distanceMeters: Math.round(totalDistance),
      distanceKm: Number((totalDistance / 1000).toFixed(2)),
      targetMeters,
      estimatedDurationSec: Math.round(
        (totalDistance / 1000) * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM
      ),
      geometry: {
        type: 'LineString',
        coordinates: fullCoordinates,
      },
      turnaroundPoint: forwardCoords[forwardCoords.length - 1],
      turnaroundIndex: forwardCoords.length - 1,
      bbox: feature.bbox || geojson.bbox,
      attribution: 'openrouteservice.org | © OpenStreetMap contributors',
    };

    routeCache.set(cacheKey, {
      data: result,
      expiresAt: Date.now() + CARDIO_CONFIG.CACHE_TTL_MS,
    });

    return result;
  }

  // =========================================================
  // MODE 3: CUSTOM WAYPOINTS
  // =========================================================
  if (mode === 'custom') {
    const coords = [[start.lng, start.lat]];
    if (Array.isArray(waypoints) && waypoints.length > 0) {
      waypoints.forEach((wp) => {
        if (wp.lng !== undefined && wp.lat !== undefined) {
          coords.push([wp.lng, wp.lat]);
        }
      });
    }

    if (coords.length < 2) {
      throw ApiError.badRequest('Custom mode requires at least one waypoint destination.');
    }

    const requestBody = {
      coordinates: coords,
      options: {
        avoid_features: avoidFeatures,
      },
    };

    const geojson = await callOrsDirections(requestBody, apiKey);
    const feature = geojson.features?.[0];

    if (!feature) {
      throw ApiError.badRequest('Unable to connect custom waypoints on walkable path.');
    }

    const totalDistance = feature.properties.summary.distance;
    const result = {
      routeId: `route_custom_${Date.now()}_${seed}`,
      mode: 'custom',
      seed,
      distanceMeters: Math.round(totalDistance),
      distanceKm: Number((totalDistance / 1000).toFixed(2)),
      targetMeters,
      estimatedDurationSec: Math.round(
        (totalDistance / 1000) * CARDIO_CONFIG.DEFAULT_PACE_SEC_PER_KM
      ),
      geometry: feature.geometry,
      bbox: feature.bbox || geojson.bbox,
      attribution: 'openrouteservice.org | © OpenStreetMap contributors',
    };

    routeCache.set(cacheKey, {
      data: result,
      expiresAt: Date.now() + CARDIO_CONFIG.CACHE_TTL_MS,
    });

    return result;
  }

  throw ApiError.badRequest(`Unsupported cardio routing mode: ${mode}`);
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
};
