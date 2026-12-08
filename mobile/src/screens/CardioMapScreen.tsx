import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
} from '@maplibre/maplibre-react-native';
import {
  createLiveRouteTracker,
  formatDurationSec,
  OPENFREEMAP_STYLE_URL,
  OSM_ATTRIBUTION,
} from '@room-zero/shared';
import {
  fetchCardioPersonalBests,
  fetchCardioRuns,
  recordCardioRun,
  type CardioRunPayload,
} from '@/api/bodyForge.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { useTheme } from '@/hooks/useTheme';
import { useKeepAwakeGuard } from '@/hooks/useKeepAwakeGuard';
import {
  requestBackgroundLocation,
  requestForegroundLocationFirst,
} from '@/native/location';
import {
  clearRecoverableRun,
  loadRecoverableRun,
  saveActiveRunState,
  startBackgroundCardioTracking,
  stopBackgroundCardioTracking,
  type PersistedActiveRun,
} from '@/native/backgroundLocation';
import { makeIdempotencyKey, useOfflineQueueStore } from '@/state/offlineQueueStore';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme';

type RunStatus = 'idle' | 'running' | 'paused';

interface TrackCoord {
  lat: number;
  lng: number;
  timestamp: number;
  accuracy?: number;
}

const DEFAULT_CENTER: [number, number] = [2.6289, 6.4969];

