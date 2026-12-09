import { getPlugin, isNative } from './bridge.js';

export const notifications = {
  async requestPermissions() {
    if (isNative()) {
      const push = getPlugin('PushNotifications');
      if (push && typeof push.requestPermissions === 'function') {
        const res = await push.requestPermissions();
        return { granted: res?.receive === 'granted' };
      }
      const local = getPlugin('LocalNotifications');
      if (local && typeof local.requestPermissions === 'function') {
        const res = await local.requestPermissions();
        return { granted: res?.display === 'granted' };
      }
    }
    if (typeof Notification !== 'undefined' && Notification.requestPermission) {
      const status = await Notification.requestPermission();
      return { granted: status === 'granted' };
    }
    return { granted: false };
  },

  async scheduleLocal({ id, title, body, at, channelId = 'reminders', extra = {} }) {
    if (isNative()) {
      const local = getPlugin('LocalNotifications');
      if (local && typeof local.schedule === 'function') {
        await local.schedule({
          notifications: [
            {
              id: Number(id) || Math.floor(Date.now() % 1000000),
              title,
              body,
              channelId,
              extra,
              schedule: at ? { at: new Date(at), allowWhileIdle: true } : undefined,
            },
          ],
        });
        return { scheduled: true };
      }
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body });
      return { scheduled: true };
    }
    return { scheduled: false };
  },

  async cancelLocal(ids = []) {
    if (isNative()) {
      const local = getPlugin('LocalNotifications');
      if (local && typeof local.cancel === 'function') {
        await local.cancel({
          notifications: ids.map((id) => ({ id: Number(id) })),
        });
      }
    }
  },

  async registerPush(onToken) {
    if (isNative()) {
      const push = getPlugin('PushNotifications');
      if (push && typeof push.register === 'function') {
        const sub = push.addListener?.('registration', (token) => onToken?.(token?.value));
        await push.register();
        return () => sub?.remove?.();
      }
    }
    return () => {};
  },

  addActionListener(callback) {
    if (isNative()) {
      const local = getPlugin('LocalNotifications');
      const push = getPlugin('PushNotifications');
      const subs = [];
      if (local?.addListener) {
        subs.push(local.addListener('localNotificationActionPerformed', callback));
      }
      if (push?.addListener) {
        subs.push(push.addListener('pushNotificationActionPerformed', callback));
      }
      return () => {
        subs.forEach((s) => s?.remove?.());
      };
    }
    return () => {};
  },
};
