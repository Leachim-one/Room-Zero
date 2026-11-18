import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Clock,
  XCircle,
  Sparkles,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function CsOpportunityGatekeeperPanel() {
  const toast = useToast();
  const [data, setData] = useState({
    adopted: [],
    standby: [],
    dropped: [],
    dueStandbyReminders: [],
    recentDecisions: [],
  });
  const [form, setForm] = useState({
    title: '',
    suggestedBy: 'Friend',
    claimedIncome: '',
    estimatedCost: 'Minimal',
    timeNeeded: '',
    description: '',
  });
  const [latestResult, setLatestResult] = useState(null);
  const [evaluating, setEvaluating] = useState(false);

  const loadData = async () => {
    try {
      const res = await api.get('/cs-mentor/opportunities');
      setData(res.data?.data || data);
    } catch (err) {
      toast.error(err.message || 'Failed loading Gatekeeper');
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEvaluate = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setEvaluating(true);
    try {
      const res = await api.post('/cs-mentor/opportunities/evaluate', form);
      const resData = res.data?.data;
      setLatestResult(resData);
      toast.info(`Gatekeeper Verdict: ${resData?.opportunity?.status?.toUpperCase()}`);
      setForm({
        title: '',
        suggestedBy: 'Friend',
        claimedIncome: '',
        estimatedCost: 'Minimal',
        timeNeeded: '',
        description: '',
      });
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Gatekeeper evaluation failed');
    } finally {
      setEvaluating(false);
    }
  };

  const handleReEvaluate = async (oppId) => {
    setEvaluating(true);
    try {
      const res = await api.post(`/cs-mentor/opportunities/${oppId}/re-evaluate`);
      setLatestResult(res.data?.data);
      await loadData();
      toast.success('Standby item re-evaluated cleanly.');
    } catch (err) {
      toast.error(err.message || 'Re-evaluation failed');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div data-testid="cs-gatekeeper-panel" className="space-y-6 animate-fadeIn">
      {/* Standby Reminders Due Banner */}
      {data.dueStandbyReminders?.length > 0 && (
        <div
          data-testid="standby-due-banner"
          className="p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 space-y-2 text-xs"
        >
          <div className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
            <Clock className="w-4 h-4" />
            <span>Standby Opportunity Revisit Due ({data.dueStandbyReminders.length})</span>
          </div>
          {data.dueStandbyReminders.map((opp) => (
            <div key={opp._id} className="flex items-center justify-between gap-2">
              <span className="font-sans text-slate-700 dark:text-slate-200">
                <strong>{opp.title}</strong> — Trigger: {opp.standbyTrigger} (due {opp.standbyRevisitDate})
              </span>
              <button
                type="button"
                onClick={() => handleReEvaluate(opp._id)}
                className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[10px] shrink-0"
              >
                Re-Evaluate
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Quick Opportunity Intake Form + Latest Verdict */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleEvaluate}
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
        >
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-sky-500" />
              <span>Opportunity Gatekeeper (Adopt / Standby / Drop)</span>
            </h3>
            <p className="text-[11px] font-sans text-slate-500 mt-0.5">
              Drop any friend&apos;s hustle, AI hype, or stack switch here. Illegal/Ponzi/scam schemes auto-DROP; aligned moves enter your Wealth Ladder &amp; Decision Journal.
            </p>
          </div>

          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">Idea / Opportunity</label>
            <input
              type="text"
              required
              data-testid="gatekeeper-title-input"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Learn Rust now / TikTok rewards account / Guaranteed daily crypto ROI / Build Paystack checkout SaaS"
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Who Suggested It</label>
              <input
                type="text"
                value={form.suggestedBy}
                onChange={(e) => setForm((p) => ({ ...p, suggestedBy: e.target.value }))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Claimed Income</label>
              <input
                type="text"
                data-testid="gatekeeper-income-input"
                value={form.claimedIncome}
                onChange={(e) => setForm((p) => ({ ...p, claimedIncome: e.target.value }))}
                placeholder="e.g. ₦300,000/mo or $200/wk (auto-converts)"
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Cost</label>
              <input
                type="text"
                value={form.estimatedCost}
                onChange={(e) => setForm((p) => ({ ...p, estimatedCost: e.target.value }))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Time Needed</label>
              <input
                type="text"
                value={form.timeNeeded}
                onChange={(e) => setForm((p) => ({ ...p, timeNeeded: e.target.value }))}
                placeholder="e.g. 2h/day"
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">Context / How It Works</label>
            <textarea
              rows={2}
              data-testid="gatekeeper-desc-input"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
            />
          </div>

          <button
            type="submit"
            data-testid="evaluate-opportunity-btn"
            disabled={evaluating}
            className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold uppercase tracking-wider disabled:opacity-50"
          >
            {evaluating ? 'Researching & Judging...' : 'Get Gatekeeper Verdict'}
          </button>
        </form>

        {/* Latest Verdict Card */}
        <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs">
          <span className="text-[10px] uppercase font-bold text-slate-400">Latest Mentor Judgment</span>
          {!latestResult?.opportunity ? (
            <p className="font-sans text-slate-400 pt-2">
              Submit any idea on the left. You will get ONE strict verdict (Adopt, Standby with revisit date, or Drop with archived reason) plus a Decision Journal log.
            </p>
          ) : (
            <div data-testid="latest-opportunity-verdict" className="space-y-3">
              {latestResult.priorDropReminder && (
                <div
                  data-testid="prior-drop-reminder"
                  className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-500 font-sans text-[11px] flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Previously Dropped Reminder:</strong> You dropped &ldquo;{latestResult.priorDropReminder.title}&rdquo; on {latestResult.priorDropReminder.droppedOn} ({latestResult.priorDropReminder.dropReason}).
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span
                  data-testid="latest-verdict-badge"
                  className={`px-3 py-1 rounded-lg font-bold uppercase ${
                    latestResult.opportunity.status === 'adopted'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : latestResult.opportunity.status === 'standby'
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'bg-rose-500/15 text-rose-500'
                  }`}
                >
                  VERDICT: {latestResult.opportunity.status}
                </span>
                <span className="text-[10px] text-slate-400">
                  {latestResult.opportunity.wealthLadderRung}
                </span>
              </div>

              <h4 className="font-bold text-sm text-slate-900 dark:text-white font-sans">
                {latestResult.opportunity.title}
              </h4>
              <div className="flex flex-wrap gap-2 text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                <span>Claimed (NGN): {latestResult.opportunity.claimedIncome}</span>
                <span>• Cost: {latestResult.opportunity.estimatedCost}</span>
                {latestResult.opportunity.rateDate && (
                  <span className="text-slate-400">(FX rate date: {latestResult.opportunity.rateDate})</span>
                )}
              </div>
              <p className="font-sans text-slate-600 dark:text-slate-300 leading-relaxed">
                {latestResult.opportunity.verdictReasoning}
              </p>

              {latestResult.opportunity.standbyRevisitDate && (
                <p className="text-[11px] text-amber-500 font-bold">
                  Revisit Trigger ({latestResult.opportunity.standbyRevisitDate}): {latestResult.opportunity.standbyTrigger}
                </p>
              )}

              {latestResult.opportunity.sources?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {latestResult.opportunity.sources.map((s, idx) => (
                    <a
                      key={idx}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800 text-[10px] text-sky-500 flex items-center gap-1"
                    >
                      <span className="truncate max-w-[160px]">{s.title}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Three Clear Columns: Adopted, Standby, Dropped */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { key: 'adopted', label: 'Adopted', icon: CheckCircle2, cls: 'border-emerald-500/30', badge: 'text-emerald-500', list: data.adopted },
          { key: 'standby', label: 'Standby', icon: Clock, cls: 'border-amber-500/30', badge: 'text-amber-500', list: data.standby },
          { key: 'dropped', label: 'Dropped (Archived)', icon: XCircle, cls: 'border-rose-500/30', badge: 'text-rose-500', list: data.dropped },
        ].map((col) => {
          const Icon = col.icon;
          return (
            <div
              key={col.key}
              data-testid={`gatekeeper-col-${col.key}`}
              className={`p-4 rounded-2xl border ${col.cls} bg-white dark:bg-[#0c1220] space-y-3 text-xs`}
            >
              <div className={`font-bold uppercase flex items-center justify-between ${col.badge}`}>
                <span className="flex items-center gap-1.5">
                  <Icon className="w-4 h-4" />
                  <span>{col.label}</span>
                </span>
                <span>{col.list?.length || 0}</span>
              </div>

              {!col.list?.length ? (
                <p className="text-[11px] font-sans text-slate-400">None yet.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {col.list.map((opp) => (
                    <div
                      key={opp._id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1 font-sans"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">{opp.title}</span>
                        {col.key === 'standby' && (
                          <button
                            type="button"
                            onClick={() => handleReEvaluate(opp._id)}
                            className="text-amber-500 hover:underline text-[10px] font-mono shrink-0 flex items-center gap-0.5"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Recheck</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">{opp.verdictReasoning}</p>
                      {opp.standbyRevisitDate && (
                        <div className="text-[10px] font-mono text-amber-500">
                          Revisit: {opp.standbyRevisitDate}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Decision Journal Feed */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3 text-xs">
        <div className="font-bold uppercase text-slate-500 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-sky-500" />
          <span>Decision Journal (Section 3.5 &amp; 3.19 Audit Trail)</span>
        </div>
        {data.recentDecisions?.length === 0 ? (
          <p className="font-sans text-slate-400">Every Adopt, Standby, Drop, Direction, and Curriculum change verdict logs automatically here.</p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {data.recentDecisions.map((dj) => (
              <div
                key={dj._id}
                data-testid="decision-journal-entry"
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-sans"
              >
                <div>
                  <span className="font-mono text-[10px] font-bold text-sky-500 mr-2">
                    {dj.localDate}
                  </span>
                  <strong className="text-slate-900 dark:text-white">{dj.decisionTitle}</strong>
                  <p className="text-[11px] text-slate-500 mt-0.5">{dj.reasoning}</p>
                </div>
                <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                  {dj.verdict}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
