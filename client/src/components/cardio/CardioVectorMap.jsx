import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// Configure MapLibre Web Worker URL explicitly for Vite module bundling
if (typeof maplibregl.setWorkerUrl === 'function') {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}
import { useAppTheme } from '../../hooks/useAppTheme.js';
import {
  CARDIO_MAP_CONFIG,
  RASTER_FALLBACK_STYLE,
  createOfflineFallbackStyle,
} from '../../config/cardioMapConfig.js';
import {
  haversineDistanceMeters,
  autoCloseLoopCheck,
  computePathDistanceMeters,
  interpolatePointAlongPolyline,
  formatDuration,
  toLngLat,
} from '../../utils/cardioTrackingUtils.js';
import {
  computeExactKmPoints,
  computeDirectionChevrons,
  layoutKmPointersForViewport,
} from '../../utils/cardioKmMarkers.js';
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
 * Creates the pulsing user location GPS puck element with directional heading cone
 */
const createUserPuckElement = (isSimulated = false) => {
  const el = document.createElement('div');
  el.className = 'cardio-user-puck-container cardio-custom-marker cardio-runner-marker';
  el.style.position = 'relative';
  el.style.width = '36px';
  el.style.height = '36px';
  el.style.display = 'flex';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.pointerEvents = 'none';

  const color = isSimulated ? '#0284c7' : '#ea580c';
  const haloColor = isSimulated ? 'rgba(56, 189, 248, 0.45)' : 'rgba(234, 88, 12, 0.45)';

  el.innerHTML = `
    <div class="user-puck-heading-cone" style="
      position: absolute;
      inset: 0;
      display: none;
      align-items: flex-start;
      justify-content: center;
      pointer-events: none;
      transform-origin: center center;
    ">
      <div style="
        width: 0;
        height: 0;
        margin-top: -2px;
        border-left: 6px solid transparent;
        border-right: 6px solid transparent;
        border-bottom: 11px solid ${color};
        filter: drop-shadow(0 0 3px rgba(255,255,255,0.85));
      "></div>
    </div>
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
 * Generates high-DPI 2x canvas ImageData for crisp km pointer pill badges (font-glyph independent)
 */
const buildKmPillImageData = (labelText, leg = 'loop', isDark = true) => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = '800 22px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.font = font;
  const textWidth = Math.ceil(ctx.measureText(labelText).width);
  const w = Math.max(82, textWidth + 28);
  const h = 44;
  canvas.width = w;
  canvas.height = h;

  let fill = isDark ? '#0b1220' : '#ffffff';
  let stroke = '#f97316';
  let text = isDark ? '#f8fafc' : '#0f172a';
  if (leg === 'return') {
    fill = isDark ? '#082f49' : '#f0f9ff';
    stroke = isDark ? '#38bdf8' : '#0284c7';
    text = isDark ? '#e0f2fe' : '#0c4a6e';
  } else if (leg === 'free') {
    fill = isDark ? '#052e16' : '#ecfdf5';
    stroke = isDark ? '#34d399' : '#059669';
    text = isDark ? '#ecfdf5' : '#064e3b';
  }

  const r = 18;
  const pad = 3;
  const rw = w - pad * 2;
  const rh = h - pad * 2;
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(pad + rw - r, pad);
  ctx.quadraticCurveTo(pad + rw, pad, pad + rw, pad + r);
  ctx.lineTo(pad + rw, pad + rh - r);
  ctx.quadraticCurveTo(pad + rw, pad + rh, pad + rw - r, pad + rh);
  ctx.lineTo(pad + r, pad + rh);
  ctx.quadraticCurveTo(pad, pad + rh, pad, pad + rh - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.lineWidth = 3;
  ctx.strokeStyle = stroke;
  ctx.stroke();

  ctx.font = font;
  ctx.fillStyle = text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelText, w / 2, h / 2 + 1);

  return ctx.getImageData(0, 0, w, h);
};

/**
 * Generates crisp 2x directional chevron icon pointing North (rotated by road bearing)
 */
const buildChevronImageData = (isDark = true) => {
  const canvas = document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 36;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 36, 36);
  ctx.beginPath();
  ctx.moveTo(18, 6);
  ctx.lineTo(29, 27);
  ctx.lineTo(18, 21);
  ctx.lineTo(7, 27);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = isDark ? '#050811' : '#0f172a';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  return ctx.getImageData(0, 0, 36, 36);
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
  routeMode = null,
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
  onUserDragMap,
  className = '',
  heightClass = 'h-full min-h-[460px] sm:min-h-[540px]',
  breadcrumbTrail = EMPTY_ARRAY,
  autoFollow = false,
  isLiveMode = false,
  fullscreenHud = null,
  onFullscreenChange,
  children,
}) => {
  const rootContainerRef = useRef(null);
  const fullscreenHistoryPushedRef = useRef(false);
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

  // Markers & dynamic layout refs
  const userPuckMarkerRef = useRef(null);
  const startMarkerRef = useRef(null);
  const finishMarkerRef = useRef(null);
  const turnaroundMarkerRef = useRef(null);
  const waypointMarkersRef = useRef([]);
  const tileFailCountRef = useRef(0);
  const tileOkCountRef = useRef(0);
  const pointerRafRef = useRef(null);

  // Latest-state refs for MapLibre event callbacks
  const routeDataRef = useRef(routeData);
  const routeModeRef = useRef(routeMode);
  const breadcrumbTrailRef = useRef(breadcrumbTrail);
  const userCoordsRef = useRef(userCoords);
  const isDrawingModeRef = useRef(isDrawingMode);
  const onSelectStartLocationRef = useRef(onSelectStartLocation);
  const onUserDragMapRef = useRef(onUserDragMap);

  useEffect(() => {
    routeDataRef.current = routeData;
  }, [routeData]);
  useEffect(() => {
    routeModeRef.current = routeMode;
  }, [routeMode]);
  useEffect(() => {
    breadcrumbTrailRef.current = breadcrumbTrail;
  }, [breadcrumbTrail]);
  useEffect(() => {
    userCoordsRef.current = userCoords;
  }, [userCoords]);
  useEffect(() => {
    isDrawingModeRef.current = isDrawingMode;
  }, [isDrawingMode]);
  useEffect(() => {
    onSelectStartLocationRef.current = onSelectStartLocation;
  }, [onSelectStartLocation]);
  useEffect(() => {
    onUserDragMapRef.current = onUserDragMap;
  }, [onUserDragMap]);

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
   * Finds the first road/place label symbol layer id that sits above all fill/building layers
   */
  const getFirstSymbolLayerId = useCallback((map) => {
    try {
      const layers = map.getStyle()?.layers;
      if (!layers) return undefined;
      let lastFillIdx = -1;
      for (let i = 0; i < layers.length; i++) {
        if (layers[i].type === 'fill' || layers[i].type === 'fill-extrusion') {
          lastFillIdx = i;
        }
      }
      for (let i = Math.max(0, lastFillIdx + 1); i < layers.length; i++) {
        const layer = layers[i];
        if (
          layer.type === 'symbol' &&
          !layer.id.startsWith('route-') &&
          !layer.id.startsWith('km-') &&
          !layer.id.startsWith('safety-') &&
          (layer.layout?.['text-field'] || layer.id.includes('label') || layer.id.includes('name'))
        ) {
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

      // 2. DIRECTION CHEVRONS & COLLISION-CLEARED KM POINTERS SOURCES & LAYERS
      const emptyFc = { type: 'FeatureCollection', features: [] };

      if (!map.getSource('route-chevrons-source')) {
        map.addSource('route-chevrons-source', { type: 'geojson', data: emptyFc });
      }
      if (!map.getSource('km-leaders-source')) {
        map.addSource('km-leaders-source', { type: 'geojson', data: emptyFc });
      }
      if (!map.getSource('km-anchors-source')) {
        map.addSource('km-anchors-source', { type: 'geojson', data: emptyFc });
      }
      if (!map.getSource('km-pills-source')) {
        map.addSource('km-pills-source', { type: 'geojson', data: emptyFc });
      }

      const chevronImgId = isDark ? 'route-chevron-dark' : 'route-chevron-light';
      if (!map.hasImage(chevronImgId)) {
        const chevImg = buildChevronImageData(isDark);
        map.addImage(chevronImgId, chevImg, { pixelRatio: 2 });
      }

      if (!map.getLayer('route-chevrons-layer')) {
        map.addLayer({
          id: 'route-chevrons-layer',
          type: 'symbol',
          source: 'route-chevrons-source',
          layout: {
            'icon-image': ['get', 'iconId'],
            'icon-rotate': ['get', 'bearing'],
            'icon-rotation-alignment': 'map',
            'icon-size': ['get', 'scale'],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
      }

      if (!map.getLayer('km-leaders-layer')) {
        map.addLayer({
          id: 'km-leaders-layer',
          type: 'line',
          source: 'km-leaders-source',
          layout: {
            'line-cap': 'round',
          },
          paint: {
            'line-color': isDark ? 'rgba(248, 250, 252, 0.55)' : 'rgba(15, 23, 42, 0.45)',
            'line-width': 1.5,
          },
        });
      }

      if (!map.getLayer('km-anchors-layer')) {
        map.addLayer({
          id: 'km-anchors-layer',
          type: 'circle',
          source: 'km-anchors-source',
          paint: {
            'circle-radius': ['get', 'dotRadius'],
            'circle-color': [
              'match',
              ['get', 'leg'],
              'return',
              isDark ? '#38bdf8' : '#0284c7',
              'free',
              '#10b981',
              '#ffffff',
            ],
            'circle-stroke-color': [
              'match',
              ['get', 'leg'],
              'return',
              isDark ? '#082f49' : '#0369a1',
              'free',
              '#059669',
              '#ea580c',
            ],
            'circle-stroke-width': 2,
          },
        });
      }

      if (!map.getLayer('km-pills-layer')) {
        map.addLayer({
          id: 'km-pills-layer',
          type: 'symbol',
          source: 'km-pills-source',
          layout: {
            'icon-image': ['get', 'iconId'],
            'icon-size': ['get', 'scale'],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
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
          map.getLayer('route-chevrons-layer') ? 'route-chevrons-layer' : beforeId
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
      map.off('mouseenter', 'safety-pois-circle');
      map.off('mouseleave', 'safety-pois-circle');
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
    if (tier === 3) {
      return RASTER_FALLBACK_STYLE;
    }
    return createOfflineFallbackStyle(isDark);
  }, []);

  const updateDynamicPointers = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    try {
      if (!map.getSource('km-pills-source') || !map.getSource('route-chevrons-source')) {
        return;
      }
    } catch {
      return;
    }

    const isDark = document.documentElement.classList.contains('dark');
    const currentRoute = routeDataRef.current;
    const plannedCoords = currentRoute?.geometry?.coordinates || [];
    const breadcrumbs = (breadcrumbTrailRef.current || [])
      .map((p) =>
        Array.isArray(p) ? [Number(p[0]), Number(p[1])] : [Number(p.lng), Number(p.lat)]
      )
      .filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));

    const usingPlanned = plannedCoords.length >= 2;
    const sourceCoords = usingPlanned ? plannedCoords : breadcrumbs;
    const effectiveMode = usingPlanned
      ? currentRoute?.mode || routeModeRef.current || 'loop'
      : 'free';

    const emptyFc = { type: 'FeatureCollection', features: [] };
    if (sourceCoords.length < 2) {
      map.getSource('km-anchors-source')?.setData(emptyFc);
      map.getSource('km-leaders-source')?.setData(emptyFc);
      map.getSource('km-pills-source')?.setData(emptyFc);
      map.getSource('route-chevrons-source')?.setData(emptyFc);
      if (typeof window !== 'undefined') {
        window.__cardioMarkerMetrics = {
          mode: effectiveMode,
          zoom: Number((map.getZoom?.() || 15).toFixed(2)),
          stepKm: 1,
          totalDistanceKm: 0,
          visibleMarkers: [],
          visibleCount: 0,
          chevronsCount: 0,
          minPairwisePx: null,
          minObstaclePx: null,
          minChevronKmPx: null,
          allClear48px: true,
          startFinishMerged: false,
          activeTier: activeTierRef.current,
        };
      }
      return;
    }

    const totalDistKm =
      ((usingPlanned && currentRoute?.distanceMeters) ||
        computePathDistanceMeters(sourceCoords)) / 1000;
    const zoom = map.getZoom ? map.getZoom() : 15;
    const turnaroundIdx = usingPlanned ? currentRoute?.turnaroundIndex ?? null : null;

    const candidates = computeExactKmPoints(sourceCoords, {
      mode: effectiveMode,
      turnaroundIndex: turnaroundIdx,
      stepMeters: 1000,
    });
    const chevrons = computeDirectionChevrons(sourceCoords, {
      zoom,
      mode: effectiveMode,
      turnaroundIndex: turnaroundIdx,
    });

    const startCoord = sourceCoords[0];
    const endCoord = sourceCoords[sourceCoords.length - 1];
    const distStartEnd = haversineDistanceMeters(
      { lat: startCoord[1], lng: startCoord[0] },
      { lat: endCoord[1], lng: endCoord[0] }
    );
    const isCoLocated = usingPlanned && (effectiveMode === 'loop' || distStartEnd < 50);

    const obstacles = [];
    if (usingPlanned) {
      if (isCoLocated) {
        obstacles.push({ kind: 'start-finish', coordinates: startCoord, minSpacingPx: 48 });
      } else {
        obstacles.push({ kind: 'start', coordinates: startCoord, minSpacingPx: 48 });
        obstacles.push({ kind: 'finish', coordinates: endCoord, minSpacingPx: 48 });
      }
      if (effectiveMode === 'out-and-back') {
        const turnaroundCoord =
          currentRoute?.turnaroundPoint ||
          sourceCoords[turnaroundIdx || Math.floor(sourceCoords.length / 2)];
        if (turnaroundCoord) {
          obstacles.push({ kind: 'turnaround', coordinates: turnaroundCoord, minSpacingPx: 48 });
        }
      }
    } else {
      obstacles.push({ kind: 'start', coordinates: startCoord, minSpacingPx: 48 });
    }

    const currentUser = userCoordsRef.current;
    if (Array.isArray(currentUser) && currentUser.length >= 2) {
      obstacles.push({
        kind: 'live-puck',
        coordinates: [currentUser[1], currentUser[0]],
        minSpacingPx: 48,
      });
    }

    const containerEl = mapContainerRef.current;
    const viewport = containerEl
      ? {
          width: containerEl.clientWidth || 800,
          height: containerEl.clientHeight || 500,
        }
      : null;

    const layout = layoutKmPointersForViewport({
      candidates,
      chevrons,
      projectFn: (lngLat) => map.project(lngLat),
      unprojectFn: (xy) => map.unproject(xy),
      zoom,
      totalDistanceKm: totalDistKm,
      obstacles,
      minSpacingPx: 48,
      chevronClearancePx: 44,
      viewport,
    });

    const chevronImgId = isDark ? 'route-chevron-dark' : 'route-chevron-light';
    if (!map.hasImage(chevronImgId)) {
      map.addImage(chevronImgId, buildChevronImageData(isDark), { pixelRatio: 2 });
    }

    const anchorFeatures = [];
    const leaderFeatures = [];
    const pillFeatures = [];

    for (const mk of layout.visibleMarkers) {
      const iconId = `km-pill-${isDark ? 'dark' : 'light'}-${mk.leg}-${mk.km}`;
      if (!map.hasImage(iconId)) {
        map.addImage(iconId, buildKmPillImageData(mk.displayText, mk.leg, isDark), {
          pixelRatio: 2,
        });
      }
      anchorFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: mk.coordinates },
        properties: { km: mk.km, leg: mk.leg, dotRadius: mk.dotRadius },
      });
      leaderFeatures.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: [mk.coordinates, mk.labelCoordinates] },
        properties: { km: mk.km, leg: mk.leg },
      });
      pillFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: mk.labelCoordinates },
        properties: {
          km: mk.km,
          leg: mk.leg,
          label: mk.displayText,
          iconId,
          scale: mk.scale,
        },
      });
    }

    const chevronFeatures = layout.visibleChevrons.map((ch) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: ch.coordinates },
      properties: {
        iconId: chevronImgId,
        bearing: ch.bearingDeg,
        scale: ch.scale,
        leg: ch.leg,
      },
    }));

    map.getSource('km-anchors-source')?.setData({
      type: 'FeatureCollection',
      features: anchorFeatures,
    });
    map.getSource('km-leaders-source')?.setData({
      type: 'FeatureCollection',
      features: leaderFeatures,
    });
    map.getSource('km-pills-source')?.setData({
      type: 'FeatureCollection',
      features: pillFeatures,
    });
    map.getSource('route-chevrons-source')?.setData({
      type: 'FeatureCollection',
      features: chevronFeatures,
    });

    if (typeof window !== 'undefined') {
      window.__cardioMarkerMetrics = {
        mode: effectiveMode,
        totalDistanceKm: Number(totalDistKm.toFixed(2)),
        ...layout.metrics,
        startFinishMerged: isCoLocated,
        activeTier: activeTierRef.current,
        visibleMarkers: layout.visibleMarkers.map((m) => ({
          km: m.km,
          leg: m.leg,
          visualSide: m.visualSide,
          displayText: m.displayText,
          coordinates: m.coordinates,
          labelPx: { x: Math.round(m.labelPx.x), y: Math.round(m.labelPx.y) },
          anchorPx: { x: Math.round(m.anchorPx.x), y: Math.round(m.anchorPx.y) },
        })),
      };
    }
  }, []);

  const scheduleDynamicPointersUpdate = useCallback(() => {
    if (pointerRafRef.current) return;
    pointerRafRef.current = requestAnimationFrame(() => {
      pointerRafRef.current = null;
      updateDynamicPointers();
    });
  }, [updateDynamicPointers]);

  const triggerFallback = useCallback(
    (reason) => {
      const nextTier = activeTierRef.current + 1;
      if (nextTier <= 4) {
        console.warn(
          `[CardioVectorMap] Switching from Tier ${activeTierRef.current} to Tier ${nextTier}. Reason: ${reason}`
        );
        activeTierRef.current = nextTier;
        setActiveTier(nextTier);
        setWatchdogTriggered(true);
        const isDark = document.documentElement.classList.contains('dark');
        const newStyle = getStyleForTier(nextTier, isDark ? 'dark' : 'light');
        if (mapRef.current) {
          mapRef.current.setStyle(newStyle);
        }
      }
    },
    [getStyleForTier]
  );

  const handleRetryPrimaryBasemap = useCallback(() => {
    tileFailCountRef.current = 0;
    tileOkCountRef.current = 0;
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
        scheduleDynamicPointersUpdate();
      });

      map.on('style.load', () => {
        setMapLoaded(true);
        setLoadError(null);
        attachCustomLayers(map);
        updateDebugState();
        scheduleDynamicPointersUpdate();
      });

      map.on('data', (e) => {
        if (e.dataType === 'source' && e.isSourceLoaded) {
          tileOkCountRef.current += 1;
          setTileStats((prev) => ({ ...prev, ok: prev.ok + 1 }));
          if (e.sourceId === 'openmaptiles') {
            clearTimeout(watchdogTimer);
          }
        }
      });

      map.on('error', (e) => {
        tileFailCountRef.current += 1;
        setTileStats((prev) => ({ ...prev, failed: prev.failed + 1 }));
        if (e && e.error && e.error.status === 404) {
          console.warn('[CardioVectorMap] Tile 404:', e.error.message);
        } else if (e && e.error) {
          const msg = String(e.error?.message || '');
          const isTileNetworkFail =
            msg.includes('Failed to fetch') ||
            msg.includes('NetworkError') ||
            msg.includes('AJAXError') ||
            msg.includes('ERR_FAILED') ||
            msg.includes('Load failed') ||
            e.error?.status >= 500 ||
            e.error?.status === 0;
          if (isTileNetworkFail || activeTierRef.current >= 2) {
            console.warn('[CardioVectorMap] Basemap tile warning:', msg || e.error);
          } else {
            console.error('[CardioVectorMap] MapLibre error:', e.error);
          }
          if (
            activeTierRef.current < 4 &&
            (isTileNetworkFail ||
              msg.includes('Worker') ||
              (tileFailCountRef.current >= 3 && tileOkCountRef.current === 0))
          ) {
            triggerFallback(msg || 'Basemap tile/style failure');
          }
        }
      });

      map.on('zoom', scheduleDynamicPointersUpdate);
      map.on('moveend', () => {
        updateDebugState();
        scheduleDynamicPointersUpdate();
      });
      map.on('dragstart', () => {
        onUserDragMapRef.current?.();
      });

      map.on('click', (e) => {
        if (isDrawingModeRef.current) return;
        if (onSelectStartLocationRef.current) {
          onSelectStartLocationRef.current([e.lngLat.lat, e.lngLat.lng]);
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
          scheduleDynamicPointersUpdate();
        }
      });
      resizeObserver.observe(mapContainerRef.current);

      return () => {
        clearTimeout(watchdogTimer);
        if (pointerRafRef.current) {
          cancelAnimationFrame(pointerRafRef.current);
          pointerRafRef.current = null;
        }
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

    // Fit Bounds if route coordinates exist
    if (routeCoords.length >= 2) {
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const bounds = new maplibregl.LngLatBounds();
      routeCoords.forEach((c) => bounds.extend(c));

      map.fitBounds(bounds, {
        padding: { top: 76, bottom: 52, left: 48, right: 84 },
        duration: prefersReducedMotion ? 0 : 800,
        essential: true,
      });
    }

    scheduleDynamicPointersUpdate();
  }, [routeData, mapLoaded, routeMode, scheduleDynamicPointersUpdate]);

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

    scheduleDynamicPointersUpdate();

    // Auto-follow active runner position if enabled
    if (autoFollow && userCoords && Array.isArray(userCoords) && userCoords.length >= 2) {
      map.easeTo({
        center: [userCoords[1], userCoords[0]],
        duration: 500,
        essential: false,
      });
    }
  }, [breadcrumbTrail, autoFollow, userCoords, scheduleDynamicPointersUpdate]);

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
      const isCoLocated = routeData?.mode === 'loop' || distStartToEnd < 50; // Loop or Out & Back starts and finishes at same spot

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
   * Updates User Location GPS Puck and heading cone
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

    const coneEl = userPuckMarkerRef.current
      .getElement()
      ?.querySelector('.user-puck-heading-cone');
    if (coneEl) {
      if (Number.isFinite(userHeading)) {
        coneEl.style.display = 'flex';
        coneEl.style.transform = `rotate(${Math.round(userHeading)}deg)`;
      } else {
        coneEl.style.display = 'none';
      }
    }
    scheduleDynamicPointersUpdate();
  }, [userCoords, userHeading, isSimulated, mapLoaded, scheduleDynamicPointersUpdate]);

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
    }
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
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

  // Keep MapLibre canvas & km markers resized cleanly across fullscreen/viewport/orientation shifts
  const triggerMapResize = useCallback(() => {
    mapRef.current?.resize();
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => mapRef.current?.resize());
    }
    setTimeout(() => {
      mapRef.current?.resize();
    }, 120);
  }, []);

  const exitFullscreen = useCallback(
    ({ fromPopState = false } = {}) => {
      setIsFullscreen(false);
      onFullscreenChange?.(false);
      if (typeof document !== 'undefined' && document.fullscreenElement === rootContainerRef.current) {
        document.exitFullscreen?.().catch(() => {});
      }
      if (!fromPopState && fullscreenHistoryPushedRef.current && typeof window !== 'undefined') {
        fullscreenHistoryPushedRef.current = false;
        if (window.history?.state?.cardioFullscreen) {
          window.history.back();
        }
      } else {
        fullscreenHistoryPushedRef.current = false;
      }
      triggerMapResize();
    },
    [onFullscreenChange, triggerMapResize]
  );

  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    onFullscreenChange?.(true);
    if (typeof window !== 'undefined' && window.history?.pushState && !fullscreenHistoryPushedRef.current) {
      try {
        window.history.pushState(
          { ...(window.history.state || {}), cardioFullscreen: true },
          ''
        );
        fullscreenHistoryPushedRef.current = true;
      } catch {
        // Ignore restricted history state environments
      }
    }
    if (rootContainerRef.current?.requestFullscreen) {
      rootContainerRef.current.requestFullscreen().catch(() => {});
    }
    triggerMapResize();
  }, [onFullscreenChange, triggerMapResize]);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isFullscreen) {
        e.preventDefault();
        exitFullscreen();
      }
    };

    const handlePopState = () => {
      if (fullscreenHistoryPushedRef.current || isFullscreen) {
        fullscreenHistoryPushedRef.current = false;
        exitFullscreen({ fromPopState: true });
      }
    };

    const handleFullscreenChange = () => {
      const activeEl = document.fullscreenElement;
      if (!activeEl && isFullscreen && !document.fullscreenElement) {
        // Keep CSS fallback active only if entered via fallback without native fullscreen;
        // if browser exited native fullscreen via Escape/OS gesture, exit gracefully.
        triggerMapResize();
      }
    };

    const handleOrientationOrResize = () => {
      if (isFullscreen) {
        triggerMapResize();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('resize', handleOrientationOrResize);
    window.addEventListener('orientationchange', handleOrientationOrResize);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('resize', handleOrientationOrResize);
      window.removeEventListener('orientationchange', handleOrientationOrResize);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isFullscreen, exitFullscreen, triggerMapResize]);

  const showScrubBar = Boolean(
    !isDrawingMode && !isLiveMode && totalRouteMeters > 0 && routeCoords.length >= 2
  );

  useEffect(() => {
    triggerMapResize();
  }, [showScrubBar, triggerMapResize]);

  return (
    <div
      ref={rootContainerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[100] w-screen h-[100dvh] flex flex-col rounded-none border-0 bg-[var(--bg-canvas)] overflow-hidden shadow-none'
          : `relative w-full flex flex-col rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-canvas)] transition-all ${heightClass} ${className}`
      }
      style={
        isFullscreen
          ? {
              paddingTop: 'env(safe-area-inset-top)',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }
          : undefined
      }
      data-testid="cardio-vector-map-root"
      data-fullscreen={isFullscreen ? 'true' : 'false'}
    >
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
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
            className="absolute inset-0 z-30 bg-[var(--bg-canvas)] flex flex-col items-center justify-center p-6 text-center text-[var(--text-primary)] space-y-3"
          >
            <AlertCircle className="w-8 h-8 text-[var(--danger)]" />
            <div className="text-sm font-semibold text-[var(--danger)]">
              Vector tile service interrupted
            </div>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm">
              Unable to stream vector cartography from OpenFreeMap. Check your connection or reload.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center gap-2 transition-colors"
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
            className="absolute top-3 left-3 right-16 z-20 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-[var(--shadow-md)] flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] shrink-0" />
              <span className="font-semibold text-[var(--accent)]">
                Drawing mode active
              </span>
              <span
                className="text-xs font-mono tabular-nums text-[var(--text-secondary)] font-semibold"
                data-testid="live-stroke-length"
              >
                {(computePathDistanceMeters(rawStroke) / 1000).toFixed(2)} km (
                {Math.round(computePathDistanceMeters(rawStroke))} m)
              </span>
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              <button
                type="button"
                data-testid="draw-undo-btn"
                onClick={() => {
                  const updated = strokeBufferRef.current.slice(0, -1);
                  strokeBufferRef.current = updated;
                  setRawStroke?.(updated);
                }}
                disabled={rawStroke.length === 0}
                className="px-3 min-h-[44px] rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs font-semibold transition-colors disabled:opacity-40"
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
                className="px-3 min-h-[44px] rounded-xl border border-[var(--danger-border)] hover:bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-semibold transition-colors disabled:opacity-40"
                title="Clear drawn stroke"
              >
                Clear
              </button>
              <button
                type="button"
                data-testid="draw-snap-btn"
                onClick={() => onSnapToRoads?.(rawStroke)}
                disabled={rawStroke.length < 2 || isSnapping}
                className="px-3.5 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5"
                title="Snap drawn stroke to walkable roads"
              >
                {isSnapping ? 'Snapping...' : 'Snap to Roads'}
              </button>
              <button
                type="button"
                data-testid="draw-cancel-btn"
                onClick={() => setIsDrawingMode?.(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
                title="Exit drawing mode"
                aria-label="Exit drawing mode"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* NON-MODAL SNAPPING WARNING */}
        {snapError && (
          <div
            data-testid="snap-error-toast"
            className="absolute bottom-3 left-3 right-3 z-20 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--warning-border)] text-[var(--text-primary)] text-xs flex flex-wrap items-center justify-between gap-2 shadow-[var(--shadow-md)]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-[var(--warning)] shrink-0" />
              <span className="text-xs text-[var(--text-secondary)]">{snapError}</span>
            </div>
            <div className="flex items-center flex-wrap gap-2">
              <button
                type="button"
                data-testid="snap-retry-btn"
                onClick={onRetrySnap}
                className="px-3 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
              >
                Retry snapping
              </button>
              <button
                type="button"
                data-testid="snap-straight-line-btn"
                onClick={onAcceptStraightLine}
                className="px-3 min-h-[44px] rounded-xl border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold hover:bg-[var(--bg-elevated)] transition-colors"
              >
                Run as drawn (straight-line)
              </button>
            </div>
          </div>
        )}

        {/* OPT-IN DEV TELEMETRY STRIP (explicit window.__CARDIO_DEBUG__ only) */}
        {import.meta.env.DEV && typeof window !== 'undefined' && Boolean(window.__CARDIO_DEBUG__) && (
          <div
            data-testid="cardio-dev-debug-strip"
            className="hidden sm:block absolute bottom-3 left-3 z-20 pointer-events-auto bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1.5 font-mono text-xs shadow-[var(--shadow-md)] max-w-[280px] space-y-0.5 select-none"
          >
            <div className="flex items-center justify-between font-semibold text-[var(--text-primary)] border-b border-[var(--border-subtle)] pb-0.5">
              <span>Map telemetry Tier {activeTier}</span>
              <span className={mapLoaded ? 'text-[var(--success)]' : 'text-[var(--warning)]'}>
                {mapLoaded ? 'Loaded' : 'Pending'}
              </span>
            </div>
            <div>Tiles: OK {tileStats.ok} | Fail {tileStats.failed}</div>
            <div>
              Center: {mapStateDebug.center[0].toFixed(4)}°E, {mapStateDebug.center[1].toFixed(4)}°N
            </div>
            <div>Zoom: {mapStateDebug.zoom.toFixed(2)} | Layers: {mapStateDebug.layerCount}</div>
            <div className="text-[var(--text-muted)]">
              Basemap:{' '}
              {activeTier === 1
                ? 'OpenFreeMap Vector'
                : activeTier === 2
                ? 'Alternate Vector'
                : activeTier === 3
                ? 'OSM Raster Fallback'
                : 'Offline Canvas Fallback'}
            </div>
          </div>
        )}

        {/* MAP FALLBACK ALERT BANNER (Watchdog & Fallback Tiers 2-4) */}
        {(watchdogTriggered || activeTier > 1) && (
          <div
            data-testid="cardio-map-fallback-banner"
            className="absolute top-3 left-3 right-16 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-30 pointer-events-auto bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--warning-border)] rounded-xl px-3.5 py-2 text-xs shadow-[var(--shadow-md)] flex flex-wrap items-center gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[var(--warning)] shrink-0" />
            <span className="flex-1 min-w-0">
              {activeTier >= 4
                ? 'Offline basemap — route geometry and live GPS remain active'
                : activeTier === 3
                ? 'Vector service unavailable — using OSM raster fallback'
                : 'Vector tiles delayed — alternate basemap active'}
            </span>
            <button
              type="button"
              data-testid="retry-primary-basemap-btn"
              onClick={handleRetryPrimaryBasemap}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
            >
              Retry primary
            </button>
          </div>
        )}

        {/* FLOATING MAP CONTROLS (Right Side, all 44x44 px targets) */}
        <div className="absolute top-3 right-3 z-20 flex flex-col gap-2">
          <button
            type="button"
            data-testid="cardio-recenter-btn"
            onClick={handleRecenterClick}
            className="w-11 h-11 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--accent)] shadow-[var(--shadow-sm)] flex items-center justify-center hover:bg-[var(--bg-elevated)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95"
            title="Recenter Map on Trainee Position"
            aria-label="Recenter Map"
          >
            <Crosshair className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-testid="cardio-compass-btn"
            onClick={handleResetNorth}
            className="w-11 h-11 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-[var(--shadow-sm)] flex items-center justify-center hover:bg-[var(--bg-elevated)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95"
            title="Reset Map North Orientation"
            aria-label="Reset North"
          >
            <Compass className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-testid="cardio-safety-pois-btn"
            onClick={() => setShowSafetyPois((prev) => !prev)}
            className={`w-11 h-11 rounded-xl border shadow-[var(--shadow-sm)] flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95 ${
              showSafetyPois
                ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
            title={showSafetyPois ? 'Hide Safety POIs (Hospitals & Police)' : 'Show Safety POIs (Hospitals & Police)'}
            aria-label="Toggle Safety POIs"
          >
            <Shield className="w-5 h-5" />
          </button>

          <div className="flex flex-col rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]">
            <button
              type="button"
              data-testid="cardio-zoom-in-btn"
              onClick={handleZoomIn}
              className="w-11 h-11 flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors border-b border-[var(--border-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="cardio-zoom-out-btn"
              onClick={handleZoomOut}
              className="w-11 h-11 flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            data-testid="cardio-fullscreen-btn"
            onClick={toggleFullscreen}
            className="w-11 h-11 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-[var(--shadow-sm)] flex items-center justify-center hover:bg-[var(--bg-elevated)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95"
            title={isFullscreen ? 'Exit Fullscreen Map' : 'Expand Map to Fullscreen'}
            aria-label="Toggle Fullscreen Map"
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5 text-[var(--accent)]" /> : <Maximize2 className="w-5 h-5" />}
          </button>
        </div>

        {/* PROMINENT EXIT FULLSCREEN ACTION WHEN EXPANDED */}
        {isFullscreen && (
          <button
            type="button"
            data-testid="cardio-exit-fullscreen-btn"
            onClick={() => exitFullscreen()}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-auto min-h-[44px] px-4 py-2 rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-[var(--shadow-md)] text-xs font-semibold flex items-center gap-2 hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <Minimize2 className="w-4 h-4 text-[var(--accent)]" />
            <span>Exit Fullscreen</span>
          </button>
        )}

        {/* LIVE FULLSCREEN HUD OVERLAY (Supplied cleanly by CardioLiveScreen when expanded) */}
        {isFullscreen && fullscreenHud && (
          <div
            data-testid="cardio-fullscreen-live-hud"
            className="absolute top-16 left-3 right-3 sm:left-4 sm:right-auto sm:w-[420px] z-30 pointer-events-auto"
          >
            {fullscreenHud}
          </div>
        )}

        {/* CHILDREN OVERLAYS (Compact Distance HUD etc.) */}
        {children}

        {/* COMPLIANT VECTOR CARTOGRAPHY ATTRIBUTION BAR */}
        <div className="absolute bottom-2 right-2 z-10 pointer-events-auto text-xs text-[var(--text-secondary)] flex items-center gap-1 select-none bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 rounded-md shadow-[var(--shadow-sm)]">
          <span>©</span>
          <a
            href="https://openfreemap.org"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline hover:text-[var(--accent)]"
          >
            OpenFreeMap
          </a>
          <span>•</span>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline hover:text-[var(--accent)]"
          >
            OpenStreetMap
          </a>
        </div>
      </div>

      {/* DOCKED POLYLINE DISTANCE SCRUB BAR (outside map canvas to avoid overlap, hidden in live run mode) */}
      {showScrubBar && (
        <div
          data-testid="cardio-route-scrub-bar"
          className="shrink-0 w-full z-20 pointer-events-auto bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] px-4 py-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="font-semibold text-[var(--accent)] inline-flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 shrink-0" />
              {scrubMeters !== null
                ? `${(scrubMeters / 1000).toFixed(2)} / ${(totalRouteMeters / 1000).toFixed(2)} km`
                : `Route: ${(totalRouteMeters / 1000).toFixed(2)} km`}
            </span>
            <span className="text-[var(--text-secondary)] font-sans">
              {scrubMeters !== null
                ? `Est. ${formatDuration(Math.round((scrubMeters / 1000) * 330))}`
                : routeData?.provider
                ? `${routeData.provider}`
                : 'Drag to inspect'}
            </span>
          </div>
          <div className="min-h-[28px] flex items-center">
            <input
              type="range"
              min={0}
              max={totalRouteMeters}
              step={Math.max(25, Math.round(totalRouteMeters / 100))}
              value={scrubMeters ?? 0}
              onChange={(e) => setScrubMeters(Number(e.target.value))}
              aria-label="Scrub distance along route polyline"
              className="w-full accent-[var(--accent)] h-2 bg-[var(--bg-elevated)] rounded-lg cursor-pointer"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default CardioVectorMap;
