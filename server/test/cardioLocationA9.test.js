import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GPS_ACCURACY_CONFIG,
  selectBestGpsFix,
  isImplausibleJump,
  evaluateGpsLockState,
} from '../../client/src/utils/cardioTrackingUtils.js';

describe('Phase A9: Cardio GPS Best-Fix Acquisition & Accuracy Guard Helpers', () => {
  it('selectBestGpsFix selects lowest accuracy radius and breaks ties by latest timestamp', () => {
    assert.equal(selectBestGpsFix([]), null);

    const best = selectBestGpsFix([
      { coords: { latitude: 6.64, longitude: 3.37, accuracy: 5000 }, timestamp: 1000 },
      { lat: 6.6335, lng: 3.3687, accuracy: 180, timestamp: 2000 },
      { coords: { latitude: 6.6336, longitude: 3.3688, accuracy: 14 }, timestamp: 3000 },
    ]);

    assert.equal(best.lat, 6.6336);
    assert.equal(best.lng, 3.3688);
    assert.equal(best.accuracy, 14);

    const tie = selectBestGpsFix([
      { lat: 6.6335, lng: 3.3687, accuracy: 18, timestamp: 1000 },
      { lat: 6.6339, lng: 3.3689, accuracy: 18, timestamp: 2500 },
    ]);
    assert.equal(tie.lat, 6.6339);
    assert.equal(tie.timestamp, 2500);
  });

  it('isImplausibleJump catches >1500m initial jumps and >12 m/s live teleports while allowing normal motion', () => {
    const initialBogus = isImplausibleJump({
      prevCoords: [6.6335, 3.3687],
      nextCoords: [6.685, 3.3687], // ~5.7 km north
      isInitial: true,
    });
    assert.equal(initialBogus.isJump, true);
    assert.equal(initialBogus.reason, 'initial_jump');
    assert.ok(initialBogus.distanceMeters > GPS_ACCURACY_CONFIG.INITIAL_JUMP_METERS);

    const initialNearby = isImplausibleJump({
      prevCoords: [6.6335, 3.3687],
      nextCoords: [6.635, 3.369], // ~170 m
      isInitial: true,
    });
    assert.equal(initialNearby.isJump, false);

    const liveTeleport = isImplausibleJump({
      prevCoords: [6.6335, 3.3687],
      nextCoords: [6.6365, 3.3687], // ~333 m
      elapsedSec: 2,
      isInitial: false,
    });
    assert.equal(liveTeleport.isJump, true);
    assert.equal(liveTeleport.reason, 'live_teleport');

    const realisticRun = isImplausibleJump({
      prevCoords: [6.6335, 3.3687],
      nextCoords: [6.63362, 3.3687], // ~13 m in 3s (~4.4 m/s)
      elapsedSec: 3,
      isInitial: false,
    });
    assert.equal(realisticRun.isJump, false);
  });

  it('evaluateGpsLockState enforces <=50m lock threshold, advisory wording, jump blocking, and map pin recovery', () => {
    const coarse = evaluateGpsLockState({
      permissionStatus: 'granted',
      accuracy: 180,
      isLocating: false,
      hasCoords: true,
    });
    assert.equal(coarse.locked, false);
    assert.equal(coarse.canStartRun, false);
    assert.equal(coarse.status, 'locking');
    assert.equal(coarse.label, 'Locking GPS, accuracy 180m');
    assert.equal(coarse.warning, 'This looks approximate — move outdoors or enable precise location');
    assert.equal(coarse.needsManualOrRetry, true);

    const boundaryOk = evaluateGpsLockState({
      permissionStatus: 'granted',
      accuracy: 50,
      hasCoords: true,
    });
    assert.equal(boundaryOk.locked, true);
    assert.equal(boundaryOk.canStartRun, true);
    assert.equal(boundaryOk.label, 'GPS locked (±50m)');
    assert.equal(boundaryOk.warning, null);

    const jumpBlocked = evaluateGpsLockState({
      permissionStatus: 'granted',
      accuracy: 12,
      hasCoords: true,
      jumpCheck: { isJump: true, distanceMeters: 5720, reason: 'initial_jump' },
    });
    assert.equal(jumpBlocked.locked, false);
    assert.equal(jumpBlocked.canStartRun, false);
    assert.equal(jumpBlocked.status, 'jump_flagged');
    assert.equal(jumpBlocked.needsManualOrRetry, true);

    const pinned = evaluateGpsLockState({
      permissionStatus: 'granted',
      accuracy: 10,
      manualStartPinned: true,
      hasCoords: true,
      jumpCheck: { isJump: true, distanceMeters: 5720 },
    });
    assert.equal(pinned.locked, true);
    assert.equal(pinned.canStartRun, true);
    assert.equal(pinned.status, 'manual_pin');
  });
});
