/**
 * cardioTrackingUtils.js
 * High-precision GPS noise filtering, Haversine geodesy, pace analytics,
 * and polyline proximity calculations for Room Zero Cardio.
 */

export const TRACKING_CONFIG = {
  MAX_ACCURACY_METERS: 50.0, // Discard fixes worse than 50m accuracy (per Phase 4 spec)
  MAX_SPEED_MPS: 9.0, // 9 m/s (~32.4 km/h) max reasonable sprinting speed
  MIN_DISPLACEMENT_METERS: 2.0, // Ignore tiny drift below 2m
  OFF_ROUTE_THRESHOLD_METERS: 40.0, // Trigger off-route alert when > 40m from path for >= 10s
  OFF_ROUTE_DURATION_SEC: 10, // Must sustain 40m deviation for 10 seconds before alerting
  SMOOTHING_ALPHA: 0.75, // Weight for newest fix in EMA smoothing
  ROLLING_PACE_WINDOW_SEC: 30, // Rolling window for current pace
};

/**
 * Calculates great-circle distance between two coordinates in meters via Haversine formula
 */
export const haversineDistanceMeters = (p1, p2) => {
  if (!p1 || !p2) return 0;
  const lat1 = Array.isArray(p1) ? p1[1] : (p1.lat !== undefined ? p1.lat : p1[0]);
  const lng1 = Array.isArray(p1) ? p1[0] : (p1.lng !== undefined ? p1.lng : p1[1]);
  const lat2 = Array.isArray(p2) ? p2[1] : (p2.lat !== undefined ? p2.lat : p2[0]);
  const lng2 = Array.isArray(p2) ? p2[0] : (p2.lng !== undefined ? p2.lng : p2[1]);

  const R = 6371000; // Radius of Earth in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

/**
 * Applies exponential moving average smoothing between previous coordinate and new coordinate
 */
export const smoothCoordinates = (prev, curr, alpha = TRACKING_CONFIG.SMOOTHING_ALPHA) => {
  if (!prev) return curr;
  return {
    lat: prev.lat * (1 - alpha) + curr.lat * alpha,
    lng: prev.lng * (1 - alpha) + curr.lng * alpha,
  };
};

/**
 * Filters incoming raw GPS fix against accuracy, jump velocity, and micro-drift
 * Returns { valid: boolean, reason?: string, distanceDelta?: number, smoothedFix?: object }
 */
export const filterGpsFix = ({
  prevFix,
  newFix,
  maxAccuracy = TRACKING_CONFIG.MAX_ACCURACY_METERS,
  maxSpeed = TRACKING_CONFIG.MAX_SPEED_MPS,
  minDisplacement = TRACKING_CONFIG.MIN_DISPLACEMENT_METERS,
}) => {
  // 1. Accuracy Check
  if (newFix.accuracy !== undefined && newFix.accuracy > maxAccuracy) {
    return {
      valid: false,
      reason: `Accuracy uncertainty too high: ±${Math.round(newFix.accuracy)}m (> ${maxAccuracy}m limit)`,
    };
  }

  // If this is the initial fix, accept immediately
  if (!prevFix) {
    return { valid: true, distanceDelta: 0, smoothedFix: newFix };
  }

  const rawDist = haversineDistanceMeters(prevFix, newFix);
  const timeDeltaSec = (newFix.timestamp - prevFix.timestamp) / 1000;

  // 2. Micro-drift stationary jitter filter
  if (rawDist < minDisplacement) {
    return {
      valid: false,
      reason: `Micro-drift below threshold: ${rawDist.toFixed(1)}m (< ${minDisplacement}m)`,
      isStationaryDrift: true,
    };
  }

  // 3. Out-of-order timestamp & implausible jump velocity check
  if (Number.isFinite(timeDeltaSec) && timeDeltaSec <= 0) {
    return {
      valid: false,
      reason: `Out-of-order or duplicate GPS fix timestamp (dt=${timeDeltaSec.toFixed(2)}s)`,
    };
  }
  if (timeDeltaSec > 0) {
    const impliedSpeed = rawDist / timeDeltaSec;
    if (impliedSpeed > maxSpeed) {
      return {
        valid: false,
        reason: `Implausible jump speed: ${impliedSpeed.toFixed(1)} m/s (> ${maxSpeed} m/s)`,
      };
    }
  }

  // 4. Light EMA smoothing (bypassed for simulated discrete steps to prevent chord-cutting on large test leaps)
  const smoothed = newFix?.isSimulated ? newFix : smoothCoordinates(prevFix, newFix);

  return {
    valid: true,
    distanceDelta: rawDist,
    smoothedFix: {
      ...newFix,
      lat: smoothed.lat,
      lng: smoothed.lng,
    },
  };
};

/**
 * Computes shortest perpendicular distance from a point to a line segment
 */
const distanceToSegmentMeters = (p, p1, p2) => {
  const d12 = haversineDistanceMeters(p1, p2);
  if (d12 === 0) return haversineDistanceMeters(p, p1);

  // Approximate projection on flat tangent plane for small local segments
  const x = ((p.lng - p1.lng) * Math.cos(((p1.lat + p2.lat) / 2) * (Math.PI / 180)));
  const y = (p.lat - p1.lat);
  const dx = ((p2.lng - p1.lng) * Math.cos(((p1.lat + p2.lat) / 2) * (Math.PI / 180)));
  const dy = (p2.lat - p1.lat);

  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)));
  const proj = {
    lat: p1.lat + t * dy,
    lng: p1.lng + t * dx / Math.cos(((p1.lat + p2.lat) / 2) * (Math.PI / 180)),
  };

  return haversineDistanceMeters(p, proj);
};

