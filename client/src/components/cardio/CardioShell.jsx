import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import api from '../../api/axios';
import { useNow } from '../../context/NowContext.jsx';
import { useHomeLocation } from '../../context/HomeLocationContext.jsx';
import { InSessionLayout } from '../mobile';
import CardioLiveScreen from './CardioLiveScreen.jsx';
import CardioSummaryModal from './CardioSummaryModal.jsx';
import CardioHistoryAndBests from './CardioHistoryAndBests.jsx';
import CardioMapSkeleton from './CardioMapSkeleton.jsx';
import voiceAudioService from '../../services/voiceAudioService.js';
const CardioVectorMap = lazy(() => import('./CardioVectorMap.jsx'));
const LiveRouteModePanel = lazy(() => import('../../modules/cardio-live/LiveRouteModePanel.jsx'));
import {
  CARDIO_LIVE_CHECKPOINT_KEY,
  formatDuration,
  formatPace,
  computePathDistanceMeters,
  adaptiveSimplifyPath,
  autoCloseLoopCheck,
  checkSunsetWarning,
  restoreRunCheckpoint,
  toLngLat,
  toLatLng,
  formatGpsAccuracy,
  classifyGpsFix,
  getCameraSettingsForFix,
  isPlausibleLagosCoords,
  GPS_ACCURACY_CONFIG,
  selectBestGpsFix,
  isImplausibleJump,
  evaluateGpsLockState,
} from '../../utils/cardioTrackingUtils.js';
import {
  Navigation,
  Compass,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  AlertCircle,
  Info,
  X,
  Play,
  RotateCcw,
  Smartphone,
  Eye,
  Crosshair,
  Lock,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Activity,
  CheckCircle2,
  Clock,
  Flame,
  Zap,
  Bookmark,
  Trash2,
  RefreshCw,
  Sparkles,
  Layers,
  Award,
  Trophy,
  Download,
  Pencil,
  Undo,
} from 'lucide-react';

// Default tile provider from environment with standard OSM fallback
// Lagos default starting coordinates (Victoria Island / Lekki corridor)
const DEFAULT_LAGOS_COORDS = [6.435, 3.448];

