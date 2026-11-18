import React, { useState, useEffect, useRef } from 'react';
import {
  Flame,
  Clock,
  ShieldAlert,
  TrendingUp,
  BookOpen,
  Compass,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Hammer,
  Sparkles,
} from 'lucide-react';
import api from '../../api/axios';

export default function CsCommandDashboardSection({
  expandedDefault = false,
  onNavigateTab,
  refreshKey = 0,
}) {
  const [dash, setDash] = useState(null);
  const [expanded, setExpanded] = useState(expandedDefault);
  const mountedRef = useRef(true);
  const reqSeqRef = useRef(0);
  const appliedSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const seq = ++reqSeqRef.current;
    api
      .get('/cs-mentor/command-dashboard')
      .then((res) => {
        if (!mountedRef.current) return;
        if (seq >= appliedSeqRef.current) {
          appliedSeqRef.current = seq;
          setDash(res.data?.data || null);
        }
      })
      .catch(() => {});
  }, [refreshKey]);

  if (!dash) {
    return (
      <div
        data-testid="cs-command-dashboard"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] px-4 py-3 text-[11px] font-mono text-slate-400 animate-pulse"
      >
        Loading CS Command Telemetry...
      </div>
    );
  }

  return (
    <div
      data-testid="cs-command-dashboard"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm overflow-hidden text-xs"
    >
      {/* Always-visible compact strip */}
      <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-sky-500/5 via-transparent to-emerald-500/5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>Menace: {dash.menace?.score ?? 0}</span>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px]">
              {dash.menace?.rank}
            </span>
          </div>

          <div className="text-[11px] font-sans text-slate-600 dark:text-slate-300">
            <strong>Ladder:</strong> {dash.wealthLadder?.currentRungLabel} -&gt;{' '}
            <span className="text-emerald-500 font-semibold">{dash.wealthLadder?.nextRungLabel}</span>
          </div>

          <div className="text-[11px] font-sans text-slate-500">
            <strong>Today:</strong> {dash.hoursToday?.learned || 0}h learn / {dash.hoursToday?.built || 0}h build
          </div>

          {dash.money?.summary && (
            <button
              type="button"
              onClick={() => onNavigateTab?.('wealth_library')}
              data-testid="command-money-strip"
              className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Net: {dash.money.summary.monthlyNetFormatted}
              {dash.money.summary.runwayMonths !== null ? ` · Runway: ${dash.money.summary.runwayMonths}mo` : ''}
            </button>
          )}

          {dash.standbyDueCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab?.('gatekeeper')}
              className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 font-bold text-[10px]"
            >
              {dash.standbyDueCount} Standby Due
            </button>
          )}
        </div>

        <button
          type="button"
          data-testid="command-dashboard-toggle"
          onClick={() => setExpanded((e) => !e)}
          className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-sky-500 flex items-center gap-1"
        >
          <span>{expanded ? 'Collapse Command View' : 'Full Command View (3.16)'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expanded 3.16 Full Telemetry Grid */}
      {expanded && (
        <div
          data-testid="command-dashboard-expanded"
          className="p-4 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-sans"
        >
          {/* Today's Plan & Am-I-Free */}
          <div
            onClick={() => onNavigateTab?.('time_coach')}
            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 cursor-pointer space-y-1"
          >
            <div className="font-mono text-[10px] font-bold uppercase text-sky-500 flex items-center gap-1">
              <Clock className="w-3 h-3" /> Today’s Plan &amp; Free Check
            </div>
            <div className="font-bold text-slate-900 dark:text-white">
              {dash.amIFreeCheck?.answered
                ? dash.amIFreeCheck.isFreeToday
                  ? `Free: ${dash.amIFreeCheck.hours}h (${dash.todaysPlan?.blocksCount || 0} blocks)`
                  : 'Off / Recovery Day'
                : 'Not answered yet — tap to plan'}
            </div>
            <div className="text-[11px] text-slate-500">
              Timer: {dash.timerCadence?.learnMin}m Learn -&gt; {dash.timerCadence?.buildMin}m Build
            </div>
          </div>

          {/* Horizon & Direction */}
          <div
            onClick={() => onNavigateTab?.('direction_audit')}
            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 cursor-pointer space-y-1"
          >
            <div className="font-mono text-[10px] font-bold uppercase text-emerald-500 flex items-center gap-1">
              <Compass className="w-3 h-3" /> Active Horizon &amp; Direction
            </div>
            <div className="font-bold text-slate-900 dark:text-white truncate">
              {dash.currentHorizon?.activeHorizonLabel}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {dash.currentHorizon?.primaryPath}
            </div>
          </div>

          {/* Active Quest & Standby Due */}
          <div
            onClick={() => onNavigateTab?.('builds_quests')}
            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 cursor-pointer space-y-1"
          >
            <div className="font-mono text-[10px] font-bold uppercase text-amber-500 flex items-center gap-1">
              <Award className="w-3 h-3" /> Active Quest &amp; Projects
            </div>
            <div className="font-bold text-slate-900 dark:text-white truncate">
              {dash.activeQuest?.title || 'No active quests queued'}
            </div>
            <div className="text-[11px] text-slate-500">
              Projects: {dash.projectsSummary?.total || 0} ({dash.projectsSummary?.verifiedCount || 0} verified) • Standby Due: {dash.standbyDueCount}
            </div>
          </div>

          {/* Curriculum, Streak, Book & Verdicts */}
          <div
            onClick={() => onNavigateTab?.('mindset_paths')}
            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 cursor-pointer space-y-1"
          >
            <div className="font-mono text-[10px] font-bold uppercase text-indigo-500 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Progress, Book &amp; Verdicts
            </div>
            <div className="font-bold text-slate-900 dark:text-white">
              Curriculum: {dash.curriculumProgress?.percent || 0}% • Streak: {dash.streak?.currentQuotaStreak || 0}/3d
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Book: {dash.currentBook?.title}
            </div>
            <div className="text-[10px] text-slate-400">
              Weekly: {dash.latestWeeklyVerdict ? `${dash.latestWeeklyVerdict.consistencyRating}/10` : 'None yet'} • Quarterly: {dash.latestQuarterlyVerdict ? dash.latestQuarterlyVerdict.verdict.toUpperCase() : 'Run Check'}
            </div>
          </div>

          {dash.money?.summary && (
            <div
              onClick={() => onNavigateTab?.('wealth_library')}
              className="sm:col-span-2 lg:col-span-4 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500 cursor-pointer flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-4 text-[11px]">
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 uppercase">
                  Naira Cashflow (2C):
                </span>
                <span>Received: <strong>{dash.money.summary.monthlyIncomeFormatted}</strong></span>
                <span>Costs: <strong>{dash.money.summary.monthlyCostsFormatted}</strong></span>
                <span>Net: <strong>{dash.money.summary.monthlyNetFormatted}</strong></span>
                <span>
                  Runway:{' '}
                  <strong>
                    {dash.money.summary.runwayMonths !== null ? `${dash.money.summary.runwayMonths} months` : 'Set living cost in Onboarding'}
                  </strong>
                </span>
              </div>
              {dash.money.rates?.available && (
                <span className="text-[10px] font-mono text-slate-400">
                  USD/NGN: Official ₦{dash.money.rates.officialRate} · Parallel est. ₦{dash.money.rates.parallelRate} ({dash.money.rates.rateDate})
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
