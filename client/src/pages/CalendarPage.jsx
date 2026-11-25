import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  Calendar as CalendarIcon,
  Flame,
  Trophy,
  Activity,
  Clock,
  ChevronLeft,
  ChevronRight,
  Layers,
  X,
  Search,
  Sparkles,
  Plus,
  Globe,
  Bell,
  Edit3,
  Trash2,
} from 'lucide-react';
import api from '../api/axios';
import { useNow } from '../context/NowContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useToast } from '../context/ToastContext';
import { getFeatureIdForCalendarModule } from '../config/featureRegistry';
import { DEFAULT_TIMEZONE, formatLocalDateKey } from '../utils/liveClock';
import CalendarRemindersPanel, {
  CalendarEventModal,
  CalendarObservancesModal,
} from '../components/calendar/CalendarRemindersPanel';

const MODULE_META = {
  cs: {
    label: 'CS Track',
    dot: 'bg-indigo-500',
    badge: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  },
  drills: {
    label: 'Drills',
    dot: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  },
  languages: {
    label: 'Languages',
    dot: 'bg-sky-500',
    badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  },
  igbo: {
    label: 'Igbo Studio',
    dot: 'bg-teal-500',
    badge: 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30',
  },
  writing: {
    label: 'Writing',
    dot: 'bg-violet-500',
    badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
  },
  bodyweight: {
    label: 'Body Forge',
    dot: 'bg-orange-500',
    badge: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30',
  },
  cardio: {
    label: 'Cardio GPS',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  },
  chess: {
    label: 'Chess Lab',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  },
};

const MODULE_KEYS = Object.keys(MODULE_META);
const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseDateKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month, day };
}

