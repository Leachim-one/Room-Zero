import React, { useEffect, useState } from 'react';
import {
  X,
  Bell,
  Clock,
  ShieldCheck,
  Send,
  Volume2,
  Smartphone,
  HelpCircle,
  PauseCircle,
  Sparkles,
  ExternalLink,
  Search,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { useNow } from '../../context/NowContext';
import { formatLocalTimeShort } from '../../utils/liveClock';
import { playTimerAlarmChime } from '../../utils/csTimerAlarm';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const TIMEZONES = [
  'Africa/Lagos',
  'UTC',
  'Europe/London',
  'America/New_York',
  'Asia/Dubai',
];

const DEFAULT_TOGGLES = {
  daily_plan: true,
  stage_overdue: true,
  revision_due: true,
  timer_checkin: true,
  streak_support: true,
};

const NUDGE_TYPE_META = [
  { key: 'daily_plan', label: 'Daily study plan blocks' },
  { key: 'stage_overdue', label: 'Overdue stage pace check-ins' },
  { key: 'revision_due', label: 'Pending revision queue alerts' },
  { key: 'timer_checkin', label: 'Long or paused timer check-ins' },
  { key: 'streak_support', label: 'Gentle consistency / streak support' },
];

export default function CsPreferencesSheet({
  isOpen,
  onClose,
  voicePreference = 'mentor',
  timezone = 'Africa/Lagos',
  notificationSettings = null,
  setupGuide = null,
  webPushStatus = null,
  diagnosticSummary = null,
  onOpenDiagnostic,
  onNudgeTriggered = null,
  onSaved,
}) {
  const toast = useToast();
  const { epochMs: nowMs, getNowMs } = useNow(isOpen ? 15000 : 60000);
  const [voice, setVoice] = useState(voicePreference || 'mentor');
  const [tz, setTz] = useState(timezone || 'Africa/Lagos');
  const [sleepStart, setSleepStart] = useState('22:00');
  const [sleepEnd, setSleepEnd] = useState('06:30');
  const [dailyCap, setDailyCap] = useState(3);
  const [reminderSlot1, setReminderSlot1] = useState('08:30');
  const [reminderSlot2, setReminderSlot2] = useState('19:00');
  const [mutedUntil, setMutedUntil] = useState(null);
  const [perTypeToggles, setPerTypeToggles] = useState(DEFAULT_TOGGLES);
  const [webPushEnabled, setWebPushEnabled] = useState(false);
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailAddress, setEmailAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [muting, setMuting] = useState(false);
  const [triggeringPreview, setTriggeringPreview] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState(null);
  const [loadingTelegramStatus, setLoadingTelegramStatus] = useState(false);
  const [detectingChatId, setDetectingChatId] = useState(false);
  const [sendingTelegramTest, setSendingTelegramTest] = useState(false);
  const [telegramTestResult, setTelegramTestResult] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setVoice(voicePreference || 'mentor');
    setTz(notificationSettings?.timezone || timezone || 'Africa/Lagos');
    setSleepStart(notificationSettings?.schedule?.quietHoursStart || '22:00');
    setSleepEnd(notificationSettings?.schedule?.quietHoursEnd || '06:30');
    setDailyCap(notificationSettings?.schedule?.dailyCap ?? 3);
    const times = notificationSettings?.schedule?.dailyReminderTimes || ['08:30', '19:00'];
    setReminderSlot1(times[0] || '08:30');
    setReminderSlot2(times[1] || '19:00');
    setMutedUntil(notificationSettings?.schedule?.mutedUntil || null);
    setPerTypeToggles({
      ...DEFAULT_TOGGLES,
      ...(notificationSettings?.schedule?.perTypeToggles || {}),
    });
    setWebPushEnabled(Boolean(notificationSettings?.channels?.webPush?.enabled));
    setTelegramEnabled(Boolean(notificationSettings?.channels?.telegram?.enabled));
    setTelegramChatId(notificationSettings?.channels?.telegram?.chatId || '');
    setEmailEnabled(Boolean(notificationSettings?.channels?.email?.enabled));
    setEmailAddress(notificationSettings?.channels?.email?.address || '');
    setTelegramTestResult(null);

    let active = true;
    setLoadingTelegramStatus(true);
    api
      .get('/telegram/status')
      .then((res) => {
        if (!active) return;
        const st = res.data?.data || null;
        setTelegramStatus(st);
        if (st?.chatId && !notificationSettings?.channels?.telegram?.chatId) {
          setTelegramChatId(st.chatId);
        }
      })
      .catch(() => {
        if (active) setTelegramStatus(null);
      })
      .finally(() => {
        if (active) setLoadingTelegramStatus(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, voicePreference, timezone, notificationSettings]);

  const handleFindTelegramChatId = async () => {
    try {
      setDetectingChatId(true);
      setTelegramTestResult(null);
      const res = await api.post('/telegram/detect-chat-id', {});
      const data = res.data?.data || {};
      if (data.ok && data.chatId) {
        setTelegramChatId(String(data.chatId));
        setTelegramEnabled(true);
        setTelegramTestResult({
          ok: true,
          code: 'found',
          message: `${data.message} Click "Send test message" or "Save Preferences" to confirm.`,
        });
      } else {
        setTelegramTestResult({
          ok: false,
          code: data.code || 'no_updates',
          message: data.message || 'Open your bot in Telegram, press Start, and try again.',
        });
      }
    } catch (err) {
      setTelegramTestResult({
        ok: false,
        code: 'error',
        message: err.message || 'Could not detect Telegram Chat ID.',
      });
    } finally {
      setDetectingChatId(false);
    }
  };

  const handleSendTelegramTest = async () => {
    const cleanId = telegramChatId.trim();
    if (!cleanId) {
      setTelegramTestResult({
        ok: false,
        code: 'invalid_chat_id',
        message: 'Enter your numeric Telegram Chat ID or click "Find my Chat ID" first.',
      });
      return;
    }
    try {
      setSendingTelegramTest(true);
      setTelegramTestResult(null);
      const res = await api.post('/telegram/test', {
        chatId: cleanId,
        enableChannel: true,
      });
      const data = res.data?.data || {};
      if (data.status) setTelegramStatus(data.status);
      if (data.ok) {
        setTelegramEnabled(true);
        setTelegramTestResult({
          ok: true,
          code: data.code || 'sent',
          message: data.message || 'Sent to Telegram!',
        });
        toast.success('Test message sent to Telegram');
      } else {
        setTelegramTestResult({
          ok: false,
          code: data.code || 'failed',
          message: data.message || 'Telegram test delivery failed.',
        });
      }
    } catch (err) {
      setTelegramTestResult({
        ok: false,
        code: 'error',
        message: err.message || 'Telegram test delivery failed.',
      });
    } finally {
      setSendingTelegramTest(false);
    }
  };

  if (!isOpen) return null;

  const isCurrentlyMuted = Boolean(
    mutedUntil && new Date(mutedUntil).getTime() > nowMs
  );

  const handleMuteAction = async (hours = 0) => {
    try {
      setMuting(true);
      const nextMutedUntil =
        hours > 0 ? new Date(getNowMs() + hours * 3600000).toISOString() : null;
      const res = await api.patch('/cs-mentor/preferences', {
        mutedUntil: nextMutedUntil,
      });
      setMutedUntil(nextMutedUntil);
      onSaved?.(res.data?.data);
      toast.success(
        hours > 0
          ? `Proactive nudges muted for ${hours} hours`
          : 'Proactive nudges resumed'
      );
    } catch (err) {
      toast.error(err.message || 'Could not update mute state');
    } finally {
      setMuting(false);
    }
  };

  const handlePreviewNudge = async () => {
    try {
      setTriggeringPreview(true);
      const res = await api.post('/cs-mentor/nudges/trigger', {
        nudgeType: 'daily_plan',
        bypassSleepingHours: true,
        bypassCap: true,
        bypassMute: true,
        bypassTypeToggle: true,
      });
      const data = res.data?.data;
      if (data?.delivered) {
        onNudgeTriggered?.(data);
        toast.success('Preview mentor nudge delivered to your chat');
        onClose?.();
      } else {
        toast.info(data?.reason || 'Nudge suppressed by delivery gate');
      }
    } catch (err) {
      toast.error(err.message || 'Could not deliver preview nudge');
    } finally {
      setTriggeringPreview(false);
    }
  };

  const handleEnablePush = async () => {
    try {
      setEnablingPush(true);
      if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        toast.info('This browser does not support Web Push notifications.');
        return;
      }
      const permission = await window.Notification.requestPermission();
      if (permission !== 'granted') {
        toast.info('Notification permission was not granted.');
        return;
      }
      const vapidKey = setupGuide?.envStatus?.webPush?.publicKey;
      if (!vapidKey) {
        setWebPushEnabled(true);
        toast.success('Browser notifications enabled locally (VAPID key not set on server yet).');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
      await api.post('/cs-mentor/notifications/subscribe', {
        subscription: sub.toJSON(),
        deviceLabel: navigator.userAgent.slice(0, 60),
      });
      setWebPushEnabled(true);
      toast.success('Phone / browser push notifications connected!');
    } catch (err) {
      toast.error(err.message || 'Could not enable push');
    } finally {
      setEnablingPush(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await api.patch('/cs-mentor/preferences', {
        voicePreference: voice,
        timezone: tz,
        sleepingHoursStart: sleepStart,
        sleepingHoursEnd: sleepEnd,
        dailyCap: Number(dailyCap) || 3,
        dailyReminderTimes: [reminderSlot1, reminderSlot2]
          .map((t) => String(t || '').trim())
          .filter(Boolean),
        mutedUntil,
        perTypeToggles,
        channels: {
          inApp: { enabled: true },
          webPush: { enabled: webPushEnabled },
          telegram: { enabled: telegramEnabled, chatId: telegramChatId.trim() },
          email: { enabled: emailEnabled, address: emailAddress.trim() },
        },
      });
      toast.success('Mentor preferences saved');
      onSaved?.(res.data?.data);
      onClose?.();
    } catch (err) {
      toast.error(err.message || 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Mentor preferences"
      data-testid="cs-prefs-sheet"
    >
      <div className="w-full max-w-md h-full bg-[var(--bg-surface)] border-l border-[var(--border-default)] flex flex-col overflow-hidden shadow-[var(--shadow-lg)]">
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Mentor Preferences
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Voice, Sleeping Hours & Phone Reminders
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-6 text-sm">
          {/* Coaching Voice */}
          <section className="space-y-2.5">
            <h3 className="font-display text-xs font-semibold text-[var(--text-secondary)]">
              Coaching Voice
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="voice-option-mentor"
                onClick={() => setVoice('mentor')}
                className={`text-left min-h-[56px] p-3.5 rounded-[12px] border transition-colors ${
                  voice === 'mentor'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="font-semibold text-sm text-[var(--text-primary)]">Mentor (Default)</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                  Sharp, warm friend who explains concepts patiently.
                </div>
              </button>
              <button
                type="button"
                data-testid="voice-option-drill"
                onClick={() => setVoice('drill_instructor')}
                className={`text-left min-h-[56px] p-3.5 rounded-[12px] border transition-colors ${
                  voice === 'drill_instructor'
                    ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="font-semibold text-sm text-[var(--text-primary)]">Drill Instructor</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                  Direct, no-fluff sprints (softens automatically if overwhelmed).
                </div>
              </button>
            </div>
          </section>

          {/* Clock & Sleeping Hours */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 font-display text-xs font-semibold text-[var(--text-secondary)]">
              <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Timezone & Sleeping Hours</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Your Timezone
              </label>
              <select
                value={tz}
                onChange={(e) => setTz(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              >
                {TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>{zone}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Sleeping Hours Start
                </label>
                <input
                  type="time"
                  data-testid="sleeping-hours-start"
                  value={sleepStart}
                  onChange={(e) => setSleepStart(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Wake Up Time
                </label>
                <input
                  type="time"
                  data-testid="sleeping-hours-end"
                  value={sleepEnd}
                  onChange={(e) => setSleepEnd(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Your mentor stays silent during Sleeping Hours ({sleepStart} to {sleepEnd}) so your rest is protected.
            </p>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Max proactive nudges per day
              </label>
              <input
                type="number"
                data-testid="nudge-daily-cap"
                min={1}
                max={10}
                value={dailyCap}
                onChange={(e) => setDailyCap(e.target.value)}
                className="w-28 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Reminder Slot 1
                </label>
                <input
                  type="time"
                  data-testid="nudge-reminder-time-1"
                  value={reminderSlot1}
                  onChange={(e) => setReminderSlot1(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Reminder Slot 2
                </label>
                <input
                  type="time"
                  data-testid="nudge-reminder-time-2"
                  value={reminderSlot2}
                  onChange={(e) => setReminderSlot2(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            {/* Mute & Quick Pause */}
            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  <PauseCircle className="w-4 h-4 text-[var(--warning)] shrink-0" />
                  <span>Quick Mute & Pause</span>
                </span>
                {isCurrentlyMuted && (
                  <span
                    data-testid="nudge-mute-status"
                    className="px-2.5 py-0.5 rounded-[6px] text-xs font-semibold bg-[var(--warning-soft)] text-[var(--warning)]"
                  >
                    Muted until {formatLocalTimeShort(mutedUntil, { timezone: tz })}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={muting}
                  data-testid="nudge-mute-4h"
                  onClick={() => handleMuteAction(4)}
                  className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                >
                  Mute 4h
                </button>
                <button
                  type="button"
                  disabled={muting}
                  data-testid="nudge-mute-24h"
                  onClick={() => handleMuteAction(24)}
                  className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                >
                  Mute 24h
                </button>
                {isCurrentlyMuted && (
                  <button
                    type="button"
                    disabled={muting}
                    data-testid="nudge-unmute"
                    onClick={() => handleMuteAction(0)}
                    className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                  >
                    Unmute Now
                  </button>
                )}
              </div>
            </div>

            {/* Per-Type Nudge Toggles */}
            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Nudge Types Enabled
              </div>
              <div className="space-y-1">
                {NUDGE_TYPE_META.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-2 min-h-[44px] text-xs sm:text-sm text-[var(--text-primary)] cursor-pointer"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      data-testid={`nudge-toggle-${key}`}
                      checked={perTypeToggles[key] !== false}
                      onChange={(e) =>
                        setPerTypeToggles((prev) => ({
                          ...prev,
                          [key]: e.target.checked,
                        }))
                      }
                      className="w-5 h-5 accent-[var(--accent)] shrink-0"
                    />
                  </label>
                ))}
              </div>
              <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-secondary)]">
                  Test how proactive nudges look in Mentor Chat:
                </span>
                <button
                  type="button"
                  disabled={triggeringPreview}
                  data-testid="cs-prefs-preview-nudge"
                  onClick={handlePreviewNudge}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs font-semibold shrink-0 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  {triggeringPreview ? 'Sending...' : 'Send Preview Nudge'}
                </button>
              </div>
            </div>
          </section>

          {/* Phone Push, Telegram, Email */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 font-display text-xs font-semibold text-[var(--text-secondary)]">
              <Smartphone className="w-4 h-4 text-[var(--success)] shrink-0" />
              <span>Phone & Message Channels</span>
            </div>

            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  Web Push (Phone & Desktop)
                </span>
                <button
                  type="button"
                  onClick={handleEnablePush}
                  disabled={enablingPush}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                >
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  {webPushEnabled ? 'Push Active' : enablingPush ? 'Connecting...' : 'Enable Push'}
                </button>
              </div>
              <p
                data-testid="cs-push-limits-note"
                className="text-xs text-[var(--text-secondary)] leading-relaxed"
              >
                Status:{' '}
                <strong className="text-[var(--text-primary)]">
                  {webPushStatus?.vapidConfigured
                    ? 'Server VAPID keys configured'
                    : 'In-app nudges active (VAPID push keys not set on server yet)'}
                </strong>
                . Production Web Push requires HTTPS, and on iPhone/iPad (iOS 16.4+) Safari you must tap{' '}
                <strong className="text-[var(--text-primary)]">Share -&gt; Add to Home Screen</strong> first to receive background push. Web/PWA apps cannot create or ring your phone&apos;s native OS alarm clock or bypass Do-Not-Disturb — keep your native morning alarm as backup alongside Telegram or Web Push nudges.
              </p>
              <button
                type="button"
                onClick={() => playTimerAlarmChime('test')}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-[8px] text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                <Volume2 className="w-4 h-4 shrink-0" /> Test In-App Timer Chime
              </button>
            </div>

            {/* Telegram */}
            <div
              data-testid="telegram-prefs-card"
              className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="telegram-enabled-checkbox"
                    checked={telegramEnabled}
                    onChange={(e) => setTelegramEnabled(e.target.checked)}
                    className="w-5 h-5 accent-[var(--accent)] shrink-0"
                  />
                  <Send className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Telegram Bot Alerts</span>
                </label>

                <span
                  data-testid="telegram-status-badge"
                  className={`px-2.5 py-0.5 rounded-[6px] text-xs font-semibold ${
                    loadingTelegramStatus
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      : !telegramStatus?.configured
                      ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                      : !telegramStatus?.tokenValid
                      ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                      : telegramStatus?.lastErrorCode &&
                        ['bot_not_started', 'chat_not_found', 'bot_blocked', 'token_invalid'].includes(
                          telegramStatus.lastErrorCode
                        )
                      ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                      : telegramStatus?.chatLinked
                      ? 'bg-[var(--success-soft)] text-[var(--success)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {loadingTelegramStatus
                    ? 'Checking...'
                    : !telegramStatus?.configured
                    ? 'Bot not configured'
                    : !telegramStatus?.tokenValid
                    ? 'Token invalid'
                    : telegramStatus?.lastErrorCode === 'bot_not_started' ||
                      telegramStatus?.lastErrorCode === 'chat_not_found'
                    ? 'Press Start first'
                    : telegramStatus?.lastErrorCode === 'bot_blocked'
                    ? 'Bot blocked'
                    : telegramStatus?.chatLinked
                    ? 'Connected'
                    : telegramChatId.trim()
                    ? 'Ready to test'
                    : 'Not linked'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                <span>
                  Open your bot in Telegram, press <strong className="text-[var(--text-primary)]">Start</strong> once, then verify delivery.
                </span>
                {telegramStatus?.botUrl && (
                  <a
                    href={telegramStatus.botUrl}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="telegram-open-bot-link"
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--accent)] font-medium hover:border-[var(--border-strong)] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    Open @{telegramStatus.botUsername}
                  </a>
                )}
              </div>

              <input
                type="text"
                data-testid="telegram-chat-id-input"
                placeholder="Telegram Chat ID (e.g. 123456789)"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] font-mono focus:outline-none focus:border-[var(--accent)]"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={detectingChatId || !telegramStatus?.configured}
                  data-testid="telegram-find-chat-id-btn"
                  onClick={handleFindTelegramChatId}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] disabled:opacity-50 text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  {detectingChatId ? 'Searching...' : 'Find my Chat ID'}
                </button>

                <button
                  type="button"
                  disabled={sendingTelegramTest || !telegramStatus?.configured}
                  data-testid="telegram-send-test-btn"
                  onClick={handleSendTelegramTest}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-xs font-semibold text-[var(--text-on-accent)] transition-colors"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  {sendingTelegramTest ? 'Sending...' : 'Send test message'}
                </button>
              </div>

              {telegramTestResult && (
                <div
                  data-testid="telegram-test-result"
                  className={`p-3 rounded-[10px] text-xs flex items-start gap-2 ${
                    telegramTestResult.ok
                      ? 'bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)]'
                      : 'bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)]'
                  }`}
                >
                  {telegramTestResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{telegramTestResult.message}</span>
                </div>
              )}

              {(telegramStatus?.lastSuccessAt || telegramStatus?.lastError) && (
                <div className="text-xs text-[var(--text-secondary)] space-y-1 pt-0.5">
                  {telegramStatus?.lastSuccessAt && (
                    <div>
                      Last delivered:{' '}
                      <strong className="text-[var(--text-primary)]">
                        {formatLocalTimeShort(telegramStatus.lastSuccessAt, { timezone: tz })}
                      </strong>
                    </div>
                  )}
                  {telegramStatus?.lastError && !telegramTestResult && (
                    <div className="text-[var(--warning)]">
                      Last error: {telegramStatus.lastError}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Email */}
            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
              <label className="flex items-center justify-between min-h-[44px] text-sm font-semibold text-[var(--text-primary)] cursor-pointer">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[var(--success)] shrink-0" /> Optional Email Nudges
                </span>
                <input
                  type="checkbox"
                  checked={emailEnabled}
                  onChange={(e) => setEmailEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[var(--accent)] shrink-0"
                />
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </section>

          {/* Optional Placement Check */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 font-display text-xs font-semibold text-[var(--text-secondary)]">
              <HelpCircle className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Optional Placement Check</span>
            </div>
            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {diagnosticSummary?.takenAt
                  ? `Last result: ${diagnosticSummary.scorePct ?? 0}% (${diagnosticSummary.testedOutStageIds?.length || 0} stage(s) tested out).`
                  : 'Already know basic JavaScript? Run an optional 8-question check to test out of beginner stages cleanly — never required.'}
              </p>
              <button
                type="button"
                data-testid="cs-prefs-diagnostic-btn"
                onClick={() => {
                  onClose?.();
                  onOpenDiagnostic?.();
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[var(--accent)] text-xs font-semibold transition-colors"
              >
                <HelpCircle className="w-4 h-4 shrink-0" /> Launch Placement Check
              </button>
            </div>
          </section>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              data-testid="cs-prefs-save"
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
