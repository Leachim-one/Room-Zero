import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { ANDROID_NOTIFICATION_CHANNELS } from '@room-zero/shared';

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

export function normalizeDeepLinkPath(rawPath?: string): string {
  const path = String(rawPath || '/').trim();
  if (path.startsWith('/bodyweight')) return '/(tabs)/training';
  if (path.startsWith('/treasury')) return '/(tabs)/treasury';
  if (path.startsWith('/settings/notifications') || path.startsWith('/notifications')) {
    return '/settings/notifications';
  }
  if (path.startsWith('/calendar') || path.startsWith('/languages') || path.startsWith('/cs') || path.startsWith('/chess')) {
    return '/(tabs)/more';
  }
  return '/(tabs)';
}
