import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import CardioMapSkeleton from './CardioMapSkeleton.jsx';
const CardioVectorMap = lazy(() => import('./CardioVectorMap.jsx'));
import voiceAudioService from '../../services/voiceAudioService.js';
import {
  CARDIO_LIVE_CHECKPOINT_KEY,
  haversineDistanceMeters,
  filterGpsFix,
  computeDistanceToPolyline,
  interpolatePointAlongPolyline,
  formatDuration,
  formatPace,
  computePaceSecPerKm,
  computeWallClockTimers,
  buildRunCheckpoint,
  TRACKING_CONFIG,
} from '../../utils/cardioTrackingUtils.js';
import {
  Play,
  Pause,
  Square,
  Volume2,
  VolumeX,
  Crosshair,
  Lock,
  AlertTriangle,
  CheckCircle2,
  Flame,
  Clock,
  Zap,
  TrendingUp,
  Award,
  ChevronRight,
  Sparkles,
  FastForward,
  X,
} from 'lucide-react';

export const CardioLiveScreen = ({
  initialCoords = [6.435, 3.448],
  routeData = null, // planned route if selected
  targetDistanceMeters = 3000,
  mode = 'loop',
  isSimulated = false,
  restoredCheckpoint = null,
  onFinishRun,
  onCancelRun,
}) => {
  // Live session states (hydrate cleanly from restoredCheckpoint if recovering)
  const [status, setStatus] = useState(restoredCheckpoint?.status || 'running'); // 'running' | 'paused' | 'auto_paused' | 'finished'
  const [currentCoords, setCurrentCoords] = useState(
    restoredCheckpoint?.currentCoords || initialCoords
  );
  const [accuracy, setAccuracy] = useState(10);
  const [coveredMeters, setCoveredMeters] = useState(restoredCheckpoint?.coveredMeters || 0);
  const [trackPoints, setTrackPoints] = useState(
    restoredCheckpoint?.trackPoints?.length
      ? restoredCheckpoint.trackPoints
      : [{ lat: initialCoords[0], lng: initialCoords[1], timestamp: Date.now() }]
  );

  // Timers & Pacing (derived strictly from wall-clock epochs)
  const [elapsedSec, setElapsedSec] = useState(restoredCheckpoint?.timers?.elapsedSec || 0);
  const [movingSec, setMovingSec] = useState(restoredCheckpoint?.timers?.movingSec || 0);
  const [currentPaceSec, setCurrentPaceSec] = useState(330); // rolling pace
  const [autoFollowMap, setAutoFollowMap] = useState(true);
  const [splits, setSplits] = useState(restoredCheckpoint?.splits || []);

  // Dev Simulator Auto-Replay states
  const [isAutoReplaying, setIsAutoReplaying] = useState(false);
  const [replayMultiplier, setReplayMultiplier] = useState(2); // 1x, 2x, 5x, 10x

  // Settings & Voice
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [autoPauseEnabled, setAutoPauseEnabled] = useState(true);
  const [offRouteMeters, setOffRouteMeters] = useState(0);
  const [isOffRoute, setIsOffRoute] = useState(false);

  // Wall-clock epoch refs (prevent drift across sleep/throttling)
  const startedAtEpochMsRef = useRef(restoredCheckpoint?.startedAtEpochMs || Date.now());
  const accumulatedPausedMsRef = useRef(restoredCheckpoint?.accumulatedPausedMs || 0);
  const pauseStartedAtEpochMsRef = useRef(restoredCheckpoint?.activePauseStartedAtMs ?? null);
  const stoppedAtEpochMsRef = useRef(null);
  const statusRef = useRef(restoredCheckpoint?.status || 'running');

  // Milestone triggers (announced only once)
  const announcedKmRef = useRef(new Set((restoredCheckpoint?.splits || []).map((s) => s.km)));
  const announcedHalfwayRef = useRef(false);
  const announcedLast500Ref = useRef(false);
  const lastOffRouteAnnounceRef = useRef(0);
  const offRouteStartTimeRef = useRef(null);
  const lastSplitMovingSecRef = useRef(0);
  const movingSecRef = useRef(restoredCheckpoint?.timers?.movingSec || 0);

  // Watch position reference
  const watchIdRef = useRef(null);
  const lastFixRef = useRef({
    lat: (restoredCheckpoint?.currentCoords || initialCoords)[0],
    lng: (restoredCheckpoint?.currentCoords || initialCoords)[1],
    timestamp: Date.now(),
  });
  const stationaryCountRef = useRef(0);

  const syncTimers = useCallback((now = Date.now()) => {
    const timers = computeWallClockTimers({
      startedAtEpochMs: startedAtEpochMsRef.current,
      nowEpochMs: now,
      accumulatedPausedMs: accumulatedPausedMsRef.current,
      activePauseStartedAtMs: pauseStartedAtEpochMsRef.current,
      stoppedAtEpochMs: stoppedAtEpochMsRef.current,
    });
    setElapsedSec(timers.elapsedSec);
    setMovingSec(timers.movingSec);
    movingSecRef.current = timers.movingSec;
    return timers;
  }, []);

  const clearCheckpoint = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(CARDIO_LIVE_CHECKPOINT_KEY);
      } catch {}
    }
  }, []);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Persist lightweight checkpoint so mobile tab reloads can resume cleanly
  useEffect(() => {
    if (typeof window === 'undefined' || status === 'finished') return;
    try {
      const json = buildRunCheckpoint({
        startedAtEpochMs: startedAtEpochMsRef.current,
        accumulatedPausedMs: accumulatedPausedMsRef.current,
        activePauseStartedAtMs: pauseStartedAtEpochMsRef.current,
        status,
        currentCoords,
        coveredMeters,
        trackPoints,
        splits,
        mode,
        targetDistanceMeters,
        isSimulated,
        routeData,
      });
      localStorage.setItem(CARDIO_LIVE_CHECKPOINT_KEY, json);
    } catch {}
  }, [status, currentCoords, coveredMeters, trackPoints, splits, mode, targetDistanceMeters, isSimulated, routeData]);

  // Speak announcement helper
  const announce = useCallback(
    (text) => {
      if (!voiceEnabled || typeof window === 'undefined') return;
      voiceAudioService.speak(text);
    },
    [voiceEnabled]
  );

  // Master Timer: derives elapsed & moving seconds from wall-clock epochs and checks off-route debounce
  useEffect(() => {
    syncTimers(Date.now());
    const timer = setInterval(() => {
      if (status !== 'finished') {
        syncTimers(Date.now());
        // Off-route debounce check: trigger warning when deviation has been sustained for >= 10 seconds
        if (
          offRouteStartTimeRef.current &&
          Date.now() - offRouteStartTimeRef.current >=
            TRACKING_CONFIG.OFF_ROUTE_DURATION_SEC * 1000
        ) {
          setIsOffRoute(true);
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [status, syncTimers]);

  useEffect(() => {
    movingSecRef.current = movingSec;
  }, [movingSec]);

  // Screen Wake Lock maintenance
  useEffect(() => {
    voiceAudioService.acquireWakeLock();
    return () => {
      voiceAudioService.releaseWakeLock();
    };
  }, []);

  // Handle visibility change: snap wall-clock timers immediately on return, re-acquire WakeLock, and avoid background straight-line jump
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        lastFixRef.current = null;
      } else if (document.visibilityState === 'visible') {
        if (statusRef.current !== 'finished') {
          syncTimers(Date.now());
        }
        voiceAudioService.acquireWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [syncTimers]);

  // Process incoming GPS fix
  const handleNewFix = useCallback(
    (fix) => {
      if (status === 'paused' || status === 'finished') return;

      const prev = lastFixRef.current;
      const filterResult = filterGpsFix({
        prevFix: prev,
        newFix: fix,
      });

      // Filtered out noise/jump
      if (!filterResult.valid) {
        console.warn('[CardioLive] Filter discarded fix:', filterResult.reason);
        if (filterResult.isStationaryDrift && autoPauseEnabled) {
          stationaryCountRef.current += 1;
          if (stationaryCountRef.current >= 4 && status === 'running') {
            if (!pauseStartedAtEpochMsRef.current) {
              pauseStartedAtEpochMsRef.current = Date.now();
            }
            setStatus('auto_paused');
          }
        }
        return;
      }

      // Valid fix
      const smoothed = filterResult.smoothedFix;
      const distDelta = filterResult.distanceDelta || 0;

      // Resume from auto-pause if user started moving
      if (status === 'auto_paused') {
        if (pauseStartedAtEpochMsRef.current) {
          accumulatedPausedMsRef.current += Math.max(
            0,
            Date.now() - pauseStartedAtEpochMsRef.current
          );
          pauseStartedAtEpochMsRef.current = null;
        }
        setStatus('running');
      }
      stationaryCountRef.current = 0;

      lastFixRef.current = smoothed;
      setCurrentCoords([smoothed.lat, smoothed.lng]);
      setAccuracy(smoothed.accuracy || 10);

      setCoveredMeters((prevTotal) => {
        const updatedTotal = prevTotal + distDelta;

        // 1. Milestone: Kilometre Split Check
        const currentKm = Math.floor(updatedTotal / 1000);
        if (currentKm > 0 && !announcedKmRef.current.has(currentKm)) {
          announcedKmRef.current.add(currentKm);
          const currentMovingSec = movingSecRef.current;
          const splitDurationSec = Math.max(1, currentMovingSec - lastSplitMovingSecRef.current);
          lastSplitMovingSecRef.current = currentMovingSec;

          setSplits((prevSplits) => [
            ...prevSplits,
            {
              km: currentKm,
              splitTimeSec: splitDurationSec,
              splitPaceSecPerKm: splitDurationSec,
              cumulativeDistanceMeters: currentKm * 1000,
            },
          ]);

          announce(`Kilometre ${currentKm} complete. Pace steady.`);
        }

        // 2. Milestone: Halfway Mark (50% target)
        if (
          !announcedHalfwayRef.current &&
          targetDistanceMeters > 0 &&
          updatedTotal >= targetDistanceMeters * 0.5
        ) {
          announcedHalfwayRef.current = true;
          const remainingKm = ((targetDistanceMeters - updatedTotal) / 1000).toFixed(1);
          announce(`Halfway mark reached. ${remainingKm} kilometres remaining.`);
        }

        // 3. Milestone: Final 500 Meters
        if (
          !announcedLast500Ref.current &&
          targetDistanceMeters > 1000 &&
          targetDistanceMeters - updatedTotal <= 500 &&
          targetDistanceMeters - updatedTotal > 50
        ) {
          announcedLast500Ref.current = true;
          announce('Final 500 metres. Push cadence to the finish line!');
        }

        // 4. Milestone: Target Distance Reached
        if (targetDistanceMeters > 0 && updatedTotal >= targetDistanceMeters && status !== 'finished') {
          if (pauseStartedAtEpochMsRef.current) {
            accumulatedPausedMsRef.current += Math.max(
              0,
              Date.now() - pauseStartedAtEpochMsRef.current
            );
            pauseStartedAtEpochMsRef.current = null;
          }
          stoppedAtEpochMsRef.current = Date.now();
          clearCheckpoint();
          setStatus('finished');
          announce('Road work complete! Target distance achieved. Outstanding effort.');
        }

        return updatedTotal;
      });

      // Append to track points
      setTrackPoints((prev) => [
        ...prev,
        { lat: smoothed.lat, lng: smoothed.lng, timestamp: Date.now() },
      ]);

      // Calculate rolling current pace (last 30s)
      setTrackPoints((currentPoints) => {
        const recentCutoff = Date.now() - TRACKING_CONFIG.ROLLING_PACE_WINDOW_SEC * 1000;
        const recentPoints = currentPoints.filter((p) => p.timestamp >= recentCutoff);
        if (recentPoints.length >= 2) {
          let recentDist = 0;
          for (let i = 0; i < recentPoints.length - 1; i++) {
            recentDist += haversineDistanceMeters(recentPoints[i], recentPoints[i + 1]);
          }
          const recentTimeSec =
            (recentPoints[recentPoints.length - 1].timestamp - recentPoints[0].timestamp) / 1000;
          if (recentDist > 10 && recentTimeSec > 3) {
            const rollingPace = computePaceSecPerKm(recentDist, recentTimeSec);
            setCurrentPaceSec(rollingPace);
          }
        }
        return currentPoints;
      });

      // Check Off-Route Deviation (if planned route polyline exists)
      // Debounce: must sustain > 40m deviation for >= 10s before triggering alert
      if (routeData?.geometry?.coordinates?.length) {
        const offDist = computeDistanceToPolyline(
          { lat: smoothed.lat, lng: smoothed.lng },
          routeData.geometry.coordinates
        );
        const roundedOffDist = Math.round(offDist);
        setOffRouteMeters(roundedOffDist);
        console.log('[DevSim] Fix received, offDist:', roundedOffDist, 'smoothed:', smoothed);

        if (offDist > TRACKING_CONFIG.OFF_ROUTE_THRESHOLD_METERS) {
          if (!offRouteStartTimeRef.current) {
            offRouteStartTimeRef.current = Date.now();
          } else if (
            Date.now() - offRouteStartTimeRef.current >=
            TRACKING_CONFIG.OFF_ROUTE_DURATION_SEC * 1000
          ) {
            setIsOffRoute(true);
            // Voice alert (throttled to once every 35s)
            if (Date.now() - lastOffRouteAnnounceRef.current > 35000) {
              lastOffRouteAnnounceRef.current = Date.now();
              announce(`Off route by ${roundedOffDist} metres. Rejoin circuit path.`);
            }
          }
        } else {
          offRouteStartTimeRef.current = null;
          setIsOffRoute(false);
        }
      }
    },
    [status, autoPauseEnabled, targetDistanceMeters, routeData, announce]
  );

  // Setup Real Geolocation Watcher (or simulator)
  useEffect(() => {
    if (isSimulated) {
      // In simulator mode, coordinates are driven by manual controls or auto-stepper
      return;
    }

    if (typeof window !== 'undefined' && navigator.geolocation) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          handleNewFix({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: pos.timestamp || Date.now(),
          });
        },
        (err) => {
          console.warn('[CardioLive] Geolocation watchPosition warning:', err.message);
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 10000,
        }
      );
    }

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [isSimulated, handleNewFix]);

  // Dev Simulation Step Helper: Replays faithfully along the active route LineString
  const handleSimulateStep = (metersToAdvance = 150, options = {}) => {
    const prev = lastFixRef.current;
    const nextCovered = coveredMeters + metersToAdvance;

    let targetLat, targetLng;

    if (options.veerOffRoute) {
      // Intentionally deviate perpendicular to route by ~190m North-East for testing off-route warning
      targetLat = currentCoords[0] + 0.0012;
      targetLng = currentCoords[1] + 0.0012;
    } else if (routeData?.geometry?.coordinates?.length) {
      // Replay strictly along the active road-snapped route geometry
      const pt = interpolatePointAlongPolyline(routeData.geometry.coordinates, nextCovered);
      targetLat = pt.lat;
      targetLng = pt.lng;
    } else {
      // Free Run: project forward along latitude
      const latOffset = metersToAdvance / 111320;
      targetLat = currentCoords[0] + latOffset;
      targetLng = currentCoords[1];
    }

    // Accurately compute metric displacement from previous fix and scale simulated timestamp
    // so implied speed is always a natural running pace of ~3.2 m/s (strictly below the 9.0 m/s filter)
    const displacement = prev
      ? haversineDistanceMeters(prev, { lat: targetLat, lng: targetLng })
      : metersToAdvance;
    const simTimeDeltaMs = Math.max(1000, Math.ceil((displacement / 3.2) * 1000) + 500);
    const simulatedTimestamp = (prev?.timestamp || Date.now()) + simTimeDeltaMs;

    handleNewFix({
      lat: targetLat,
      lng: targetLng,
      accuracy: 6,
      timestamp: simulatedTimestamp,
      isSimulated: true,
    });
  };

  // Auto-Replay Stepper for Dev Simulator
  useEffect(() => {
    if (!isAutoReplaying || status !== 'running' || !isSimulated) return;
    const intervalMs = Math.max(100, Math.round(1000 / replayMultiplier));
    const timer = setInterval(() => {
      handleSimulateStep(70);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isAutoReplaying, status, isSimulated, replayMultiplier]);

  // Average Pace
  const avgPaceSec = computePaceSecPerKm(coveredMeters, movingSec);

  // Projected Finish Time
  const remainingMeters = Math.max(0, targetDistanceMeters - coveredMeters);
  const projectedFinishSec =
    movingSec + Math.round((remainingMeters / 1000) * (currentPaceSec || 330));

  // Progress Percentage
  const progressPercent = Math.min(
    100,
    targetDistanceMeters > 0 ? (coveredMeters / targetDistanceMeters) * 100 : 0
  );

  // Complete Run and Finalize Splits
  const handleFinishRun = useCallback(() => {
    announce('Finishing road work session.');

    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    voiceAudioService.releaseWakeLock();

    if (!stoppedAtEpochMsRef.current) {
      stoppedAtEpochMsRef.current = Date.now();
    }
    const finalTimers = syncTimers(stoppedAtEpochMsRef.current);
    clearCheckpoint();

    let finalSplits = [...splits];
    const completedKmDist = finalSplits.length * 1000;
    const residualDist = coveredMeters - completedKmDist;

    if (residualDist >= 50) {
      const residualTimeSec = Math.max(1, finalTimers.movingSec - lastSplitMovingSecRef.current);
      const residualPaceSecPerKm = Math.round(residualTimeSec / (residualDist / 1000));
      finalSplits.push({
        km: finalSplits.length + 1,
        splitTimeSec: residualTimeSec,
        splitPaceSecPerKm: residualPaceSecPerKm,
        cumulativeDistanceMeters: coveredMeters,
        isPartial: true,
      });
    }

    if (onFinishRun) {
      onFinishRun({
        coveredMeters,
        movingSec: finalTimers.movingSec,
        elapsedSec: finalTimers.elapsedSec,
        avgPaceSec: computePaceSecPerKm(coveredMeters, finalTimers.movingSec),
        trackPoints,
        splits: finalSplits,
        routeData,
        mode,
        completed: targetDistanceMeters > 0 ? coveredMeters >= targetDistanceMeters * 0.95 : true,
      });
    }
  }, [
    announce,
    clearCheckpoint,
    syncTimers,
    splits,
    coveredMeters,
    trackPoints,
    routeData,
    mode,
    targetDistanceMeters,
    onFinishRun,
  ]);

  return (
    <div className="space-y-6 max-w-full min-w-0" data-testid="cardio-live-screen">
      {/* ========================================================= */}
      {/* LIVE TOP STATUS & CONTROLS BAR                            */}
      {/* ========================================================= */}
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-3.5 h-3.5 rounded-full ${
              status === 'running'
                ? 'bg-emerald-500 animate-pulse'
                : status === 'paused' || status === 'auto_paused'
                ? 'bg-amber-500'
                : 'bg-orange-500'
            }`}
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-black font-mono uppercase tracking-wider text-slate-900 dark:text-white">
                {status === 'running'
                  ? 'LIVE ROAD WORK'
                  : status === 'auto_paused'
                  ? 'AUTO-PAUSED (STATIONARY)'
                  : status === 'paused'
                  ? 'WORKOUT PAUSED'
                  : 'SESSION COMPLETE'}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 uppercase">
                {mode}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Screen Wake Lock Engaged • High-Accuracy GPS ({isSimulated ? 'Dev Sim' : 'Hardware'})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Voice Guidance Toggle */}
          <button
            type="button"
            data-testid="toggle-voice-btn"
            onClick={() => {
              setVoiceEnabled((prev) => {
                const next = !prev;
                if (next) voiceAudioService.speak('Voice announcements enabled.');
                return next;
              });
            }}
            className={`min-h-[48px] min-w-[48px] px-3.5 py-2.5 rounded-xl border text-xs font-mono font-bold transition-all flex items-center justify-center gap-1.5 ${
              voiceEnabled
                ? 'bg-sky-500/10 border-sky-500/30 text-sky-600 dark:text-sky-400'
                : 'border-slate-200 dark:border-slate-800 text-slate-400'
            }`}
            title="Toggle Voice Announcements"
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>Voice {voiceEnabled ? 'ON' : 'MUTED'}</span>
          </button>

          {/* Dev Simulator Controls (Only in Simulator) */}
          {isSimulated && (
            <div className="flex items-center gap-1.5 bg-sky-500/10 border border-sky-500/20 p-1 rounded-xl">
              <button
                type="button"
                data-testid="sim-auto-replay-btn"
                onClick={() => setIsAutoReplaying((prev) => !prev)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-1.5 shadow-sm ${
                  isAutoReplaying
                    ? 'bg-emerald-600 text-white'
                    : 'bg-sky-600 hover:bg-sky-700 text-white'
                }`}
                title="Toggle Auto-Replay Sim"
              >
                {isAutoReplaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isAutoReplaying ? 'Pause Sim' : 'Auto Replay'}</span>
              </button>

              <button
                type="button"
                data-testid="sim-speed-btn"
                onClick={() =>
                  setReplayMultiplier((prev) => (prev === 1 ? 2 : prev === 2 ? 5 : prev === 5 ? 10 : 1))
                }
                className="min-h-[36px] px-2 py-1.5 rounded-lg bg-sky-600/30 text-sky-700 dark:text-sky-300 hover:bg-sky-600/40 text-xs font-mono font-bold transition-all"
                title="Cycle Replay Speed (1x, 2x, 5x, 10x)"
              >
                <span>{replayMultiplier}x</span>
              </button>

              <button
                type="button"
                data-testid="sim-step-forward-btn"
                onClick={() => handleSimulateStep(350)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-mono font-bold transition-all flex items-center gap-1"
                title="Advance simulated run by +350m"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>+350m</span>
              </button>

              <button
                type="button"
                data-testid="sim-veer-off-route-btn"
                onClick={() => handleSimulateStep(0, { veerOffRoute: true })}
                className="min-h-[36px] px-2 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-mono font-bold transition-all flex items-center gap-1"
                title="Simulate deviating 65m off-route"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span>Dev: Veer Off</span>
              </button>
            </div>
          )}

          {/* Pause / Resume Controls */}
          {status === 'running' ? (
            <button
              type="button"
              data-testid="pause-run-btn"
              onClick={() => {
                if (!pauseStartedAtEpochMsRef.current) {
                  pauseStartedAtEpochMsRef.current = Date.now();
                }
                setStatus('paused');
                syncTimers(Date.now());
                announce('Road work paused.');
              }}
              className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all"
            >
              <Pause className="w-4 h-4" />
              <span>Pause</span>
            </button>
          ) : status === 'paused' || status === 'auto_paused' ? (
            <button
              type="button"
              data-testid="resume-run-btn"
              onClick={() => {
                if (pauseStartedAtEpochMsRef.current) {
                  accumulatedPausedMsRef.current += Math.max(
                    0,
                    Date.now() - pauseStartedAtEpochMsRef.current
                  );
                  pauseStartedAtEpochMsRef.current = null;
                }
                setStatus('running');
                syncTimers(Date.now());
                announce('Resuming road work.');
              }}
              className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all"
            >
              <Play className="w-4 h-4" />
              <span>Resume</span>
            </button>
          ) : null}

          {/* Cancel Run */}
          <button
            type="button"
            data-testid="cancel-run-btn"
            onClick={() => {
              if (
                window.confirm('Cancel active road work session? Unsaved telemetry will be discarded.')
              ) {
                if (
                  watchIdRef.current !== null &&
                  typeof navigator !== 'undefined' &&
                  navigator.geolocation
                ) {
                  navigator.geolocation.clearWatch(watchIdRef.current);
                  watchIdRef.current = null;
                }
                clearCheckpoint();
                voiceAudioService.releaseWakeLock();
                onCancelRun?.();
              }
            }}
            className="min-h-[48px] min-w-[48px] px-3.5 py-2.5 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
            title="Cancel session and return to planner"
          >
            <X className="w-4 h-4" />
            <span>Cancel</span>
          </button>

          {/* Finish Run */}
          <button
            type="button"
            data-testid="finish-run-btn"
            onClick={handleFinishRun}
            className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Finish Run</span>
          </button>
        </div>
      </div>

      {/* Target Reached Finish Celebration Banner */}
      {status === 'finished' && (
        <div
          data-testid="live-run-finished-banner"
          className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-orange-500/15 to-emerald-500/15 border-2 border-emerald-500/40 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-top-2"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-md">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                Target Reached
              </span>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
                Road Work Target Completed!
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Session telemetry logged. Click below to inspect splits, pace analysis, and personal bests.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="review-summary-btn"
            onClick={handleFinishRun}
            className="w-full sm:w-auto min-h-[48px] min-w-[48px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Review Performance Debrief</span>
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* BIG TELEMETRY READOUT & PROGRESS BAR                      */}
      {/* ========================================================= */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 block">
              Distance Covered of Planned Total
            </span>
            <div className="text-3xl sm:text-5xl font-black font-mono text-slate-900 dark:text-white" data-testid="live-distance-readout">
              {(coveredMeters / 1000).toFixed(2)} km{' '}
              <span className="text-xl sm:text-3xl font-medium text-slate-400 dark:text-slate-500">
                / {(targetDistanceMeters / 1000).toFixed(2)} km
              </span>
            </div>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {Math.round(coveredMeters).toLocaleString()} m covered •{' '}
              {Math.round(remainingMeters).toLocaleString()} m remaining
            </p>
          </div>

          <div className="text-left md:text-right space-y-0.5 shrink-0">
            <span className="text-xs font-mono uppercase text-slate-400 block">Rolling Pace</span>
            <span className="text-2xl sm:text-3xl font-black font-mono text-orange-600 dark:text-orange-400" data-testid="live-current-pace">
              {formatPace(currentPaceSec)}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-slate-500">
            <span>{progressPercent.toFixed(1)}% Completed</span>
            <span>{((targetDistanceMeters - coveredMeters) / 1000).toFixed(2)} km to goal</span>
          </div>
          <div className="w-full h-3.5 bg-slate-100 dark:bg-slate-850 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-orange-500 to-emerald-500 transition-all duration-500 rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* 4-Pillar Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-center">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Moving Time</span>
            <span className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5 block" data-testid="live-moving-time">
              {formatDuration(movingSec)}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Elapsed Time</span>
            <span className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5 block" data-testid="live-elapsed-time">
              {formatDuration(elapsedSec)}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Average Pace</span>
            <span className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5 block" data-testid="live-avg-pace">
              {formatPace(avgPaceSec)}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Est. Finish</span>
            <span className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5 block">
              {formatDuration(projectedFinishSec)}
            </span>
          </div>
        </div>
      </div>

      {/* Off-Route Alert Banner */}
      {isOffRoute && (
        <div
          data-testid="off-route-banner"
          className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-between gap-3 animate-pulse"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <span className="font-bold font-mono uppercase block">Off Route Warning (+{offRouteMeters}m)</span>
              <p className="text-[11px] font-sans opacity-90">
                You are currently {offRouteMeters}m away from the planned circuit polyline. Rejoin the marked route to stay on track.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAutoFollowMap(true)}
            className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-mono text-xs font-bold hover:bg-amber-700 shrink-0"
          >
            Route Me Back
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* LIVE INTERACTIVE VECTOR MAP WITH BREADCRUMB TRAIL         */}
      {/* ========================================================= */}
      <div className="relative w-full h-[450px] sm:h-[520px] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card bg-slate-100 dark:bg-[#070a12]">
        <Suspense fallback={<CardioMapSkeleton className="w-full h-full" />}>
          <CardioVectorMap
            center={currentCoords}
            zoom={16}
            routeData={routeData}
            userCoords={currentCoords}
            userAccuracy={accuracy}
            breadcrumbTrail={trackPoints}
            autoFollow={autoFollowMap}
            onRecenter={() => setAutoFollowMap(true)}
            heightClass="h-full w-full"
          >
            {/* Floating Map Re-Center / Auto-Follow Toggle */}
            <div className="absolute top-4 right-4 z-20 flex flex-col gap-2 pointer-events-auto">
              <button
                type="button"
                data-testid="live-recenter-btn"
                onClick={() => setAutoFollowMap((prev) => !prev)}
                className={`w-10 h-10 rounded-xl border shadow-md flex items-center justify-center transition-colors ${
                  autoFollowMap
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-white dark:bg-[#0c1220] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                }`}
                title={autoFollowMap ? 'Auto-Following Active Runner' : 'Click to Auto-Follow'}
              >
                <Crosshair className="w-5 h-5" />
              </button>
            </div>

            {/* Live GPS Lock Indicator Pill */}
            <div className="absolute bottom-4 left-4 right-4 z-20 pointer-events-none flex justify-center">
              <div className="pointer-events-auto px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#0c1220]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 shadow-md flex items-center gap-3 text-[11px] font-mono">
                <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  LIVE RUNNER TELEMETRY
                </span>
                <span className="text-slate-500 hidden sm:inline">
                  {currentCoords[0].toFixed(4)}°N, {currentCoords[1].toFixed(4)}°E
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  ±{Math.round(accuracy)}m
                </span>
              </div>
            </div>
          </CardioVectorMap>
        </Suspense>
      </div>
    </div>
  );
};

export default CardioLiveScreen;
