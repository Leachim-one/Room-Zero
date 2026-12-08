import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { ANDROID_NOTIFICATION_CHANNELS } from '@room-zero/shared';
import { registerDeviceToken } from '@/api/devices.api';
import type { NotificationScheduleResponse } from '@/api/sync.api';
import type { ChecklistItemKey } from '@/api/dashboard.api';
import { useAuthStore } from '@/state/authStore';

export const REMINDER_CATEGORY_ID = 'ROOMZERO_REMINDER';
export const ACTION_MARK_DONE = 'DONE';
export const ACTION_SNOOZE_1H = 'SNOOZE_1H';
export const BACKUP_ALARM_PREFIX = 'rz_backup_';

function mapImportance(level: string): Notifications.AndroidImportance {
  if (level === 'HIGH') return Notifications.AndroidImportance.HIGH;
  if (level === 'LOW') return Notifications.AndroidImportance.LOW;
  return Notifications.AndroidImportance.DEFAULT;
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Promise.all(
    ANDROID_NOTIFICATION_CHANNELS.map((ch) =>
      Notifications.setNotificationChannelAsync(ch.id, {
        name: ch.name,
        importance: mapImportance(ch.importance),
        vibrationPattern: [0, 220, 120, 220],
        lightColor: '#F26B21',
      })
    )
  );
}

export async function configureNotificationPresentation(): Promise<void> {
  if (typeof Notifications.setNotificationHandler === 'function') {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }

  if (typeof Notifications.setNotificationCategoryAsync === 'function') {
    await Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY_ID, [
      {
        identifier: ACTION_MARK_DONE,
        buttonTitle: 'Mark Done',
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACTION_SNOOZE_1H,
        buttonTitle: 'Snooze 1h',
        options: { opensAppToForeground: false },
      },
    ]).catch(() => {});
  }
}

export async function registerForAndroidPushToken(): Promise<{
  granted: boolean;
  pushToken: string | null;
  error?: string;
}> {
  await ensureAndroidNotificationChannels();

  try {
    const existingPerm = await Notifications.getPermissionsAsync();
    let finalStatus = existingPerm.status;
    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return {
        granted: false,
        pushToken: null,
        error: 'Notification permission not granted.',
      };
    }

    const extraProjectId = (
      Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined
    )?.eas?.projectId;
    const easConfigProjectId = (
      Constants as { easConfig?: { projectId?: string } }
    ).easConfig?.projectId;
    const projectId = extraProjectId || easConfigProjectId;

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const pushToken = tokenRes.data;
    const deviceName = Device.modelName || Device.deviceName || 'Room Zero Android';
    const appVersion = Constants.expoConfig?.version || '1.0.0';

    await registerDeviceToken({
      pushToken,
      deviceName,
      appVersion,
    });
    useAuthStore.getState().setPushToken(pushToken);

    return { granted: true, pushToken };
  } catch (err) {
    return {
      granted: true,
      pushToken: null,
      error: err instanceof Error ? err.message : 'Unable to register Android push token.',
    };
  }
}

