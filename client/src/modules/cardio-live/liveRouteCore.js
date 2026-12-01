/**
 * Platform-independent Cardio Live Route core engine.
 * Zero DOM/Browser dependencies — directly reusable in React Native or Capacitor mobile apps.
 */

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(a, b) {
  if (!a || !b) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeBearingDeg(a, b) {
  if (!a || !b) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function pointToSegmentMeters(pt, a, b) {
  // Local equirectangular projection (accurate to <0.1% for <50 km segments)
  const cosLat = Math.cos((pt.lat * Math.PI) / 180);
  const toXY = (p) => ({
    x: p.lng * cosLat * 111320,
    y: p.lat * 110540,
  });
  const P = toXY(pt);
  const A = toXY(a);
  const B = toXY(b);
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(P.x - A.x, P.y - A.y);
  const t = Math.max(0, Math.min(1, ((P.x - A.x) * dx + (P.y - A.y) * dy) / lenSq));
  return Math.hypot(P.x - (A.x + t * dx), P.y - (A.y + t * dy));
}

export function pointToPolylineDistanceMeters(point, routeCoords = []) {
  if (!point || !Array.isArray(routeCoords) || routeCoords.length === 0) return 0;
  if (routeCoords.length === 1) return haversineMeters(point, routeCoords[0]);
  let minDist = Infinity;
  for (let i = 0; i < routeCoords.length - 1; i += 1) {
    const d = pointToSegmentMeters(point, routeCoords[i], routeCoords[i + 1]);
    if (d < minDist) minDist = d;
  }
  return Number.isFinite(minDist) ? minDist : 0;
}

export function createLiveRouteTracker({
  targetDistanceMeters = 3000,
  routeCoords = [], // [{ lat, lng }]
  turnSteps = [], // [{ lat, lng, instruction, distanceMeters }]
  offRouteThresholdMeters = 40,
  offRouteDurationMs = 10000,
  maxAccuracyMeters = 25,
  minJitterMeters = 2.0,
  maxSpeedMps = 11.5, // ~41.4 km/h
  gpsGapResetMs = 15000,
} = {}) {
  let activeRoute = Array.isArray(routeCoords) ? [...routeCoords] : [];
  let activeTurns = Array.isArray(turnSteps) ? [...turnSteps] : [];
  let announcedTurnIdx = new Set();

  let startedAtMs = null;
  let lastAccepted = null;
  let distanceMeters = 0;
  let headingDeg = 0;
  let offRouteSinceMs = null;
  let rerouteCount = 0;

  let halfwayFired = false;
  let last500mFired = false;
  let goalAlarmFired = false;

  const filteredPath = [];
  const smoothedPath = [];
  let droppedPoints = 0;

  function computeSmoothedPoint(pt) {
    const n = filteredPath.length;
    if (n < 3) return { lat: pt.lat, lng: pt.lng, ts: pt.ts };
    const p1 = filteredPath[n - 3];
    const p2 = filteredPath[n - 2];
    const p3 = filteredPath[n - 1];
    return {
      lat: (p1.lat + p2.lat + p3.lat) / 3,
      lng: (p1.lng + p2.lng + p3.lng) / 3,
      ts: pt.ts,
    };
  }

  function pushPoint({ lat, lng, accuracy = 8, timestamp = Date.now(), heading = null }) {
    const ts = Number(timestamp);
    const events = [];

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      droppedPoints += 1;
      return { accepted: false, reason: 'invalid_coords', events, state: getState(ts) };
    }
    if (Number.isFinite(accuracy) && accuracy > maxAccuracyMeters) {
      droppedPoints += 1;
      return { accepted: false, reason: 'poor_accuracy', events, state: getState(ts) };
    }

    const pt = { lat, lng, accuracy, ts };

    if (!lastAccepted) {
      startedAtMs = ts;
      lastAccepted = pt;
      filteredPath.push(pt);
      smoothedPath.push(computeSmoothedPoint(pt));
      if (Number.isFinite(heading)) headingDeg = heading;
      events.push({ type: 'started' });
    } else {
      const dtMs = Math.max(0, ts - lastAccepted.ts);
      const stepDist = haversineMeters(lastAccepted, pt);

      // GPS gap recovery: if signal paused >= 15s, resume cleanly without teleporting distance
      if (dtMs >= gpsGapResetMs) {
        const dtSec = dtMs / 1000;
        const speed = stepDist / dtSec;
        if (speed <= maxSpeedMps) {
          distanceMeters += stepDist;
          headingDeg = Number.isFinite(heading) ? heading : computeBearingDeg(lastAccepted, pt);
        }
        lastAccepted = pt;
        filteredPath.push(pt);
        smoothedPath.push(computeSmoothedPoint(pt));
        events.push({ type: 'gps_resumed', gapMs: dtMs });
      } else {
        if (stepDist < minJitterMeters) {
          droppedPoints += 1;
          return { accepted: false, reason: 'jitter', events, state: getState(ts) };
        }
        const dtSec = Math.max(0.2, dtMs / 1000);
        const speedMps = stepDist / dtSec;
        if (speedMps > maxSpeedMps) {
          droppedPoints += 1;
          return { accepted: false, reason: 'impossible_speed', events, state: getState(ts) };
        }
        distanceMeters += stepDist;
        headingDeg = Number.isFinite(heading) ? heading : computeBearingDeg(lastAccepted, pt);
        lastAccepted = pt;
        filteredPath.push(pt);
        smoothedPath.push(computeSmoothedPoint(pt));
      }
    }

    // Off-route detection (> 40m for >= 10s)
    let offRouteMeters = 0;
    let shouldReroute = false;
    if (activeRoute.length >= 2) {
      offRouteMeters = pointToPolylineDistanceMeters(pt, activeRoute);
      if (offRouteMeters > offRouteThresholdMeters) {
        if (offRouteSinceMs === null) {
          offRouteSinceMs = ts;
        } else if (ts - offRouteSinceMs >= offRouteDurationMs) {
          shouldReroute = true;
          events.push({ type: 'off_route_reroute', offRouteMeters: Math.round(offRouteMeters) });
        }
      } else {
        offRouteSinceMs = null;
      }
    }

    // Turn-by-turn voice cue detection (trigger within 35m of upcoming turn)
    for (let i = 0; i < activeTurns.length; i += 1) {
      if (announcedTurnIdx.has(i)) continue;
      const turn = activeTurns[i];
      if (turn && Number.isFinite(turn.lat) && Number.isFinite(turn.lng)) {
        const dToTurn = haversineMeters(pt, turn);
        if (dToTurn <= 35) {
          announcedTurnIdx.add(i);
          events.push({
            type: 'turn_cue',
            instruction: turn.instruction,
            distanceToTurnMeters: Math.round(dToTurn),
          });
        }
      }
    }

    // Milestone & Distance Goal Alarm cues
    if (!halfwayFired && targetDistanceMeters >= 400 && distanceMeters >= targetDistanceMeters * 0.5) {
      halfwayFired = true;
      events.push({ type: 'halfway', distanceMeters: Math.round(distanceMeters) });
    }
    if (
      !last500mFired &&
      targetDistanceMeters > 1000 &&
      targetDistanceMeters - distanceMeters <= 500 &&
      distanceMeters < targetDistanceMeters
    ) {
      last500mFired = true;
      events.push({ type: 'last_500m', remainingMeters: Math.max(0, Math.round(targetDistanceMeters - distanceMeters)) });
    }
    if (!goalAlarmFired && targetDistanceMeters > 0 && distanceMeters >= targetDistanceMeters) {
      goalAlarmFired = true;
      events.push({ type: 'goal_reached', distanceMeters: Math.round(distanceMeters), targetDistanceMeters });
    }

    return {
      accepted: true,
      shouldReroute,
      offRouteMeters: Math.round(offRouteMeters),
      events,
      state: getState(ts),
    };
  }

  /**
   * Applies a newly generated reroute while preserving exact distanceMeters covered so far.
   */
  function applyReroute(newRouteCoords = [], newTurnSteps = []) {
    activeRoute = Array.isArray(newRouteCoords) ? [...newRouteCoords] : [];
    activeTurns = Array.isArray(newTurnSteps) ? [...newTurnSteps] : [];
    announcedTurnIdx = new Set();
    offRouteSinceMs = null;
    rerouteCount += 1;
    return getState();
  }

  function getNextTurn() {
    if (!lastAccepted || activeTurns.length === 0) return null;
    for (let i = 0; i < activeTurns.length; i += 1) {
      if (announcedTurnIdx.has(i)) continue;
      const t = activeTurns[i];
      return {
        instruction: t.instruction,
        distanceMeters: Math.round(haversineMeters(lastAccepted, t)),
      };
    }
    return null;
  }

  function getState(nowMs = Date.now()) {
    const elapsedMs = startedAtMs ? Math.max(0, nowMs - startedAtMs) : 0;
    const distanceKm = distanceMeters / 1000;
    const paceSecPerKm =
      distanceKm >= 0.02 ? Math.round((elapsedMs / 1000) / distanceKm) : null;
    return {
      distanceMeters: Math.round(distanceMeters * 10) / 10,
      targetDistanceMeters,
      remainingMeters: Math.max(0, Math.round(targetDistanceMeters - distanceMeters)),
      elapsedMs,
      paceSecPerKm,
      headingDeg: Math.round(headingDeg),
      rerouteCount,
      droppedPoints,
      pointCount: filteredPath.length,
      goalReached: goalAlarmFired,
      lastPoint: lastAccepted,
      nextTurn: getNextTurn(),
      filteredPath: [...filteredPath],
      smoothedPath: [...smoothedPath],
      activeRoute: [...activeRoute],
    };
  }

  return {
    pushPoint,
    applyReroute,
    getState,
  };
}

/**
 * Deterministic GPX/waypoint simulator for automated verification.
 */
export function simulateGpxTrack(tracker, waypoints = [], { onReroute = null } = {}) {
  const allEvents = [];
  for (const wp of waypoints) {
    const res = tracker.pushPoint(wp);
    if (res.events?.length) allEvents.push(...res.events);
    if (res.shouldReroute && typeof onReroute === 'function') {
      const nextRoute = onReroute(wp, res.state);
      if (nextRoute?.coords) {
        tracker.applyReroute(nextRoute.coords, nextRoute.turns || []);
      }
    }
  }
  return { events: allEvents, finalState: tracker.getState(waypoints[waypoints.length - 1]?.timestamp || Date.now()) };
}
