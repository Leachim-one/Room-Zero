import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import api from '../../api/axios';
import { useNow } from '../../context/NowContext.jsx';
import CardioLiveScreen from './CardioLiveScreen.jsx';
import CardioSummaryModal from './CardioSummaryModal.jsx';
import CardioHistoryAndBests from './CardioHistoryAndBests.jsx';
import CardioMapSkeleton from './CardioMapSkeleton.jsx';
import voiceAudioService from '../../services/voiceAudioService.js';
const CardioVectorMap = lazy(() => import('./CardioVectorMap.jsx'));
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
  const [mapCenterTarget, setMapCenterTarget] = useState(DEFAULT_LAGOS_COORDS);
  const [mapBoundsTarget, setMapBoundsTarget] = useState(null);

  const handleRecenter = () => {
    setMapBoundsTarget(null);
    if (coords) {
      setMapCenterTarget([...coords]);
    } else {
      setMapCenterTarget(DEFAULT_LAGOS_COORDS);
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
        dotClass: 'bg-amber-500 animate-pulse',
        textClass: 'text-amber-600 dark:text-amber-400',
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
        dotClass: 'bg-rose-500',
        textClass: 'text-rose-600 dark:text-rose-400',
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
        dotClass: 'bg-sky-500',
        textClass: 'text-sky-600 dark:text-sky-400',
        clickable: false,
        lockState: gpsLockState,
      };
    }
    if (manualStartPinned && coords) {
      return {
        key: 'manual_pin',
        label: 'START PINNED ON MAP',
        dotClass: 'bg-emerald-500',
        textClass: 'text-emerald-600 dark:text-emerald-400',
        clickable: false,
        lockState: gpsLockState,
      };
    }
    if (gpsJumpCheck?.isJump && coords) {
      return {
        key: 'jump_flagged',
        label: `LOCATION JUMP (${gpsJumpCheck.distanceMeters}m)`,
        dotClass: 'bg-amber-500 animate-pulse',
        textClass: 'text-amber-600 dark:text-amber-400',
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
          dotClass: 'bg-amber-500 animate-pulse',
          textClass: 'text-amber-600 dark:text-amber-400',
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
        dotClass: isAmber ? 'bg-amber-500' : 'bg-emerald-500',
        textClass: isAmber
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-emerald-600 dark:text-emerald-400',
        clickable: false,
        formattedAcc,
        lockState: gpsLockState,
      };
    }
    if (isLocating) {
      return {
        key: 'requesting',
        label: 'REQUESTING GPS...',
        dotClass: 'bg-sky-400 animate-ping',
        textClass: 'text-sky-600 dark:text-sky-400',
        clickable: false,
        lockState: gpsLockState,
      };
    }
    return {
      key: 'offline',
      label: 'GPS OFFLINE',
      dotClass: 'bg-slate-400',
      textClass: 'text-slate-600 dark:text-slate-400',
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
      <CardioLiveScreen
        initialCoords={activeCheckpoint?.currentCoords || coords || DEFAULT_LAGOS_COORDS}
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

  return (
    <div className="space-y-6 max-w-full min-w-0" data-testid="cardio-shell-container">
      {/* ========================================================= */}
      {/* HEADER: CARDIO & ROAD WORK                                 */}
      {/* ========================================================= */}
      <div className="p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                Aerobic Conditioning // GPS Telemetry
              </span>
              {isSimulated && (
                <span
                  data-testid="simulated-badge"
                  className="px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20"
                >
                  Dev Simulator Active (Lagos)
                </span>
              )}
              {routeData && (
                <span
                  data-testid="route-active-badge"
                  className="px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> Route Snapped ({formatProviderName(routeData)})
                </span>
              )}
              {wakeLockActive && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Screen Wake Lock
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Cardio & Road Work
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">
              Precision route mapping, outdoor distance pacing, and local telemetry.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {/* PRs & History View Toggle */}
            <button
              type="button"
              data-testid="toggle-history-view-btn"
              onClick={() => setCardioTab('history')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-orange-500/30 bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-sm"
              title="View Personal Bests & Run History"
            >
              <Trophy className="w-4 h-4 text-orange-500" />
              <span>PRs & History</span>
            </button>

            {safetyCardDismissed && (
              <button
                type="button"
                data-testid="reopen-safety-card-btn"
                onClick={() => setSafetyCardDismissed(false)}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all flex items-center gap-1.5"
                title="View Lagos road safety guide"
              >
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>Safety Briefing</span>
              </button>
            )}

            <button
              type="button"
              data-testid="toggle-platform-limits-btn"
              onClick={() => setShowPlatformLimits((prev) => !prev)}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all flex items-center gap-1.5"
            >
              <Smartphone className="w-4 h-4 text-sky-500" />
              <span>Platform Limits</span>
              {showPlatformLimits ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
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
          className="p-4 sm:p-5 rounded-2xl border border-amber-500/40 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-black uppercase font-mono tracking-wider text-amber-700 dark:text-amber-300">
              Interrupted Road Work Session Detected
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              {(restoredCheckpoint.coveredMeters / 1000).toFixed(2)} km • Wall-clock timer:{' '}
              {formatDuration(restoredCheckpoint.timers?.elapsedSec || 0)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="cardio-resume-checkpoint-btn"
              onClick={() => {
                setActiveCheckpoint(restoredCheckpoint);
                setIsLiveTracking(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-mono font-bold uppercase tracking-wider"
            >
              Resume Session
            </button>
            <button
              type="button"
              data-testid="cardio-discard-checkpoint-btn"
              onClick={() => {
                localStorage.removeItem(CARDIO_LIVE_CHECKPOINT_KEY);
                setRestoredCheckpoint(null);
              }}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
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
          className="p-5 sm:p-6 rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 via-transparent to-transparent bg-white dark:bg-[#0c1220] shadow-card space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase font-mono tracking-wider">
                  Road Work Session Recorded!
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">
                  GPS telemetry and distance logged successfully.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="dismiss-celebration-btn"
              onClick={() => setCompletedRun(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Distance</span>
              <span
                className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 block"
                data-testid="summary-distance"
              >
                {(completedRun.coveredMeters / 1000).toFixed(2)} km
              </span>
            </div>
            <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Moving Time</span>
              <span
                className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5 block"
                data-testid="summary-time"
              >
                {formatDuration(completedRun.movingSec)}
              </span>
            </div>
            <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Average Pace</span>
              <span
                className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5 block"
                data-testid="summary-pace"
              >
                {formatPace(completedRun.avgPaceSec)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Compact Privacy Explainer & GPS Controls Strip (keeps Vector Map above the fold) */}
      {permissionStatus !== 'granted' && showPrivacyNotice && (
        <div
          data-testid="privacy-explainer-card"
          className="p-3.5 sm:p-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 dark:bg-sky-950/20 text-slate-800 dark:text-slate-200 space-y-3"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    Privacy-First Road Work
                  </h3>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                    Local Telemetry
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    Zero AI Sharing
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 font-sans mt-0.5">
                  Used only while you run; never sent to AI; deletable on reset.{' '}
                  <button
                    type="button"
                    data-testid="toggle-privacy-details-btn"
                    onClick={() => setShowPrivacyDetails((prev) => !prev)}
                    className="text-sky-600 dark:text-sky-400 font-semibold hover:underline ml-1"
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
                className="min-h-[38px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{isLocating ? 'Acquiring GPS Signal...' : 'Enable Location Tracking'}</span>
              </button>

              <button
                type="button"
                data-testid="cardio-simulate-btn"
                onClick={handleUseSimulatedLocation}
                className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all"
              >
                <Compass className="w-3.5 h-3.5 text-sky-500" />
                <span>Simulate GPS (Lagos Dev)</span>
              </button>
            </div>
          </div>

          {showPrivacyDetails && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-sky-500/20 text-xs">
              <div className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-sky-500/20 space-y-0.5">
                <span className="font-bold text-slate-900 dark:text-white block font-mono text-[11px]">
                  🛡️ Zero AI Sharing &amp; Private Telemetry
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Live GPS tracks never leave your device. Planned waypoints route only through our proxy and never go to Groq or any AI model.
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-sky-500/20 space-y-0.5">
                <span className="font-bold text-slate-900 dark:text-white block font-mono text-[11px]">
                  ⏱️ Active Run Only
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Location requests operate strictly during outdoor sessions. Background polling is never sustained.
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-sky-500/20 space-y-0.5">
                <span className="font-bold text-slate-900 dark:text-white block font-mono text-[11px]">
                  🗑️ Total Deletability
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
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
          className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-1 font-sans flex-1">
            <span className="font-bold uppercase tracking-wider block font-mono">
              Location Acquisition Issue ({permissionStatus})
            </span>
            <p className="leading-relaxed text-[11px] opacity-90">{permissionError}</p>
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleRequestLocation}
                className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors"
              >
                Retry GPS
              </button>
              <button
                type="button"
                onClick={handleUseSimulatedLocation}
                className="px-3 py-1 rounded-lg border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-500/20 transition-colors"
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
          className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-1 font-sans flex-1">
            <div className="flex items-center gap-2">
              <span className="font-bold uppercase tracking-wider font-mono">
                Routing Engine Advisory
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] bg-rose-500/20 font-mono">
                OpenRouteService
              </span>
            </div>
            <p className="leading-relaxed text-[11px] opacity-90">{routeError}</p>
            <p className="text-[11px] opacity-80 pt-1">
              To resolve this in development, ensure routing engine credentials are
              configured in <code className="font-mono">server/.env</code>. Alternatively, switch
              to <strong>Free Run</strong> mode to track distance freely without a pre-drawn line.
            </p>
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRouteMode('free')}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold font-mono tracking-wider uppercase hover:bg-emerald-700 transition-colors"
              >
                Switch to Free Run Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  setCooldownSeconds(0);
                  handleGenerateRoute();
                }}
                className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold font-mono tracking-wider uppercase hover:bg-rose-500/20 transition-colors"
              >
                Retry Route
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Success Notice */}
      {savedMessage && (
        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 font-mono">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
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
                ? 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                : 'border-emerald-500/25 bg-emerald-500/5 text-slate-800 dark:text-slate-200'
            }`}
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              {gpsLockState.warning ? (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
              ) : (
                <Navigation className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
              )}
              <div className="space-y-0.5 min-w-0 font-sans">
                <p className="font-semibold text-xs">
                  {gpsLockState.label}
                  {coords && !gpsLockState.warning
                    ? ` (${coords[0].toFixed(4)}°N, ${coords[1].toFixed(4)}°E)`
                    : ''}
                </p>
                {gpsLockState.warning && (
                  <p className="text-[11px] opacity-90">{gpsLockState.warning}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="cardio-retry-location-btn"
                onClick={handleRequestLocation}
                className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700 hover:border-orange-500/50 text-slate-800 dark:text-slate-200 text-xs font-mono font-bold transition-colors"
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
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-mono font-bold transition-colors"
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
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_370px] gap-6 items-start">
        {/* VECTOR MAP VIEW - Sticky desktop layout with full height and zero dead space */}
        <div ref={mapPreviewSectionRef} className="space-y-3 min-w-0 lg:sticky lg:top-20">
          <div className="relative w-full h-[52dvh] sm:h-[580px] lg:h-[calc(100vh-140px)] min-h-[480px] max-h-[920px] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card bg-slate-100 dark:bg-[#070a12]">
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
                {/* Floating Route Distance HUD on Map (When route active) */}
                {routeData && (
                  <div
                    data-testid="route-metrics-hud"
                    className="absolute top-3 left-3 sm:top-28 sm:left-4 z-20 p-2.5 sm:p-3 rounded-xl bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 shadow-lg space-y-1 font-mono text-xs pointer-events-auto max-w-[215px] sm:max-w-xs"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] uppercase font-bold text-orange-600 dark:text-orange-400 bg-orange-500/10 px-2 py-0.5 rounded">
                        {(routeData.mode || routeMode).toUpperCase()} CIRCUIT
                      </span>
                      {routeData.tolerancePercent !== undefined && (
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          ±{routeData.tolerancePercent}% target
                        </span>
                      )}
                    </div>
                    <div
                      className="text-sm sm:text-base font-black text-slate-900 dark:text-white"
                      data-testid="hud-total-distance"
                    >
                      {routeData.distanceKm.toFixed(2)} km{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({routeData.distanceMeters.toLocaleString()} m)
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-sans">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Est. Duration: ~{Math.round(routeData.estimatedDurationSec / 60)} min
                      </span>
                    </div>
                  </div>
                )}

                {/* Floating Telemetry Pill at Bottom of Map (Single accuracy display) */}
                <div className="absolute bottom-4 left-4 right-4 z-20 pointer-events-none flex flex-col items-center gap-1.5">
                  {(() => {
                    const status = getGpsStatus();
                    return (
                      <>
                        <button
                          type="button"
                          data-testid="gps-status-pill"
                          onClick={status.clickable ? handleStatusPillClick : undefined}
                          title={status.title || status.label}
                          className={`pointer-events-auto px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 shadow-md flex items-center gap-2.5 text-[11px] font-mono transition-all ${
                            status.clickable
                              ? 'cursor-pointer hover:border-orange-500/50 hover:shadow-lg'
                              : 'cursor-default'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${status.dotClass}`} />
                            <span
                              className={`font-bold uppercase tracking-wider ${status.textClass}`}
                              data-testid="gps-status-label"
                            >
                              {status.label}
                            </span>
                          </span>

                          {coords && (
                            <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
                              {coords[0].toFixed(4)}°N, {coords[1].toFixed(4)}°E
                            </span>
                          )}

                          {status.clickable && (
                            <span className="text-slate-400 dark:text-slate-500 flex items-center gap-0.5 text-[10px]">
                              <span>Tap to resolve</span>
                              <ChevronRight className="w-3 h-3" />
                            </span>
                          )}
                        </button>

                        {status.isCoarse && (
                          <div
                            data-testid="cardio-coarse-gps-advisory"
                            className="pointer-events-auto px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-sans shadow-sm flex items-center gap-1.5 animate-in fade-in"
                          >
                            <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>
                              This looks approximate — Retry location or tap map to pin start
                            </span>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </CardioVectorMap>
            </Suspense>
          </div>

          <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono flex items-center justify-between px-1">
            <span>
              Engine: {routeData ? formatProviderName(routeData) : 'OSRM Foot / Valhalla'} + OpenFreeMap
            </span>
            <span>Terrain: Urban Paved / Flat</span>
          </div>
        </div>

        {/* CONTROL PANEL (MOBILE-FIRST) */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wider font-mono">
                Mission Control
              </h2>
              <p className="text-xs text-slate-500 font-sans">
                Select your road work mode and configure route parameters.
              </p>
            </div>
            {routeData && (
              <button
                type="button"
                data-testid="cardio-clear-route-btn"
                onClick={handleClearRoute}
                className="text-xs font-mono text-slate-400 hover:text-rose-500 flex items-center gap-1 transition-colors"
                title="Clear route"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {/* Mode Selector Tabs */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">
              Navigation Mode
            </label>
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
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold font-mono transition-all flex items-center gap-2 border text-left ${
                      isSelected
                        ? 'bg-orange-500/10 border-orange-500 text-orange-600 dark:text-orange-400 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-850'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phase 2: Custom Circuit Drawing Mission Control Card */}
          {routeMode === 'custom' && (
            <div className="p-4 rounded-xl border border-cyan-500/30 bg-cyan-500/5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono uppercase text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5" />
                  Custom Circuit Drawing
                </span>
                {rawStroke.length > 0 && (
                  <span className="text-[11px] font-mono text-cyan-500 font-bold" data-testid="custom-measured-distance">
                    {(computePathDistanceMeters(rawStroke) / 1000).toFixed(2)} km
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-sans">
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
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all"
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
                      className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                    >
                      <Sparkles className={`w-4 h-4 ${isSnapping ? 'animate-spin' : ''}`} />
                      <span>{isSnapping ? 'Snapping to Roads...' : 'Snap to Roads'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDrawingMode(false)}
                      className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase"
                    >
                      Done
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Target Distance Selector (Only for loop and out-and-back) */}
          {routeMode !== 'custom' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  Target Distance
                </label>
                <span className="text-sm font-black font-mono text-orange-600 dark:text-orange-400">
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
                    className={`flex-1 min-h-[36px] rounded-lg text-xs font-mono font-bold border transition-colors ${
                      targetDistanceKm === dist
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {dist === 21.1 ? '21k' : `${dist}k`}
                  </button>
                ))}
              </div>

              {/* Fine-Tuning Slider */}
              <input
                type="range"
                min="0.5"
                max="21.1"
                step="0.5"
                value={targetDistanceKm}
                onChange={(e) => setTargetDistanceKm(parseFloat(e.target.value))}
                className="w-full accent-orange-600 cursor-pointer h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none"
                aria-label="Target Distance Slider"
              />
            </div>
          )}

          {/* Route Preferences */}
          {routeMode !== 'free' && (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-2 text-xs">
              <span className="font-mono font-bold uppercase tracking-wider text-[10px] text-slate-400 block">
                Terrain & Safety Filters
              </span>
              <div className="flex items-center justify-between">
                <label className="text-slate-600 dark:text-slate-300 font-sans cursor-pointer flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={avoidSteps}
                    onChange={(e) => setAvoidSteps(e.target.checked)}
                    className="rounded text-orange-600 focus:ring-orange-500"
                  />
                  <span>Avoid Pedestrian Steps & Overpasses</span>
                </label>
              </div>
              <div className="flex items-center justify-between">
                <label className="text-slate-600 dark:text-slate-300 font-sans cursor-pointer flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={preferGreen}
                    onChange={(e) => setPreferGreen(e.target.checked)}
                    className="rounded text-orange-600 focus:ring-orange-500"
                  />
                  <span>Favor Quiet / Residential Pavements</span>
                </label>
              </div>
            </div>
          )}

          {/* Active Generated Route Summary Display (Step 5: Verified Real Geometry Only) */}
          {(() => {
            const hasValidRouteGeometry = Boolean(routeData?.geometry?.coordinates?.length >= 2);
            const measuredRouteMeters = hasValidRouteGeometry
              ? (routeData.distanceMeters || Math.round(computePathDistanceMeters(routeData.geometry.coordinates)))
              : 0;
            const measuredRouteKm = (measuredRouteMeters / 1000).toFixed(2);

            if (hasValidRouteGeometry) {
              return (
                <div className="p-4 rounded-xl border border-orange-500/40 bg-orange-500/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold font-mono uppercase text-orange-600 dark:text-orange-400">
                      {routeMode === 'custom' && routeData.isStraightLine
                        ? 'Custom Freehand Route'
                        : routeMode === 'custom'
                        ? 'Route Snapped (Custom)'
                        : routeMode === 'out-and-back'
                        ? 'Out & Back Route'
                        : 'Loop Circuit Route'}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500" data-testid="route-seed-label">
                      Seed: #{routeData.seed}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Target: {targetDistanceKm.toFixed(2)} km | Route:{' '}
                      <span className="font-bold text-slate-900 dark:text-white">{measuredRouteKm} km</span>
                    </div>
                    <div
                      className="text-xl font-black font-mono text-slate-900 dark:text-white"
                      data-testid="route-total-distance"
                    >
                      {measuredRouteKm} km{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({measuredRouteMeters.toLocaleString()} m)
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2 font-sans">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Est. Duration: ~{Math.round((routeData.estimatedDurationSec || (measuredRouteMeters / 1000) * 330) / 60)} min (@ 5:30/km)
                      </span>
                    </div>

                    {routeData.metrics && (
                      <div
                        data-testid="route-quality-stats"
                        className="flex items-center flex-wrap gap-2 pt-1 text-[10px] font-mono text-slate-500 dark:text-slate-400"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                          {routeData.metrics.streetCount || 0} streets
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                          {routeData.metrics.turnsPerKm ?? 0} turns/km
                        </span>
                        {routeData.metrics.backtrackingRatio !== undefined && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                            {Math.round((routeData.metrics.backtrackingRatio || 0) * 100)}% overlap
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Loop Alternatives Selector (Real Street Candidates) */}
                  {routeData.alternatives && routeData.alternatives.length > 1 && (
                    <div className="pt-1.5 border-t border-orange-500/20">
                      <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">
                        Street Loop Variants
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
                              className={`px-2 py-1.5 rounded-lg text-[11px] font-mono font-bold transition-all text-center border ${
                                isSelected
                                  ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                                  : 'bg-white/60 dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-orange-500/10'
                              }`}
                            >
                              <div>{alt.label || `Loop ${String.fromCharCode(65 + idx)}`}</div>
                              <div
                                className={`text-[10px] font-normal ${
                                  isSelected ? 'text-white/80' : 'text-slate-400'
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
                    <div className="pt-1.5 border-t border-orange-500/20 flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-600 dark:text-slate-400">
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
                        className="text-xs text-orange-600 dark:text-orange-400 font-bold hover:underline"
                      >
                        Re-draw
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      data-testid="cardio-regenerate-route-btn"
                      onClick={handleRegenerateRoute}
                      disabled={isGeneratingRoute || cooldownSeconds > 0}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      title="Try a different candidate seed"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingRoute ? 'animate-spin' : ''}`} />
                      <span>Regenerate</span>
                    </button>

                    <button
                      type="button"
                      data-testid="cardio-save-route-btn"
                      onClick={handleSaveRoute}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                      title="Save to your road work routes"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-sky-500" />
                      <span>Save</span>
                    </button>

                    <button
                      type="button"
                      data-testid="cardio-export-gpx-btn"
                      onClick={handleExportGPX}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                      title="Download route as GPX file"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-500" />
                      <span>GPX</span>
                    </button>
                  </div>
                </div>
              );
            }

            return (
              /* Pacing & Duration Estimates prior to generation */
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-sans flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> Est. Duration (5:30/km)
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    ~{Math.round(targetDistanceKm * 5.5)} min
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-sans flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-500" /> Est. Caloric Burn
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    ~{Math.round(targetDistanceKm * 65)} kcal
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-sans flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-sky-500" /> Surface Rating
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    Urban Flat (Paved)
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Route Generation Error Banner with Retry (Step 5) */}
          {routeError && (
            <div
              data-testid="cardio-route-error-banner"
              className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-200 text-xs space-y-2 animate-in fade-in"
            >
              <div className="flex items-center gap-2 font-mono font-bold uppercase text-[11px] text-rose-500">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Route Generation Failed</span>
              </div>
              <p className="font-sans text-[11px] opacity-90">{routeError}</p>
              <button
                type="button"
                data-testid="cardio-retry-route-btn"
                onClick={() => handleGenerateRoute()}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-mono text-xs font-bold uppercase flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Route Generation</span>
              </button>
            </div>
          )}

          {/* Lagos Sunset Safety Advisory Notice */}
          {sunsetAdvisory.passesSunset && (
            <div
              data-testid="cardio-sunset-warning"
              className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5 animate-in fade-in"
            >
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5 flex-1 font-sans">
                <span className="font-bold font-mono uppercase text-[10px] block text-amber-900 dark:text-amber-300">
                  Daylight Safety // Lagos Sunset Advisory
                </span>
                <p className="text-[11px] leading-relaxed opacity-90">
                  {sunsetAdvisory.warningMessage}
                </p>
              </div>
            </div>
          )}

          {/* Action Launch Buttons */}
          <div className="space-y-2 pt-2">
            {routeMode === 'free' ? (
              <div className="space-y-1.5">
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
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Free Run Tracking ({targetDistanceKm.toFixed(1)} km)</span>
                </button>
                {permissionStatus !== 'granted' ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center font-sans">
                    Click above to acquire live GPS, or tap{' '}
                    <button
                      type="button"
                      onClick={handleUseSimulatedLocation}
                      className="text-sky-600 dark:text-sky-400 underline font-semibold"
                    >
                      Simulate GPS
                    </button>{' '}
                    for indoor testing.
                  </p>
                ) : !gpsLockState.canStartRun ? (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 text-center font-sans">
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
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Road Work Run</span>
                </button>
                {!isSimulated && !manualStartPinned && permissionStatus !== 'prompt' && !gpsLockState.canStartRun && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 text-center font-sans">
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
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500"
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
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 disabled:cursor-not-allowed"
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
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
              >
                <Play className="w-4 h-4 text-emerald-500" />
                <span>Or Run Free (No Pre-Set Route)</span>
              </button>
            )}
          </div>

          {/* Saved Routes Gallery Drawer */}
          {savedRoutes.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block">
                Saved Routes ({savedRoutes.length})
              </span>
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1 [scrollbar-width:thin]">
                {savedRoutes.map((saved) => {
                  const sid = saved.id || saved._id;
                  return (
                    <div
                      key={sid}
                      data-testid={`saved-route-item-${sid}`}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs font-mono"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadSavedRoute(saved)}
                        className="font-bold text-slate-800 dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400 text-left truncate flex-1"
                      >
                        {saved.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedRoute(sid)}
                        className="text-slate-400 hover:text-rose-500 p-1 transition-colors"
                        title="Delete saved route"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lagos Practical Road Safety & Platform Advisory (Positioned below Map for Clean Desktop Focus) */}
      {!safetyCardDismissed && (
        <div
          data-testid="cardio-safety-card"
          className="p-4 sm:p-5 rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-transparent to-transparent bg-white dark:bg-[#0c1220] shadow-card space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider font-mono">
                  Practical Road Safety // Lagos Road Work
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">
                  Pragmatic guidelines for outdoor running in urban environments.
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="cardio-safety-dismiss-btn"
              onClick={handleDismissSafetyCard}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-bold font-mono tracking-wider uppercase hover:opacity-90 transition-opacity flex items-center gap-1.5 shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Got it, Stay Alert</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1 text-xs">
            <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-1">
              <span className="font-bold text-amber-900 dark:text-amber-300 block font-mono text-[11px]">
                1. Daylight & Ground
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Run in daylight or well-lit avenues. Lagos curbs and walkways can have sudden
                drainage openings or uneven slabs.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-1">
              <span className="font-bold text-amber-900 dark:text-amber-300 block font-mono text-[11px]">
                2. Traffic & Okadas
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Run facing oncoming vehicular flow when off sidewalks. Keep one ear unplugged from
                headphones for bike awareness.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-1">
              <span className="font-bold text-amber-900 dark:text-amber-300 block font-mono text-[11px]">
                3. Share Your Route
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Share your intended loop and estimated turnaround time with a trusted contact before
                leaving.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-1">
              <span className="font-bold text-amber-900 dark:text-amber-300 block font-mono text-[11px]">
                4. Enclosed Circuits
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Prefer gated residential estates (e.g. Lekki 1, Ikoyi, Ikeja GRA) or protected
                loops over unseparated expressways.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-1">
              <span className="font-bold text-amber-900 dark:text-amber-300 block font-mono text-[11px]">
                5. Phone & Emergency ID
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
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
          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold font-mono text-xs uppercase tracking-wider">
              <Smartphone className="w-4 h-4 text-sky-500" />
              <span>Platform Constraints & Technical Advisory</span>
            </div>
            <button
              type="button"
              onClick={() => setShowPlatformLimits(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              title="Hide platform limits"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-slate-600 dark:text-slate-400">
            <div className="space-y-1">
              <span className="font-bold text-slate-800 dark:text-slate-200 block font-mono text-[11px]">
                🔒 Secure Context (HTTPS) for Mobile Testing
              </span>
              <p className="leading-relaxed text-[11px]">
                Modern mobile browsers strictly enforce secure contexts for Geolocation APIs. While{' '}
                <code className="text-orange-600 dark:text-orange-400 font-mono">http://localhost</code>{' '}
                operates freely on your PC, testing on your smartphone over local Wi-Fi requires an
                HTTPS tunnel (such as{' '}
                <code className="font-mono text-sky-600 dark:text-sky-400">ngrok http 5174</code> or
                Cloudflare Tunnel) or an SSL deployment.
              </p>
            </div>

            <div className="space-y-1">
              <span className="font-bold text-slate-800 dark:text-slate-200 block font-mono text-[11px]">
                ⚡ Browser Background Throttling
              </span>
              <p className="leading-relaxed text-[11px]">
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 font-sans text-slate-800 dark:text-slate-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold font-mono uppercase tracking-wider text-slate-900 dark:text-white">
                  Enable Location Access
                </h3>
              </div>
              <button
                type="button"
                data-testid="close-permission-modal-btn"
                onClick={() => setShowPermissionModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-sans">
              Your browser has denied location access for this site. To track live outdoor road work,
              restore permissions in 3 steps:
            </p>

            <ol className="text-xs space-y-2.5 font-sans">
              <li className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <span className="w-5 h-5 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0 font-bold font-mono text-[11px] mt-0.5">
                  1
                </span>
                <div className="space-y-0.5">
                  <strong className="text-slate-900 dark:text-white block font-mono text-xs">
                    Click the Site Settings Icon
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed block">
                    In your browser URL / address bar, click the padlock or site settings control icon.
                  </span>
                </div>
              </li>
              <li className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <span className="w-5 h-5 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0 font-bold font-mono text-[11px] mt-0.5">
                  2
                </span>
                <div className="space-y-0.5">
                  <strong className="text-slate-900 dark:text-white block font-mono text-xs">
                    Toggle Location to "Allow"
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed block">
                    Locate "Location" under Site Permissions and switch permission from "Block" to "Allow".
                  </span>
                </div>
              </li>
              <li className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <span className="w-5 h-5 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0 font-bold font-mono text-[11px] mt-0.5">
                  3
                </span>
                <div className="space-y-0.5">
                  <strong className="text-slate-900 dark:text-white block font-mono text-xs">
                    Retry GPS Acquisition
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed block">
                    Click Retry GPS below or reload the page to acquire satellite telemetry.
                  </span>
                </div>
              </li>
            </ol>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                data-testid="modal-retry-gps-btn"
                onClick={() => {
                  setShowPermissionModal(false);
                  handleRequestLocation();
                }}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-sm"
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
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-bold uppercase transition-all"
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