export function CardioMapScreen({ embedded = false }: { embedded?: boolean }) {
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const enqueueOffline = useOfflineQueueStore((s) => s.enqueue);

  const [runStatus, setRunStatus] = useState<RunStatus>('idle');
  const [bgActive, setBgActive] = useState(false);
  const [recoverableRun, setRecoverableRun] = useState<PersistedActiveRun | null>(null);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [movingTimeSec, setMovingTimeSec] = useState(0);
  const [elapsedTimeSec, setElapsedTimeSec] = useState(0);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [trackPoints, setTrackPoints] = useState<TrackCoord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const trackerRef = useRef<ReturnType<typeof createLiveRouteTracker> | null>(null);
  const watchSubRef = useRef<Location.LocationSubscription | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const trackPointsRef = useRef<TrackCoord[]>([]);
  const runMetaRef = useRef<{
    runId: string;
    startedAtMs: number;
    pausedAtMs: number | null;
    totalPausedMs: number;
  } | null>(null);

  useKeepAwakeGuard(runStatus === 'running', 'cardio-live-run');

  useEffect(() => {
    trackPointsRef.current = trackPoints;
  }, [trackPoints]);

  useEffect(() => {
    let mounted = true;
    void loadRecoverableRun().then((saved) => {
      if (mounted && saved && saved.startedAtMs) {
        setRecoverableRun(saved);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (runStatus === 'idle') return undefined;
    const id = setInterval(() => {
      setElapsedTimeSec((s) => s + 1);
      if (runStatus === 'running') {
        setMovingTimeSec((s) => s + 1);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [runStatus]);

  useEffect(() => {
    return () => {
      watchSubRef.current?.remove();
      watchSubRef.current = null;
    };
  }, []);

  const runsQuery = useQuery({
    queryKey: ['cardio', 'runs'],
    queryFn: fetchCardioRuns,
  });

  const bestsQuery = useQuery({
    queryKey: ['cardio', 'bests'],
    queryFn: fetchCardioPersonalBests,
  });

  const persistSnapshot = (
    status: 'running' | 'paused',
    points: TrackCoord[],
    metaOverride?: {
      runId: string;
      startedAtMs: number;
      pausedAtMs: number | null;
      totalPausedMs: number;
    }
  ) => {
    const meta = metaOverride || runMetaRef.current;
    if (!meta) return;
    void saveActiveRunState({
      runId: meta.runId,
      startedAtMs: meta.startedAtMs,
      pausedAtMs: meta.pausedAtMs,
      totalPausedMs: meta.totalPausedMs,
      status,
      points,
      updatedAtMs: Date.now(),
    });
  };

  const ingestLocationPoint = (pt: TrackCoord) => {
    if (!trackerRef.current) {
      trackerRef.current = createLiveRouteTracker({ targetDistanceMeters: 5000 });
    }
    setAccuracyMeters(typeof pt.accuracy === 'number' ? Math.round(pt.accuracy) : null);
    const out = trackerRef.current.pushPoint(pt);
    if (out.accepted) {
      const dist = Number((out.state.distanceMeters as number) || 0);
      setDistanceMeters(dist);
      const nextPoints = [...trackPointsRef.current, pt];
      trackPointsRef.current = nextPoints;
      setTrackPoints(nextPoints);
      persistSnapshot('running', nextPoints);
    }
  };

  useEffect(() => {
    if (runStatus !== 'running') return undefined;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      void loadRecoverableRun().then((saved) => {
        if (!saved || saved.points.length === 0) return;
        const current = trackPointsRef.current;
        const latestTs = current.length > 0 ? current[current.length - 1].timestamp : 0;
        const missed = saved.points.filter((pt) => pt.timestamp > latestTs);
        if (missed.length > 0) {
          for (const pt of missed) {
            ingestLocationPoint(pt);
          }
        }
      });
    });
    return () => sub.remove();
  }, [runStatus]);

  const startWatchLoop = async () => {
    watchSubRef.current?.remove();
    watchSubRef.current = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 3000,
        distanceInterval: 3,
      },
      (loc) => {
        ingestLocationPoint({
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
          accuracy: loc.coords.accuracy ?? 10,
          timestamp: loc.timestamp || Date.now(),
        });
      }
    );
  };

  const handleStartRun = async () => {
    setFeedback(null);
    const fgOk = await requestForegroundLocationFirst();
    if (!fgOk) {
      setFeedback('Location permission is required to track your run.');
      return;
    }
    await requestBackgroundLocation().catch(() => false);

    const nowMs = Date.now();
    const meta = {
      runId: `run_${nowMs}`,
      startedAtMs: nowMs,
      pausedAtMs: null,
      totalPausedMs: 0,
    };
    runMetaRef.current = meta;
    trackerRef.current = createLiveRouteTracker({ targetDistanceMeters: 5000 });
    startedAtRef.current = nowMs;
    trackPointsRef.current = [];
    setRecoverableRun(null);
    setDistanceMeters(0);
    setMovingTimeSec(0);
    setElapsedTimeSec(0);
    setTrackPoints([]);
    setRunStatus('running');

    await saveActiveRunState({
      ...meta,
      status: 'running',
      points: [],
      updatedAtMs: nowMs,
    });

    const bg = await startBackgroundCardioTracking();
    setBgActive(bg.started);

    try {
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      ingestLocationPoint({
        lat: current.coords.latitude,
        lng: current.coords.longitude,
        accuracy: current.coords.accuracy ?? 10,
        timestamp: current.timestamp || Date.now(),
      });
    } catch {
      // Wait for first watch update
    }

    await startWatchLoop().catch(() => {});
  };

  const handleResumeRecoveredRun = async () => {
    if (!recoverableRun) return;
    setFeedback(null);
    const tracker = createLiveRouteTracker({ targetDistanceMeters: 5000 });
    const acceptedPoints: TrackCoord[] = [];
    let latestDist = 0;

    for (const pt of recoverableRun.points) {
      const res = tracker.pushPoint(pt);
      if (res.accepted) {
        acceptedPoints.push(pt);
        latestDist = Number((res.state.distanceMeters as number) || 0);
      }
    }

    const nowMs = Date.now();
    const extraPaused =
      recoverableRun.status === 'paused' && recoverableRun.pausedAtMs
        ? Math.max(0, nowMs - recoverableRun.pausedAtMs)
        : 0;
    const totalPausedMs = (recoverableRun.totalPausedMs || 0) + extraPaused;
    const elapsedSec = Math.max(0, Math.floor((nowMs - recoverableRun.startedAtMs) / 1000));
    const movingSec = Math.max(
      0,
      Math.floor((nowMs - recoverableRun.startedAtMs - totalPausedMs) / 1000)
    );

    trackerRef.current = tracker;
    startedAtRef.current = recoverableRun.startedAtMs;
    runMetaRef.current = {
      runId: recoverableRun.runId,
      startedAtMs: recoverableRun.startedAtMs,
      pausedAtMs: null,
      totalPausedMs,
    };
    trackPointsRef.current = acceptedPoints;
    setTrackPoints(acceptedPoints);
    setDistanceMeters(latestDist);
    setElapsedTimeSec(elapsedSec);
    setMovingTimeSec(movingSec);
    setRecoverableRun(null);
    setRunStatus('running');

    await saveActiveRunState({
      ...runMetaRef.current,
      status: 'running',
      points: acceptedPoints,
      updatedAtMs: nowMs,
    });
    const bg = await startBackgroundCardioTracking();
    setBgActive(bg.started);
    await startWatchLoop().catch(() => {});
    setFeedback('Recovered interrupted run.');
  };

  const handleDiscardRecoveredRun = async () => {
    await stopBackgroundCardioTracking();
    await clearRecoverableRun();
    setRecoverableRun(null);
    setBgActive(false);
    setFeedback('Previous unfinished run discarded.');
  };

  const handlePauseResume = async () => {
    const nowMs = Date.now();
    if (runStatus === 'running') {
      watchSubRef.current?.remove();
      watchSubRef.current = null;
      await stopBackgroundCardioTracking();
      setBgActive(false);
      if (runMetaRef.current) {
        runMetaRef.current.pausedAtMs = nowMs;
      }
      persistSnapshot('paused', trackPointsRef.current);
      setRunStatus('paused');
    } else if (runStatus === 'paused') {
      if (runMetaRef.current && runMetaRef.current.pausedAtMs) {
        runMetaRef.current.totalPausedMs += Math.max(0, nowMs - runMetaRef.current.pausedAtMs);
        runMetaRef.current.pausedAtMs = null;
      }
      setRunStatus('running');
      persistSnapshot('running', trackPointsRef.current);
      const bg = await startBackgroundCardioTracking();
      setBgActive(bg.started);
      await startWatchLoop().catch(() => {});
    }
  };

  const saveRunMutation = useMutation({
    mutationFn: async () => {
      watchSubRef.current?.remove();
      watchSubRef.current = null;
      await stopBackgroundCardioTracking();

      const saved = await loadRecoverableRun();
      if (saved && saved.points.length > 0) {
        const latestTs =
          trackPointsRef.current.length > 0
            ? trackPointsRef.current[trackPointsRef.current.length - 1].timestamp
            : 0;
        const extra = saved.points.filter((pt) => pt.timestamp > latestTs);
        for (const pt of extra) {
          ingestLocationPoint(pt);
        }
      }

      const finalPoints = trackPointsRef.current;
      const nowMs = Date.now();
      const startedMs = startedAtRef.current || nowMs - elapsedTimeSec * 1000;
      const finalDistance = Math.round(
        Number((trackerRef.current?.getState()?.distanceMeters as number) ?? distanceMeters)
      );
      const km = finalDistance / 1000;
      const avgPaceSecPerKm = km > 0.01 ? Math.round(movingTimeSec / km) : 0;

      const payload: CardioRunPayload = {
        startedAt: new Date(startedMs).toISOString(),
        endedAt: new Date(nowMs).toISOString(),
        movingTimeSec,
        elapsedTimeSec: Math.max(elapsedTimeSec, movingTimeSec),
        distanceMeters: finalDistance,
        avgPaceSecPerKm,
        mode: 'free',
        track: finalPoints.map((p) => ({
          lat: p.lat,
          lng: p.lng,
          timestamp: p.timestamp,
        })),
        splits: [],
        completed: true,
      };
      const idem = makeIdempotencyKey('cardio_run');
      try {
        await recordCardioRun(payload, idem);
        await clearRecoverableRun();
        return { queued: false };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'POST',
            path: '/cardio/runs',
            body: payload,
            label: `Cardio Run ${(finalDistance / 1000).toFixed(2)} km`,
            idempotencyKey: idem,
          });
          await clearRecoverableRun();
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      runMetaRef.current = null;
      setBgActive(false);
      setRunStatus('idle');
      setFeedback(
        res.queued
          ? 'Run saved offline for sync when back online.'
          : 'Run saved to Room Zero.'
      );
      void queryClient.invalidateQueries({ queryKey: ['cardio'] });
    },
    onError: (err) => {
      setBgActive(false);
      setFeedback(err instanceof Error ? err.message : 'Failed to save cardio run.');
    },
  });

  const routeGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (trackPoints.length < 2) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: trackPoints.map((p) => [p.lng, p.lat]),
          },
        },
      ],
    };
  }, [trackPoints]);

  const mapCenter: [number, number] =
    trackPoints.length > 0
      ? [trackPoints[trackPoints.length - 1].lng, trackPoints[trackPoints.length - 1].lat]
      : DEFAULT_CENTER;

  const kmDisplay = (distanceMeters / 1000).toFixed(2);
  const paceSec = distanceMeters > 20 ? Math.round(movingTimeSec / (distanceMeters / 1000)) : 0;
  const paceDisplay = paceSec > 0 ? `${formatDurationSec(paceSec)} /km` : '00:00 /km';
  const recentRuns = Array.isArray(runsQuery.data) ? runsQuery.data : [];

  const body = (
    <ScrollView contentContainerStyle={styles.scrollWrap}>
      {recoverableRun && runStatus === 'idle' ? (
        <Card elevated>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
            Unfinished Run Detected
          </Text>
          <Text style={[styles.caption, { color: tokens.textSecondary }]}>
            Saved GPS track with {recoverableRun.points.length} points (
            {Math.max(1, Math.round((Date.now() - recoverableRun.startedAtMs) / 60000))} min ago).
          </Text>
          <View style={styles.hudRow}>
            <Button
              testID="cardio-recover-resume-btn"
              label="Resume Run"
              onPress={() => void handleResumeRecoveredRun()}
              style={styles.flexOne}
            />
            <Button
              testID="cardio-recover-discard-btn"
              label="Discard"
              variant="secondary"
              onPress={() => void handleDiscardRecoveredRun()}
              style={styles.flexOne}
            />
          </View>
        </Card>
      ) : null}

      <View style={styles.rowBetween}>
        <View style={styles.badgeRow}>
          <Badge
            label={runStatus === 'running' ? 'Screen Awake ON' : 'GPS Ready'}
            tone={runStatus === 'running' ? 'success' : 'neutral'}
          />
          {runStatus !== 'idle' ? (
            <Badge
              label={bgActive ? 'Background GPS ON' : 'Foreground GPS Only'}
              tone={bgActive ? 'success' : 'warning'}
            />
          ) : null}
        </View>
        <Text style={[styles.caption, { color: tokens.textSecondary }]}>
          Accuracy: {accuracyMeters !== null ? `${accuracyMeters}m` : 'Waiting'}
        </Text>
      </View>

      {/* Live MapLibre + OpenFreeMap Container */}
      <View style={[styles.mapWrap, { borderColor: tokens.borderSubtle }]}>
        <Map testID="cardio-maplibre-map" style={styles.map} mapStyle={OPENFREEMAP_STYLE_URL}>
          <Camera center={mapCenter} zoom={15} />
          <GeoJSONSource id="run-track-source" data={routeGeoJson}>
            <Layer
              id="run-track-layer"
              type="line"
              paint={{
                'line-color': '#F26B21',
                'line-width': 4,
              }}
            />
          </GeoJSONSource>
        </Map>
        <View style={[styles.attributionPill, { backgroundColor: tokens.bgScrim }]}>
          <Text style={styles.attributionText}>{OSM_ATTRIBUTION}</Text>
        </View>
      </View>

      {/* Telemetry HUD */}
      <Card>
        <View style={styles.hudRow}>
          <View style={styles.hudCol}>
            <Text style={[styles.caption, { color: tokens.textMuted }]}>Distance</Text>
            <Text testID="cardio-distance-value" style={[styles.hudValue, { color: tokens.textPrimary }]}>
              {kmDisplay} km
            </Text>
          </View>
          <View style={styles.hudCol}>
            <Text style={[styles.caption, { color: tokens.textMuted }]}>Duration</Text>
            <Text style={[styles.hudValue, { color: tokens.textPrimary }]}>
              {formatDurationSec(movingTimeSec)}
            </Text>
          </View>
          <View style={styles.hudCol}>
            <Text style={[styles.caption, { color: tokens.textMuted }]}>Avg Pace</Text>
            <Text style={[styles.hudValue, { color: tokens.accentText }]}>{paceDisplay}</Text>
          </View>
        </View>

        {feedback ? (
          <Text style={[styles.feedbackText, { color: tokens.accentText }]}>{feedback}</Text>
        ) : null}

        {runStatus === 'idle' ? (
          <Button
            testID="cardio-start-btn"
            label="Start Outdoor Run"
            onPress={() => void handleStartRun()}
          />
        ) : (
          <View style={styles.hudRow}>
            <Button
              testID="cardio-pause-btn"
              label={runStatus === 'running' ? 'Pause' : 'Resume'}
              variant="secondary"
              onPress={() => void handlePauseResume()}
              style={styles.flexOne}
            />
            <Button
              testID="cardio-finish-btn"
              label="Finish & Save"
              loading={saveRunMutation.isPending}
              onPress={() => saveRunMutation.mutate()}
              style={styles.flexOne}
            />
          </View>
        )}
      </Card>

      {/* Personal Bests & History */}
      <Card elevated>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Cardio History & Bests</Text>
        <Text style={[styles.caption, { color: tokens.textSecondary }]}>
          Longest Run:{' '}
          {(((bestsQuery.data as { longestDistanceMeters?: number } | undefined)?.longestDistanceMeters || 0) / 1000).toFixed(2)}{' '}
          km | Recorded Runs: {recentRuns.length}
        </Text>
        {recentRuns.slice(0, 4).map((run, idx) => (
          <Text key={String(run._id || idx)} style={[styles.caption, { color: tokens.textMuted }]}>
            Run {idx + 1}: {(Number(run.distanceMeters || 0) / 1000).toFixed(2)} km in{' '}
            {formatDurationSec(Number(run.movingTimeSec || 0))}
          </Text>
        ))}
      </Card>
    </ScrollView>
  );

  if (embedded) {
    return body;
  }
  return <ScreenContainer scroll={false}>{body}</ScreenContainer>;
}

const styles = StyleSheet.create({
  scrollWrap: { gap: SPACING[4], paddingBottom: SPACING[10] },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING[2] },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING[2], flexWrap: 'wrap' },
  mapWrap: {
    height: 260,
    borderRadius: RADII.lg,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  map: { flex: 1 },
  attributionPill: {
    position: 'absolute',
    right: SPACING[2],
    bottom: SPACING[2],
    paddingHorizontal: SPACING[2],
    paddingVertical: 3,
    borderRadius: RADII.sm,
  },
  attributionText: { color: '#FFFFFF', fontSize: 10 },
  hudRow: { flexDirection: 'row', gap: SPACING[3] },
  hudCol: { flex: 1, gap: 2 },
  hudValue: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  caption: { fontSize: TYPOGRAPHY.caption },
  feedbackText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  flexOne: { flex: 1 },
});