export const CardioShell = () => {
  const { homeLocation } = useHomeLocation();
  const homeCoords =
    Number.isFinite(Number(homeLocation?.lat)) && Number.isFinite(Number(homeLocation?.lng))
      ? [Number(homeLocation.lat), Number(homeLocation.lng)]
      : DEFAULT_LAGOS_COORDS;
  const homeCityName = homeLocation?.city || 'Lagos';

  // Geolocation & telemetry states
  const [coords, setCoords] = useState(null); // [lat, lng]
  const [accuracy, setAccuracy] = useState(null); // in meters
  const [permissionStatus, setPermissionStatus] = useState('prompt'); // 'prompt' | 'granted' | 'denied' | 'unavailable' | 'timeout'
  const [permissionError, setPermissionError] = useState(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isSimulated, setIsSimulated] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);

  // Safety & Platform Guidance states
  const [safetyCardDismissed, setSafetyCardDismissed] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('cardio_safety_dismissed') === 'true';
    }
    return false;
  });
  const [showPrivacyNotice, setShowPrivacyNotice] = useState(true);
  const [showPrivacyDetails, setShowPrivacyDetails] = useState(false);
  const [showPlatformLimits, setShowPlatformLimits] = useState(true);

  // Cardio Setup & Planning states
  const [routeMode, setRouteMode] = useState('loop'); // 'loop' | 'out-and-back' | 'custom' | 'free'
  const [targetDistanceKm, setTargetDistanceKm] = useState(3.0);
  const [avoidSteps, setAvoidSteps] = useState(true);
  const [preferGreen, setPreferGreen] = useState(true);
  const [seed, setSeed] = useState(42);

  // Route Generation API states (T4b)
  const [routeData, setRouteData] = useState(null);
  const [isGeneratingRoute, setIsGeneratingRoute] = useState(false);
  const [routeError, setRouteError] = useState(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  // Custom Path Drawing & Snapping states (Phase 2)
  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [rawStroke, setRawStroke] = useState([]);
  const [customWaypoints, setCustomWaypoints] = useState([]);
  const [isSnapping, setIsSnapping] = useState(false);
  const [snapError, setSnapError] = useState(null);

  // Rate-limit cooldown timer
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);
  const [savedRoutes, setSavedRoutes] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('cardio_saved_routes');
        return stored ? JSON.parse(stored) : [];
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  const [savedMessage, setSavedMessage] = useState(null);
  const [isLiveTracking, setIsLiveTracking] = useState(false);
  const [restoredCheckpoint, setRestoredCheckpoint] = useState(() => {
    if (typeof window === 'undefined') return null;
    return restoreRunCheckpoint(localStorage.getItem(CARDIO_LIVE_CHECKPOINT_KEY));
  });
  const [activeCheckpoint, setActiveCheckpoint] = useState(null);
  const [completedRun, setCompletedRun] = useState(null);
  const [cardioTab, setCardioTab] = useState('roadwork'); // 'roadwork' | 'history'
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [isSavingRun, setIsSavingRun] = useState(false);
  const [isRunSaved, setIsRunSaved] = useState(false);
  const [isSavingRoute, setIsSavingRoute] = useState(false);
  const [isRouteSavedFromRun, setIsRouteSavedFromRun] = useState(false);
  const [brokenBests, setBrokenBests] = useState([]);

  const formatProviderName = (route) => {
    if (!route) return 'OSM Routing';
    if (route.isSynthetic) return 'Dev Synthetic';
    switch (route.provider) {
      case 'osrm-foot':
        return 'OSRM Foot';
      case 'valhalla-pedestrian':
        return 'Valhalla Pedestrian';
      case 'brouter-pedestrian':
        return 'BRouter OSM';
      case 'ors-foot':
        return 'OpenRouteService';
      case 'free-run-gps':
        return 'Saved Free Run';
      case 'saved-route':
        return 'Saved Route';
      default:
        return route.provider || 'OSM Street Network';
    }
  };

  useEffect(() => {
    let active = true;
    api
      .get('/cardio/saved-routes')
      .then((res) => {
        if (!active) return;
        const remote = res.data?.data;
        if (Array.isArray(remote)) {
          setSavedRoutes((prev) => {
            const byId = new Map();
            remote.forEach((r) => byId.set(r.id || r._id, r));
            prev.forEach((r) => {
              const k = r.id || r._id;
              if (k && !byId.has(k) && String(k).startsWith('route_')) {
                byId.set(k, r);
              }
            });
            const merged = Array.from(byId.values());
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem('cardio_saved_routes', JSON.stringify(merged.slice(0, 20)));
              } catch {}
            }
            return merged;
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Save run to backend database and claim personal bests
  const handleSaveRunToLog = async () => {
    if (!completedRun || isSavingRun) return;
    setIsSavingRun(true);
    try {
      const payload = {
        routeId: completedRun.routeData?._id || null,
        startedAt: new Date(Date.now() - (completedRun.elapsedSec || 60) * 1000),
        endedAt: new Date(),
        movingTimeSec: completedRun.movingSec,
        elapsedTimeSec: completedRun.elapsedSec,
        distanceMeters: completedRun.coveredMeters,
        avgPaceSecPerKm: completedRun.avgPaceSec,
        splits: completedRun.splits || [],
        track: completedRun.trackPoints || [],
        plannedDistanceMeters:
          completedRun.routeData?.distanceMeters || Math.round(targetDistanceKm * 1000),
        mode: completedRun.mode || routeMode,
        completed: completedRun.completed !== false,
      };

      const res = await api.post('/cardio/runs', payload);
      if (res.data?.data) {
        setIsRunSaved(true);
        if (res.data.data.brokenBests && res.data.data.brokenBests.length > 0) {
          setBrokenBests(res.data.data.brokenBests);
        }
      }
    } catch (err) {
      console.error('[CardioShell] Failed to save road work run:', err);
      alert('Failed to save run to database. Please check server connection.');
    } finally {
      setIsSavingRun(false);
    }
  };

  // Screen Wake Lock management delegated to shared voiceAudioService (single source of truth)
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const requestWakeLock = useCallback(async () => {
    try {
      await voiceAudioService.acquireWakeLock();
      setWakeLockActive(Boolean(voiceAudioService.wakeLockSentinel || voiceAudioService.wakeLockDesired));
    } catch (err) {
      console.warn('[CardioShell] Wake lock request error:', err?.message);
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    voiceAudioService.releaseWakeLock();
    setWakeLockActive(false);
  }, []);

  const [manualStartPinned, setManualStartPinned] = useState(false);
  const [gpsJumpCheck, setGpsJumpCheck] = useState(null);
  const acquisitionWatchIdRef = useRef(null);
  const acquisitionTimerRef = useRef(null);
  const acquisitionCandidatesRef = useRef([]);
  const mapPreviewSectionRef = useRef(null);

  const loadLastGoodCoords = useCallback(() => {
    try {
      const raw = localStorage.getItem(GPS_ACCURACY_CONFIG.LAST_GOOD_COORDS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.length === 2 &&
        Number.isFinite(Number(parsed[0])) &&
        Number.isFinite(Number(parsed[1]))
      ) {
        return [Number(parsed[0]), Number(parsed[1])];
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const persistLastGoodCoords = useCallback((latLng) => {
    try {
      if (
        Array.isArray(latLng) &&
        latLng.length === 2 &&
        Number.isFinite(Number(latLng[0])) &&
        Number.isFinite(Number(latLng[1]))
      ) {
        localStorage.setItem(GPS_ACCURACY_CONFIG.LAST_GOOD_COORDS_KEY, JSON.stringify(latLng));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const stopLocationAcquisition = useCallback(() => {
    if (acquisitionTimerRef.current) {
      clearTimeout(acquisitionTimerRef.current);
      acquisitionTimerRef.current = null;
    }
    if (
      acquisitionWatchIdRef.current != null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation?.clearWatch
    ) {
      try {
        navigator.geolocation.clearWatch(acquisitionWatchIdRef.current);
      } catch {
        // Ignore clearWatch errors
      }
      acquisitionWatchIdRef.current = null;
    }
  }, []);

  useEffect(() => () => stopLocationAcquisition(), [stopLocationAcquisition]);

  // Progressive best-fix geolocation acquisition with accuracy lock & jump detection
  const handleRequestLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setPermissionStatus('unavailable');
      setPermissionError('Geolocation is not supported by your browser or operating system.');
      return;
    }

    stopLocationAcquisition();
    acquisitionCandidatesRef.current = [];
    setManualStartPinned(false);
    setGpsJumpCheck(null);
    setIsLocating(true);
    setPermissionError(null);

    const routeOriginLatLng =
      routeData?.geometry?.coordinates?.[0]?.length >= 2
        ? [routeData.geometry.coordinates[0][1], routeData.geometry.coordinates[0][0]]
        : null;
    const anchorCoords = loadLastGoodCoords() || routeOriginLatLng;

    const applyBestCandidate = ({ finishWindow = false } = {}) => {
      const best = selectBestGpsFix(acquisitionCandidatesRef.current);
      if (!best) return;
      const nextPair = [best.lat, best.lng];
      const jump = anchorCoords
        ? isImplausibleJump({
            prevCoords: anchorCoords,
            nextCoords: nextPair,
            isInitial: true,
          })
        : { isJump: false, distanceMeters: 0, speedMps: null, reason: null };

      setCoords(nextPair);
      setAccuracy(best.accuracy);
      setPermissionStatus('granted');
      setIsSimulated(false);
      setGpsJumpCheck(jump);

      if (!jump.isJump) {
        setMapCenterTarget(nextPair);
        if (best.accuracy <= GPS_ACCURACY_CONFIG.LOCK_THRESHOLD_METERS) {
          persistLastGoodCoords(nextPair);
        }
      }

      if (finishWindow || (best.accuracy <= 25 && !jump.isJump)) {
        stopLocationAcquisition();
        setIsLocating(false);
        if (!jump.isJump) {
          requestWakeLock();
        }
      }
    };

    const handleGeoError = (error) => {
      stopLocationAcquisition();
      setIsLocating(false);
      if (error.code === error.PERMISSION_DENIED || error.code === 1) {
        setPermissionStatus('denied');
        setPermissionError(
          'Location access was denied. Please allow location permissions in your browser address bar settings, retry outdoors, or set your start point on the map.'
        );
      } else if (error.code === error.POSITION_UNAVAILABLE || error.code === 2) {
        setPermissionStatus('unavailable');
        setPermissionError(
          'GPS positioning is currently unavailable. Ensure your device location services are switched on with a clear view of the sky, or set your start point on the map.'
        );
      } else if (error.code === error.TIMEOUT || error.code === 3) {
        if (acquisitionCandidatesRef.current.length > 0) {
          applyBestCandidate({ finishWindow: true });
          return;
        }
        setPermissionStatus('timeout');
        setPermissionError(
          'GPS satellite acquisition timed out. Tap Retry location outdoors or set your start point on the map.'
        );
      } else {
        setPermissionStatus('unavailable');
        setPermissionError(error.message || 'Unable to determine your GPS location.');
      }
    };

    const handlePosition = (position) => {
      if (!position?.coords) return;
      acquisitionCandidatesRef.current.push(position);
      applyBestCandidate({ finishWindow: false });
    };

    const geoOptions = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    };

    acquisitionTimerRef.current = setTimeout(() => {
      stopLocationAcquisition();
      if (acquisitionCandidatesRef.current.length > 0) {
        applyBestCandidate({ finishWindow: true });
      } else {
        setIsLocating(false);
      }
    }, GPS_ACCURACY_CONFIG.ACQUISITION_WINDOW_MS);

    if (typeof navigator.geolocation.watchPosition === 'function') {
      try {
        acquisitionWatchIdRef.current = navigator.geolocation.watchPosition(
          handlePosition,
          (err) => {
            if (err?.code === err?.PERMISSION_DENIED || err?.code === 1) {
              handleGeoError(err);
            } else if (acquisitionCandidatesRef.current.length === 0) {
              handleGeoError(err);
            }
          },
          geoOptions
        );
      } catch {
        // Fallback to getCurrentPosition below
      }
    }

    if (typeof navigator.geolocation.getCurrentPosition === 'function') {
      navigator.geolocation.getCurrentPosition(handlePosition, handleGeoError, geoOptions);
    }
  };

  // Dev-friendly Simulated GPS Position (Lagos Lekki / VI Corridor)
  const handleUseSimulatedLocation = () => {
    stopLocationAcquisition();
    setIsLocating(false);
    setManualStartPinned(false);
    setGpsJumpCheck(null);
    setCoords(DEFAULT_LAGOS_COORDS);
    setAccuracy(10);
    setPermissionStatus('granted');
    setIsSimulated(true);
    setPermissionError(null);
    setMapCenterTarget(DEFAULT_LAGOS_COORDS);
    requestWakeLock();
  };

  // Dismiss practical safety card
  const handleDismissSafetyCard = () => {
    setSafetyCardDismissed(true);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cardio_safety_dismissed', 'true');
    }
  };

  // Re-center map on current coordinates
  const [mapCenterTarget, setMapCenterTarget] = useState(homeCoords);
  const [mapBoundsTarget, setMapBoundsTarget] = useState(null);

  const handleRecenter = () => {
    setMapBoundsTarget(null);
    if (coords) {
      setMapCenterTarget([...coords]);
    } else {
      setMapCenterTarget(homeCoords);
    }
  };

  useEffect(() => {
    if (coords && !routeData) {
      setMapCenterTarget(coords);
    }
  }, [coords, routeData]);

  // Dev-only testing harness hook for GPS honesty & accuracy validation
  useEffect(() => {
    if (typeof window !== 'undefined' && import.meta.env.DEV) {
      window.__setTestGpsFix = (newCoords, newAccuracy) => {
        setIsSimulated(false);
        setCoords(newCoords);
        setAccuracy(newAccuracy);
        setPermissionStatus('granted');
      };
    }
  }, []);

  // Clean up wake lock on unmount
  useEffect(() => {
    return () => {
      releaseWakeLock();
    };
  }, [releaseWakeLock]);

  // =========================================================
  // T4b: GENERATE ROUTE HANDLER (OpenRouteService Backend)
  // =========================================================
  const handleGenerateRoute = async (targetSeed = seed) => {
    const activeCoords = coords || DEFAULT_LAGOS_COORDS;
    setIsGeneratingRoute(true);
    setRouteError(null);
    setSavedMessage(null);

    try {
      const startPoint = toLatLng(activeCoords);
      const payload = {
        start: startPoint,
        targetMeters: Math.round(targetDistanceKm * 1000),
        mode: routeMode === 'free' ? 'loop' : routeMode,
        preferences: {
          avoidSteps,
          green: preferGreen,
        },
        seed: targetSeed,
      };

      const res = await api.post('/cardio/routes/generate', payload);
      const generated = res.data.data;

      setRouteData(generated);

      // Fit map bounds to generated route geometry
      if (generated.bbox && generated.bbox.length === 4) {
        // ORS bbox format: [minLng, minLat, maxLng, maxLat]
        const southWest = [generated.bbox[1], generated.bbox[0]];
        const northEast = [generated.bbox[3], generated.bbox[2]];
        setMapBoundsTarget([southWest, northEast]);
      } else if (generated.geometry?.coordinates?.length) {
        const lats = generated.geometry.coordinates.map((c) => c[1]);
        const lngs = generated.geometry.coordinates.map((c) => c[0]);
        const southWest = [Math.min(...lats), Math.min(...lngs)];
        const northEast = [Math.max(...lats), Math.max(...lngs)];
        setMapBoundsTarget([southWest, northEast]);
      }
    } catch (err) {
      console.error('[CardioShell] Route generation error:', err);
      if (err.response?.status === 429 || err.status === 429 || err.message?.includes('429')) {
        const retrySec = err.response?.data?.retryAfter || 45;
        setCooldownSeconds(retrySec);
      }
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to generate route from OpenRouteService.';
      setRouteError(errMsg);
    } finally {
      setIsGeneratingRoute(false);
    }
  };

  // Switch between loop alternatives (Phase 1)
  const handleSelectAlternative = (altIndex) => {
    if (!routeData || !routeData.alternatives || !routeData.alternatives[altIndex]) return;
    const chosen = routeData.alternatives[altIndex];
    setRouteData({
      ...routeData,
      seed: chosen.seed,
      distanceMeters: chosen.distanceMeters,
      distanceKm: chosen.distanceKm,
      estimatedDurationSec: chosen.estimatedDurationSec,
      geometry: chosen.geometry,
      bbox: chosen.bbox,
      tolerancePercent: chosen.tolerancePercent,
      provider: chosen.provider || routeData.provider,
      metrics: chosen.metrics || routeData.metrics,
      selectedAlternativeIndex: altIndex,
    });
    // Fit map bounds to newly selected alternative
    if (chosen.bbox && chosen.bbox.length === 4) {
      const southWest = [chosen.bbox[1], chosen.bbox[0]];
      const northEast = [chosen.bbox[3], chosen.bbox[2]];
      setMapBoundsTarget([southWest, northEast]);
    } else if (chosen.geometry?.coordinates?.length) {
      const lats = chosen.geometry.coordinates.map((c) => c[1]);
      const lngs = chosen.geometry.coordinates.map((c) => c[0]);
      setMapBoundsTarget([[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]]);
    }
  };

  // Export current route as valid GPX (Phase 1)
  const handleExportGPX = () => {
    if (!routeData || !routeData.geometry || !routeData.geometry.coordinates) return;
    const coords = routeData.geometry.coordinates;
    const name = `${routeData.distanceKm.toFixed(2)} km ${routeMode.toUpperCase()} Route`;
    const timeStr = new Date().toISOString();

    const gpxPoints = coords
      .map(([lng, lat]) => `      <trkpt lat="${lat}" lon="${lng}"></trkpt>`)
      .join('\n');

    const gpxContent = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Room Zero Adaptive Crucible" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${name}</name>
    <time>${timeStr}</time>
    <desc>Target: ${routeData.targetMeters}m | Mode: ${routeData.mode} | Engine: Room Zero</desc>
  </metadata>
  <trk>
    <name>${name}</name>
    <trkseg>
${gpxPoints}
    </trkseg>
  </trk>
</gpx>`;

    const blob = new Blob([gpxContent], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `room_zero_${routeData.mode}_${routeData.distanceKm.toFixed(2)}km.gpx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Regenerate with different seed
  const handleRegenerateRoute = () => {
    const newSeed = (seed + 19) % 10000;
    setSeed(newSeed);
    handleGenerateRoute(newSeed);
  };

  // Clear current route
  const handleClearRoute = () => {
    setRouteData(null);
    setRawStroke([]);
    setCustomWaypoints([]);
    setSnapError(null);
    setIsDrawingMode(false);
    setMapBoundsTarget(null);
    handleRecenter();
  };

  // Phase 2: Snap custom path to walkable roads
  const handleSnapCustomPath = async (pointsToSnap = rawStroke, options = {}) => {
    if (!pointsToSnap || pointsToSnap.length < 2) return;
    const totalMeters = computePathDistanceMeters(pointsToSnap);

    if (totalMeters < 200) {
      setSnapError('Drawn route is too short (minimum 200m required for road snapping).');
      return;
    }
    if (totalMeters > 42000) {
      setSnapError('Drawn route exceeds 42 km marathon limit.');
      return;
    }

    setIsSnapping(true);
    setSnapError(null);

    try {
      // 1. Auto-close loop if start and end are within 80m
      const { points: loopChecked } = autoCloseLoopCheck(pointsToSnap, 80);

      // 2. Simplify points with RDP if not already simplified
      const simplified = options.skipRDP
        ? loopChecked
        : adaptiveSimplifyPath(loopChecked, 40);

      const simplifiedCoords = simplified.map((p) => [p.lng, p.lat]);

      // 3. Batch snap through server proxy
      let snappedCoords = simplifiedCoords;
      try {
        const snapRes = await api.post('/cardio/snap', {
          coordinates: simplifiedCoords,
          radius: 350,
        });
        if (snapRes.data.data?.snappedCoordinates?.length) {
          snappedCoords = snapRes.data.data.snappedCoordinates;
        }
      } catch (snapErr) {
        console.warn('[CardioShell] Snap proxy error, proceeding with simplified points:', snapErr);
      }

      // 4. Request pedestrian route through snapped coordinates
      const startPt = { lat: snappedCoords[0][1], lng: snappedCoords[0][0] };
      const waypoints = snappedCoords.slice(1).map((c) => ({ lat: c[1], lng: c[0] }));

      const routeRes = await api.post('/cardio/routes/generate', {
        start: startPt,
        waypoints,
        targetMeters: Math.round(totalMeters),
        mode: 'custom',
        preferences: {
          avoidSteps,
          green: preferGreen,
        },
      });

      const generated = routeRes.data.data;
      setRouteData(generated);
      setCustomWaypoints(snappedCoords.map((c) => ({ lat: c[1], lng: c[0] })));
      setIsDrawingMode(false);

      if (generated.bbox && generated.bbox.length === 4) {
        const southWest = [generated.bbox[1], generated.bbox[0]];
        const northEast = [generated.bbox[3], generated.bbox[2]];
        setMapBoundsTarget([southWest, northEast]);
      }
    } catch (err) {
      console.error('[CardioShell] Custom snapping error:', err);
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Failed to snap custom path to walkable roads.';
      setSnapError(errMsg);
    } finally {
      setIsSnapping(false);
    }
  };

  // Straight-line fallback when road routing fails or trainee prefers raw line
  const handleAcceptStraightLine = () => {
    if (!rawStroke || rawStroke.length < 2) return;
    const totalMeters = computePathDistanceMeters(rawStroke);
    const straightLineResult = {
      routeId: `route_custom_raw_${Date.now()}`,
      mode: 'custom',
      distanceMeters: Math.round(totalMeters),
      distanceKm: Number((totalMeters / 1000).toFixed(2)),
      targetMeters: Math.round(totalMeters),
      estimatedDurationSec: Math.round((totalMeters / 1000) * 330),
      geometry: {
        type: 'LineString',
        coordinates: rawStroke.map((p) => [p.lng, p.lat]),
      },
      bbox: [
        Math.min(...rawStroke.map((p) => p.lng)),
        Math.min(...rawStroke.map((p) => p.lat)),
        Math.max(...rawStroke.map((p) => p.lng)),
        Math.max(...rawStroke.map((p) => p.lat)),
      ],
      attribution: 'Raw Drawn Stroke | Straight-line road estimate',
      isStraightLine: true,
    };
    setRouteData(straightLineResult);
    setCustomWaypoints([...rawStroke]);
    setIsDrawingMode(false);
    setSnapError(null);
  };

  const handleClearDrawing = () => {
    setRawStroke([]);
    setCustomWaypoints([]);
    setRouteData(null);
    setSnapError(null);
  };

  // Save Route to MongoDB + localStorage fallback
  const handleSaveRoute = async () => {
    if (!routeData || isSavingRoute) return;
    setIsSavingRoute(true);
    const defaultName = `${routeData.distanceKm.toFixed(2)} km ${
      routeMode.charAt(0).toUpperCase() + routeMode.slice(1)
    } Circuit`;
    const coordsArr = routeData.geometry?.coordinates || [];
    const startPt = coordsArr[0]
      ? { lat: coordsArr[0][1], lng: coordsArr[0][0] }
      : toLatLng(coords || DEFAULT_LAGOS_COORDS);

    try {
      const res = await api.post('/cardio/saved-routes', {
        name: routeData.name || defaultName,
        mode: routeData.mode || routeMode,
        distanceMeters: routeData.distanceMeters,
        geometry: routeData.geometry,
        start: startPt,
        seed: routeData.seed || 0,
        turnaroundPoint: routeData.turnaroundPoint || null,
        turnaroundIndex: routeData.turnaroundIndex ?? null,
        provider: routeData.provider || 'saved-route',
        attribution: routeData.attribution,
        metrics: routeData.metrics || null,
      });
      const savedDoc = res.data?.data;
      if (savedDoc) {
        const updated = [savedDoc, ...savedRoutes.filter((r) => (r.id || r._id) !== savedDoc.id)].slice(0, 20);
        setSavedRoutes(updated);
        if (typeof window !== 'undefined') {
          localStorage.setItem('cardio_saved_routes', JSON.stringify(updated));
        }
        setSavedMessage(`Route "${savedDoc.name}" saved to your database collection.`);
        setTimeout(() => setSavedMessage(null), 4000);
        return;
      }
    } catch {
      // Fallback safely to local storage when offline
    } finally {
      setIsSavingRoute(false);
    }

    const newSaved = [
      {
        id: routeData.routeId || `route_${Date.now()}`,
        name: defaultName,
        distanceKm: routeData.distanceKm,
        distanceMeters: routeData.distanceMeters,
        mode: routeData.mode,
        savedAt: new Date().toISOString(),
        geometry: routeData.geometry,
        bbox: routeData.bbox,
        turnaroundPoint: routeData.turnaroundPoint || null,
        turnaroundIndex: routeData.turnaroundIndex ?? null,
        provider: routeData.provider,
        metrics: routeData.metrics || null,
      },
      ...savedRoutes.slice(0, 19),
    ];
    setSavedRoutes(newSaved);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cardio_saved_routes', JSON.stringify(newSaved));
    }
    setSavedMessage('Route saved to your personal road work collection.');
    setTimeout(() => setSavedMessage(null), 4000);
  };

  // Save completed Free Run or Custom GPS track as a reusable CardioRoute
  const handleSaveCompletedTrackAsRoute = async (customName) => {
    if (!completedRun || isSavingRoute) return;
    const rawTrack = completedRun.trackPoints || [];
    const lineCoords = rawTrack
      .map((p) => [Number(p.lng), Number(p.lat)])
      .filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));

    if (lineCoords.length < 3 || (completedRun.coveredMeters || 0) < 300) {
      return;
    }

    setIsSavingRoute(true);
    try {
      const distKmLabel = (completedRun.coveredMeters / 1000).toFixed(2);
      const name = String(customName || '').trim() || `Free Run — ${distKmLabel} km`;
      const res = await api.post('/cardio/saved-routes', {
        name,
        mode: completedRun.mode || 'free',
        distanceMeters: Math.round(completedRun.coveredMeters),
        geometry: {
          type: 'LineString',
          coordinates: lineCoords,
        },
        start: { lat: lineCoords[0][1], lng: lineCoords[0][0] },
        provider: 'free-run-gps',
      });
      const savedDoc = res.data?.data;
      if (savedDoc) {
        const updated = [savedDoc, ...savedRoutes.filter((r) => (r.id || r._id) !== savedDoc.id)].slice(0, 20);
        setSavedRoutes(updated);
        if (typeof window !== 'undefined') {
          localStorage.setItem('cardio_saved_routes', JSON.stringify(updated));
        }
        setIsRouteSavedFromRun(true);
        setSavedMessage(`Free Run track saved as reusable route "${savedDoc.name}".`);
        setTimeout(() => setSavedMessage(null), 4000);
      }
    } catch (err) {
      console.error('[CardioShell] Failed to save completed track as route:', err);
      alert(err.response?.data?.message || 'Unable to save track as reusable route.');
    } finally {
      setIsSavingRoute(false);
    }
  };

  const handleDeleteSavedRoute = async (id) => {
    if (id && !String(id).startsWith('route_')) {
      try {
        await api.delete(`/cardio/saved-routes/${id}`);
      } catch {}
    }
    const updated = savedRoutes.filter((r) => (r.id || r._id) !== id);
    setSavedRoutes(updated);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cardio_saved_routes', JSON.stringify(updated));
    }
  };

  const handleLoadSavedRoute = (saved) => {
    const nextMode =
      saved.mode === 'free' ? 'custom' : ['loop', 'out-and-back', 'custom'].includes(saved.mode) ? saved.mode : 'loop';
    setRouteMode(nextMode);
    setIsDrawingMode(false);
    setRouteData({ ...saved, mode: saved.mode || nextMode });
    if (saved.bbox && saved.bbox.length === 4) {
      const southWest = [saved.bbox[1], saved.bbox[0]];
      const northEast = [saved.bbox[3], saved.bbox[2]];
      setMapBoundsTarget([southWest, northEast]);
    }
  };

  // Active position & accuracy state calculations
  const activePosition = coords || DEFAULT_LAGOS_COORDS;
  const gpsLockState = evaluateGpsLockState({
    permissionStatus,
    accuracy,
    isLocating,
    isSimulated,
    manualStartPinned,
    hasCoords: Boolean(coords),
    jumpCheck: gpsJumpCheck,
  });
  const isLowAccuracy = !isSimulated && !manualStartPinned && accuracy !== null && accuracy > 25;

  // Insecure context detection (HTTP access outside localhost/127.0.0.1)
  const isInsecureContext =
    typeof window !== 'undefined' &&
    window.isSecureContext === false &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';

  // Typed GPS Status Pill States + deterministic accuracy & jump gating
  const getGpsStatus = () => {
    if (isInsecureContext) {
      return {
        key: 'insecure',
        label: 'INSECURE CONTEXT (HTTP)',
        dotClass: 'bg-[var(--warning)] animate-pulse',
        textClass: 'text-[var(--warning-text)]',
        clickable: true,
        action: 'open_platform_limits',
        title: 'Click to view mobile HTTPS platform constraints',
        lockState: gpsLockState,
      };
    }
    if (permissionStatus === 'denied') {
      return {
        key: 'denied',
        label: 'GPS DENIED (ENABLE IN BROWSER)',
        dotClass: 'bg-[var(--danger)]',
        textClass: 'text-[var(--danger-text)]',
        clickable: true,
        action: 'open_denied_modal',
        title: 'Click to view 3-step browser permission fix instructions',
        lockState: gpsLockState,
      };
    }
    if (isSimulated) {
      return {
        key: 'simulated',
        label: 'SIMULATED GPS',
        dotClass: 'bg-[var(--info)]',
        textClass: 'text-[var(--info-text)]',
        clickable: false,
        lockState: gpsLockState,
      };
    }
    if (manualStartPinned && coords) {
      return {
        key: 'manual_pin',
        label: 'START PINNED ON MAP',
        dotClass: 'bg-[var(--success)]',
        textClass: 'text-[var(--success-text)]',
        clickable: false,
        lockState: gpsLockState,
      };
    }
    if (gpsJumpCheck?.isJump && coords) {
      return {
        key: 'jump_flagged',
        label: `LOCATION JUMP (${gpsJumpCheck.distanceMeters}m)`,
        dotClass: 'bg-[var(--warning)] animate-pulse',
        textClass: 'text-[var(--warning-text)]',
        clickable: false,
        isCoarse: true,
        lockState: gpsLockState,
      };
    }
    if (permissionStatus === 'granted' && coords) {
      const formattedAcc = formatGpsAccuracy(accuracy || 10);
      if (!gpsLockState.locked) {
        return {
          key: 'approximate',
          label: `LOCKING GPS, ACCURACY ${gpsLockState.accuracyMeters ?? Math.round(accuracy || 0)}m`,
          dotClass: 'bg-[var(--warning)] animate-pulse',
          textClass: 'text-[var(--warning-text)]',
          clickable: false,
          isCoarse: true,
          formattedAcc,
          lockState: gpsLockState,
        };
      }
      const fixClass = classifyGpsFix(accuracy);
      const isAmber = fixClass === 'moderate';
      return {
        key: 'locked',
        label: `LOCKED (${formattedAcc})`,
        dotClass: isAmber ? 'bg-[var(--warning)]' : 'bg-[var(--success)]',
        textClass: isAmber
          ? 'text-[var(--warning-text)]'
          : 'text-[var(--success-text)]',
        clickable: false,
        formattedAcc,
        lockState: gpsLockState,
      };
    }
    if (isLocating) {
      return {
        key: 'requesting',
        label: 'REQUESTING GPS...',
        dotClass: 'bg-[var(--info)] animate-ping',
        textClass: 'text-[var(--info-text)]',
        clickable: false,
        lockState: gpsLockState,
      };
    }
    return {
      key: 'offline',
      label: 'GPS OFFLINE',
      dotClass: 'bg-[var(--text-muted)]',
      textClass: 'text-[var(--text-secondary)]',
      clickable: false,
      lockState: gpsLockState,
    };
  };

  const handleStatusPillClick = () => {
    const status = getGpsStatus();
    if (status.action === 'open_denied_modal') {
      setShowPermissionModal(true);
    } else if (status.action === 'open_platform_limits') {
      setShowPlatformLimits(true);
      const el =
        document.getElementById('platform-limits-card') ||
        document.querySelector('[data-testid="platform-limits-card"]');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const { epochMs: nowMs } = useNow(60000);

  // Lagos sunset check for planned run duration
  const estimatedDurationMinutes = routeData
    ? Math.round(routeData.estimatedDurationSec / 60)
    : Math.round(targetDistanceKm * 5.5);
  const sunsetAdvisory = checkSunsetWarning(nowMs, estimatedDurationMinutes);

  if (isLiveTracking) {
    return (
      <InSessionLayout active={true} keepAwake={true}>
      <CardioLiveScreen
        initialCoords={activeCheckpoint?.currentCoords || coords || homeCoords}
        routeData={activeCheckpoint?.routeData || routeData}
        targetDistanceMeters={
          activeCheckpoint?.targetDistanceMeters ||
          (routeData ? routeData.distanceMeters : Math.round(targetDistanceKm * 1000))
        }
        mode={activeCheckpoint?.mode || routeMode}
        isSimulated={activeCheckpoint ? Boolean(activeCheckpoint.isSimulated) : isSimulated}
        restoredCheckpoint={activeCheckpoint}
        onFinishRun={(summary) => {
          setIsLiveTracking(false);
          setActiveCheckpoint(null);
          setRestoredCheckpoint(null);
          setCompletedRun(summary);
          setShowSummaryModal(true);
          setIsRunSaved(false);
          setIsRouteSavedFromRun(false);
          setBrokenBests([]);
        }}
        onCancelRun={() => {
          setIsLiveTracking(false);
          setActiveCheckpoint(null);
          setRestoredCheckpoint(null);
        }}
      />
      </InSessionLayout>
    );
  }

  // Render History & Personal Bests Tab
  if (cardioTab === 'history') {
    return (
      <div className="space-y-6 max-w-full min-w-0" data-testid="cardio-shell-container">
        <CardioHistoryAndBests onReturnToPlanner={() => setCardioTab('roadwork')} />
        {showSummaryModal && completedRun && (
          <CardioSummaryModal
            runData={completedRun}
            brokenBests={brokenBests}
            onSaveToLog={!isRunSaved ? handleSaveRunToLog : null}
            isSaving={isSavingRun}
            onClose={() => setShowSummaryModal(false)}
          />
        )}
      </div>
    );
  }

  // Render opt-in Live Route Mode (P6 Cardio Extension)
  if (cardioTab === 'live-route') {
    return (
      <div className="space-y-4 max-w-full min-w-0" data-testid="cardio-shell-container">
        <Suspense fallback={<CardioMapSkeleton />}>
          <LiveRouteModePanel
            initialCoords={coords || DEFAULT_LAGOS_COORDS}
            onClose={() => setCardioTab('roadwork')}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 max-w-full min-w-0" data-testid="cardio-shell-container">
      {/* ========================================================= */}
      {/* HEADER: CARDIO & ROAD WORK                                 */}
      {/* ========================================================= */}
      <div className="px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight font-display">
                Cardio &amp; Road Work
              </h1>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                Outdoor road work &amp; GPS
              </span>
              {isSimulated && (
                <span
                  data-testid="simulated-badge"
                  className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[var(--info-soft)] text-[var(--info)] border border-[var(--info-border)]"
                >
                  Dev Simulator Active (Lagos)
                </span>
              )}
              {routeData && (
                <span
                  data-testid="route-active-badge"
                  className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)] inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Route Snapped ({formatProviderName(routeData)})
                </span>
              )}
              {wakeLockActive && (
                <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)] inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" /> Screen Wake Lock
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Precision route mapping, outdoor distance pacing, and local telemetry.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              data-testid="toggle-live-route-btn"
              onClick={() => setCardioTab('live-route')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="Open opt-in Live Route Mode with auto-reroute & goal alarm"
            >
              <Navigation className="w-4 h-4 shrink-0 text-[var(--accent)]" />
              <span>Live Route Mode</span>
            </button>

            <button
              type="button"
              data-testid="toggle-history-view-btn"
              onClick={() => setCardioTab('history')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="View Personal Bests & Run History"
            >
              <Trophy className="w-4 h-4 shrink-0" />
              <span>PRs &amp; History</span>
            </button>

            {safetyCardDismissed && (
              <button
                type="button"
                data-testid="reopen-safety-card-btn"
                onClick={() => setSafetyCardDismissed(false)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs font-semibold transition-colors flex items-center gap-1.5"
                title="View Lagos road safety guide"
              >
                <ShieldAlert className="w-4 h-4 text-[var(--warning)] shrink-0" />
                <span>Safety Briefing</span>
              </button>
            )}

            <button
              type="button"
              data-testid="toggle-platform-limits-btn"
              onClick={() => setShowPlatformLimits((prev) => !prev)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs font-semibold transition-colors flex items-center gap-1.5"
            >
              <Smartphone className="w-4 h-4 text-[var(--info)] shrink-0" />
              <span>Platform Limits</span>
              {showPlatformLimits ? (
                <ChevronUp className="w-4 h-4 text-[var(--text-secondary)]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* INTERRUPTED SESSION CHECKPOINT RECOVERY BANNER            */}
      {/* ========================================================= */}
      {restoredCheckpoint && (
        <div
          data-testid="cardio-resume-checkpoint-banner"
          className="p-4 sm:p-5 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <h3 className="text-sm font-bold text-[var(--warning)]">
              Interrupted Road Work Session Detected
            </h3>
            <p className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              {(restoredCheckpoint.coveredMeters / 1000).toFixed(2)} km • Wall-clock timer:{' '}
              {formatDuration(restoredCheckpoint.timers?.elapsedSec || 0)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="cardio-resume-checkpoint-btn"
              onClick={() => {
                setActiveCheckpoint(restoredCheckpoint);
                setIsLiveTracking(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--warning)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold transition-opacity"
            >
              Resume Session
            </button>
            <button
              type="button"
              data-testid="cardio-discard-checkpoint-btn"
              onClick={() => {
                if (window.confirm('Discard your unfinished road work session? Unsaved telemetry will be removed.')) {
                  localStorage.removeItem(CARDIO_LIVE_CHECKPOINT_KEY);
                  setRestoredCheckpoint(null);
                }
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* COMPLETED RUN CELEBRATION SUMMARY CARD                    */}
      {/* ========================================================= */}
      {completedRun && (
        <div
          data-testid="completed-run-celebration"
          className="p-5 sm:p-6 rounded-2xl border border-[var(--success-border)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[var(--success-soft)] text-[var(--success)] flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Road work session recorded
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  GPS telemetry and distance logged successfully.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="dismiss-celebration-btn"
              onClick={() => setCompletedRun(null)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors shrink-0"
              aria-label="Dismiss completed run summary"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Distance</span>
              <span
                className="text-xl font-bold font-mono tabular-nums text-[var(--success)] mt-0.5 block"
                data-testid="summary-distance"
              >
                {(completedRun.coveredMeters / 1000).toFixed(2)} km
              </span>
            </div>
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Moving time</span>
              <span
                className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block"
                data-testid="summary-time"
              >
                {formatDuration(completedRun.movingSec)}
              </span>
            </div>
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <span className="text-xs font-medium text-[var(--text-secondary)] block">Average pace</span>
              <span
                className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block"
                data-testid="summary-pace"
              >
                {formatPace(completedRun.avgPaceSec)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Compact Privacy Explainer & GPS Controls Strip */}
      {permissionStatus !== 'granted' && showPrivacyNotice && (
        <div
          data-testid="privacy-explainer-card"
          className="px-4 py-2.5 rounded-2xl border border-[var(--info-border)] bg-[var(--bg-surface)] text-[var(--text-primary)] space-y-2 shadow-[var(--shadow-sm)]"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--info-soft)] text-[var(--info)] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Privacy-First Road Work
                  </h3>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--info-soft)] text-[var(--info)] border border-[var(--info-border)]">
                    Local Telemetry
                  </span>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)]">
                    Zero AI Sharing
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Used only while you run; never sent to AI; deletable on reset.{' '}
                  <button
                    type="button"
                    data-testid="toggle-privacy-details-btn"
                    onClick={() => setShowPrivacyDetails((prev) => !prev)}
                    className="inline-flex items-center min-h-[44px] sm:min-h-0 py-0.5 px-1 text-[var(--accent)] font-semibold hover:underline"
                  >
                    {showPrivacyDetails ? 'Hide details' : 'Privacy details'}
                  </button>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="cardio-request-location-btn"
                onClick={handleRequestLocation}
                disabled={isLocating}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50"
              >
                <Navigation className="w-4 h-4" />
                <span>{isLocating ? 'Acquiring GPS Signal...' : 'Enable Location Tracking'}</span>
              </button>

              <button
                type="button"
                data-testid="cardio-simulate-btn"
                onClick={handleUseSimulatedLocation}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Compass className="w-4 h-4 text-[var(--info)]" />
                <span>Simulate GPS (Lagos Dev)</span>
              </button>
            </div>
          </div>

          {showPrivacyDetails && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--border-subtle)] text-xs">
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
                <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--success)]" />
                  Zero AI Sharing &amp; Private Telemetry
                </span>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Live GPS tracks never leave your device. Planned waypoints route only through our proxy and never go to Groq or any AI model.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
                <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--info)]" />
                  Active Run Only
                </span>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Location requests operate strictly during outdoor sessions. Background polling is never sustained.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
                <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-[var(--danger)]" />
                  Total Deletability
                </span>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Tracks and telemetry can be wiped at any point in Settings or via Bodyweight Reset.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* GEOLOCATION ERROR / WARNING STATES                         */}
      {/* ========================================================= */}
      {permissionError && (
        <div
          data-testid="cardio-permission-error"
          className="p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--text-primary)] text-xs flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-[var(--danger)] shrink-0 mt-0.5" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <span className="font-semibold block text-[var(--danger)]">
              Location Acquisition Issue ({permissionStatus})
            </span>
            <p className="leading-relaxed text-xs text-[var(--text-secondary)]">{permissionError}</p>
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRequestLocation}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--danger)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                Retry GPS
              </button>
              <button
                type="button"
                onClick={handleUseSimulatedLocation}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--danger-border)] bg-[var(--bg-surface)] text-[var(--danger)] text-xs font-semibold hover:bg-[var(--bg-elevated)] transition-colors"
              >
                Use Lagos Dev Simulator
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Route Generation Error Notice */}
      {routeError && (
        <div
          data-testid="cardio-route-error"
          id="routing-engine-advisory"
          className="p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--text-primary)] text-xs flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-[var(--danger)] shrink-0 mt-0.5" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[var(--danger)]">
                Routing Engine Advisory
              </span>
              <span className="px-2 py-0.5 rounded text-xs font-mono bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                OpenRouteService
              </span>
            </div>
            <p className="leading-relaxed text-xs text-[var(--text-secondary)]">{routeError}</p>
            <p className="text-xs text-[var(--text-secondary)] pt-0.5">
              To resolve this in development, ensure routing engine credentials are
              configured in <code className="font-mono">server/.env</code>. Alternatively, switch
              to <strong>Free Run</strong> mode to track distance freely without a pre-drawn line.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRouteMode('free')}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--success)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                Switch to Free Run Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  setCooldownSeconds(0);
                  handleGenerateRoute();
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--danger-border)] bg-[var(--bg-surface)] text-[var(--danger)] text-xs font-semibold hover:bg-[var(--bg-elevated)] transition-colors"
              >
                Retry Route
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Success Notice */}
      {savedMessage && (
        <div className="p-3.5 rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--text-primary)] text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
          <span>{savedMessage}</span>
        </div>
      )}

      {/* GPS Accuracy Guard, Retry Location & Manual Map Pin Strip */}
      {!isSimulated &&
        (gpsLockState.warning ||
          gpsLockState.needsManualOrRetry ||
          permissionStatus === 'granted' ||
          isLocating) && (
          <div
            data-testid="cardio-gps-advisory-banner"
            className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              gpsLockState.warning
                ? 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--text-primary)]'
                : 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--text-primary)]'
            }`}
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              {gpsLockState.warning ? (
                <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5 sm:mt-0" />
              ) : (
                <Navigation className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5 sm:mt-0" />
              )}
              <div className="space-y-0.5 min-w-0">
                <p className="font-semibold text-xs text-[var(--text-primary)]">
                  {gpsLockState.label}
                  {coords && !gpsLockState.warning
                    ? ` (${coords[0].toFixed(4)}°N, ${coords[1].toFixed(4)}°E)`
                    : ''}
                </p>
                {gpsLockState.warning && (
                  <p className="text-xs text-[var(--text-secondary)]">{gpsLockState.warning}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="cardio-retry-location-btn"
                onClick={handleRequestLocation}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] text-xs font-semibold transition-colors"
              >
                {isLocating ? 'Retrying GPS…' : 'Retry location'}
              </button>
              {(gpsLockState.needsManualOrRetry || !gpsLockState.locked) && (
                <button
                  type="button"
                  data-testid="cardio-set-start-map-btn"
                  onClick={() => {
                    setIsDrawingMode(false);
                    mapPreviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                >
                  Set my start point on the map
                </button>
              )}
            </div>
          </div>
        )}

      {/* ========================================================= */}
      {/* MAIN CARDIO INTERFACE: MAP & CONTROL PANEL                */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_370px] gap-4 items-start">
        {/* VECTOR MAP VIEW - Non-overlapping status bar above map frame */}
        <div ref={mapPreviewSectionRef} className="space-y-2 min-w-0 lg:sticky lg:top-20">
          {(() => {
            const status = getGpsStatus();
            return (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="gps-status-pill"
                  onClick={status.clickable ? handleStatusPillClick : undefined}
                  title={status.title || status.label}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] flex flex-wrap items-center gap-2 text-xs transition-all max-w-full ${
                    status.clickable
                      ? 'cursor-pointer hover:border-[var(--accent-border)]'
                      : 'cursor-default'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${status.dotClass}`} />
                    <span
                      className={`font-semibold font-mono ${status.textClass}`}
                      data-testid="gps-status-label"
                    >
                      {status.label}
                    </span>
                  </span>

                  {coords && (
                    <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                      {coords[0].toFixed(4)}°N, {coords[1].toFixed(4)}°E
                    </span>
                  )}

                  {status.clickable && (
                    <span className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-0.5">
                      <span>Tap to resolve</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>

                {status.isCoarse && (
                  <div
                    data-testid="cardio-coarse-gps-advisory"
                    className="px-3 py-2 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning)] text-xs font-medium flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      This looks approximate — Retry location or tap map to pin start
                    </span>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="relative w-full h-[56dvh] sm:h-[580px] lg:h-[calc(100vh-150px)] min-h-[460px] max-h-[880px] rounded-2xl border border-[var(--border-subtle)] overflow-hidden shadow-[var(--shadow-sm)] bg-[var(--bg-canvas)]">
            <Suspense fallback={<CardioMapSkeleton className="w-full h-full" />}>
              <CardioVectorMap
                center={mapCenterTarget}
                zoom={15}
                routeData={routeData}
                routeMode={routeMode}
                userCoords={coords}
                userAccuracy={accuracy}
                userHeading={null}
                isSimulated={isSimulated}
                isDrawingMode={isDrawingMode}
                setIsDrawingMode={setIsDrawingMode}
                rawStroke={rawStroke}
                setRawStroke={setRawStroke}
                waypoints={customWaypoints}
                setWaypoints={setCustomWaypoints}
                onSnapToRoads={handleSnapCustomPath}
                isSnapping={isSnapping}
                snapError={snapError}
                onRetrySnap={() => handleSnapCustomPath(rawStroke)}
                onAcceptStraightLine={handleAcceptStraightLine}
                onClearDrawing={handleClearDrawing}
                onRecenter={handleRecenter}
                onSelectStartLocation={(newLatLng) => {
                  stopLocationAcquisition();
                  setIsLocating(false);
                  setCoords(newLatLng);
                  setAccuracy(10);
                  setPermissionStatus('granted');
                  setIsSimulated(false);
                  setManualStartPinned(true);
                  setGpsJumpCheck(null);
                  setPermissionError(null);
                  setMapCenterTarget(newLatLng);
                }}
                heightClass="h-full w-full"
              >
                {/* Floating Route Distance HUD (kept compact top-left away from right-side controls) */}
                {routeData && (
                  <div
                    data-testid="route-metrics-hud"
                    className="absolute top-3 left-3 z-20 p-2.5 sm:p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-md)] space-y-1 text-xs pointer-events-auto max-w-[calc(100%-76px)] sm:max-w-[260px]"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 rounded-md">
                        {(routeData.mode || routeMode).toUpperCase()} CIRCUIT
                      </span>
                      {routeData.tolerancePercent !== undefined && (
                        <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                          ±{routeData.tolerancePercent}% target
                        </span>
                      )}
                    </div>
                    <div
                      className="text-sm sm:text-base font-bold font-mono tabular-nums text-[var(--text-primary)]"
                      data-testid="hud-total-distance"
                    >
                      {routeData.distanceKm.toFixed(2)} km{' '}
                      <span className="text-xs font-normal text-[var(--text-secondary)]">
                        ({routeData.distanceMeters.toLocaleString()} m)
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Est. duration: ~{Math.round(routeData.estimatedDurationSec / 60)} min
                      </span>
                    </div>
                  </div>
                )}
              </CardioVectorMap>
            </Suspense>
          </div>

          <div className="text-xs text-[var(--text-secondary)] font-mono flex flex-wrap items-center justify-between gap-2 px-1">
            <span>
              Engine: {routeData ? formatProviderName(routeData) : 'OSRM Foot / Valhalla'} + OpenFreeMap
            </span>
            <span>Terrain: Urban Paved / Flat</span>
          </div>
        </div>

        {/* CONTROL PANEL (MOBILE-FIRST) */}
        <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-5">
          <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Route setup
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Select your road work mode and configure route parameters.
              </p>
            </div>
            {routeData && (
              <button
                type="button"
                data-testid="cardio-clear-route-btn"
                onClick={handleClearRoute}
                className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--bg-elevated)] flex items-center gap-1 transition-colors shrink-0"
                title="Clear route"
              >
                <X className="w-4 h-4" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {/* Mode Selector Tabs */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)] block">
              Navigation mode
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Route Mode Selector">
              {[
                { key: 'loop', label: 'Loop Circuit', icon: RotateCcw },
                { key: 'out-and-back', label: 'Out & Back', icon: Compass },
                { key: 'free', label: 'Free Run', icon: Play },
                { key: 'custom', label: 'Custom Path', icon: Navigation },
              ].map((m) => {
                const isSelected = routeMode === m.key;
                const Icon = m.icon;
                return (
                  <button
                    key={m.key}
                    type="button"
                    data-testid={`mode-btn-${m.key}`}
                    onClick={() => {
                      setRouteMode(m.key);
                      setRouteData(null);
                      if (m.key === 'custom') {
                        setIsDrawingMode(true);
                      } else {
                        setIsDrawingMode(false);
                      }
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 border text-left ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Circuit Drawing Mission Control Card */}
          {routeMode === 'custom' && (
            <div className="p-4 rounded-xl border border-[var(--info-border)] bg-[var(--info-soft)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--info)] flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5" />
                  Custom circuit drawing
                </span>
                {rawStroke.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-[var(--info)] font-semibold" data-testid="custom-measured-distance">
                    {(computePathDistanceMeters(rawStroke) / 1000).toFixed(2)} km
                  </span>
                )}
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Draw a freehand loop on the map or click sequential points. The engine will snap to pedestrian-safe roads and automatically close the loop if within ~80m.
              </p>

              <div className="space-y-2 pt-1">
                {!isDrawingMode && !routeData ? (
                  <button
                    type="button"
                    data-testid="start-drawing-btn"
                    onClick={() => {
                      setIsDrawingMode(true);
                      setRouteData(null);
                      if (typeof document !== 'undefined') {
                        document
                          .querySelector('[data-testid="cardio-vector-map-root"]')
                          ?.scrollIntoView({ behavior: 'auto', block: 'center' });
                      }
                    }}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>{rawStroke.length > 0 ? 'Resume Drawing' : 'Start Drawing on Map'}</span>
                  </button>
                ) : isDrawingMode ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="custom-snap-btn"
                      onClick={() => handleSnapCustomPath()}
                      disabled={rawStroke.length < 2 || isSnapping}
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Sparkles className={`w-4 h-4 ${isSnapping ? 'animate-spin' : ''}`} />
                      <span>{isSnapping ? 'Snapping to Roads...' : 'Snap to Roads'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDrawingMode(false)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs font-semibold"
                    >
                      Done
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Target Distance Selector */}
          {routeMode !== 'custom' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Target distance
                </span>
                <span className="text-sm font-bold font-mono tabular-nums text-[var(--accent)]">
                  {targetDistanceKm.toFixed(1)} km ({(targetDistanceKm * 1000).toLocaleString()} m)
                </span>
              </div>

              {/* Quick Pills */}
              <div className="flex items-center gap-1.5">
                {[1.0, 3.0, 5.0, 10.0, 21.1].map((dist) => (
                  <button
                    key={dist}
                    type="button"
                    data-testid={`quick-dist-${dist}km`}
                    onClick={() => setTargetDistanceKm(dist)}
                    className={`flex-1 min-h-[44px] rounded-xl text-xs font-mono font-semibold border transition-colors ${
                      targetDistanceKm === dist
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {dist === 21.1 ? '21k' : `${dist}k`}
                  </button>
                ))}
              </div>

              <div className="min-h-[28px] flex items-center">
                <input
                  type="range"
                  min="0.5"
                  max="21.1"
                  step="0.5"
                  value={targetDistanceKm}
                  onChange={(e) => setTargetDistanceKm(parseFloat(e.target.value))}
                  className="w-full accent-[var(--accent)] cursor-pointer h-2 bg-[var(--bg-elevated)] rounded-lg appearance-none"
                  aria-label="Target Distance Slider"
                />
              </div>
            </div>
          )}

          {/* Route Preferences */}
          {routeMode !== 'free' && (
            <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)] block pb-1">
                Terrain &amp; safety filters
              </span>
              <label className="min-h-[44px] text-[var(--text-primary)] cursor-pointer flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={avoidSteps}
                  onChange={(e) => setAvoidSteps(e.target.checked)}
                  className="w-4 h-4 rounded accent-[var(--accent)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                />
                <span>Avoid Pedestrian Steps &amp; Overpasses</span>
              </label>
              <label className="min-h-[44px] text-[var(--text-primary)] cursor-pointer flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={preferGreen}
                  onChange={(e) => setPreferGreen(e.target.checked)}
                  className="w-4 h-4 rounded accent-[var(--accent)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                />
                <span>Favor Quiet / Residential Pavements</span>
              </label>
            </div>
          )}

          {/* Active Generated Route Summary Display */}
          {(() => {
            const hasValidRouteGeometry = Boolean(routeData?.geometry?.coordinates?.length >= 2);
            const measuredRouteMeters = hasValidRouteGeometry
              ? (routeData.distanceMeters || Math.round(computePathDistanceMeters(routeData.geometry.coordinates)))
              : 0;
            const measuredRouteKm = (measuredRouteMeters / 1000).toFixed(2);

            if (hasValidRouteGeometry) {
              return (
                <div className="p-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--accent)]">
                      {routeMode === 'custom' && routeData.isStraightLine
                        ? 'Custom Freehand Route'
                        : routeMode === 'custom'
                        ? 'Route Snapped (Custom)'
                        : routeMode === 'out-and-back'
                        ? 'Out & Back Route'
                        : 'Loop Circuit Route'}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]" data-testid="route-seed-label">
                      Seed #{routeData.seed}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                      Target: {targetDistanceKm.toFixed(2)} km • Route:{' '}
                      <span className="font-semibold text-[var(--text-primary)]">{measuredRouteKm} km</span>
                    </div>
                    <div
                      className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]"
                      data-testid="route-total-distance"
                    >
                      {measuredRouteKm} km{' '}
                      <span className="text-xs font-normal text-[var(--text-secondary)]">
                        ({measuredRouteMeters.toLocaleString()} m)
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Est. duration: ~{Math.round((routeData.estimatedDurationSec || (measuredRouteMeters / 1000) * 330) / 60)} min (@ 5:30/km)
                      </span>
                    </div>

                    {routeData.metrics && (
                      <div
                        data-testid="route-quality-stats"
                        className="flex items-center flex-wrap gap-1.5 pt-1 text-xs font-mono tabular-nums text-[var(--text-secondary)]"
                      >
                        <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                          {routeData.metrics.streetCount || 0} streets
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                          {routeData.metrics.turnsPerKm ?? 0} turns/km
                        </span>
                        {routeData.metrics.backtrackingRatio !== undefined && (
                          <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                            {Math.round((routeData.metrics.backtrackingRatio || 0) * 100)}% overlap
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Loop Alternatives Selector */}
                  {routeData.alternatives && routeData.alternatives.length > 1 && (
                    <div className="pt-2 border-t border-[var(--accent-border)]">
                      <div className="text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Street loop options
                      </div>
                      <div className="grid grid-cols-3 gap-1.5" data-testid="route-alternatives-container">
                        {routeData.alternatives.map((alt, idx) => {
                          const isSelected = (routeData.selectedAlternativeIndex ?? 0) === idx;
                          return (
                            <button
                              key={alt.id || idx}
                              type="button"
                              data-testid={`alt-loop-btn-${idx}`}
                              onClick={() => handleSelectAlternative(idx)}
                              className={`min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors text-center border ${
                                isSelected
                                  ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                              }`}
                            >
                              <div className="truncate">{alt.label || `Loop ${String.fromCharCode(65 + idx)}`}</div>
                              <div
                                className={`text-xs font-mono tabular-nums ${
                                  isSelected ? 'opacity-90' : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                {alt.distanceKm.toFixed(2)} km
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Custom Path Waypoints Summary & Re-draw */}
                  {routeMode === 'custom' && (
                    <div className="pt-2 border-t border-[var(--accent-border)] flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {customWaypoints.length > 0
                          ? `${customWaypoints.length} Road-Snapped Waypoints`
                          : 'Custom Drawn Route'}
                      </span>
                      <button
                        type="button"
                        data-testid="redraw-custom-btn"
                        onClick={() => {
                          setIsDrawingMode(true);
                          setRouteData(null);
                        }}
                        className="min-h-[44px] px-2 text-xs text-[var(--accent)] font-semibold hover:underline"
                      >
                        Re-draw
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      data-testid="cardio-regenerate-route-btn"
                      onClick={handleRegenerateRoute}
                      disabled={isGeneratingRoute || cooldownSeconds > 0}
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      title="Try a different candidate seed"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingRoute ? 'animate-spin' : ''}`} />
                      <span>Regenerate</span>
                    </button>

                    <button
                      type="button"
                      data-testid="cardio-save-route-btn"
                      onClick={handleSaveRoute}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      title="Save to your road work routes"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-[var(--info)]" />
                      <span>Save</span>
                    </button>

                    <button
                      type="button"
                      data-testid="cardio-export-gpx-btn"
                      onClick={handleExportGPX}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      title="Download route as GPX file"
                    >
                      <Download className="w-3.5 h-3.5 text-[var(--success)]" />
                      <span>GPX</span>
                    </button>
                  </div>
                </div>
              );
            }

            return (
              /* Pacing & Duration Estimates prior to generation */
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" /> Est. duration (5:30/km)
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                    ~{Math.round(targetDistanceKm * 5.5)} min
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" /> Est. energy burn
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                    ~{Math.round(targetDistanceKm * 65)} kcal
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-[var(--info)] shrink-0" /> Surface rating
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    Urban Flat (Paved)
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Route Generation Error Banner with Retry */}
          {routeError && (
            <div
              data-testid="cardio-route-error-banner"
              className="p-3.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--text-primary)] text-xs space-y-2"
            >
              <div className="flex items-center gap-2 font-semibold text-[var(--danger)]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Route generation failed</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">{routeError}</p>
              <button
                type="button"
                data-testid="cardio-retry-route-btn"
                onClick={() => handleGenerateRoute()}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--danger)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 transition-opacity"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry route generation</span>
              </button>
            </div>
          )}

          {/* Lagos Sunset Safety Advisory Notice */}
          {sunsetAdvisory.passesSunset && (
            <div
              data-testid="cardio-sunset-warning"
              className="p-3.5 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--text-primary)] text-xs flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
              <div className="space-y-0.5 flex-1">
                <span className="font-semibold block text-[var(--warning)]">
                  Daylight notice — Lagos sunset advisory
                </span>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {sunsetAdvisory.warningMessage}
                </p>
              </div>
            </div>
          )}

          {/* Action Launch Buttons */}
          <div className="space-y-2 pt-1">
            {routeMode === 'free' ? (
              <div className="space-y-2">
                <button
                  type="button"
                  data-testid="cardio-start-free-run-btn"
                  disabled={
                    !isSimulated &&
                    !manualStartPinned &&
                    (isLocating || (permissionStatus !== 'prompt' && !gpsLockState.canStartRun))
                  }
                  onClick={() => {
                    if (
                      gpsLockState.canStartRun ||
                      isSimulated ||
                      manualStartPinned
                    ) {
                      stopLocationAcquisition();
                      setIsLiveTracking(true);
                    } else {
                      handleRequestLocation();
                    }
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] text-sm font-semibold flex items-center justify-center gap-2 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Free Run ({targetDistanceKm.toFixed(1)} km)</span>
                </button>
                {permissionStatus !== 'granted' ? (
                  <p className="text-xs text-[var(--text-secondary)] text-center">
                    Tap above to acquire live GPS, or use{' '}
                    <button
                      type="button"
                      onClick={handleUseSimulatedLocation}
                      className="text-[var(--accent)] underline font-semibold min-h-[44px] px-1"
                    >
                      Simulate GPS
                    </button>{' '}
                    for indoor testing.
                  </p>
                ) : !gpsLockState.canStartRun ? (
                  <p className="text-xs text-[var(--warning)] text-center">
                    Waiting for GPS lock (≤50m accuracy) — Retry location or tap map to set start.
                  </p>
                ) : null}
              </div>
            ) : (routeData?.geometry?.coordinates?.length >= 2) ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  data-testid="cardio-start-run-btn"
                  disabled={
                    !isSimulated &&
                    !manualStartPinned &&
                    permissionStatus !== 'prompt' &&
                    !gpsLockState.canStartRun
                  }
                  onClick={() => {
                    stopLocationAcquisition();
                    setIsLiveTracking(true);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Road Work Run</span>
                </button>
                {!isSimulated && !manualStartPinned && permissionStatus !== 'prompt' && !gpsLockState.canStartRun && (
                  <p className="text-xs text-[var(--warning)] text-center">
                    GPS accuracy must lock within 50m (or tap map to pin start) before launching.
                  </p>
                )}
              </div>
            ) : routeMode === 'custom' ? (
              <button
                type="button"
                data-testid="cardio-draw-route-btn"
                onClick={() => {
                  setIsDrawingMode(true);
                  setRouteData(null);
                  if (typeof document !== 'undefined') {
                    document
                      .querySelector('[data-testid="cardio-vector-map-root"]')
                      ?.scrollIntoView({ behavior: 'auto', block: 'center' });
                  }
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Pencil className="w-4 h-4" />
                <span>{rawStroke.length > 0 ? 'Resume Drawing' : 'Draw Custom Route on Map'}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="cardio-generate-route-btn"
                disabled={isGeneratingRoute || cooldownSeconds > 0}
                onClick={() => handleGenerateRoute()}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50 disabled:cursor-not-allowed"
                title="Generate walking route via OpenRouteService"
              >
                <Navigation className={`w-4 h-4 ${isGeneratingRoute ? 'animate-spin' : ''}`} />
                <span>
                  {cooldownSeconds > 0
                    ? `Rate Limited (${cooldownSeconds}s cooldown)`
                    : isGeneratingRoute
                    ? 'Calculating Best Path...'
                    : `Generate Route (${routeMode})`}
                </span>
              </button>
            )}

            {routeMode !== 'free' && (
              <button
                type="button"
                data-testid="cardio-switch-free-run-btn"
                onClick={() => {
                  setRouteMode('free');
                  setRouteData(null);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 text-[var(--success)]" />
                <span>Or run free (no pre-set route)</span>
              </button>
            )}
          </div>

          {/* Saved Routes Gallery Drawer */}
          {savedRoutes.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                Saved routes ({savedRoutes.length})
              </span>
              <div className="space-y-1.5 max-h-[180px] overflow-y-auto pr-1 [scrollbar-width:thin]">
                {savedRoutes.map((saved) => {
                  const sid = saved.id || saved._id;
                  return (
                    <div
                      key={sid}
                      data-testid={`saved-route-item-${sid}`}
                      className="px-2.5 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadSavedRoute(saved)}
                        className="min-h-[44px] font-medium text-[var(--text-primary)] hover:text-[var(--accent)] text-left truncate flex-1"
                      >
                        {saved.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedRoute(sid)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--danger)] transition-colors shrink-0"
                        title="Delete saved route"
                        aria-label={`Delete saved route ${saved.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lagos Practical Road Safety & Platform Advisory (O5 stacked mobile-friendly layout) */}
      {!safetyCardDismissed && (
        <div
          data-testid="cardio-safety-card"
          className="p-4 sm:p-5 rounded-2xl border border-[var(--warning-border)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--warning-soft)] text-[var(--warning)] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-base font-bold text-[var(--text-primary)] leading-snug">
                  Road awareness in {homeCityName}
                  <span className="sr-only"> (Practical Road Safety // {homeCityName} Road Work)</span>
                </h3>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Pragmatic guidelines for outdoor running in urban environments.
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="cardio-safety-dismiss-btn"
              onClick={handleDismissSafetyCard}
              className="w-full sm:w-auto sm:self-start min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Got it<span className="sr-only">, stay alert</span>
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1 text-xs">
            <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
              <span className="font-semibold text-[var(--text-primary)] block">
                1. Daylight &amp; ground
              </span>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Run in daylight or well-lit avenues. Lagos curbs and walkways can have sudden
                drainage openings or uneven slabs.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
              <span className="font-semibold text-[var(--text-primary)] block">
                2. Traffic &amp; bikes
              </span>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Run facing oncoming vehicular flow when off sidewalks. Keep one ear unplugged from
                headphones for bike awareness.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
              <span className="font-semibold text-[var(--text-primary)] block">
                3. Share your route
              </span>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Share your intended loop and estimated turnaround time with a trusted contact before
                leaving.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
              <span className="font-semibold text-[var(--text-primary)] block">
                4. Enclosed circuits
              </span>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Prefer gated residential estates (e.g. Lekki 1, Ikoyi, Ikeja GRA) or protected
                loops over unseparated expressways.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
              <span className="font-semibold text-[var(--text-primary)] block">
                5. Phone &amp; ID
              </span>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Carry a charged mobile phone with emergency numbers saved, alongside a form of
                identification.
              </p>
            </div>
          </div>
        </div>
      )}

      {showPlatformLimits && (
        <div
          data-testid="platform-limits-card"
          className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs space-y-3 shadow-[var(--shadow-sm)]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold text-sm">
              <Smartphone className="w-4 h-4 text-[var(--info)]" />
              <span>Platform Constraints &amp; Technical Advisory</span>
            </div>
            <button
              type="button"
              onClick={() => setShowPlatformLimits(false)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
              title="Hide platform limits"
              aria-label="Hide platform limits"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[var(--text-secondary)]">
            <div className="space-y-1 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5 text-xs">
                <Lock className="w-3.5 h-3.5 text-[var(--accent)]" />
                Secure Context (HTTPS) for Mobile Testing
              </span>
              <p className="leading-relaxed text-xs">
                Modern mobile browsers strictly enforce secure contexts for Geolocation APIs. While{' '}
                <code className="text-[var(--accent-text)] font-mono">http://localhost</code>{' '}
                operates freely on your PC, testing on your smartphone over local Wi-Fi requires an
                HTTPS tunnel (such as{' '}
                <code className="font-mono text-[var(--info)]">ngrok http 5174</code> or
                Cloudflare Tunnel) or an SSL deployment.
              </p>
            </div>

            <div className="space-y-1 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5 text-xs">
                <Zap className="w-3.5 h-3.5 text-[var(--warning)]" />
                Browser Background Throttling
              </span>
              <p className="leading-relaxed text-xs">
                Mobile web applications cannot sustain uninhibited GPS polling once the device
                screen locks or the browser tab is minimized. Room Zero automatically engages the{' '}
                <strong>Screen Wake Lock API</strong> to keep the screen active during road work. A
                dedicated native wrapper (PWA or Capacitor) will be introduced in subsequent phases
                for continuous background running.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Road Work Run Summary & Performance Debrief Modal */}
      {showSummaryModal && completedRun && (
        <CardioSummaryModal
          runData={completedRun}
          brokenBests={brokenBests}
          onSaveToLog={!isRunSaved ? handleSaveRunToLog : null}
          isSaving={isSavingRun}
          onSaveAsRoute={handleSaveCompletedTrackAsRoute}
          isSavingRoute={isSavingRoute}
          isRouteSaved={isRouteSavedFromRun}
          onClose={() => setShowSummaryModal(false)}
        />
      )}

      {/* 3-Step Browser Permission Fix Diagnostic Modal */}
      {showPermissionModal && (
        <div
          data-testid="cardio-permission-modal"
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-[var(--shadow-lg)] space-y-4 text-[var(--text-primary)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Enable location access
                </h3>
              </div>
              <button
                type="button"
                data-testid="close-permission-modal-btn"
                onClick={() => setShowPermissionModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Your browser has denied location access for this site. To track live outdoor road work,
              restore permissions in 3 steps:
            </p>

            <ol className="text-xs space-y-2.5">
              <li className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-[var(--text-on-accent)] flex items-center justify-center shrink-0 font-bold font-mono text-xs mt-0.5">
                  1
                </span>
                <div className="space-y-0.5">
                  <strong className="text-[var(--text-primary)] block text-xs">
                    Click the Site Settings icon
                  </strong>
                  <span className="text-xs text-[var(--text-secondary)] leading-relaxed block">
                    In your browser URL / address bar, click the padlock or site settings control icon.
                  </span>
                </div>
              </li>
              <li className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-[var(--text-on-accent)] flex items-center justify-center shrink-0 font-bold font-mono text-xs mt-0.5">
                  2
                </span>
                <div className="space-y-0.5">
                  <strong className="text-[var(--text-primary)] block text-xs">
                    Toggle Location to &quot;Allow&quot;
                  </strong>
                  <span className="text-xs text-[var(--text-secondary)] leading-relaxed block">
                    Locate &quot;Location&quot; under Site Permissions and switch permission from &quot;Block&quot; to &quot;Allow&quot;.
                  </span>
                </div>
              </li>
              <li className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-[var(--text-on-accent)] flex items-center justify-center shrink-0 font-bold font-mono text-xs mt-0.5">
                  3
                </span>
                <div className="space-y-0.5">
                  <strong className="text-[var(--text-primary)] block text-xs">
                    Retry GPS acquisition
                  </strong>
                  <span className="text-xs text-[var(--text-secondary)] leading-relaxed block">
                    Click Retry GPS below or reload the page to acquire satellite telemetry.
                  </span>
                </div>
              </li>
            </ol>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                data-testid="modal-retry-gps-btn"
                onClick={() => {
                  setShowPermissionModal(false);
                  handleRequestLocation();
                }}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Retry GPS</span>
              </button>
              <button
                type="button"
                data-testid="modal-use-simulator-btn"
                onClick={() => {
                  setShowPermissionModal(false);
                  handleUseSimulatedLocation();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs font-semibold transition-colors"
              >
                Dev Simulator
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CardioShell;
