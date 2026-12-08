import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

export const BACKGROUND_CARDIO_TASK = 'ROOMZERO_BG_CARDIO_GPS';
export const ACTIVE_RUN_STORAGE_KEY = 'roomzero.cardio.activeRun.v1';

const MAX_STORED_POINTS = 1500;

export interface BackgroundTrackPoint {
  lat: number;
  lng: number;
  timestamp: number;
  accuracy?: number;
}

export interface PersistedActiveRun {
  runId: string;
  startedAtMs: number;
  pausedAtMs: number | null;
  totalPausedMs: number;
  status: 'running' | 'paused';
  points: BackgroundTrackPoint[];
  updatedAtMs: number;
}

function capStoredPoints(points: BackgroundTrackPoint[]): BackgroundTrackPoint[] {
  if (points.length <= MAX_STORED_POINTS) return points;
  const recentKeep = 300;
  const splitIdx = points.length - recentKeep;
  const older = points.slice(0, splitIdx).filter((_, i) => i % 2 === 0);
  return [...older, ...points.slice(splitIdx)].slice(-MAX_STORED_POINTS);
}

export async function loadRecoverableRun(): Promise<PersistedActiveRun | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedActiveRun;
    if (!parsed || typeof parsed.startedAtMs !== 'number' || !Array.isArray(parsed.points)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveActiveRunState(run: PersistedActiveRun): Promise<void> {
  const capped: PersistedActiveRun = {
    ...run,
    points: capStoredPoints(run.points),
    updatedAtMs: Date.now(),
  };
  await AsyncStorage.setItem(ACTIVE_RUN_STORAGE_KEY, JSON.stringify(capped)).catch(() => {});
}

export async function clearRecoverableRun(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_RUN_STORAGE_KEY).catch(() => {});
}

export async function appendBackgroundPointsToStorage(
  newPoints: BackgroundTrackPoint[]
): Promise<PersistedActiveRun | null> {
  const existing = await loadRecoverableRun();
  if (!existing || existing.status !== 'running' || newPoints.length === 0) {
    return existing;
  }

  let lastTs =
    existing.points.length > 0 ? existing.points[existing.points.length - 1].timestamp : -1;
  const appended: BackgroundTrackPoint[] = [];

  for (const pt of newPoints) {
    if (
      typeof pt.lat === 'number' &&
      typeof pt.lng === 'number' &&
      typeof pt.timestamp === 'number' &&
      pt.timestamp > lastTs
    ) {
      appended.push(pt);
      lastTs = pt.timestamp;
    }
  }

  if (appended.length === 0) {
    return existing;
  }

  const updated: PersistedActiveRun = {
    ...existing,
    points: capStoredPoints([...existing.points, ...appended]),
    updatedAtMs: Date.now(),
  };
  await saveActiveRunState(updated);
  return updated;
}

function shouldRegisterBackgroundTask(): boolean {
  if (typeof TaskManager.defineTask !== 'function') return false;
  if (typeof TaskManager.isTaskDefined === 'function') {
    return !TaskManager.isTaskDefined(BACKGROUND_CARDIO_TASK);
  }
  return true;
}

if (shouldRegisterBackgroundTask()) {
  TaskManager.defineTask(BACKGROUND_CARDIO_TASK, async ({ data, error }) => {
    if (error || !data) return;
    const payload = data as { locations?: Location.LocationObject[] };
    const locations = Array.isArray(payload.locations) ? payload.locations : [];
    if (locations.length === 0) return;

    const mapped: BackgroundTrackPoint[] = locations.map((loc) => ({
      lat: loc.coords.latitude,
      lng: loc.coords.longitude,
      accuracy: loc.coords.accuracy ?? 10,
      timestamp: loc.timestamp || Date.now(),
    }));
    await appendBackgroundPointsToStorage(mapped);
  });
}

export async function startBackgroundCardioTracking(): Promise<{
  started: boolean;
  reason?: string;
}> {
  try {
    const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_CARDIO_TASK);
    if (alreadyStarted) {
      return { started: true };
    }
    await Location.startLocationUpdatesAsync(BACKGROUND_CARDIO_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 3000,
      distanceInterval: 4,
      deferredUpdatesInterval: 5000,
      pausesUpdatesAutomatically: false,
      foregroundService: {
        notificationTitle: 'Room Zero is tracking your run',
        notificationBody: 'GPS route, distance, and pace stay active while your screen is locked.',
        notificationColor: '#F26B21',
      },
    });
    return { started: true };
  } catch (err) {
    return {
      started: false,
      reason: err instanceof Error ? err.message : 'Background GPS unavailable',
    };
  }
}

export async function stopBackgroundCardioTracking(): Promise<void> {
  try {
    const started = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_CARDIO_TASK);
    if (started) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_CARDIO_TASK);
    }
  } catch {
    // Ignore errors when stopping background updates during cleanup
  }
}