function parseHHMMToMinutes(hhmm?: string): number | null {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isWithinQuietHours(
  hhmm: string,
  quietStart: string,
  quietEnd: string
): boolean {
  const target = parseHHMMToMinutes(hhmm);
  const start = parseHHMMToMinutes(quietStart);
  const end = parseHHMMToMinutes(quietEnd);
  if (target === null || start === null || end === null || start === end) {
    return false;
  }
  if (start < end) {
    return target >= start && target < end;
  }
  return target >= start || target < end;
}

export function computePortoNovoTriggerDate(dateKey: string, hhmm: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) return null;
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hh = match[1].padStart(2, '0');
  const mm = match[2].padStart(2, '0');
  const d = new Date(`${dateKey}T${hh}:${mm}:00+01:00`);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function getPortoNovoHHMM(date: Date): string {
  // Africa/Porto-Novo is fixed UTC+1 with no DST
  const shifted = new Date(date.getTime() + 60 * 60 * 1000);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export async function syncLocalBackupAlarms(
  schedule: NotificationScheduleResponse,
  now = new Date()
): Promise<{ scheduled: number; skippedQuiet: number }> {
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    existing
      .filter((item) => String(item.identifier || '').startsWith(BACKUP_ALARM_PREFIX))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier))
  );

  const minTriggerMs = now.getTime() + 30_000;
  const horizonMs = now.getTime() + 48 * 3600 * 1000;
  let scheduled = 0;
  let skippedQuiet = 0;

  for (const rem of schedule.calendarReminders || []) {
    const triggerDate = new Date(rem.triggerAt);
    const ms = triggerDate.getTime();
    if (Number.isNaN(ms) || ms <= minTriggerMs || ms > horizonMs) continue;

    const localHHMM = getPortoNovoHHMM(triggerDate);
    if (
      isWithinQuietHours(
        localHHMM,
        schedule.quietHours?.start || '22:00',
        schedule.quietHours?.end || '06:30'
      )
    ) {
      skippedQuiet += 1;
      continue;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: `${BACKUP_ALARM_PREFIX}cal_${rem.id}`,
      content: {
        title: rem.title || 'Calendar Reminder',
        body: 'Open Room Zero to view this calendar reminder.',
        categoryIdentifier: REMINDER_CATEGORY_ID,
        data: {
          deepLinkPath: rem.deepLinkPath || '/calendar',
          typeKey: 'calendar',
          backupAlarm: true,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId: rem.channelId || 'calendar',
      },
    });
    scheduled += 1;
  }

  for (const slot of schedule.dailySlots || []) {
    const mode = schedule.perTypeChannel?.[slot.typeKey] || 'both';
    if (mode === 'telegram') continue;

    if (
      isWithinQuietHours(
        slot.localTimeHHMM,
        schedule.quietHours?.start || '22:00',
        schedule.quietHours?.end || '06:30'
      )
    ) {
      skippedQuiet += 1;
      continue;
    }

    const triggerDate = computePortoNovoTriggerDate(slot.dateKey, slot.localTimeHHMM);
    if (!triggerDate) continue;
    const ms = triggerDate.getTime();
    if (ms <= minTriggerMs || ms > horizonMs) continue;

    await Notifications.scheduleNotificationAsync({
      identifier: `${BACKUP_ALARM_PREFIX}${slot.id}`,
      content: {
        title: slot.title,
        body: 'Scheduled Room Zero check in.',
        categoryIdentifier: REMINDER_CATEGORY_ID,
        data: {
          deepLinkPath: slot.deepLinkPath || '/',
          typeKey: slot.typeKey,
          backupAlarm: true,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId: slot.channelId || 'reminders',
      },
    });
    scheduled += 1;
  }

  return { scheduled, skippedQuiet };
}

function mapTypeKeyToHabit(typeKey?: unknown): ChecklistItemKey | null {
  const key = String(typeKey || '').trim();
  if (key === 'training') return 'bodyweight';
  if (key === 'chess') return 'chess';
  if (key === 'languages') return 'biology';
  return null;
}

export async function handleNotificationResponse(
  response: Notifications.NotificationResponse,
  deps: {
    navigate: (path: string) => void;
    markHabitDone?: (item: ChecklistItemKey) => Promise<unknown>;
  }
): Promise<{ action: 'done' | 'snoozed' | 'navigate'; navigatedTo?: string }> {
  const content = response.notification?.request?.content;
  const data = ((content?.data || {}) as Record<string, unknown>);
  const actionId = response.actionIdentifier;

  if (actionId === ACTION_SNOOZE_1H) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: content?.title || 'Room Zero Reminder',
        body: content?.body || 'Snoozed reminder check in.',
        categoryIdentifier: REMINDER_CATEGORY_ID,
        data,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 3600,
        repeats: false,
      },
    });
    return { action: 'snoozed' };
  }

  if (actionId === ACTION_MARK_DONE) {
    const habit = mapTypeKeyToHabit(data.typeKey);
    if (habit && deps.markHabitDone) {
      await deps.markHabitDone(habit);
      return { action: 'done' };
    }
  }

  const target = normalizeDeepLinkPath(
    typeof data.deepLinkPath === 'string' ? data.deepLinkPath : '/'
  );
  deps.navigate(target);
  return { action: 'navigate', navigatedTo: target };
}

export function normalizeDeepLinkPath(rawPath?: string): string {
  const path = String(rawPath || '/').trim();
  if (path.startsWith('/bodyweight/cardio') || path.startsWith('/cardio')) return '/cardio';
  if (path.startsWith('/bodyweight')) return '/(tabs)/training';
  if (path.startsWith('/treasury')) return '/(tabs)/treasury';
  if (path.startsWith('/languages')) return '/languages';
  if (path.startsWith('/cs')) return '/cs';
  if (path.startsWith('/chess')) return '/chess';
  if (path.startsWith('/calendar')) return '/calendar';
  if (path.startsWith('/reading')) return '/reading';
  if (path.startsWith('/drills')) return '/drills';
  if (path.startsWith('/conquest')) return '/conquest';
  if (path.startsWith('/scent')) return '/scent';
  if (path.startsWith('/settings/notifications') || path.startsWith('/notifications')) {
    return '/settings/notifications';
  }
  return '/(tabs)';
}
