import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Lock,
  Unlock,
  CheckCircle2,
  ShieldCheck,
  Wallet,
  Plus,
  Save,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const JOB_OFFERS = ['Pilot', 'Starter', '3-pack', 'Monthly', 'tracking check'];
const CURRENCIES = ['NGN', 'USD'];

function formatMoney(amount, currency = 'NGN') {
  const num = Number(amount || 0);
  if (currency === 'USD') {
    return `$${num.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  return `₦${Math.round(num).toLocaleString('en-US')}`;
}

export default function MetaAdsJobsPricingTab({
  jobs = [],
  priceMenu,
  pinnedRules = [],
  treasuryFeed = [],
  treasuryEnabled = false,
  onRefresh,
}) {
  const toast = useToast();
  const [showAddJob, setShowAddJob] = useState(false);
  const [saving, setSaving] = useState(false);
  const [jobForm, setJobForm] = useState({
    client: '',
    offer: 'Starter',
    price: 60000,
    currency: 'NGN',
    deliveryDate: '',
    notes: '',
  });

  const [menuDraft, setMenuDraft] = useState({
    fxRateNgnPerUsd: priceMenu?.fxRateNgnPerUsd || 1400,
    fxReminderNote:
      priceMenu?.fxReminderNote ||
      'Planning rate: NGN 1,400 per USD. Check the live FX rate before quoting.',
    tiers: priceMenu?.tiers || [],
  });
  const [savingMenu, setSavingMenu] = useState(false);

  useEffect(() => {
    if (priceMenu) {
      setMenuDraft({
        fxRateNgnPerUsd: priceMenu.fxRateNgnPerUsd || 1400,
        fxReminderNote: priceMenu.fxReminderNote || '',
        tiers: (priceMenu.tiers || []).map((t) => ({ ...t })),
      });
    }
  }, [priceMenu]);

  const handleCreateJob = async (e) => {
    e.preventDefault();
    if (!jobForm.client.trim()) {
      toast.error('Client name is required.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/conquest/jobs', {
        client: jobForm.client.trim(),
        offer: jobForm.offer,
        price: Number(jobForm.price) || 0,
        currency: jobForm.currency,
        fxRateUsed: Number(menuDraft.fxRateNgnPerUsd) || 1400,
        deliveryDate: jobForm.deliveryDate || null,
        notes: jobForm.notes.trim(),
      });
      setJobForm({
        client: '',
        offer: 'Starter',
        price: 60000,
        currency: 'NGN',
        deliveryDate: '',
        notes: '',
      });
      setShowAddJob(false);
      toast.success('Job created with 50% deposit due.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create job.');
    } finally {
      setSaving(false);
    }
  };

  const handlePatchJob = async (jobId, patch, successMsg) => {
    try {
      await api.patch(`/conquest/jobs/${jobId}`, patch);
      if (successMsg) toast.success(successMsg);
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update blocked.');
    }
  };

  const handleDeleteJob = async (jobId) => {
    try {
      await api.delete(`/conquest/jobs/${jobId}`);
      toast.success('Job deleted.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete job.');
    }
  };

  const handleSaveMenu = async (e) => {
    e.preventDefault();
    setSavingMenu(true);
    try {
      await api.put('/conquest/price-menu', {
        fxRateNgnPerUsd: Number(menuDraft.fxRateNgnPerUsd) || 1400,
        fxReminderNote: menuDraft.fxReminderNote,
        tiers: menuDraft.tiers.map((t, idx) => ({
          key: t.key || `tier_${idx + 1}`,
          label: t.label,
          minNgn: Number(t.minNgn) || 0,
          maxNgn: Number(t.maxNgn) || 0,
          unit: t.unit || 'per video',
          notes: t.notes || '',
        })),
      });
      toast.success('Price menu updated.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update price menu.');
    } finally {
      setSavingMenu(false);
    }
  };

  const handleAddTier = () => {
    setMenuDraft((prev) => ({
      ...prev,
      tiers: [
        ...prev.tiers,
        {
          key: `tier_${Date.now()}`,
          label: 'New Offer Tier',
          minNgn: 50000,
          maxNgn: 100000,
          unit: 'per video',
          notes: '',
        },
      ],
    }));
  };

  const totalTreasuryNaira = treasuryFeed.reduce(
    (sum, item) => sum + Number(item.nairaAmount || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Jobs Ledger */}
      <section
        data-testid="meta-ads-jobs-section"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Client Jobs &amp; Payment Gate ({jobs.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAddJob((v) => !v)}
            className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New Job
          </button>
        </div>

        {showAddJob && (
          <form
            onSubmit={handleCreateJob}
            className="p-4 rounded-[12px] border border-[var(--accent-border)] bg-[var(--bg-inset)] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                placeholder="Client name *"
                value={jobForm.client}
                onChange={(e) => setJobForm((p) => ({ ...p, client: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
              <select
                value={jobForm.offer}
                onChange={(e) => setJobForm((p) => ({ ...p, offer: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              >
                {JOB_OFFERS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                step="100"
                required
                placeholder="Price"
                value={jobForm.price}
                onChange={(e) => setJobForm((p) => ({ ...p, price: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm font-mono tabular-nums text-[var(--text-primary)]"
              />
              <select
                value={jobForm.currency}
                onChange={(e) => setJobForm((p) => ({ ...p, currency: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={jobForm.deliveryDate}
                onChange={(e) => setJobForm((p) => ({ ...p, deliveryDate: e.target.value }))}
                className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                50% Deposit Due Upfront:{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {formatMoney((Number(jobForm.price) || 0) * 0.5, jobForm.currency)}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                >
                  {saving ? 'Creating...' : 'Create Job'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddJob(false)}
                  className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {jobs.length === 0 ? (
          <div className="p-6 text-center rounded-[12px] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            No jobs logged yet. Once a prospect agrees to a 50% deposit, create the job here.
          </div>
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => (
              <div
                key={job._id}
                className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {job.client}
                      </span>
                      <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                        {job.offer}
                      </span>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[var(--text-secondary)] mt-0.5">
                      Total: {formatMoney(job.price, job.currency)} · 50% Deposit:{' '}
                      {formatMoney(job.depositDue, job.currency)}
                      {job.deliveryDate ? ` · Delivery: ${job.deliveryDate}` : ''}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteJob(job._id)}
                    aria-label={`Delete job for ${job.client}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Payment & Rule 4 Clean-Files Gate */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handlePatchJob(
                        job._id,
                        { depositReceived: !job.depositReceived },
                        !job.depositReceived
                          ? 'Deposit recorded and sent to Treasury (category: Meta Ads).'
                          : 'Deposit flag cleared.'
                      )
                    }
                    className={`min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 ${
                      job.depositReceived
                        ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {job.depositReceived ? '50% Deposit Received' : 'Mark 50% Deposit Received'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handlePatchJob(
                        job._id,
                        { balancePaid: !job.balancePaid },
                        !job.balancePaid
                          ? 'Balance marked paid — clean files gate unlocked & sent to Treasury.'
                          : 'Balance status updated.'
                      )
                    }
                    className={`min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 ${
                      job.balancePaid
                        ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {job.balancePaid ? 'Balance Paid' : 'Mark Balance Paid'}
                  </button>

                  <button
                    type="button"
                    disabled={!job.balancePaid}
                    onClick={() =>
                      handlePatchJob(
                        job._id,
                        { cleanFilesReleased: !job.cleanFilesReleased },
                        !job.cleanFilesReleased
                          ? 'Clean files marked released.'
                          : 'Clean files status reverted.'
                      )
                    }
                    title={
                      job.balancePaid
                        ? 'Release clean unwatermarked files'
                        : 'Rule 4: Tick Balance Paid first to unlock clean files'
                    }
                    className={`min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                      job.cleanFilesReleased
                        ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    {job.balancePaid ? (
                      <Unlock className="w-4 h-4" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                    {job.cleanFilesReleased
                      ? 'Clean Files Released'
                      : job.balancePaid
                      ? 'Release Clean Files'
                      : 'Clean Files Locked (Pay Balance First)'}
                  </button>
                </div>

                {/* Revisions & Testimonial */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--text-secondary)]">Revisions used:</span>
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchJob(job._id, {
                          revisionRoundUsed: Math.max(0, (job.revisionRoundUsed || 0) - 1),
                        })
                      }
                      className="min-h-[36px] min-w-[36px] rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono"
                    >
                      -
                    </button>
                    <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {job.revisionRoundUsed || 0}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchJob(job._id, {
                          revisionRoundUsed: (job.revisionRoundUsed || 0) + 1,
                        })
                      }
                      className="min-h-[36px] min-w-[36px] rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handlePatchJob(
                        job._id,
                        { testimonialReceived: !job.testimonialReceived },
                        'Testimonial status updated.'
                      )
                    }
                    className={`min-h-[36px] px-3 rounded-[8px] border font-medium ${
                      job.testimonialReceived
                        ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {job.testimonialReceived ? 'Testimonial Received' : 'Mark Testimonial Received'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Treasury Income Feed */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Treasury Income Feed (Category: Meta Ads)
            </h3>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono font-bold tabular-nums text-[var(--success)]">
              Total: {formatMoney(totalTreasuryNaira, 'NGN')}
            </span>
            {treasuryEnabled ? (
              <Link to="/treasury" className="font-semibold text-[var(--accent-text)] hover:underline">
                Open Treasury →
              </Link>
            ) : (
              <span className="text-[var(--text-muted)]">
                Treasury is off — payments are safely queued
              </span>
            )}
          </div>
        </div>

        {treasuryFeed.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Every deposit and balance payment marked above automatically records here under income
            category &quot;Meta Ads&quot;.
          </p>
        ) : (
          <div className="space-y-2">
            {treasuryFeed.slice(0, 6).map((item) => (
              <div
                key={item._id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">{item.client}</span>{' '}
                  <span className="text-[var(--text-muted)]">
                    · {item.paymentKind} · {item.category}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono tabular-nums">
                  <span className="font-bold text-[var(--success)]">
                    +{formatMoney(item.nairaAmount, 'NGN')}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] capitalize">
                    {item.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Editable Price Menu */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Editable Price Menu
          </h3>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-xs text-[var(--text-primary)]">
            <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)]" />
            Check the live NGN/USD rate before quoting
          </span>
        </div>

        <form onSubmit={handleSaveMenu} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Planning FX Rate (NGN per 1 USD)
              </span>
              <input
                type="number"
                min="1"
                value={menuDraft.fxRateNgnPerUsd}
                onChange={(e) =>
                  setMenuDraft((p) => ({ ...p, fxRateNgnPerUsd: e.target.value }))
                }
                className="w-full min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                FX Reminder Note
              </span>
              <input
                type="text"
                value={menuDraft.fxReminderNote}
                onChange={(e) =>
                  setMenuDraft((p) => ({ ...p, fxReminderNote: e.target.value }))
                }
                className="w-full min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="space-y-2.5">
            {menuDraft.tiers.map((tier, idx) => (
              <div
                key={tier.key || idx}
                className="p-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
              >
                <input
                  type="text"
                  value={tier.label}
                  onChange={(e) => {
                    const next = [...menuDraft.tiers];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setMenuDraft((p) => ({ ...p, tiers: next }));
                  }}
                  className="sm:col-span-4 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]"
                />
                <input
                  type="number"
                  min="0"
                  value={tier.minNgn}
                  onChange={(e) => {
                    const next = [...menuDraft.tiers];
                    next[idx] = { ...next[idx], minNgn: e.target.value };
                    setMenuDraft((p) => ({ ...p, tiers: next }));
                  }}
                  placeholder="Min NGN"
                  className="sm:col-span-2 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-xs text-[var(--text-primary)]"
                />
                <input
                  type="number"
                  min="0"
                  value={tier.maxNgn}
                  onChange={(e) => {
                    const next = [...menuDraft.tiers];
                    next[idx] = { ...next[idx], maxNgn: e.target.value };
                    setMenuDraft((p) => ({ ...p, tiers: next }));
                  }}
                  placeholder="Max NGN"
                  className="sm:col-span-2 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-xs text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={tier.unit}
                  onChange={(e) => {
                    const next = [...menuDraft.tiers];
                    next[idx] = { ...next[idx], unit: e.target.value };
                    setMenuDraft((p) => ({ ...p, tiers: next }));
                  }}
                  placeholder="per video"
                  className="sm:col-span-3 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                />
                <div className="sm:col-span-1 text-right font-mono text-[11px] text-[var(--text-muted)]">
                  ~${Math.round((Number(tier.minNgn) || 0) / (Number(menuDraft.fxRateNgnPerUsd) || 1400))}–$
                  {Math.round((Number(tier.maxNgn) || 0) / (Number(menuDraft.fxRateNgnPerUsd) || 1400))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={savingMenu}
              className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              {savingMenu ? 'Saving...' : 'Save Price Menu'}
            </button>
            <button
              type="button"
              onClick={handleAddTier}
              className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
            >
              + Add Tier
            </button>
          </div>
        </form>
      </section>

      {/* Pinned Ten Rules */}
      <section
        data-testid="meta-ads-pinned-rules"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Pinned Ten Rules (Non-Negotiable)
          </h3>
        </div>
        <ol className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {pinnedRules.map((r) => (
            <li
              key={r.num}
              className="flex items-start gap-2.5 p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
            >
              <span className="w-6 h-6 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] font-mono font-bold flex items-center justify-center shrink-0">
                {r.num}
              </span>
              <span className="leading-relaxed pt-0.5">{r.text}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
