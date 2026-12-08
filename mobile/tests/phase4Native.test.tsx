import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { apiClient } from '@/api/auth.api';
import { useAuthStore } from '@/state/authStore';
import { CardioMapScreen } from '@/screens/CardioMapScreen';
import { getOemReliabilityGuide, ReliabilityGuideScreen } from '@/screens/ReliabilityGuideScreen';
import {
  appendBackgroundPointsToStorage,
  BACKGROUND_CARDIO_TASK,
  clearRecoverableRun,
  loadRecoverableRun,
  saveActiveRunState,
  startBackgroundCardioTracking,
  stopBackgroundCardioTracking,
} from '@/native/backgroundLocation';
import {
  ACTION_MARK_DONE,
  ACTION_SNOOZE_1H,
  BACKUP_ALARM_PREFIX,
  configureNotificationPresentation,
  handleNotificationResponse,
  isWithinQuietHours,
  registerForAndroidPushToken,
  REMINDER_CATEGORY_ID,
  syncLocalBackupAlarms,
} from '@/native/notifications';

let activeQc: QueryClient | null = null;

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  activeQc = qc;
  return (
    <QueryClientProvider client={qc}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Phase 4 Native Capabilities (Background GPS, Push, Backup Alarms, OEM Guide)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await useAuthStore.getState().setSession({
      user: { name: 'Tester', email: 'test@roomzero.local' },
      accessToken: 'jwt-access-p4',
      refreshToken: 'jwt-refresh-p4',
      sessionId: 'sess-p4',
      familyId: 'fam-p4',
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    cleanup();
    activeQc?.clear();
    activeQc = null;
  });

  test('background GPS storage deduplicates points and starts Android Foreground Service', async () => {
    const startMs = 1700000000000;
    await saveActiveRunState({
      runId: 'run_1',
      startedAtMs: startMs,
      pausedAtMs: null,
      totalPausedMs: 0,
      status: 'running',
      points: [{ lat: 6.4969, lng: 2.6289, timestamp: startMs, accuracy: 8 }],
      updatedAtMs: startMs,
    });

    const updated = await appendBackgroundPointsToStorage([
      { lat: 6.4969, lng: 2.6289, timestamp: startMs, accuracy: 8 },
      { lat: 6.4979, lng: 2.6289, timestamp: startMs + 5000, accuracy: 7 },
    ]);

    expect(updated?.points.length).toBe(2);
    const loaded = await loadRecoverableRun();
    expect(loaded?.points[1].lat).toBe(6.4979);

    const startRes = await startBackgroundCardioTracking();
    expect(startRes.started).toBe(true);
    expect(Location.startLocationUpdatesAsync).toHaveBeenCalledWith(
      BACKGROUND_CARDIO_TASK,
      expect.objectContaining({
        pausesUpdatesAutomatically: false,
        foregroundService: expect.objectContaining({
          notificationTitle: 'Room Zero is tracking your run',
        }),
      })
    );

    (Location.hasStartedLocationUpdatesAsync as jest.Mock).mockResolvedValueOnce(true);
    await stopBackgroundCardioTracking();
    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledWith(BACKGROUND_CARDIO_TASK);

    await clearRecoverableRun();
    expect(await loadRecoverableRun()).toBeNull();
  });

  test('CardioMapScreen shows Unfinished Run Detected recovery card and supports Resume or Discard', async () => {
    const startMs = Date.now() - 120_000;
    await saveActiveRunState({
      runId: 'run_recover',
      startedAtMs: startMs,
      pausedAtMs: null,
      totalPausedMs: 0,
      status: 'running',
      points: [
        { lat: 6.4969, lng: 2.6289, timestamp: startMs, accuracy: 8 },
        { lat: 6.4989, lng: 2.6289, timestamp: startMs + 30_000, accuracy: 8 },
      ],
      updatedAtMs: startMs + 30_000,
    });

    jest.spyOn(apiClient, 'request').mockResolvedValue([]);

    const screen = await render(wrap(<CardioMapScreen />));

    await waitFor(() => {
      expect(screen.getByText('Unfinished Run Detected')).toBeTruthy();
      expect(screen.getByTestId('cardio-recover-resume-btn')).toBeTruthy();
    });

    await fireEvent.press(screen.getByTestId('cardio-recover-resume-btn'));

    await waitFor(() => {
      expect(screen.getByText(/Recovered interrupted run/i)).toBeTruthy();
      expect(screen.getByTestId('cardio-finish-btn')).toBeTruthy();
      expect(Location.startLocationUpdatesAsync).toHaveBeenCalled();
    });
  });

  test('registerForAndroidPushToken registers channels, requests token, and posts to /devices', async () => {
    await configureNotificationPresentation();
    expect(Notifications.setNotificationHandler).toHaveBeenCalled();
    expect(Notifications.setNotificationCategoryAsync).toHaveBeenCalledWith(
      REMINDER_CATEGORY_ID,
      expect.arrayContaining([
        expect.objectContaining({ identifier: ACTION_MARK_DONE }),
        expect.objectContaining({ identifier: ACTION_SNOOZE_1H }),
      ])
    );

    const reqSpy = jest
      .spyOn(apiClient, 'request')
      .mockResolvedValue({ device: { _id: 'dev1' } });

    const reg = await registerForAndroidPushToken();
    expect(reg.granted).toBe(true);
    expect(reg.pushToken).toBe('ExponentPushToken[jest-test-token]');
    expect(useAuthStore.getState().pushToken).toBe('ExponentPushToken[jest-test-token]');
    expect(reqSpy).toHaveBeenCalledWith(
      '/devices',
      expect.objectContaining({
        method: 'POST',
        body: expect.objectContaining({
          pushToken: 'ExponentPushToken[jest-test-token]',
          platform: 'android',
        }),
      })
    );
  });

  test('handleNotificationResponse handles deep link tap, DONE habit mark, and SNOOZE_1H', async () => {
    const navigate = jest.fn();
    const markHabitDone = jest.fn(async () => {});

    const tapRes = await handleNotificationResponse(
      {
        actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
        notification: {
          request: {
            identifier: 'n1',
            content: {
              title: 'Road Work',
              body: 'Start run',
              data: { deepLinkPath: '/bodyweight/cardio' },
            },
          },
        },
      } as unknown as Notifications.NotificationResponse,
      { navigate, markHabitDone }
    );
    expect(tapRes).toEqual({ action: 'navigate', navigatedTo: '/cardio' });
    expect(navigate).toHaveBeenCalledWith('/cardio');

    const doneRes = await handleNotificationResponse(
      {
        actionIdentifier: ACTION_MARK_DONE,
        notification: {
          request: {
            identifier: 'n2',
            content: {
              title: 'Training Check',
              body: 'Log set',
              data: { typeKey: 'training' },
            },
          },
        },
      } as unknown as Notifications.NotificationResponse,
      { navigate, markHabitDone }
    );
    expect(doneRes).toEqual({ action: 'done' });
    expect(markHabitDone).toHaveBeenCalledWith('bodyweight');

    const snoozeRes = await handleNotificationResponse(
      {
        actionIdentifier: ACTION_SNOOZE_1H,
        notification: {
          request: {
            identifier: 'n3',
            content: {
              title: 'Evening Prayer',
              body: 'Rosary',
              data: { deepLinkPath: '/calendar' },
            },
          },
        },
      } as unknown as Notifications.NotificationResponse,
      { navigate, markHabitDone }
    );
    expect(snoozeRes).toEqual({ action: 'snoozed' });
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        trigger: expect.objectContaining({ seconds: 3600 }),
      })
    );
  });

  test('syncLocalBackupAlarms respects quiet hours and telegram-only channels while clearing old backups', async () => {
    expect(isWithinQuietHours('23:00', '22:00', '06:30')).toBe(true);
    expect(isWithinQuietHours('08:00', '22:00', '06:30')).toBe(false);

    (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
      { identifier: `${BACKUP_ALARM_PREFIX}stale_1` },
      { identifier: 'unrelated_custom_alarm' },
    ]);

    const now = new Date('2026-12-08T08:00:00+01:00');
    const result = await syncLocalBackupAlarms(
      {
        timezone: 'Africa/Porto-Novo',
        generatedAt: now.toISOString(),
        quietHours: { start: '22:00', end: '06:30' },
        perTypeChannel: {
          training: 'both',
          motivation: 'telegram',
        },
        calendarReminders: [
          {
            id: 'cal1',
            eventId: 'ev1',
            triggerAt: '2026-12-08T14:00:00+01:00',
            title: 'Project Review',
            category: 'work',
            channelId: 'calendar',
            deepLinkPath: '/calendar',
          },
        ],
        dailySlots: [
          {
            id: 'training_pm_2026-12-08',
            typeKey: 'training',
            dateKey: '2026-12-08',
            localTimeHHMM: '19:30',
            title: 'Body Forge Session Check',
            deepLinkPath: '/bodyweight/workout',
            channelId: 'training',
          },
          {
            id: 'bedtime_quiet_2026-12-08',
            typeKey: 'training',
            dateKey: '2026-12-08',
            localTimeHHMM: '22:30',
            title: 'Bedtime Shutdown',
            deepLinkPath: '/',
            channelId: 'reminders',
          },
          {
            id: 'motivation_tg_only',
            typeKey: 'motivation',
            dateKey: '2026-12-08',
            localTimeHHMM: '12:00',
            title: 'Motivation Only Telegram',
            deepLinkPath: '/',
            channelId: 'reminders',
          },
        ],
      },
      now
    );

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      `${BACKUP_ALARM_PREFIX}stale_1`
    );
    expect(result.scheduled).toBe(2);
    expect(result.skippedQuiet).toBe(1);
  });

  test('OEM reliability guide covers Samsung, Xiaomi, Tecno and renders screen settings button', async () => {
    expect(getOemReliabilityGuide('Samsung').vendorLabel).toContain('Samsung');
    expect(getOemReliabilityGuide('Redmi').vendorLabel).toContain('Xiaomi');
    expect(getOemReliabilityGuide('Tecno').vendorLabel).toContain('Transsion');
    expect(getOemReliabilityGuide('Pixel').vendorLabel).toContain('Android Standard');

    const screen = await render(wrap(<ReliabilityGuideScreen />));
    expect(screen.getByText('Battery & Alert Reliability')).toBeTruthy();
    expect(screen.getByTestId('open-android-settings-btn')).toBeTruthy();
  });
});
