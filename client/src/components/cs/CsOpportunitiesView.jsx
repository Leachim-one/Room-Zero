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
import { filePicker } from '../../platform';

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
  const discoverAbortRef = useRef(null);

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

  const handleCancelDiscovery = () => {
    if (discoverAbortRef.current) {
      discoverAbortRef.current.abort();
      discoverAbortRef.current = null;
    }
    stopRetryCountdown();
    setSearching(false);
    setDiscoveryState('idle');
    toast.info('Lead discovery cancelled.');
  };

  const handleDiscoverLeads = async (e, { forceRefresh = false } = {}) => {
    if (e?.preventDefault) e.preventDefault();
    if (discoverAbortRef.current) {
      discoverAbortRef.current.abort();
    }
    const controller = new AbortController();
    discoverAbortRef.current = controller;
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
      const res = await api.post(
        '/cs-mentor/opportunities-hub/discover',
        {
          sources: selectedSources,
          cityId,
          category,
          forceRefresh,
        },
        { signal: controller.signal }
      );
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
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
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

  const handleNativeCsvPick = async () => {
    try {
      const picked = await filePicker.pickFiles({ accept: '.csv,text/csv' });
      const first = picked?.[0];
      if (!first) return;
      if (first.file && typeof first.file.text === 'function') {
        const text = await first.file.text();
        if (text) setCsvText(text);
      } else if (first.text) {
        setCsvText(first.text);
      }
    } catch {
      toast.error('Could not read CSV file.');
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
    <div data-testid="cs-opportunities-view" className="space-y-5 text-sm overflow-x-hidden">
      {/* 1. HEADER CARD WITH TABS & COMPACT TARGET PROFILE DRAWER */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3.5 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 font-display font-semibold text-base text-[var(--text-primary)]">
              <Briefcase className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Online Opportunities — Global Ethical Lead Finder &amp; Site Audit Hub</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
              {hub?.complianceNote} Never auto-sends messages — you verify every public audit and outreach draft personally.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="opps-target-profile-toggle"
              onClick={() => setShowTargetProfile((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors"
            >
              <Settings2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Target Profile ({(profileForm?.skills || []).length})</span>
              {showTargetProfile ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            {onAskMentor && (
              <button
                type="button"
                onClick={() =>
                  onAskMentor(
                    'Help me evaluate ONE verified client lead or pitch from Online Opportunities that matches my Target Profile without hurting my core learning schedule.'
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
              >
                <MessageSquare className="w-4 h-4 shrink-0" /> Ask Mentor
              </button>
            )}
          </div>
        </div>

        {/* 5 Section Tabs */}
        <div className="flex items-center gap-2 pt-1 overflow-x-auto pb-1 no-scrollbar">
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
              className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs font-medium transition-colors ${
                activeTab === t.id
                  ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                  : 'bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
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
            className="pt-3.5 border-t border-[var(--border-subtle)] space-y-4"
          >
            {/* Skills Editor */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Services I Offer (offers &amp; outreach NEVER claim skills missing here):
              </div>
              <div className="flex flex-wrap gap-2">
                {profileForm.skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 pl-3 pr-1 rounded-full bg-[var(--success-soft)] text-[var(--success)] border border-[var(--border-subtle)] text-xs min-h-[44px]"
                  >
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setProfileForm((prev) => ({
                          ...prev,
                          skills: prev.skills.filter((s) => s !== skill),
                        }))
                      }
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--bg-surface)] font-bold"
                      aria-label={`Remove ${skill}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  data-testid="opps-profile-skill-input"
                  placeholder="Add skill (e.g. Next.js, Stripe, Tailwind)..."
                  value={newSkillInput}
                  onChange={(e) => setNewSkillInput(e.target.value)}
                  className="flex-1 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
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
                  className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" /> Add Skill
                </button>
              </div>
            </div>

            {/* Regions + Languages + Flags */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text-primary)]">Target Countries &amp; Regions:</div>
                <div className="flex flex-wrap gap-2">
                  {profileForm.countriesAndRegions.map((reg) => (
                    <span
                      key={reg}
                      className="inline-flex items-center gap-1.5 pl-3 pr-1 rounded-full bg-[var(--info-soft)] text-[var(--info)] text-xs min-h-[44px]"
                    >
                      <span>{reg}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setProfileForm((prev) => ({
                            ...prev,
                            countriesAndRegions: prev.countriesAndRegions.filter((r) => r !== reg),
                          }))
                        }
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--bg-surface)] font-bold"
                        aria-label={`Remove ${reg}`}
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
                    className="flex-1 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]"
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
                    className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="space-y-2 text-xs sm:text-sm">
                <div className="text-xs font-semibold text-[var(--text-primary)]">Languages &amp; Filters:</div>
                <div className="flex flex-wrap items-center gap-3">
                  {['EN', 'FR'].map((lng) => (
                    <label key={lng} className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer text-[var(--text-primary)]">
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
                        className="w-5 h-5 accent-[var(--accent)]"
                      />
                      <span>{lng === 'EN' ? 'English (EN)' : 'Français (FR)'}</span>
                    </label>
                  ))}
                </div>
                <label className="flex items-center gap-2 min-h-[44px] cursor-pointer text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={profileForm.contractOrFreelanceOnly}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, contractOrFreelanceOnly: e.target.checked }))
                    }
                    className="w-5 h-5 accent-[var(--accent)]"
                  />
                  <span>Prefer Contract / Freelance engagements</span>
                </label>
                <label className="flex items-center gap-2 min-h-[44px] cursor-pointer text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={profileForm.remoteFriendlyForWestAfrica}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, remoteFriendlyForWestAfrica: e.target.checked }))
                    }
                    className="w-5 h-5 accent-[var(--accent)]"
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
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
              >
                {savingProfile ? 'Saving...' : 'Save Target Profile'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* SECTION 1: LEAD FINDER TAB */}
      {activeTab === 'finder' && (
        <div className="space-y-4">
          {/* Multi-Source Lead Discovery Card */}
          <section
            data-testid="opps-multi-source-discovery"
            className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3.5 shadow-[var(--shadow-sm)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>Multi-Source Lead Engine (Local Businesses + Global Remote Boards)</span>
              </div>
              <span className="text-xs text-[var(--text-tertiary)]">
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
                    className={`min-h-[48px] px-3 py-2 rounded-[10px] border text-left transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-xs">{src.label}</div>
                    <div className="text-xs text-[var(--text-tertiary)] font-normal">{src.attribution}</div>
                  </button>
                );
              })}
            </div>

            {/* Search Controls */}
            <form onSubmit={(e) => handleDiscoverLeads(e, { forceRefresh: false })} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
              <div className="space-y-1">
                <label
                  htmlFor="opps-city-select"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Target City
                </label>
                <select
                  id="opps-city-select"
                  data-testid="opps-city-select"
                  value={cityId}
                  onChange={(e) => setCityId(e.target.value)}
                  disabled={!selectedSources.includes('osm_overpass')}
                  className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] disabled:opacity-50"
                >
                  {(hub?.cities?.length ? hub.cities : DEFAULT_CITY_PRESETS).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="opps-category-select"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Business Category
                </label>
                <select
                  id="opps-category-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={!selectedSources.includes('osm_overpass')}
                  className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] disabled:opacity-50"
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
              </div>

              <div className="sm:col-span-2 flex gap-2">
                <button
                  type="submit"
                  disabled={searching}
                  data-testid="opps-osm-search-btn"
                  className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
                >
                  <Search className="w-4 h-4 shrink-0" />
                  {searching ? 'Searching Sources...' : 'Discover Leads Across Selected Sources'}
                </button>
                {searching && (
                  <button
                    type="button"
                    data-testid="opps-discover-cancel-btn"
                    onClick={handleCancelDiscovery}
                    className="min-h-[48px] px-4 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] shrink-0"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Discovery States */}
            {discoveryState !== 'idle' && (
              <div data-testid="opps-discovery-state" className="space-y-2">
                {discoveryState === 'searching' && (
                  <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--info-soft)] p-3 flex items-center justify-between gap-2 text-xs sm:text-sm text-[var(--info)]">
                    <div className="flex items-center gap-2 min-w-0">
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      <span>Querying selected sources (respecting 24h cache, Overpass 1-slot queue, and API limits)…</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelDiscovery}
                      className="min-h-[44px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {discoveryState === 'retrying' && (
                  <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--warning-soft)] p-3 flex items-center justify-between gap-2 text-xs sm:text-sm text-[var(--warning)]">
                    <div className="flex items-center gap-2 min-w-0">
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      <span>
                        Primary Overpass mirror busy — retrying / failing over cleanly (next check in ~{retryCountdownSec}s)…
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelDiscovery}
                      className="min-h-[44px] px-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {(discoveryState === 'cached' || discoveryState === 'partial') && (
                  <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--warning-soft)] p-3 flex flex-wrap items-center justify-between gap-2 text-[var(--text-primary)]">
                    <div className="space-y-0.5">
                      <div className="font-semibold text-xs sm:text-sm">
                        {discoveryState === 'cached'
                          ? 'Loaded cached results (respecting public rate limits)'
                          : 'Partial or cached fallback results displayed'}
                      </div>
                      {searchWarning && <div className="text-xs text-[var(--text-secondary)]">{searchWarning}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDiscoverLeads(e, { forceRefresh: true })}
                      className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Refresh Live
                    </button>
                  </div>
                )}

                {discoveryState === 'failed' && (
                  <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--danger-soft)] p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-[var(--text-primary)]">
                    <div className="space-y-0.5 flex-1">
                      <div className="font-semibold text-sm text-[var(--danger)]">Public search mirrors temporarily unreachable</div>
                      <div className="text-xs text-[var(--text-secondary)]">{searchWarning}</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        data-testid="opps-retry-discover-btn"
                        onClick={(e) => handleDiscoverLeads(e, { forceRefresh: true })}
                        className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--danger)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAddMode('manual')}
                        className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium"
                      >
                        Manual Add
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAddMode('paste')}
                        className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium"
                      >
                        Paste URL
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {searchMeta && <div className="text-xs text-[var(--text-tertiary)]">{searchMeta}</div>}
            {attributionNotices.length > 0 && (
              <div data-testid="opps-attribution-banner" className="text-xs text-[var(--text-secondary)] flex flex-wrap gap-2">
                {attributionNotices.map((attr, idx) => (
                  <span key={idx} className="px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                    {attr}
                  </span>
                ))}
              </div>
            )}

            {/* Quick Add Strip: Paste URL / Manual Add / Import CSV */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Or add leads directly:</span>
              <button
                type="button"
                data-testid="opps-toggle-paste-url"
                onClick={() => setQuickAddMode((m) => (m === 'paste' ? '' : 'paste'))}
                className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" /> Paste URL (Audit &amp; Save)
              </button>
              <button
                type="button"
                data-testid="opps-toggle-csv-import"
                onClick={() => setQuickAddMode((m) => (m === 'csv' ? '' : 'csv'))}
                className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--success)] shrink-0" /> Import CSV
              </button>
              <button
                type="button"
                data-testid="opps-toggle-manual-add"
                onClick={() => setQuickAddMode((m) => (m === 'manual' ? '' : 'manual'))}
                className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" /> Manual Add
              </button>
            </div>

            {quickAddMode === 'paste' && (
              <form onSubmit={handlePasteUrlAndSave} className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="opps-paste-url-input" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Website URL
                  </label>
                  <input
                    id="opps-paste-url-input"
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    data-testid="opps-paste-url-input"
                    placeholder="https://company-website.example"
                    value={pasteUrl}
                    onChange={(e) => setPasteUrl(e.target.value)}
                    className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-base text-[var(--text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="opps-paste-biz-input" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Organisation Name (Optional)
                  </label>
                  <input
                    id="opps-paste-biz-input"
                    type="text"
                    placeholder="Organisation name"
                    value={pasteBizName}
                    onChange={(e) => setPasteBizName(e.target.value)}
                    className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-base text-[var(--text-primary)]"
                  />
                </div>
                <div className="flex gap-2 items-end">
                  <div className="flex-1 space-y-1">
                    <label htmlFor="opps-paste-country" className="block text-xs font-medium text-[var(--text-secondary)]">
                      Country
                    </label>
                    <select
                      id="opps-paste-country"
                      value={pasteCountry}
                      onChange={(e) => setPasteCountry(e.target.value)}
                      className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-2 text-base sm:text-sm text-[var(--text-primary)]"
                    >
                      <option value="Nigeria">Nigeria</option>
                      <option value="Benin">Benin</option>
                      <option value="Ghana">Ghana</option>
                      <option value="Kenya">Kenya</option>
                      <option value="United Kingdom">United Kingdom</option>
                      <option value="United States">United States</option>
                      <option value="Global Remote">Other / Global</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={pastingUrl}
                    data-testid="opps-paste-url-submit"
                    className="min-h-[48px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold shrink-0"
                  >
                    {pastingUrl ? 'Auditing...' : 'Audit & Save'}
                  </button>
                </div>
              </form>
            )}

            {quickAddMode === 'csv' && (
              <form onSubmit={handleImportCsv} className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="opps-csv-textarea" className="text-xs font-medium text-[var(--text-primary)]">
                    Import Public Organisation CSV (columns: organisation,role_or_need,country,city,language,url,description)
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      data-testid="opps-csv-pick-btn"
                      onClick={handleNativeCsvPick}
                      className="min-h-[44px] px-3 py-1.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" /> Choose CSV File
                    </button>
                    <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="sr-only" aria-label="Upload CSV file" />
                  </div>
                </div>
                <textarea
                  id="opps-csv-textarea"
                  rows={3}
                  data-testid="opps-csv-textarea"
                  placeholder={'organisation,role_or_need,country,city,language,url\nClinique Espoir,Booking portal,Benin,Cotonou,FR,https://clinique-espoir.bj'}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 font-mono text-base sm:text-sm text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  disabled={importingCsv}
                  data-testid="opps-csv-submit"
                  className="w-full sm:w-auto min-h-[48px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold"
                >
                  {importingCsv ? 'Importing...' : 'Import CSV Rows'}
                </button>
              </form>
            )}

            {quickAddMode === 'manual' && (
              <form onSubmit={handleManualAddLead} className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="Organisation name *"
                  value={manualOrg}
                  onChange={(e) => setManualOrg(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  placeholder="Role / Web Need (e.g. Payments Portal)"
                  value={manualRole}
                  onChange={(e) => setManualRole(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  placeholder="Website URL (blank if no web presence)"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  placeholder="Country (Nigeria, Benin, UK, etc.)"
                  value={manualCountry}
                  onChange={(e) => setManualCountry(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  placeholder="City"
                  value={manualCity}
                  onChange={(e) => setManualCity(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
                <select
                  value={manualLang}
                  onChange={(e) => setManualLang(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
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
                  className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  placeholder="Notes"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="sm:col-span-2 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold"
                >
                  Save Manual Lead
                </button>
              </form>
            )}

            {/* Discovered Results Grid */}
            {searchResults.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <div className="font-semibold text-[var(--text-primary)]">
                  Discovered {searchResults.length} Verified Candidates (Ranked by Need × Fit × Trust · Heuristic, not proof)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {searchResults.map((lead, idx) => {
                    const topOffer = lead.offers?.[0];
                    const hasSite = lead.has_website !== false && Boolean(lead.websiteUrl || lead.url);
                    const score = lead.scores?.effectiveScore;
                    return (
                      <div
                        key={lead.id || lead.externalId || idx}
                        className="rounded-[12px] border border-[var(--border-subtle)] p-3.5 space-y-2 bg-[var(--bg-inset)]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-[var(--text-primary)] flex flex-wrap items-center gap-1.5">
                              <span>{lead.businessName || lead.organisation}</span>
                              {typeof score === 'number' && (
                                <span className="px-2 py-0.5 rounded-[6px] bg-[var(--success-soft)] text-[var(--success)] text-xs font-mono tabular-nums">
                                  Score {score}/100
                                </span>
                              )}
                              {!hasSite && (
                                <span className="px-2 py-0.5 rounded-[6px] bg-[var(--warning-soft)] text-[var(--warning)] text-xs font-medium">
                                  No web presence
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                              {lead.role_or_need || lead.category} · {lead.city ? `${lead.city}, ` : ''}{lead.country} ({lead.language || 'EN'})
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveLead(lead)}
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold shrink-0"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" /> Save
                          </button>
                        </div>

                        {(lead.url || lead.websiteUrl) && (
                          <a
                            href={lead.url || lead.websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs break-all text-[var(--accent)] hover:underline inline-flex items-center gap-1"
                          >
                            {lead.url || lead.websiteUrl} <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        )}

                        {topOffer && (
                          <div className="text-xs text-[var(--text-primary)] bg-[var(--bg-surface)] rounded-[8px] p-2.5 border border-[var(--border-subtle)]">
                            <b>Offer:</b> {topOffer.title} · <span className="font-mono">{topOffer.effort} · {topOffer.priceLabel}</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-tertiary)]">
                          <span>{lead.raw_source_attribution}</span>
                          {hasSite && (
                            <button
                              type="button"
                              onClick={() => handleRunAudit(lead.url || lead.websiteUrl, lead.businessName || lead.organisation, lead.country)}
                              className="inline-flex items-center gap-1 min-h-[44px] px-2 text-xs font-medium text-[var(--accent)] hover:underline"
                            >
                              <Globe className="w-3.5 h-3.5" /> Deep Site Audit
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
            className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3.5 shadow-[var(--shadow-sm)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>Verify Lead or Job Posting (Trust 0–100 · Heuristic, Not Proof)</span>
              </div>
              <div className="flex items-center gap-1 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-1">
                {['business', 'job'].map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    data-testid={`opps-verify-type-${kind}`}
                    onClick={() => setVerifyLeadType(kind)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-[8px] text-xs font-medium capitalize transition-colors ${
                      verifyLeadType === kind
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-sm)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {kind === 'business' ? 'Business Lead' : 'Job Posting'}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleVerifyLeadOrJob} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="opps-verify-name" className="block text-xs font-medium text-[var(--text-secondary)]">
                    {verifyLeadType === 'job' ? 'Employer / Company Name' : 'Business / Organisation Name'}
                  </label>
                  <input
                    id="opps-verify-name"
                    type="text"
                    data-testid="opps-verify-name"
                    placeholder={verifyLeadType === 'job' ? 'e.g. Paystack' : 'e.g. Acme Clinic'}
                    value={verifyName}
                    onChange={(e) => setVerifyName(e.target.value)}
                    className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="opps-verify-url" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Website URL (Optional)
                  </label>
                  <input
                    id="opps-verify-url"
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    data-testid="opps-verify-url"
                    placeholder="https://organization-website.com"
                    value={verifyUrl}
                    onChange={(e) => setVerifyUrl(e.target.value)}
                    className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="opps-verify-country" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Country
                  </label>
                  <input
                    id="opps-verify-country"
                    type="text"
                    placeholder="Nigeria, Benin, UK, USA..."
                    value={verifyCountry}
                    onChange={(e) => setVerifyCountry(e.target.value)}
                    className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)]"
                  />
                </div>
              </div>

              {verifyLeadType === 'job' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="opps-verify-email" className="block text-xs font-medium text-[var(--text-secondary)]">
                        Recruiter Email
                      </label>
                      <input
                        id="opps-verify-email"
                        type="email"
                        inputMode="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        placeholder="Recruiter email (corporate vs gmail)..."
                        value={verifyEmail}
                        onChange={(e) => setVerifyEmail(e.target.value)}
                        className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="opps-verify-channel" className="block text-xs font-medium text-[var(--text-secondary)]">
                        Contact Channel
                      </label>
                      <input
                        id="opps-verify-channel"
                        type="text"
                        placeholder="portal / email / telegram..."
                        value={verifyChannel}
                        onChange={(e) => setVerifyChannel(e.target.value)}
                        className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="opps-verify-pay" className="block text-xs font-medium text-[var(--text-secondary)]">
                        Stated Pay
                      </label>
                      <input
                        id="opps-verify-pay"
                        type="text"
                        placeholder="e.g. ₦300k/mo or $500/wk..."
                        value={verifyPay}
                        onChange={(e) => setVerifyPay(e.target.value)}
                        className="w-full min-h-[48px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="opps-verify-job-text" className="block text-xs font-medium text-[var(--text-secondary)]">
                      Job Posting Text
                    </label>
                    <textarea
                      id="opps-verify-job-text"
                      rows={3}
                      data-testid="opps-verify-job-text"
                      placeholder="Paste job posting text to screen for upfront fees, cheque/money-mule traps, free webmail, WhatsApp-only requests..."
                      value={verifyJobText}
                      onChange={(e) => setVerifyJobText(e.target.value)}
                      className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] p-3 text-base text-[var(--text-primary)]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={verifyingLead}
                  data-testid="opps-verify-submit-btn"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {verifyingLead ? 'Verifying Signals...' : 'Verify Legitimacy & Score'}
                </button>
              </div>
            </form>

            {verifyPreview?.verification && (
              <div
                data-testid="opps-verify-preview"
                className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-[8px] font-mono tabular-nums text-xs font-semibold bg-[var(--info-soft)] text-[var(--info)]">
                      Trust Score: {verifyPreview.verification.trustScore}/100 ({verifyPreview.verification.trustLabel})
                    </span>
                    <span className="px-2.5 py-1 rounded-[8px] font-mono tabular-nums text-xs font-semibold bg-[var(--success-soft)] text-[var(--success)]">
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
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold"
                  >
                    <BookmarkPlus className="w-4 h-4 shrink-0" /> Save Verified Lead
                  </button>
                </div>

                {verifyPreview.verification.scamFlags?.length > 0 && (
                  <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--danger-soft)] p-3 space-y-1 text-xs">
                    <div className="font-semibold text-[var(--danger)] flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 shrink-0" /> Scam Red Flags Detected
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-primary)]">
                      {verifyPreview.verification.scamFlags.map((sf) => (
                        <li key={sf.id}>{sf.detail} (-{sf.penalty} pts)</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[var(--text-primary)]">Itemized Trust Signals</div>
                    {verifyPreview.verification.trustReasons.map((tr, i) => (
                      <div key={i} className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-1.5">
                        <span className={tr.passed ? 'text-[var(--success)]' : 'text-[var(--text-secondary)]'}>
                          {tr.passed ? '✓' : '✕'} {tr.signal}: <span className="opacity-85">{tr.detail}</span>
                        </span>
                        <span className="font-mono tabular-nums shrink-0">{tr.points}/{tr.maxPoints}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[var(--text-primary)]">Need × Fit × Trust Breakdown</div>
                    <div className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1 text-[var(--text-secondary)]">
                      <div>Need: <b className="text-[var(--text-primary)]">{verifyPreview.scores?.need}/100</b> · Fit: <b className="text-[var(--text-primary)]">{verifyPreview.scores?.fit}/100</b> · Trust: <b className="text-[var(--text-primary)]">{verifyPreview.scores?.trust}/100</b></div>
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
            className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3.5 shadow-[var(--shadow-sm)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div data-testid="opps-saved-leads-count" className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Filter className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>Saved Business Leads ({filteredSavedLeads.length} / {(hub?.savedLeads || []).length})</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="opps-export-leads-csv"
                  disabled={filteredSavedLeads.length === 0}
                  onClick={handleExportPipelineCsv}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" /> Export CSV
                </button>
                <button
                  type="button"
                  data-testid="opps-export-leads-md"
                  disabled={filteredSavedLeads.length === 0}
                  onClick={handleExportPipelineMarkdown}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium disabled:opacity-40"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" /> Export Markdown
                </button>
              </div>
            </div>

            {/* Table Filters & Sort Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
              <input
                type="text"
                data-testid="opps-filter-search"
                placeholder="Search org / notes..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
              />
              <select
                data-testid="opps-filter-source"
                value={filterSource}
                onChange={(e) => setFilterSource(e.target.value)}
                className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-base sm:text-sm text-[var(--text-primary)]"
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
                className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
              />
              <select
                data-testid="opps-filter-language"
                value={filterLang}
                onChange={(e) => setFilterLang(e.target.value)}
                className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-base sm:text-sm text-[var(--text-primary)]"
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
                className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-base sm:text-sm text-[var(--text-primary)]"
              >
                <option value="all">All Statuses</option>
                {PIPELINE_STATUS_OPTIONS.map((st) => (
                  <option key={st.value} value={st.value}>{st.label}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  data-testid="opps-filter-score"
                  value={filterMinScore}
                  onChange={(e) => setFilterMinScore(Number(e.target.value))}
                  className="w-1/2 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-2 text-base sm:text-sm text-[var(--text-primary)]"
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
                  className="w-1/2 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-2 text-base sm:text-sm text-[var(--text-primary)]"
                >
                  <option value="score_desc">Score ↓</option>
                  <option value="newest">Newest</option>
                  <option value="org_asc">Org A–Z</option>
                </select>
              </div>
            </div>

            {filteredSavedLeads.length === 0 ? (
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                {(hub?.savedLeads || []).length === 0
                  ? 'No saved leads yet. Run Multi-Source Discovery above, Paste a URL, Import CSV, or Verify a Job Post.'
                  : 'No saved leads match the current filters.'}
              </p>
            ) : (
              <div className="space-y-3">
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
                      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono">
                              {SOURCE_LABELS[l.source] || l.source}
                            </span>
                            <span className="font-semibold text-[var(--text-primary)] truncate">{l.businessName}</span>
                            <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-elevated)] text-xs">
                              {l.language || 'EN'}
                            </span>
                            {typeof l.verification?.trustScore === 'number' && (
                              <span className="px-2 py-0.5 rounded-[6px] bg-[var(--info-soft)] text-[var(--info)] text-xs font-mono tabular-nums">
                                Trust {l.verification.trustScore}/100 (heuristic, not proof)
                              </span>
                            )}
                            {typeof l.scores?.effectiveScore === 'number' && (
                              <span className="px-2 py-0.5 rounded-[6px] bg-[var(--success-soft)] text-[var(--success)] text-xs font-mono tabular-nums font-semibold">
                                Lead {l.scores.effectiveScore}/100{l.scores.manualOverride != null ? ' (Manual)' : ''}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] truncate">
                            {l.roleOrNeed || l.category} · {l.city ? `${l.city}, ` : ''}{l.country}{' '}
                            {l.websiteUrl ? `· ${l.websiteUrl}` : '· No web presence'}
                          </div>
                          {l.rawSourceAttribution && (
                            <div className="text-xs text-[var(--text-tertiary)]">{l.rawSourceAttribution}</div>
                          )}
                        </div>

                        {/* Pipeline Status, Follow-Up & Actions */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            data-testid={`lead-status-select-${l._id}`}
                            value={uiStatus}
                            onChange={(e) => handleUpdateLeadPipeline(l._id, { status: e.target.value })}
                            className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                          >
                            {PIPELINE_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>

                          <button
                            type="button"
                            data-testid={`lead-expand-btn-${l._id}`}
                            onClick={() => setExpandedSavedLeadId(isExpanded ? null : l._id)}
                            className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)]"
                          >
                            {isExpanded ? 'Hide Details' : 'Offers / Drafts'}
                          </button>

                          {l.websiteUrl && (
                            <button
                              type="button"
                              onClick={() => handleRunAudit(l.websiteUrl, l.businessName, l.country, l._id)}
                              className="min-h-[44px] px-3 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold"
                            >
                              Audit Site
                            </button>
                          )}

                          <button
                            type="button"
                            aria-label={`Delete ${l.businessName}`}
                            onClick={() => handleDeleteLead(l._id)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3 text-xs">
                          {/* Notes + Follow-up Date */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="sm:col-span-2 flex gap-2">
                              <input
                                type="text"
                                placeholder="Pipeline notes (manual outreach status, reply details...)"
                                value={noteVal}
                                onChange={(e) =>
                                  setLeadNotesDraft((prev) => ({ ...prev, [l._id]: e.target.value }))
                                }
                                className="flex-1 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdateLeadPipeline(l._id, { notes: noteVal })}
                                className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] font-medium text-xs shrink-0"
                              >
                                Save Note
                              </button>
                            </div>
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                              <input
                                type="date"
                                value={followUpStr}
                                onChange={(e) =>
                                  handleUpdateLeadPipeline(l._id, {
                                    followUpDate: e.target.value || null,
                                  })
                                }
                                className="flex-1 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
                              />
                            </div>
                          </div>

                          {/* Offers */}
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--text-primary)]">
                                What I Could Offer (Evidence-Backed &amp; Profile-Matched)
                              </span>
                              <button
                                type="button"
                                disabled={generatingDraftLeadId === l._id}
                                onClick={() => handleGenerateDraftsForLead(l._id)}
                                className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                {generatingDraftLeadId === l._id ? 'Generating...' : 'Generate Offers & EN/FR Drafts'}
                              </button>
                            </div>

                            {l.offers?.length > 0 && (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                                {l.offers.map((off, oIdx) => (
                                  <div key={oIdx} className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5">
                                    <div className="font-semibold text-[var(--text-primary)]">{off.title}</div>
                                    <div className="font-mono text-[var(--success)] font-semibold">
                                      Effort {off.effort} · {off.priceLabel}
                                    </div>
                                    <p className="text-[var(--text-secondary)]">{off.why}</p>
                                    {off.evidenceRef && (
                                      <p className="text-xs text-[var(--text-tertiary)] break-words"><b>Evidence:</b> {off.evidenceRef}</p>
                                    )}
                                    {off.firstStep && (
                                      <p className="text-xs text-[var(--accent)]"><b>Low-risk 1st step:</b> {off.firstStep}</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Side-by-side EN / FR Drafts on Lead */}
                          {(l.outreachDraftEn || l.outreachDraftFr) && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5">
                                <div className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                                  <span>English Draft (Manual Review Only)</span>
                                  <button type="button" onClick={() => copyText(l.outreachDraftEn)} className="min-h-[44px] px-2 text-xs text-[var(--accent)] inline-flex items-center gap-1 hover:underline">
                                    <Copy className="w-3.5 h-3.5" /> Copy
                                  </button>
                                </div>
                                <pre className="whitespace-pre-wrap font-sans bg-[var(--bg-inset)] p-2.5 rounded-[8px] text-[var(--text-secondary)]">{l.outreachDraftEn}</pre>
                              </div>
                              <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5">
                                <div className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                                  <span>Brouillon Français (Vouvoiement)</span>
                                  <button type="button" onClick={() => copyText(l.outreachDraftFr)} className="min-h-[44px] px-2 text-xs text-[var(--accent)] inline-flex items-center gap-1 hover:underline">
                                    <Copy className="w-3.5 h-3.5" /> Copy
                                  </button>
                                </div>
                                <pre className="whitespace-pre-wrap font-sans bg-[var(--bg-inset)] p-2.5 rounded-[8px] text-[var(--text-secondary)]">{l.outreachDraftFr}</pre>
                              </div>
                            </div>
                          )}

                          {l.verification?.scamFlags?.length > 0 && (
                            <div className="p-2.5 rounded-[8px] bg-[var(--danger-soft)] text-[var(--danger)]">
                              <b>Scam Flags:</b> {l.verification.scamFlags.map((sf) => sf.detail).join(' | ')}
                            </div>
                          )}

                          {/* Manual Score Override Controls */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                              <SlidersHorizontal className="w-3.5 h-3.5" /> Override Lead Score (0–100):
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
                              className="w-24 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-base font-mono tabular-nums"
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
                              className="flex-1 min-w-[160px] min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-base"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveScoreOverride(l._id, editDraft.score, editDraft.reason)}
                              className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
                            >
                              Save Override
                            </button>
                            {l.scores?.manualOverride != null && (
                              <button
                                type="button"
                                onClick={() => handleSaveScoreOverride(l._id, null, '')}
                                className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium"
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
        <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]">
          <div className="font-semibold text-[var(--text-primary)]">
            Evidence-Backed Site Audit (Multi-Page Crawl · Site-Type Relevance · Two-Pass Verifier · 24h Cache)
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunAudit();
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <input
              type="text"
              data-testid="opps-audit-name"
              placeholder="Business / org name..."
              value={auditBusinessName}
              onChange={(e) => setAuditBusinessName(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-base text-[var(--text-primary)]"
            />
            <input
              type="text"
              data-testid="opps-audit-url"
              placeholder="https://organization-site.example"
              value={auditUrl}
              onChange={(e) => setAuditUrl(e.target.value)}
              className="sm:col-span-2 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-base text-[var(--text-primary)]"
            />
            <select
              data-testid="opps-audit-country"
              value={auditCountry}
              onChange={(e) => setAuditCountry(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            >
              <option value="Nigeria">Nigeria</option>
              <option value="Benin">Benin (FR check)</option>
              <option value="Other">Other</option>
            </select>
            <button
              type="submit"
              disabled={auditing}
              data-testid="opps-audit-submit"
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold"
            >
              {auditing ? 'Auditing…' : 'Run Evidence Audit'}
            </button>
          </form>

          {auditing && (
            <div
              data-testid="opps-audit-progress"
              className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--info-soft)] p-3.5 flex items-center gap-2.5 text-[var(--info)]"
            >
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              <span className="font-medium text-xs sm:text-sm">{auditProgressMsg || 'Fetching pages… checking links… analysing…'}</span>
            </div>
          )}

          {activeAuditResult && report && (
            <div data-testid="opps-audit-output" className="space-y-4">
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <a
                      href={activeAuditResult.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[var(--accent)] inline-flex items-center gap-1 hover:underline break-all"
                    >
                      {activeAuditResult.websiteUrl} <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-elevated)] text-xs font-mono">
                      Type: {report.site_type}
                    </span>
                    {activeAuditResult.cached && (
                      <span
                        data-testid="opps-audit-cached-badge"
                        className="px-2 py-0.5 rounded-[6px] bg-[var(--warning-soft)] text-[var(--warning)] text-xs"
                      >
                        Cached (24h · {formatTimeAgo(activeAuditResult.cachedAt)})
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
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
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-run
                    </button>
                    <button
                      type="button"
                      data-testid="opps-copy-report-btn"
                      onClick={() => copyText(activeAuditResult.markdownReport || report.summary, 'Full Markdown report copied')}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy report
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
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" /> Export Markdown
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
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" /> Save Lead + Drafts
                    </button>
                  </div>
                </div>

                {verification && scores && (
                  <div data-testid="opps-audit-scores" className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono">
                      Trust: <b>{verification.trustScore}/100</b> ({verification.trustLabel})
                    </span>
                    <span className="px-2.5 py-1 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono">
                      Lead Score ({scores.formula}): <b>{scores.effectiveScore}/100</b> [Need {scores.need} · Fit {scores.fit} · Trust {scores.trust}]
                    </span>
                    <span className="px-2.5 py-1 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      Pages Crawled: <b>{activeAuditResult.evidenceSummary?.pagesCrawledCount || 1}</b> · Links Checked: <b>{activeAuditResult.evidenceSummary?.checkedLinksCount || 0}</b>
                    </span>
                  </div>
                )}

                <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">{report.summary}</p>
                {report.strengths?.length > 0 && (
                  <div className="rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 space-y-1">
                    <div className="font-semibold text-[var(--success)] flex items-center gap-1.5 text-xs">
                      <CheckCircle2 className="w-4 h-4" /> Strengths
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-xs text-[var(--text-secondary)]">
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
                      <div className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-[6px] text-xs ${meta.badge}`}>
                          {meta.label} ({groupItems.length})
                        </span>
                      </div>
                      {groupItems.map((f) => {
                        const isOpen = Boolean(expandedFindings[f.id]);
                        return (
                          <div
                            key={f.id}
                            data-testid={`finding-card-${f.id}`}
                            className={`rounded-[12px] border ${meta.panel} bg-[var(--bg-surface)] p-3.5 space-y-2`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedFindings((prev) => ({ ...prev, [f.id]: !isOpen }))
                              }
                              className="w-full min-h-[44px] flex items-start justify-between gap-2 text-left"
                            >
                              <div className="space-y-0.5">
                                <div className="font-semibold text-sm text-[var(--text-primary)]">{f.title}</div>
                                <div className="text-xs text-[var(--text-secondary)]">
                                  {f.category} · Effort {f.effort} · Confidence: {f.confidence} · {f.evidence?.length || 0} evidence link(s)
                                </div>
                              </div>
                              {isOpen ? (
                                <ChevronDown className="w-4 h-4 text-[var(--text-tertiary)] shrink-0 mt-1" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0 mt-1" />
                              )}
                            </button>

                            {isOpen && (
                              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                                <div>
                                  <span className="font-semibold text-[var(--text-primary)]">Why it matters: </span>
                                  <span className="text-[var(--text-secondary)]">{f.why_it_matters}</span>
                                </div>
                                <div>
                                  <span className="font-semibold text-[var(--success)]">Suggested fix: </span>
                                  <span className="text-[var(--text-secondary)]">{f.suggested_fix}</span>
                                </div>
                                <div className="space-y-1">
                                  <div className="font-semibold text-[var(--text-primary)]">Observed Evidence:</div>
                                  {(f.evidence || []).map((ev, eIdx) => (
                                    <div key={eIdx} className="rounded-[8px] bg-[var(--bg-inset)] p-2.5 border border-[var(--border-subtle)] space-y-1">
                                      <a
                                        href={ev.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[var(--accent)] hover:underline break-all inline-flex items-center gap-1"
                                      >
                                        {ev.url} <ExternalLink className="w-3 h-3 shrink-0" />
                                      </a>
                                      <div className="text-[var(--text-secondary)] font-mono text-xs break-words">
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
                  <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--success-soft)] p-3.5 space-y-1.5 text-xs">
                    <div className="font-semibold text-[var(--success)] flex items-center gap-1.5 text-sm">
                      <Sparkles className="w-4 h-4 shrink-0" /> Best First Pitch
                    </div>
                    <div className="font-semibold text-[var(--text-primary)]">{report.best_first_pitch.title}</div>
                    <p className="text-[var(--text-secondary)]"><b>Why:</b> {report.best_first_pitch.why}</p>
                    <p className="text-[var(--text-secondary)]"><b>What to build:</b> {report.best_first_pitch.what_i_would_build}</p>
                    <p className="text-[var(--text-primary)]"><b>First demo idea:</b> {report.best_first_pitch.demo_idea}</p>
                  </div>
                )}

                <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-1.5 text-xs">
                  <div className="font-semibold text-[var(--text-primary)] text-sm">Not Verified</div>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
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
        <section data-testid="opps-pricing-section" className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">
                Editable Rate Card — USD (Foreign), NGN (Nigeria ₦) &amp; XOF (Benin FCFA) ({hub?.pricingMeta?.asOfDate})
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {hub?.pricingMeta?.currencyNote} Live exchange rates are never invented — enter your own manual reference below if needed.
              </p>
            </div>
            <button
              type="button"
              data-testid="opps-ratecard-save-btn"
              disabled={savingRates}
              onClick={handleSaveRateCard}
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold"
            >
              {savingRates ? 'Saving...' : 'Save Rate Card'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-[10px] bg-[var(--bg-inset)] p-3 border border-[var(--border-subtle)]">
            <span className="font-medium text-xs text-[var(--text-primary)]">Manual FX Note (optional):</span>
            <input
              type="text"
              data-testid="opps-manual-fx-input"
              placeholder="e.g. Manual reference: $1 ≈ ₦1,600 / 610 FCFA (user-entered)"
              value={manualFxNote}
              onChange={(e) => setManualFxNote(e.target.value)}
              className="flex-1 min-w-[220px] min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {rateCardDraft.map((pkg, idx) => (
              <div
                key={pkg.key}
                className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="font-semibold text-[var(--text-primary)]">{pkg.title}</div>
                  <div className="font-mono text-[var(--success)] font-semibold text-xs">
                    {pkg.usdRange?.label || '$150 – $350'} · {pkg.ngnRange?.label} · {pkg.xofRange?.label}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{pkg.valueReasoning}</p>
                  <ul className="list-disc pl-4 text-xs text-[var(--text-secondary)] space-y-1">
                    {(pkg.scopeBullets || []).map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">Foreign Rate (USD $):</label>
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
                      className="w-full min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-base text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">Nigeria Rate (NGN ₦):</label>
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
                      className="w-full min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-base text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">Benin Rate (XOF FCFA):</label>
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
                      className="w-full min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-base text-[var(--text-primary)]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 4: SIDE-HUSTLE LIBRARY */}
      {activeTab === 'hustles' && (
        <section data-testid="opps-hustles-library" className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]">
          <div className="font-semibold text-[var(--text-primary)]">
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
            className="flex flex-col sm:flex-row gap-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5"
          >
            <input
              type="text"
              data-testid="career-eval-title"
              placeholder="Test any opportunity or side-hustle idea against the 6-dimension rubric..."
              value={evalTitle}
              onChange={(e) => setEvalTitle(e.target.value)}
              className="flex-1 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-base text-[var(--text-primary)]"
            />
            <input
              type="text"
              placeholder="Optional details..."
              value={evalDesc}
              onChange={(e) => setEvalDesc(e.target.value)}
              className="flex-1 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-base text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={evaluatingIdea}
              data-testid="career-eval-submit"
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold shrink-0"
            >
              {evaluatingIdea ? 'Scoring...' : 'Evaluate Idea'}
            </button>
          </form>

          {evalResult && (
            <div data-testid="career-eval-result" className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--info-soft)] p-3.5 space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-semibold text-[var(--text-primary)]">{evalResult.title}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono tabular-nums font-bold text-[var(--text-primary)]">{evalResult.totalScore}/100</span>
                  <span className={`px-2 py-0.5 rounded-[6px] text-xs font-semibold ${VERDICT_BADGE[evalResult.verdict] || ''}`}>
                    {evalResult.verdict}
                  </span>
                  <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)]">
                    Certainty: {evalResult.certainty}
                  </span>
                </div>
              </div>
              <p className="text-[var(--text-secondary)]">{evalResult.reason}</p>
              <p className="text-xs text-[var(--text-tertiary)]">{evalResult.sourceTag}</p>
            </div>
          )}

          <div className="space-y-2.5">
            {(hub?.m8SideHustles || []).map((h) => (
              <div key={h.id} className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-1.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold capitalize text-[var(--text-primary)]">{h.title}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono tabular-nums font-bold">{h.totalScore}/100</span>
                    <span className={`px-2 py-0.5 rounded-[6px] text-xs font-semibold ${VERDICT_BADGE[h.verdict] || ''}`}>
                      {h.verdict}
                    </span>
                    <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)]">
                      Certainty: {h.certainty}
                    </span>
                  </div>
                </div>
                <p className="text-[var(--text-secondary)]">{h.reason}</p>
                <div className="text-xs text-[var(--text-tertiary)]">{h.sourceTag}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 5: SIDE-BY-SIDE BILINGUAL OUTREACH DRAFTS */}
      {activeTab === 'drafts' && (
        <section data-testid="opps-drafts-section" className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3.5 shadow-[var(--shadow-sm)]">
          <div className="font-semibold text-[var(--text-primary)]">
            Bilingual Outreach Drafts (English &amp; Français — Manual Review Only)
          </div>
          {!activeAuditResult ? (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Run a Site Audit first on any discovered or manual organization website to generate evidence-grounded English and French (vouvoiement) outreach drafts side by side.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">English Draft</span>
                  <button
                    type="button"
                    onClick={() => copyText(activeAuditResult.outreachDraftEn, 'English draft copied for manual review')}
                    className="min-h-[44px] px-2.5 text-xs font-medium text-[var(--accent)] inline-flex items-center gap-1 hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy EN
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] p-3 rounded-[10px] border border-[var(--border-subtle)]">
                  {activeAuditResult.outreachDraftEn}
                </pre>
              </div>
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">Brouillon Français (Vouvoiement)</span>
                  <button
                    type="button"
                    onClick={() => copyText(activeAuditResult.outreachDraftFr, 'Brouillon français copié')}
                    className="min-h-[44px] px-2.5 text-xs font-medium text-[var(--accent)] inline-flex items-center gap-1 hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy FR
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] p-3 rounded-[10px] border border-[var(--border-subtle)]">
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