/**
 * Calculates minimum distance from user coordinate to any segment in route polyline
 */
export const computeDistanceToPolyline = (point, polylineCoords) => {
  if (!point || !Array.isArray(polylineCoords) || polylineCoords.length < 2) {
    return 0;
  }

  let minDistance = Infinity;
  for (let i = 0; i < polylineCoords.length - 1; i++) {
    const c1 = polylineCoords[i];
    const c2 = polylineCoords[i + 1];
    const p1 = { lat: c1[1] !== undefined ? c1[1] : c1[0], lng: c1[0] !== undefined ? c1[0] : c1[1] };
    const p2 = { lat: c2[1] !== undefined ? c2[1] : c2[0], lng: c2[0] !== undefined ? c2[0] : c2[1] };

    const dist = distanceToSegmentMeters(point, p1, p2);
    if (dist < minDistance) {
      minDistance = dist;
    }
  }

  return minDistance;
};

/**
 * Formats duration seconds into MM:SS or HH:MM:SS
 */
export const formatDuration = (totalSeconds) => {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

/**
 * Formats pace in seconds per km to MM:SS /km
 */
export const formatPace = (secPerKm) => {
  if (!secPerKm || !isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 1800) {
    return '--:-- /km';
  }
  const minutes = Math.floor(secPerKm / 60);
  const seconds = Math.round(secPerKm % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')} /km`;
};

/**
 * Calculates pace in seconds per kilometre
 */
export const computePaceSecPerKm = (distanceMeters, elapsedSec) => {
  if (!distanceMeters || distanceMeters < 10 || !elapsedSec || elapsedSec <= 0) {
    return 0;
  }
  return (elapsedSec / (distanceMeters / 1000));
};

/**
 * Computes total metric distance along an array of coordinates
 */
export const computePathDistanceMeters = (coordinates) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < coordinates.length - 1; i++) {
    total += haversineDistanceMeters(coordinates[i], coordinates[i + 1]);
  }
  return total;
};

/**
 * Standard Ramer-Douglas-Peucker (RDP) algorithm using metric perpendicular distance
 */
export const simplifyRamerDouglasPeucker = (points, epsilonMeters = 15) => {
  if (!Array.isArray(points) || points.length <= 2) return points || [];

  let dmax = 0;
  let index = 0;
  const start = points[0];
  const end = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToSegmentMeters(points[i], start, end);
    if (d > dmax) {
      index = i;
      dmax = d;
    }
  }

  if (dmax > epsilonMeters) {
    const recResults1 = simplifyRamerDouglasPeucker(points.slice(0, index + 1), epsilonMeters);
    const recResults2 = simplifyRamerDouglasPeucker(points.slice(index), epsilonMeters);
    return recResults1.slice(0, recResults1.length - 1).concat(recResults2);
  }

  return [start, end];
};

