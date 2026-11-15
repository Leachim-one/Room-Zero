import { env } from './env.js';

/**
 * Cardio & Road Work Configuration
 * Parameters for OpenRouteService routing, round-trip generation, and pacing.
 */
export const CARDIO_CONFIG = {
  // Routing Engine Endpoints (Nigerian OSM Pedestrian Fallback Chain)
  OSRM_FOOT_URL: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
  VALHALLA_PEDESTRIAN_URL: 'https://valhalla1.openstreetmap.de/route',
  get ORS_DIRECTIONS_URL() {
    return `${env.ORS_BASE_URL}/directions/foot-walking/geojson`;
  },
  get ORS_SNAP_URL() {
    return `${env.ORS_BASE_URL}/snap/foot-walking/geojson`;
  },
  get OPEN_ELEVATION_URL() {
    return env.OPEN_ELEVATION_URL;
  },

  // Abort timeouts for network resilience
  ORS_TIMEOUT_MS: 8000,
  PROVIDER_TIMEOUT_MS: 6000,

  // Loop generation multi-candidate calibration
  CANDIDATE_COUNT: 3,
  MAX_SEEDS: 5,
  LOOP_TOLERANCE_PRIMARY: 5, // Target +-5% for 2km / 5km / 10km loops
  LOOP_TOLERANCE_FALLBACK: 15, // Fallback +-15%
  DEFAULT_TOLERANCE_PERCENT: 5,
  DEFAULT_POINTS: 4, // 3-5 points for round-trip loops

  // Pacing calibration
  DEFAULT_PACE_SEC_PER_KM: 330, // 5 min 30 sec per km (standard urban training pace)
  
  // Rate limiting
  RATE_LIMIT_WINDOW_MS: 60 * 1000, // 1 minute
  RATE_LIMIT_MAX: 20, // 20 route generation requests per minute per trainee

  // Cache settings
  CACHE_TTL_MS: 20 * 60 * 1000, // 20 minutes in-memory caching
  CACHE_MAX_ENTRIES: 250,

  // Feature filters for urban runner safety
  AVOIDABLE_FEATURES: ['steps', 'ferries', 'fords'],
};

export default CARDIO_CONFIG;
