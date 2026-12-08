import type { NotificationChannelMode, PushTypeKey } from '@room-zero/shared';
import { apiRequest } from './auth.api';

export interface NotificationPreferences {
  mobilePushEnabled: boolean;
  perTypeChannel: Record<PushTypeKey, NotificationChannelMode>;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface RegisteredDevice {
  id: string;
  platform: 'android' | 'ios';
  provider: 'expo' | 'fcm';
  deviceName: string;
  appVersion: string;
  status: 'active' | 'invalid';
  invalidReason?: string;
  lastSeenAt?: string;
}

export function registerDeviceToken(payload: {
  pushToken: string;
  deviceName?: string;
  appVersion?: string;
}) {
  return apiRequest('/devices', {
    method: 'POST',
    body: {
      platform: 'android',
      provider: 'expo',
      ...payload,
    },
  });
}

export function listRegisteredDevices() {
  return apiRequest<{ devices: RegisteredDevice[] }>('/devices');
}

export function getNotificationPreferences() {
  return apiRequest<NotificationPreferences>('/devices/preferences');
}

export function updateNotificationPreferences(payload: Partial<NotificationPreferences>) {
  return apiRequest<NotificationPreferences>('/devices/preferences', {
    method: 'PUT',
    body: payload,
  });
}

export function sendTestPush(typeKey: PushTypeKey = 'training') {
  return apiRequest('/devices/test-push', {
    method: 'POST',
    body: { typeKey },
  });
}
