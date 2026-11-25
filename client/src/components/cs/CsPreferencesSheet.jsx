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
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Mentor preferences"
      data-testid="cs-prefs-sheet"
    >
      <div className="w-full max-w-md h-full bg-white dark:bg-[#0c1220] border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Mentor Preferences
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Voice, Sleeping Hours & Phone Reminders
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
          {/* Coaching Voice */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Coaching Voice
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="voice-option-mentor"
                onClick={() => setVoice('mentor')}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  voice === 'mentor'
                    ? 'border-sky-500 bg-sky-500/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="font-semibold">Mentor (Default)</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Sharp, warm friend who explains concepts patiently.
                </div>
              </button>
              <button
                type="button"
                data-testid="voice-option-drill"
                onClick={() => setVoice('drill_instructor')}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  voice === 'drill_instructor'
                    ? 'border-amber-500 bg-amber-500/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="font-semibold">Drill Instructor</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Direct, no-fluff sprints (softens automatically if overwhelmed).
                </div>
              </button>
            </div>
          </section>

          {/* Clock & Sleeping Hours */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Clock className="w-3.5 h-3.5 text-sky-500" />
              <span>Timezone & Sleeping Hours</span>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                Your Timezone
              </label>
              <select
                value={tz}
                onChange={(e) => setTz(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>{zone}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Sleeping Hours Start
                </label>
                <input
                  type="time"
                  data-testid="sleeping-hours-start"
                  value={sleepStart}
                  onChange={(e) => setSleepStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Wake Up Time
                </label>
                <input
                  type="time"
                  data-testid="sleeping-hours-end"
                  value={sleepEnd}
                  onChange={(e) => setSleepEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Your mentor stays silent during Sleeping Hours ({sleepStart} to {sleepEnd}) so your rest is protected.
            </p>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                Max proactive nudges per day
              </label>
              <input
                type="number"
                data-testid="nudge-daily-cap"
                min={1}
                max={10}
                value={dailyCap}
                onChange={(e) => setDailyCap(e.target.value)}
                className="w-28 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Reminder Slot 1
                </label>
                <input
                  type="time"
                  data-testid="nudge-reminder-time-1"
                  value={reminderSlot1}
                  onChange={(e) => setReminderSlot1(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Reminder Slot 2
                </label>
                <input
                  type="time"
                  data-testid="nudge-reminder-time-2"
                  value={reminderSlot2}
                  onChange={(e) => setReminderSlot2(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
            </div>

            {/* Mute & Quick Pause */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <PauseCircle className="w-3.5 h-3.5 text-amber-500" />
                  <span>Quick Mute & Pause</span>
                </span>
                {isCurrentlyMuted && (
                  <span
                    data-testid="nudge-mute-status"
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300"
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
                  className="px-2.5 py-1 rounded-lg border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10"
                >
                  Mute 4h
                </button>
                <button
                  type="button"
                  disabled={muting}
                  data-testid="nudge-mute-24h"
                  onClick={() => handleMuteAction(24)}
                  className="px-2.5 py-1 rounded-lg border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10"
                >
                  Mute 24h
                </button>
                {isCurrentlyMuted && (
                  <button
                    type="button"
                    disabled={muting}
                    data-testid="nudge-unmute"
                    onClick={() => handleMuteAction(0)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                  >
                    Unmute Now
                  </button>
                )}
              </div>
            </div>

            {/* Per-Type Nudge Toggles */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                Nudge Types Enabled
              </div>
              <div className="space-y-1.5">
                {NUDGE_TYPE_META.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300 cursor-pointer"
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
                    />
                  </label>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Test how proactive nudges look in Mentor Chat:
                </span>
                <button
                  type="button"
                  disabled={triggeringPreview}
                  data-testid="cs-prefs-preview-nudge"
                  onClick={handlePreviewNudge}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-medium shrink-0"
                >
                  <Sparkles className="w-3 h-3" />
                  {triggeringPreview ? 'Sending...' : 'Send Preview Nudge'}
                </button>
              </div>
            </div>
          </section>

          {/* Phone Push, Telegram, Email */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
              <span>Phone & Message Channels</span>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Web Push (Phone & Desktop)
                </span>
                <button
                  type="button"
                  onClick={handleEnablePush}
                  disabled={enablingPush}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
                >
                  <Bell className="w-3 h-3" />
                  {webPushEnabled ? 'Push Active' : enablingPush ? 'Connecting...' : 'Enable Push'}
                </button>
              </div>
              <p
                data-testid="cs-push-limits-note"
                className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed"
              >
                Status:{' '}
                <strong>
                  {webPushStatus?.vapidConfigured
                    ? 'Server VAPID keys configured'
                    : 'In-app nudges active (VAPID push keys not set on server yet)'}
                </strong>
                . Production Web Push requires HTTPS, and on iPhone/iPad (iOS 16.4+) Safari you must tap{' '}
                <strong>Share -&gt; Add to Home Screen</strong> first to receive background push. Web/PWA apps cannot create or ring your phone&apos;s native OS alarm clock or bypass Do-Not-Disturb — keep your native morning alarm as backup alongside Telegram or Web Push nudges.
              </p>
              <button
                type="button"
                onClick={() => playTimerAlarmChime('test')}
                className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
              >
                <Volume2 className="w-3 h-3" /> Test In-App Timer Chime
              </button>
            </div>

            {/* Telegram */}
            <div
              data-testid="telegram-prefs-card"
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="telegram-enabled-checkbox"
                    checked={telegramEnabled}
                    onChange={(e) => setTelegramEnabled(e.target.checked)}
                  />
                  <Send className="w-3.5 h-3.5 text-sky-500" />
                  <span>Telegram Bot Alerts</span>
                </label>

                <span
                  data-testid="telegram-status-badge"
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    loadingTelegramStatus
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      : !telegramStatus?.configured
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : !telegramStatus?.tokenValid
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : telegramStatus?.lastErrorCode &&
                        ['bot_not_started', 'chat_not_found', 'bot_blocked', 'token_invalid'].includes(
                          telegramStatus.lastErrorCode
                        )
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : telegramStatus?.chatLinked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Open your bot in Telegram, press <strong>Start</strong> once, then verify delivery.
                </span>
                {telegramStatus?.botUrl && (
                  <a
                    href={telegramStatus.botUrl}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="telegram-open-bot-link"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-medium hover:bg-sky-500/20"
                  >
                    <ExternalLink className="w-3 h-3" />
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
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={detectingChatId || !telegramStatus?.configured}
                  data-testid="telegram-find-chat-id-btn"
                  onClick={handleFindTelegramChatId}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                >
                  <Search className="w-3 h-3" />
                  {detectingChatId ? 'Searching...' : 'Find my Chat ID'}
                </button>

                <button
                  type="button"
                  disabled={sendingTelegramTest || !telegramStatus?.configured}
                  data-testid="telegram-send-test-btn"
                  onClick={handleSendTelegramTest}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-[11px] font-medium text-white"
                >
                  <Send className="w-3 h-3" />
                  {sendingTelegramTest ? 'Sending...' : 'Send test message'}
                </button>
              </div>

              {telegramTestResult && (
                <div
                  data-testid="telegram-test-result"
                  className={`p-2 rounded-lg text-[11px] flex items-start gap-1.5 ${
                    telegramTestResult.ok
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {telegramTestResult.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  )}
                  <span>{telegramTestResult.message}</span>
                </div>
              )}

              {(telegramStatus?.lastSuccessAt || telegramStatus?.lastError) && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 pt-0.5">
                  {telegramStatus?.lastSuccessAt && (
                    <div>
                      Last delivered:{' '}
                      <strong>
                        {formatLocalTimeShort(telegramStatus.lastSuccessAt, { timezone: tz })}
                      </strong>
                    </div>
                  )}
                  {telegramStatus?.lastError && !telegramTestResult && (
                    <div className="text-amber-700 dark:text-amber-300">
                      Last error: {telegramStatus.lastError}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Email */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <label className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-100">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Optional Email Nudges
                </span>
                <input
                  type="checkbox"
                  checked={emailEnabled}
                  onChange={(e) => setEmailEnabled(e.target.checked)}
                />
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </section>

          {/* Optional Placement Check */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <HelpCircle className="w-3.5 h-3.5 text-sky-500" />
              <span>Optional Placement Check</span>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-medium"
              >
                <HelpCircle className="w-3.5 h-3.5" /> Launch Placement Check
              </button>
            </div>
          </section>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              data-testid="cs-prefs-save"
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
