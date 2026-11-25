import React, { useEffect, useState, useRef } from 'react';
import {
  Briefcase,
  Search,
  Globe,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  BookmarkPlus,
  Copy,
  Download,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  MessageSquare,
  ExternalLink,
  CheckCircle2,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const VERDICT_BADGE = {
  'Learn now': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Park: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  'Do not do': 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

const SEVERITY_META = {
  high: {
    label: 'High Severity',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30',
    panel: 'border-rose-500/25',
  },
  medium: {
    label: 'Medium Severity',
    badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30',
    panel: 'border-amber-500/25',
  },
  low: {
    label: 'Low Severity',
    badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30',
    panel: 'border-sky-500/25',
  },
};

function formatTimeAgo(dateInput) {
  if (!dateInput) return '';
  const diffMs = Math.max(0, Date.now() - new Date(dateInput).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

export default function CsOpportunitiesView({ onAskMentor }) {
  const toast = useToast();
  const [hub, setHub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [featureDisabledMsg, setFeatureDisabledMsg] = useState('');
  const [activeTab, setActiveTab] = useState('finder'); // 'finder' | 'audits' | 'pricing' | 'hustles' | 'drafts'

  // OSM Lead Finder
  const [cityId, setCityId] = useState('cotonou_bj');
  const [category, setCategory] = useState('all');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [searchMeta, setSearchMeta] = useState('');
  const [searchWarning, setSearchWarning] = useState('');

  // Standalone Lead / Job Verifier
  const [verifyLeadType, setVerifyLeadType] = useState('business'); // 'business' | 'job'
  const [verifyName, setVerifyName] = useState('');
  const [verifyUrl, setVerifyUrl] = useState('');
  const [verifyCountry, setVerifyCountry] = useState('Nigeria');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyChannel, setVerifyChannel] = useState('');
  const [verifyPay, setVerifyPay] = useState('');
  const [verifyJobText, setVerifyJobText] = useState('');
  const [verifyingLead, setVerifyingLead] = useState(false);
  const [verifyPreview, setVerifyPreview] = useState(null);

  // Site Audit + Live Progress
  const [auditUrl, setAuditUrl] = useState('');
  const [auditBusinessName, setAuditBusinessName] = useState('');
  const [auditCountry, setAuditCountry] = useState('Nigeria');
  const [auditing, setAuditing] = useState(false);
  const [auditProgressMsg, setAuditProgressMsg] = useState('');
  const [activeAuditResult, setActiveAuditResult] = useState(null);
  const [expandedFindings, setExpandedFindings] = useState({});
  const [expandedSavedLeadId, setExpandedSavedLeadId] = useState(null);
  const [overrideEdits, setOverrideEdits] = useState({});
  const pollTimerRef = useRef(null);

  // Editable Pricing Overrides
  const [customQuotes, setCustomQuotes] = useState({});

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const loadHub = async () => {
    try {
      setLoading(true);
      setFeatureDisabledMsg('');
      const res = await api.get('/cs-mentor/opportunities-hub');
      setHub(res.data?.data?.hub || null);
    } catch (err) {
      if (err?.response?.data?.code === 'feature_disabled' || err?.response?.status === 403) {
        setFeatureDisabledMsg(
          err?.response?.data?.message || 'Online Opportunities is turned off in Settings.'
        );
      } else {
        toast.error('Could not load Online Opportunities Hub.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHub();
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 text-xs text-slate-500">
        Loading Online Opportunities Hub...
      </div>
    );
  }

  if (featureDisabledMsg) {
    return (
      <div
        data-testid="cs-opportunities-disabled"
        className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-xs text-amber-900 dark:text-amber-200 space-y-2"
      >
        <div className="font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500" />
          <span>Online Opportunities Is Currently Turned Off</span>
        </div>
        <p>{featureDisabledMsg}</p>
      </div>
    );
  }

  const handleSearchOsm = async (e) => {
    e.preventDefault();
    try {
      setSearching(true);
      setSearchWarning('');
      const res = await api.post('/cs-mentor/opportunities-hub/search', { cityId, category });
      const d = res.data?.data || {};
      setSearchResults(d.leads || []);
      setSearchMeta(d.source || '');
      if (d.unavailableReason) setSearchWarning(d.unavailableReason);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lead search failed.');
    } finally {
      setSearching(false);
    }
  };

  const applyCompletedAuditResult = (data, leadId) => {
    setActiveAuditResult(data);
    const defaultOpen = {};
    (data?.report?.findings || []).slice(0, 3).forEach((f) => {
      defaultOpen[f.id] = true;
    });
    setExpandedFindings(defaultOpen);
    setActiveTab('audits');
    if (leadId) loadHub();
    toast.success(
      data?.cached
        ? 'Loaded 24h cached evidence audit (click Re-run for fresh crawl)'
        : 'Evidence-backed website audit complete'
    );
  };

  const handleRunAudit = async (
    urlOverride = null,
    nameOverride = null,
    countryOverride = null,
    leadId = null,
    forceRerun = false
  ) => {
    const targetUrl = String(urlOverride ?? auditUrl).trim();
    const targetName = String(nameOverride ?? (auditBusinessName || 'Organization')).trim();
    const targetCountry = countryOverride ?? auditCountry;
    if (!targetUrl) {
      toast.info('Enter a public website URL to audit.');
      return;
    }

    stopPolling();
    setAuditing(true);
    setAuditUrl(targetUrl);
    setAuditBusinessName(targetName);
    setAuditCountry(targetCountry);
    setAuditProgressMsg('Validating URL and starting multi-page evidence audit…');
    setActiveTab('audits');

    try {
      const startRes = await api.post('/cs-mentor/opportunities-hub/audit/start', {
        websiteUrl: targetUrl,
        businessName: targetName,
        country: targetCountry,
        forceRerun: Boolean(forceRerun),
        ...(leadId ? { leadId } : {}),
      });
      const job = startRes.data?.data?.job;
      if (!job?.jobId) {
        throw new Error('Audit job failed to initialize');
      }

      const pollOnce = async () => {
        try {
          const statusRes = await api.get(`/cs-mentor/opportunities-hub/audit/jobs/${job.jobId}`);
          const current = statusRes.data?.data?.job;
          if (!current) throw new Error('Lost audit job state');
          if (current.progressMessage) setAuditProgressMsg(current.progressMessage);

          if (current.status === 'completed' && current.result) {
            stopPolling();
            setAuditing(false);
            setAuditProgressMsg('');
            applyCompletedAuditResult(current.result, leadId);
            return;
          }
          if (current.status === 'failed') {
            stopPolling();
            setAuditing(false);
            setAuditProgressMsg('');
            toast.error(current.error || 'Website audit failed.');
            return;
          }
          pollTimerRef.current = setTimeout(pollOnce, 650);
        } catch (pollErr) {
          stopPolling();
          setAuditing(false);
          setAuditProgressMsg('');
          toast.error(pollErr.response?.data?.message || pollErr.message || 'Audit polling failed.');
        }
      };

      pollTimerRef.current = setTimeout(pollOnce, 450);
    } catch (err) {
      setAuditing(false);
      setAuditProgressMsg('');
      toast.error(err.response?.data?.message || 'Website audit failed.');
    }
  };

  const handleVerifyLeadOrJob = async (e) => {
    e.preventDefault();
    if (!verifyName.trim() && !verifyUrl.trim() && !verifyJobText.trim()) {
      toast.info('Provide at least a company name, website URL, or job posting text.');
      return;
    }
    try {
      setVerifyingLead(true);
      const res = await api.post('/cs-mentor/opportunities-hub/verify-lead', {
        leadType: verifyLeadType,
        businessName: verifyName.trim() || 'Prospective Organization',
        websiteUrl: verifyUrl.trim(),
        country: verifyCountry,
        contactEmail: verifyEmail.trim(),
        contactChannel: verifyChannel.trim(),
        statedPay: verifyPay.trim(),
        jobPostText: verifyJobText.trim(),
        auditSiteIfUrlPresent: true,
      });
      setVerifyPreview(res.data?.data || null);
      toast.success('Heuristic verification & trust report ready');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Verification failed.');
    } finally {
      setVerifyingLead(false);
    }
  };

  const handleSaveLead = async (item) => {
    try {
      const res = await api.post('/cs-mentor/opportunities-hub/leads', item);
      const saved = res.data?.data?.lead;
      if (saved) {
        setHub((prev) => ({
          ...(prev || {}),
          savedLeads: [saved, ...((prev?.savedLeads || []).filter((l) => l._id !== saved._id))],
        }));
      }
      toast.success(`Saved "${item.businessName}" with full evidence & drafts`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save lead.');
    }
  };

  const handleSaveScoreOverride = async (leadId, overrideValue, reason = '') => {
    try {
      const res = await api.patch(`/cs-mentor/opportunities-hub/leads/${leadId}/score-override`, {
        manualOverride:
          overrideValue === null || overrideValue === '' ? null : Number(overrideValue),
        overrideReason: reason,
      });
      const updated = res.data?.data?.lead;
      if (updated) {
        setHub((prev) => ({
          ...(prev || {}),
          savedLeads: (prev?.savedLeads || []).map((l) => (l._id === leadId ? updated : l)),
        }));
      }
      toast.success(overrideValue === null ? 'Manual override cleared' : 'Manual score override saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update score override.');
    }
  };

  const handleDeleteLead = async (leadId) => {
    try {
      await api.delete(`/cs-mentor/opportunities-hub/leads/${leadId}`);
      setHub((prev) => ({
        ...(prev || {}),
        savedLeads: (prev?.savedLeads || []).filter((l) => l._id !== leadId),
      }));
      toast.info('Lead removed');
    } catch {
      toast.error('Could not delete lead.');
    }
  };

  const copyText = async (text, msg = 'Copied to clipboard') => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(msg);
    } catch {
      toast.info('Select text manually to copy.');
    }
  };

  const exportMarkdownFile = (mdText, filenameBase = 'site-audit-report') => {
    try {
      const safeName = String(filenameBase || 'site-audit')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .slice(0, 50);
      const blob = new Blob([mdText], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}-audit.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Exported clean Markdown report (.md)');
    } catch {
      toast.error('Could not export Markdown file.');
    }
  };

  const report = activeAuditResult?.report || null;
  const verification = activeAuditResult?.verification || null;
  const scores = activeAuditResult?.scores || null;

  return (
    <div data-testid="cs-opportunities-view" className="space-y-4 text-xs overflow-x-hidden">
      {/* Compliance & Honest Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 font-bold text-sm sm:text-base text-slate-900 dark:text-white">
              <Briefcase className="w-4 h-4 text-emerald-500" />
              <span>Online Opportunities — Benin & Nigeria Ethical Lead & Side-Hustle Hub</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {hub?.complianceNote} Never auto-sends messages — you verify every public audit and outreach draft personally.
            </p>
          </div>
          {onAskMentor && (
            <button
              type="button"
              onClick={() =>
                onAskMentor(
                  'Help me evaluate ONE verified client lead or pitch from Online Opportunities that matches my current CS stage without hurting my core learning schedule.'
                )
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" /> Ask Mentor
            </button>
          )}
        </div>

        {/* 5 Section Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {[
            { id: 'finder', label: `Lead Finder (${(hub?.savedLeads || []).length} saved)` },
            { id: 'audits', label: 'Site Audits' },
            { id: 'pricing', label: 'Pricing (NGN / XOF)' },
            { id: 'hustles', label: 'Side-Hustle Library (11)' },
            { id: 'drafts', label: 'Outreach Drafts (EN / FR)' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`opps-tab-${t.id}`}
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 1: LEAD FINDER & JOB/LEAD VERIFICATION */}
      {activeTab === 'finder' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-4">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-sky-500" />
              <span>Discover Local Businesses (Public OpenStreetMap Tags)</span>
            </div>
            <form onSubmit={handleSearchOsm} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                data-testid="opps-city-select"
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
              >
                {(hub?.cities || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
              >
                <option value="all">All Public Businesses</option>
                <option value="clinic">Clinics</option>
                <option value="pharmacy">Pharmacies</option>
                <option value="hotel">Hotels & Guesthouses</option>
                <option value="restaurant">Restaurants</option>
                <option value="shop">Local Shops</option>
              </select>

              <button
                type="submit"
                disabled={searching}
                data-testid="opps-osm-search-btn"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold"
              >
                <Search className="w-3.5 h-3.5" />
                {searching ? 'Searching OpenStreetMap...' : 'Search Public Businesses (OSM Overpass)'}
              </button>
            </form>

            {searchMeta && <div className="text-[11px] text-slate-500">Source: {searchMeta}</div>}
            {searchWarning && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-800 dark:text-amber-300">
                {searchWarning}
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="space-y-2">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  Found {searchResults.length} Public Business Listings
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {searchResults.map((lead, idx) => (
                    <div
                      key={lead.externalOsmId || idx}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 bg-slate-50/70 dark:bg-slate-900/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{lead.businessName}</div>
                          <div className="text-[11px] text-slate-500">
                            {lead.city}, {lead.country} · {lead.category}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSaveLead(lead)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px]"
                        >
                          <BookmarkPlus className="w-3 h-3" /> Save
                        </button>
                      </div>
                      <div className="text-[11px] break-all text-sky-600 dark:text-sky-400">{lead.websiteUrl}</div>
                      {(lead.publicPhone || lead.publicEmail) && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {[lead.publicPhone, lead.publicEmail].filter(Boolean).join(' · ')}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRunAudit(lead.websiteUrl, lead.businessName, lead.country)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        <Globe className="w-3 h-3" /> Run Deep Evidence Audit & Drafts
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Verify Business Lead or Job Posting */}
          <section
            data-testid="opps-verify-lead-card"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>Verify Lead or Job Posting (Trust 0–100 · Heuristic, Not Proof)</span>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5">
                {['business', 'job'].map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    data-testid={`opps-verify-type-${kind}`}
                    onClick={() => setVerifyLeadType(kind)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize ${
                      verifyLeadType === kind
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    {kind === 'business' ? 'Business Lead' : 'Job Posting'}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleVerifyLeadOrJob} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  data-testid="opps-verify-name"
                  placeholder="Company / Organization name..."
                  value={verifyName}
                  onChange={(e) => setVerifyName(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <input
                  type="text"
                  data-testid="opps-verify-url"
                  placeholder="Company website URL (optional for job scams check)"
                  value={verifyUrl}
                  onChange={(e) => setVerifyUrl(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <select
                  value={verifyCountry}
                  onChange={(e) => setVerifyCountry(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  <option value="Nigeria">Nigeria (NGN / CAC)</option>
                  <option value="Benin">Benin (XOF / RCCM-IFU)</option>
                  <option value="Other">Other / Remote</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Contact email in post (e.g. careers@...)"
                  value={verifyEmail}
                  onChange={(e) => setVerifyEmail(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Contact channel / phone (e.g. WhatsApp only)"
                  value={verifyChannel}
                  onChange={(e) => setVerifyChannel(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Stated pay / budget hint (optional)"
                  value={verifyPay}
                  onChange={(e) => setVerifyPay(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>

              {verifyLeadType === 'job' && (
                <textarea
                  rows={3}
                  data-testid="opps-verify-job-text"
                  placeholder="Paste full job advert text here to check for scam red flags (upfront fees, free webmail, urgency, unrealistic pay, name mismatch) and MERN fit..."
                  value={verifyJobText}
                  onChange={(e) => setVerifyJobText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={verifyingLead}
                  data-testid="opps-verify-submit-btn"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  {verifyingLead ? 'Verifying signals…' : 'Verify Legitimacy & Score'}
                </button>
              </div>
            </form>

            {verifyPreview?.verification && (
              <div
                data-testid="opps-verify-preview"
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full font-mono font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      Trust Score: {verifyPreview.verification.trustScore}/100 ({verifyPreview.verification.trustLabel})
                    </span>
                    <span className="px-2.5 py-1 rounded-full font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Lead Score: {verifyPreview.scores?.effectiveScore}/100 ({verifyPreview.scores?.formula})
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="opps-verify-save-btn"
                    onClick={() =>
                      handleSaveLead({
                        source: verifyLeadType === 'job' ? 'job_post' : 'manual',
                        leadType: verifyLeadType,
                        businessName: verifyName || verifyPreview.siteAudit?.audit?.titleText || 'Verified Prospect',
                        websiteUrl: verifyPreview.siteAudit?.websiteUrl || verifyUrl,
                        country: verifyCountry,
                        publicEmail: verifyEmail,
                        publicPhone: verifyChannel,
                        jobPostText: verifyJobText,
                        audit: verifyPreview.siteAudit?.audit || null,
                        auditReport: verifyPreview.siteAudit?.report || null,
                        evidenceSummary: verifyPreview.siteAudit?.evidenceSummary || null,
                        verification: verifyPreview.verification,
                        scores: verifyPreview.scores,
                        markdownReport: verifyPreview.siteAudit?.markdownReport || '',
                        outreachDraftEn: verifyPreview.siteAudit?.outreachDraftEn || '',
                        outreachDraftFr: verifyPreview.siteAudit?.outreachDraftFr || '',
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" /> Save Verified Lead
                  </button>
                </div>

                {verifyPreview.verification.scamFlags?.length > 0 && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 space-y-1">
                    <div className="font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" /> Scam Red Flags Detected
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-rose-800 dark:text-rose-200">
                      {verifyPreview.verification.scamFlags.map((sf) => (
                        <li key={sf.id}>{sf.detail} (-{sf.penalty} pts)</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-700 dark:text-slate-200">Itemized Trust Signals</div>
                    {verifyPreview.verification.trustReasons.map((tr, i) => (
                      <div key={i} className="flex items-start justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 pb-1">
                        <span className={tr.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500'}>
                          {tr.passed ? '✓' : '✕'} {tr.signal}: <span className="opacity-80">{tr.detail}</span>
                        </span>
                        <span className="font-mono shrink-0">{tr.points}/{tr.maxPoints}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-700 dark:text-slate-200">Need × Fit × Trust Breakdown</div>
                    <div className="p-2 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                      <div>Need: <b>{verifyPreview.scores?.need}/100</b> · Fit: <b>{verifyPreview.scores?.fit}/100</b> · Trust: <b>{verifyPreview.scores?.trust}/100</b></div>
                      <div>Full-Stack / MERN Fit: {(verifyPreview.verification.fitSignals?.mernNeeds || []).join(', ')}</div>
                      <div>Budget Hint: {verifyPreview.verification.fitSignals?.orgSizeBudgetHint}</div>
                      <div>
                        Country / Currency: {verifyPreview.verification.fitSignals?.country} ({verifyPreview.verification.fitSignals?.likelyCurrency}) · Languages: {(verifyPreview.verification.fitSignals?.languages || []).join(', ').toUpperCase()}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Saved Leads Shortlist */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-2.5">
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              Saved Leads & Stored Reports ({(hub?.savedLeads || []).length})
            </div>
            {(hub?.savedLeads || []).length === 0 ? (
              <p className="text-slate-500">
                No saved leads yet. Search Benin/Nigeria cities above, verify a job post, or run an audit and click &quot;Save Lead + Drafts&quot;.
              </p>
            ) : (
              <div className="space-y-2.5">
                {hub.savedLeads.map((l) => {
                  const isExpanded = expandedSavedLeadId === l._id;
                  const editDraft = overrideEdits[l._id] || {
                    score: l.scores?.manualOverride ?? l.scores?.effectiveScore ?? '',
                    reason: l.scores?.overrideReason ?? '',
                  };
                  return (
                    <div
                      key={l._id}
                      data-testid={`saved-lead-${l._id}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono uppercase">
                              {l.leadType === 'job' ? 'Job Post' : 'Business'}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white truncate">{l.businessName}</span>
                            {typeof l.verification?.trustScore === 'number' && (
                              <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-mono">
                                Trust {l.verification.trustScore}/100 (heuristic, not proof)
                              </span>
                            )}
                            {typeof l.scores?.effectiveScore === 'number' && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-bold">
                                Lead {l.scores.effectiveScore}/100{l.scores.manualOverride != null ? ' (Manual)' : ''}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {l.city ? `${l.city}, ` : ''}{l.country} {l.websiteUrl ? `· ${l.websiteUrl}` : ''}
                            {l.publicPhone ? ` · ${l.publicPhone}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {(l.auditReport || l.verification) && (
                            <button
                              type="button"
                              onClick={() => setExpandedSavedLeadId(isExpanded ? null : l._id)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
                            >
                              {isExpanded ? 'Hide Report' : 'View Report'}
                            </button>
                          )}
                          {l.websiteUrl && (
                            <button
                              type="button"
                              onClick={() => handleRunAudit(l.websiteUrl, l.businessName, l.country, l._id)}
                              className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
                            >
                              Audit & Draft
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Delete ${l.businessName}`}
                            onClick={() => handleDeleteLead(l._id)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-[11px]">
                          {l.verification?.scamFlags?.length > 0 && (
                            <div className="p-2 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300">
                              <b>Scam Flags:</b> {l.verification.scamFlags.map((sf) => sf.detail).join(' | ')}
                            </div>
                          )}
                          {l.auditReport?.summary && <p className="text-slate-700 dark:text-slate-200">{l.auditReport.summary}</p>}
                          {l.auditReport?.findings?.length > 0 && (
                            <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                              {l.auditReport.findings.slice(0, 5).map((f) => (
                                <li key={f.id}>
                                  <b>[{f.severity.toUpperCase()}]</b> {f.title}
                                </li>
                              ))}
                            </ul>
                          )}
                          {/* Manual Score Override Controls */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                              <SlidersHorizontal className="w-3 h-3" /> Override Lead Score (0–100):
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={editDraft.score}
                              onChange={(e) =>
                                setOverrideEdits((prev) => ({
                                  ...prev,
                                  [l._id]: { ...editDraft, score: e.target.value },
                                }))
                              }
                              className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                            />
                            <input
                              type="text"
                              placeholder="Reason (optional)"
                              value={editDraft.reason}
                              onChange={(e) =>
                                setOverrideEdits((prev) => ({
                                  ...prev,
                                  [l._id]: { ...editDraft, reason: e.target.value },
                                }))
                              }
                              className="flex-1 min-w-[140px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveScoreOverride(l._id, editDraft.score, editDraft.reason)}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium"
                            >
                              Save Override
                            </button>
                            {l.scores?.manualOverride != null && (
                              <button
                                type="button"
                                onClick={() => handleSaveScoreOverride(l._id, null, '')}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
                              >
                                Reset Auto
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: DEEP EVIDENCE SITE AUDITS */}
      {activeTab === 'audits' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-4">
          <div className="font-semibold text-slate-900 dark:text-white">
            Evidence-Backed Site Audit (Multi-Page Crawl · Site-Type Relevance · Two-Pass Verifier · 24h Cache)
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunAudit();
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2"
          >
            <input
              type="text"
              data-testid="opps-audit-name"
              placeholder="Business / org name..."
              value={auditBusinessName}
              onChange={(e) => setAuditBusinessName(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
            <input
              type="text"
              data-testid="opps-audit-url"
              placeholder="https://organization-site.example"
              value={auditUrl}
              onChange={(e) => setAuditUrl(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
            <select
              data-testid="opps-audit-country"
              value={auditCountry}
              onChange={(e) => setAuditCountry(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              <option value="Nigeria">Nigeria</option>
              <option value="Benin">Benin (FR check)</option>
              <option value="Other">Other</option>
            </select>
            <button
              type="submit"
              disabled={auditing}
              data-testid="opps-audit-submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            >
              {auditing ? 'Auditing…' : 'Run Evidence Audit'}
            </button>
          </form>

          {auditing && (
            <div
              data-testid="opps-audit-progress"
              className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 flex items-center gap-2.5 text-sky-800 dark:text-sky-200"
            >
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              <span className="font-medium">{auditProgressMsg || 'Fetching pages… checking links… analysing…'}</span>
            </div>
          )}

          {activeAuditResult && report && (
            <div data-testid="opps-audit-output" className="space-y-4">
              {/* Top Actions & Cache Metadata */}
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <a
                      href={activeAuditResult.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 hover:underline break-all"
                    >
                      {activeAuditResult.websiteUrl} <ExternalLink className="w-3 h-3" />
                    </a>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px] font-mono">
                      Type: {report.site_type}
                    </span>
                    {activeAuditResult.cached && (
                      <span
                        data-testid="opps-audit-cached-badge"
                        className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px]"
                      >
                        Cached (24h · {formatTimeAgo(activeAuditResult.cachedAt)})
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="opps-audit-rerun-btn"
                      disabled={auditing}
                      onClick={() =>
                        handleRunAudit(
                          activeAuditResult.websiteUrl,
                          auditBusinessName,
                          auditCountry,
                          null,
                          true
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="w-3 h-3" /> Re-run
                    </button>
                    <button
                      type="button"
                      data-testid="opps-copy-report-btn"
                      onClick={() => copyText(activeAuditResult.markdownReport || report.summary, 'Full Markdown report copied')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Copy className="w-3 h-3" /> Copy report
                    </button>
                    <button
                      type="button"
                      data-testid="opps-export-md-btn"
                      onClick={() =>
                        exportMarkdownFile(
                          activeAuditResult.markdownReport || report.summary,
                          auditBusinessName || activeAuditResult.websiteUrl
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3 h-3" /> Export Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveLead({
                          businessName: auditBusinessName || report.site_type || activeAuditResult.websiteUrl,
                          websiteUrl: activeAuditResult.websiteUrl,
                          country: auditCountry,
                          audit: activeAuditResult.audit,
                          auditReport: report,
                          evidenceSummary: activeAuditResult.evidenceSummary,
                          verification,
                          scores,
                          markdownReport: activeAuditResult.markdownReport,
                          outreachDraftEn: activeAuditResult.outreachDraftEn,
                          outreachDraftFr: activeAuditResult.outreachDraftFr,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                    >
                      <BookmarkPlus className="w-3 h-3" /> Save Lead + Drafts
                    </button>
                  </div>
                </div>

                {/* Scores Summary Pills */}
                {verification && scores && (
                  <div data-testid="opps-audit-scores" className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono">
                      Trust: <b>{verification.trustScore}/100</b> ({verification.trustLabel})
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono">
                      Lead Score ({scores.formula}): <b>{scores.effectiveScore}/100</b> [Need {scores.need} · Fit {scores.fit} · Trust {scores.trust}]
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      Pages Crawled: <b>{activeAuditResult.evidenceSummary?.pagesCrawledCount || 1}</b> · Links Checked: <b>{activeAuditResult.evidenceSummary?.checkedLinksCount || 0}</b>
                    </span>
                  </div>
                )}

                {/* Summary & Strengths */}
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{report.summary}</p>
                {report.strengths?.length > 0 && (
                  <div className="rounded-lg bg-white dark:bg-slate-950 border border-emerald-500/20 p-2.5 space-y-1">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Strengths
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                      {report.strengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Findings Grouped by Severity */}
              <div className="space-y-3">
                {['high', 'medium', 'low'].map((sev) => {
                  const groupItems = (report.findings || []).filter((f) => f.severity === sev);
                  if (groupItems.length === 0) return null;
                  const meta = SEVERITY_META[sev];
                  return (
                    <div key={sev} className="space-y-2">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] ${meta.badge}`}>
                          {meta.label} ({groupItems.length})
                        </span>
                      </div>
                      {groupItems.map((f) => {
                        const isOpen = Boolean(expandedFindings[f.id]);
                        return (
                          <div
                            key={f.id}
                            data-testid={`finding-card-${f.id}`}
                            className={`rounded-xl border ${meta.panel} bg-white dark:bg-slate-950/70 p-3 space-y-2`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedFindings((prev) => ({ ...prev, [f.id]: !isOpen }))
                              }
                              className="w-full flex items-start justify-between gap-2 text-left"
                            >
                              <div className="space-y-0.5">
                                <div className="font-semibold text-slate-900 dark:text-white">{f.title}</div>
                                <div className="text-[10px] text-slate-500">
                                  {f.category} · Effort {f.effort} · Confidence: {f.confidence} · {f.evidence?.length || 0} evidence link(s)
                                </div>
                              </div>
                              {isOpen ? (
                                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                              )}
                            </button>

                            {isOpen && (
                              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2 text-[11px]">
                                <div>
                                  <span className="font-semibold text-slate-700 dark:text-slate-200">Why it matters: </span>
                                  <span className="text-slate-600 dark:text-slate-300">{f.why_it_matters}</span>
                                </div>
                                <div>
                                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">Suggested fix: </span>
                                  <span className="text-slate-600 dark:text-slate-300">{f.suggested_fix}</span>
                                </div>
                                <div className="space-y-1">
                                  <div className="font-semibold text-slate-700 dark:text-slate-200">Observed Evidence:</div>
                                  {(f.evidence || []).map((ev, eIdx) => (
                                    <div key={eIdx} className="rounded bg-slate-50 dark:bg-slate-900 p-2 border border-slate-200 dark:border-slate-800 space-y-0.5">
                                      <a
                                        href={ev.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-sky-600 dark:text-sky-400 hover:underline break-all inline-flex items-center gap-1"
                                      >
                                        {ev.url} <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                      </a>
                                      <div className="text-slate-600 dark:text-slate-300 font-mono text-[10px] break-words">
                                        {ev.value_or_snippet}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Best First Pitch + Not Verified */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.best_first_pitch && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-1.5">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" /> Best First Pitch
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white">{report.best_first_pitch.title}</div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300"><b>Why:</b> {report.best_first_pitch.why}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300"><b>What to build:</b> {report.best_first_pitch.what_i_would_build}</p>
                    <p className="text-[11px] text-slate-700 dark:text-slate-200"><b>First demo idea:</b> {report.best_first_pitch.demo_idea}</p>
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-1.5">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Not Verified</div>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    {(report.not_verified || []).map((nv, idx) => (
                      <li key={idx}>{nv}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: PRICING NGN & XOF */}
      {activeTab === 'pricing' && (
        <section data-testid="opps-pricing-section" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3">
          <div>
            <div className="font-semibold text-slate-900 dark:text-white">
              Suggested Packages — Editable NGN & XOF Estimates ({hub?.pricingMeta?.asOfDate})
            </div>
            <p className="text-[11px] text-slate-500">{hub?.pricingMeta?.currencyNote}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(hub?.pricingPackages || []).map((pkg) => (
              <div
                key={pkg.key}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 flex flex-col justify-between space-y-2.5"
              >
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">{pkg.title}</div>
                  <div className="font-mono text-emerald-700 dark:text-emerald-300 font-bold">
                    {pkg.ngnRange?.label} · {pkg.xofRange?.label}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{pkg.valueReasoning}</p>
                  <ul className="list-disc pl-4 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                    {(pkg.scopeBullets || []).map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-[10px] text-slate-500 mb-1">Your local custom quote note:</label>
                  <input
                    type="text"
                    placeholder={`e.g. ${pkg.xofRange?.label}`}
                    value={customQuotes[pkg.key] || ''}
                    onChange={(e) => setCustomQuotes((prev) => ({ ...prev, [pkg.key]: e.target.value }))}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 4: SIDE-HUSTLE LIBRARY (M8 11 RATED) */}
      {activeTab === 'hustles' && (
        <section data-testid="opps-hustles-library" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3">
          <div className="font-semibold text-slate-900 dark:text-white">
            M8 AI Side-Hustle Library (User-Supplied Chat List, Deterministically Scored)
          </div>
          <div className="space-y-2">
            {(hub?.m8SideHustles || []).map((h) => (
              <div key={h.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold capitalize text-slate-900 dark:text-white">{h.title}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold">{h.totalScore}/100</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${VERDICT_BADGE[h.verdict] || ''}`}>
                      {h.verdict}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px]">
                      Certainty: {h.certainty}
                    </span>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{h.reason}</p>
                <div className="text-[10px] text-slate-500">{h.sourceTag}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 5: SIDE-BY-SIDE BILINGUAL OUTREACH DRAFTS */}
      {activeTab === 'drafts' && (
        <section data-testid="opps-drafts-section" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3">
          <div className="font-semibold text-slate-900 dark:text-white">
            Bilingual Outreach Drafts (English & Français — Manual Review Only)
          </div>
          {!activeAuditResult ? (
            <p className="text-slate-500">
              Run a Site Audit first on any discovered or manual organization website to generate evidence-grounded English and French (vouvoiement) outreach drafts side by side.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">English Draft</span>
                  <button
                    type="button"
                    onClick={() => copyText(activeAuditResult.outreachDraftEn, 'English draft copied for manual review')}
                    className="text-sky-600 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> Copy EN
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  {activeAuditResult.outreachDraftEn}
                </pre>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Brouillon Français (Vouvoiement)</span>
                  <button
                    type="button"
                    onClick={() => copyText(activeAuditResult.outreachDraftFr, 'Brouillon français copié')}
                    className="text-sky-600 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> Copy FR
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  {activeAuditResult.outreachDraftFr}
                </pre>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