/**
 * Adaptively simplifies raw stroke so waypoint count fits ORS limits (15-40 waypoints, strict max 48)
 */
export const adaptiveSimplifyPath = (points, maxAllowed = 48) => {
  if (!Array.isArray(points) || points.length <= 2) return points || [];

  let epsilon = 4; // Start with 4m epsilon for high curve fidelity
  let simplified = simplifyRamerDouglasPeucker(points, epsilon);

  // If too many points for ORS (limit 50), progressively increase epsilon
  let iterations = 0;
  while (simplified.length > maxAllowed && iterations < 20) {
    epsilon *= 1.3;
    simplified = simplifyRamerDouglasPeucker(points, epsilon);
    iterations++;
  }

  return simplified;
};

/**
 * Checks if stroke start and end are within threshold (default 80m); if so, closes loop cleanly
 */
export const autoCloseLoopCheck = (points, thresholdMeters = 80) => {
  if (!Array.isArray(points) || points.length < 3) {
    return { isClosed: false, points: points || [] };
  }

  const start = points[0];
  const end = points[points.length - 1];
  const dist = haversineDistanceMeters(start, end);

  if (dist <= thresholdMeters) {
    // Append the start point to end to cleanly close polygon
    const closed = [...points];
    closed[closed.length - 1] = {
      lat: start.lat !== undefined ? start.lat : start[0],
      lng: start.lng !== undefined ? start.lng : start[1],
    };
    return { isClosed: true, points: closed, closeDistanceMeters: dist };
  }

  return { isClosed: false, points, closeDistanceMeters: dist };
};

/**
 * Computes metric distance markers (e.g. every 500m or 1km) along a route coordinate array.
 * Returns a GeoJSON FeatureCollection of Point features with milestone labels.
 */
export const computeDistanceMarkers = (coordinates, stepMeters = 1000) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }

  const features = [];
  let accumulatedMeters = 0;
  let nextMilestone = stepMeters;

  // Normalize coordinates to [lng, lat] numbers
  const points = coordinates.map((c) => {
    if (Array.isArray(c)) {
      return [Number(c[0]), Number(c[1])]; // standard [lng, lat]
    }
    return [Number(c.lng), Number(c.lat)];
  });

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const segmentDist = haversineDistanceMeters(
      { lat: p1[1], lng: p1[0] },
      { lat: p2[1], lng: p2[0] }
    );

    if (segmentDist <= 0) continue;

    while (accumulatedMeters + segmentDist >= nextMilestone) {
      const remainingForMilestone = nextMilestone - accumulatedMeters;
      const ratio = remainingForMilestone / segmentDist;
      const interpLng = p1[0] + ratio * (p2[0] - p1[0]);
      const interpLat = p1[1] + ratio * (p2[1] - p1[1]);

      const kmLabel =
        nextMilestone >= 1000
          ? `${(nextMilestone / 1000).toFixed(nextMilestone % 1000 === 0 ? 0 : 1)}k`
          : `${Math.round(nextMilestone)}m`;

      features.push({
        type: 'Feature',
        id: `marker-${nextMilestone}`,
        geometry: {
          type: 'Point',
          coordinates: [interpLng, interpLat],
        },
        properties: {
          distanceMeters: nextMilestone,
          label: kmLabel,
        },
      });

      nextMilestone += stepMeters;
    }

    accumulatedMeters += segmentDist;
  }

  return {
    type: 'FeatureCollection',
    features,
  };
};

/**
 * Interpolates a coordinate point [lat, lng] along a GeoJSON line coordinate array at distanceMeters.
 * Used for faithful dev simulation replay directly along the road-snapped active route.
 */
