import React, { useEffect, useState, useRef, useMemo } from 'react';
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
  Plus,
  Upload,
  Filter,
  Settings2,
  Calendar,
  Tag,
  FileText,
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

const PIPELINE_STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'verified', label: 'Verified' },
  { value: 'drafted', label: 'Drafted' },
  { value: 'contacted', label: 'Contacted (Manual)' },
  { value: 'replied', label: 'Replied' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

const SOURCE_LABELS = {
  osm_overpass: 'OSM Overpass',
  remotive: 'Remotive',
  remoteok: 'Remote OK',
  jobicy: 'Jobicy',
  hn_whoishiring: 'HN Who Is Hiring',
  manual: 'Manual Add',
  csv_import: 'CSV Import',
  paste_url: 'Paste URL Audit',
  job_post: 'Job Posting',
};

const DEFAULT_CITY_PRESETS = [
  { id: 'cotonou_bj', label: 'Cotonou, Benin' },
  { id: 'porto_novo_bj', label: 'Porto-Novo, Benin' },
  { id: 'calavi_bj', label: 'Abomey-Calavi, Benin' },
  { id: 'lagos_ng', label: 'Lagos, Nigeria' },
  { id: 'abuja_ng', label: 'Abuja, Nigeria' },
  { id: 'ibadan_ng', label: 'Ibadan, Nigeria' },
  { id: 'ph_ng', label: 'Port Harcourt, Nigeria' },
  { id: 'accra_gh', label: 'Accra, Ghana' },
  { id: 'dakar_sn', label: 'Dakar, Senegal' },
  { id: 'nairobi_ke', label: 'Nairobi, Kenya' },
  { id: 'kigali_rw', label: 'Kigali, Rwanda' },
  { id: 'capetown_za', label: 'Cape Town, South Africa' },
];

function formatTimeAgo(dateInput) {
  if (!dateInput) return '';
  const diffMs = Math.max(0, Date.now() - new Date(dateInput).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

function escapeCsvCell(val = '') {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export default function CsOpportunitiesView({ onAskMentor }) {
  const toast = useToast();
  const [hub, setHub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [featureDisabledMsg, setFeatureDisabledMsg] = useState('');
  const [activeTab, setActiveTab] = useState('finder'); // 'finder' | 'audits' | 'pricing' | 'hustles' | 'drafts'

  // Multi-Source Lead Discovery & Overpass UI State
  const [selectedSources, setSelectedSources] = useState(['osm_overpass']);
  const [cityId, setCityId] = useState('cotonou_bj');
  const [category, setCategory] = useState('all');
  const [discoveryState, setDiscoveryState] = useState('idle'); // 'idle' | 'searching' | 'retrying' | 'cached' | 'partial' | 'ok' | 'failed'
  const [retryCountdownSec, setRetryCountdownSec] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [sourceStatuses, setSourceStatuses] = useState({});
  const [attributionNotices, setAttributionNotices] = useState([]);
  const [searchMeta, setSearchMeta] = useState('');
  const [searchWarning, setSearchWarning] = useState('');

  // Target Profile Editor State
  const [showTargetProfile, setShowTargetProfile] = useState(false);
  const [profileForm, setProfileForm] = useState(null);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [newRegionInput, setNewRegionInput] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Editable USD / NGN / XOF Rate Card State
  const [rateCardDraft, setRateCardDraft] = useState([]);
  const [manualFxNote, setManualFxNote] = useState('');
  const [savingRates, setSavingRates] = useState(false);

  // Side-Hustle Custom Idea Rubric Evaluator State
  const [evalTitle, setEvalTitle] = useState('');
  const [evalDesc, setEvalDesc] = useState('');
  const [evalResult, setEvalResult] = useState(null);
  const [evaluatingIdea, setEvaluatingIdea] = useState(false);

  // Quick Add Tools: Paste-a-URL / Manual Add / CSV Import
  const [quickAddMode, setQuickAddMode] = useState(''); // '' | 'paste' | 'csv' | 'manual'
  const [pasteUrl, setPasteUrl] = useState('');
  const [pasteBizName, setPasteBizName] = useState('');
  const [pasteCountry, setPasteCountry] = useState('Nigeria');
  const [pastingUrl, setPastingUrl] = useState(false);

  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  const [manualOrg, setManualOrg] = useState('');
  const [manualRole, setManualRole] = useState('');
  const [manualCountry, setManualCountry] = useState('Nigeria');
  const [manualCity, setManualCity] = useState('');
  const [manualLang, setManualLang] = useState('EN');
  const [manualUrl, setManualUrl] = useState('');
  const [manualContactUrl, setManualContactUrl] = useState('');
  const [manualNotes, setManualNotes] = useState('');

  // Standalone Lead / Job Verifier
  const [verifyLeadType, setVerifyLeadType] = useState('business');
  const [verifyName, setVerifyName] = useState('');
  const [verifyUrl, setVerifyUrl] = useState('');
  const [verifyCountry, setVerifyCountry] = useState('Nigeria');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyChannel, setVerifyChannel] = useState('');
  const [verifyPay, setVerifyPay] = useState('');
  const [verifyJobText, setVerifyJobText] = useState('');
  const [verifyingLead, setVerifyingLead] = useState(false);
  const [verifyPreview, setVerifyPreview] = useState(null);

  // Saved Lead Pipeline Table Filters, Sorting & Inline Edits
  const [filterSource, setFilterSource] = useState('all');
  const [filterCountry, setFilterCountry] = useState('');
  const [filterLang, setFilterLang] = useState('all');
  const [filterMinScore, setFilterMinScore] = useState(0);
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterQuery, setFilterQuery] = useState('');
  const [sortBy, setSortBy] = useState('score_desc'); // 'score_desc' | 'newest' | 'org_asc'
  const [leadNotesDraft, setLeadNotesDraft] = useState({});
  const [generatingDraftLeadId, setGeneratingDraftLeadId] = useState(null);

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
  const retryCountdownRef = useRef(null);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const stopRetryCountdown = () => {
    if (retryCountdownRef.current) {
      clearInterval(retryCountdownRef.current);
      retryCountdownRef.current = null;
    }
  };

  useEffect(() => () => {
    stopPolling();
    stopRetryCountdown();
  }, []);

  const syncProfileState = (hubData) => {
    const p = hubData?.profile;
    if (p) {
      setProfileForm({
        skills: p.skills || [],
        countriesAndRegions: p.countriesAndRegions || [],
        languages: p.languages || ['EN', 'FR'],
        contractOrFreelanceOnly: Boolean(p.contractOrFreelanceOnly),
        remoteFriendlyForWestAfrica: p.remoteFriendlyForWestAfrica !== false,
      });
      setRateCardDraft(p.rateCard || hubData?.pricingPackages || []);
      setManualFxNote(p.manualFxNote || '');
    } else if (hubData?.pricingPackages) {
      setRateCardDraft(hubData.pricingPackages);
    }
  };

  const loadHub = async () => {
    try {
      setLoading(true);
      setFeatureDisabledMsg('');
      const res = await api.get('/cs-mentor/opportunities-hub');
      const hubData = res.data?.data?.hub || null;
      setHub(hubData);
      syncProfileState(hubData);
      if (hubData?.cities?.length && !hubData.cities.some((c) => c.id === cityId)) {
        setCityId(hubData.cities[0].id);
      }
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

  const filteredSavedLeads = useMemo(() => {
    const raw = hub?.savedLeads || [];
    const filtered = raw.filter((l) => {
      const uiStatus = l.status || 'new';
      if (filterSource !== 'all' && l.source !== filterSource) return false;
      if (filterCountry.trim() && !String(l.country || '').toLowerCase().includes(filterCountry.trim().toLowerCase())) {
        return false;
      }
      if (filterLang !== 'all' && (l.language || 'EN') !== filterLang) return false;
      const eff = l.scores?.effectiveScore ?? 0;
      if (Number(filterMinScore) > 0 && eff < Number(filterMinScore)) return false;
      if (filterStatus !== 'all' && uiStatus !== filterStatus) return false;
      if (filterQuery.trim()) {
        const q = filterQuery.trim().toLowerCase();
        const hay = `${l.businessName || ''} ${l.roleOrNeed || ''} ${l.city || ''} ${l.country || ''} ${l.websiteUrl || ''} ${l.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'org_asc') {
        return String(a.businessName || '').localeCompare(String(b.businessName || ''));
      }
      if (sortBy === 'newest') {
        return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
      }
      return (b.scores?.effectiveScore ?? -1) - (a.scores?.effectiveScore ?? -1);
    });
    return filtered;
  }, [hub?.savedLeads, filterSource, filterCountry, filterLang, filterMinScore, filterStatus, filterQuery, sortBy]);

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

  const toggleSourceSelection = (srcId) => {
    setSelectedSources((prev) => {
      if (prev.includes(srcId)) {
        return prev.length > 1 ? prev.filter((x) => x !== srcId) : prev;
      }
      return [...prev, srcId];
    });
  };

  const handleDiscoverLeads = async (e, { forceRefresh = false } = {}) => {
    if (e?.preventDefault) e.preventDefault();
    stopRetryCountdown();
    setSearching(true);
    setDiscoveryState('searching');
    setSearchWarning('');
    setSearchMeta('');

    // Gentle UI countdown indicator if Overpass takes >3s (indicating mirror retry/backoff in progress)
    let elapsed = 0;
    retryCountdownRef.current = setInterval(() => {
      elapsed += 1;
      if (elapsed >= 3 && selectedSources.includes('osm_overpass')) {
        setDiscoveryState('retrying');
        setRetryCountdownSec((prev) => (prev > 1 ? prev - 1 : 4));
      }
    }, 1000);

    try {
      const res = await api.post('/cs-mentor/opportunities-hub/discover', {
        sources: selectedSources,
        cityId,
        category,
        forceRefresh,
      });
      stopRetryCountdown();
      const d = res.data?.data || {};
      const leads = d.leads || [];
      const statuses = d.sourceStatuses || {};
      setSearchResults(leads);
      setSourceStatuses(statuses);
      setAttributionNotices(d.attributionNotices || []);

      const statusValues = Object.values(statuses);
      const anyFailed = statusValues.some((s) => s.state === 'failed');
      const anyStale = statusValues.some((s) => s.state === 'stale_cached');
      const allCached = statusValues.length > 0 && statusValues.every((s) => s.cached);
      const warnings = statusValues.map((s) => s.unavailableReason).filter(Boolean);

      if (warnings.length) setSearchWarning(warnings.join(' | '));
      setSearchMeta(
        Object.entries(statuses)
          .map(([k, v]) => `${SOURCE_LABELS[k] || k}: ${v.count} (${v.cacheAgeLabel ? `cached ${v.cacheAgeLabel}` : v.state})`)
          .join(' · ')
      );

      if (leads.length === 0 && anyFailed) {
        setDiscoveryState('failed');
      } else if (anyFailed || anyStale || warnings.length) {
        setDiscoveryState('partial');
      } else if (allCached) {
        setDiscoveryState('cached');
      } else {
        setDiscoveryState('ok');
      }
    } catch (err) {
      stopRetryCountdown();
      setDiscoveryState('failed');
      setSearchWarning(
        err?.response?.data?.message ||
          'Lead sources took too long to respond. Click Retry or add any business / URL manually below.'
      );
    } finally {
      stopRetryCountdown();
      setSearching(false);
    }
  };

  const handleSaveTargetProfile = async () => {
    if (!profileForm) return;
    try {
      setSavingProfile(true);
      const res = await api.patch('/cs-mentor/opportunities-hub/profile', profileForm);
      const updated = res.data?.data?.profile;
      if (updated) {
        setHub((prev) => ({ ...(prev || {}), profile: updated }));
        syncProfileState({ profile: updated });
      }
      toast.success('Target Profile saved — discovery & offers will strictly match your skills');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save Target Profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveRateCard = async () => {
    try {
      setSavingRates(true);
      const res = await api.patch('/cs-mentor/opportunities-hub/profile', {
        rateCard: rateCardDraft,
        manualFxNote,
      });
      const updated = res.data?.data?.profile;
      if (updated) {
        setHub((prev) => ({
          ...(prev || {}),
          profile: updated,
          pricingPackages: updated.rateCard || prev?.pricingPackages,
        }));
        syncProfileState({ profile: updated });
      }
      toast.success('Editable USD / NGN / XOF Rate Card saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save Rate Card.');
    } finally {
      setSavingRates(false);
    }
  };

  const handlePasteUrlAndSave = async (e) => {
    e.preventDefault();
    if (!pasteUrl.trim()) {
      toast.info('Paste any public organization website URL first.');
      return;
    }
    try {
      setPastingUrl(true);
      const res = await api.post('/cs-mentor/opportunities-hub/leads/paste-url', {
        websiteUrl: pasteUrl.trim(),
        businessName: pasteBizName.trim(),
        country: pasteCountry,
      });
      const savedLead = res.data?.data?.lead;
      const auditResult = res.data?.data?.auditResult;
      if (savedLead) {
        setHub((prev) => ({
          ...(prev || {}),
          savedLeads: [savedLead, ...((prev?.savedLeads || []).filter((l) => l._id !== savedLead._id))],
        }));
      }
      if (auditResult) setActiveAuditResult(auditResult);
      setPasteUrl('');
      setPasteBizName('');
      setQuickAddMode('');
      toast.success('Site audited safely & saved to Lead Pipeline');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to audit pasted URL.');
    } finally {
      setPastingUrl(false);
    }
  };

  const handleImportCsv = async (e) => {
    e.preventDefault();
    if (!csvText.trim()) {
      toast.info('Paste CSV rows or upload a .csv file first.');
      return;
    }
    try {
      setImportingCsv(true);
      const res = await api.post('/cs-mentor/opportunities-hub/leads/import-csv', {
        csvText: csvText.trim(),
      });
      const imported = res.data?.data?.leads || [];
      setCsvText('');
      setQuickAddMode('');
      await loadHub();
      toast.success(`Imported ${imported.length} public organization lead(s)`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'CSV import failed.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleCsvFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleManualAddLead = async (e) => {
    e.preventDefault();
    if (!manualOrg.trim()) {
      toast.info('Organisation name is required.');
      return;
    }
    await handleSaveLead({
      source: 'manual',
      leadType: 'business',
      businessName: manualOrg.trim(),
      roleOrNeed: manualRole.trim() || 'Website Audit & Improvement',
      country: manualCountry.trim() || 'Nigeria',
      city: manualCity.trim(),
      language: manualLang,
      websiteUrl: manualUrl.trim(),
      publicContactUrl: manualContactUrl.trim() || manualUrl.trim(),
      notes: manualNotes.trim(),
      rawSourceAttribution: 'Added manually by user',
    });
    setManualOrg('');
    setManualRole('');
    setManualUrl('');
    setManualContactUrl('');
    setManualNotes('');
    setQuickAddMode('');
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
      if (!job?.jobId) throw new Error('Audit job failed to initialize');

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
      toast.success(`Saved "${item.businessName || item.organisation}" to pipeline`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save lead.');
    }
  };

  const handleUpdateLeadPipeline = async (leadId, patchPayload) => {
    try {
      const res = await api.patch(`/cs-mentor/opportunities-hub/leads/${leadId}`, patchPayload);
      const updated = res.data?.data?.lead;
      if (updated) {
        setHub((prev) => ({
          ...(prev || {}),
          savedLeads: (prev?.savedLeads || []).map((l) => (l._id === leadId ? updated : l)),
        }));
      }
      toast.success('Lead pipeline updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update lead.');
    }
  };

  const handleGenerateDraftsForLead = async (leadId) => {
    try {
      setGeneratingDraftLeadId(leadId);
      const res = await api.post(`/cs-mentor/opportunities-hub/leads/${leadId}/generate-drafts`);
      const updated = res.data?.data?.lead;
      if (updated) {
        setHub((prev) => ({
          ...(prev || {}),
          savedLeads: (prev?.savedLeads || []).map((l) => (l._id === leadId ? updated : l)),
        }));
        setExpandedSavedLeadId(leadId);
      }
      toast.success('Generated offers + bilingual EN/FR drafts (manual review)');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate drafts.');
    } finally {
      setGeneratingDraftLeadId(null);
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

  const downloadBlobFile = (content, filename, mimeType) => {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Export failed.');
    }
  };

  const exportMarkdownFile = (mdText, filenameBase = 'site-audit-report') => {
    const safeName = String(filenameBase || 'site-audit')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .slice(0, 50);
    downloadBlobFile(mdText, `${safeName}-audit.md`, 'text/markdown;charset=utf-8');
    toast.success('Exported clean Markdown report (.md)');
  };

  const handleExportPipelineCsv = () => {
    const headers = [
      'Organisation',
      'Role_or_Need',
      'Source',
      'Attribution',
      'Country',
      'City',
      'Language',
      'URL',
      'Lead_Score',
      'Trust_Score',
      'Status',
      'FollowUp_Date',
      'Offers',
      'Notes',
    ];
    const lines = [
      headers.join(','),
      ...filteredSavedLeads.map((l) =>
        [
          l.businessName || '',
          l.roleOrNeed || l.category || '',
          l.source || '',
          l.rawSourceAttribution || '',
          l.country || '',
          l.city || '',
          l.language || 'EN',
          l.websiteUrl || '',
          l.scores?.effectiveScore ?? '',
          l.verification?.trustScore ?? '',
          l.status || 'new',
          l.followUpDate ? new Date(l.followUpDate).toISOString().slice(0, 10) : '',
          (l.offers || []).map((o) => `${o.title} (${o.effort}, ${o.priceLabel})`).join(' | '),
          l.notes || '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    downloadBlobFile(lines.join('\r\n'), 'room-zero-leads-pipeline.csv', 'text/csv;charset=utf-8');
    toast.success(`Exported ${filteredSavedLeads.length} lead(s) to CSV`);
  };

  const handleExportPipelineMarkdown = () => {
    const lines = [
      `# Room Zero — Saved Business Leads Pipeline (${filteredSavedLeads.length})`,
      '',
      '| Organisation | Source | Country | Lang | Score | Status | URL | Offers |',
      '|---|---|---|---|---:|---|---|---|',
      ...filteredSavedLeads.map((l) => {
        const s = (v) => String(v || '').replace(/\|/g, '/').replace(/\r?\n/g, ' ');
        const score = l.scores?.effectiveScore != null ? `${l.scores.effectiveScore}/100` : '—';
        const offers = (l.offers || []).map((o) => `${o.title} (${o.priceLabel})`).join('; ') || '—';
        return `| ${s(l.businessName)} | ${s(SOURCE_LABELS[l.source] || l.source)} | ${s(l.country)} | ${s(l.language || 'EN')} | ${score} | ${s(l.status || 'new')} | ${s(l.websiteUrl || 'No web presence')} | ${s(offers)} |`;
      }),
    ];
    downloadBlobFile(lines.join('\n'), 'room-zero-leads-pipeline.md', 'text/markdown;charset=utf-8');
    toast.success(`Exported ${filteredSavedLeads.length} lead(s) to Markdown`);
  };

  const report = activeAuditResult?.report || null;
  const verification = activeAuditResult?.verification || null;
  const scores = activeAuditResult?.scores || null;

  return (
    <div data-testid="cs-opportunities-view" className="space-y-4 text-xs overflow-x-hidden">
      {/* 1. HEADER CARD WITH TABS & COMPACT TARGET PROFILE DRAWER */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 font-bold text-sm sm:text-base text-slate-900 dark:text-white">
              <Briefcase className="w-4 h-4 text-emerald-500" />
              <span>Online Opportunities — Global Ethical Lead Finder &amp; Site Audit Hub</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {hub?.complianceNote} Never auto-sends messages — you verify every public audit and outreach draft personally.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="opps-target-profile-toggle"
              onClick={() => setShowTargetProfile((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 font-medium text-slate-800 dark:text-slate-100"
            >
              <Settings2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>Target Profile ({(profileForm?.skills || []).length})</span>
              {showTargetProfile ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
            {onAskMentor && (
              <button
                type="button"
                onClick={() =>
                  onAskMentor(
                    'Help me evaluate ONE verified client lead or pitch from Online Opportunities that matches my Target Profile without hurting my core learning schedule.'
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
              >
                <MessageSquare className="w-3.5 h-3.5" /> Ask Mentor
              </button>
            )}
          </div>
        </div>

        {/* 5 Section Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {[
            { id: 'finder', label: `Lead Finder (${(hub?.savedLeads || []).length} saved)` },
            { id: 'audits', label: 'Site Audits' },
            { id: 'pricing', label: 'Pricing (USD / NGN / XOF)' },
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

        {/* Target Profile Collapsible Drawer inside Header Card */}
        {showTargetProfile && profileForm && (
          <div
            data-testid="opps-target-profile"
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            {/* Skills Editor */}
            <div className="space-y-1.5">
              <div className="font-medium text-slate-700 dark:text-slate-200">
                Services I Offer (offers &amp; outreach NEVER claim skills missing here):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profileForm.skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 text-[11px]"
                  >
                    <Tag className="w-2.5 h-2.5" />
                    {skill}
                    <button
                      type="button"
                      onClick={() =>
                        setProfileForm((prev) => ({
                          ...prev,
                          skills: prev.skills.filter((s) => s !== skill),
                        }))
                      }
                      className="ml-0.5 text-rose-500 hover:text-rose-700 font-bold"
                      aria-label={`Remove ${skill}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="opps-profile-skill-input"
                  placeholder="Add skill (e.g. Next.js, Stripe, Tailwind)..."
                  value={newSkillInput}
                  onChange={(e) => setNewSkillInput(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <button
                  type="button"
                  data-testid="opps-profile-add-skill-btn"
                  onClick={() => {
                    const clean = newSkillInput.trim();
                    if (!clean) return;
                    if (!profileForm.skills.includes(clean)) {
                      setProfileForm((prev) => ({ ...prev, skills: [...prev.skills, clean] }));
                    }
                    setNewSkillInput('');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Skill
                </button>
              </div>
            </div>

            {/* Regions + Languages + Flags */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="font-medium text-slate-700 dark:text-slate-200">Target Countries &amp; Regions:</div>
                <div className="flex flex-wrap gap-1.5">
                  {profileForm.countriesAndRegions.map((reg) => (
                    <span
                      key={reg}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-800 dark:text-sky-300 text-[11px]"
                    >
                      {reg}
                      <button
                        type="button"
                        onClick={() =>
                          setProfileForm((prev) => ({
                            ...prev,
                            countriesAndRegions: prev.countriesAndRegions.filter((r) => r !== reg),
                          }))
                        }
                        className="text-rose-500 font-bold"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add region/country..."
                    value={newRegionInput}
                    onChange={(e) => setNewRegionInput(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const c = newRegionInput.trim();
                      if (c && !profileForm.countriesAndRegions.includes(c)) {
                        setProfileForm((prev) => ({ ...prev, countriesAndRegions: [...prev.countriesAndRegions, c] }));
                      }
                      setNewRegionInput('');
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-medium text-slate-700 dark:text-slate-200">Languages &amp; Filters:</div>
                <div className="flex flex-wrap items-center gap-3">
                  {['EN', 'FR'].map((lng) => (
                    <label key={lng} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={profileForm.languages.includes(lng)}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            languages: e.target.checked
                              ? [...new Set([...prev.languages, lng])]
                              : prev.languages.filter((x) => x !== lng),
                          }))
                        }
                      />
                      <span>{lng === 'EN' ? 'English (EN)' : 'Français (FR)'}</span>
                    </label>
                  ))}
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.contractOrFreelanceOnly}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, contractOrFreelanceOnly: e.target.checked }))
                    }
                  />
                  <span>Prefer Contract / Freelance engagements</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.remoteFriendlyForWestAfrica}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, remoteFriendlyForWestAfrica: e.target.checked }))
                    }
                  />
                  <span>Filter for West Africa (Nigeria / Benin) remote-friendly roles</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                data-testid="opps-profile-save-btn"
                disabled={savingProfile}
                onClick={handleSaveTargetProfile}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                {savingProfile ? 'Saving...' : 'Save Target Profile'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* SECTION 1: LEAD FINDER TAB (1. Discovery + Direct Add, 2. Verify Lead/Job, 3. Saved Business Leads) */}
      {activeTab === 'finder' && (
        <div className="space-y-4">

          {/* Multi-Source Lead Discovery Card */}
          <section
            data-testid="opps-multi-source-discovery"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Search className="w-4 h-4 text-sky-500" />
                <span>Multi-Source Lead Engine (Local Businesses + Global Remote Boards)</span>
              </div>
              <span className="text-[10px] text-slate-500">
                Mirrors: {(hub?.overpassEndpoints || []).length || 3} Overpass endpoints configured
              </span>
            </div>

            {/* Source Checkboxes */}
            <div className="flex flex-wrap gap-2">
              {(hub?.availableSources || [
                { id: 'osm_overpass', label: 'OSM Local Businesses', attribution: '© OpenStreetMap contributors' },
                { id: 'remotive', label: 'Remotive Remote Jobs', attribution: '24h delayed · max 4/day' },
                { id: 'remoteok', label: 'Remote OK', attribution: 'Link-back required' },
                { id: 'jobicy', label: 'Jobicy Remote Tech', attribution: 'Cached feed' },
                { id: 'hn_whoishiring', label: 'HN "Who is hiring"', attribution: 'Official HN API · no PII' },
              ]).map((src) => {
                const active = selectedSources.includes(src.id);
                return (
                  <button
                    key={src.id}
                    type="button"
                    data-testid={`opps-source-toggle-${src.id}`}
                    onClick={() => toggleSourceSelection(src.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-sky-500 bg-sky-500/10 text-sky-800 dark:text-sky-200 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="text-[11px]">{src.label}</div>
                    <div className="text-[9px] opacity-75">{src.attribution}</div>
                  </button>
                );
              })}
            </div>

            {/* Search Controls */}
            <form onSubmit={(e) => handleDiscoverLeads(e, { forceRefresh: false })} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                data-testid="opps-city-select"
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                disabled={!selectedSources.includes('osm_overpass')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-50"
              >
                {(hub?.cities?.length ? hub.cities : DEFAULT_CITY_PRESETS).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={!selectedSources.includes('osm_overpass')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-50"
              >
                <option value="all">All Narrow Commercial Categories</option>
                <option value="clinic">Clinics &amp; Hospitals</option>
                <option value="pharmacy">Pharmacies</option>
                <option value="school">Schools &amp; Universities</option>
                <option value="hotel">Hotels &amp; Guesthouses</option>
                <option value="restaurant">Restaurants &amp; Cafes</option>
                <option value="shop">Local Retail Shops</option>
                <option value="office">Offices &amp; Agencies</option>
                <option value="logistics">Logistics &amp; Couriers</option>
              </select>

              <button
                type="submit"
                disabled={searching}
                data-testid="opps-osm-search-btn"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold"
              >
                <Search className="w-3.5 h-3.5" />
                {searching ? 'Searching Sources...' : 'Discover Leads Across Selected Sources'}
              </button>
            </form>

            {/* Clear UI States: Searching / Retrying Countdown / Cached / Partial / Failed + Actionable Next Steps */}
            {discoveryState !== 'idle' && (
              <div data-testid="opps-discovery-state" className="space-y-2">
                {discoveryState === 'searching' && (
                  <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2.5 flex items-center gap-2 text-sky-800 dark:text-sky-200">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Querying selected sources (respecting 24h cache, Overpass 1-slot queue, and API limits)…</span>
                  </div>
                )}

                {discoveryState === 'retrying' && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 flex items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
                    <div className="flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>
                        Primary Overpass mirror busy — retrying / failing over cleanly (next check in ~{retryCountdownSec}s)…
                      </span>
                    </div>
                  </div>
                )}

                {(discoveryState === 'cached' || discoveryState === 'partial') && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
                    <div className="space-y-0.5">
                      <div className="font-semibold">
                        {discoveryState === 'cached'
                          ? 'Loaded cached results (respecting public rate limits)'
                          : 'Partial or cached fallback results displayed'}
                      </div>
                      {searchWarning && <div className="text-[11px]">{searchWarning}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDiscoverLeads(e, { forceRefresh: true })}
                      className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-amber-500/40 font-medium inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Refresh Live
                    </button>
                  </div>
                )}

                {discoveryState === 'failed' && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-rose-900 dark:text-rose-200">
                    <div className="space-y-0.5 flex-1">
                      <div className="font-semibold">Public search mirrors temporarily unreachable</div>
                      <div className="text-[11px]">{searchWarning}</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        data-testid="opps-retry-discover-btn"
                        onClick={(e) => handleDiscoverLeads(e, { forceRefresh: true })}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAddMode('manual')}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-medium"
                      >
                        Manual Add
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAddMode('paste')}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-medium"
                      >
                        Paste URL
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {searchMeta && <div className="text-[11px] text-slate-500">{searchMeta}</div>}
            {attributionNotices.length > 0 && (
              <div data-testid="opps-attribution-banner" className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                {attributionNotices.map((attr, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900">
                    {attr}
                  </span>
                ))}
              </div>
            )}

            {/* Quick Add Strip: Paste URL / Manual Add / Import CSV */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <span className="text-[11px] font-medium text-slate-500">Or add leads directly:</span>
              <button
                type="button"
                data-testid="opps-toggle-paste-url"
                onClick={() => setQuickAddMode((m) => (m === 'paste' ? '' : 'paste'))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 inline-flex items-center gap-1"
              >
                <Globe className="w-3 h-3 text-sky-500" /> Paste URL (Audit &amp; Save)
              </button>
              <button
                type="button"
                data-testid="opps-toggle-csv-import"
                onClick={() => setQuickAddMode((m) => (m === 'csv' ? '' : 'csv'))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 inline-flex items-center gap-1"
              >
                <Upload className="w-3 h-3 text-emerald-500" /> Import CSV
              </button>
              <button
                type="button"
                data-testid="opps-toggle-manual-add"
                onClick={() => setQuickAddMode((m) => (m === 'manual' ? '' : 'manual'))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Manual Add
              </button>
            </div>

            {quickAddMode === 'paste' && (
              <form onSubmit={handlePasteUrlAndSave} className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  data-testid="opps-paste-url-input"
                  placeholder="https://company-website.example"
                  value={pasteUrl}
                  onChange={(e) => setPasteUrl(e.target.value)}
                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Organisation name (optional)"
                  value={pasteBizName}
                  onChange={(e) => setPasteBizName(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <div className="flex gap-1.5">
                  <select
                    value={pasteCountry}
                    onChange={(e) => setPasteCountry(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 flex-1"
                  >
                    <option value="Nigeria">Nigeria</option>
                    <option value="Benin">Benin</option>
                    <option value="Ghana">Ghana</option>
                    <option value="Kenya">Kenya</option>
                    <option value="United Kingdom">United Kingdom</option>
                    <option value="United States">United States</option>
                    <option value="Global Remote">Other / Global</option>
                  </select>
                  <button
                    type="submit"
                    disabled={pastingUrl}
                    data-testid="opps-paste-url-submit"
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold"
                  >
                    {pastingUrl ? 'Auditing...' : 'Audit & Save'}
                  </button>
                </div>
              </form>
            )}

            {quickAddMode === 'csv' && (
              <form onSubmit={handleImportCsv} className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Import Public Organisation CSV (columns: organisation,role_or_need,country,city,language,url,description)
                  </span>
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="text-[11px]" />
                </div>
                <textarea
                  rows={3}
                  data-testid="opps-csv-textarea"
                  placeholder={'organisation,role_or_need,country,city,language,url\nClinique Espoir,Booking portal,Benin,Cotonou,FR,https://clinique-espoir.bj'}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 font-mono text-[11px]"
                />
                <button
                  type="submit"
                  disabled={importingCsv}
                  data-testid="opps-csv-submit"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                >
                  {importingCsv ? 'Importing...' : 'Import CSV Rows'}
                </button>
              </form>
            )}

            {quickAddMode === 'manual' && (
              <form onSubmit={handleManualAddLead} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Organisation name *"
                  value={manualOrg}
                  onChange={(e) => setManualOrg(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Role / Web Need (e.g. Payments Portal)"
                  value={manualRole}
                  onChange={(e) => setManualRole(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Website URL (blank if no web presence)"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Country (Nigeria, Benin, UK, etc.)"
                  value={manualCountry}
                  onChange={(e) => setManualCountry(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  placeholder="City"
                  value={manualCity}
                  onChange={(e) => setManualCity(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <select
                  value={manualLang}
                  onChange={(e) => setManualLang(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="EN">EN</option>
                  <option value="FR">FR</option>
                  <option value="Other">Other</option>
                </select>
                <input
                  type="text"
                  placeholder="Public Contact Page URL"
                  value={manualContactUrl}
                  onChange={(e) => setManualContactUrl(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Notes"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                >
                  Save Manual Lead
                </button>
              </form>
            )}

            {/* Discovered Results Grid */}
            {searchResults.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  Discovered {searchResults.length} Verified Candidates (Ranked by Need × Fit × Trust · Heuristic, not proof)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {searchResults.map((lead, idx) => {
                    const topOffer = lead.offers?.[0];
                    const hasSite = lead.has_website !== false && Boolean(lead.websiteUrl || lead.url);
                    const score = lead.scores?.effectiveScore;
                    return (
                      <div
                        key={lead.id || lead.externalId || idx}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 bg-slate-50/70 dark:bg-slate-900/40"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                              <span>{lead.businessName || lead.organisation}</span>
                              {typeof score === 'number' && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono">
                                  Score {score}/100
                                </span>
                              )}
                              {!hasSite && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-medium">
                                  No web presence
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {lead.role_or_need || lead.category} · {lead.city ? `${lead.city}, ` : ''}{lead.country} ({lead.language || 'EN'})
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveLead(lead)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] shrink-0"
                          >
                            <BookmarkPlus className="w-3 h-3" /> Save
                          </button>
                        </div>

                        {(lead.url || lead.websiteUrl) && (
                          <a
                            href={lead.url || lead.websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] break-all text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                          >
                            {lead.url || lead.websiteUrl} <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        )}

                        {topOffer && (
                          <div className="text-[11px] text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 rounded p-2 border border-slate-200/80 dark:border-slate-800">
                            <b>Offer:</b> {topOffer.title} · <span className="font-mono">{topOffer.effort} · {topOffer.priceLabel}</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                          <span>{lead.raw_source_attribution}</span>
                          {hasSite && (
                            <button
                              type="button"
                              onClick={() => handleRunAudit(lead.url || lead.websiteUrl, lead.businessName || lead.organisation, lead.country)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
                            >
                              <Globe className="w-3 h-3" /> Deep Site Audit
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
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
                  placeholder={verifyLeadType === 'job' ? 'Employer / company name...' : 'Business / org name...'}
                  value={verifyName}
                  onChange={(e) => setVerifyName(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <input
                  type="text"
                  data-testid="opps-verify-url"
                  placeholder="https://organization-website.com (optional)"
                  value={verifyUrl}
                  onChange={(e) => setVerifyUrl(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Country (Nigeria, Benin, UK, USA...)"
                  value={verifyCountry}
                  onChange={(e) => setVerifyCountry(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>

              {verifyLeadType === 'job' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Recruiter email (checks corporate vs gmail)..."
                      value={verifyEmail}
                      onChange={(e) => setVerifyEmail(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="text"
                      placeholder="Contact channel (portal / email / telegram)..."
                      value={verifyChannel}
                      onChange={(e) => setVerifyChannel(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="text"
                      placeholder="Stated pay (e.g. ₦300k/mo or $500/wk)..."
                      value={verifyPay}
                      onChange={(e) => setVerifyPay(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <textarea
                    rows={3}
                    data-testid="opps-verify-job-text"
                    placeholder="Paste job posting text to screen for upfront fees, cheque/money-mule traps, free webmail, WhatsApp-only requests..."
                    value={verifyJobText}
                    onChange={(e) => setVerifyJobText(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={verifyingLead}
                  data-testid="opps-verify-submit-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {verifyingLead ? 'Verifying Signals...' : 'Verify Legitimacy & Score'}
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
                        offers: verifyPreview.siteAudit?.offers || [],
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
                      <div>Matched Profile Skills: {(verifyPreview.verification.fitSignals?.matchedProfileSkills || []).join(', ') || 'General web fit'}</div>
                      <div>Country / Currency: {verifyPreview.verification.fitSignals?.country} ({verifyPreview.verification.fitSignals?.likelyCurrency})</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Saved Business Leads Pipeline Table */}
          <section
            data-testid="opps-leads-table"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div data-testid="opps-saved-leads-count" className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Filter className="w-4 h-4 text-emerald-500" />
                <span>Saved Business Leads ({filteredSavedLeads.length} / {(hub?.savedLeads || []).length})</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="opps-export-leads-csv"
                  disabled={filteredSavedLeads.length === 0}
                  onClick={handleExportPipelineCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <Download className="w-3 h-3" /> Export CSV
                </button>
                <button
                  type="button"
                  data-testid="opps-export-leads-md"
                  disabled={filteredSavedLeads.length === 0}
                  onClick={handleExportPipelineMarkdown}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                >
                  <FileText className="w-3 h-3" /> Export Markdown
                </button>
              </div>
            </div>

            {/* Table Filters & Sort Controls */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <input
                type="text"
                data-testid="opps-filter-search"
                placeholder="Search org / notes..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="col-span-2 sm:col-span-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
              <select
                data-testid="opps-filter-source"
                value={filterSource}
                onChange={(e) => setFilterSource(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              >
                <option value="all">All Sources</option>
                {Object.entries(SOURCE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <input
                type="text"
                data-testid="opps-filter-country"
                placeholder="Filter country..."
                value={filterCountry}
                onChange={(e) => setFilterCountry(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              />
              <select
                data-testid="opps-filter-language"
                value={filterLang}
                onChange={(e) => setFilterLang(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              >
                <option value="all">All Languages</option>
                <option value="EN">EN</option>
                <option value="FR">FR</option>
                <option value="Other">Other</option>
              </select>
              <select
                data-testid="opps-filter-status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              >
                <option value="all">All Statuses</option>
                {PIPELINE_STATUS_OPTIONS.map((st) => (
                  <option key={st.value} value={st.value}>{st.label}</option>
                ))}
              </select>
              <div className="flex gap-1">
                <select
                  data-testid="opps-filter-score"
                  value={filterMinScore}
                  onChange={(e) => setFilterMinScore(Number(e.target.value))}
                  className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1.5"
                >
                  <option value={0}>Score: Any</option>
                  <option value={50}>50+</option>
                  <option value={70}>70+</option>
                  <option value={85}>85+</option>
                </select>
                <select
                  data-testid="opps-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1.5"
                >
                  <option value="score_desc">Score ↓</option>
                  <option value="newest">Newest</option>
                  <option value="org_asc">Org A–Z</option>
                </select>
              </div>
            </div>

            {filteredSavedLeads.length === 0 ? (
              <p className="text-slate-500">
                {(hub?.savedLeads || []).length === 0
                  ? 'No saved leads yet. Run Multi-Source Discovery above, Paste a URL, Import CSV, or Verify a Job Post.'
                  : 'No saved leads match the current filters.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredSavedLeads.map((l) => {
                  const isExpanded = expandedSavedLeadId === l._id;
                  const uiStatus = l.status || 'new';
                  const editDraft = overrideEdits[l._id] || {
                    score: l.scores?.manualOverride ?? l.scores?.effectiveScore ?? '',
                    reason: l.scores?.overrideReason ?? '',
                  };
                  const noteVal = leadNotesDraft[l._id] ?? l.notes ?? '';
                  const followUpStr = l.followUpDate ? new Date(l.followUpDate).toISOString().slice(0, 10) : '';

                  return (
                    <div
                      key={l._id}
                      data-testid={`saved-lead-${l._id}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono">
                              {SOURCE_LABELS[l.source] || l.source}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white truncate">{l.businessName}</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-[10px]">
                              {l.language || 'EN'}
                            </span>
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
                            {l.roleOrNeed || l.category} · {l.city ? `${l.city}, ` : ''}{l.country}{' '}
                            {l.websiteUrl ? `· ${l.websiteUrl}` : '· No web presence'}
                          </div>
                          {l.rawSourceAttribution && (
                            <div className="text-[10px] text-slate-400">{l.rawSourceAttribution}</div>
                          )}
                        </div>

                        {/* Pipeline Status, Follow-Up & Actions */}
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <select
                            data-testid={`lead-status-select-${l._id}`}
                            value={uiStatus}
                            onChange={(e) => handleUpdateLeadPipeline(l._id, { status: e.target.value })}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] font-medium"
                          >
                            {PIPELINE_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>

                          <button
                            type="button"
                            data-testid={`lead-expand-btn-${l._id}`}
                            onClick={() => setExpandedSavedLeadId(isExpanded ? null : l._id)}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
                          >
                            {isExpanded ? 'Hide Details' : 'Offers / Drafts'}
                          </button>

                          {l.websiteUrl && (
                            <button
                              type="button"
                              onClick={() => handleRunAudit(l.websiteUrl, l.businessName, l.country, l._id)}
                              className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
                            >
                              Audit Site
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
                        <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-3 text-[11px]">
                          {/* Notes + Follow-up Date */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="sm:col-span-2 flex gap-1.5">
                              <input
                                type="text"
                                placeholder="Pipeline notes (manual outreach status, reply details...)"
                                value={noteVal}
                                onChange={(e) =>
                                  setLeadNotesDraft((prev) => ({ ...prev, [l._id]: e.target.value }))
                                }
                                className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdateLeadPipeline(l._id, { notes: noteVal })}
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                Save Note
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <input
                                type="date"
                                value={followUpStr}
                                onChange={(e) =>
                                  handleUpdateLeadPipeline(l._id, {
                                    followUpDate: e.target.value || null,
                                  })
                                }
                                className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                              />
                            </div>
                          </div>

                          {/* Offers ("What I Could Offer") */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                What I Could Offer (Evidence-Backed &amp; Profile-Matched)
                              </span>
                              <button
                                type="button"
                                disabled={generatingDraftLeadId === l._id}
                                onClick={() => handleGenerateDraftsForLead(l._id)}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1"
                              >
                                <Sparkles className="w-3 h-3" />
                                {generatingDraftLeadId === l._id ? 'Generating...' : 'Generate Offers & EN/FR Drafts'}
                              </button>
                            </div>

                            {l.offers?.length > 0 && (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                {l.offers.map((off, oIdx) => (
                                  <div key={oIdx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-2.5 space-y-1">
                                    <div className="font-semibold text-slate-900 dark:text-white">{off.title}</div>
                                    <div className="font-mono text-emerald-700 dark:text-emerald-300 font-bold">
                                      Effort {off.effort} · {off.priceLabel}
                                    </div>
                                    <p className="text-slate-600 dark:text-slate-300">{off.why}</p>
                                    {off.evidenceRef && (
                                      <p className="text-[10px] text-slate-500 break-words"><b>Evidence:</b> {off.evidenceRef}</p>
                                    )}
                                    {off.firstStep && (
                                      <p className="text-[10px] text-sky-700 dark:text-sky-300"><b>Low-risk 1st step:</b> {off.firstStep}</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Side-by-side EN / FR Drafts on Lead */}
                          {(l.outreachDraftEn || l.outreachDraftFr) && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 space-y-1">
                                <div className="flex items-center justify-between font-semibold">
                                  <span>English Draft (Manual Review Only)</span>
                                  <button type="button" onClick={() => copyText(l.outreachDraftEn)} className="text-sky-600 inline-flex items-center gap-1">
                                    <Copy className="w-3 h-3" /> Copy
                                  </button>
                                </div>
                                <pre className="whitespace-pre-wrap font-sans bg-slate-50 dark:bg-slate-950 p-2 rounded">{l.outreachDraftEn}</pre>
                              </div>
                              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 space-y-1">
                                <div className="flex items-center justify-between font-semibold">
                                  <span>Brouillon Français (Vouvoiement)</span>
                                  <button type="button" onClick={() => copyText(l.outreachDraftFr)} className="text-sky-600 inline-flex items-center gap-1">
                                    <Copy className="w-3 h-3" /> Copy
                                  </button>
                                </div>
                                <pre className="whitespace-pre-wrap font-sans bg-slate-50 dark:bg-slate-950 p-2 rounded">{l.outreachDraftFr}</pre>
                              </div>
                            </div>
                          )}

                          {l.verification?.scamFlags?.length > 0 && (
                            <div className="p-2 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300">
                              <b>Scam Flags:</b> {l.verification.scamFlags.map((sf) => sf.detail).join(' | ')}
                            </div>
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
                          source: 'paste_url',
                          businessName: auditBusinessName || report.site_type || activeAuditResult.websiteUrl,
                          websiteUrl: activeAuditResult.websiteUrl,
                          country: auditCountry,
                          offers: activeAuditResult.offers || [],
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

      {/* SECTION 3: EDITABLE RATE CARD IN USD / NGN / XOF */}
      {activeTab === 'pricing' && (
        <section data-testid="opps-pricing-section" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">
                Editable Rate Card — USD (Foreign), NGN (Nigeria ₦) &amp; XOF (Benin FCFA) ({hub?.pricingMeta?.asOfDate})
              </div>
              <p className="text-[11px] text-slate-500">
                {hub?.pricingMeta?.currencyNote} Live exchange rates are never invented — enter your own manual reference below if needed.
              </p>
            </div>
            <button
              type="button"
              data-testid="opps-ratecard-save-btn"
              disabled={savingRates}
              onClick={handleSaveRateCard}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            >
              {savingRates ? 'Saving...' : 'Save Rate Card'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 p-2.5 border border-slate-200 dark:border-slate-800">
            <span className="font-medium text-slate-700 dark:text-slate-200">Manual FX Note (optional):</span>
            <input
              type="text"
              data-testid="opps-manual-fx-input"
              placeholder="e.g. Manual reference: $1 ≈ ₦1,600 / 610 FCFA (user-entered)"
              value={manualFxNote}
              onChange={(e) => setManualFxNote(e.target.value)}
              className="flex-1 min-w-[220px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-[11px]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {rateCardDraft.map((pkg, idx) => (
              <div
                key={pkg.key}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 flex flex-col justify-between space-y-2.5"
              >
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">{pkg.title}</div>
                  <div className="font-mono text-emerald-700 dark:text-emerald-300 font-bold text-[11px]">
                    {pkg.usdRange?.label || '$150 – $350'} · {pkg.ngnRange?.label} · {pkg.xofRange?.label}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{pkg.valueReasoning}</p>
                  <ul className="list-disc pl-4 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                    {(pkg.scopeBullets || []).map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-[10px]">
                  <div>
                    <label className="block text-slate-500">Foreign Rate (USD $):</label>
                    <input
                      type="text"
                      value={pkg.usdRange?.label || ''}
                      onChange={(e) =>
                        setRateCardDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, usdRange: { ...(item.usdRange || {}), currency: 'USD', label: e.target.value } } : item
                          )
                        )
                      }
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500">Nigeria Rate (NGN ₦):</label>
                    <input
                      type="text"
                      value={pkg.ngnRange?.label || ''}
                      onChange={(e) =>
                        setRateCardDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, ngnRange: { ...(item.ngnRange || {}), currency: 'NGN', label: e.target.value } } : item
                          )
                        )
                      }
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500">Benin Rate (XOF FCFA):</label>
                    <input
                      type="text"
                      value={pkg.xofRange?.label || ''}
                      onChange={(e) =>
                        setRateCardDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, xofRange: { ...(item.xofRange || {}), currency: 'XOF', label: e.target.value } } : item
                          )
                        )
                      }
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 4: SIDE-HUSTLE LIBRARY (M8 11 RATED + CUSTOM RUBRIC EVALUATOR) */}
      {activeTab === 'hustles' && (
        <section data-testid="opps-hustles-library" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3">
          <div className="font-semibold text-slate-900 dark:text-white">
            M8 AI Side-Hustle Library (User-Supplied Chat List, Deterministically Scored)
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!evalTitle.trim()) return;
              try {
                setEvaluatingIdea(true);
                const res = await api.post('/cs-mentor/career-navigator/evaluate', {
                  title: evalTitle.trim(),
                  description: evalDesc.trim(),
                });
                setEvalResult(res.data?.data?.evaluation || null);
              } catch (err) {
                toast.error(err.response?.data?.message || 'Could not evaluate opportunity.');
              } finally {
                setEvaluatingIdea(false);
              }
            }}
            className="flex flex-col sm:flex-row gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3"
          >
            <input
              type="text"
              data-testid="career-eval-title"
              placeholder="Test any opportunity or side-hustle idea against the 6-dimension rubric..."
              value={evalTitle}
              onChange={(e) => setEvalTitle(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              placeholder="Optional details..."
              value={evalDesc}
              onChange={(e) => setEvalDesc(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={evaluatingIdea}
              data-testid="career-eval-submit"
              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium shrink-0"
            >
              {evaluatingIdea ? 'Scoring...' : 'Evaluate Idea'}
            </button>
          </form>

          {evalResult && (
            <div data-testid="career-eval-result" className="rounded-xl border border-sky-500/35 bg-sky-500/5 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{evalResult.title}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{evalResult.totalScore}/100</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${VERDICT_BADGE[evalResult.verdict] || ''}`}>
                    {evalResult.verdict}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px]">
                    Certainty: {evalResult.certainty}
                  </span>
                </div>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{evalResult.reason}</p>
              <p className="text-[10px] text-slate-500">{evalResult.sourceTag}</p>
            </div>
          )}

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
            Bilingual Outreach Drafts (English &amp; Français — Manual Review Only)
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
