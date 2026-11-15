import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// Configure MapLibre Web Worker URL explicitly for Vite module bundling
if (typeof maplibregl.setWorkerUrl === 'function') {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}
import { useAppTheme } from '../../hooks/useAppTheme.js';
import { CARDIO_MAP_CONFIG, RASTER_FALLBACK_STYLE } from '../../config/cardioMapConfig.js';
import {
  computeDistanceMarkers,
  haversineDistanceMeters,
  autoCloseLoopCheck,
  computePathDistanceMeters,
  interpolatePointAlongPolyline,
  formatDuration,
  toLngLat,
  toLatLng,
  isPlausibleLagosCoords,
  formatGpsAccuracy,
  classifyGpsFix,
  getCameraSettingsForFix,
} from '../../utils/cardioTrackingUtils.js';
import {
  Crosshair,
  Compass,
  Layers,
  Shield,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  AlertCircle,
  RefreshCw,
  X,
  Navigation,
  Undo,
  Trash2,
  Sparkles,
} from 'lucide-react';
import CardioMapSkeleton from './CardioMapSkeleton.jsx';

/**
 * Creates an SVG HTML element for start/finish/custom waypoint markers
 */
const createMarkerElement = ({ label, type = 'waypoint', isDraggable = false }) => {
  const el = document.createElement('div');
  el.className = `cardio-maplibre-marker custom-${type}-marker`;
  const isStartFinish = type === 'start-finish';
  el.style.width = isStartFinish ? '38px' : '28px';
  el.style.height = '28px';
  el.style.cursor = isDraggable ? 'grab' : 'pointer';
  el.style.userSelect = 'none';

  let bg = '#06b6d4'; // cyan for intermediate waypoints
  let text = '#030712'; // dark text
  let border = '#ffffff';

  if (type === 'start') {
    bg = '#10b981'; // emerald
    text = '#ffffff';
  } else if (type === 'finish') {
    bg = '#ea580c'; // primary orange
    text = '#ffffff';
  } else if (type === 'turnaround') {
    bg = '#f59e0b'; // amber
    text = '#030712';
  } else if (type === 'start-finish') {
    bg = 'linear-gradient(135deg, #10b981 48%, #ffffff 48%, #ffffff 52%, #ea580c 52%)';
    text = '#ffffff';
  }

  el.innerHTML = `
    <div style="
      width: 100%;
      height: 100%;
      border-radius: 9999px;
      background: ${bg};
      color: ${text};
      border: 2px solid ${border};
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: ${isStartFinish ? '10px' : '11px'};
      font-weight: 900;
      box-shadow: 0 4px 12px rgba(0,0,0,0.4);
      transition: transform 0.15s ease;
      letter-spacing: ${isStartFinish ? '-0.5px' : '0'};
    ">
      ${label}
    </div>
  `;

  el.addEventListener('mouseenter', () => {
    el.style.transform = 'scale(1.15)';
  });
  el.addEventListener('mouseleave', () => {
    el.style.transform = 'scale(1)';
  });

  return el;
};

/**
 * Creates the pulsing user location GPS puck element
 */
const createUserPuckElement = (isSimulated = false) => {
  const el = document.createElement('div');
  el.className = 'cardio-user-puck-container cardio-custom-marker cardio-runner-marker';
  el.style.position = 'relative';
  el.style.width = '32px';
  el.style.height = '32px';
  el.style.display = 'flex';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.pointerEvents = 'none';

  const color = isSimulated ? '#0284c7' : '#ea580c';
  const haloColor = isSimulated ? 'rgba(56, 189, 248, 0.45)' : 'rgba(234, 88, 12, 0.45)';

  el.innerHTML = `
    <div class="user-puck-halo" style="
      position: absolute;
      width: 28px;
      height: 28px;
      border-radius: 9999px;
      background-color: ${haloColor};
    "></div>
    <div style="
      position: relative;
      width: 14px;
      height: 14px;
      border-radius: 9999px;
      background-color: ${color};
      border: 2.5px solid #ffffff;
      box-shadow: 0 0 10px ${color};
    "></div>
  `;
  return el;
};

/**
 * CardioVectorMap
 * Unified MapLibre GL JS Vector Tile cartography component for Room Zero.
 * Features:
 * - Free OpenFreeMap vector styles (dark & liberty light)
 * - Dynamic style switching on theme change without page reload
 * - Layer hierarchy: Route sits above roads and below street/place labels
 * - Orange route casing, subtle glow, direction markers, and distance milestones
 * - 60fps freehand drawing with requestAnimationFrame
 * - Draggable waypoint reshaping
 * - Cooperative gestures (Ctrl+scroll / 2-finger pan)
 * - User puck with accuracy halo
 * - Safety POIs layer toggle (hospitals, police, pharmacies)
 * - Fullscreen expand mode and responsive desktop layout
 */
const EMPTY_ARRAY = [];

