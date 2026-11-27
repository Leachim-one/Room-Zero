import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import CardioMapSkeleton from './CardioMapSkeleton.jsx';
const CardioVectorMap = lazy(() => import('./CardioVectorMap.jsx'));
import voiceAudioService from '../../services/voiceAudioService.js';
import { computeBearingDeg, destinationPointLngLat } from '../../utils/cardioKmMarkers.js';
import {
  CARDIO_LIVE_CHECKPOINT_KEY,
  haversineDistanceMeters,
  filterGpsFix,
  isImplausibleJump,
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
  const [userHeading, setUserHeading] = useState(null);
  const [autoFollowMap, setAutoFollowMap] = useState(true);
  const [splits, setSplits] = useState(restoredCheckpoint?.splits || []);

  // Dev Simulator Auto-Replay states
  const [isAutoReplaying, setIsAutoReplaying] = useState(false);
  const [replayMultiplier, setReplayMultiplier] = useState(2); // 1x, 2x, 5x, 10x

  // Settings & Voice
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [autoPauseEnabled, setAutoPauseEnabled] = useState(true);
  const [recalibrateNotice, setRecalibrateNotice] = useState(null);
  const recalibrateTimerRef = useRef(null);
  const [offRouteMeters, setOffRouteMeters] = useState(0);
  const [isOffRoute, setIsOffRoute] = useState(false);

  // Wall-clock epoch refs (prevent drift across sleep/throttling)
  const startedAtEpochMsRef = useRef(restoredCheckpoint?.startedAtEpochMs || Date.now());
  const accumulatedPausedMsRef = useRef(restoredCheckpoint?.accumulatedPausedMs || 0);
  const pauseStartedAtEpochMsRef = useRef(restoredCheckpoint?.activePauseStartedAtMs ?? null);
  const stoppedAtEpochMsRef = useRef(null);
  const statusRef = useRef(restoredCheckpoint?.status || 'running');
  const currentCoordsRef = useRef(restoredCheckpoint?.currentCoords || initialCoords);
  const coveredMetersRef = useRef(restoredCheckpoint?.coveredMeters || 0);
  const trackPointsRef = useRef(
    restoredCheckpoint?.trackPoints?.length
      ? restoredCheckpoint.trackPoints
      : [{ lat: initialCoords[0], lng: initialCoords[1], timestamp: Date.now() }]
  );
  const splitsRef = useRef(restoredCheckpoint?.splits || []);
  const modeRef = useRef(mode);
  const targetDistanceMetersRef = useRef(targetDistanceMeters);
  const routeDataRef = useRef(routeData);
  const freeGoalAnnouncedRef = useRef(false);
  const lastCheckpointSaveMsRef = useRef(0);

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

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    targetDistanceMetersRef.current = targetDistanceMeters;
  }, [targetDistanceMeters]);
  useEffect(() => {
    routeDataRef.current = routeData;
  }, [routeData]);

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

  const flushCheckpoint = useCallback(() => {
    if (typeof window === 'undefined' || statusRef.current === 'finished') return;
    try {
      const json = buildRunCheckpoint({
        startedAtEpochMs: startedAtEpochMsRef.current,
        accumulatedPausedMs: accumulatedPausedMsRef.current,
        activePauseStartedAtMs: pauseStartedAtEpochMsRef.current,
        status: statusRef.current,
        currentCoords: currentCoordsRef.current,
        coveredMeters: coveredMetersRef.current,
        trackPoints: trackPointsRef.current,
        splits: splitsRef.current,
        mode: modeRef.current,
        targetDistanceMeters: targetDistanceMetersRef.current,
        isSimulated,
        routeData: routeDataRef.current,
      });
      localStorage.setItem(CARDIO_LIVE_CHECKPOINT_KEY, json);
      lastCheckpointSaveMsRef.current = Date.now();
    } catch {}
  }, [isSimulated]);

  useEffect(() => {
    statusRef.current = status;
    flushCheckpoint();
  }, [status, flushCheckpoint]);

  // Persist throttled checkpoint on fix movement + immediate flush on page unload
  useEffect(() => {
    if (typeof window === 'undefined' || status === 'finished') return;
    const now = Date.now();
    if (now - lastCheckpointSaveMsRef.current >= 1500) {
      flushCheckpoint();
    }
  }, [currentCoords, coveredMeters, splits, status, flushCheckpoint]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBeforeUnload = () => flushCheckpoint();
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [flushCheckpoint]);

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
        flushCheckpoint();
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
  }, [syncTimers, flushCheckpoint]);

  // Process incoming GPS fix cleanly using refs (zero stale closures)
  const handleNewFix = useCallback(
    (fix) => {
      const currentStatus = statusRef.current;
      if (currentStatus === 'paused' || currentStatus === 'finished') return;

      const prev = lastFixRef.current;
      if (!isSimulated && !fix?.isSimulated && prev) {
        const elapsedSec =
          prev.timestamp && fix?.timestamp
            ? Math.max(1, (fix.timestamp - prev.timestamp) / 1000)
            : 2;
        const jumpCheck = isImplausibleJump({
          prevCoords: [prev.lat, prev.lng],
          nextCoords: [fix.lat, fix.lng],
          elapsedSec,
          isInitial: false,
        });
        if (jumpCheck.isJump) {
          console.warn('[CardioLive] Rejected implausible live GPS teleport:', jumpCheck);
          setRecalibrateNotice(`Ignored GPS jump (${jumpCheck.distanceMeters}m)`);
          return;
        }
      }

      const filterResult = filterGpsFix({
        prevFix: prev,
        newFix: fix,
      });

      // Filtered out noise/jump
      if (!filterResult.valid) {
        console.warn('[CardioLive] Filter discarded fix:', filterResult.reason);
        if (filterResult.isStationaryDrift && autoPauseEnabled) {
          stationaryCountRef.current += 1;
          if (stationaryCountRef.current >= 4 && currentStatus === 'running') {
            if (!pauseStartedAtEpochMsRef.current) {
              pauseStartedAtEpochMsRef.current = Date.now();
            }
            statusRef.current = 'auto_paused';
            setStatus('auto_paused');
          }
        }
        return;
      }

      // Valid fix
      const smoothed = filterResult.smoothedFix;
      const distDelta = filterResult.distanceDelta || 0;

      // Resume from auto-pause if user started moving
      if (currentStatus === 'auto_paused') {
        if (pauseStartedAtEpochMsRef.current) {
          accumulatedPausedMsRef.current += Math.max(
            0,
            Date.now() - pauseStartedAtEpochMsRef.current
          );
          pauseStartedAtEpochMsRef.current = null;
        }
        statusRef.current = 'running';
        setStatus('running');
      }
      stationaryCountRef.current = 0;

      if (Number.isFinite(fix?.heading) && (fix.speed === undefined || fix.speed > 0.5)) {
        setUserHeading(fix.heading);
      } else if (prev && distDelta >= 2) {
        setUserHeading(
          computeBearingDeg([prev.lng, prev.lat], [smoothed.lng, smoothed.lat])
        );
      }

      lastFixRef.current = smoothed;
      const nextCoordPair = [smoothed.lat, smoothed.lng];
      currentCoordsRef.current = nextCoordPair;
      setCurrentCoords(nextCoordPair);
      setAccuracy(smoothed.accuracy || 10);

      const updatedTotal = coveredMetersRef.current + distDelta;
      coveredMetersRef.current = updatedTotal;
      setCoveredMeters(updatedTotal);

      const activeTarget = targetDistanceMetersRef.current;
      const activeMode = modeRef.current;

      // 1. Milestone: Kilometre Split Check
      const currentKm = Math.floor(updatedTotal / 1000);
      if (currentKm > 0 && !announcedKmRef.current.has(currentKm)) {
        announcedKmRef.current.add(currentKm);
        const currentMovingSec = movingSecRef.current;
        const splitDurationSec = Math.max(1, currentMovingSec - lastSplitMovingSecRef.current);
        lastSplitMovingSecRef.current = currentMovingSec;

        const nextSplits = [
          ...splitsRef.current,
          {
            km: currentKm,
            splitTimeSec: splitDurationSec,
            splitPaceSecPerKm: splitDurationSec,
            cumulativeDistanceMeters: currentKm * 1000,
          },
        ];
        splitsRef.current = nextSplits;
        setSplits(nextSplits);
        announce(`Kilometre ${currentKm} complete. Pace steady.`);
      }

      // 2. Milestone: Halfway Mark (50% target)
      if (!announcedHalfwayRef.current && activeTarget > 0 && updatedTotal >= activeTarget * 0.5) {
        announcedHalfwayRef.current = true;
        const remainingKm = Math.max(0, (activeTarget - updatedTotal) / 1000).toFixed(1);
        announce(`Halfway mark reached. ${remainingKm} kilometres remaining.`);
      }

      // 3. Milestone: Final 500 Meters (planned routes only)
      if (
        activeMode !== 'free' &&
        !announcedLast500Ref.current &&
        activeTarget > 1000 &&
        activeTarget - updatedTotal <= 500 &&
        activeTarget - updatedTotal > 50
      ) {
        announcedLast500Ref.current = true;
        announce('Final 500 metres. Push cadence to the finish line!');
      }

      // 4. Milestone: Goal reached behavior (Free Run continues until manual Finish; planned routes finish)
      if (activeTarget > 0 && updatedTotal >= activeTarget) {
        if (activeMode === 'free') {
          if (!freeGoalAnnouncedRef.current) {
            freeGoalAnnouncedRef.current = true;
            announce('Goal distance reached! Keep running or tap Finish Run when ready.');
          }
        } else if (statusRef.current !== 'finished') {
          if (pauseStartedAtEpochMsRef.current) {
            accumulatedPausedMsRef.current += Math.max(
              0,
              Date.now() - pauseStartedAtEpochMsRef.current
            );
            pauseStartedAtEpochMsRef.current = null;
          }
          stoppedAtEpochMsRef.current = Date.now();
          statusRef.current = 'finished';
          clearCheckpoint();
          setStatus('finished');
          announce('Road work complete! Target distance achieved. Outstanding effort.');
        }
      }

      // Append to track points & compute rolling 30s pace cleanly outside state updater
      const pointTimestamp = Number.isFinite(fix?.timestamp) ? fix.timestamp : Date.now();
      const nextTrack = [
        ...trackPointsRef.current,
        { lat: smoothed.lat, lng: smoothed.lng, timestamp: pointTimestamp },
      ];
      trackPointsRef.current = nextTrack;
      setTrackPoints(nextTrack);

      const recentCutoff = pointTimestamp - TRACKING_CONFIG.ROLLING_PACE_WINDOW_SEC * 1000;
      const recentPoints = nextTrack.filter((p) => p.timestamp >= recentCutoff);
      if (recentPoints.length >= 2) {
        let recentDist = 0;
        for (let i = 0; i < recentPoints.length - 1; i++) {
          recentDist += haversineDistanceMeters(recentPoints[i], recentPoints[i + 1]);
        }
        const recentTimeSec =
          (recentPoints[recentPoints.length - 1].timestamp - recentPoints[0].timestamp) / 1000;
        if (recentDist > 10 && recentTimeSec > 3) {
          setCurrentPaceSec(computePaceSecPerKm(recentDist, recentTimeSec));
        }
      }

      // Check Off-Route Deviation (if planned route polyline exists)
      // Debounce: must sustain > 40m deviation for >= 10s before triggering alert
      const plannedCoords = routeDataRef.current?.geometry?.coordinates;
      if (plannedCoords?.length >= 2) {
        const offDist = computeDistanceToPolyline(
          { lat: smoothed.lat, lng: smoothed.lng },
          plannedCoords
        );
        const roundedOffDist = Math.round(offDist);
        setOffRouteMeters(roundedOffDist);

        if (offDist > TRACKING_CONFIG.OFF_ROUTE_THRESHOLD_METERS) {
          if (!offRouteStartTimeRef.current) {
            offRouteStartTimeRef.current = Date.now();
          } else if (
            Date.now() - offRouteStartTimeRef.current >=
            TRACKING_CONFIG.OFF_ROUTE_DURATION_SEC * 1000
          ) {
            setIsOffRoute(true);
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
    [autoPauseEnabled, announce, clearCheckpoint]
  );

  // Dev/Test GPS injection bridge for deterministic Playwright simulation
  useEffect(() => {
    if (typeof window !== 'undefined' && import.meta.env.DEV) {
      window.__injectCardioGpsFix = (fix) => handleNewFix(fix);
      return () => {
        if (window.__injectCardioGpsFix) delete window.__injectCardioGpsFix;
      };
    }
    return undefined;
  }, [handleNewFix]);

  const startLiveGpsWatch = useCallback(() => {
    if (isSimulated || typeof window === 'undefined' || !navigator.geolocation) {
      return;
    }
    if (watchIdRef.current !== null && navigator.geolocation.clearWatch) {
      try {
        navigator.geolocation.clearWatch(watchIdRef.current);
      } catch {
        // Ignore clearWatch errors
      }
      watchIdRef.current = null;
    }
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        handleNewFix({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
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
  }, [isSimulated, handleNewFix]);

  const handleRecalibrateGps = useCallback(() => {
    lastFixRef.current = null;
    stationaryCountRef.current = 0;
    setAutoFollowMap(true);
    setRecalibrateNotice('Recalibrating GPS signal…');
    if (recalibrateTimerRef.current) {
      clearTimeout(recalibrateTimerRef.current);
    }
    recalibrateTimerRef.current = setTimeout(() => {
      setRecalibrateNotice(null);
      recalibrateTimerRef.current = null;
    }, 4000);
    if (!isSimulated) {
      startLiveGpsWatch();
    }
    announce('Recalibrating GPS position.');
  }, [isSimulated, startLiveGpsWatch, announce]);

  // Setup Real Geolocation Watcher (or simulator)
  useEffect(() => {
    if (isSimulated) {
      return;
    }
    startLiveGpsWatch();

    return () => {
      if (recalibrateTimerRef.current) {
        clearTimeout(recalibrateTimerRef.current);
        recalibrateTimerRef.current = null;
      }
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isSimulated, startLiveGpsWatch]);

  // Dev Simulation Step Helper: Replays faithfully along planned route or curved Free Run track
  const handleSimulateStep = useCallback(
    (metersToAdvance = 150, options = {}) => {
      const prev = lastFixRef.current;
      const curMeters = coveredMetersRef.current;
      const curCoords = currentCoordsRef.current;
      const plannedCoords = routeDataRef.current?.geometry?.coordinates;
      const nextCovered = curMeters + metersToAdvance;

      let targetLat;
      let targetLng;

      if (options.veerOffRoute) {
        const candidates = [
          [curCoords[0] + 0.0015, curCoords[1] + 0.0015],
          [curCoords[0] - 0.0015, curCoords[1] - 0.0015],
          [curCoords[0] + 0.0015, curCoords[1] - 0.0015],
          [curCoords[0] - 0.0015, curCoords[1] + 0.0015],
        ];
        const bestOff =
          plannedCoords?.length >= 2
            ? candidates.reduce((best, c) =>
                computeDistanceToPolyline({ lat: c[0], lng: c[1] }, plannedCoords) >
                computeDistanceToPolyline({ lat: best[0], lng: best[1] }, plannedCoords)
                  ? c
                  : best
              )
            : candidates[0];
        targetLat = bestOff[0];
        targetLng = bestOff[1];
      } else if (plannedCoords?.length >= 2) {
        const pt = interpolatePointAlongPolyline(plannedCoords, nextCovered);
        targetLat = pt.lat;
        targetLng = pt.lng;
      } else {
        // Curved urban block progression for realistic Free Run tracking
        const headingDeg = (36 + Math.sin(curMeters / 280) * 32 + 360) % 360;
        const [nextLng, nextLat] = destinationPointLngLat(
          [curCoords[1], curCoords[0]],
          metersToAdvance,
          headingDeg
        );
        targetLat = nextLat;
        targetLng = nextLng;
      }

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
    },
    [handleNewFix]
  );

  // Auto-Replay Stepper for Dev Simulator
  useEffect(() => {
    if (!isAutoReplaying || status !== 'running' || !isSimulated) return;
    const intervalMs = Math.max(100, Math.round(1000 / replayMultiplier));
    const timer = setInterval(() => {
      handleSimulateStep(70);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isAutoReplaying, status, isSimulated, replayMultiplier, handleSimulateStep]);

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
    statusRef.current = 'finished';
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

    const finalCovered = coveredMetersRef.current;
    const finalTrack = trackPointsRef.current;
    let finalSplits = [...splitsRef.current];
    const completedKmDist = finalSplits.length * 1000;
    const residualDist = finalCovered - completedKmDist;

    if (residualDist >= 50) {
      const residualTimeSec = Math.max(1, finalTimers.movingSec - lastSplitMovingSecRef.current);
      const residualPaceSecPerKm = Math.round(residualTimeSec / (residualDist / 1000));
      finalSplits.push({
        km: finalSplits.length + 1,
        splitTimeSec: residualTimeSec,
        splitPaceSecPerKm: residualPaceSecPerKm,
        cumulativeDistanceMeters: finalCovered,
        isPartial: true,
      });
    }

    if (onFinishRun) {
      onFinishRun({
        coveredMeters: finalCovered,
        movingSec: finalTimers.movingSec,
        elapsedSec: finalTimers.elapsedSec,
        avgPaceSec: computePaceSecPerKm(finalCovered, finalTimers.movingSec),
        trackPoints: finalTrack,
        splits: finalSplits,
        routeData,
        mode,
        completed: targetDistanceMeters > 0 ? finalCovered >= targetDistanceMeters * 0.95 : true,
      });
    }
  }, [
    announce,
    clearCheckpoint,
    syncTimers,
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
      <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-3.5 h-3.5 rounded-full shrink-0 ${
              status === 'running'
                ? 'bg-[var(--success)]'
                : status === 'paused' || status === 'auto_paused'
                ? 'bg-[var(--warning)]'
                : 'bg-[var(--accent)]'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-[var(--text-primary)]">
                {status === 'running'
                  ? 'LIVE ROAD WORK'
                  : status === 'auto_paused'
                  ? 'AUTO-PAUSED (STATIONARY)'
                  : status === 'paused'
                  ? 'WORKOUT PAUSED'
                  : 'SESSION COMPLETE'}
              </span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] uppercase">
                {mode}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Screen Wake Lock engaged • High-accuracy GPS ({isSimulated ? 'Dev Sim' : 'Hardware'})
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
            className={`min-h-[48px] min-w-[48px] px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
              voiceEnabled
                ? 'bg-[var(--info-soft)] border-[var(--info-border)] text-[var(--info)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
            title="Toggle Voice Announcements"
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>Voice {voiceEnabled ? 'ON' : 'MUTED'}</span>
          </button>

          {/* Dev Simulator Controls */}
          {isSimulated && (
            <div className="flex items-center flex-wrap gap-1.5 bg-[var(--info-soft)] border border-[var(--info-border)] p-1 rounded-xl">
              <button
                type="button"
                data-testid="sim-auto-replay-btn"
                onClick={() => setIsAutoReplaying((prev) => !prev)}
                className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                  isAutoReplaying
                    ? 'bg-[var(--success)] text-[var(--accent-fg)]'
                    : 'bg-[var(--info)] text-[var(--accent-fg)] hover:opacity-90'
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
                className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--info-border)] text-[var(--info)] hover:bg-[var(--bg-elevated)] text-xs font-mono font-semibold transition-colors"
                title="Cycle Replay Speed (1x, 2x, 5x, 10x)"
              >
                <span>{replayMultiplier}x</span>
              </button>

              <button
                type="button"
                data-testid="sim-step-forward-btn"
                onClick={() => handleSimulateStep(350)}
                className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-mono font-semibold transition-colors flex items-center gap-1"
                title="Advance simulated run by +350m"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>+350m</span>
              </button>

              <button
                type="button"
                data-testid="sim-veer-off-route-btn"
                onClick={() => handleSimulateStep(0, { veerOffRoute: true })}
                className="min-h-[44px] px-3 py-1.5 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)] hover:opacity-90 text-xs font-semibold transition-opacity flex items-center gap-1"
                title="Simulate deviating 65m off-route"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Dev: Veer Off</span>
              </button>
            </div>
          )}

          {recalibrateNotice && (
            <span
              data-testid="cardio-recalibrate-notice"
              className="px-2.5 py-1.5 rounded-lg bg-[var(--info-soft)] border border-[var(--info-border)] text-[var(--info)] text-xs font-mono"
            >
              {recalibrateNotice}
            </span>
          )}

          {status !== 'finished' && (
            <button
              type="button"
              data-testid="cardio-recalibrate-btn"
              onClick={handleRecalibrateGps}
              className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--info-border)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              title="Clear stale GPS anchor, re-acquire high-accuracy satellite lock, and recenter map"
            >
              <Crosshair className="w-4 h-4 text-[var(--info)]" />
              <span>Recalibrate</span>
            </button>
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
                statusRef.current = 'paused';
                setStatus('paused');
                syncTimers(Date.now());
                announce('Road work paused.');
              }}
              className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl bg-[var(--warning)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-opacity"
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
                statusRef.current = 'running';
                setStatus('running');
                syncTimers(Date.now());
                announce('Resuming road work.');
              }}
              className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-opacity"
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
            className="min-h-[48px] min-w-[48px] px-3.5 py-2.5 rounded-xl border border-[var(--danger-border)] text-[var(--danger)] hover:bg-[var(--danger-soft)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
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
            className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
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
          className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border-2 border-[var(--success-border)] shadow-[var(--shadow-sm)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--success)] text-[var(--accent-fg)] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[var(--success-soft)] text-[var(--success)] inline-block">
                Target reached
              </span>
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] mt-1">
                Road Work Target Completed!
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Session telemetry logged. Review your splits, pace analysis, and personal bests.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="review-summary-btn"
            onClick={handleFinishRun}
            className="w-full sm:w-auto min-h-[48px] min-w-[48px] px-5 py-2.5 rounded-xl bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-2 transition-opacity shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Review Performance Debrief</span>
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* BIG TELEMETRY READOUT & PROGRESS BAR                      */}
      {/* ========================================================= */}
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)] block">
              Distance covered of planned total
            </span>
            <div className="text-3xl sm:text-5xl font-bold font-mono tabular-nums text-[var(--text-primary)]" data-testid="live-distance-readout">
              {(coveredMeters / 1000).toFixed(2)} km{' '}
              <span className="text-xl sm:text-3xl font-medium text-[var(--text-secondary)]">
                / {(targetDistanceMeters / 1000).toFixed(2)} km
              </span>
            </div>
            <p className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              {Math.round(coveredMeters).toLocaleString()} m covered •{' '}
              {Math.round(remainingMeters).toLocaleString()} m remaining
            </p>
          </div>

          <div className="text-left md:text-right space-y-0.5 shrink-0">
            <span className="text-xs font-semibold text-[var(--text-secondary)] block">Rolling pace</span>
            <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--accent)]" data-testid="live-current-pace">
              {formatPace(currentPaceSec)}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--text-secondary)]">
            <span>{progressPercent.toFixed(1)}% Completed</span>
            <span>{((targetDistanceMeters - coveredMeters) / 1000).toFixed(2)} km to goal</span>
          </div>
          <div className="w-full h-3.5 bg-[var(--bg-elevated)] rounded-full overflow-hidden border border-[var(--border-subtle)]">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-500 rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* 4-Pillar Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-center">
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">Moving time</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block" data-testid="live-moving-time">
              {formatDuration(movingSec)}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">Elapsed time</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block" data-testid="live-elapsed-time">
              {formatDuration(elapsedSec)}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">Average pace</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block" data-testid="live-avg-pace">
              {formatPace(avgPaceSec)}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">Est. finish</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block">
              {formatDuration(projectedFinishSec)}
            </span>
          </div>
        </div>
      </div>

      {/* Off-Route Alert Banner */}
      {isOffRoute && (
        <div
          data-testid="off-route-banner"
          className="p-4 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--text-primary)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[var(--warning)] shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <span className="font-semibold text-[var(--warning)] block">Off route warning (+{offRouteMeters}m)</span>
              <p className="text-xs text-[var(--text-secondary)]">
                You are currently {offRouteMeters}m away from the planned circuit polyline. Rejoin the marked route to stay on track.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAutoFollowMap(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--warning)] text-[var(--accent-fg)] text-xs font-semibold hover:opacity-90 shrink-0 transition-opacity"
          >
            Route me back
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* NON-OVERLAPPING LIVE TELEMETRY & FOLLOW BAR + MAP         */}
      {/* ========================================================= */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="live-recenter-btn"
              onClick={() => setAutoFollowMap((prev) => !prev)}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                autoFollowMap
                  ? 'bg-[var(--success)] text-[var(--accent-fg)] border-[var(--success)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]'
              }`}
              title={autoFollowMap ? 'Auto-Following Active Runner' : 'Click to Auto-Follow'}
            >
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span>{autoFollowMap ? 'Follow ON' : 'Follow'}</span>
            </button>
            <span className="flex items-center gap-2 text-[var(--success)] font-semibold font-mono">
              <span className="w-2 h-2 rounded-full bg-[var(--success)] shrink-0" />
              LIVE RUNNER TELEMETRY
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
            <span className="text-[var(--text-secondary)]">
              {currentCoords[0].toFixed(4)}°N, {currentCoords[1].toFixed(4)}°E
            </span>
            <span className="text-[var(--success)] font-semibold">
              ±{Math.round(accuracy)}m
            </span>
          </div>
        </div>

        <div className="relative w-full h-[450px] sm:h-[520px] rounded-2xl border border-[var(--border-subtle)] overflow-hidden shadow-[var(--shadow-sm)] bg-[var(--bg-canvas)]">
          <Suspense fallback={<CardioMapSkeleton className="w-full h-full" />}>
            <CardioVectorMap
              center={currentCoords}
              zoom={14.6}
              routeData={routeData}
              routeMode={mode}
              userCoords={currentCoords}
              userAccuracy={accuracy}
              userHeading={userHeading}
              isSimulated={isSimulated}
              breadcrumbTrail={trackPoints}
              autoFollow={autoFollowMap}
              isLiveMode={true}
              onRecenter={() => setAutoFollowMap(true)}
              onUserDragMap={() => setAutoFollowMap(false)}
              heightClass="h-full w-full"
              fullscreenHud={
                <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] p-3 space-y-2.5 text-xs">
                  <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                    <div>
                      <span className="text-xs font-sans text-[var(--text-secondary)] block">Dist</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {(coveredMeters / 1000).toFixed(2)}/{(targetDistanceMeters / 1000).toFixed(1)}k
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-sans text-[var(--text-secondary)] block">Pace</span>
                      <span className="font-bold text-[var(--accent)]">
                        {formatPace(currentPaceSec)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-sans text-[var(--text-secondary)] block">Elapsed</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {formatDuration(elapsedSec)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-sans text-[var(--text-secondary)] block">Next km</span>
                      <span className="font-semibold text-[var(--success)]">
                        {Math.max(
                          0,
                          Math.round(
                            Math.min(targetDistanceMeters, (Math.floor(coveredMeters / 1000) + 1) * 1000) -
                              coveredMeters
                          )
                        )}m
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      data-testid="live-fullscreen-follow-btn"
                      onClick={() => setAutoFollowMap((prev) => !prev)}
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                        autoFollowMap
                          ? 'bg-[var(--success)] text-[var(--accent-fg)] border-[var(--success)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>{autoFollowMap ? 'Following' : 'Follow'}</span>
                    </button>

                    {status === 'running' ? (
                      <button
                        type="button"
                        data-testid="live-fullscreen-pause-btn"
                        onClick={() => {
                          if (!pauseStartedAtEpochMsRef.current) {
                            pauseStartedAtEpochMsRef.current = Date.now();
                          }
                          statusRef.current = 'paused';
                          setStatus('paused');
                          syncTimers(Date.now());
                          announce('Road work paused.');
                        }}
                        className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[var(--warning)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="live-fullscreen-resume-btn"
                        onClick={() => {
                          if (pauseStartedAtEpochMsRef.current) {
                            accumulatedPausedMsRef.current += Math.max(
                              0,
                              Date.now() - pauseStartedAtEpochMsRef.current
                            );
                            pauseStartedAtEpochMsRef.current = null;
                          }
                          statusRef.current = 'running';
                          setStatus('running');
                          syncTimers(Date.now());
                          announce('Resuming road work.');
                        }}
                        className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Resume</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid="live-fullscreen-finish-btn"
                      onClick={handleFinishRun}
                      className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Finish</span>
                    </button>
                  </div>
                </div>
              }
            />
          </Suspense>
        </div>
      </div>
    </div>
  );
};

export default CardioLiveScreen;
