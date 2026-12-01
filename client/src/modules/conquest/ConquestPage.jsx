import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Flag,
  Lock,
  CheckCircle2,
  ArrowRight,
  Bell,
  Sparkles,
  Layers,
  Target,
  Briefcase,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import ConquestTracksTab from './ConquestTracksTab';
import MetaAdsPipelineTab from './MetaAdsPipelineTab';
import MetaAdsJobsPricingTab from './MetaAdsJobsPricingTab';
import MetaAdsTemplatesTab from './MetaAdsTemplatesTab';
import VenturePlaybookCapacityTab from './VenturePlaybookCapacityTab';

const TABS = [
  { id: 'tracks', label: 'Tracks & Phases', icon: Layers },
  { id: 'pipeline', label: 'Meta AI Ads Pipeline', icon: Target },
  { id: 'jobs', label: 'Jobs, Pricing & Rules', icon: Briefcase },
  { id: 'templates', label: 'Templates', icon: FileText },
  { id: 'playbook', label: 'Playbook, Rebase & Capacity', icon: Flag },
];

const STATUS_BADGE = {
  active: 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]',
  ready: 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]',
  locked: 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]',
  done: 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-text)]',
};

export default function ConquestPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('tracks');
  const [selectedTrackId, setSelectedTrackId] = useState(null);
  const [confirmCompleteTrack, setConfirmCompleteTrack] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const res = await api.get('/conquest/overview');
      const d = res.data?.data || null;
      setData(d);
      setError(null);
      if (d?.tracks?.length) {
        setSelectedTrackId((prev) => {
          if (prev && d.tracks.some((t) => String(t._id) === String(prev))) return prev;
          return d.activeExclusiveTrackId || String(d.tracks[0]._id);
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load Conquest workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleConfirmComplete = async () => {
    if (!confirmCompleteTrack) return;
    setBusyAction(true);
    try {
      const res = await api.post(`/conquest/tracks/${confirmCompleteTrack._id}/complete`, {
        confirmed: true,
      });
      const alertMsg = res.data?.data?.alert?.message;
      toast.success(
        alertMsg
          ? `${confirmCompleteTrack.name} marked done. ${alertMsg}`
          : `${confirmCompleteTrack.name} marked done.`
      );
      setConfirmCompleteTrack(null);
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not complete track.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAcceptTrack = async (trackId, trackName) => {
    setBusyAction(true);
    try {
      const res = await api.post(`/conquest/tracks/${trackId}/accept`, {});
      const count = res.data?.data?.scheduledStepsCount || 0;
      toast.success(
        `${trackName} is now active! ${count} steps scheduled onto your Calendar under Tracks.`
      );
      setSelectedTrackId(String(trackId));
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not accept track.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeferTrack = async (trackId, trackName) => {
    setBusyAction(true);
    try {
      await api.post(`/conquest/tracks/${trackId}/defer`);
      toast.success(`${trackName} stays Ready — accept it whenever you are ready.`);
      await loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not defer track.');
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-[var(--text-muted)]">
        Loading Conquest tracks &amp; pipeline...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-[14px] border border-[var(--danger-border)] bg-[var(--danger-soft)] text-sm text-[var(--danger)]">
        {error || 'Conquest workspace unavailable.'}
      </div>
    );
  }

  const tracks = data.tracks || [];
  const selectedTrack =
    tracks.find((t) => String(t._id) === String(selectedTrackId)) || tracks[0] || null;
  const primaryCs = data.primaryCs;
  const pendingAlerts = data.pendingAlerts || [];

  return (
    <div data-testid="conquest-page" className="space-y-6 animate-fade-in">
      {/* Ready-Track Alert Banner (Accept / Not yet) */}
      {pendingAlerts.map((alert) => (
        <div
          key={alert.trackId}
          data-testid="conquest-ready-alert"
          className="rounded-[14px] border border-[var(--warning-border)] bg-[var(--warning-soft)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-[var(--warning)] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[var(--text-primary)]">{alert.message}</div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Accepting activates {alert.trackName} and schedules its steps onto your Calendar
                under the Tracks category.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => handleAcceptTrack(alert.trackId, alert.trackName)}
              className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold disabled:opacity-50"
            >
              Accept
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => handleDeferTrack(alert.trackId, alert.trackName)}
              className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
            >
              Not yet
            </button>
          </div>
        </div>
      ))}

      {/* Header + Read-Only Primary CS Roadmap Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
            <Flag className="w-4 h-4 shrink-0" />
            <span>Conquest · Exclusive Goal Tracks &amp; Meta AI Ads Engine</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            One Active Conquest At A Time.
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Your full-stack CS roadmap always runs in parallel. Exclusive tracks (Meta AI Ads,
            Perfume E-commerce) run strictly one at a time — finish one, review the alert, and
            explicitly Accept the next.
          </p>
        </div>

        {/* Always-on Primary Track (Read-only summary linking to /cs) */}
        <div
          data-testid="conquest-primary-cs-card"
          className="lg:col-span-5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)]">
                <Sparkles className="w-3.5 h-3.5" />
                Primary Track · Always On (Read-Only)
              </span>
              <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                Streak {primaryCs?.csStreak || 0}d
              </span>
            </div>
            <div className="font-display text-base font-semibold text-[var(--text-primary)]">
              {primaryCs?.name || 'CS / Full-Stack Roadmap'}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {primaryCs?.activeStageTitle}
              {primaryCs?.totalStages > 0
                ? ` · ${primaryCs.passedStages}/${primaryCs.totalStages} stages passed`
                : ''}
            </p>
          </div>
          <Link
            to={primaryCs?.route || '/cs'}
            className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-between gap-2"
          >
            <span>Open Full-Stack CS Track</span>
            <ArrowRight className="w-4 h-4 text-[var(--accent)]" />
          </Link>
        </div>
      </div>

      {/* Exclusive Track Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tracks.map((track) => {
          const isSelected = selectedTrack && String(selectedTrack._id) === String(track._id);
          return (
            <div
              key={track._id}
              data-testid={`conquest-track-card-${track.slug}`}
              className={`rounded-[14px] border p-5 transition-colors space-y-3 ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTrackId(String(track._id))}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-semibold text-[var(--text-primary)]">
                      {track.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-[6px] border text-[11px] font-semibold capitalize ${
                        STATUS_BADGE[track.status] || STATUS_BADGE.locked
                      }`}
                    >
                      {track.status === 'locked' && <Lock className="w-3 h-3 inline mr-1 -mt-0.5" />}
                      {track.status}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                    {track.description}
                  </p>
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                  <span>
                    {track.doneSteps}/{track.totalSteps} steps ({track.doneRequiredStepsCount}/
                    {track.requiredStepsCount} required)
                  </span>
                  <span>{track.progressPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all"
                    style={{ width: `${track.progressPct}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedTrackId(String(track._id))}
                  className="min-h-[40px] px-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-semibold text-[var(--text-primary)]"
                >
                  {isSelected ? 'Viewing Phases' : 'Inspect Track'}
                </button>

                {track.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => setConfirmCompleteTrack(track)}
                    className="min-h-[40px] px-3.5 rounded-[8px] border border-[var(--success-border)] bg-[var(--success-soft)] text-xs font-semibold text-[var(--success)] inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark Complete
                  </button>
                )}

                {track.status === 'ready' && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleAcceptTrack(track._id, track.name)}
                    className="min-h-[40px] px-3.5 rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold"
                  >
                    Accept to Start
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Track Playbook Details Strip */}
      {selectedTrack && (selectedTrack.offerText || selectedTrack.timeBudget) && (
        <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          {selectedTrack.offerText && (
            <div className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-1">
              <div className="font-semibold text-[var(--accent-text)]">Offer</div>
              <p className="text-[var(--text-primary)] leading-relaxed">{selectedTrack.offerText}</p>
            </div>
          )}
          {selectedTrack.timeBudget && (
            <div className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-1">
              <div className="font-semibold text-[var(--text-secondary)]">Time Budget</div>
              <p className="text-[var(--text-primary)] leading-relaxed">{selectedTrack.timeBudget}</p>
            </div>
          )}
          {selectedTrack.realisticTarget && (
            <div className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-1">
              <div className="font-semibold text-[var(--text-secondary)]">Realistic Target</div>
              <p className="text-[var(--text-primary)] leading-relaxed">
                {selectedTrack.realisticTarget}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Conquest sections"
        className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] px-4 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      {activeTab === 'tracks' && (
        <ConquestTracksTab
          track={selectedTrack}
          todayKey={data.todayKey}
          dailyLogs={data.dailyLogs}
          onRefresh={loadOverview}
        />
      )}

      {activeTab === 'pipeline' && (
        <MetaAdsPipelineTab
          todayPanel={data.todayPanel}
          funnel={data.funnel}
          leads={data.leads}
          metaTrackId={data.metaTrackId}
          todayKey={data.todayKey}
          onRefresh={loadOverview}
        />
      )}

      {activeTab === 'jobs' && (
        <MetaAdsJobsPricingTab
          jobs={data.jobs}
          priceMenu={data.priceMenu}
          pinnedRules={data.pinnedRules}
          treasuryFeed={data.treasuryFeed}
          treasuryEnabled={data.treasuryEnabled}
          onRefresh={loadOverview}
        />
      )}

      {activeTab === 'templates' && (
        <MetaAdsTemplatesTab templates={data.templates} onRefresh={loadOverview} />
      )}

      {activeTab === 'playbook' && (
        <VenturePlaybookCapacityTab
          activeTrack={selectedTrack}
          todayKey={data.todayKey}
          onRefresh={loadOverview}
        />
      )}

      {/* Confirm Manual Track Completion Modal */}
      {confirmCompleteTrack && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
        >
          <div className="w-full max-w-md rounded-[16px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[var(--warning)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Mark &quot;{confirmCompleteTrack.name}&quot; complete?
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  This marks {confirmCompleteTrack.name} as Done and unlocks the next exclusive
                  track as Ready. The next track will NOT auto-start until you click Accept.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmCompleteTrack(null)}
                className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleConfirmComplete}
                className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold disabled:opacity-50"
              >
                {busyAction ? 'Completing...' : 'Confirm Mark Complete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
