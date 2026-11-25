import React, { useCallback, useEffect, useState } from 'react';
import {
  Send,
  BellRing,
  Heart,
  CheckCircle2,
  AlertTriangle,
  Search,
  Save,
  ChevronDown,
  ChevronUp,
  Terminal,
  ExternalLink,
  Volume2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const SOURCE_OPTIONS = [
  { key: 'csTrack', label: 'CS Track', desc: 'Daily plans, timers, stage reminders' },
  { key: 'bodyForge', label: 'Body Forge', desc: 'Workout prescriptions, rest timers, missed sets' },
  { key: 'calendar', label: 'Calendar', desc: 'Events, birthdays, expiries & holy days' },
  { key: 'chessLab', label: 'Chess Lab', desc: 'Tactical leaks & game milestones' },
  { key: 'encouragement', label: 'Daily Encouragement', desc: 'Full-format supportive mentor notes' },
];

export default function TelegramHubCard() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [testingSend, setTestingSend] = useState(false);
  const [testingRing, setTestingRing] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [status, setStatus] = useState(null);
  const [activeRings, setActiveRings] = useState([]);
  const [disclosure, setDisclosure] = useState(null);
  const [showAlarmGuide, setShowAlarmGuide] = useState(false);

  // Local editable form state synced cleanly with MongoDB
  const [chatIdInput, setChatIdInput] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [sourceToggles, setSourceToggles] = useState({
    bodyForge: true,
    calendar: true,
    chessLab: true,
    csTrack: true,
    encouragement: true,
  });
  const [ringMode, setRingMode] = useState({
    enabled: true,
    intervalMinutes: 2,
    maxRings: 5,
  });
  const [encouragement, setEncouragement] = useState({
    enabled: true,
    dailyCap: 2,
    persona: 'mentor',
  });
  const [bfSchedule, setBfSchedule] = useState({
    morningTime: '07:30',
    eveningCheckTime: '19:30',
    postWorkoutDebrief: true,
  });
  const [sendingBfNow, setSendingBfNow] = useState(false);

  // Phase A6: Morning / Good Night Routine & >=7h Sleep Scheduler
  const [routineState, setRoutineState] = useState({
    morningEnabled: true,
    nightEnabled: true,
    wakeTimeHHMM: '06:30',
    bedtimeHHMM: '22:30',
    internshipWindow: '09:00-14:00',
    peakFocusWindow: '19:00-21:00',
  });
  const [routineRec, setRoutineRec] = useState(null);
  const [savingRoutine, setSavingRoutine] = useState(false);

  const [encPreview, setEncPreview] = useState(null);
  const [actionBanner, setActionBanner] = useState(null);

  const applyServerStatus = useCallback((st) => {
    if (!st) return;
    setStatus(st);
    setChatIdInput(st.chatId || '');
    setEnabled(Boolean(st.telegramEnabled));
    if (st.sourceToggles) {
      setSourceToggles({
        bodyForge: st.sourceToggles.bodyForge ?? true,
        calendar: st.sourceToggles.calendar ?? true,
        chessLab: st.sourceToggles.chessLab ?? true,
        csTrack: st.sourceToggles.csTrack ?? true,
        encouragement: st.sourceToggles.encouragement ?? true,
      });
    }
    if (st.ringMode) {
      setRingMode({
        enabled: st.ringMode.enabled ?? true,
        intervalMinutes: st.ringMode.intervalMinutes ?? 2,
        maxRings: st.ringMode.maxRings ?? 5,
      });
    }
    if (st.encouragement) {
      setEncouragement({
        enabled: st.encouragement.enabled ?? true,
        dailyCap: st.encouragement.dailyCap ?? 2,
        persona: st.encouragement.persona || 'mentor',
      });
    }
    if (st.bodyForgeSchedule) {
      setBfSchedule({
        morningTime: st.bodyForgeSchedule.morningTime || '07:30',
        eveningCheckTime: st.bodyForgeSchedule.eveningCheckTime || '19:30',
        postWorkoutDebrief: st.bodyForgeSchedule.postWorkoutDebrief ?? true,
      });
    }
  }, []);

  const fetchHubState = useCallback(async () => {
    try {
      const [stRes, ringRes, rotRes] = await Promise.all([
        api.get('/telegram/status'),
        api.get('/telegram/ring/active'),
        api.get('/telegram/routines').catch(() => null),
      ]);
      applyServerStatus(stRes.data?.data);
      setActiveRings(ringRes.data?.data?.alerts || []);
      setDisclosure(ringRes.data?.data?.disclosure || null);
      if (rotRes?.data?.data?.routine) {
        setRoutineState(rotRes.data.data.routine);
        setRoutineRec(rotRes.data.data.recommendation || null);
      }
    } catch {
      // Handled gracefully in card status
    } finally {
      setLoading(false);
    }
  }, [applyServerStatus]);

  useEffect(() => {
    fetchHubState();
  }, [fetchHubState]);

  const persistPatch = async (patch, successToast = 'Telegram preferences saved') => {
    setSaving(true);
    setActionBanner(null);
    try {
      const res = await api.put('/telegram/preferences', patch);
      applyServerStatus(res.data?.data);
      if (successToast) toast.success(successToast);
      return true;
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to save Telegram settings';
      setActionBanner({ type: 'error', text: msg });
      toast.error(msg);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSource = async (key) => {
    const next = { ...sourceToggles, [key]: !sourceToggles[key] };
    setSourceToggles(next);
    await persistPatch({ sourceToggles: { [key]: next[key] } }, '');
  };

  const handleDetectChatId = async () => {
    setDetecting(true);
    setActionBanner(null);
    try {
      const res = await api.post('/telegram/detect-chat-id');
      const d = res.data?.data;
      if (d?.ok && d.chatId) {
        setChatIdInput(d.chatId);
        setEnabled(true);
        await persistPatch({ chatId: d.chatId, enabled: true }, `Detected & linked Chat ID ${d.chatId}`);
      } else {
        setActionBanner({ type: 'info', text: d?.message || 'Message your bot with /start first.' });
      }
    } catch (err) {
      setActionBanner({ type: 'error', text: err.response?.data?.message || 'Failed to detect Chat ID' });
    } finally {
      setDetecting(false);
    }
  };

  const handleSendTest = async () => {
    setTestingSend(true);
    setActionBanner(null);
    try {
      const res = await api.post('/telegram/test', {
        chatId: chatIdInput.trim() || undefined,
        enableChannel: true,
      });
      const d = res.data?.data;
      if (d?.status) applyServerStatus(d.status);
      setActionBanner({
        type: d?.ok ? 'success' : 'error',
        text: d?.message || (d?.ok ? 'Test message delivered!' : 'Could not send test message.'),
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to send test message',
      });
    } finally {
      setTestingSend(false);
    }
  };

  const handleTestRing = async () => {
    setTestingRing(true);
    setActionBanner(null);
    try {
      const res = await api.post('/telegram/ring/test', {
        source: 'calendar',
        title: 'Room Zero Ring Mode Check',
        body: 'Ring Mode escalation active. Tap Done, Snooze 10m, or Stop Ring in Telegram.',
      });
      const d = res.data?.data;
      setActionBanner({
        type: d?.ok ? 'success' : 'info',
        text: d?.ok
          ? 'Ring Mode started! Check Telegram and tap Done or Stop Ring to silence.'
          : d?.message || 'Link and enable your Telegram Chat ID first to send Ring alerts.',
      });
      const ringRes = await api.get('/telegram/ring/active');
      setActiveRings(ringRes.data?.data?.alerts || []);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to start Ring alert',
      });
    } finally {
      setTestingRing(false);
    }
  };

  const handleRingAction = async (alertId, action) => {
    try {
      await api.post(`/telegram/ring/${alertId}/action`, { action });
      const ringRes = await api.get('/telegram/ring/active');
      setActiveRings(ringRes.data?.data?.alerts || []);
      toast.success(action === 'done' ? 'Marked Done' : 'Ring stopped');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update ring alert');
    }
  };

  const handleEncouragementAction = async (previewOnly) => {
    setPreviewLoading(true);
    setActionBanner(null);
    try {
      const res = await api.post('/telegram/encouragement/send', {
        previewOnly,
        persona: encouragement.persona,
        bypassCap: !previewOnly,
      });
      const d = res.data?.data;
      setEncPreview({
        text: d?.text || d?.draft?.text || '',
        wordCount: d?.wordCount || d?.draft?.wordCount || 0,
        mode: d?.mode || d?.draft?.mode || 'preview',
        lowMoodTriggered: Boolean(d?.lowMoodTriggered || d?.draft?.lowMoodTriggered),
      });
      if (!previewOnly) {
        setActionBanner({
          type: d?.ok ? 'success' : 'info',
          text: d?.ok
            ? 'Full encouragement sent to your Telegram!'
            : d?.reason || d?.message || 'Could not send to Telegram (check Chat ID).',
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate encouragement');
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <div
      data-testid="settings-telegram-hub"
      className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Send className="w-5 h-5 text-sky-500" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Unified Telegram Platform
              </h2>
              {status && (
                <span
                  data-testid="telegram-mode-badge"
                  className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 font-bold"
                >
                  Mode: {status.mode || 'polling'}
                </span>
              )}
              {status?.chatLinked ? (
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-bold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Linked
                </span>
              ) : (
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold">
                  Not Linked
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Every message shows its source module ([Body Forge], [Calendar], [Chess Lab], [CS Track]), supports two-way commands, Ring Mode alerts, and personal encouragements.
            </p>
          </div>
        </div>

        {status?.botUrl && (
          <a
            href={status.botUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0 transition-colors"
          >
            <span>Open @{status.botUsername}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {actionBanner && (
        <div
          data-testid="telegram-hub-banner"
          className={`p-3 rounded-xl border text-xs font-mono ${
            actionBanner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : actionBanner.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              : 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300'
          }`}
        >
          {actionBanner.text}
        </div>
      )}

      {/* Connection & Chat ID */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Bot Connection &amp; Chat ID
          </label>
          <button
            type="button"
            data-testid="telegram-enabled-toggle"
            onClick={async () => {
              const next = !enabled;
              setEnabled(next);
              await persistPatch(
                { enabled: next, chatId: chatIdInput.trim() },
                next ? 'Telegram alerts enabled' : 'Telegram alerts paused'
              );
            }}
            className={`px-3 py-1 rounded-lg font-mono text-[11px] font-bold uppercase border transition-colors self-start sm:self-auto ${
              enabled
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
            }`}
          >
            {enabled ? 'Telegram ON' : 'Telegram OFF'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            data-testid="telegram-chatid-input"
            value={chatIdInput}
            onChange={(e) => setChatIdInput(e.target.value)}
            placeholder="Numeric Chat ID (e.g. 7097312951)"
            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
          <button
            type="button"
            onClick={handleDetectChatId}
            disabled={detecting}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{detecting ? 'Searching...' : 'Find Chat ID'}</span>
          </button>
          <button
            type="button"
            data-testid="telegram-save-chatid-btn"
            onClick={() => persistPatch({ chatId: chatIdInput.trim(), enabled })}
            disabled={saving}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 font-mono text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={handleSendTest}
            disabled={testingSend}
            className="px-3 py-2 rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-mono text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{testingSend ? 'Sending...' : 'Send Test'}</span>
          </button>
        </div>
      </div>

      {/* Per-Module Source Notification Toggles */}
      <div className="space-y-2">
        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Notification Sources (Each Alert Tags Its Origin Page)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {SOURCE_OPTIONS.map((opt) => {
            const on = Boolean(sourceToggles[opt.key]);
            return (
              <button
                key={opt.key}
                type="button"
                data-testid={`telegram-source-toggle-${opt.key}`}
                aria-pressed={on}
                onClick={() => handleToggleSource(opt.key)}
                className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                  on
                    ? 'border-sky-500/40 bg-sky-500/5 dark:bg-sky-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 opacity-75'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {opt.desc}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase shrink-0 ${
                    on
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {on ? 'ON' : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ring Mode & Encouragement Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Ring Mode Card */}
        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-amber-500" />
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Ring Mode (Escalating Alerts)
              </span>
            </div>
            <button
              type="button"
              data-testid="telegram-ring-enabled-toggle"
              onClick={async () => {
                const next = { ...ringMode, enabled: !ringMode.enabled };
                setRingMode(next);
                await persistPatch({ ringMode: next }, 'Ring Mode updated');
              }}
              className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase border ${
                ringMode.enabled
                  ? 'bg-amber-600 text-white border-amber-500'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
              }`}
            >
              {ringMode.enabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-slate-500 block">Interval (min)</span>
              <input
                type="number"
                min={1}
                max={30}
                data-testid="telegram-ring-interval-input"
                value={ringMode.intervalMinutes}
                onChange={(e) =>
                  setRingMode((prev) => ({ ...prev, intervalMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 2)) }))
                }
                onBlur={() => persistPatch({ ringMode }, 'Ring interval saved')}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-slate-500 block">Max Rings</span>
              <input
                type="number"
                min={1}
                max={10}
                data-testid="telegram-ring-max-input"
                value={ringMode.maxRings}
                onChange={(e) =>
                  setRingMode((prev) => ({ ...prev, maxRings: Math.max(1, Math.min(10, Number(e.target.value) || 5)) }))
                }
                onBlur={() => persistPatch({ ringMode }, 'Max rings saved')}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => persistPatch({ ringMode }, 'Ring preferences saved')}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-[11px] font-bold"
            >
              Save Ring Config
            </button>
            <button
              type="button"
              onClick={handleTestRing}
              disabled={testingRing}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-mono text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{testingRing ? 'Triggering...' : 'Test Ring Mode'}</span>
            </button>
          </div>

          {activeRings.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-mono uppercase font-bold text-amber-600 dark:text-amber-400">
                Active Ring Alerts ({activeRings.length})
              </div>
              {activeRings.map((alert) => (
                <div
                  key={alert._id}
                  className="p-2 rounded-lg border border-amber-500/30 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{alert.title}</div>
                    <div className="text-[10px] text-slate-500">
                      Ring {alert.ringsSent}/{alert.maxRings} • {alert.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRingAction(alert._id, 'done')}
                      className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold"
                    >
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRingAction(alert._id, 'stop')}
                      className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                    >
                      Stop
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Honest Phone Alarm Constraint & Loud Ring Guide */}
          <div className="border-t border-amber-500/20 pt-2">
            <button
              type="button"
              data-testid="telegram-alarm-guide-toggle"
              onClick={() => setShowAlarmGuide((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] font-mono font-bold text-amber-700 dark:text-amber-300 hover:underline"
            >
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Phone Alarm Constraint &amp; Loud Ring Setup Guide
              </span>
              {showAlarmGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showAlarmGuide && (
              <div
                data-testid="telegram-alarm-guide-content"
                className="mt-2 p-3 rounded-lg bg-white/80 dark:bg-slate-950/70 border border-amber-500/20 text-[11px] text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed"
              >
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  {disclosure?.summary ||
                    'Telegram bots cannot directly trigger or create native Android/iOS OS Alarm Clock entries. Room Zero Ring Mode simulates an escalating alarm by re-sending non-silent Telegram alerts on your interval until you tap Done, Snooze, or Stop Ring.'}
                </p>
                <ul className="list-disc pl-4 space-y-1">
                  {(disclosure?.steps || [
                    'Android: Telegram bot chat -> Notifications -> Customize -> Choose a loud alarm ringtone.',
                    'iOS: Telegram -> Notifications & Sounds -> Unmute your Room Zero bot chat with a loud alert sound.',
                    'Optional: Use Android Tasker or MacroDroid to trigger a continuous phone alarm when a Telegram notification starts with "[RING".',
                  ]).map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Full-Format Encouragement Composer Card */}
        <div className="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-500" />
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Encouragement Composer (120–220 Words)
              </span>
            </div>
            <button
              type="button"
              data-testid="telegram-encouragement-enabled-toggle"
              onClick={async () => {
                const next = { ...encouragement, enabled: !encouragement.enabled };
                setEncouragement(next);
                await persistPatch({ encouragement: next }, 'Encouragement setting saved');
              }}
              className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase border ${
                encouragement.enabled
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
              }`}
            >
              {encouragement.enabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-slate-500 block">Voice Style</span>
              <select
                data-testid="telegram-encouragement-persona-select"
                value={encouragement.persona}
                onChange={async (e) => {
                  const next = { ...encouragement, persona: e.target.value };
                  setEncouragement(next);
                  await persistPatch({ encouragement: next }, 'Voice style saved');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value="mentor">Mentor</option>
                <option value="trainer">Trainer</option>
                <option value="balanced">Balanced</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-slate-500 block">Daily Cap</span>
              <select
                data-testid="telegram-encouragement-cap-select"
                value={encouragement.dailyCap}
                onChange={async (e) => {
                  const next = { ...encouragement, dailyCap: Number(e.target.value) };
                  setEncouragement(next);
                  await persistPatch({ encouragement: next }, 'Daily cap saved');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value={1}>1 / day</option>
                <option value={2}>2 / day</option>
                <option value={3}>3 / day</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="telegram-preview-encouragement-btn"
              onClick={() => handleEncouragementAction(true)}
              disabled={previewLoading}
              className="px-3 py-1.5 rounded-lg border border-indigo-500/40 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{previewLoading ? 'Composing...' : 'Preview Encouragement'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleEncouragementAction(false)}
              disabled={previewLoading}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send to Telegram</span>
            </button>
          </div>

          {encPreview && (
            <div
              data-testid="telegram-encouragement-preview-box"
              className="p-3 rounded-xl border border-indigo-500/30 bg-white dark:bg-slate-950/70 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[10px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                <span>
                  {encPreview.lowMoodTriggered ? 'Deterministic Care Support' : `Mode: ${encPreview.mode}`}
                </span>
                <span>{encPreview.wordCount} words</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {encPreview.text}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Body Forge Telegram Schedule & Debrief */}
      <div className="p-4 rounded-xl border border-orange-500/30 bg-orange-500/5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
            Body Forge Telegram Schedule &amp; Missed-Exercise Alerts
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="telegram-bf-debrief-toggle"
              onClick={async () => {
                const next = { ...bfSchedule, postWorkoutDebrief: !bfSchedule.postWorkoutDebrief };
                setBfSchedule(next);
                await persistPatch({ bodyForgeSchedule: next }, 'Body Forge schedule saved');
              }}
              className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase border ${
                bfSchedule.postWorkoutDebrief
                  ? 'bg-orange-600 text-white border-orange-500'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
              }`}
            >
              Debrief {bfSchedule.postWorkoutDebrief ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              data-testid="telegram-bf-send-now-btn"
              disabled={sendingBfNow}
              onClick={async () => {
                setSendingBfNow(true);
                setActionBanner(null);
                try {
                  const res = await api.post('/bodyweight/telegram/send-today');
                  const d = res.data?.data;
                  setActionBanner({
                    type: d?.ok ? 'success' : 'info',
                    text: res.data?.message || (d?.ok ? "Sent today's workout to Telegram." : 'Could not send workout.'),
                  });
                } catch (err) {
                  setActionBanner({
                    type: 'error',
                    text: err.response?.data?.message || 'Failed to send Body Forge brief',
                  });
                } finally {
                  setSendingBfNow(false);
                }
              }}
              className="px-2.5 py-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white font-mono text-[10px] font-bold uppercase disabled:opacity-50"
            >
              {sendingBfNow ? 'Sending...' : "Send Today's Workout"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-mono">
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-slate-500 block">Morning Brief Time</span>
            <input
              type="time"
              value={bfSchedule.morningTime}
              onChange={(e) => setBfSchedule((p) => ({ ...p, morningTime: e.target.value }))}
              onBlur={() => persistPatch({ bodyForgeSchedule: bfSchedule }, 'Morning brief time saved')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-slate-500 block">Evening Missed Check Time</span>
            <input
              type="time"
              value={bfSchedule.eveningCheckTime}
              onChange={(e) => setBfSchedule((p) => ({ ...p, eveningCheckTime: e.target.value }))}
              onBlur={() => persistPatch({ bodyForgeSchedule: bfSchedule }, 'Evening check time saved')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </label>
        </div>
      </div>

      {/* Phase A6: Morning & Good Night Routines + >=7h Sleep Schedule */}
      <div
        data-testid="telegram-routines-panel"
        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono font-bold text-slate-800 dark:text-slate-100">
            Morning / Good Night Routines &amp; &gt;=7h Sleep Schedule
          </div>
          {routineRec && (
            <button
              type="button"
              data-testid="telegram-accept-sleep-rec-btn"
              disabled={savingRoutine}
              onClick={async () => {
                setSavingRoutine(true);
                try {
                  const res = await api.patch('/telegram/routines', {
                    wakeTimeHHMM: routineRec.recommendedWakeHHMM,
                    bedtimeHHMM: routineRec.recommendedBedtimeHHMM,
                    peakFocusWindow: routineRec.peakFocusWindow,
                  });
                  if (res.data?.data?.routine) setRoutineState(res.data.data.routine);
                  toast.success(res.data?.message || 'Recommended schedule accepted');
                } catch {
                  toast.error('Could not save schedule');
                } finally {
                  setSavingRoutine(false);
                }
              }}
              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-[10px] font-bold uppercase"
            >
              Accept Recommended ({routineRec.recommendedWakeHHMM} / {routineRec.recommendedBedtimeHHMM})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 font-mono">
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-slate-500 block">Wake Time</span>
            <input
              type="time"
              data-testid="telegram-routine-wake"
              value={routineState.wakeTimeHHMM || '06:30'}
              onChange={(e) => setRoutineState((p) => ({ ...p, wakeTimeHHMM: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-slate-500 block">Bedtime (&gt;=7h rest)</span>
            <input
              type="time"
              data-testid="telegram-routine-bed"
              value={routineState.bedtimeHHMM || '22:30'}
              onChange={(e) => setRoutineState((p) => ({ ...p, bedtimeHHMM: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              data-testid="telegram-routine-save-btn"
              disabled={savingRoutine}
              onClick={async () => {
                setSavingRoutine(true);
                try {
                  const res = await api.patch('/telegram/routines', {
                    wakeTimeHHMM: routineState.wakeTimeHHMM,
                    bedtimeHHMM: routineState.bedtimeHHMM,
                    morningEnabled: routineState.morningEnabled,
                    nightEnabled: routineState.nightEnabled,
                  });
                  const d = res.data?.data;
                  if (d?.routine) setRoutineState(d.routine);
                  toast.success(d?.sleepAdjusted ? d.sleepGuardNote : 'Routine schedule saved');
                } catch {
                  toast.error('Could not update routine schedule');
                } finally {
                  setSavingRoutine(false);
                }
              }}
              className="w-full px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold"
            >
              {savingRoutine ? 'Saving...' : 'Save Sleep Schedule'}
            </button>
          </div>
        </div>

        {routineRec?.reasoning && (
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {routineRec.reasoning}
          </p>
        )}
      </div>

      {/* Two-Way Bot Command Quick Reference */}
      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0">
          <Terminal className="w-4 h-4 text-sky-500" />
          <span>Two-Way Commands:</span>
        </div>
        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          <code>/today</code> · <code>/plan</code> · <code>/workout</code> · <code>/events</code> · <code>/timer</code> · <code>/status</code> · <code>/encourage</code> · <code>/ring</code> · <code>/mute</code> · or message naturally with <code>/cs</code> / <code>/forge</code> / <code>/cal</code>
        </div>
      </div>

      {loading && (
        <div className="text-[11px] font-mono text-slate-400">Syncing Telegram status...</div>
      )}
    </div>
  );
}
