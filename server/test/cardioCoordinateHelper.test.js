import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  toLngLat,
  toLatLng,
  toLatLngArray,
  isPlausibleLagosCoords,
  formatGpsAccuracy,
  classifyGpsFix,
  getCameraSettingsForFix,
} from '../../client/src/utils/cardioTrackingUtils.js';
import { RASTER_FALLBACK_STYLE, CARDIO_MAP_CONFIG } from '../../client/src/config/cardioMapConfig.js';

describe('Cardio Coordinate Types & Boundaries (Step 3 & 7)', () => {
  test('toLngLat: correctly detects and flips Leaflet [lat, lng] array to MapLibre [lng, lat]', () => {
    // Victoria Island / Lekki coordinates: lat ~6.435, lng ~3.448
    const leafletOrder = [6.435, 3.448];
    const converted = toLngLat(leafletOrder);
    assert.deepStrictEqual(converted, [3.448, 6.435]);
  });

  test('toLngLat: preserves already-correct [lng, lat] array', () => {
    const geoJsonOrder = [3.448, 6.435];
    const converted = toLngLat(geoJsonOrder);
    assert.deepStrictEqual(converted, [3.448, 6.435]);
  });

  test('toLngLat: converts { lat, lng } object to [lng, lat]', () => {
    // Ojodu Berger / Omole corridor: lat ~6.64, lng ~3.36
    const obj = { lat: 6.64, lng: 3.36 };
    const converted = toLngLat(obj);
    assert.deepStrictEqual(converted, [3.36, 6.64]);
  });

  test('toLngLat: converts GeolocationPosition { latitude, longitude } to [lng, lat]', () => {
    const geoCoords = { latitude: 6.4474, longitude: 3.3903 };
    const converted = toLngLat(geoCoords);
    assert.deepStrictEqual(converted, [3.3903, 6.4474]);
  });

  test('toLngLat: safely defaults to Lagos center on null/empty inputs', () => {
    assert.deepStrictEqual(toLngLat(null), [3.448, 6.435]);
    assert.deepStrictEqual(toLngLat([]), [3.448, 6.435]);
  });

  test('toLatLng: produces standard { lat, lng } object from any format', () => {
    assert.deepStrictEqual(toLatLng([6.435, 3.448]), { lat: 6.435, lng: 3.448 });
    assert.deepStrictEqual(toLatLng([3.448, 6.435]), { lat: 6.435, lng: 3.448 });
    assert.deepStrictEqual(toLatLng({ latitude: 6.64, longitude: 3.36 }), { lat: 6.64, lng: 3.36 });
  });

  test('toLatLngArray: produces standard [lat, lng] array', () => {
    assert.deepStrictEqual(toLatLngArray([3.448, 6.435]), [6.435, 3.448]);
  });

  test('isPlausibleLagosCoords: validates locations in Lagos corridors', () => {
    const lekki = isPlausibleLagosCoords([6.435, 3.448]);
    assert.strictEqual(lekki.valid, true);
    assert.strictEqual(lekki.inLagos, true);

    const ojodu = isPlausibleLagosCoords({ lat: 6.64, lng: 3.36 });
    assert.strictEqual(ojodu.valid, true);
    assert.strictEqual(ojodu.inLagos, true);
  });

  test('isPlausibleLagosCoords: catches inverted coordinates falling into Atlantic Ocean', () => {
    // If [3.39, 6.44] is treated without inversion handling, lat becomes 3.39 in Gulf of Guinea
    const ocean = isPlausibleLagosCoords({ lat: 3.39, lng: 3.448 });
    assert.strictEqual(ocean.valid, false);
    assert.strictEqual(ocean.inLagos, false);
    assert.ok(ocean.reason.includes('Atlantic Ocean'));
  });
});

describe('GPS Accuracy Formatting & Classification (Step 6)', () => {
  test('formatGpsAccuracy: formats meters under 1km and km for coarse fixes', () => {
    assert.strictEqual(formatGpsAccuracy(10), '±10m');
    assert.strictEqual(formatGpsAccuracy(45.2), '±45m');
    assert.strictEqual(formatGpsAccuracy(1500), '±2 km');
    assert.strictEqual(formatGpsAccuracy(20000), '±20 km');
    assert.strictEqual(formatGpsAccuracy(null), 'N/A');
  });

  test('classifyGpsFix: distinguishes locked, moderate, approximate, and offline', () => {
    assert.strictEqual(classifyGpsFix(null), 'offline');
    assert.strictEqual(classifyGpsFix(12), 'locked');
    assert.strictEqual(classifyGpsFix(35), 'moderate');
    assert.strictEqual(classifyGpsFix(250), 'approximate');
    assert.strictEqual(classifyGpsFix(20000), 'approximate');
  });

  test('getCameraSettingsForFix: low-accuracy fix (>200m) does NOT fit to 20km circle and keeps zoom >= 14.5', () => {
    const coarseFix = getCameraSettingsForFix([6.4474, 3.3903], 20000);
    assert.strictEqual(coarseFix.fitAccuracyCircle, false);
    assert.ok(coarseFix.zoom >= 14.5, `Zoom should be >= 14.5, got ${coarseFix.zoom}`);
    assert.deepStrictEqual(coarseFix.center, [3.3903, 6.4474]);

    const fineFix = getCameraSettingsForFix([6.435, 3.448], 15);
    assert.strictEqual(fineFix.fitAccuracyCircle, true);
    assert.ok(fineFix.zoom >= 15.0);
  });
});

describe('Watchdog & Fallback Tier Cartography Architecture (Step 4)', () => {
  test('RASTER_FALLBACK_STYLE conforms to MapLibre raster specification', () => {
    assert.strictEqual(RASTER_FALLBACK_STYLE.version, 8);
    assert.ok(RASTER_FALLBACK_STYLE.sources['osm-raster-tiles']);
    assert.strictEqual(RASTER_FALLBACK_STYLE.sources['osm-raster-tiles'].type, 'raster');
    assert.ok(RASTER_FALLBACK_STYLE.layers.some((l) => l.type === 'raster'));
  });

  test('CARDIO_MAP_CONFIG defines primary and alternate styles for dark and light', () => {
    assert.ok(CARDIO_MAP_CONFIG.STYLES.dark);
    assert.ok(CARDIO_MAP_CONFIG.STYLES.light);
    assert.ok(CARDIO_MAP_CONFIG.STYLES.alternateDark);
    assert.ok(CARDIO_MAP_CONFIG.STYLES.rasterFallback);
  });
});