export const interpolatePointAlongPolyline = (coordinates, distanceMeters = 0) => {
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    return { lat: 6.435, lng: 3.448 };
  }
  if (coordinates.length === 1) {
    const p = coordinates[0];
    return {
      lat: p.lat !== undefined ? p.lat : p[1],
      lng: p.lng !== undefined ? p.lng : p[0],
    };
  }

  // Normalize points to { lat, lng }
  const points = coordinates.map((c) => ({
    lat: c.lat !== undefined ? c.lat : c[1],
    lng: c.lng !== undefined ? c.lng : c[0],
  }));

  if (distanceMeters <= 0) return points[0];

  let accumulated = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const segDist = haversineDistanceMeters(p1, p2);

    if (segDist <= 0) continue;

    if (accumulated + segDist >= distanceMeters) {
      const ratio = Math.max(0, Math.min(1, (distanceMeters - accumulated) / segDist));
      return {
        lat: p1.lat + ratio * (p2.lat - p1.lat),
        lng: p1.lng + ratio * (p2.lng - p1.lng),
      };
    }

    accumulated += segDist;
  }

  // If distance exceeds polyline length, return last coordinate
  return points[points.length - 1];
};

/**
 * Computes exact astronomical sunset for Lagos, Nigeria (6.45°N, 3.40°E, WAT UTC+1)
 * Uses standard solar zenith equation without external network dependencies.
 */
export const calculateLagosSunset = (date = new Date()) => {
  const year = date.getFullYear();
  const startOfYear = new Date(Date.UTC(year, 0, 1));
  const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  const latRad = (6.4531 * Math.PI) / 180; // Lagos latitude
  const lng = 3.3958; // Lagos longitude

  // Fractional year in radians
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (18 - 12) / 24);

  // Equation of time in minutes
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Solar declination in radians
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma);

  // Solar hour angle at sunset (zenith = 90.833 deg for atmospheric refraction)
  const cosH0 =
    (Math.cos((90.833 * Math.PI) / 180) - Math.sin(latRad) * Math.sin(decl)) /
    (Math.cos(latRad) * Math.cos(decl));

  const clampedCosH0 = Math.max(-1, Math.min(1, cosH0));
  const h0 = (Math.acos(clampedCosH0) * 180) / Math.PI;

  // UTC sunset in minutes from midnight
  const sunsetUtcMinutes = 720 - 4 * lng - eqTime + h0 * 4;
  // Lagos is UTC+1 (WAT) year-round
  const sunsetWatMinutes = sunsetUtcMinutes + 60;

  const hours = Math.floor(sunsetWatMinutes / 60);
  const minutes = Math.round(sunsetWatMinutes % 60);

  // Build timestamp for today's sunset in UTC
  const sunsetDate = new Date(date);
  sunsetDate.setUTCHours(Math.floor(sunsetUtcMinutes / 60), Math.round(sunsetUtcMinutes % 60), 0, 0);

  const timeString = `${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')} WAT`;

  return {
    hours,
    minutes,
    totalMinutesWAT: sunsetWatMinutes,
    timeString,
    sunsetTimestamp: sunsetDate.getTime(),
  };
};

/**
 * Checks if a planned run extending for durationMinutes will finish after Lagos sunset.
 * Returns actionable warning details tying into the "Daylight & Ground" safety protocol.
 */
export const checkSunsetWarning = (startTimeMs = Date.now(), durationMinutes = 20) => {
  const startDate = new Date(startTimeMs);
  const sunset = calculateLagosSunset(startDate);
  const projectedFinishMs = startTimeMs + durationMinutes * 60 * 1000;

  // If projected finish is later than sunset timestamp on that date
  const passesSunset = projectedFinishMs >= sunset.sunsetTimestamp;

  const finishDate = new Date(projectedFinishMs);
  // Format finish time in WAT (UTC+1)
  const finishUtcHours = finishDate.getUTCHours();
  const finishWatHours = (finishUtcHours + 1) % 24;
  const finishWatMins = finishDate.getUTCMinutes();
  const finishTimeString = `${finishWatHours.toString().padStart(2, '0')}:${finishWatMins
    .toString()
    .padStart(2, '0')} WAT`;

  return {
    passesSunset,
    sunsetTimeString: sunset.timeString,
    estimatedFinishString: finishTimeString,
    warningMessage: passesSunset
      ? `⚠️ Low Light / Sunset Warning: Estimated finish at ${finishTimeString} occurs after Lagos sunset (~${sunset.timeString}). Wear reflective gear or choose an enclosed circuit (e.g. Ikoyi Golf or Onikan).`
      : null,
  };
};

