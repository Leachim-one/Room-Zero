import React, { useState, useEffect } from 'react';
import {
  Bell,
  Mail,
  MessageCircle,
  Send,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Check,
  Shield,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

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

export default function CsNotificationsPanel({ onInboxUpdated }) {
  const toast = useToast();
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [guideTab, setGuideTab] = useState('telegram'); // 'telegram' | 'whatsappMetaCloud' | 'whatsappTwilioSandbox' | 'webPushAndEmail'

  const [form, setForm] = useState({
    timezone: 'Africa/Lagos',
    inAppEnabled: true,
    webPushEnabled: false,
    emailEnabled: false,
    emailAddress: '',
    telegramEnabled: false,
    telegramChatId: '',
    whatsappEnabled: false,
    whatsappProvider: 'meta_cloud',
    whatsappPhone: '',
    whatsappTemplateName: 'roomzero_lockin_reminder',
    dailyTimesText: '08:30, 19:00',
    frequency: 'twice_daily',
    nudgeDelayMinutes: 15,
    quietHoursStart: '23:00',
    quietHoursEnd: '06:30',
    quoteWhyInMessages: true,
  });

  const [testTrigger, setTestTrigger] = useState('test');
  const [latestTestResults, setLatestTestResults] = useState(null);

  const loadState = async () => {
    setLoading(true);
    try {
      const res = await api.get('/cs-mentor/notifications');
      const d = res.data?.data;
      setState(d);
      if (onInboxUpdated) onInboxUpdated(d?.unreadCount || 0, d?.logs?.[0] || null);
      if (d?.settings) {
        const s = d.settings;
        setForm({
          timezone: s.timezone || 'Africa/Lagos',
          inAppEnabled: s.channels?.inApp?.enabled !== false,
          webPushEnabled: Boolean(s.channels?.webPush?.enabled),
          emailEnabled: Boolean(s.channels?.email?.enabled),
          emailAddress: s.channels?.email?.address || '',
          telegramEnabled: Boolean(s.channels?.telegram?.enabled),
          telegramChatId: s.channels?.telegram?.chatId || '',
          whatsappEnabled: Boolean(s.channels?.whatsapp?.enabled),
          whatsappProvider: s.channels?.whatsapp?.provider || 'meta_cloud',
          whatsappPhone: s.channels?.whatsapp?.phoneNumber || '',
          whatsappTemplateName: s.channels?.whatsapp?.templateName || 'roomzero_lockin_reminder',
          dailyTimesText: (s.schedule?.dailyReminderTimes || ['08:30', '19:00']).join(', '),
          frequency: s.schedule?.frequency || 'twice_daily',
          nudgeDelayMinutes: s.schedule?.nudgeDelayMinutes ?? 15,
          quietHoursStart: s.schedule?.quietHoursStart || '23:00',
          quietHoursEnd: s.schedule?.quietHoursEnd || '06:30',
          quoteWhyInMessages: s.schedule?.quoteWhyInMessages !== false,
        });
      }
    } catch (err) {
      toast.error(err.message || 'Failed loading notification settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const dailyReminderTimes = form.dailyTimesText
        .split(',')
        .map((t) => t.trim())
        .filter((t) => /^\d{1,2}:\d{2}$/.test(t));

      const res = await api.patch('/cs-mentor/notifications/settings', {
        timezone: form.timezone,
        channels: {
          inApp: { enabled: form.inAppEnabled },
          webPush: { enabled: form.webPushEnabled },
          email: { enabled: form.emailEnabled, address: form.emailAddress.trim() },
          telegram: { enabled: form.telegramEnabled, chatId: form.telegramChatId.trim() },
          whatsapp: {
            enabled: form.whatsappEnabled,
            provider: form.whatsappProvider,
            phoneNumber: form.whatsappPhone.trim(),
            templateName: form.whatsappTemplateName.trim() || 'roomzero_lockin_reminder',
          },
        },
        schedule: {
          dailyReminderTimes,
          frequency: form.frequency,
          nudgeDelayMinutes: Number(form.nudgeDelayMinutes || 15),
          quietHoursStart: form.quietHoursStart,
          quietHoursEnd: form.quietHoursEnd,
          quoteWhyInMessages: form.quoteWhyInMessages,
        },
      });
      setState(res.data?.data);
      toast.success('Lock-In Notification preferences saved!');
    } catch (err) {
      toast.error(err.message || 'Could not save notification settings');
    } finally {
      setSaving(false);
    }
  };

  const handleEnableBrowserPush = async () => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      toast.error('This browser does not support Web Push notifications.');
      return;
    }
    const vapidKey = state?.setupGuide?.envStatus?.webPush?.publicKey;
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      toast.warning('Browser notification permission was not granted.');
      return;
    }
    if (!vapidKey) {
      toast.info('Permission granted! Set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY in server/.env for push encryption.');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
      await api.post('/cs-mentor/notifications/subscribe', {
        subscription: sub.toJSON(),
        deviceLabel: navigator.userAgent.slice(0, 60),
      });
      toast.success('Device subscribed cleanly for background PWA Push!');
      await loadState();
    } catch (err) {
      toast.error(err.message || 'Could not subscribe browser push');
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    try {
      const res = await api.post('/cs-mentor/notifications/test', {
        triggerType: testTrigger,
      });
      setLatestTestResults(res.data?.data || null);
      toast.success('Personalized lock-in message generated & dispatched cleanly!');
      await loadState();
    } catch (err) {
      toast.error(err.message || 'Test dispatch failed');
    } finally {
      setTesting(false);
    }
  };

  const handleAckWhatsappReply = async () => {
    try {
      await api.post('/cs-mentor/notifications/whatsapp-reply-ack');
      toast.success('24-hour WhatsApp free-form customer-service window refreshed!');
      await loadState();
    } catch (err) {
      toast.error(err.message || 'Could not update window');
    }
  };

  const handleMarkRead = async (logId) => {
    try {
      await api.post(`/cs-mentor/notifications/${logId}/read`);
      await loadState();
    } catch (err) {
      toast.error(err.message || 'Could not mark read');
    }
  };

  if (loading && !state) {
    return (
      <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-xs font-mono text-slate-400">
        Loading Lock-In Notification Engine...
      </div>
    );
  }

  const envStatus = state?.setupGuide?.envStatus || {};
  const guide = state?.setupGuide?.guides?.[guideTab];

  return (
    <div data-testid="cs-notifications-panel" className="space-y-6 animate-fadeIn">
      {/* Top Row: Test Mode Trigger + In-App Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Test Mode & Personalized Preview */}
        <div
          data-testid="notif-test-card"
          className="p-5 sm:p-6 rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/5 via-transparent to-transparent shadow-sm space-y-4 text-xs"
        >
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-sky-500" />
              <span>Test Lock-In Dispatch &amp; Personalization</span>
            </h3>
            <p className="text-[11px] font-sans text-slate-500 mt-0.5">
              Fires a live test quoting your active curriculum task, quota streak, Wealth Ladder rung, and verbatim Section 2B.A &ldquo;Why&rdquo; (bypasses Quiet Hours for testing).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={testTrigger}
              onChange={(e) => setTestTrigger(e.target.value)}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-bold"
            >
              <option value="test">General Lock-In Test</option>
              <option value="daily_lockin">Scheduled Daily Lock-In</option>
              <option value="not_started_nudge">Not Started Nudge (&ldquo;Are you free now?&rdquo;)</option>
              <option value="switch_to_build">Switch Learning -&gt; Building Alert</option>
            </select>
            <button
              type="button"
              data-testid="send-test-notif-btn"
              disabled={testing}
              onClick={handleSendTest}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold uppercase tracking-wider flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{testing ? 'Sending...' : 'Send Test Lock-In Message'}</span>
            </button>
          </div>

          {latestTestResults?.log && (
            <div
              data-testid="latest-notif-test-result"
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-2.5"
            >
              <div className="font-bold text-slate-900 dark:text-white">{latestTestResults.log.title}</div>
              <p className="font-sans text-slate-600 dark:text-slate-300 whitespace-pre-line text-[11px] leading-relaxed">
                {latestTestResults.log.body}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(latestTestResults.results || []).map((r, i) => (
                  <span
                    key={i}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      r.status === 'sent' || r.status === 'queued_in_app'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : r.status === 'unconfigured' || r.status === 'skipped_disabled'
                        ? 'bg-amber-500/15 text-amber-500'
                        : 'bg-rose-500/15 text-rose-500'
                    }`}
                  >
                    {r.channel}: {r.status}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* In-App Lock-In Inbox */}
        <div
          data-testid="notif-inbox-card"
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-500" />
              <span>Lock-In Inbox ({state?.unreadCount || 0} unread)</span>
            </span>
          </div>

          {!state?.logs?.length ? (
            <p className="font-sans text-slate-400">
              No lock-in alerts dispatched yet. Click &ldquo;Send Test Lock-In Message&rdquo; on the left or configure daily slots below.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {state.logs.map((log) => (
                <div
                  key={log._id}
                  data-testid="notif-log-item"
                  className={`p-3 rounded-xl border space-y-1 font-sans ${
                    log.readAt
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                      : 'border-sky-500/40 bg-sky-500/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-white text-[11px]">
                      {log.title}
                    </span>
                    {!log.readAt ? (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(log._id)}
                        className="px-2 py-0.5 rounded bg-sky-600 text-white font-mono text-[10px] font-bold flex items-center gap-1 shrink-0"
                      >
                        <Check className="w-3 h-3" />
                        <span>Read</span>
                      </button>
                    ) : (
                      <span className="text-[10px] font-mono text-slate-400">Read</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-line">
                    {log.body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Settings Form: Channels, Schedule, Quiet Hours & Timezone */}
      <form
        onSubmit={handleSaveSettings}
        data-testid="notif-settings-form"
        className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Notification Channels, Schedule &amp; Quiet Hours
            </h3>
            <p className="text-[11px] font-sans text-slate-500">
              Tier 1 (In-App, PWA Push, Email) works fast; Tier 2 (Telegram / WhatsApp) sends directly to your phone.
            </p>
          </div>
          <button
            type="submit"
            data-testid="save-notif-settings-btn"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wider disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        {/* Tier 1 & Tier 2 Channels Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* In-App */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <label className="flex items-center justify-between font-bold cursor-pointer">
              <span className="flex items-center gap-1.5"><Bell className="w-3.5 h-3.5 text-sky-500" /> In-App Banner &amp; Inbox</span>
              <input
                type="checkbox"
                checked={form.inAppEnabled}
                onChange={(e) => setForm((p) => ({ ...p, inAppEnabled: e.target.checked }))}
              />
            </label>
            <p className="text-[11px] font-sans text-emerald-500">Zero setup required — ready now.</p>
          </div>

          {/* Browser / PWA Push */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <label className="flex items-center justify-between font-bold cursor-pointer">
              <span className="flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5 text-sky-500" /> Browser / PWA Push</span>
              <input
                type="checkbox"
                checked={form.webPushEnabled}
                onChange={(e) => setForm((p) => ({ ...p, webPushEnabled: e.target.checked }))}
              />
            </label>
            <button
              type="button"
              onClick={handleEnableBrowserPush}
              className="w-full py-1.5 rounded-lg border border-sky-500/40 text-sky-500 font-bold text-[11px]"
            >
              Enable Push on This Device
            </button>
            <p className="text-[10px] font-sans text-slate-400">
              Server VAPID keys: {envStatus.webPush?.ready ? 'Configured' : 'Missing in server/.env'}
            </p>
          </div>

          {/* Email */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <label className="flex items-center justify-between font-bold cursor-pointer">
              <span className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-emerald-500" /> Email (Resend/SMTP)</span>
              <input
                type="checkbox"
                checked={form.emailEnabled}
                onChange={(e) => setForm((p) => ({ ...p, emailEnabled: e.target.checked }))}
              />
            </label>
            <input
              type="email"
              data-testid="notif-email-input"
              value={form.emailAddress}
              onChange={(e) => setForm((p) => ({ ...p, emailAddress: e.target.value }))}
              placeholder="you@example.com"
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans text-[11px]"
            />
            <p className="text-[10px] font-sans text-slate-400">
              Email provider: {envStatus.email?.activeProvider || 'Unconfigured in server/.env'}
            </p>
          </div>

          {/* Telegram Fallback */}
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
            <label className="flex items-center justify-between font-bold cursor-pointer">
              <span className="flex items-center gap-1.5"><Send className="w-3.5 h-3.5 text-emerald-500" /> Telegram Bot (Free Recommended)</span>
              <input
                type="checkbox"
                checked={form.telegramEnabled}
                onChange={(e) => setForm((p) => ({ ...p, telegramEnabled: e.target.checked }))}
              />
            </label>
            <input
              type="text"
              data-testid="notif-telegram-input"
              value={form.telegramChatId}
              onChange={(e) => setForm((p) => ({ ...p, telegramChatId: e.target.value }))}
              placeholder="Telegram numeric Chat ID"
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-[11px]"
            />
            <p className="text-[10px] font-sans text-slate-400">
              Bot token: {envStatus.telegram?.ready ? 'Configured' : 'Set TELEGRAM_BOT_TOKEN in server/.env'}
            </p>
          </div>

          {/* WhatsApp Meta / Twilio */}
          <div className="md:col-span-2 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.whatsappEnabled}
                  onChange={(e) => setForm((p) => ({ ...p, whatsappEnabled: e.target.checked }))}
                />
                <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                <span>WhatsApp (Meta Cloud / Twilio Sandbox)</span>
              </label>
              <span className="text-[10px] font-bold text-amber-500">
                {state?.whatsappWindow?.open
                  ? `24h Free-Form Window Open (${state.whatsappWindow.hoursRemaining}h left)`
                  : 'Outside 24h Reply Window -> Template Mode Required'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                data-testid="notif-whatsapp-input"
                value={form.whatsappPhone}
                onChange={(e) => setForm((p) => ({ ...p, whatsappPhone: e.target.value }))}
                placeholder="+2348012345678"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
              />
              <select
                value={form.whatsappProvider}
                onChange={(e) => setForm((p) => ({ ...p, whatsappProvider: e.target.value }))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold text-[11px]"
              >
                <option value="meta_cloud">Meta WhatsApp Cloud API</option>
                <option value="twilio_sandbox">Twilio WhatsApp Sandbox</option>
              </select>
              <button
                type="button"
                onClick={handleAckWhatsappReply}
                className="px-2.5 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-bold text-[10px]"
              >
                I Replied Today (Open 24h Window)
              </button>
            </div>
          </div>
        </div>

        {/* Schedule & Quiet Hours */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">Daily Times (HH:mm)</label>
            <input
              type="text"
              value={form.dailyTimesText}
              onChange={(e) => setForm((p) => ({ ...p, dailyTimesText: e.target.value }))}
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">Frequency</label>
            <select
              value={form.frequency}
              onChange={(e) => setForm((p) => ({ ...p, frequency: e.target.value }))}
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
            >
              <option value="once_daily">Once Daily</option>
              <option value="twice_daily">Twice Daily</option>
              <option value="hourly_when_idle">Hourly When Idle</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">Quiet Start</label>
            <input
              type="text"
              data-testid="notif-quiet-start-input"
              value={form.quietHoursStart}
              onChange={(e) => setForm((p) => ({ ...p, quietHoursStart: e.target.value }))}
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">Quiet End</label>
            <input
              type="text"
              value={form.quietHoursEnd}
              onChange={(e) => setForm((p) => ({ ...p, quietHoursEnd: e.target.value }))}
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">Timezone</label>
            <input
              type="text"
              value={form.timezone}
              onChange={(e) => setForm((p) => ({ ...p, timezone: e.target.value }))}
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
            />
          </div>
        </div>
      </form>

      {/* Guided Step-by-Step Setup Wizard & Accounts Checklist */}
      <div
        data-testid="notif-setup-wizard"
        className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs"
      >
        <div className="space-y-1">
          <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-500" />
            <span>Guided Channel Setup Wizard &amp; Required Env Keys</span>
          </div>
          <p className="font-sans text-slate-600 dark:text-slate-300 text-[11px]">
            <strong>Honest Assessment:</strong> {state?.setupGuide?.honestRecommendation}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'telegram', label: 'Telegram Bot (Recommended 2m)' },
            { id: 'whatsappMetaCloud', label: 'Meta WhatsApp Cloud' },
            { id: 'whatsappTwilioSandbox', label: 'Twilio Sandbox' },
            { id: 'webPushAndEmail', label: 'PWA Push & Email Keys' },
          ].map((g) => (
            <button
              key={g.id}
              type="button"
              data-testid={`setup-guide-tab-${g.id}`}
              onClick={() => setGuideTab(g.id)}
              className={`px-3 py-1.5 rounded-xl border font-bold text-[11px] ${
                guideTab === g.id
                  ? 'border-sky-500 bg-sky-500/10 text-sky-500'
                  : 'border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        {guide && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2 font-sans">
            <div className="font-mono font-bold text-slate-900 dark:text-white">{guide.title}</div>
            {guide.rulesNote && (
              <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-amber-600 dark:text-amber-400 text-[11px] flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{guide.rulesNote}</span>
              </div>
            )}
            <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 text-[11px]">
              {(guide.steps || []).map((st, idx) => (
                <li key={idx}>{st}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
