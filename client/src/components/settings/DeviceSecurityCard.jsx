import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  BellRing,
  Smartphone,
  LogOut,
  BatteryCharging,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import { isNative, notifications } from '../../platform';

const NOTIF_CHANNEL_DEFAULTS = {
  training: 'both',
  calendar: 'both',
  prayer: 'both',
  birthdays: 'both',
  motivation: 'telegram',
  chess: 'telegram',
};

function detectDeviceBrand() {
  if (typeof navigator === 'undefined') return 'Generic Android';
  const ua = navigator.userAgent || '';
  if (/xiaomi|redmi|poco/i.test(ua)) return 'Xiaomi / Redmi / POCO (MIUI / HyperOS)';
  if (/tecno|infinix|itel/i.test(ua)) return 'Transsion (Tecno / Infinix / itel HiOS / XOS)';
  if (/samsung|sm-/i.test(ua)) return 'Samsung (One UI)';
  if (/oppo|realme|oneplus/i.test(ua)) return 'OPPO / realme / OnePlus (ColorOS / OxygenOS)';
  if (/vivo/i.test(ua)) return 'vivo (Funtouch / OriginOS)';
  return 'Android Device';
}

export default function DeviceSecurityCard({ showSection = 'all' }) {
  const { logout, logoutAllDevices } = useAuth();
  const toast = useToast();

  const [appUnlockGate, setAppUnlockGate] = useState(() => {
    try {
      return localStorage.getItem('rz_app_unlock_gate') === 'true';
    } catch {
      return false;
    }
  });

  const [treasuryBioLock, setTreasuryBioLock] = useState(() => {
    try {
      return localStorage.getItem('rz_treasury_bio_lock') !== 'false';
    } catch {
      return true;
    }
  });

  const [themeChoice, setThemeChoice] = useState(() => {
    try {
      return localStorage.getItem('rz_theme_pref') || localStorage.getItem('theme') || 'dark';
    } catch {
      return 'dark';
    }
  });

  const [channels, setChannels] = useState(() => {
    try {
      const raw = localStorage.getItem('rz_notif_channels_v1');
      if (raw) return { ...NOTIF_CHANNEL_DEFAULTS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return NOTIF_CHANNEL_DEFAULTS;
  });

  const [loggingOutAll, setLoggingOutAll] = useState(false);
  const [testingNotif, setTestingNotif] = useState(false);
  const brandLabel = useMemo(() => detectDeviceBrand(), []);

  const toggleAppUnlock = () => {
    setAppUnlockGate((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rz_app_unlock_gate', next ? 'true' : 'false');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleTreasuryBio = () => {
    setTreasuryBioLock((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rz_treasury_bio_lock', next ? 'true' : 'false');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const applyThemeChoice = (choice) => {
    setThemeChoice(choice);
    const resolved =
      choice === 'system'
        ? typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : choice;
    try {
      localStorage.setItem('rz_theme_pref', choice);
      localStorage.setItem('theme', resolved);
    } catch {
      // ignore
    }
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', resolved === 'dark');
    }
  };

  const updateChannel = (key, mode) => {
    setChannels((prev) => {
      const next = { ...prev, [key]: mode };
      try {
        localStorage.setItem('rz_notif_channels_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleTestNotification = async () => {
    setTestingNotif(true);
    try {
      await notifications.requestPermissions();
      const res = await notifications.scheduleLocal({
        id: 9001,
        title: 'Room Zero Reminder Test',
        body: 'Server Telegram and local device alerts are configured.',
        channelId: 'reminders',
        extra: { route: '/calendar' },
      });
      toast.success(
        res?.scheduled
          ? 'Local test notification triggered.'
          : isNative()
          ? 'Enable notifications in Android Settings to preview banner alerts.'
          : 'Browser notification permission not active; native device push works inside Android shell.'
      );
    } catch {
      toast.error('Could not trigger test notification.');
    } finally {
      setTestingNotif(false);
    }
  };

  const handleSignOutThisDevice = async () => {
    await logout();
  };

  const handleSignOutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await logoutAllDevices();
    } finally {
      setLoggingOutAll(false);
    }
  };

  const showSecurity = showSection === 'all' || showSection === 'security';
  const showChannels = showSection === 'all' || showSection === 'telegram';
  const showAccount = showSection === 'all' || showSection === 'account';

  return (
    <div className="space-y-6">
      {showSecurity && (
        <div
          data-testid="settings-device-security-card"
          className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
        >
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                Device Lock, Theme &amp; Reliability Guide
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Native biometric locks and Android battery survival guidance for reliable scheduled alerts.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="settings-app-unlock-toggle"
              onClick={toggleAppUnlock}
              className="min-h-[48px] flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left cursor-pointer"
            >
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  App Unlock Gate (Native)
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  Require biometrics or device PIN when returning from background
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-lg text-xs font-semibold shrink-0 ${
                  appUnlockGate
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {appUnlockGate ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              data-testid="settings-treasury-bio-toggle"
              onClick={toggleTreasuryBio}
              className="min-h-[48px] flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left cursor-pointer"
            >
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Treasury Biometric Lock
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  Lock private balances on open when running in the Android shell
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-lg text-xs font-semibold shrink-0 ${
                  treasuryBioLock
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {treasuryBioLock ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {/* 3-way Theme Selector */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">Appearance</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'system', label: 'System', icon: Monitor },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = themeChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`settings-theme-${opt.id}`}
                    onClick={() => applyThemeChoice(opt.id)}
                    className={`min-h-[48px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* OEM Battery & Reliability Guide */}
          <div
            data-testid="settings-battery-guide"
            className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 text-xs"
          >
            <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
              <BatteryCharging className="w-4 h-4 text-[var(--warning)] shrink-0" />
              <span>Make Reminders Reliable ({brandLabel})</span>
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Telegram reminders and FCM push alerts come from your server, so they still arrive when the app is closed. To keep local alarms and Cardio GPS running reliably:
            </p>
            <ul className="list-disc list-inside space-y-1 text-[var(--text-muted)] leading-relaxed">
              <li>Android Settings &gt; Apps &gt; Room Zero &gt; Battery &gt; select Unrestricted.</li>
              <li>On Tecno / Infinix (Phone Master) or Xiaomi (Security): enable Auto-start for Room Zero and lock it in Recents during outdoor runs.</li>
              <li>Ensure Notifications and Alarms &amp; reminders permissions remain allowed.</li>
            </ul>
          </div>
        </div>
      )}

      {showChannels && (
        <div
          data-testid="settings-push-channels-card"
          className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <BellRing className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                  Notification Channels &amp; Push Alerts
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Quiet hours 22:45 to 06:15 stay enforced on the server.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="settings-test-notification-btn"
              disabled={testingNotif}
              onClick={handleTestNotification}
              className="min-h-[48px] px-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)] cursor-pointer"
            >
              {testingNotif ? 'Sending...' : 'Send test notification'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {[
              { key: 'training', label: 'Training & Workouts' },
              { key: 'calendar', label: 'Calendar Events' },
              { key: 'prayer', label: 'Prayer & Rosary' },
              { key: 'birthdays', label: 'Birthdays' },
              { key: 'motivation', label: 'Motivation & Coaching' },
              { key: 'chess', label: 'Chess Reminders' },
            ].map((item) => (
              <div
                key={item.key}
                className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2"
              >
                <div className="font-semibold text-[var(--text-primary)]">{item.label}</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {['telegram', 'push', 'both'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateChannel(item.key, mode)}
                      className={`min-h-[44px] px-2 rounded-lg border text-xs font-semibold capitalize cursor-pointer ${
                        channels[item.key] === mode
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showAccount && (
        <div
          data-testid="settings-account-sessions-card"
          className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
        >
          <div className="flex items-start gap-2.5">
            <Smartphone className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                Account Sessions
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Sign out cleanly on this device or revoke all refresh tokens across every browser and phone.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="settings-signout-device-btn"
              onClick={handleSignOutThisDevice}
              className="min-h-[48px] px-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out This Device</span>
            </button>
            <button
              type="button"
              data-testid="settings-logout-all-btn"
              disabled={loggingOutAll}
              onClick={handleSignOutAllDevices}
              className="min-h-[48px] px-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-xs font-semibold text-[var(--danger)] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              <span>{loggingOutAll ? 'Revoking...' : 'Log Out All Devices'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