/**
 * Converts any supported coordinate representation to [lng, lat] (MapLibre, GeoJSON, ORS format)
 * Handles [lng, lat], [lat, lng], { lat, lng }, and { latitude, longitude }
 */
export const toLngLat = (coord) => {
  if (!coord) return [3.448, 6.435]; // Lagos Victoria Island default
  if (Array.isArray(coord)) {
    if (coord.length < 2) return [3.448, 6.435];
    const a = Number(coord[0]);
    const b = Number(coord[1]);
    // In Nigeria/Lagos:
    // Latitude is in [4.0, 14.5] (Lagos is ~6.3 - 6.7)
    // Longitude is in [2.5, 15.0] (Lagos is ~3.2 - 3.7)
    // If a > 5.0 && a < 14.0 and b >= 2.0 && b <= 5.0:
    // a is Latitude and b is Longitude (Leaflet [lat, lng] order)
    if (a > 5.0 && a < 14.0 && b >= 2.0 && b <= 5.0) {
      return [b, a]; // Return [lng, lat]
    }
    // If a >= 2.0 && a <= 5.0 and b > 5.0 && b < 14.0:
    // a is Longitude and b is Latitude (already [lng, lat])
    if (a >= 2.0 && a <= 5.0 && b > 5.0 && b < 14.0) {
      return [a, b];
    }
    return [a, b];
  }
  if (coord.lng !== undefined && coord.lat !== undefined) {
    return [Number(coord.lng), Number(coord.lat)];
  }
  if (coord.longitude !== undefined && coord.latitude !== undefined) {
    return [Number(coord.longitude), Number(coord.latitude)];
  }
  return [3.448, 6.435];
};

/**
 * Converts any coordinate representation to { lat: number, lng: number }
 */
export const toLatLng = (coord) => {
  const [lng, lat] = toLngLat(coord);
  return { lat, lng };
};

/**
 * Converts any coordinate representation to [lat, lng] array
 */
export const toLatLngArray = (coord) => {
  const [lng, lat] = toLngLat(coord);
  return [lat, lng];
};

/**
 * Validates whether coordinate falls within valid Lagos or Nigeria boundaries
 */
export const isPlausibleLagosCoords = (coord) => {
  const { lat, lng } = toLatLng(coord);
  // Lagos bounds: lat 6.2 - 6.8, lng 3.1 - 3.8
  const inLagos = lat >= 6.2 && lat <= 6.8 && lng >= 3.1 && lng <= 3.8;
  // Nigeria wider bounds: lat 4.0 - 14.0, lng 2.5 - 15.0
  const inNigeria = lat >= 4.0 && lat <= 14.0 && lng >= 2.5 && lng <= 15.0;

  if (lat < 5.0 && lng >= 3.0 && lng <= 4.0) {
    return {
      valid: false,
      inLagos: false,
      inNigeria: false,
      reason: 'Location falls in the Atlantic Ocean / Gulf of Guinea. Verify coordinate order ([lng, lat] vs [lat, lng]).',
    };
  }

  return {
    valid: inNigeria,
    inLagos,
    inNigeria,
    reason: inNigeria ? null : 'Location is outside Nigeria / Lagos road work service area.',
  };
};

/**
 * Formats GPS accuracy in meters/kilometers once cleanly (e.g. "±10m" or "±20 km")
 */
export const formatGpsAccuracy = (accuracyMeters) => {
  if (accuracyMeters === null || accuracyMeters === undefined || isNaN(accuracyMeters)) {
    return 'N/A';
  }
  if (accuracyMeters >= 1000) {
    return `±${Math.round(accuracyMeters / 1000)} km`;
  }
  return `±${Math.round(accuracyMeters)}m`;
};

/**
 * Classifies GPS fix quality: 'locked' (<=25m), 'moderate' (<=200m), 'approximate' (>200m), or 'offline'
 */
