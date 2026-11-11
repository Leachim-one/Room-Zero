/**
 * cardioTrackingUtils.js
 * High-precision GPS noise filtering, Haversine geodesy, pace analytics,
 * and polyline proximity calculations for Room Zero Cardio.
 */

export const TRACKING_CONFIG = {
  MAX_ACCURACY_METERS: 25.0, // Discard fixes worse than 25m accuracy
  MAX_SPEED_MPS: 9.0, // 9 m/s (~32.4 km/h) max reasonable sprinting speed
  MIN_DISPLACEMENT_METERS: 2.0, // Ignore tiny drift below 2m
  OFF_ROUTE_THRESHOLD_METERS: 50.0, // Trigger off-route alert when > 50m from path
  SMOOTHING_ALPHA: 0.75, // Weight for newest fix in EMA smoothing
  ROLLING_PACE_WINDOW_SEC: 30, // Rolling window for current pace
};

/**
 * Calculates great-circle distance between two coordinates in meters via Haversine formula
 */
export const haversineDistanceMeters = (p1, p2) => {
  if (!p1 || !p2) return 0;
  const lat1 = p1.lat !== undefined ? p1.lat : p1[0];
  const lng1 = p1.lng !== undefined ? p1.lng : p1[1];
  const lat2 = p2.lat !== undefined ? p2.lat : p2[0];
  const lng2 = p2.lng !== undefined ? p2.lng : p2[1];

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

  // 3. Implausible jump velocity check
  if (timeDeltaSec > 0) {
    const impliedSpeed = rawDist / timeDeltaSec;
    if (impliedSpeed > maxSpeed) {
      return {
        valid: false,
        reason: `Implausible jump speed: ${impliedSpeed.toFixed(1)} m/s (> ${maxSpeed} m/s)`,
      };
    }
  }

  // 4. Light EMA smoothing
  const smoothed = smoothCoordinates(prevFix, newFix);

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

export default {
  TRACKING_CONFIG,
  haversineDistanceMeters,
  smoothCoordinates,
  filterGpsFix,
  computeDistanceToPolyline,
  computePathDistanceMeters,
  simplifyRamerDouglasPeucker,
  adaptiveSimplifyPath,
  autoCloseLoopCheck,
  computeDistanceMarkers,
  formatDuration,
  formatPace,
  computePaceSecPerKm,
};
