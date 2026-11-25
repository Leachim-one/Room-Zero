import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Search,
  Globe,
  ShieldCheck,
  Trash2,
  BookmarkPlus,
  Copy,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  ExternalLink,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const VERDICT_BADGE = {
  'Learn now': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Park: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  'Do not do': 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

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

  // Site Audit
  const [auditUrl, setAuditUrl] = useState('');
  const [auditBusinessName, setAuditBusinessName] = useState('');
  const [auditCountry, setAuditCountry] = useState('Benin');
  const [auditing, setAuditing] = useState(false);
  const [activeAuditResult, setActiveAuditResult] = useState(null);

  // Editable Pricing Overrides (client-side adjustable quotes layered cleanly on defaults)
  const [customQuotes, setCustomQuotes] = useState({});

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

  const handleRunAudit = async (urlOverride = null, nameOverride = null, countryOverride = null, leadId = null) => {
    const targetUrl = String(urlOverride ?? auditUrl).trim();
    const targetName = String(nameOverride ?? (auditBusinessName || 'Local Business')).trim();
    const targetCountry = countryOverride ?? auditCountry;
    if (!targetUrl) {
      toast.info('Enter a public business website URL to audit.');
      return;
    }
    try {
      setAuditing(true);
      setAuditUrl(targetUrl);
      setAuditBusinessName(targetName);
      setAuditCountry(targetCountry);
      const res = await api.post('/cs-mentor/opportunities-hub/audit', {
        websiteUrl: targetUrl,
        businessName: targetName,
        country: targetCountry,
        ...(leadId ? { leadId } : {}),
      });
      setActiveAuditResult(res.data?.data || null);
      setActiveTab('audits');
      if (leadId) loadHub();
      toast.success('Evidence-based website audit complete');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Website audit failed.');
    } finally {
      setAuditing(false);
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
      toast.success(`Saved "${item.businessName}" to your shortlist`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save lead.');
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

  const copyDraft = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Draft copied — review carefully before sending yourself');
    } catch {
      toast.info('Select draft text manually to copy.');
    }
  };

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
                  'Help me pick ONE ethical small business website fix from Online Opportunities that matches my current stage without hurting my daily CS progress.'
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

      {/* SECTION 1: LEAD FINDER */}
      {activeTab === 'finder' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-4">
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
                      <Globe className="w-3 h-3" /> Run Site Audit & Draft Outreach
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Saved Leads */}
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              Saved Business Leads ({(hub?.savedLeads || []).length})
            </div>
            {(hub?.savedLeads || []).length === 0 ? (
              <p className="text-slate-500">
                No saved leads yet. Search Benin/Nigeria cities above or run an audit directly to save a business.
              </p>
            ) : (
              <div className="space-y-2">
                {hub.savedLeads.map((l) => (
                  <div
                    key={l._id}
                    data-testid={`saved-lead-${l._id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{l.businessName}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {l.city}, {l.country} · {l.websiteUrl}
                        {l.publicPhone ? ` · ${l.publicPhone}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRunAudit(l.websiteUrl, l.businessName, l.country, l._id)}
                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
                      >
                        Audit & Draft
                      </button>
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
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 2: SITE AUDITS */}
      {activeTab === 'audits' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-4">
          <div className="font-semibold text-slate-900 dark:text-white">
            SSRF-Safe Evidence Website Audit (HTTPS, Mobile Viewport, SEO Meta, WhatsApp CTA, EN/FR Language, A11y)
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunAudit();
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              data-testid="opps-audit-name"
              placeholder="Business name..."
              value={auditBusinessName}
              onChange={(e) => setAuditBusinessName(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
            <input
              type="text"
              data-testid="opps-audit-url"
              placeholder="https://business-site.example"
              value={auditUrl}
              onChange={(e) => setAuditUrl(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
            <button
              type="submit"
              disabled={auditing}
              data-testid="opps-audit-submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            >
              {auditing ? 'Inspecting...' : 'Run Evidence Audit'}
            </button>
          </form>

          {activeAuditResult?.audit && (
            <div data-testid="opps-audit-output" className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={activeAuditResult.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 hover:underline break-all"
                >
                  {activeAuditResult.websiteUrl} <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    handleSaveLead({
                      businessName: auditBusinessName || activeAuditResult.websiteUrl,
                      websiteUrl: activeAuditResult.websiteUrl,
                      country: auditCountry,
                      audit: activeAuditResult.audit,
                      outreachDraftEn: activeAuditResult.outreachDraftEn,
                      outreachDraftFr: activeAuditResult.outreachDraftFr,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  <BookmarkPlus className="w-3 h-3" /> Save Lead + Drafts
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg bg-white dark:bg-slate-950 p-3 border border-rose-500/20 space-y-1">
                  <div className="font-semibold text-rose-700 dark:text-rose-300">What Is Wrong (Observed Evidence)</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-200">
                    {(activeAuditResult.audit.whatIsWrong || []).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg bg-white dark:bg-slate-950 p-3 border border-emerald-500/20 space-y-1">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">What You Would Fix</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-200">
                    {(activeAuditResult.audit.whatToFix || []).map((f, i) => (
                      <li key={i}>{f}</li>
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

      {/* SECTION 5: BILINGUAL OUTREACH DRAFTS */}
      {activeTab === 'drafts' && (
        <section data-testid="opps-drafts-section" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 space-y-3">
          <div className="font-semibold text-slate-900 dark:text-white">
            Bilingual Outreach Drafts (English & Français — Manual Review Only)
          </div>
          {!activeAuditResult ? (
            <p className="text-slate-500">
              Run a Site Audit first on any discovered or manual business website to generate evidence-grounded English and French outreach drafts here.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">English Draft (Nigeria / Remote)</span>
                  <button type="button" onClick={() => copyDraft(activeAuditResult.outreachDraftEn)} className="text-sky-600 inline-flex items-center gap-1">
                    <Copy className="w-3 h-3" /> Copy EN
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  {activeAuditResult.outreachDraftEn}
                </pre>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Brouillon Français (Bénin / CEDEAO)</span>
                  <button type="button" onClick={() => copyDraft(activeAuditResult.outreachDraftFr)} className="text-sky-600 inline-flex items-center gap-1">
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