export const classifyGpsFix = (accuracyMeters) => {
  if (accuracyMeters === null || accuracyMeters === undefined || isNaN(accuracyMeters)) {
    return 'offline';
  }
  if (accuracyMeters > 200) {
    return 'approximate'; // Coarse fix (e.g. desktop IP or cell tower)
  }
  if (accuracyMeters > 25) {
    return 'moderate';
  }
  return 'locked'; // High-accuracy GPS fix
};

/**
 * Computes camera settings for GPS fix.
 * For low-accuracy / coarse fixes (> 200m), does NOT fit to 20km circle; centers at zoom >= 14.5.
 */
export const getCameraSettingsForFix = (coord, accuracyMeters) => {
  const [lng, lat] = toLngLat(coord);
  const isCoarse = accuracyMeters !== null && accuracyMeters !== undefined && accuracyMeters > 200;

  return {
    center: [lng, lat],
    zoom: isCoarse ? 14.8 : 15.5,
    fitAccuracyCircle: !isCoarse,
  };
};

export const CARDIO_LIVE_CHECKPOINT_KEY = 'rz_cardio_live_checkpoint_v1';

/**
 * Derives elapsed and moving seconds strictly from wall-clock epoch timestamps
 * so throttled intervals or browser tab suspension never drift timers.
 */
export const computeWallClockTimers = ({
  startedAtEpochMs,
  nowEpochMs = Date.now(),
  accumulatedPausedMs = 0,
  activePauseStartedAtMs = null,
  stoppedAtEpochMs = null,
} = {}) => {
  if (!Number.isFinite(startedAtEpochMs)) {
    return { elapsedSec: 0, movingSec: 0, totalPausedMs: 0 };
  }
  const effectiveNow = Number.isFinite(stoppedAtEpochMs) ? stoppedAtEpochMs : nowEpochMs;
  const elapsedMs = Math.max(0, effectiveNow - startedAtEpochMs);
  const activePauseMs = Number.isFinite(activePauseStartedAtMs)
    ? Math.max(0, effectiveNow - activePauseStartedAtMs)
    : 0;
  const totalPausedMs = Math.max(0, (Number(accumulatedPausedMs) || 0) + activePauseMs);
  const movingMs = Math.max(0, elapsedMs - totalPausedMs);
  return {
    elapsedSec: Math.floor(elapsedMs / 1000),
    movingSec: Math.floor(movingMs / 1000),
    totalPausedMs,
  };
};

export const buildRunCheckpoint = (state = {}) => {
  const payload = {
    version: 1,
    savedAtEpochMs: Number.isFinite(state.savedAtEpochMs) ? state.savedAtEpochMs : Date.now(),
    startedAtEpochMs: state.startedAtEpochMs,
    accumulatedPausedMs: Number(state.accumulatedPausedMs) || 0,
    activePauseStartedAtMs: Number.isFinite(state.activePauseStartedAtMs)
      ? state.activePauseStartedAtMs
      : null,
    status: state.status || 'running',
    currentCoords: Array.isArray(state.currentCoords) ? state.currentCoords : null,
    coveredMeters: Number(state.coveredMeters) || 0,
    trackPoints: Array.isArray(state.trackPoints) ? state.trackPoints.slice(-300) : [],
    splits: Array.isArray(state.splits) ? state.splits : [],
    mode: state.mode || 'loop',
    targetDistanceMeters: Number(state.targetDistanceMeters) || 3000,
    isSimulated: Boolean(state.isSimulated),
    routeData: state.routeData || null,
  };
  return JSON.stringify(payload);
};

export const restoreRunCheckpoint = (
  rawJson,
  maxAgeMs = 12 * 3600 * 1000,
  nowEpochMs = Date.now()
) => {
  if (!rawJson || typeof rawJson !== 'string') return null;
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || parsed.version !== 1 || !Number.isFinite(parsed.startedAtEpochMs)) {
      return null;
    }
    if (parsed.status === 'finished') return null;
    const savedAt = Number(parsed.savedAtEpochMs) || parsed.startedAtEpochMs;
    if (nowEpochMs - savedAt > maxAgeMs) return null;

    return {
      ...parsed,
      timers: computeWallClockTimers({
        startedAtEpochMs: parsed.startedAtEpochMs,
        nowEpochMs,
        accumulatedPausedMs: parsed.accumulatedPausedMs || 0,
        activePauseStartedAtMs: parsed.activePauseStartedAtMs ?? null,
      }),
    };
  } catch {
    return null;
  }
};

