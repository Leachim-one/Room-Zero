import React, { useState } from 'react';
import {
  Plus,
  Download,
  Upload,
  CheckCircle2,
  Clock,
  Trash2,
  Send,
  LayoutGrid,
  List,
  Info,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const LEAD_CHANNELS = ['Instagram', 'WhatsApp', 'email', 'Upwork', 'Fiverr'];
const LEAD_STATUSES = [
  'found',
  'messaged',
  'replied',
  'preview sent',
  'quoted',
  'deposit paid',
  'delivered',
  'balance paid',
  'lost',
];

export default function MetaAdsPipelineTab({
  todayPanel,
  funnel,
  leads = [],
  metaTrackId,
  todayKey,
  onRefresh,
}) {
  const toast = useToast();
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'board'
  const [statusFilter, setStatusFilter] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [newLead, setNewLead] = useState({
    business: '',
    niche: '',
    channel: 'Instagram',
    observation: '',
    status: 'found',
    date_messaged: '',
    notes: '',
  });

  const handleAdjustDmCounter = async (delta) => {
    try {
      await api.put('/conquest/daily-log', {
        track_id: metaTrackId,
        date: todayKey,
        incrementMessages: delta,
      });
      toast.success(delta > 0 ? `Logged +${delta} manual DM${delta > 1 ? 's' : ''}.` : 'Counter adjusted.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update DM counter.');
    }
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    if (!newLead.business.trim()) {
      toast.error('Business name is required.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/conquest/leads', {
        ...newLead,
        date_messaged: newLead.date_messaged || null,
      });
      setNewLead({
        business: '',
        niche: '',
        channel: 'Instagram',
        observation: '',
        status: 'found',
        date_messaged: '',
        notes: '',
      });
      setShowAddForm(false);
      toast.success('Lead added.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create lead.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (lead, nextStatus) => {
    try {
      await api.patch(`/conquest/leads/${lead._id}`, { status: nextStatus });
      toast.success(
        nextStatus === 'messaged'
          ? 'Marked messaged — Day 3 & Day 7 follow-ups added to Calendar.'
          : `Status updated to "${nextStatus}".`
      );
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update lead.');
    }
  };

  const handleToggleFollowup = async (leadId, dayOffset, done) => {
    try {
      await api.patch(`/conquest/leads/${leadId}/followups/${dayOffset}`, { done });
      toast.success(done ? `Day ${dayOffset} follow-up completed.` : 'Follow-up reopened.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update follow-up.');
    }
  };

  const handleDeleteLead = async (leadId) => {
    try {
      await api.delete(`/conquest/leads/${leadId}`);
      toast.success('Lead deleted.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete lead.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get('/conquest/leads/export.csv', { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `meta-ads-leads-${todayKey}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Leads exported to CSV.');
    } catch {
      toast.error('CSV export failed.');
    }
  };

  const handleImportCsv = async (e) => {
    e.preventDefault();
    if (!csvText.trim()) {
      toast.error('Paste CSV content first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/conquest/leads/import', { csv: csvText });
      const count = res.data?.data?.importedCount || 0;
      toast.success(`Imported ${count} lead${count === 1 ? '' : 's'}.`);
      setCsvText('');
      setShowImport(false);
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'CSV import failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredLeads =
    statusFilter === 'all' ? leads : leads.filter((l) => l.status === statusFilter);

  const dmGoal = todayPanel?.dmGoal || 15;
  const dmsSentToday = todayPanel?.dmsSentToday || 0;
  const dmPct = Math.min(100, Math.round((dmsSentToday / dmGoal) * 100));

  return (
    <div className="space-y-6">
      {/* Today Panel */}
      <section
        data-testid="meta-ads-today-panel"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Today Panel · {todayPanel?.date || todayKey}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {todayPanel?.manualOnlyNote || 'Manual tracking only — you send, the app tracks.'}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-mono tabular-nums text-[var(--text-secondary)]">
            {todayPanel?.unmessagedLeadsCount || 0} unmessaged leads ready
          </span>
        </div>

        {/* Send 15 DMs Counter */}
        <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Send className="w-4 h-4 text-[var(--accent)]" />
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                Send {dmGoal} DMs
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-[var(--accent-text)]">
                {dmsSentToday} / {dmGoal}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAdjustDmCounter(1)}
                className="min-h-[44px] px-3.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold"
              >
                +1 DM Sent
              </button>
              <button
                type="button"
                onClick={() => handleAdjustDmCounter(5)}
                className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]"
              >
                +5
              </button>
              {dmsSentToday > 0 && (
                <button
                  type="button"
                  onClick={() => handleAdjustDmCounter(-1)}
                  className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)]"
                >
                  -1
                </button>
              )}
            </div>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all"
              style={{ width: `${dmPct}%` }}
            />
          </div>
        </div>

        {/* Follow-ups due today / overdue */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[var(--warning)]" />
            Follow-ups Due ({todayPanel?.followupsDue?.length || 0})
          </div>
          {!todayPanel?.followupsDue?.length ? (
            <p className="text-xs text-[var(--text-muted)]">
              No Day 3 or Day 7 follow-ups overdue or due today.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {todayPanel.followupsDue.map((fu) => (
                <div
                  key={`${fu.leadId}-${fu.dayOffset}`}
                  className="flex items-center justify-between gap-2 p-3 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)]/40 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] truncate">
                      Day {fu.dayOffset} · {fu.business}
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      {fu.channel} · Due {fu.dueDate}
                      {fu.overdue ? ' (overdue)' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleFollowup(fu.leadId, fu.dayOffset, true)}
                    className="min-h-[40px] px-3 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] shrink-0"
                  >
                    Mark Done
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Funnel vs Planning Assumption */}
      <section
        data-testid="meta-ads-funnel"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Pipeline Funnel (Real Data vs Playbook Baseline)
          </h3>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-xs font-semibold text-[var(--text-primary)]">
            <Info className="w-3.5 h-3.5 text-[var(--warning)]" />
            {funnel?.planningAssumption?.label || 'Planning assumption, not data'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            {
              label: 'Messages',
              actual: funnel?.actual?.messages ?? 0,
              assumption: funnel?.planningAssumption?.messages?.display || '~300',
            },
            {
              label: 'Replies',
              actual: funnel?.actual?.replies ?? 0,
              assumption: funnel?.planningAssumption?.replies?.display || '15 to 30',
            },
            {
              label: 'Previews',
              actual: funnel?.actual?.previews ?? 0,
              assumption: funnel?.planningAssumption?.previewsOrQuotes?.display || '5 to 8',
            },
            {
              label: 'Quotes',
              actual: funnel?.actual?.quotes ?? 0,
              assumption: funnel?.planningAssumption?.previewsOrQuotes?.display || '5 to 8',
            },
            {
              label: 'Deposits',
              actual: funnel?.actual?.deposits ?? 0,
              assumption: funnel?.planningAssumption?.payingClients?.display || '1 to 3',
            },
            {
              label: 'Paid',
              actual: funnel?.actual?.paid ?? 0,
              assumption: funnel?.planningAssumption?.payingClients?.display || '1 to 3',
            },
          ].map((stage) => (
            <div
              key={stage.label}
              className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1"
            >
              <div className="text-xs font-medium text-[var(--text-secondary)]">{stage.label}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {stage.actual}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Assumption: {stage.assumption}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          {funnel?.planningAssumption?.note} Real reply rate so far:{' '}
          <strong className="font-mono text-[var(--text-primary)]">{funnel?.replyRatePct ?? 0}%</strong>.
        </p>
      </section>

      {/* Leads Toolbar */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Leads ({leads.length})
            </h3>
            <div className="inline-flex rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`min-h-[36px] px-3 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1.5 ${
                  viewMode === 'table'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={`min-h-[36px] px-3 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1.5 ${
                  viewMode === 'board'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Board
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Lead
            </button>
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Add Lead Form */}
        {showAddForm && (
          <form
            onSubmit={handleCreateLead}
            className="p-4 rounded-[12px] border border-[var(--accent-border)] bg-[var(--bg-inset)] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Business name *"
                value={newLead.business}
                onChange={(e) => setNewLead((p) => ({ ...p, business: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
              <input
                type="text"
                placeholder="Niche (e.g. Boutique, Solar, Food)"
                value={newLead.niche}
                onChange={(e) => setNewLead((p) => ({ ...p, niche: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
              <select
                value={newLead.channel}
                onChange={(e) => setNewLead((p) => ({ ...p, channel: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              >
                {LEAD_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={newLead.status}
                onChange={(e) => setNewLead((p) => ({ ...p, status: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              placeholder="One specific observation about their ads (hook, offer, landing page...)"
              value={newLead.observation}
              onChange={(e) => setNewLead((p) => ({ ...p, observation: e.target.value }))}
              className="w-full min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="date"
                value={newLead.date_messaged}
                onChange={(e) => setNewLead((p) => ({ ...p, date_messaged: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
              <input
                type="text"
                placeholder="Notes (optional)"
                value={newLead.notes}
                onChange={(e) => setNewLead((p) => ({ ...p, notes: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold"
              >
                {submitting ? 'Saving...' : 'Save Lead'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* CSV Import */}
        {showImport && (
          <form
            onSubmit={handleImportCsv}
            className="p-4 rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-inset)] space-y-3"
          >
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Paste CSV (headers: business,niche,channel,observation,status,date_messaged,notes)
            </div>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`business,niche,channel,observation,status,date_messaged,notes\nLagos Glow,Boutique,Instagram,Current reel has no captions,messaged,2026-12-05,Active Meta advertiser`}
              className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-xs text-[var(--text-primary)]"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold"
              >
                {submitting ? 'Importing...' : 'Import Leads'}
              </button>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
              >
                Close
              </button>
            </div>
          </form>
        )}

        {/* Filter Chips */}
        {viewMode === 'table' && (
          <div className="flex flex-wrap gap-1.5">
            {['all', ...LEAD_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[36px] px-2.5 rounded-[8px] border text-xs font-medium capitalize ${
                  statusFilter === st
                    ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}

        {/* List View */}
        {viewMode === 'table' ? (
          filteredLeads.length === 0 ? (
            <div className="p-6 text-center rounded-[12px] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
              No leads here yet. Add your first prospect with one specific observation about their ads.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredLeads.map((lead) => (
                <div
                  key={lead._id}
                  className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)]">
                        {lead.business}
                        {lead.niche && (
                          <span className="ml-2 text-xs font-normal text-[var(--text-muted)]">
                            · {lead.niche}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {lead.channel}
                        {lead.date_messaged ? ` · Messaged ${lead.date_messaged}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={lead.status}
                        aria-label={`Status for ${lead.business}`}
                        onChange={(e) => handleStatusChange(lead, e.target.value)}
                        className="min-h-[40px] px-2.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] capitalize"
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDeleteLead(lead._id)}
                        aria-label={`Delete ${lead.business}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {lead.observation && (
                    <p className="text-xs text-[var(--text-primary)] bg-[var(--bg-surface)] px-3 py-2 rounded-[8px] border border-[var(--border-subtle)]">
                      <strong>Observation:</strong> {lead.observation}
                    </p>
                  )}

                  {lead.followups?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {lead.followups.map((fu) => (
                        <button
                          key={fu.dayOffset}
                          type="button"
                          onClick={() => handleToggleFollowup(lead._id, fu.dayOffset, !fu.doneAt)}
                          className={`min-h-[36px] px-2.5 rounded-[8px] border text-xs font-medium inline-flex items-center gap-1.5 ${
                            fu.doneAt
                              ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)] line-through'
                              : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Day {fu.dayOffset}: {fu.dueDate}
                        </button>
                      ))}
                    </div>
                  )}

                  {lead.notes && (
                    <div className="text-xs text-[var(--text-muted)]">Notes: {lead.notes}</div>
                  )}
                </div>
              ))}
            </div>
          )
        ) : (
          /* Pipeline Board View */
          <div className="overflow-x-auto pb-2">
            <div className="grid grid-flow-col auto-cols-[240px] gap-3">
              {LEAD_STATUSES.map((st) => {
                const colLeads = leads.filter((l) => l.status === st);
                return (
                  <div
                    key={st}
                    className="p-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="capitalize text-[var(--text-primary)]">{st}</span>
                      <span className="font-mono text-[var(--text-muted)]">{colLeads.length}</span>
                    </div>
                    <div className="space-y-2">
                      {colLeads.map((lead) => (
                        <div
                          key={lead._id}
                          className="p-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5 text-xs"
                        >
                          <div className="font-semibold text-[var(--text-primary)]">
                            {lead.business}
                          </div>
                          <div className="text-[var(--text-muted)]">
                            {lead.channel} {lead.niche ? `· ${lead.niche}` : ''}
                          </div>
                          {lead.observation && (
                            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                              {lead.observation}
                            </p>
                          )}
                          <select
                            value={lead.status}
                            onChange={(e) => handleStatusChange(lead, e.target.value)}
                            className="w-full min-h-[36px] px-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs capitalize text-[var(--text-primary)]"
                          >
                            {LEAD_STATUSES.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                      {colLeads.length === 0 && (
                        <div className="text-[11px] text-[var(--text-muted)] py-2">Empty</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
