import React, { useState, useEffect } from 'react';
import {
  Compass,
  Sparkles,
  CheckCircle2,
  XCircle,
  ExternalLink,
  AlertTriangle,
  Layers,
  TrendingUp,
  Clock,
  Globe,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function CsDirectionAndAuditPanel({ onCurriculumUpdated }) {
  const toast = useToast();
  const [subTab, setSubTab] = useState('direction'); // 'direction' | 'audit'
  const [plan, setPlan] = useState(null);
  const [focusQuestion, setFocusQuestion] = useState('');
  const [generatingDir, setGeneratingDir] = useState(false);

  const [auditState, setAuditState] = useState({ latestAudit: null, suggestions: [], overrideDoc: null });
  const [runningAudit, setRunningAudit] = useState(false);
  const [decidingId, setDecidingId] = useState(null);

  const loadAll = async () => {
    try {
      const [dRes, aRes] = await Promise.all([
        api.get('/cs-mentor/direction'),
        api.get('/cs-mentor/curriculum-audit'),
      ]);
      setPlan(dRes.data?.data?.activePlan || null);
      setAuditState(aRes.data?.data || { latestAudit: null, suggestions: [], overrideDoc: null });
    } catch (err) {
      toast.error(err.message || 'Failed loading direction/audit state');
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerateDirection = async () => {
    setGeneratingDir(true);
    try {
      const res = await api.post('/cs-mentor/direction/generate', { focusQuestion });
      setPlan(res.data?.data?.plan || null);
      toast.success('Three-Horizon Direction Recommendation generated with live research!');
    } catch (err) {
      toast.error(err.message || 'Direction Finder failed');
    } finally {
      setGeneratingDir(false);
    }
  };

  const handleConfirmDirection = async () => {
    if (!plan?._id) return;
    try {
      const res = await api.post(`/cs-mentor/direction/${plan._id}/accept`);
      setPlan(res.data?.data?.plan || plan);
      toast.success('Direction locked as your active strategic path!');
    } catch (err) {
      toast.error(err.message || 'Could not confirm direction');
    }
  };

  const handleRunQuarterlyReview = async () => {
    if (!plan?._id) return;
    setGeneratingDir(true);
    try {
      const res = await api.post(`/cs-mentor/direction/${plan._id}/quarterly-review`);
      setPlan(res.data?.data?.plan || plan);
      toast.success('Honest quarterly review verdict generated!');
    } catch (err) {
      toast.error(err.message || 'Quarterly review failed');
    } finally {
      setGeneratingDir(false);
    }
  };

  const handleRunAudit = async () => {
    setRunningAudit(true);
    try {
      const res = await api.post('/cs-mentor/curriculum-audit/run');
      setAuditState((prev) => ({
        ...prev,
        latestAudit: res.data?.data?.audit || null,
        suggestions: res.data?.data?.suggestions || [],
      }));
      toast.success('Curriculum Audit finished — review every change individually below.');
    } catch (err) {
      toast.error(err.message || 'Curriculum audit failed');
    } finally {
      setRunningAudit(false);
    }
  };

  const handleDecideSuggestion = async (suggestionId, decision) => {
    setDecidingId(suggestionId);
    try {
      const res = await api.post(`/cs-mentor/curriculum-audit/suggestions/${suggestionId}/decide`, {
        decision,
      });
      const updated = res.data?.data?.suggestion;
      setAuditState((prev) => ({
        ...prev,
        suggestions: prev.suggestions.map((s) => (s._id === suggestionId ? updated : s)),
      }));
      toast.success(
        decision === 'accept'
          ? 'Suggestion accepted & applied cleanly to your CS Track!'
          : 'Suggestion rejected — your curriculum stays untouched.'
      );
      if (decision === 'accept' && typeof onCurriculumUpdated === 'function') {
        await onCurriculumUpdated();
      }
    } catch (err) {
      toast.error(err.message || 'Decision failed');
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div data-testid="cs-direction-audit-panel" className="space-y-6 animate-fadeIn">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="dir-subtab-direction"
            onClick={() => setSubTab('direction')}
            className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
              subTab === 'direction'
                ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-500'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Direction Finder &amp; 3 Horizons</span>
          </button>

          <button
            type="button"
            data-testid="dir-subtab-audit"
            onClick={() => setSubTab('audit')}
            className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
              subTab === 'audit'
                ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-500'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Curriculum Audit &amp; Suggestions</span>
          </button>
        </div>
      </div>

      {/* SECTION 3.3: Direction Finder & Three Horizons */}
      {subTab === 'direction' && (
        <div className="space-y-6">
          <div className="p-5 sm:p-6 rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/5 via-transparent to-transparent shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-sky-500" />
                  <span>Decisive Direction Finder (Nigeria/Africa -&gt; Global Remote)</span>
                </h3>
                <p className="text-[11px] font-sans text-slate-500 mt-0.5">
                  Answers honestly: CS relevance, AI agents vs Full-Stack vs Fintech vs Cloud vs Rust vs E-commerce, across Nigeria, US, France, Canada &amp; China.
                </p>
              </div>
              <button
                type="button"
                data-testid="generate-direction-btn"
                disabled={generatingDir}
                onClick={handleGenerateDirection}
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{generatingDir ? 'Researching & Analyzing...' : plan ? 'Re-Evaluate Direction' : 'Find My Direction'}</span>
              </button>
            </div>

            <input
              type="text"
              value={focusQuestion}
              onChange={(e) => setFocusQuestion(e.target.value)}
              placeholder="Optional specific question (e.g. Should I switch to AI agents now or integrate payment gateways first?)"
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs font-sans"
            />
          </div>

          {!plan ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2 text-xs font-sans text-slate-500">
              <p className="font-mono font-bold text-slate-700 dark:text-slate-300">
                No Direction Plan generated yet.
              </p>
              <p>Click &ldquo;Find My Direction&rdquo; above to get your Primary + Backup path connected across Earn (0–12m), Own (1–4y), and Scale (5–15y).</p>
            </div>
          ) : (
            <div className="space-y-6" data-testid="direction-plan-view">
              {/* Primary vs Backup & Confirm Final Decision */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 p-5 rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#0c1220] shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase">
                      Primary Path ({plan.status === 'active' ? 'Confirmed Active' : 'Proposed — Your Final Decision'})
                    </span>
                    {plan.status !== 'active' && (
                      <button
                        type="button"
                        data-testid="confirm-direction-btn"
                        onClick={handleConfirmDirection}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Accept This Direction</span>
                      </button>
                    )}
                  </div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    {plan.primaryPath?.name}
                  </h4>
                  <p className="text-xs font-sans text-slate-600 dark:text-slate-300 leading-relaxed">
                    {plan.primaryPath?.thesis}
                  </p>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 text-[11px] font-sans">
                    <p><strong>Why From Nigeria:</strong> {plan.primaryPath?.nigeriaAfricaContext}</p>
                    <p><strong>AI-Era Durability:</strong> {plan.primaryPath?.aiEraDurability}</p>
                  </div>
                  {Array.isArray(plan.primaryPath?.estimatedIncomeRanges) && (
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-amber-500">
                        Income Benchmarks (Explicit Estimates — Depends on Execution)
                      </span>
                      {plan.primaryPath.estimatedIncomeRanges.map((est, idx) => (
                        <div key={idx} className="text-[11px] font-sans text-slate-500">
                          • <strong>{est.stage}:</strong> {est.estimateNote}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3">
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-500 text-[10px] font-bold uppercase">
                    Backup Path
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {plan.backupPath?.name}
                  </h4>
                  <p className="text-xs font-sans text-slate-600 dark:text-slate-300">
                    {plan.backupPath?.thesis}
                  </p>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 text-[11px] font-sans text-slate-500">
                    <strong>Pivot Trigger:</strong> {plan.backupPath?.whenToPivot}
                  </div>
                </div>
              </div>

              {/* Explicit Answer on AI Agents */}
              <div
                data-testid="ai-agents-answer-card"
                className="p-5 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-2 text-xs font-sans"
              >
                <span className="font-mono text-[10px] uppercase font-bold text-sky-600 dark:text-sky-400">
                  Direct Answer: &ldquo;Should I Go Into AI Agents?&rdquo;
                </span>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {plan.aiAgentsDirectAnswer}
                </p>
              </div>

              {/* Three Horizons Connected View */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { key: 'horizon1Earn', label: 'Horizon 1: EARN (0-12m)', color: 'border-emerald-500/30', data: plan.threeHorizons?.horizon1Earn },
                  { key: 'horizon2Own', label: 'Horizon 2: OWN (1-4y)', color: 'border-sky-500/30', data: plan.threeHorizons?.horizon2Own },
                  { key: 'horizon3Scale', label: 'Horizon 3: SCALE (5-15y)', color: 'border-violet-500/30', data: plan.threeHorizons?.horizon3Scale },
                ].map((h) => (
                  <div
                    key={h.key}
                    data-testid={h.key}
                    className={`p-4 rounded-2xl border ${h.color} bg-white dark:bg-[#0c1220] space-y-2 text-xs`}
                  >
                    <div className="font-bold text-slate-900 dark:text-white">{h.label}</div>
                    <p className="font-sans text-slate-600 dark:text-slate-300">{h.data?.objective}</p>
                    <ul className="space-y-1 font-sans text-[11px] text-slate-500 list-disc list-inside">
                      {(h.data?.concreteRoutes || h.data?.equityAssetsToBuild || h.data?.distributionCapitalHiring || []).map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {/* Path Comparison Table */}
              {Array.isArray(plan.comparisonTable) && plan.comparisonTable.length > 0 && (
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] overflow-x-auto space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Global &amp; African Path Comparison Matrix
                  </h4>
                  <table className="w-full text-left border-collapse text-[11px] font-sans">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-400 uppercase">
                        <th className="py-2 pr-3">Path Option</th>
                        <th className="py-2 pr-3">Global Demand</th>
                        <th className="py-2 pr-3">Nigeria/Africa</th>
                        <th className="py-2 pr-3">AI Durability</th>
                        <th className="py-2 pr-3">Speed to Naira</th>
                        <th className="py-2">Verdict</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.comparisonTable.map((row, idx) => (
                        <tr key={idx} className="border-b border-slate-100 dark:border-slate-800/60">
                          <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-white">{row.option}</td>
                          <td className="py-2.5 pr-3 text-slate-500">{row.demandGlobal}</td>
                          <td className="py-2.5 pr-3 text-slate-500">{row.demandNigeriaAfrica}</td>
                          <td className="py-2.5 pr-3 text-slate-500">{row.aiEraDurability}</td>
                          <td className="py-2.5 pr-3 text-slate-500">{row.speedToFirstNaira}</td>
                          <td className="py-2.5 font-medium text-sky-600 dark:text-sky-400">{row.honestVerdict}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Backbone Verdict + 1/5/10y Maps + Quarterly Reviews */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3 text-xs font-sans">
                  <div className="font-mono text-[10px] uppercase font-bold text-amber-500">
                    Existing CS Curriculum Backbone Verdict
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">
                    {plan.curriculumBackboneVerdict?.honestVerdict}
                  </p>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="font-mono text-[10px] uppercase font-bold text-slate-400">
                      1-Year / 5-Year / 10-Year Compounding Maps
                    </div>
                    {(plan.roadmap?.oneYearMap || []).slice(0, 2).map((line, i) => (
                      <div key={i} className="text-[11px] text-slate-600 dark:text-slate-300">• <strong>1Y:</strong> {line}</div>
                    ))}
                    {(plan.roadmap?.fiveYearMap || []).slice(0, 1).map((line, i) => (
                      <div key={i} className="text-[11px] text-slate-600 dark:text-slate-300">• <strong>5Y:</strong> {line}</div>
                    ))}
                    {(plan.roadmap?.tenYearMap || []).slice(0, 1).map((line, i) => (
                      <div key={i} className="text-[11px] text-slate-600 dark:text-slate-300">• <strong>10Y:</strong> {line}</div>
                    ))}
                  </div>
                </div>

                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase text-slate-500 flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-sky-500" />
                      <span>Quarterly Milestone Reviews</span>
                    </span>
                    <button
                      type="button"
                      data-testid="run-quarterly-review-btn"
                      onClick={handleRunQuarterlyReview}
                      className="px-2.5 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-500 text-[10px] font-bold"
                    >
                      Run Quarterly Check
                    </button>
                  </div>

                  {plan.quarterlyReviews?.length === 0 ? (
                    <p className="font-sans text-slate-400">
                      Run a Quarterly Check to evaluate whether your logged hours &amp; shipped projects put you Ahead, On Track, or Behind.
                    </p>
                  ) : (
                    plan.quarterlyReviews.slice(0, 3).map((qr) => (
                      <div
                        key={qr._id || qr.periodLabel}
                        data-testid="quarterly-review-card"
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1 font-sans"
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                          <span>{qr.periodLabel}</span>
                          <span
                            className={`uppercase px-2 py-0.5 rounded ${
                              qr.verdict === 'ahead'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : qr.verdict === 'on_track'
                                ? 'bg-sky-500/15 text-sky-500'
                                : 'bg-amber-500/15 text-amber-500'
                            }`}
                          >
                            {qr.verdict.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">{qr.reasoning}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Research Sources */}
              {Array.isArray(plan.sources) && plan.sources.length > 0 && (
                <div className="flex flex-wrap gap-2 text-[10px]">
                  <span className="text-slate-400 font-bold uppercase py-1">Sources Cited:</span>
                  {plan.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 text-sky-500 flex items-center gap-1"
                    >
                      <span className="truncate max-w-[200px]">{src.title || src.url}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3.4: Non-Destructive Curriculum Audit & Explicit Accept/Reject */}
      {subTab === 'audit' && (
        <div className="space-y-6">
          <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Non-Destructive Curriculum Audit
              </h3>
              <p className="text-[11px] font-sans text-slate-500 mt-0.5">
                Evaluates your 34-level CS Track honestly against Horizon 1 Earn. Nothing changes unless you click Accept.
              </p>
            </div>
            <button
              type="button"
              data-testid="run-curriculum-audit-btn"
              disabled={runningAudit}
              onClick={handleRunAudit}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold uppercase tracking-wider shrink-0 disabled:opacity-50"
            >
              {runningAudit ? 'Auditing...' : 'Audit My Curriculum'}
            </button>
          </div>

          {auditState.latestAudit && (
            <div
              data-testid="curriculum-audit-summary"
              className="p-5 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-3 text-xs font-sans"
            >
              <div className="font-mono text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400">
                Mentor Audit Verdict
              </div>
              <p className="text-slate-800 dark:text-slate-100 font-medium">
                {auditState.latestAudit.overallVerdict}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                <div>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 block mb-1">
                    Strengths
                  </span>
                  <ul className="list-disc list-inside text-slate-600 dark:text-slate-300 space-y-0.5">
                    {(auditState.latestAudit.strengths || []).map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
                <div>
                  <span className="font-mono font-bold text-rose-500 block mb-1">
                    Missing / Wrong Order
                  </span>
                  <ul className="list-disc list-inside text-slate-600 dark:text-slate-300 space-y-0.5">
                    {[...(auditState.latestAudit.missing || []), ...(auditState.latestAudit.wrongOrder || [])].map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Actionable Suggestions (Accept / Reject) */}
          <div className="space-y-3">
            {(auditState.suggestions || []).map((sug) => (
              <div
                key={sug._id}
                data-testid={`curriculum-suggestion-${sug.status}`}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-500 text-[10px] font-bold uppercase">
                      {sug.actionType.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Target: {sug.levelTitle || sug.levelId}
                    </span>
                    {sug.status !== 'pending' && (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          sug.status === 'accepted'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-rose-500/15 text-rose-500'
                        }`}
                      >
                        {sug.status}
                      </span>
                    )}
                  </div>
                  <h4 className="font-bold text-slate-900 dark:text-white font-sans">{sug.title}</h4>
                  <p className="text-[11px] font-sans text-slate-500">{sug.rationale}</p>
                </div>

                {sug.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid={`accept-suggestion-${sug._id}`}
                      disabled={decidingId === sug._id}
                      onClick={() => handleDecideSuggestion(sug._id, 'accept')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`reject-suggestion-${sug._id}`}
                      disabled={decidingId === sug._id}
                      onClick={() => handleDecideSuggestion(sug._id, 'reject')}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-rose-500 font-bold flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