export const GPS_ACCURACY_CONFIG = {
  LOCK_THRESHOLD_METERS: 50,
  GOOD_LOCK_METERS: 35,
  COARSE_WARN_METERS: 100,
  INITIAL_JUMP_METERS: 1500,
  MAX_LIVE_SPEED_MPS: 12,
  MIN_TELEPORT_METERS: 60,
  ACQUISITION_WINDOW_MS: 6500,
  LAST_GOOD_COORDS_KEY: 'rz_cardio_last_good_coords_v1',
};

function extractLatLngPair(input) {
  if (!input) return null;
  if (Array.isArray(input) && input.length >= 2) {
    const lat = Number(input[0]);
    const lng = Number(input[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
    return null;
  }
  if (input.coords && typeof input.coords === 'object') {
    const lat = Number(input.coords.latitude);
    const lng = Number(input.coords.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
  }
  const lat = Number(input.lat ?? input.latitude);
  const lng = Number(input.lng ?? input.lon ?? input.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
  return null;
}

/**
 * Normalizes and selects the lowest-accuracy-radius GPS fix from candidate fixes.
 */
export function selectBestGpsFix(candidates = []) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  let best = null;
  for (const raw of candidates) {
    const pair = extractLatLngPair(raw);
    if (!pair) continue;
    const rawAcc = raw?.coords?.accuracy ?? raw?.accuracy;
    const accuracy = Number.isFinite(Number(rawAcc)) && Number(rawAcc) >= 0 ? Number(rawAcc) : Infinity;
    const timestamp = Number.isFinite(Number(raw?.timestamp)) ? Number(raw.timestamp) : 0;
    const normalized = {
      lat: pair[0],
      lng: pair[1],
      accuracy,
      timestamp,
    };
    if (!best) {
      best = normalized;
      continue;
    }
    if (normalized.accuracy < best.accuracy) {
      best = normalized;
    } else if (normalized.accuracy === best.accuracy && normalized.timestamp > best.timestamp) {
      best = normalized;
    }
  }
  return best;
}

/**
 * Detects implausible GPS teleports either against a prior known anchor (initial lock)
 * or against live movement speed (in-run watch updates).
 */
export function isImplausibleJump({
  prevCoords,
  nextCoords,
  elapsedSec = null,
  isInitial = false,
  maxInitialJumpMeters = GPS_ACCURACY_CONFIG.INITIAL_JUMP_METERS,
  maxSpeedMps = GPS_ACCURACY_CONFIG.MAX_LIVE_SPEED_MPS,
  minTeleportMeters = GPS_ACCURACY_CONFIG.MIN_TELEPORT_METERS,
} = {}) {
  const prev = extractLatLngPair(prevCoords);
  const next = extractLatLngPair(nextCoords);
  if (!prev || !next) {
    return { isJump: false, distanceMeters: 0, speedMps: null, reason: null };
  }
  const distanceMeters = haversineDistanceMeters(prev, next);
  if (isInitial || elapsedSec == null) {
    const isJump = distanceMeters > maxInitialJumpMeters;
    return {
      isJump,
      distanceMeters: Math.round(distanceMeters),
      speedMps: null,
      reason: isJump ? 'initial_jump' : null,
    };
  }
  const dt = Math.max(1, Number(elapsedSec) || 1);
  const speedMps = distanceMeters / dt;
  const isJump = distanceMeters > minTeleportMeters && speedMps > maxSpeedMps;
  return {
    isJump,
    distanceMeters: Math.round(distanceMeters),
    speedMps: Number(speedMps.toFixed(2)),
    reason: isJump ? 'live_teleport' : null,
  };
}

/**
 * Evaluates deterministic GPS lock readiness, status label, and start-run gating.
 */
export function evaluateGpsLockState({
  permissionStatus = 'prompt',
  accuracy = null,
  isLocating = false,
  isSimulated = false,
  manualStartPinned = false,
  hasCoords = true,
  jumpCheck = null,
} = {}) {
  const numericAcc = Number(accuracy);
  const accuracyMeters = Number.isFinite(numericAcc) && numericAcc >= 0 ? Math.round(numericAcc) : null;

  if (isSimulated) {
    return {
      locked: true,
      canStartRun: true,
      status: 'simulated',
      accuracyMeters: accuracyMeters ?? 5,
      label: 'Simulator GPS (mocked)',
      warning: null,
      needsManualOrRetry: false,
    };
  }

  if (manualStartPinned && hasCoords) {
    return {
      locked: true,
      canStartRun: true,
      status: 'manual_pin',
      accuracyMeters: accuracyMeters ?? 10,
      label: 'Start point pinned on map',
      warning: null,
      needsManualOrRetry: false,
    };
  }

  if (permissionStatus === 'denied') {
    return {
      locked: false,
      canStartRun: false,
      status: 'denied',
      accuracyMeters: null,
      label: 'Location permission denied',
      warning: 'Enable location permission or pin your start point on the map.',
      needsManualOrRetry: true,
    };
  }

  if (permissionStatus === 'unavailable' || permissionStatus === 'timeout') {
    return {
      locked: false,
      canStartRun: false,
      status: permissionStatus,
      accuracyMeters: null,
      label: permissionStatus === 'timeout' ? 'GPS timed out' : 'GPS unavailable',
      warning: 'This looks approximate — move outdoors or enable precise location',
      needsManualOrRetry: true,
    };
  }

  if (jumpCheck?.isJump && hasCoords) {
    return {
      locked: false,
      canStartRun: false,
      status: 'jump_flagged',
      accuracyMeters,
      label: `Location jump detected (${Math.round(jumpCheck.distanceMeters)}m)`,
      warning: 'This looks approximate — move outdoors or enable precise location',
      needsManualOrRetry: true,
    };
  }

  if (permissionStatus === 'granted' && hasCoords && accuracyMeters != null) {
    if (accuracyMeters <= GPS_ACCURACY_CONFIG.LOCK_THRESHOLD_METERS) {
      return {
        locked: true,
        canStartRun: true,
        status: 'locked',
        accuracyMeters,
        label: `GPS locked (±${accuracyMeters}m)`,
        warning: null,
        needsManualOrRetry: false,
      };
    }
    return {
      locked: false,
      canStartRun: false,
      status: 'locking',
      accuracyMeters,
      label: `Locking GPS, accuracy ${accuracyMeters}m`,
      warning: 'This looks approximate — move outdoors or enable precise location',
      needsManualOrRetry: true,
    };
  }

  if (isLocating) {
    return {
      locked: false,
      canStartRun: false,
      status: 'locking',
      accuracyMeters,
      label: accuracyMeters != null ? `Locking GPS, accuracy ${accuracyMeters}m` : 'Acquiring GPS signal…',
      warning: null,
      needsManualOrRetry: false,
    };
  }

  return {
    locked: false,
    canStartRun: false,
    status: 'idle',
    accuracyMeters,
    label: 'Location not set',
    warning: null,
    needsManualOrRetry: false,
  };
}

export default {
  TRACKING_CONFIG,
  GPS_ACCURACY_CONFIG,
  CARDIO_LIVE_CHECKPOINT_KEY,
  haversineDistanceMeters,
  smoothCoordinates,
  filterGpsFix,
  selectBestGpsFix,
  isImplausibleJump,
  evaluateGpsLockState,
  computeDistanceToPolyline,
  computePathDistanceMeters,
  simplifyRamerDouglasPeucker,
  adaptiveSimplifyPath,
  autoCloseLoopCheck,
  computeDistanceMarkers,
  interpolatePointAlongPolyline,
  calculateLagosSunset,
  checkSunsetWarning,
  formatDuration,
  formatPace,
  computePaceSecPerKm,
  computeWallClockTimers,
  buildRunCheckpoint,
  restoreRunCheckpoint,
  toLngLat,
  toLatLng,
  toLatLngArray,
  isPlausibleLagosCoords,
  formatGpsAccuracy,
  classifyGpsFix,
  getCameraSettingsForFix,
};
