import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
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
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [movingTimeSec, setMovingTimeSec] = useState(0);
  const [elapsedTimeSec, setElapsedTimeSec] = useState(0);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [trackPoints, setTrackPoints] = useState<TrackCoord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const trackerRef = useRef<ReturnType<typeof createLiveRouteTracker> | null>(null);
  const watchSubRef = useRef<Location.LocationSubscription | null>(null);
  const startedAtRef = useRef<number | null>(null);

  useKeepAwakeGuard(runStatus === 'running', 'cardio-live-run');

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

  const ingestLocationPoint = (pt: TrackCoord) => {
    if (!trackerRef.current) {
      trackerRef.current = createLiveRouteTracker({ targetDistanceMeters: 5000 });
    }
    setAccuracyMeters(typeof pt.accuracy === 'number' ? Math.round(pt.accuracy) : null);
    const out = trackerRef.current.pushPoint(pt);
    if (out.accepted) {
      const dist = Number((out.state.distanceMeters as number) || 0);
      setDistanceMeters(dist);
      setTrackPoints((prev) => [...prev, pt]);
    }
  };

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
    // Ask background location smoothly after foreground permission is granted
    await requestBackgroundLocation().catch(() => false);

    trackerRef.current = createLiveRouteTracker({ targetDistanceMeters: 5000 });
    startedAtRef.current = Date.now();
    setDistanceMeters(0);
    setMovingTimeSec(0);
    setElapsedTimeSec(0);
    setTrackPoints([]);
    setRunStatus('running');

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

  const handlePauseResume = async () => {
    if (runStatus === 'running') {
      watchSubRef.current?.remove();
      watchSubRef.current = null;
      setRunStatus('paused');
    } else if (runStatus === 'paused') {
      setRunStatus('running');
      await startWatchLoop().catch(() => {});
    }
  };

  const saveRunMutation = useMutation({
    mutationFn: async () => {
      watchSubRef.current?.remove();
      watchSubRef.current = null;
      const nowMs = Date.now();
      const startedMs = startedAtRef.current || nowMs - elapsedTimeSec * 1000;
      const km = distanceMeters / 1000;
      const avgPaceSecPerKm = km > 0.01 ? Math.round(movingTimeSec / km) : 0;

      const payload: CardioRunPayload = {
        startedAt: new Date(startedMs).toISOString(),
        endedAt: new Date(nowMs).toISOString(),
        movingTimeSec,
        elapsedTimeSec: Math.max(elapsedTimeSec, movingTimeSec),
        distanceMeters: Math.round(distanceMeters),
        avgPaceSecPerKm,
        mode: 'free',
        track: trackPoints.map((p) => ({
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
        return { queued: false };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'POST',
            path: '/cardio/runs',
            body: payload,
            label: `Cardio Run ${(distanceMeters / 1000).toFixed(2)} km`,
            idempotencyKey: idem,
          });
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      setRunStatus('idle');
      setFeedback(
        res.queued
          ? 'Run saved offline for sync when back online.'
          : 'Run saved to Room Zero.'
      );
      void queryClient.invalidateQueries({ queryKey: ['cardio'] });
    },
    onError: (err) => {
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
      <View style={styles.rowBetween}>
        <Badge
          label={runStatus === 'running' ? 'Screen Awake ON' : 'GPS Ready'}
          tone={runStatus === 'running' ? 'success' : 'neutral'}
        />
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
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