function formatDateKey(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function addDaysKey(key, deltaDays) {
  const { year, month, day } = parseDateKey(key);
  const ms = Date.UTC(year, month - 1, day) + deltaDays * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

// Returns 0 for Mon .. 6 for Sun
function getWeekdayMonZero(key) {
  const { year, month, day } = parseDateKey(key);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (utcDay + 6) % 7;
}

function getMonthRange(year, month) {
  const firstKey = formatDateKey(year, month, 1);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lastKey = formatDateKey(year, month, daysInMonth);
  return { firstKey, lastKey, daysInMonth };
}

function shiftMonth({ year, month }, delta) {
  const idx = year * 12 + (month - 1) + delta;
  return {
    year: Math.floor(idx / 12),
    month: (idx % 12) + 1,
  };
}

function formatDuration(sec) {
  if (!sec || sec <= 0) return '—';
  if (sec < 60) return `${Math.round(sec)}s`;
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}

function getHeatClass(count, isSelected) {
  const ring = isSelected ? 'ring-2 ring-sky-400 ring-offset-1 ring-offset-slate-950' : '';
  if (!count) return `bg-slate-100 dark:bg-slate-800/80 ${ring}`;
  if (count === 1) return `bg-emerald-400 dark:bg-emerald-500/65 ${ring}`;
  if (count <= 3) return `bg-emerald-500 dark:bg-emerald-400/85 ${ring}`;
  return `bg-emerald-600 dark:bg-emerald-300 ${ring}`;
}

/**
 * Unified Activity Calendar & Progress Analytics Page (/calendar).
 * Displays Month, Week, and 52-week Year heatmap views, module filters, streaks,
 * module analytics breakdown, and an interactive Day Detail Drawer.
 */
export const CalendarPage = () => {
  const toast = useToast();
  const { effectiveDisabledFeatureIds, isFeatureEnabled } = useFeatureToggles();
  const togglesSig = (effectiveDisabledFeatureIds || []).join(',');
  const visibleModuleKeys = useMemo(
    () =>
      MODULE_KEYS.filter((mod) => {
        const fid = getFeatureIdForCalendarModule(mod);
        return !fid || isFeatureEnabled(fid);
      }),
    [isFeatureEnabled]
  );

  const { epochMs: nowMs } = useNow(60000);
  const liveTodayKey = useMemo(
    () => formatLocalDateKey(nowMs, DEFAULT_TIMEZONE),
    [nowMs]
  );
  const prevTodayRef = useRef(liveTodayKey);
  const [todayKey, setTodayKey] = useState(liveTodayKey);
  const [selectedDate, setSelectedDate] = useState(liveTodayKey);
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week' | 'year'
  const [moduleFilter, setModuleFilter] = useState('all');
  const [cursorDate, setCursorDate] = useState(liveTodayKey);
  const [drawerOpen, setDrawerOpen] = useState(true);

  useEffect(() => {
    if (liveTodayKey && liveTodayKey !== todayKey) {
      const prevToday = prevTodayRef.current;
      prevTodayRef.current = liveTodayKey;
      setTodayKey(liveTodayKey);
      setSelectedDate((prev) => (prev === prevToday ? liveTodayKey : prev));
      setCursorDate((prev) => (prev === prevToday ? liveTodayKey : prev));
    }
  }, [liveTodayKey, todayKey]);

  const [calendarData, setCalendarData] = useState(null);
  const [summaryData, setSummaryData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // CS Track Progress Ledger Search & Summaries (Section 3.11)
  const [csSearchQuery, setCsSearchQuery] = useState('');
  const [csSearchMatchDates, setCsSearchMatchDates] = useState(null);
  const [csSummaries, setCsSummaries] = useState([]);
  const [selectedDayExtra, setSelectedDayExtra] = useState(null);

  // R10 Scheduled Events, Multi-Lead Reminders & Catholic/Muslim Observances (Additions Only)
  const [calendarBundle, setCalendarBundle] = useState({
    events: [],
    occurrences: [],
    observances: [],
    subscription: null,
    dueInAppReminders: [],
  });
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [eventDefaultDate, setEventDefaultDate] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);
  const [showObsModal, setShowObsModal] = useState(false);
  const [savingObs, setSavingObs] = useState(false);

  const cursorParsed = useMemo(() => parseDateKey(cursorDate), [cursorDate]);

  const loadCalendarBundle = useCallback(async () => {
    const monthBounds = getMonthRange(cursorParsed.year, cursorParsed.month);
    const fromKey = monthBounds.firstKey < todayKey ? monthBounds.firstKey : todayKey;
    const horizonTo = addDaysKey(todayKey, 365);
    const toKey = monthBounds.lastKey > horizonTo ? monthBounds.lastKey : horizonTo;
    try {
      const res = await api.get(`/calendar/events?from=${fromKey}&to=${toKey}`);
      const d = res.data?.data;
      if (d) {
        setCalendarBundle({
          events: d.events || [],
          occurrences: d.occurrences || [],
          observances: d.observances || [],
          subscription: d.subscription || null,
          dueInAppReminders: d.dueInAppReminders || [],
        });
      }
    } catch {
      // Activity calendar stays operational even if events bundle fails
    }
  }, [cursorParsed.year, cursorParsed.month, todayKey]);

  useEffect(() => {
    loadCalendarBundle();
  }, [loadCalendarBundle]);

  const occurrencesByDate = useMemo(() => {
    const map = {};
    for (const occ of calendarBundle.occurrences || []) {
      const k = occ.occurrenceDate || occ.date;
      if (!k) continue;
      if (!map[k]) map[k] = [];
      map[k].push(occ);
    }
    return map;
  }, [calendarBundle.occurrences]);

  const observancesByDate = useMemo(() => {
    const map = {};
    for (const obs of calendarBundle.observances || []) {
      if (!obs?.date) continue;
      if (!map[obs.date]) map[obs.date] = [];
      map[obs.date].push(obs);
    }
    return map;
  }, [calendarBundle.observances]);

  const handleOpenNewEventModal = (dateStr = '') => {
    setEditingEvent(null);
    setEventDefaultDate(dateStr || selectedDate || todayKey);
    setShowEventModal(true);
  };

  const handleSaveEvent = async (payload) => {
    setSavingEvent(true);
    try {
      const { id, ...body } = payload;
      if (id) {
        await api.put(`/calendar/events/${id}`, body);
        toast.success('Event updated & reminders synced.');
      } else {
        await api.post('/calendar/events', body);
        toast.success('Event saved & reminders scheduled.');
      }
      setShowEventModal(false);
      setEditingEvent(null);
      await loadCalendarBundle();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to save event.');
    } finally {
      setSavingEvent(false);
    }
  };

  const handleToggleEventComplete = async (ev) => {
    const id = ev.id || ev._id;
    try {
      await api.put(`/calendar/events/${id}`, { completed: !ev.completed });
      toast.success(ev.completed ? 'Event reopened.' : 'Marked event completed.');
      await loadCalendarBundle();
    } catch {
      toast.error('Could not update event status.');
    }
  };

  const handleDeleteEvent = async (id) => {
    try {
      await api.delete(`/calendar/events/${id}`);
      toast.success('Event deleted.');
      await loadCalendarBundle();
    } catch {
      toast.error('Could not delete event.');
    }
  };

  const handleSaveSubscriptions = async (form) => {
    setSavingObs(true);
    try {
      await api.put('/calendar/subscriptions', form);
      toast.success('Observance subscriptions updated.');
      setShowObsModal(false);
      await loadCalendarBundle();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update observances.');
    } finally {
      setSavingObs(false);
    }
  };

  const handleDismissReminder = async (remId) => {
    try {
      await api.post(`/calendar/reminders/${remId}/dismiss`);
      await loadCalendarBundle();
    } catch {
      // ignore
    }
  };

  // Compute an inclusive rolling [from, to] window covering both 52-week heatmap & cursor month
  const fetchWindow = useMemo(() => {
    const yearFrom = addDaysKey(todayKey, -364);
    const { firstKey, lastKey } = getMonthRange(cursorParsed.year, cursorParsed.month);
    const from = yearFrom < firstKey ? yearFrom : firstKey;
    const to = todayKey > lastKey ? todayKey : lastKey;
    return { from, to };
  }, [todayKey, cursorParsed.year, cursorParsed.month]);

  useEffect(() => {
    if (moduleFilter !== 'all' && !visibleModuleKeys.includes(moduleFilter)) {
      setModuleFilter('all');
    }
  }, [moduleFilter, visibleModuleKeys]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const moduleParam = moduleFilter === 'all' ? '' : `&module=${encodeURIComponent(moduleFilter)}`;
    Promise.all([
      api.get(`/progress/calendar?from=${fetchWindow.from}&to=${fetchWindow.to}${moduleParam}`),
      api.get('/progress/summary'),
      api.get('/cs-mentor/ledger/summaries').catch(() => ({ data: { data: { summaries: [] } } })),
    ])
      .then(([calRes, sumRes, csSumRes]) => {
        if (!active) return;
        const cal = calRes.data?.data || null;
        const sum = sumRes.data?.data || null;
        setCalendarData(cal);
        setSummaryData(sum);
        setCsSummaries(csSumRes.data?.data?.summaries || []);
        if (cal?.todayLocalDate && cal.todayLocalDate !== todayKey) {
          const prevToday = prevTodayRef.current;
          prevTodayRef.current = cal.todayLocalDate;
          setTodayKey(cal.todayLocalDate);
          setSelectedDate((prev) => (prev === prevToday ? cal.todayLocalDate : prev));
          setCursorDate((prev) => (prev === prevToday ? cal.todayLocalDate : prev));
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || err.message || 'Failed to load activity calendar.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchWindow.from, fetchWindow.to, moduleFilter, togglesSig]);

  const daysMap = calendarData?.days || {};
  const streaks = calendarData?.streaks || summaryData?.streaks || {
    currentStreak: 0,
    longestStreak: 0,
    totalActiveDays: 0,
  };
  const totalsByModule = calendarData?.totalsByModule || {};

  // Build 42-slot Month Grid (Mon-first)
  const monthGridCells = useMemo(() => {
    const { firstKey, daysInMonth } = getMonthRange(cursorParsed.year, cursorParsed.month);
    const leadingBlanks = getWeekdayMonZero(firstKey);
    const totalCells = Math.ceil((leadingBlanks + daysInMonth) / 7) * 7;
    return Array.from({ length: totalCells }, (_, idx) => {
      const dayNum = idx - leadingBlanks + 1;
      if (dayNum < 1 || dayNum > daysInMonth) return null;
      return formatDateKey(cursorParsed.year, cursorParsed.month, dayNum);
    });
  }, [cursorParsed.year, cursorParsed.month]);

  // Build 7-day Week Strip around cursorDate (Mon -> Sun)
  const weekDays = useMemo(() => {
    const offset = getWeekdayMonZero(cursorDate);
    const monday = addDaysKey(cursorDate, -offset);
    return Array.from({ length: 7 }, (_, i) => addDaysKey(monday, i));
  }, [cursorDate]);

  // Build 53-week x 7-day Heatmap Columns ending on todayKey
  const yearHeatmapColumns = useMemo(() => {
    const endKey = todayKey;
    const endWeekday = getWeekdayMonZero(endKey);
    const startKey = addDaysKey(endKey, -(52 * 7 + endWeekday));
    const cols = [];
    let current = startKey;
    for (let w = 0; w < 53; w++) {
      const weekCol = [];
      for (let d = 0; d < 7; d++) {
        weekCol.push(current <= endKey ? current : null);
        current = addDaysKey(current, 1);
      }
      cols.push(weekCol);
    }
    return cols;
  }, [todayKey]);

  const handleSelectDay = (dateKey) => {
    setSelectedDate(dateKey);
    setDrawerOpen(true);
  };

  useEffect(() => {
    if (moduleFilter !== 'all' && !visibleModuleKeys.includes(moduleFilter)) {
      setModuleFilter('all');
    }
  }, [moduleFilter, visibleModuleKeys]);

  useEffect(() => {
    let active = true;
    api
      .get(`/cs-mentor/ledger/day/${selectedDate}`)
      .then((res) => {
        if (active) setSelectedDayExtra(res.data?.data?.ledger || null);
      })
      .catch(() => {
        if (active) setSelectedDayExtra(null);
      });
    return () => {
      active = false;
    };
  }, [selectedDate]);

  const handleCsLedgerSearch = async (e) => {
    e.preventDefault();
    if (!csSearchQuery.trim()) {
      setCsSearchMatchDates(null);
      return;
    }
    try {
      const res = await api.get(`/cs-mentor/ledger/search?q=${encodeURIComponent(csSearchQuery)}`);
      const dates = res.data?.data?.matchingDates || [];
      setCsSearchMatchDates(dates);
      if (dates.length > 0) {
        setSelectedDate(dates[0]);
        setCursorDate(dates[0]);
      }
    } catch {
      setCsSearchMatchDates([]);
    }
  };

  const handleStepCursor = (direction) => {
    if (viewMode === 'week') {
      setCursorDate((prev) => addDaysKey(prev, direction * 7));
      return;
    }
    const next = shiftMonth({ year: cursorParsed.year, month: cursorParsed.month }, direction);
    setCursorDate(formatDateKey(next.year, next.month, 1));
  };

  const selectedDayData = daysMap[selectedDate] || {
    date: selectedDate,
    count: 0,
    modules: [],
    totalDurationSec: 0,
    items: [],
  };

  const activeModuleBreakdown = useMemo(() => {
    const mods = summaryData?.modules || {};
    return visibleModuleKeys.map((key) => ({
      key,
      ...MODULE_META[key],
      stats: mods[key] || { count: 0, completedSessions: 0, avgScore: null, totalDurationSec: 0 },
    }));
  }, [summaryData, visibleModuleKeys]);

  return (
    <div data-testid="calendar-page" className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
      {/* Header + View Switcher */}
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 rounded">
            Progress Ledger
          </span>
          <h1 className="text-2xl font-bold tracking-tight mt-1 flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-sky-500" />
            <span>Activity Calendar & Analytics</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
            Timezone: {calendarData?.timezone || summaryData?.timezone || 'Africa/Lagos'} • Consolidated from Progress Events
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            data-testid="calendar-add-event-btn"
            onClick={() => handleOpenNewEventModal(selectedDate)}
            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-mono text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Event
          </button>
          <button
            type="button"
            data-testid="calendar-observances-btn"
            onClick={() => setShowObsModal(true)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/50 text-slate-700 dark:text-slate-200 font-mono text-xs font-bold inline-flex items-center gap-1"
          >
            <Globe className="w-3.5 h-3.5 text-amber-500" /> Observances
          </button>
          <div className="flex items-center gap-1.5 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {[
              ['month', 'Month'],
              ['week', 'Week'],
              ['year', 'Year (52w)'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-testid={`calendar-view-${id}`}
                onClick={() => setViewMode(id)}
                className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold uppercase transition-colors ${
                  viewMode === id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-slate-500">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>Current Streak</span>
          </div>
          <div data-testid="calendar-current-streak" className="text-2xl sm:text-3xl font-bold font-mono mt-1.5">
            {streaks.currentStreak ?? 0}d
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-slate-500">
            <Trophy className="w-4 h-4 text-emerald-500" />
            <span>Best Streak</span>
          </div>
          <div data-testid="calendar-best-streak" className="text-2xl sm:text-3xl font-bold font-mono mt-1.5">
            {streaks.longestStreak ?? 0}d
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-slate-500">
            <CalendarIcon className="w-4 h-4 text-sky-500" />
            <span>Active Days</span>
          </div>
          <div data-testid="calendar-active-days" className="text-2xl sm:text-3xl font-bold font-mono mt-1.5">
            {streaks.totalActiveDays ?? 0}
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-slate-500">
            <Activity className="w-4 h-4 text-violet-500" />
            <span>Logged Events</span>
          </div>
          <div data-testid="calendar-total-events" className="text-2xl sm:text-3xl font-bold font-mono mt-1.5">
            {calendarData?.totalEvents ?? 0}
          </div>
        </div>
      </div>

      {/* Module Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="calendar-filter-all"
          onClick={() => setModuleFilter('all')}
          className={`px-3 py-1.5 rounded-full border font-mono text-xs font-bold uppercase transition-colors ${
            moduleFilter === 'all'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 border-slate-900 dark:border-slate-100'
              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
          }`}
        >
          All Modules
        </button>
        {visibleModuleKeys.map((mod) => {
          const meta = MODULE_META[mod];
          const isSelected = moduleFilter === mod;
          return (
            <button
              key={mod}
              type="button"
              data-testid={`calendar-filter-${mod}`}
              onClick={() => setModuleFilter(mod)}
              className={`px-3 py-1.5 rounded-full border font-mono text-xs font-bold flex items-center gap-1.5 transition-colors ${
                isSelected
                  ? meta.badge
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>

      {/* CS Track Topic/Project Filter & "When did I learn X?" Search (Section 3.11) */}
      <form
        onSubmit={handleCsLedgerSearch}
        className="flex flex-wrap items-center gap-2 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]"
      >
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            data-testid="calendar-cs-search-input"
            value={csSearchQuery}
            onChange={(e) => setCsSearchQuery(e.target.value)}
            placeholder='CS Ledger search: "When did I learn X?" or filter by topic/project...'
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono focus:outline-none focus:border-sky-500"
          />
        </div>
        <button
          type="submit"
          data-testid="calendar-cs-search-btn"
          className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-mono text-xs font-bold"
        >
          Find Days
        </button>
        {csSearchMatchDates !== null && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <span className="text-slate-500">Matched: {csSearchMatchDates.length}d</span>
            {csSearchMatchDates.slice(0, 5).map((dKey) => (
              <button
                key={dKey}
                type="button"
                onClick={() => {
                  setSelectedDate(dKey);
                  setCursorDate(dKey);
                }}
                className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold"
              >
                {dKey}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setCsSearchQuery('');
                setCsSearchMatchDates(null);
              }}
              className="text-slate-400 hover:text-rose-500 px-1"
            >
              Clear
            </button>
          </div>
        )}
      </form>

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 font-mono text-xs">
          {error}
        </div>
      )}

      {/* Main Calendar Canvas + Day Detail Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-5">
          {/* Sub-header navigation for Month / Week */}
          <div className="flex items-center justify-between gap-2">
            <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">
              {viewMode === 'year'
                ? '52-Week Activity Heatmap'
                : viewMode === 'week'
                ? `Week of ${weekDays[0]} → ${weekDays[6]}`
                : `${MONTH_NAMES[cursorParsed.month - 1]} ${cursorParsed.year}`}
            </div>

            {viewMode !== 'year' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepCursor(-1)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Previous"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCursorDate(todayKey);
                    setSelectedDate(todayKey);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleStepCursor(1)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Next"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-12 text-center font-mono text-xs text-slate-400">
              Synchronizing calendar events...
            </div>
          ) : viewMode === 'month' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-7 gap-1.5 text-center font-mono text-[10px] uppercase text-slate-400">
                {WEEKDAY_LABELS.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {monthGridCells.map((dateKey, idx) => {
                  if (!dateKey) {
                    return <div key={`blank-${idx}`} className="h-14 sm:h-16 rounded-xl bg-transparent" />;
                  }
                  const entry = daysMap[dateKey];
                  const dayScheduled = occurrencesByDate[dateKey] || [];
                  const dayObs =
                    calendarBundle.subscription?.showInCalendarGrid !== false
                      ? observancesByDate[dateKey] || []
                      : [];
                  const isToday = dateKey === todayKey;
                  const isSelected = dateKey === selectedDate;
                  const count = entry?.count || 0;
                  const dayNum = Number(dateKey.slice(-2));
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      data-testid={`calendar-day-${dateKey}`}
                      onClick={() => handleSelectDay(dateKey)}
                      className={`h-14 sm:h-16 p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                        isSelected
                          ? 'border-sky-500 bg-sky-500/10'
                          : count > 0
                          ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/60'
                          : 'border-slate-200 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-[11px] font-mono font-bold ${
                            isToday ? 'text-sky-500 underline' : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {dayNum}
                        </span>
                        {count > 0 && (
                          <span className="px-1 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 font-mono text-[9px] font-bold">
                            {count}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-0.5">
                        {(entry?.modules || []).slice(0, 4).map((m) => (
                          <span
                            key={m}
                            className={`w-1.5 h-1.5 rounded-full ${MODULE_META[m]?.dot || 'bg-slate-400'}`}
                          />
                        ))}
                        {entry?.csLedger?.hasLearning && (
                          <span
                            title="CS Learning Logged"
                            className="ml-0.5 px-1 rounded bg-sky-500/20 text-sky-600 dark:text-sky-300 font-mono text-[8px] font-bold"
                          >
                            L
                          </span>
                        )}
                        {entry?.csLedger?.hasBuilding && (
                          <span
                            title="CS Building Logged"
                            className="px-1 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 font-mono text-[8px] font-bold"
                          >
                            B
                          </span>
                        )}
                        {(dayScheduled.length > 0 || dayObs.length > 0) && (
                          <span
                            data-testid={`calendar-day-event-indicator-${dateKey}`}
                            title={[...dayScheduled.map((e) => e.title), ...dayObs.map((o) => o.title)].join(' • ')}
                            className="ml-auto w-2 h-2 rounded-full bg-amber-400 ring-1 ring-amber-500/40"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : viewMode === 'week' ? (
            <div className="space-y-2">
              {weekDays.map((dateKey, idx) => {
                const entry = daysMap[dateKey];
                const isSelected = dateKey === selectedDate;
                const count = entry?.count || 0;
                return (
                  <button
                    key={dateKey}
                    type="button"
                    data-testid={`calendar-day-${dateKey}`}
                    onClick={() => handleSelectDay(dateKey)}
                    className={`w-full p-3 rounded-xl border text-left flex flex-wrap items-center justify-between gap-2 transition-all ${
                      isSelected
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 font-mono text-xs font-bold text-slate-400 uppercase">
                        {WEEKDAY_LABELS[idx]}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {dateKey}
                      </span>
                      {dateKey === todayKey && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 font-mono text-[10px] font-bold">
                          TODAY
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {(entry?.modules || []).map((m) => (
                        <span
                          key={m}
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${
                            MODULE_META[m]?.badge || ''
                          }`}
                        >
                          {MODULE_META[m]?.label || m}
                        </span>
                      ))}
                      <span className="font-mono text-xs text-slate-500">
                        {count > 0
                          ? `${count} event${count === 1 ? '' : 's'} • ${formatDuration(entry?.totalDurationSec)}`
                          : 'No activity'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div data-testid="calendar-year-heatmap" className="space-y-3">
              <div className="overflow-x-auto pb-2">
                <div className="inline-flex gap-[3px]">
                  {yearHeatmapColumns.map((col, colIdx) => (
                    <div key={colIdx} className="flex flex-col gap-[3px]">
                      {col.map((dateKey, rowIdx) => {
                        if (!dateKey) {
                          return <div key={`empty-${colIdx}-${rowIdx}`} className="w-2.5 h-2.5 rounded-[2px]" />;
                        }
                        const count = daysMap[dateKey]?.count || 0;
                        const isSelected = dateKey === selectedDate;
                        return (
                          <button
                            key={dateKey}
                            type="button"
                            data-testid={`calendar-day-${dateKey}`}
                            onClick={() => handleSelectDay(dateKey)}
                            title={`${dateKey}: ${count} event${count === 1 ? '' : 's'}`}
                            className={`w-2.5 h-2.5 rounded-[2px] transition-transform hover:scale-125 ${getHeatClass(
                              count,
                              isSelected
                            )}`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 font-mono text-[10px] text-slate-400">
                <span>Less</span>
                <span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800/80" />
                <span className="w-3 h-3 rounded-sm bg-emerald-500/35" />
                <span className="w-3 h-3 rounded-sm bg-emerald-500/65" />
                <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                <span>More</span>
              </div>
            </div>
          )}

          {/* Module Color Legend */}
          <div
            data-testid="calendar-module-legend"
            className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400"
          >
            {MODULE_KEYS.map((mod) => (
              <div key={mod} className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${MODULE_META[mod].dot}`} />
                <span>{MODULE_META[mod].label}</span>
                <span className="text-slate-400">({totalsByModule[mod] || 0})</span>
              </div>
            ))}
          </div>
        </div>

        {/* Day Detail Drawer */}
        <div
          data-testid="calendar-day-drawer"
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Selected Local Date
              </div>
              <h2 className="font-mono text-base font-bold text-slate-900 dark:text-white">
                {selectedDate}
              </h2>
            </div>
            {drawerOpen && (
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400"
                aria-label="Close day detail"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase">Events</div>
              <div className="font-bold text-slate-900 dark:text-white">{selectedDayData.count || 0}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase">Duration</div>
              <div className="font-bold text-slate-900 dark:text-white">
                {formatDuration(selectedDayData.totalDurationSec)}
              </div>
            </div>
          </div>

          {/* Enriched CS Track Day Ledger (Section 3.11) */}
          {(selectedDayExtra || selectedDayData.csLedger) && (() => {
            const csDay = selectedDayExtra || selectedDayData.csLedger;
            const hasCsDetail =
              (csDay.hoursLearned || 0) > 0 ||
              (csDay.hoursBuilt || 0) > 0 ||
              (csDay.sessions?.length || 0) > 0 ||
              (csDay.topicsStudied?.length || 0) > 0 ||
              (csDay.projectWork?.length || 0) > 0 ||
              Boolean(csDay.mentorDayVerdict?.summary);
            if (!hasCsDetail) return null;
            return (
              <div
                data-testid="calendar-day-cs-ledger"
                className="p-3 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-2 text-xs font-mono"
              >
                <div className="flex items-center justify-between text-[10px] uppercase font-bold text-sky-600 dark:text-sky-400">
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    CS Track Day Ledger
                  </span>
                  <span>
                    {csDay.hoursLearned || 0}h Learn · {csDay.hoursBuilt || 0}h Build
                  </span>
                </div>

                {csDay.topicsStudied?.length > 0 && (
                  <div className="space-y-1 font-sans">
                    {csDay.topicsStudied.slice(0, 4).map((t, i) => (
                      <div key={i} className="text-[11px] text-slate-700 dark:text-slate-200">
                        • <strong>{t.topicName}</strong>
                        {t.userNote || t.mentorSummary ? `: ${t.userNote || t.mentorSummary}` : ''}
                      </div>
                    ))}
                  </div>
                )}

                {csDay.mentorDayVerdict?.summary && (
                  <div className="pt-1 border-t border-sky-500/20 text-[11px] font-sans text-slate-600 dark:text-slate-300">
                    <strong>Mentor Verdict:</strong> {csDay.mentorDayVerdict.summary}
                  </div>
                )}

                {csDay.moneyLogs?.length > 0 && (
                  <div className="pt-1 border-t border-sky-500/20 space-y-1 font-mono text-[10px]">
                    <div className="font-bold text-emerald-500 uppercase">Money Log (₦)</div>
                    {csDay.moneyLogs.map((m) => (
                      <div key={m._id} className="flex justify-between text-slate-700 dark:text-slate-200">
                        <span>{m.type === 'cost' ? 'Cost' : 'Received'}: {m.source}</span>
                        <span className={m.type === 'cost' ? 'text-rose-500' : 'text-emerald-500'}>
                          {m.type === 'cost' ? '-' : '+'}{m.displayAmount}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* R10 Scheduled Events & Observances for Selected Date */}
          {(() => {
            const dayEvents = occurrencesByDate[selectedDate] || [];
            const dayObs = observancesByDate[selectedDate] || [];
            return (
              <div
                data-testid="calendar-day-scheduled"
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <Bell className="w-3 h-3 text-sky-500" />
                    Events &amp; Observances ({dayEvents.length + dayObs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenNewEventModal(selectedDate)}
                    className="font-mono text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" /> Add
                  </button>
                </div>
                {dayEvents.map((ev) => (
                  <div
                    key={`${ev.id}-${ev.occurrenceDate}`}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className={`font-bold truncate ${ev.completed ? 'line-through opacity-60' : ''}`}>
                        {ev.title}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {ev.category} · {ev.allDay ? 'All day' : ev.time}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEvent(ev);
                          setShowEventModal(true);
                        }}
                        className="p-1 text-slate-400 hover:text-sky-500"
                        title="Edit event"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(ev.id || ev._id)}
                        className="p-1 text-slate-400 hover:text-rose-500"
                        title="Delete event"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
                {dayObs.map((obs) => (
                  <div
                    key={obs.id}
                    className="p-2 rounded-lg bg-amber-500/5 border border-amber-500/20 text-[11px]"
                  >
                    <div className="font-bold text-slate-800 dark:text-slate-100">{obs.title}</div>
                    {obs.note && <div className="text-[10px] text-slate-500 dark:text-slate-400">{obs.note}</div>}
                  </div>
                ))}
                {dayEvents.length === 0 && dayObs.length === 0 && (
                  <div className="text-[11px] font-mono text-slate-400">
                    No events or observances on {selectedDate}.
                  </div>
                )}
              </div>
            );
          })()}

          {!selectedDayData.items || selectedDayData.items.length === 0 ? (
            <div
              data-testid="calendar-day-empty"
              className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-500 dark:text-slate-400"
            >
              No activity recorded on this date.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {selectedDayData.items.map((item) => {
                const meta = MODULE_META[item.module] || { label: item.module, badge: '' };
                const metricEntries = Object.entries(item.metrics || {}).filter(
                  ([, v]) => v !== null && v !== undefined && v !== ''
                );
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1.5 text-xs font-mono"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${meta.badge}`}>
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {item.localTime || '00:00'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                      <span>{item.kind}</span>
                      {typeof item.score === 'number' && (
                        <span className="font-bold text-emerald-500">Score: {item.score}</span>
                      )}
                    </div>

                    {metricEntries.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-slate-500 dark:text-slate-400">
                        {metricEntries.slice(0, 4).map(([k, v]) => (
                          <span
                            key={k}
                            className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800"
                          >
                            {k}: {String(v)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Absorbed Module Analytics Breakdown */}
      <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-4">
        <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
          <Layers className="w-4 h-4 text-sky-500" />
          <span>Module Performance Breakdown</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {activeModuleBreakdown.map((mod) => (
            <div
              key={mod.key}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-1.5 font-mono text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${mod.dot}`} />
                  {mod.label}
                </span>
                <span className="text-[11px] text-slate-400">{mod.stats.count || 0} evt</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Sessions: <span className="text-slate-900 dark:text-slate-200 font-bold">{mod.stats.completedSessions || 0}</span>
                {mod.stats.avgScore !== null && mod.stats.avgScore !== undefined
                  ? ` • Avg: ${mod.stats.avgScore}`
                  : ''}
              </div>
              <div className="text-[10px] text-slate-400">
                Time: {formatDuration(mod.stats.totalDurationSec)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* R10 Scheduled Events, Multi-Lead Reminders & Catholic/Muslim Observances */}
      <CalendarRemindersPanel
        events={calendarBundle.events}
        observances={calendarBundle.observances}
        dueInAppReminders={calendarBundle.dueInAppReminders}
        todayKey={todayKey}
        onOpenNewEvent={handleOpenNewEventModal}
        onEditEvent={(ev) => {
          setEditingEvent(ev);
          setShowEventModal(true);
        }}
        onToggleComplete={handleToggleEventComplete}
        onDeleteEvent={handleDeleteEvent}
        onDismissReminder={handleDismissReminder}
        onOpenObservances={() => setShowObsModal(true)}
      />

      {/* CS Track Automated Weekly & Monthly Mentor Summaries (Section 3.11) */}
      {csSummaries.length > 0 && (
        <div
          data-testid="calendar-cs-summaries"
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3"
        >
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-sky-500">
            <Sparkles className="w-4 h-4" />
            <span>CS Track Weekly &amp; Monthly Summaries</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {csSummaries.slice(0, 4).map((s) => (
              <div
                key={s._id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-1 text-xs"
              >
                <div className="flex justify-between font-mono text-[10px] font-bold">
                  <span className="text-sky-500 uppercase">{s.periodType} · {s.periodKey}</span>
                  <span className="text-slate-400">
                    {s.metrics?.hoursLearned || 0}h learn / {s.metrics?.hoursBuilt || 0}h build
                    {s.moneyMetrics ? ` · Net ₦${Math.round(s.moneyMetrics.netNaira || 0).toLocaleString('en-US')}` : ''}
                  </span>
                </div>
                <p className="font-sans text-slate-700 dark:text-slate-200">{s.narrativeSummary}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Modals */}
      <CalendarEventModal
        open={showEventModal}
        initialEvent={editingEvent}
        defaultDate={eventDefaultDate || selectedDate || todayKey}
        onClose={() => {
          setShowEventModal(false);
          setEditingEvent(null);
        }}
        onSave={handleSaveEvent}
        saving={savingEvent}
      />

      <CalendarObservancesModal
        open={showObsModal}
        subscription={calendarBundle.subscription}
        onClose={() => setShowObsModal(false)}
        onSave={handleSaveSubscriptions}
        saving={savingObs}
      />
    </div>
  );
};

export default CalendarPage;
