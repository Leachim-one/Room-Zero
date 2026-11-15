import React, { useEffect, useState } from 'react';
import { Calendar as CalendarIcon, Flame, Layers } from 'lucide-react';
import api from '../api/axios';

/**
 * Unified Activity Calendar & Progress Analytics Page.
 * Initial TG11 shell replacing /stats; expanded with Month/Week/52-Week Year heatmap & Drawer in TG13.
 */
export const CalendarPage = () => {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .get('/progress/summary')
      .then((res) => {
        if (!active) return;
        setSummary(res.data?.data || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || err.message || 'Failed to load activity summary.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div data-testid="calendar-page" className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 rounded">
            Progress Ledger
          </span>
          <h1 className="text-2xl font-bold tracking-tight mt-1 flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-sky-500" />
            <span>Activity Calendar & Analytics</span>
          </h1>
        </div>
      </div>

      {loading ? (
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-xs text-slate-400">
          Loading unified activity telemetry...
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 font-mono text-xs">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-mono uppercase text-slate-500">
              <Flame className="w-4 h-4 text-amber-500" />
              <span>Current Streak</span>
            </div>
            <div className="text-3xl font-bold font-mono mt-2">
              {summary?.streaks?.currentStreak ?? 0}d
            </div>
          </div>

          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-mono uppercase text-slate-500">
              <CalendarIcon className="w-4 h-4 text-sky-500" />
              <span>Active Days</span>
            </div>
            <div className="text-3xl font-bold font-mono mt-2">
              {summary?.streaks?.totalActiveDays ?? 0}
            </div>
          </div>

          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-mono uppercase text-slate-500">
              <Layers className="w-4 h-4 text-emerald-500" />
              <span>Modules Logged</span>
            </div>
            <div className="text-3xl font-bold font-mono mt-2">
              {Object.values(summary?.modules || {}).filter((m) => (m?.totalEvents || 0) > 0).length}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CalendarPage;
