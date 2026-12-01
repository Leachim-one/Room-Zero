import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineMeters,
  createLiveRouteTracker,
  simulateGpxTrack,
} from '../src/modules/cardio-live/liveRouteCore.js';

describe('P6 Cardio Live Route: GPX Simulator, Filtering, Off-Route Reroute & Distance Alarm', () => {
  test('computes recorded path distance within 2%, drops poor accuracy (>25m) & impossible spikes, and fires goal alarm', () => {
    // 1000m straight north path (~0.008993 deg latitude = 1000m)
    const startLat = 6.435;
    const lng = 3.448;
    const steps = 25;
    const deltaLat = 0.009 / steps; // ~1000.75m total
    const expectedDist = haversineMeters(
      { lat: startLat, lng },
      { lat: startLat + 0.009, lng }
    );

    const routeCoords = [
      { lat: startLat, lng },
      { lat: startLat + 0.009, lng },
    ];
    const tracker = createLiveRouteTracker({
      targetDistanceMeters: 1000,
      routeCoords,
      turnSteps: [{ lat: startLat + 0.0045, lng, instruction: 'Continue straight past Lekki Gate' }],
    });

    const waypoints = [];
    let t = 1700000000000;
    for (let i = 0; i <= steps; i += 1) {
      waypoints.push({ lat: startLat + i * deltaLat, lng, accuracy: 8, timestamp: t });
      t += 12000; // ~3.3 m/s jogging pace
      if (i === 5) {
        // Inject bad-accuracy (>25m) point -> must be dropped
        waypoints.push({ lat: startLat + 0.02, lng: lng + 0.02, accuracy: 45, timestamp: t - 6000 });
      }
      if (i === 10) {
        // Inject impossible teleport spike (200m in 1s) -> must be dropped
        waypoints.push({ lat: startLat + i * deltaLat + 0.002, lng, accuracy: 6, timestamp: t - 11000 });
      }
    }

    const sim = simulateGpxTrack(tracker, waypoints);
    const errPct = Math.abs(sim.finalState.distanceMeters - expectedDist) / expectedDist;
    assert.ok(errPct < 0.02, `Expected distance within 2%, got ${(errPct * 100).toFixed(2)}%`);
    assert.equal(sim.finalState.droppedPoints, 2);
    assert.ok(sim.events.some((e) => e.type === 'halfway'));
    assert.ok(sim.events.some((e) => e.type === 'turn_cue'));
    assert.ok(sim.events.some((e) => e.type === 'goal_reached'));
    assert.equal(sim.finalState.goalReached, true);
  });

  test('triggers automatic reroute when >40m off-route for >=10s and preserves exact distance covered', () => {
    const routeCoords = [
      { lat: 6.435, lng: 3.448 },
      { lat: 6.445, lng: 3.448 },
    ];
    const tracker = createLiveRouteTracker({
      targetDistanceMeters: 3000,
      routeCoords,
      offRouteThresholdMeters: 40,
      offRouteDurationMs: 10000,
    });

    let t = 1700000000000;
    // Jog on-route, then drift ~80m east (~0.00072 deg lng) for 14 seconds
    const waypoints = [
      { lat: 6.435, lng: 3.448, accuracy: 6, timestamp: t },
      { lat: 6.4355, lng: 3.448, accuracy: 6, timestamp: (t += 15000) }, // ~55m on-route
      { lat: 6.4358, lng: 3.4488, accuracy: 6, timestamp: (t += 12000) }, // ~88m off-route starts timer
      { lat: 6.4361, lng: 3.4489, accuracy: 6, timestamp: (t += 12000) }, // 12s sustained off-route -> reroute!
      { lat: 6.4366, lng: 3.4489, accuracy: 6, timestamp: (t += 14000) }, // continues on new route
    ];

    let distBeforeReroute = 0;
    const sim = simulateGpxTrack(tracker, waypoints, {
      onReroute: (wp, st) => {
        distBeforeReroute = st.distanceMeters;
        return {
          coords: [
            { lat: wp.lat, lng: wp.lng },
            { lat: 6.445, lng: wp.lng },
          ],
        };
      },
    });

    assert.equal(sim.finalState.rerouteCount, 1);
    assert.ok(sim.events.some((e) => e.type === 'off_route_reroute'));
    assert.ok(
      sim.finalState.distanceMeters > distBeforeReroute,
      'Distance covered before reroute must be preserved and continue accumulating'
    );
  });

  test('recovers cleanly after a 30-second GPS signal gap', () => {
    const tracker = createLiveRouteTracker({ targetDistanceMeters: 2000 });
    const t0 = 1700000000000;
    tracker.pushPoint({ lat: 6.435, lng: 3.448, accuracy: 8, timestamp: t0 });
    const resumed = tracker.pushPoint({
      lat: 6.4358,
      lng: 3.448,
      accuracy: 10,
      timestamp: t0 + 30000, // 30s GPS gap (~89m at ~3 m/s)
    });
    assert.equal(resumed.accepted, true);
    assert.ok(resumed.events.some((e) => e.type === 'gps_resumed'));
    assert.ok(resumed.state.distanceMeters > 80 && resumed.state.distanceMeters < 100);
  });
});
