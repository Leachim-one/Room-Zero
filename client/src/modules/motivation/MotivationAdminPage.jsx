import React, { useEffect, useState, useCallback } from 'react';
import { Navigate, Link } from 'react-router-dom';
import {
  Flame,
  Plus,
  Trash2,
  Lock,
  Globe,
  Send,
  ShieldCheck,
  Smartphone,
  Settings,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { PageHeader, Card, Chip } from '../../components/ui';
import { MOTIVATION_CHANGED_EVENT } from './TodaysWhyWidget';
import MotivationVaultWisdomPanel from './MotivationVaultWisdomPanel';

const TOKENS = ['{name}', '{dad}', '{mom}', '{goal}', '{streak}', '{next_step}'];

const MODULES = [
  'all',
  'meta_ads',
  'cs',
  'bodyforge',
  'igbo',
  'library',
  'treasury',
  'scent_lab',
];

const TRIGGERS = [
  'morning',
  'pre_block',
  'track_step',
  'bf_start',
  'bf_mid',
  'bf_finish',
  'bf_missed',
  'comeback',
  'checkpoint_hit',
  'checkpoint_missed',
  'friday_checkpoint',
  'deposit',
  'evening',
  'igbo',
  'saving_win',
  'spend_log',
  'chapter_done',
  'name',
  'why_dad',
  'why_mom',
  'identity',
  'recovery',
  'heavy_check',
];

export default function MotivationAdminPage() {
  const toast = useToast();
  const [tab, setTab] = useState('anchors'); // 'anchors' | 'messages' | 'preview'
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState(null);
  const [anchors, setAnchors] = useState([]);
  const [messages, setMessages] = useState([]);

  // Anchor form
  const [anchorKey, setAnchorKey] = useState('');
  const [anchorTitle, setAnchorTitle] = useState('');
  const [anchorText, setAnchorText] = useState('');
  const [anchorPrivacy, setAnchorPrivacy] = useState('private');

  // Message form
  const [msgText, setMsgText] = useState('');
  const [msgModule, setMsgModule] = useState('all');
  const [msgTrigger, setMsgTrigger] = useState('morning');
  const [msgIntensity, setMsgIntensity] = useState(2);
  const [msgPrivacy, setMsgPrivacy] = useState('normal');
  const [filterModule, setFilterModule] = useState('all');

  // Preview state
  const [previewTrigger, setPreviewTrigger] = useState('why_dad');
  const [previewModule, setPreviewModule] = useState('all');
  const [previewResult, setPreviewResult] = useState(null);
  const [testingTrigger, setTestingTrigger] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [sRes, aRes, mRes] = await Promise.all([
        api.get('/motivation/settings'),
        api.get('/motivation/anchors'),
        api.get('/motivation/messages'),
      ]);
      setSettings(sRes.data?.data?.settings || null);
      setAnchors(aRes.data?.data?.anchors || []);
      setMessages(mRes.data?.data?.messages || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load Motivation Admin.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddAnchor = async (e) => {
    e.preventDefault();
    if (!anchorKey.trim() || !anchorText.trim()) return;
    try {
      await api.post('/motivation/anchors', {
        key: anchorKey.trim().toLowerCase().replace(/\s+/g, '_'),
        title: anchorTitle.trim() || anchorKey.trim(),
        text: anchorText.trim(),
        privacy: anchorPrivacy,
      });
      setAnchorKey('');
      setAnchorTitle('');
      setAnchorText('');
      toast.success('Why anchor saved.');
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Could not add anchor.');
    }
  };

  const handleToggleAnchor = async (anchor, patch) => {
    try {
      await api.put(`/motivation/anchors/${anchor.id}`, patch);
      await loadAll();
      window.dispatchEvent(new CustomEvent(MOTIVATION_CHANGED_EVENT));
    } catch (err) {
      toast.error(err.message || 'Could not update anchor.');
    }
  };

  const handleDeleteAnchor = async (id) => {
    try {
      await api.delete(`/motivation/anchors/${id}`);
      toast.success('Anchor removed.');
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Could not delete anchor.');
    }
  };

  const handleAddMessage = async (e) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    try {
      await api.post('/motivation/messages', {
        text: msgText.trim(),
        triggers: [msgTrigger],
        module: msgModule,
        intensity: Number(msgIntensity),
        privacy: msgPrivacy,
      });
      setMsgText('');
      toast.success('Motivation message added.');
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Could not add message.');
    }
  };

  const handleToggleMessage = async (msg, patch) => {
    try {
      await api.put(`/motivation/messages/${msg.id}`, patch);
      await loadAll();
      window.dispatchEvent(new CustomEvent(MOTIVATION_CHANGED_EVENT));
    } catch (err) {
      toast.error(err.message || 'Could not update message.');
    }
  };

  const handleDeleteMessage = async (id) => {
    try {
      await api.delete(`/motivation/messages/${id}`);
      toast.success('Message deleted.');
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Could not delete message.');
    }
  };

  const handleRunPreview = async () => {
    try {
      const sample = messages.find((m) => m.triggers?.includes(previewTrigger)) || messages[0];
      const res = await api.post('/motivation/preview', {
        messageId: sample?.id,
        trigger: previewTrigger,
        module: previewModule,
      });
      setPreviewResult(res.data?.data || null);
    } catch (err) {
      toast.error(err.message || 'Preview failed.');
    }
  };

  const handleSendTest = async () => {
    setTestingTrigger(true);
    try {
      const res = await api.post('/motivation/trigger', {
        trigger: previewTrigger,
        module: previewModule,
        channels: ['inApp'],
        bypassQuietHours: true,
        bypassCap: true,
      });
      const d = res.data?.data;
      if (d?.delivered) {
        toast.success('Test motivation delivered to your In-App Notification Center.');
        window.dispatchEvent(new CustomEvent(MOTIVATION_CHANGED_EVENT));
      } else {
        toast.info(`Not delivered: ${d?.reason || 'no eligible message within 14d'}`);
      }
    } catch (err) {
      toast.error(err.message || 'Trigger failed.');
    } finally {
      setTestingTrigger(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
        Loading Motivation Engine…
      </div>
    );
  }

  if (settings && !settings.enabled) {
    toast.info('Motivation Engine is turned off. Enable it in Settings.');
    return <Navigate to="/" replace />;
  }

  const visibleMessages =
    filterModule === 'all'
      ? messages
      : messages.filter((m) => m.module === filterModule);

  return (
    <div data-testid="motivation-admin-page" className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      <PageHeader
        eyebrow="Motivation Engine"
        title="Why Anchors & Message Library"
        subtitle="Edit your personal anchors, add or disable reminders, and verify lock-screen privacy."
        actions={
          <Link
            to="/settings"
            className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 no-underline"
          >
            <Settings className="w-4 h-4" />
            <span>Engine Settings</span>
          </Link>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          ['anchors', `Why Anchors (${anchors.length})`],
          ['messages', `Messages Library (${messages.length})`],
          ['preview', 'Lock-Screen Preview & Test'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-testid={`motivation-tab-${id}`}
            onClick={() => setTab(id)}
            className={`min-h-[44px] px-4 py-2 rounded-[10px] border text-xs font-semibold transition-colors ${
              tab === id
                ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Why Anchors */}
      {tab === 'anchors' && (
        <div className="space-y-4">
          <Card padding="md" className="space-y-4">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Add a Why Anchor
            </h2>
            <form onSubmit={handleAddAnchor} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Key (e.g. family_home)"
                value={anchorKey}
                onChange={(e) => setAnchorKey(e.target.value)}
                required
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              />
              <input
                type="text"
                placeholder="Short title"
                value={anchorTitle}
                onChange={(e) => setAnchorTitle(e.target.value)}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              />
              <textarea
                rows={2}
                placeholder="Write your anchor in your own words…"
                value={anchorText}
                onChange={(e) => setAnchorText(e.target.value)}
                required
                className="sm:col-span-2 p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              />
              <div className="flex items-center gap-2">
                <select
                  value={anchorPrivacy}
                  onChange={(e) => setAnchorPrivacy(e.target.value)}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  <option value="private">Private (In-app only, never lock screen)</option>
                  <option value="normal">Normal</option>
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Anchor</span>
                </button>
              </div>
            </form>
          </Card>

          <div className="space-y-2.5">
            {anchors.map((a) => (
              <div
                key={a.id}
                data-testid={`anchor-row-${a.key}`}
                className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-[var(--text-primary)]">
                      {a.title || a.key}
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {`{${a.key}}`}
                    </span>
                    <Chip tone={a.privacy === 'private' ? 'warning' : 'neutral'}>
                      {a.privacy === 'private' ? 'Private · In-app only' : 'Normal'}
                    </Chip>
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{a.text}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleAnchor(a, {
                        privacy: a.privacy === 'private' ? 'normal' : 'private',
                      })
                    }
                    className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5"
                  >
                    {a.privacy === 'private' ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                    <span>{a.privacy === 'private' ? 'Private' : 'Normal'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleAnchor(a, { enabled: !a.enabled })}
                    className={`min-h-[44px] px-3 rounded-[10px] border text-xs font-semibold ${
                      a.enabled
                        ? 'bg-[var(--success-tint)] border-[var(--success-border)] text-[var(--success-text)]'
                        : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {a.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  {!a.isSeed && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAnchor(a.id)}
                      aria-label={`Delete ${a.key}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] text-[var(--danger-text)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Messages Library */}
      {tab === 'messages' && (
        <div className="space-y-4">
          <Card padding="md" className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Add Custom Message
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => setMsgText((prev) => `${prev}${prev ? ' ' : ''}${tok}`)}
                  className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-mono text-xs text-[var(--accent-text)]"
                >
                  + {tok}
                </button>
              ))}
            </div>
            <form onSubmit={handleAddMessage} className="space-y-3">
              <textarea
                rows={2}
                placeholder="Write a motivation message using optional tokens like {name} or {next_step}…"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                required
                className="w-full p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select
                  value={msgTrigger}
                  onChange={(e) => setMsgTrigger(e.target.value)}
                  className="min-h-[44px] px-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  {TRIGGERS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  value={msgModule}
                  onChange={(e) => setMsgModule(e.target.value)}
                  className="min-h-[44px] px-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  {MODULES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={msgIntensity}
                  onChange={(e) => setMsgIntensity(Number(e.target.value))}
                  className="min-h-[44px] px-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  <option value={1}>1 — Calm</option>
                  <option value={2}>2 — Steady</option>
                  <option value={3}>3 — Fire</option>
                </select>
                <select
                  value={msgPrivacy}
                  onChange={(e) => setMsgPrivacy(e.target.value)}
                  className="min-h-[44px] px-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  <option value="normal">Normal</option>
                  <option value="private">Private</option>
                </select>
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Message</span>
              </button>
            </form>
          </Card>

          <div className="flex flex-wrap items-center gap-1.5">
            {MODULES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterModule(m)}
                className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold ${
                  filterModule === m
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {visibleMessages.map((m) => (
              <div
                key={m.id}
                className={`p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !m.enabled ? 'opacity-60' : ''
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] font-mono text-[var(--text-secondary)]">
                      {m.triggers.join(', ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                      {m.module}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[var(--accent-tint)] text-[var(--accent-text)] font-semibold">
                      Intensity {m.intensity}
                    </span>
                    {m.privacy === 'private' && <Chip tone="warning">Private</Chip>}
                    <span className="inline-flex items-center gap-1 text-[var(--text-muted)] font-mono">
                      <ThumbsUp className="w-3 h-3" /> {m.thumbs_up || 0}
                      <ThumbsDown className="w-3 h-3 ml-1" /> {m.thumbs_down || 0}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed">{m.text}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleMessage(m, { enabled: !m.enabled })}
                    className={`min-h-[44px] px-3 rounded-[10px] border text-xs font-semibold ${
                      m.enabled
                        ? 'bg-[var(--success-tint)] border-[var(--success-border)] text-[var(--success-text)]'
                        : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {m.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  {!m.isSeed && (
                    <button
                      type="button"
                      onClick={() => handleDeleteMessage(m.id)}
                      aria-label="Delete message"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] text-[var(--danger-text)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Live Lock-Screen Preview & Test */}
      {tab === 'preview' && (
        <Card padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={previewTrigger}
              onChange={(e) => setPreviewTrigger(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            >
              {TRIGGERS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={previewModule}
              onChange={(e) => setPreviewModule(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            >
              {MODULES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleRunPreview}
              className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4 text-[var(--success)]" />
              <span>Preview Privacy Split</span>
            </button>
            <button
              type="button"
              disabled={testingTrigger}
              onClick={handleSendTest}
              className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              <span>{testingTrigger ? 'Sending…' : 'Send Test to Inbox'}</span>
            </button>
          </div>

          {previewResult && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  <Smartphone className="w-4 h-4" />
                  <span>Lock-Screen / Push Payload</span>
                </div>
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  {previewResult.lockScreenTitle}
                </div>
                <p className="text-sm text-[var(--text-secondary)]">
                  {previewResult.lockScreenBody}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-tint)] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)]">
                  <Flame className="w-4 h-4" />
                  <span>Inside Authenticated App</span>
                </div>
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  {previewResult.inAppTitle}
                </div>
                <p className="text-sm text-[var(--text-primary)]">
                  {previewResult.inAppBody}
                </p>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* P2 Encrypted Reasons Vault & Wisdom Library (@thepawnwise note importer) */}
      <MotivationVaultWisdomPanel />
    </div>
  );
}
