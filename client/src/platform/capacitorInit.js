import { getCapacitor, isNative } from './bridge.js';

const CHANNELS = [
  { id: 'training', name: 'Training & Workouts', importance: 4, sound: 'default', vibration: true },
  { id: 'calendar', name: 'Calendar & Events', importance: 4, sound: 'default', vibration: true },
  { id: 'prayer', name: 'Prayer & Rosary', importance: 3, sound: 'default', vibration: true },
  { id: 'reminders', name: 'Reminders & Timers', importance: 4, sound: 'default', vibration: true },
  { id: 'motivation', name: 'Motivation & Coaching', importance: 3, sound: 'default', vibration: true },
];

function ensurePluginRegistered(name, modExport) {
  const cap = getCapacitor();
  if (!cap || !modExport) return;
  if (!cap.Plugins) cap.Plugins = {};
  if (!cap.Plugins[name]) {
    cap.Plugins[name] = modExport;
  }
}

export async function initCapacitorRuntime() {
  if (!isNative() || typeof window === 'undefined') return;
  try {
    const [
      coreMod,
      appMod,
      hapticsMod,
      kbMod,
      netMod,
      prefsMod,
      statusMod,
      localMod,
      pushMod,
      geoMod,
      keepAwakeMod,
      privacyMod,
      pickerMod,
      bioMod,
    ] = await Promise.allSettled([
      import('@capacitor/core'),
      import('@capacitor/app'),
      import('@capacitor/haptics'),
      import('@capacitor/keyboard'),
      import('@capacitor/network'),
      import('@capacitor/preferences'),
      import('@capacitor/status-bar'),
      import('@capacitor/local-notifications'),
      import('@capacitor/push-notifications'),
      import('@capacitor/geolocation'),
      import('@capacitor-community/keep-awake'),
      import('@capacitor-community/privacy-screen'),
      import('@capawesome/capacitor-file-picker'),
      import('@capgo/capacitor-native-biometric'),
    ]);

    if (appMod.status === 'fulfilled') ensurePluginRegistered('App', appMod.value.App);
    if (hapticsMod.status === 'fulfilled') ensurePluginRegistered('Haptics', hapticsMod.value.Haptics);
    if (kbMod.status === 'fulfilled') ensurePluginRegistered('Keyboard', kbMod.value.Keyboard);
    if (netMod.status === 'fulfilled') ensurePluginRegistered('Network', netMod.value.Network);
    if (prefsMod.status === 'fulfilled') ensurePluginRegistered('Preferences', prefsMod.value.Preferences);
    if (localMod.status === 'fulfilled') ensurePluginRegistered('LocalNotifications', localMod.value.LocalNotifications);
    if (pushMod.status === 'fulfilled') ensurePluginRegistered('PushNotifications', pushMod.value.PushNotifications);
    if (geoMod.status === 'fulfilled') ensurePluginRegistered('Geolocation', geoMod.value.Geolocation);
    if (coreMod.status === 'fulfilled' && typeof coreMod.value.registerPlugin === 'function') {
      ensurePluginRegistered('BackgroundGeolocation', coreMod.value.registerPlugin('BackgroundGeolocation'));
    }
    if (keepAwakeMod.status === 'fulfilled') ensurePluginRegistered('KeepAwake', keepAwakeMod.value.KeepAwake);
    if (privacyMod.status === 'fulfilled') ensurePluginRegistered('PrivacyScreen', privacyMod.value.PrivacyScreen);
    if (pickerMod.status === 'fulfilled') ensurePluginRegistered('FilePicker', pickerMod.value.FilePicker);
    if (bioMod.status === 'fulfilled') ensurePluginRegistered('NativeBiometric', bioMod.value.NativeBiometric);

    if (localMod.status === 'fulfilled' && localMod.value.LocalNotifications?.createChannel) {
      for (const ch of CHANNELS) {
        await localMod.value.LocalNotifications.createChannel(ch).catch(() => {});
      }
    }

    if (statusMod.status === 'fulfilled' && statusMod.value.StatusBar) {
      const { StatusBar, Style } = statusMod.value;
      const syncStatusBar = () => {
        const isDark = document.documentElement.classList.contains('dark');
        StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => {});
        StatusBar.setBackgroundColor({ color: isDark ? '#0c0c0e' : '#faf9f5' }).catch(() => {});
      };
      syncStatusBar();
      const observer = new MutationObserver(syncStatusBar);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
  } catch {
    // Non-fatal in web fallback environments
  }
}
