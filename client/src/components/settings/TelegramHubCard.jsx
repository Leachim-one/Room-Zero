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
      className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Send className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                Unified Telegram Platform
              </h2>
              {status && (
                <span
                  data-testid="telegram-mode-badge"
                  className="text-xs font-mono px-2.5 py-0.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-semibold"
                >
                  Mode: {status.mode || 'polling'}
                </span>
              )}
              {status?.chatLinked ? (
                <span className="text-xs px-2.5 py-0.5 rounded-lg bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)] font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Linked
                </span>
              ) : (
                <span className="text-xs px-2.5 py-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] font-semibold">
                  Not Linked
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
              Every message shows its source module ([Body Forge], [Calendar], [Chess Lab], [CS Track]), supports two-way commands, Ring Mode alerts, and personal encouragements.
            </p>
          </div>
        </div>

        {status?.botUrl && (
          <a
            href={status.botUrl}
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] shrink-0 transition-colors self-start sm:self-auto"
          >
            <span>Open @{status.botUsername}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {actionBanner && (
        <div
          data-testid="telegram-hub-banner"
          className={`p-3.5 rounded-xl border text-xs ${
            actionBanner.type === 'success'
              ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
              : actionBanner.type === 'error'
              ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
              : 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
          }`}
        >
          {actionBanner.text}
        </div>
      )}

      {/* Connection & Chat ID */}
      <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="text-xs font-semibold text-[var(--text-primary)]">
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
            className={`min-h-[44px] px-4 py-1.5 rounded-xl text-xs font-semibold border transition-colors self-start sm:self-auto ${
              enabled
                ? 'bg-[var(--success)] text-[var(--accent-fg)] border-[var(--success)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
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
            className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono tabular-nums text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          />
          <button
            type="button"
            onClick={handleDetectChatId}
            disabled={detecting}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>{detecting ? 'Searching...' : 'Find Chat ID'}</span>
          </button>
          <button
            type="button"
            data-testid="telegram-save-chatid-btn"
            onClick={() => persistPatch({ chatId: chatIdInput.trim(), enabled })}
            disabled={saving}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={handleSendTest}
            disabled={testingSend}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] text-[var(--accent)] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{testingSend ? 'Sending...' : 'Send Test'}</span>
          </button>
        </div>
      </div>

      {/* Per-Module Source Notification Toggles */}
      <div className="space-y-2.5">
        <div className="text-xs font-semibold text-[var(--text-secondary)]">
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
                className={`min-h-[48px] p-3.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                  on
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] opacity-80'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {opt.label}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {opt.desc}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold shrink-0 ${
                    on
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]'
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
        <div className="p-4 rounded-xl border border-[var(--warning-border)] bg-[var(--bg-elevated)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[var(--warning)] shrink-0" />
              <span className="text-xs font-bold text-[var(--text-primary)]">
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
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                ringMode.enabled
                  ? 'bg-[var(--warning)] text-[var(--accent-fg)] border-[var(--warning)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              {ringMode.enabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-xs text-[var(--text-muted)] block">Interval (min)</span>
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono tabular-nums text-base text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[var(--text-muted)] block">Max Rings</span>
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono tabular-nums text-base text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => persistPatch({ ringMode }, 'Ring preferences saved')}
              disabled={saving}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)]"
            >
              Save Ring Config
            </button>
            <button
              type="button"
              onClick={handleTestRing}
              disabled={testingRing}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--warning)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Volume2 className="w-4 h-4" />
              <span>{testingRing ? 'Triggering...' : 'Test Ring Mode'}</span>
            </button>
          </div>

          {activeRings.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-xs font-semibold text-[var(--warning)]">
                Active Ring Alerts ({activeRings.length})
              </div>
              {activeRings.map((alert) => (
                <div
                  key={alert._id}
                  className="p-2.5 rounded-xl border border-[var(--warning-border)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] truncate">{alert.title}</div>
                    <div className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                      Ring {alert.ringsSent}/{alert.maxRings} • {alert.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRingAction(alert._id, 'done')}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--success)] text-[var(--accent-fg)] text-xs font-semibold"
                    >
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRingAction(alert._id, 'stop')}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--danger)] text-[var(--accent-fg)] text-xs font-semibold"
                    >
                      Stop
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Honest Phone Alarm Constraint & Loud Ring Guide */}
          <div className="border-t border-[var(--border-subtle)] pt-2">
            <button
              type="button"
              data-testid="telegram-alarm-guide-toggle"
              onClick={() => setShowAlarmGuide((v) => !v)}
              className="w-full min-h-[44px] flex items-center justify-between text-xs font-semibold text-[var(--warning-text)] hover:underline"
            >
              <span className="flex items-center gap-1.5 text-left">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Phone Alarm Constraint &amp; Loud Ring Setup Guide</span>
              </span>
              {showAlarmGuide ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
            </button>
            {showAlarmGuide && (
              <div
                data-testid="telegram-alarm-guide-content"
                className="mt-2 p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] space-y-2 leading-relaxed"
              >
                <p className="font-semibold text-[var(--text-primary)]">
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
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-[var(--danger)] shrink-0" />
              <span className="text-xs font-bold text-[var(--text-primary)]">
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
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                encouragement.enabled
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              {encouragement.enabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-xs text-[var(--text-muted)] block">Voice Style</span>
              <select
                data-testid="telegram-encouragement-persona-select"
                value={encouragement.persona}
                onChange={async (e) => {
                  const next = { ...encouragement, persona: e.target.value };
                  setEncouragement(next);
                  await persistPatch({ encouragement: next }, 'Voice style saved');
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)]"
              >
                <option value="mentor">Mentor</option>
                <option value="trainer">Trainer</option>
                <option value="balanced">Balanced</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[var(--text-muted)] block">Daily Cap</span>
              <select
                data-testid="telegram-encouragement-cap-select"
                value={encouragement.dailyCap}
                onChange={async (e) => {
                  const next = { ...encouragement, dailyCap: Number(e.target.value) };
                  setEncouragement(next);
                  await persistPatch({ encouragement: next }, 'Daily cap saved');
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)]"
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
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              <span>{previewLoading ? 'Composing...' : 'Preview Encouragement'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleEncouragementAction(false)}
              disabled={previewLoading}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>Send to Telegram</span>
            </button>
          </div>

          {encPreview && (
            <div
              data-testid="telegram-encouragement-preview-box"
              className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
            >
              <div className="flex items-center justify-between text-xs text-[var(--accent)] font-semibold">
                <span>
                  {encPreview.lowMoodTriggered ? 'Deterministic Care Support' : `Mode: ${encPreview.mode}`}
                </span>
                <span className="font-mono tabular-nums">{encPreview.wordCount} words</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                {encPreview.text}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Body Forge Telegram Schedule & Debrief */}
      <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            Body Forge Telegram Schedule &amp; Missed-Exercise Alerts
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="telegram-bf-debrief-toggle"
              onClick={async () => {
                const next = { ...bfSchedule, postWorkoutDebrief: !bfSchedule.postWorkoutDebrief };
                setBfSchedule(next);
                await persistPatch({ bodyForgeSchedule: next }, 'Body Forge schedule saved');
              }}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                bfSchedule.postWorkoutDebrief
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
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
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold disabled:opacity-50"
            >
              {sendingBfNow ? 'Sending...' : "Send Today's Workout"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-xs text-[var(--text-muted)] block">Morning Brief Time</span>
            <input
              type="time"
              value={bfSchedule.morningTime}
              onChange={(e) => setBfSchedule((p) => ({ ...p, morningTime: e.target.value }))}
              onBlur={() => persistPatch({ bodyForgeSchedule: bfSchedule }, 'Morning brief time saved')}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono tabular-nums text-base text-[var(--text-primary)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-[var(--text-muted)] block">Evening Missed Check Time</span>
            <input
              type="time"
              value={bfSchedule.eveningCheckTime}
              onChange={(e) => setBfSchedule((p) => ({ ...p, eveningCheckTime: e.target.value }))}
              onBlur={() => persistPatch({ bodyForgeSchedule: bfSchedule }, 'Evening check time saved')}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono tabular-nums text-base text-[var(--text-primary)]"
            />
          </label>
        </div>
      </div>

      {/* Phase A6: Morning & Good Night Routines + >=7h Sleep Schedule */}
      <div
        data-testid="telegram-routines-panel"
        className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-[var(--text-primary)]">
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
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold tabular-nums"
            >
              Accept Recommended ({routineRec.recommendedWakeHHMM} / {routineRec.recommendedBedtimeHHMM})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="space-y-1">
            <span className="text-xs text-[var(--text-muted)] block">Wake Time</span>
            <input
              type="time"
              data-testid="telegram-routine-wake"
              value={routineState.wakeTimeHHMM || '06:30'}
              onChange={(e) => setRoutineState((p) => ({ ...p, wakeTimeHHMM: e.target.value }))}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono tabular-nums text-base text-[var(--text-primary)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-[var(--text-muted)] block">Bedtime (&gt;=7h rest)</span>
            <input
              type="time"
              data-testid="telegram-routine-bed"
              value={routineState.bedtimeHHMM || '22:30'}
              onChange={(e) => setRoutineState((p) => ({ ...p, bedtimeHHMM: e.target.value }))}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono tabular-nums text-base text-[var(--text-primary)]"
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
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold transition-colors"
            >
              {savingRoutine ? 'Saving...' : 'Save Sleep Schedule'}
            </button>
          </div>
        </div>

        {routineRec?.reasoning && (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {routineRec.reasoning}
          </p>
        )}
      </div>

      {/* Two-Way Bot Command Quick Reference */}
      <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)] shrink-0">
          <Terminal className="w-4 h-4 text-[var(--accent)]" />
          <span>Two-Way Commands:</span>
        </div>
        <div className="font-mono text-xs text-[var(--text-muted)] leading-relaxed">
          <code>/today</code> · <code>/plan</code> · <code>/workout</code> · <code>/events</code> · <code>/timer</code> · <code>/status</code> · <code>/encourage</code> · <code>/ring</code> · <code>/mute</code> · or message naturally with <code>/cs</code> / <code>/forge</code> / <code>/cal</code>
        </div>
      </div>

      {loading && (
        <div className="text-xs text-[var(--text-muted)]">Syncing Telegram status...</div>
      )}
    </div>
  );
}