export const CardioVectorMap = ({
  center,
  zoom = CARDIO_MAP_CONFIG.DEFAULT_ZOOM,
  bounds,
  routeData,
  userCoords,
  userAccuracy,
  userHeading,
  isSimulated = false,
  isDrawingMode = false,
  setIsDrawingMode,
  rawStroke = EMPTY_ARRAY,
  setRawStroke,
  waypoints = EMPTY_ARRAY,
  setWaypoints,
  onSnapToRoads,
  isSnapping = false,
  snapError = null,
  onRetrySnap,
  onAcceptStraightLine,
  onClearDrawing,
  onRecenter,
  onSelectStartLocation,
  className = '',
  heightClass = 'h-full min-h-[460px] sm:min-h-[540px]',
  breadcrumbTrail = EMPTY_ARRAY,
  autoFollow = false,
  children,
}) => {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [showSafetyPois, setShowSafetyPois] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrubMeters, setScrubMeters] = useState(null);

  const routeCoords = routeData?.geometry?.coordinates || EMPTY_ARRAY;
  const totalRouteMeters = useMemo(() => {
    if (routeCoords.length < 2) return 0;
    return Math.round(computePathDistanceMeters(routeCoords) || routeData?.distanceMeters || 0);
  }, [routeCoords, routeData?.distanceMeters]);

  useEffect(() => {
    setScrubMeters(null);
  }, [routeData?.routeId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('scrub-point-source')) return;
    if (scrubMeters === null || routeCoords.length < 2) {
      map.getSource('scrub-point-source').setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    const pt = interpolatePointAlongPolyline(routeCoords, scrubMeters);
    map.getSource('scrub-point-source').setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [pt.lng, pt.lat] },
          properties: { distanceMeters: scrubMeters },
        },
      ],
    });
  }, [scrubMeters, routeCoords]);

  // Cartography Fallback Tiers: 1 = Primary Vector, 2 = Alternate Vector, 3 = OSM Raster
  const [activeTier, setActiveTier] = useState(1);
  const activeTierRef = useRef(1);
  const [tileStats, setTileStats] = useState({ ok: 0, failed: 0 });
  const [watchdogTriggered, setWatchdogTriggered] = useState(false);
  const [mapStateDebug, setMapStateDebug] = useState({
    center: [CARDIO_MAP_CONFIG.DEFAULT_CENTER.lng, CARDIO_MAP_CONFIG.DEFAULT_CENTER.lat],
    zoom: zoom || CARDIO_MAP_CONFIG.DEFAULT_ZOOM,
    layerCount: 0,
    webgl: true,
  });

  const theme = useAppTheme();
  const currentThemeRef = useRef(theme);

  // Markers references
  const userPuckMarkerRef = useRef(null);
  const startMarkerRef = useRef(null);
  const finishMarkerRef = useRef(null);
  const turnaroundMarkerRef = useRef(null);
  const waypointMarkersRef = useRef([]);

  // Route data ref for style reload persistence
  const routeDataRef = useRef(routeData);
  useEffect(() => {
    routeDataRef.current = routeData;
  }, [routeData]);

  // Drawing state references for 60fps RAF loop
  const isMouseDownRef = useRef(false);
  const strokeBufferRef = useRef([...rawStroke]);
  const rafIdRef = useRef(null);
  const debounceTimerRef = useRef(null);

  // Keep strokeBufferRef in sync with external rawStroke
  useEffect(() => {
    strokeBufferRef.current = rawStroke || [];
    if (mapRef.current) {
      const source = mapRef.current.getSource('raw-stroke-source');
      if (source) {
        const coords = (rawStroke || []).map((p) => toLngLat(p));
        source.setData({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: coords.length >= 2 ? coords : [],
          },
        });
      }
    }
  }, [rawStroke]);

  // Determine initial coordinates [lng, lat] via strictly typed conversion helper
  const initialCenter = useMemo(() => {
    if (center) {
      return toLngLat(center);
    }
    if (userCoords) {
      return toLngLat(userCoords);
    }
    return [CARDIO_MAP_CONFIG.DEFAULT_CENTER.lng, CARDIO_MAP_CONFIG.DEFAULT_CENTER.lat];
  }, [center, userCoords]);

  /**
   * Finds the first symbol layer id to insert route layers beneath labels
   */
  const getFirstSymbolLayerId = useCallback((map) => {
    try {
      const layers = map.getStyle()?.layers;
      if (!layers) return undefined;
      for (const layer of layers) {
        if (layer.type === 'symbol' && (layer.layout?.['text-field'] || layer.id.includes('label') || layer.id.includes('name'))) {
          return layer.id;
        }
      }
    } catch (e) {}
    return undefined;
  }, []);

  /**
   * Registers all custom GeoJSON sources and layers
   */
  const attachCustomLayers = useCallback(
    (map) => {
      if (!map) return;
      try {
        if (!map.getStyle()) return;
      } catch (e) {
        return;
      }

      const beforeId = getFirstSymbolLayerId(map);
      const isDark = document.documentElement.classList.contains('dark');
      const currentRoute = routeDataRef.current || routeData;
      const routeCoords = currentRoute?.geometry?.coordinates || [];

      // 1. ROUTE SOURCE & LAYERS
      if (!map.getSource('route-source')) {
        map.addSource('route-source', {
          type: 'geojson',
          data: {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: routeCoords,
            },
          },
        });
      } else {
        map.getSource('route-source').setData({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: routeCoords,
          },
        });
      }

      // Route Casing
      if (!map.getLayer('route-casing')) {
        map.addLayer(
          {
            id: 'route-casing',
            type: 'line',
            source: 'route-source',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': isDark ? '#050811' : '#0f172a',
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 6, 15, 9, 18, 13],
              'line-opacity': 0.85,
            },
          },
          beforeId
        );
      }

      // Route Glow
      if (!map.getLayer('route-glow')) {
        map.addLayer(
          {
            id: 'route-glow',
            type: 'line',
            source: 'route-source',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#ea580c',
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4.5, 15, 7.5, 18, 11],
              'line-blur': 2,
              'line-opacity': 0.4,
            },
          },
          beforeId
        );
      }

      // Primary Route Line
      if (!map.getLayer('route-line')) {
        map.addLayer(
          {
            id: 'route-line',
            type: 'line',
            source: 'route-source',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#ea580c',
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 15, 5.5, 18, 8],
              'line-opacity': 0.95,
            },
          },
          beforeId
        );
      }

      // 2. DISTANCE MARKERS SOURCE & LAYER
      if (!map.getSource('distance-markers-source')) {
        const step =
          (currentRoute?.distanceMeters || 0) >
          CARDIO_MAP_CONFIG.DISTANCE_MARKERS.THRESHOLD_ROUTE_METERS
            ? CARDIO_MAP_CONFIG.DISTANCE_MARKERS.LONG_ROUTE_STEP_METERS
            : CARDIO_MAP_CONFIG.DISTANCE_MARKERS.SHORT_ROUTE_STEP_METERS;

        const markersGeo = computeDistanceMarkers(routeCoords, step);
        map.addSource('distance-markers-source', {
          type: 'geojson',
          data: markersGeo,
        });
      } else {
        const step =
          (currentRoute?.distanceMeters || 0) >
          CARDIO_MAP_CONFIG.DISTANCE_MARKERS.THRESHOLD_ROUTE_METERS
            ? CARDIO_MAP_CONFIG.DISTANCE_MARKERS.LONG_ROUTE_STEP_METERS
            : CARDIO_MAP_CONFIG.DISTANCE_MARKERS.SHORT_ROUTE_STEP_METERS;
        const markersGeo = computeDistanceMarkers(routeCoords, step);
        map.getSource('distance-markers-source').setData(markersGeo);
      }

      if (!map.getLayer('distance-markers-circle')) {
        map.addLayer({
          id: 'distance-markers-circle',
          type: 'circle',
          source: 'distance-markers-source',
          paint: {
            'circle-radius': 11,
            'circle-color': isDark ? '#0c1220' : '#ffffff',
            'circle-stroke-color': '#ea580c',
            'circle-stroke-width': 2,
            'circle-opacity': 0.95,
          },
        });
      }

      if (!map.getLayer('distance-markers-label')) {
        map.addLayer({
          id: 'distance-markers-label',
          type: 'symbol',
          source: 'distance-markers-source',
          layout: {
            'text-field': ['get', 'label'],
            'text-size': 10,
            'text-font': ['Noto Sans Regular'],
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          },
          paint: {
            'text-color': isDark ? '#f8fafc' : '#0f172a',
          },
        });
      }

      // 3. RAW FREEHAND DRAWING STROKE SOURCE & LAYERS
      if (!map.getSource('raw-stroke-source')) {
        const rawCoords = (rawStroke || []).map((p) => [
          p.lng !== undefined ? p.lng : p[1],
          p.lat !== undefined ? p.lat : p[0],
        ]);
        map.addSource('raw-stroke-source', {
          type: 'geojson',
          data: {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: rawCoords.length >= 2 ? rawCoords : [],
            },
          },
        });
      }

      if (!map.getLayer('raw-stroke-glow')) {
        map.addLayer(
          {
            id: 'raw-stroke-glow',
            type: 'line',
            source: 'raw-stroke-source',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#06b6d4',
              'line-width': 8,
              'line-blur': 2,
              'line-opacity': 0.35,
            },
          },
          beforeId
        );
      }

      if (!map.getLayer('raw-stroke-line')) {
        map.addLayer(
          {
            id: 'raw-stroke-line',
            type: 'line',
            source: 'raw-stroke-source',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#06b6d4',
              'line-width': 5,
              'line-opacity': 0.95,
            },
          },
          beforeId
        );
      }

      // 3b. LIVE RUNNER COMPLETED TRACK BREADCRUMB SOURCE & LAYER
      if (!map.getSource('breadcrumb-source')) {
        const breadcrumbCoords = (breadcrumbTrail || []).map((p) => [
          p.lng !== undefined ? p.lng : p[1],
          p.lat !== undefined ? p.lat : p[0],
        ]);
        map.addSource('breadcrumb-source', {
          type: 'geojson',
          data: {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: breadcrumbCoords.length >= 2 ? breadcrumbCoords : [],
            },
          },
        });
      }

      if (!map.getLayer('breadcrumb-line')) {
        map.addLayer(
          {
            id: 'breadcrumb-line',
            type: 'line',
            source: 'breadcrumb-source',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#10b981', // emerald green for active run track
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4, 15, 6, 18, 9],
              'line-opacity': 0.95,
            },
          },
          beforeId
        );
      }

      // 4. SAFETY POIs SOURCE & LAYERS
      if (!map.getSource('safety-pois-source')) {
        const features = CARDIO_MAP_CONFIG.SAFETY_POIS.map((poi) => ({
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: poi.coordinates,
          },
          properties: {
            id: poi.id,
            name: poi.name,
            type: poi.type,
            phone: poi.phone,
            address: poi.address,
            note: poi.note,
          },
        }));

        map.addSource('safety-pois-source', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features,
          },
        });
      }

      if (!map.getLayer('safety-pois-circle')) {
        map.addLayer({
          id: 'safety-pois-circle',
          type: 'circle',
          source: 'safety-pois-source',
          minzoom: 13.5,
          layout: {
            visibility: showSafetyPois ? 'visible' : 'none',
          },
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 13.5, 6, 16, 11],
            'circle-color': [
              'match',
              ['get', 'type'],
              'hospital',
              '#ef4444',
              'police',
              '#3b82f6',
              'pharmacy',
              '#10b981',
              '#f59e0b',
            ],
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 2,
            'circle-opacity': 0.95,
          },
        });
      }

      if (!map.getLayer('safety-pois-label')) {
        map.addLayer({
          id: 'safety-pois-label',
          type: 'symbol',
          source: 'safety-pois-source',
          minzoom: 14.5,
          layout: {
            visibility: showSafetyPois ? 'visible' : 'none',
            'text-field': ['get', 'name'],
            'text-size': 10,
            'text-offset': [0, 1.4],
            'text-anchor': 'top',
            'text-font': ['Noto Sans Regular'],
            'text-max-width': 12,
          },
          paint: {
            'text-color': isDark ? '#f1f5f9' : '#0f172a',
            'text-halo-color': isDark ? '#0c1220' : '#ffffff',
            'text-halo-width': 1.5,
          },
        });
      }

      // Safety POI click popup
      map.off('click', 'safety-pois-circle');
      map.on('click', 'safety-pois-circle', (e) => {
        if (!e.features || !e.features[0]) return;
        const props = e.features[0].properties;
        const coordinates = e.features[0].geometry.coordinates.slice();

        new maplibregl.Popup({ offset: 12, closeButton: true })
          .setLngLat(coordinates)
          .setHTML(
            `
            <div style="font-family: inherit; font-size: 11px; padding: 4px; max-width: 200px;">
              <div style="font-weight: bold; text-transform: uppercase; color: ${
                props.type === 'hospital'
                  ? '#ef4444'
                  : props.type === 'police'
                  ? '#3b82f6'
                  : '#10b981'
              }; font-size: 10px; margin-bottom: 2px;">
                ${props.type} // Road Work Safety
              </div>
              <div style="font-weight: 700; font-size: 12px; margin-bottom: 4px;">${props.name}</div>
              <div style="color: #64748b; font-size: 10px; margin-bottom: 4px;">${props.address}</div>
              <div style="font-family: monospace; font-size: 10px; color: #0284c7; margin-bottom: 4px;">📞 ${props.phone}</div>
              <div style="font-size: 9px; color: #94a3b8; font-style: italic;">${props.note}</div>
            </div>
            `
          )
          .addTo(map);
      });

      // Cursor pointer on hover over POIs
      map.on('mouseenter', 'safety-pois-circle', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'safety-pois-circle', () => {
        map.getCanvas().style.cursor = '';
      });

      // 5. INTERACTIVE POLYLINE SCRUB POINT SOURCE & LAYER
      if (!map.getSource('scrub-point-source')) {
        map.addSource('scrub-point-source', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
      }
      if (!map.getLayer('scrub-point-circle')) {
        map.addLayer({
          id: 'scrub-point-circle',
          type: 'circle',
          source: 'scrub-point-source',
          paint: {
            'circle-radius': 8,
            'circle-color': '#06b6d4',
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 2.5,
          },
        });
      }

      map.off('mousemove', 'route-line');
      map.on('mousemove', 'route-line', (e) => {
        const coords = routeDataRef.current?.geometry?.coordinates || [];
        if (coords.length < 2 || !e?.lngLat) return;
        let bestCum = 0;
        let minDist = Infinity;
        let acc = 0;
        for (let i = 0; i < coords.length - 1; i++) {
          const dSeg = haversineDistanceMeters(
            { lat: coords[i][1], lng: coords[i][0] },
            { lat: coords[i + 1][1], lng: coords[i + 1][0] }
          );
          const dCursor = haversineDistanceMeters(
            { lat: e.lngLat.lat, lng: e.lngLat.lng },
            { lat: coords[i + 1][1], lng: coords[i + 1][0] }
          );
          if (dCursor < minDist) {
            minDist = dCursor;
            bestCum = Math.round(acc + dSeg);
          }
          acc += dSeg;
        }
        setScrubMeters(bestCum);
      });
    },
    [routeData, rawStroke, showSafetyPois, getFirstSymbolLayerId]
  );

  const getStyleForTier = useCallback((tier, currentTheme) => {
    const isDark = currentTheme === 'dark';
    if (tier === 1) {
      return isDark ? CARDIO_MAP_CONFIG.STYLES.dark : CARDIO_MAP_CONFIG.STYLES.light;
    }
    if (tier === 2) {
      return isDark ? CARDIO_MAP_CONFIG.STYLES.alternateDark : CARDIO_MAP_CONFIG.STYLES.alternateLight;
    }
    return RASTER_FALLBACK_STYLE;
  }, []);

  const triggerFallback = useCallback((reason) => {
    const nextTier = activeTierRef.current + 1;
    if (nextTier <= 3) {
      console.warn(`[CardioVectorMap] Switching from Tier ${activeTierRef.current} to Tier ${nextTier}. Reason: ${reason}`);
      activeTierRef.current = nextTier;
      setActiveTier(nextTier);
      setWatchdogTriggered(true);
      const isDark = document.documentElement.classList.contains('dark');
      const newStyle = getStyleForTier(nextTier, isDark ? 'dark' : 'light');
      if (mapRef.current) {
        mapRef.current.setStyle(newStyle);
      }
    }
  }, [getStyleForTier]);

  const handleRetryPrimaryBasemap = useCallback(() => {
    setActiveTier(1);
    activeTierRef.current = 1;
    setWatchdogTriggered(false);
    const isDark = document.documentElement.classList.contains('dark');
    const primaryStyle = isDark ? CARDIO_MAP_CONFIG.STYLES.dark : CARDIO_MAP_CONFIG.STYLES.light;
    if (mapRef.current) {
      mapRef.current.setStyle(primaryStyle);
    }
  }, []);

  /**
   * Initializes MapLibre GL map instance
   */
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const isDark = document.documentElement.classList.contains('dark');
    const initialStyleUrl = getStyleForTier(activeTierRef.current, isDark ? 'dark' : 'light');

    try {
      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: initialStyleUrl,
        center: initialCenter,
        zoom: zoom,
        cooperativeGestures: true,
        attributionControl: false, // We render our own compliant attribution bar
      });

      // 8-second watchdog timer: auto-fallback if vector tiles fail to render
      const watchdogTimer = setTimeout(() => {
        if (mapRef.current) {
          const isLoaded = mapRef.current.areTilesLoaded ? mapRef.current.areTilesLoaded() : false;
          const isStyleDone = mapRef.current.isStyleLoaded();
          let roadFeatures = 0;
          try {
            const roadLayers = ['highway_minor', 'highway_major_inner'].filter((id) => mapRef.current.getLayer(id));
            roadFeatures = mapRef.current.queryRenderedFeatures({ layers: roadLayers })?.length || 0;
          } catch (e) {
            roadFeatures = 0;
          }
          if ((!isLoaded || !isStyleDone) && roadFeatures === 0 && activeTierRef.current === 1) {
            console.warn('[CardioVectorMap] Watchdog (8s): Basemap tiles not loaded within 8 seconds. Activating Tier 2/3 fallback.');
            triggerFallback('Watchdog 8s tile load timeout');
          }
        }
      }, 8000);

      const updateDebugState = () => {
        if (!mapRef.current) return;
        const c = mapRef.current.getCenter();
        const z = mapRef.current.getZoom();
        const count = mapRef.current.getStyle()?.layers?.length || 0;
        setMapStateDebug({
          center: [c.lng, c.lat],
          zoom: z,
          layerCount: count,
          webgl: true,
        });
      };

      map.on('styleimagemissing', (e) => {
        const width = 1;
        const height = 1;
        const data = new Uint8Array(4);
        if (!map.hasImage(e.id)) {
          map.addImage(e.id, { width, height, data });
        }
      });

      map.on('load', () => {
        clearTimeout(watchdogTimer);
        setMapLoaded(true);
        setLoadError(null);
        attachCustomLayers(map);
        updateDebugState();
      });

      map.on('style.load', () => {
        setMapLoaded(true);
        setLoadError(null);
        attachCustomLayers(map);
        updateDebugState();
      });

      map.on('data', (e) => {
        if (e.dataType === 'source' && e.isSourceLoaded) {
          setTileStats((prev) => ({ ...prev, ok: prev.ok + 1 }));
          if (e.sourceId === 'openmaptiles') {
            clearTimeout(watchdogTimer);
          }
        }
      });

      map.on('error', (e) => {
        setTileStats((prev) => ({ ...prev, failed: prev.failed + 1 }));
        if (e && e.error && e.error.status === 404) {
          console.warn('[CardioVectorMap] Tile 404:', e.error.message);
        } else if (e && e.error) {
          console.error('[CardioVectorMap] MapLibre error:', e.error);
          if (activeTierRef.current === 1 && (e.error?.message?.includes('Worker') || e.error?.status >= 500)) {
            triggerFallback(e.error.message);
          }
        }
      });

      map.on('moveend', updateDebugState);

      map.on('click', (e) => {
        if (isDrawingMode) return;
        if (onSelectStartLocation) {
          onSelectStartLocation([e.lngLat.lat, e.lngLat.lng]);
        }
      });

      mapRef.current = map;
      if (typeof window !== 'undefined') {
        window.__cardioMap = map;
      }

      // Handle container resize cleanly
      const resizeObserver = new ResizeObserver(() => {
        if (mapRef.current) {
          mapRef.current.resize();
        }
      });
      resizeObserver.observe(mapContainerRef.current);

      return () => {
        clearTimeout(watchdogTimer);
        resizeObserver.disconnect();
        if (mapRef.current) {
          mapRef.current.remove();
          mapRef.current = null;
        }
      };
    } catch (err) {
      console.error('[CardioVectorMap] Initialization failed:', err);
      setLoadError(err.message || 'Failed to initialize vector map');
    }
  }, []); // Run once on mount

  /**
   * Reacts to App Theme Toggle without reloading the page or canvas
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    if (currentThemeRef.current !== theme) {
      currentThemeRef.current = theme;
      const targetStyle = getStyleForTier(activeTierRef.current, theme);
      const onStyleReady = () => {
        attachCustomLayers(map);
      };
      map.once('style.load', onStyleReady);
      map.once('styledata', onStyleReady);
      map.setStyle(targetStyle);
    }
  }, [theme, mapLoaded, getStyleForTier, attachCustomLayers]);

  /**
   * Toggles Safety POIs layer visibility
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const visibility = showSafetyPois ? 'visible' : 'none';
    if (map.getLayer('safety-pois-circle')) {
      map.setLayoutProperty('safety-pois-circle', 'visibility', visibility);
    }
    if (map.getLayer('safety-pois-label')) {
      map.setLayoutProperty('safety-pois-label', 'visibility', visibility);
    }
  }, [showSafetyPois]);

  /**
   * Updates Route Source and Distance Markers on routeData changes
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Ensure custom layers are attached if style is ready but layers haven't attached yet
    if (!map.getSource('route-source')) {
      try {
        attachCustomLayers(map);
      } catch (e) {
        // Style might still be loading initial stylesheet
      }
    }

    const routeCoords = routeData?.geometry?.coordinates || [];

    // Update Route Line Source
    const routeSource = map.getSource('route-source');
    if (routeSource) {
      routeSource.setData({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: routeCoords,
        },
      });
    }

    // Update Distance Markers Source
    const markersSource = map.getSource('distance-markers-source');
    if (markersSource) {
      const step =
        (routeData?.distanceMeters || 0) >
        CARDIO_MAP_CONFIG.DISTANCE_MARKERS.THRESHOLD_ROUTE_METERS
          ? CARDIO_MAP_CONFIG.DISTANCE_MARKERS.LONG_ROUTE_STEP_METERS
          : CARDIO_MAP_CONFIG.DISTANCE_MARKERS.SHORT_ROUTE_STEP_METERS;

      const markersGeo = computeDistanceMarkers(routeCoords, step);
      markersSource.setData(markersGeo);
    }

    // Fit Bounds if route coordinates exist
    if (routeCoords.length >= 2) {
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const bounds = new maplibregl.LngLatBounds();
      routeCoords.forEach((c) => bounds.extend(c));

      map.fitBounds(bounds, {
        padding: { top: 60, bottom: 60, left: 60, right: 60 },
        duration: prefersReducedMotion ? 0 : 1000,
        essential: true,
      });
    }
  }, [routeData]);

  /**
   * Updates Live Runner Breadcrumb Trail Source and handles camera auto-follow
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const source = map.getSource('breadcrumb-source');
    if (source && Array.isArray(breadcrumbTrail)) {
      const coords = breadcrumbTrail.map((p) => [
        p.lng !== undefined ? p.lng : p[1],
        p.lat !== undefined ? p.lat : p[0],
      ]);
      source.setData({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: coords.length >= 2 ? coords : [],
        },
      });
    }

    // Auto-follow active runner position if enabled
    if (autoFollow && userCoords && Array.isArray(userCoords) && userCoords.length >= 2) {
      map.easeTo({
        center: [userCoords[1], userCoords[0]],
        duration: 600,
        essential: false,
      });
    }
  }, [breadcrumbTrail, autoFollow, userCoords]);

  /**
   * Updates Start, Turnaround, and Finish HTML Markers
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const routeCoords = routeData?.geometry?.coordinates;
    if (routeCoords && routeCoords.length >= 2) {
      const startCoord = routeCoords[0];
      const endCoord = routeCoords[routeCoords.length - 1];
      const distStartToEnd = haversineDistanceMeters(
        { lat: startCoord[1], lng: startCoord[0] },
        { lat: endCoord[1], lng: endCoord[0] }
      );
      const isCoLocated = distStartToEnd < 25; // Loop or Out & Back starts and finishes at same spot

      // Clean up previous markers before re-creating
      if (startMarkerRef.current) {
        startMarkerRef.current.remove();
        startMarkerRef.current = null;
      }
      if (finishMarkerRef.current) {
        finishMarkerRef.current.remove();
        finishMarkerRef.current = null;
      }
      if (turnaroundMarkerRef.current) {
        turnaroundMarkerRef.current.remove();
        turnaroundMarkerRef.current = null;
      }

      if (isCoLocated) {
        // Co-located Start & Finish: Render distinct S/F badge
        const el = createMarkerElement({ label: 'S/F', type: 'start-finish' });
        startMarkerRef.current = new maplibregl.Marker({ element: el })
          .setLngLat(startCoord)
          .addTo(map);
      } else {
        // Separate Start and Finish points
        const startEl = createMarkerElement({ label: 'S', type: 'start' });
        startMarkerRef.current = new maplibregl.Marker({ element: startEl })
          .setLngLat(startCoord)
          .addTo(map);

        const finishEl = createMarkerElement({ label: 'F', type: 'finish' });
        finishMarkerRef.current = new maplibregl.Marker({ element: finishEl })
          .setLngLat(endCoord)
          .addTo(map);
      }

      // If Out & Back route, render Turnaround marker 'T' (amber)
      if (routeData.mode === 'out-and-back') {
        let turnaroundCoord = routeData.turnaroundPoint;
        if (!turnaroundCoord) {
          const midIdx = routeData.turnaroundIndex || Math.floor(routeCoords.length / 2);
          turnaroundCoord = routeCoords[midIdx];
        }
        if (turnaroundCoord) {
          const tEl = createMarkerElement({ label: 'T', type: 'turnaround' });
          turnaroundMarkerRef.current = new maplibregl.Marker({ element: tEl })
            .setLngLat(turnaroundCoord)
            .addTo(map);
        }
      }
    } else {
      if (startMarkerRef.current) {
        startMarkerRef.current.remove();
        startMarkerRef.current = null;
      }
      if (finishMarkerRef.current) {
        finishMarkerRef.current.remove();
        finishMarkerRef.current = null;
      }
      if (turnaroundMarkerRef.current) {
        turnaroundMarkerRef.current.remove();
        turnaroundMarkerRef.current = null;
      }
    }
  }, [routeData, mapLoaded]);

  /**
   * Updates Draggable Waypoint Handles (for custom path mode)
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Clear existing waypoint markers
    waypointMarkersRef.current.forEach((m) => m.remove());
    waypointMarkersRef.current = [];

    if (!Array.isArray(waypoints) || waypoints.length === 0) return;

    waypoints.forEach((wp, index) => {
      const isStart = index === 0;
      const isEnd = index === waypoints.length - 1;
      const label = isStart ? 'S' : isEnd ? 'F' : `${index + 1}`;
      const type = isStart ? 'start' : isEnd ? 'finish' : 'waypoint';

      const el = createMarkerElement({ label, type, isDraggable: true });
      const coord = [wp.lng !== undefined ? wp.lng : wp[1], wp.lat !== undefined ? wp.lat : wp[0]];

      const marker = new maplibregl.Marker({ element: el, draggable: true })
        .setLngLat(coord)
        .addTo(map);

      marker.on('dragend', () => {
        const newLngLat = marker.getLngLat();
        const updated = [...waypoints];
        updated[index] = { lat: newLngLat.lat, lng: newLngLat.lng };
        setWaypoints?.(updated);

        // Debounced road snapping (~320ms)
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
          onSnapToRoads?.(updated, { skipRDP: true });
        }, 320);
      });

      waypointMarkersRef.current.push(marker);
    });

    return () => {
      waypointMarkersRef.current.forEach((m) => m.remove());
      waypointMarkersRef.current = [];
    };
  }, [waypoints, setWaypoints, onSnapToRoads, mapLoaded]);

  /**
   * Updates User Location GPS Puck
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userCoords) {
      if (userPuckMarkerRef.current) {
        userPuckMarkerRef.current.remove();
        userPuckMarkerRef.current = null;
      }
      return;
    }

    const lngLat = [userCoords[1], userCoords[0]];

    if (!userPuckMarkerRef.current) {
      const el = createUserPuckElement(isSimulated);
      userPuckMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat(lngLat)
        .addTo(map);
    } else {
      userPuckMarkerRef.current.setLngLat(lngLat);
    }
  }, [userCoords, isSimulated, mapLoaded]);

  /**
   * Freehand Drawing Interaction Layer (60fps requestAnimationFrame)
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (isDrawingMode) {
      // Disable standard map dragging & gestures during drawing
      map.dragPan.disable();
      map.scrollZoom.disable();
      map.boxZoom.disable();
      map.doubleClickZoom.disable();
      map.touchZoomRotate.disable();
      map.getCanvas().style.cursor = 'crosshair';
    } else {
      map.dragPan.enable();
      map.scrollZoom.enable();
      map.boxZoom.enable();
      map.doubleClickZoom.enable();
      map.touchZoomRotate.enable();
      map.getCanvas().style.cursor = '';
      return;
    }

    const container = mapContainerRef.current;
    if (!container) return;

    const handlePointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      isMouseDownRef.current = true;

      const rect = container.getBoundingClientRect();
      const point = [e.clientX - rect.left, e.clientY - rect.top];
      const lngLat = map.unproject(point);

      strokeBufferRef.current = [
        ...strokeBufferRef.current,
        { lat: lngLat.lat, lng: lngLat.lng },
      ];

      // Update source immediately
      updateStrokeGeoJson();
    };

    const handlePointerMove = (e) => {
      if (!isMouseDownRef.current) return;

      const rect = container.getBoundingClientRect();
      const point = [e.clientX - rect.left, e.clientY - rect.top];
      const lngLat = map.unproject(point);

      const buf = strokeBufferRef.current;
      if (buf.length > 0) {
        const last = buf[buf.length - 1];
        const dist = haversineDistanceMeters(last, lngLat);
        if (dist >= 2.0) {
          buf.push({ lat: lngLat.lat, lng: lngLat.lng });
          scheduleRafUpdate();
        }
      } else {
        buf.push({ lat: lngLat.lat, lng: lngLat.lng });
        scheduleRafUpdate();
      }
    };

    const handlePointerUp = () => {
      if (!isMouseDownRef.current) return;
      isMouseDownRef.current = false;

      // Auto-close check if stroke ends meet
      const autoClosed = autoCloseLoopCheck(strokeBufferRef.current, 80);
      if (autoClosed.isClosed) {
        strokeBufferRef.current = autoClosed.points;
        updateStrokeGeoJson();
      }

      setRawStroke?.([...strokeBufferRef.current]);
    };

    const scheduleRafUpdate = () => {
      if (rafIdRef.current) return;
      rafIdRef.current = requestAnimationFrame(() => {
        updateStrokeGeoJson();
        rafIdRef.current = null;
      });
    };

    const updateStrokeGeoJson = () => {
      if (!map) return;
      const source = map.getSource('raw-stroke-source');
      if (source) {
        const coords = strokeBufferRef.current.map((p) => [p.lng, p.lat]);
        source.setData({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: coords.length >= 2 ? coords : [],
          },
        });
      }
    };

    const canvas = map.getCanvas();
    if (canvas) {
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('mousedown', handlePointerDown);
    }
    container.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('mouseup', handlePointerUp);

    return () => {
      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('mousedown', handlePointerDown);
      }
      container.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('mouseup', handlePointerUp);
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isDrawingMode, setRawStroke]);

  // Recenter Handler
  const handleRecenterClick = () => {
    if (!mapRef.current) return;
    const target = userCoords
      ? [userCoords[1], userCoords[0]]
      : [CARDIO_MAP_CONFIG.DEFAULT_CENTER.lng, CARDIO_MAP_CONFIG.DEFAULT_CENTER.lat];

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    mapRef.current.flyTo({
      center: target,
      zoom: 15.5,
      duration: prefersReducedMotion ? 0 : 1200,
      essential: true,
    });
    onRecenter?.();
  };

  // Reset North Handler
  const handleResetNorth = () => {
    if (!mapRef.current) return;
    mapRef.current.resetNorthPitch({ duration: 600 });
  };

  // Zoom handlers
  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };
  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  // Toggle Fullscreen / Expand Mode
  const toggleFullscreen = () => {
    setIsFullscreen((prev) => !prev);
    setTimeout(() => {
      mapRef.current?.resize();
    }, 100);
  };

  return (
    <div
      className={`relative w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#070a12] shadow-card transition-all ${
        isFullscreen
          ? 'fixed inset-4 z-50 rounded-2xl border-orange-500/40 shadow-2xl h-[calc(100vh-2rem)]'
          : `${heightClass} ${className}`
      }`}
      data-testid="cardio-vector-map-root"
    >
      {/* SKELETON / LOADING OVERLAY */}
      {!mapLoaded && !loadError && (
        <div className="absolute inset-0 z-30 pointer-events-none transition-opacity duration-300">
          <CardioMapSkeleton />
        </div>
      )}

      {/* ERROR FALLBACK BANNER */}
      {loadError && (
        <div
          data-testid="map-load-error-banner"
          className="absolute inset-0 z-30 bg-slate-900/90 flex flex-col items-center justify-center p-6 text-center text-white space-y-3"
        >
          <AlertCircle className="w-8 h-8 text-rose-500" />
          <div className="font-mono text-sm font-bold uppercase tracking-wider text-rose-400">
            Vector Tile Service Interrupted
          </div>
          <p className="text-xs text-slate-400 max-w-sm">
            Unable to stream vector cartography from OpenFreeMap. Please check internet connection or retry.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Reload Map Cartography
          </button>
        </div>
      )}

      {/* MAPLIBRE GL CONTAINER */}
      <div
        ref={mapContainerRef}
        data-testid="maplibre-gl-container"
        className="w-full h-full cardio-map-container"
        style={{ touchAction: isDrawingMode ? 'none' : 'auto' }}
      />

      {/* FLOATING DRAWING CONTROLS OVERLAY (When drawing mode active) */}
      {isDrawingMode && (
        <div
          data-testid="drawing-controls-overlay"
          className="absolute top-4 left-4 right-16 z-20 p-2.5 rounded-xl bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-cyan-500/50 shadow-xl flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
        >
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
            <span className="font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wider text-[11px]">
              Drawing Mode Active
            </span>
            <span
              className="text-[11px] text-slate-500 dark:text-slate-400 font-bold"
              data-testid="live-stroke-length"
            >
              {(computePathDistanceMeters(rawStroke) / 1000).toFixed(2)} km (
              {Math.round(computePathDistanceMeters(rawStroke))} m)
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="draw-undo-btn"
              onClick={() => {
                const updated = strokeBufferRef.current.slice(0, -1);
                strokeBufferRef.current = updated;
                setRawStroke?.(updated);
              }}
              disabled={rawStroke.length === 0}
              className="px-2.5 py-1 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold uppercase transition-colors disabled:opacity-40"
              title="Undo last stroke point"
            >
              Undo
            </button>
            <button
              type="button"
              data-testid="draw-clear-btn"
              onClick={() => {
                strokeBufferRef.current = [];
                setRawStroke?.([]);
                onClearDrawing?.();
              }}
              disabled={rawStroke.length === 0}
              className="px-2.5 py-1 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-bold uppercase transition-colors disabled:opacity-40"
              title="Clear drawn stroke"
            >
              Clear
            </button>
            <button
              type="button"
              data-testid="draw-snap-btn"
              onClick={() => onSnapToRoads?.(rawStroke)}
              disabled={rawStroke.length < 2 || isSnapping}
              className="px-3 py-1 min-h-[36px] rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold uppercase tracking-wider shadow-sm transition-all disabled:opacity-50 flex items-center gap-1"
              title="Snap drawn stroke to walkable roads"
            >
              {isSnapping ? 'Snapping...' : 'Snap to Roads'}
            </button>
            <button
              type="button"
              data-testid="draw-cancel-btn"
              onClick={() => setIsDrawingMode?.(false)}
              className="p-1 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              title="Exit drawing mode"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* NON-MODAL SNAPPING WARNING (Phase 2 integration) */}
      {snapError && (
        <div
          data-testid="snap-error-toast"
          className="absolute bottom-16 left-4 right-4 z-20 p-3 rounded-xl bg-amber-500/10 dark:bg-amber-950/80 backdrop-blur-md border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3 shadow-lg"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="font-mono text-[11px]">{snapError}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="snap-retry-btn"
              onClick={onRetrySnap}
              className="px-2.5 py-1 min-h-[34px] rounded-lg bg-amber-600 text-white font-mono text-[11px] font-bold uppercase"
            >
              Retry Snapping
            </button>
            <button
              type="button"
              data-testid="snap-straight-line-btn"
              onClick={onAcceptStraightLine}
              className="px-2.5 py-1 min-h-[34px] rounded-lg border border-amber-500/40 text-amber-800 dark:text-amber-300 font-mono text-[11px] font-bold uppercase hover:bg-amber-500/20"
            >
              Run as Drawn (Straight-line)
            </button>
          </div>
        </div>
      )}

      {/* DEV-ONLY CARTOGRAPHY TELEMETRY STRIP (Step 4 Requirement) */}
      {import.meta.env.DEV && (
        <div
          data-testid="cardio-dev-debug-strip"
          className="absolute top-4 left-4 z-20 pointer-events-auto bg-slate-900/90 text-slate-300 border border-slate-700/80 rounded-lg px-2.5 py-1.5 font-mono text-[9px] shadow-lg backdrop-blur-md max-w-[280px] space-y-0.5 select-none"
        >
          <div className="flex items-center justify-between text-[10px] font-bold text-white border-b border-slate-700/60 pb-0.5">
            <span>MAP DEBUG // TIER {activeTier}</span>
            <span className={mapLoaded ? 'text-emerald-400' : 'text-amber-400'}>
              {mapLoaded ? 'LOADED' : 'PENDING'}
            </span>
          </div>
          <div>TILES: OK {tileStats.ok} | FAIL {tileStats.failed}</div>
          <div>
            CENTER: {mapStateDebug.center[0].toFixed(4)}°E, {mapStateDebug.center[1].toFixed(4)}°N
          </div>
          <div>ZOOM: {mapStateDebug.zoom.toFixed(2)} | LAYERS: {mapStateDebug.layerCount}</div>
          <div className="text-[8px] text-slate-400">
            BASEMAP: {activeTier === 1 ? 'OpenFreeMap Vector' : activeTier === 2 ? 'Alternate Vector' : 'OSM Raster Fallback'}
          </div>
        </div>
      )}

      {/* MAP FALLBACK ALERT BANNER (Step 4 Watchdog & Fallback Tier) */}
      {(watchdogTriggered || activeTier > 1) && (
        <div
          data-testid="cardio-map-fallback-banner"
          className="absolute top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-auto bg-amber-950/90 text-amber-200 border border-amber-600/80 rounded-xl px-3.5 py-2 font-sans text-xs shadow-xl backdrop-blur-md flex items-center gap-2.5 animate-in fade-in"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {activeTier === 3
              ? 'Vector service unavailable — operating on OSM Raster Fallback'
              : 'Vector tiles delayed — alternate basemap active'}
          </span>
          <button
            type="button"
            data-testid="retry-primary-basemap-btn"
            onClick={handleRetryPrimaryBasemap}
            className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-mono text-[10px] font-bold uppercase transition-colors"
          >
            Retry Primary
          </button>
        </div>
      )}

      {/* FLOATING HIGH-TECH MAP CONTROLS (Right Side) */}
      <div className="absolute top-4 right-4 z-20 flex flex-col gap-2">
        {/* Recenter / Locate Button (44px target) */}
        <button
          type="button"
          data-testid="cardio-recenter-btn"
          onClick={handleRecenterClick}
          className="w-11 h-11 rounded-xl bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shadow-md flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 active:scale-95"
          title="Recenter Map on Trainee Position"
          aria-label="Recenter Map"
        >
          <Crosshair className="w-5 h-5 text-orange-500" />
        </button>

        {/* Reset North / Compass Button */}
        <button
          type="button"
          data-testid="cardio-compass-btn"
          onClick={handleResetNorth}
          className="w-11 h-11 rounded-xl bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shadow-md flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 active:scale-95"
          title="Reset Map North Orientation"
          aria-label="Reset North"
        >
          <Compass className="w-5 h-5 text-cyan-500" />
        </button>

        {/* Safety POIs Toggle Button */}
        <button
          type="button"
          data-testid="cardio-safety-pois-btn"
          onClick={() => setShowSafetyPois((prev) => !prev)}
          className={`w-11 h-11 rounded-xl backdrop-blur-md border shadow-md flex items-center justify-center transition-all focus:outline-none focus:ring-2 focus:ring-orange-500 active:scale-95 ${
            showSafetyPois
              ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-500'
              : 'bg-white/95 dark:bg-[#0c1220]/95 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
          }`}
          title={showSafetyPois ? 'Hide Safety POIs (Hospitals & Police)' : 'Show Safety POIs (Hospitals & Police)'}
          aria-label="Toggle Safety POIs"
        >
          <Shield className="w-5 h-5" />
        </button>

        {/* Zoom In / Zoom Out Controls */}
        <div className="flex flex-col rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md shadow-md">
          <button
            type="button"
            data-testid="cardio-zoom-in-btn"
            onClick={handleZoomIn}
            className="w-11 h-10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors border-b border-slate-200 dark:border-slate-800"
            title="Zoom In"
            aria-label="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="cardio-zoom-out-btn"
            onClick={handleZoomOut}
            className="w-11 h-10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>

        {/* Fullscreen / Expand Toggle */}
        <button
          type="button"
          data-testid="cardio-fullscreen-btn"
          onClick={toggleFullscreen}
          className="w-11 h-11 rounded-xl bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shadow-md flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 active:scale-95"
          title={isFullscreen ? 'Exit Fullscreen Map' : 'Expand Map to Fullscreen'}
          aria-label="Toggle Fullscreen Map"
        >
          {isFullscreen ? <Minimize2 className="w-5 h-5 text-orange-500" /> : <Maximize2 className="w-5 h-5" />}
        </button>
      </div>

      {/* INTERACTIVE POLYLINE DISTANCE SCRUB TOOLTIP BAR */}
      {!isDrawingMode && totalRouteMeters > 0 && routeCoords.length >= 2 && (
        <div
          data-testid="cardio-route-scrub-bar"
          className="absolute bottom-12 left-3 right-3 sm:left-4 sm:right-auto sm:w-80 z-20 pointer-events-auto bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 shadow-lg space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="font-bold text-cyan-600 dark:text-cyan-400">
              {scrubMeters !== null
                ? `📍 ${(scrubMeters / 1000).toFixed(2)} / ${(totalRouteMeters / 1000).toFixed(2)} km`
                : `📏 Route: ${(totalRouteMeters / 1000).toFixed(2)} km`}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {scrubMeters !== null
                ? `Est. ${formatDuration(Math.round((scrubMeters / 1000) * 330))}`
                : routeData?.provider
                ? `${routeData.provider}`
                : 'Drag to inspect'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={totalRouteMeters}
            step={Math.max(25, Math.round(totalRouteMeters / 100))}
            value={scrubMeters ?? 0}
            onChange={(e) => setScrubMeters(Number(e.target.value))}
            aria-label="Scrub distance along route polyline"
            className="w-full accent-cyan-500 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg cursor-pointer"
          />
        </div>
      )}

      {/* CHILDREN OVERLAYS (Distance HUD, Telemetry Pill, etc.) */}
      {children}

      {/* COMPLIANT VECTOR CARTOGRAPHY ATTRIBUTION BAR */}
      <div className="absolute bottom-1 right-2 z-10 pointer-events-auto text-[9px] font-mono text-slate-400/80 dark:text-slate-500/80 flex items-center gap-1 select-none bg-white/60 dark:bg-slate-950/60 backdrop-blur-xs px-2 py-0.5 rounded">
        <span>©</span>
        <a
          href="https://openfreemap.org"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline hover:text-sky-400"
        >
          OpenFreeMap
        </a>
        <span>•</span>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline hover:text-sky-400"
        >
          OpenStreetMap
        </a>
      </div>
    </div>
  );
};

export default CardioVectorMap;
