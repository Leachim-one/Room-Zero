/**
 * cardioMapConfig.js
 * Configuration for MapLibre GL JS vector tiles, OpenFreeMap styles,
 * safety POIs, and cartographic presets for Room Zero Cardio & Road Work.
 */

export const createOfflineFallbackStyle = (isDark = true) => ({
  version: 8,
  name: 'Offline Grid Canvas',
  sources: {},
  layers: [
    {
      id: 'offline-canvas-bg',
      type: 'background',
      paint: {
        'background-color': isDark ? '#070b14' : '#f1f5f9',
      },
    },
  ],
});

export const RASTER_FALLBACK_STYLE = {
  version: 8,
  name: 'OSM Raster Fallback',
  sources: {
    'osm-raster-tiles': {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-raster-layer',
      type: 'raster',
      source: 'osm-raster-tiles',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

export const CARDIO_MAP_CONFIG = {
  // Free, no-key OpenMapTiles-compatible vector tile styles from OpenFreeMap
  STYLES: {
    dark:
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MAP_STYLE_DARK) ||
      'https://tiles.openfreemap.org/styles/dark',
    light:
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MAP_STYLE_LIGHT) ||
      'https://tiles.openfreemap.org/styles/liberty',
    alternateDark: 'https://tiles.openfreemap.org/styles/positron',
    alternateLight: 'https://tiles.openfreemap.org/styles/positron',
    rasterFallback:
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MAP_TILE_FALLBACK) ||
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  },

  // Lagos default runner corridor center (Victoria Island / Lekki)
  DEFAULT_CENTER: {
    lat: 6.435,
    lng: 3.448,
  },
  DEFAULT_ZOOM: 14.8,
  MIN_ZOOM: 3,
  MAX_ZOOM: 19,

  // Distance milestone marker intervals
  DISTANCE_MARKERS: {
    SHORT_ROUTE_STEP_METERS: 500, // 0.5k, 1.0k, 1.5k for routes <= 3km
    LONG_ROUTE_STEP_METERS: 1000, // 1k, 2k, 3k for routes > 3km
    THRESHOLD_ROUTE_METERS: 3000,
  },

  // Road Work Safety POIs (Victoria Island / Lekki runner corridor)
  // Displayed at zoom >= 14 when Safety POIs toggle is active
  SAFETY_POIS: [
    // Hospitals & Emergency Medical
    {
      id: 'hosp-1',
      name: 'Reddington Multi-Specialist Hospital',
      type: 'hospital',
      coordinates: [3.4285, 6.4312], // [lng, lat]
      phone: '+234 1 271 5340',
      address: '12 Idowu Martins St, Victoria Island',
      note: '24/7 Level 1 Trauma & Emergency Room',
    },
    {
      id: 'hosp-2',
      name: 'Lagoon Hospital Victoria Island',
      type: 'hospital',
      coordinates: [3.435, 6.4365],
      phone: '+234 708 060 9000',
      address: '17B Bourdillon / Saka Tinubu, VI',
      note: '24/7 Cardiac & Emergency Care',
    },
    {
      id: 'hosp-3',
      name: 'Evercare Hospital Lekki',
      type: 'hospital',
      coordinates: [3.473, 6.442],
      phone: '+234 813 985 0710',
      address: 'Bisway Street, Maroko, Lekki Phase 1',
      note: 'Tertiary Emergency Center (East Corridor)',
    },
    // Police Stations
    {
      id: 'pol-1',
      name: 'Victoria Island Police Division',
      type: 'police',
      coordinates: [3.426, 6.428],
      phone: '+234 803 301 1052',
      address: 'Bar Beach Corridor, Victoria Island',
      note: 'Patrol Dispatch & Road Work Emergency Post',
    },
    {
      id: 'pol-2',
      name: 'Maroko Police Station',
      type: 'police',
      coordinates: [3.471, 6.4385],
      phone: '+234 803 300 0000',
      address: 'Lekki-Epe Expressway, Maroko Corridor',
      note: 'Lekki Bridge & Coastal Patrol Base',
    },
    // Pharmacies & First Aid
    {
      id: 'pharm-1',
      name: 'Medplus Pharmacy (Adeola Odeku)',
      type: 'pharmacy',
      coordinates: [3.424, 6.431],
      phone: '+234 802 312 0000',
      address: 'Adeola Odeku St, Victoria Island',
      note: 'Hydration Salts, Glucose & First Aid Supplies',
    },
    {
      id: 'pharm-2',
      name: 'HealthPlus Pharmacy (The Palms)',
      type: 'pharmacy',
      coordinates: [3.468, 6.436],
      phone: '+234 803 000 0000',
      address: 'The Palms Mall, Lekki Corridor',
      note: 'Electrolytes, Compresses & Antiseptic Kits',
    },
  ],
};

export default CARDIO_MAP_CONFIG;
