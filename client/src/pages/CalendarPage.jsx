import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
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
  Sparkles,
  Plus,
  Globe,
  Bell,
  Edit3,
  Trash2,
  Flag,
  BookOpen,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { readLocalFirst, writeLocalFirst } from '../modules/offline/localFirstCache';
import { useNow } from '../context/NowContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useModuleRegistry } from '../modules/navigation/ModuleRegistryContext';
import { useToast } from '../context/ToastContext';
import { getFeatureIdForCalendarModule } from '../config/featureRegistry';
import { DEFAULT_TIMEZONE, formatLocalDateKey } from '../utils/liveClock';
import CalendarRemindersPanel, {
  CalendarEventModal,
  CalendarObservancesModal,
} from '../components/calendar/CalendarRemindersPanel';
import CalendarSmartSearchBar from '../modules/calendar-search/CalendarSmartSearchBar';

const HERO_POINTER_MODULES = new Set(['cs', 'bodyweight', 'languages']);

const MODULE_META = {
  cs: {
    label: 'CS Track',
    dot: 'bg-sky-500',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  drills: {
    label: 'Drills',
    dot: 'bg-amber-500',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  languages: {
    label: 'Languages',
    dot: 'bg-cyan-500',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  igbo: {
    label: 'Igbo Studio',
    dot: 'bg-teal-500',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  writing: {
    label: 'Writing',
    dot: 'bg-stone-400',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  bodyweight: {
    label: 'Body Forge',
    dot: 'bg-[var(--accent)]',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  cardio: {
    label: 'Cardio GPS',
    dot: 'bg-rose-500',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  chess: {
    label: 'Chess Lab',
    dot: 'bg-emerald-500',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  reading: {
    label: 'Reading',
    dot: 'bg-violet-500',
    badge: 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
};

function sortModulesHeroFirst(mods = []) {
  return [...mods].sort((a, b) => {
    const aHero = HERO_POINTER_MODULES.has(a) ? 0 : 1;
    const bHero = HERO_POINTER_MODULES.has(b) ? 0 : 1;
    return aHero - bHero;
  });
}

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
  const ring = isSelected ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]' : '';
  if (!count) return `bg-[var(--bg-elevated)] ${ring}`;
  if (count === 1) return `bg-emerald-500/40 ${ring}`;
  if (count <= 3) return `bg-emerald-500/70 ${ring}`;
  return `bg-emerald-500 ${ring}`;
}

/**
 * Unified Activity Calendar & Progress Analytics Page (/calendar).
 * Displays Month, Week, and 52-week Year heatmap views, module filters, streaks,
 * module analytics breakdown, and an interactive Day Detail Drawer.
 */
const CalendarMonthDayCell = React.memo(function CalendarMonthDayCell({
  dateKey,
  entry,
  dayScheduledCount,
  dayTracksTitle,
  hasTracks,
  dayEventTitle,
  hasEvents,
  spentAmount,
  showSpendingBadge,
  isToday,
  isSelected,
  onSelectDay,
}) {
  const count = entry?.count || 0;
  const dayNum = Number(dateKey.slice(-2));
  return (
    <button
      type="button"
      data-testid={`calendar-day-${dateKey}`}
      onClick={() => onSelectDay(dateKey)}
      className={`min-h-[48px] sm:min-h-[64px] p-1 sm:p-1.5 rounded-xl border text-left flex flex-col justify-between transition-colors ${
        isSelected
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : count > 0
          ? 'border-[var(--success-border)] bg-[var(--success-soft)] hover:border-[var(--success)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)]'
      }`}
    >
      <div className="flex items-center justify-between w-full">
        <span
          className={`text-xs font-mono tabular-nums font-bold ${
            isToday ? 'text-[var(--accent)] underline' : 'text-[var(--text-primary)]'
          }`}
        >
          {dayNum}
        </span>
        {count > 0 && (
          <span className="px-1 rounded bg-[var(--success-soft)] text-[var(--success)] font-mono tabular-nums text-xs font-bold">
            {count}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-0.5 sm:gap-1">
        {sortModulesHeroFirst(entry?.modules || []).slice(0, 7).map((m) => {
          const isHero = HERO_POINTER_MODULES.has(m);
          return (
            <span
              key={m}
              title={MODULE_META[m]?.label || m}
              data-pointer-module={m}
              data-pointer-tier={isHero ? 'hero' : 'standard'}
              className={`rounded-full shrink-0 ${MODULE_META[m]?.dot || 'bg-[var(--text-muted)]'} ${
                isHero
                  ? 'w-3.5 h-2 sm:w-4 sm:h-2.5 ring-1 ring-black/15 dark:ring-white/25 shadow-xs'
                  : 'w-1.5 h-1.5'
              }`}
            />
          );
        })}
        {entry?.csLedger?.hasLearning && (
          <span
            title="CS Learning Logged"
            className="ml-0.5 px-1 rounded bg-[var(--info-soft)] text-[var(--info)] font-mono text-xs font-semibold leading-tight"
          >
            L
          </span>
        )}
        {entry?.csLedger?.hasBuilding && (
          <span
            title="CS Building Logged"
            className="px-1 rounded bg-[var(--success-soft)] text-[var(--success)] font-mono text-xs font-semibold leading-tight"
          >
            B
          </span>
        )}
        {showSpendingBadge && spentAmount > 0 && (
          <span
            data-testid={`calendar-day-spend-badge-${dateKey}`}
            title={`Spent ₦${Math.round(spentAmount).toLocaleString('en-US')}`}
            className="px-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-semibold leading-tight"
          >
            ₦{spentAmount >= 1000 ? `${Math.round(spentAmount / 1000)}k` : Math.round(spentAmount)}
          </span>
        )}
        {hasTracks && (
          <span
            data-testid={`calendar-day-tracks-indicator-${dateKey}`}
            title={dayTracksTitle}
            className="w-2 h-2 rounded-full bg-indigo-500"
          />
        )}
        {(hasEvents || dayScheduledCount > 0) && (
          <span
            data-testid={`calendar-day-event-indicator-${dateKey}`}
            title={dayEventTitle}
            className="ml-auto w-2 h-2 rounded-full bg-[var(--warning)]"
          />
        )}
      </div>
    </button>
  );
});

export const CalendarPage = () => {
  const { user } = useAuth();
  const toast = useToast();
  const { effectiveDisabledFeatureIds, isFeatureEnabled } = useFeatureToggles();
  const { isModuleEnabled } = useModuleRegistry();
  const conquestEnabled = isModuleEnabled('conquest');
  const treasuryEnabled = isModuleEnabled('treasury');
  const libraryEnabled = isModuleEnabled('library');
  const [showSpendingLayer, setShowSpendingLayer] = useState(true);
  const [spendingByDate, setSpendingByDate] = useState({});
  const togglesSig = `${(effectiveDisabledFeatureIds || []).join(',')}|${libraryEnabled}`;
  const visibleModuleKeys = useMemo(
    () =>
      MODULE_KEYS.filter((mod) => {
        if (mod === 'reading') return libraryEnabled;
        const fid = getFeatureIdForCalendarModule(mod);
        return !fid || isFeatureEnabled(fid);
      }),
    [isFeatureEnabled, libraryEnabled]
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

  // CS Track Progress Ledger Summaries (Section 3.11)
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

  // Phase 3 Additive: Conquest Track steps, checkpoints & follow-ups under 'Tracks' category
  const [trackEvents, setTrackEvents] = useState([]);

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

    if (conquestEnabled) {
      try {
        const trRes = await api.get(`/conquest/calendar?from=${fromKey}&to=${toKey}`);
        setTrackEvents(trRes.data?.data?.events || []);
      } catch {
        setTrackEvents([]);
      }
    } else {
      setTrackEvents([]);
    }

    if (treasuryEnabled) {
      try {
        const spRes = await api.get(`/treasury/calendar-spending?from=${fromKey}&to=${toKey}`);
        setSpendingByDate(spRes.data?.data?.days || {});
      } catch {
        setSpendingByDate({});
      }
    } else {
      setSpendingByDate({});
    }
  }, [cursorParsed.year, cursorParsed.month, todayKey, conquestEnabled, treasuryEnabled]);

  useEffect(() => {
    loadCalendarBundle();
  }, [loadCalendarBundle]);

  const trackEventsByDate = useMemo(() => {
    const map = {};
    for (const te of trackEvents || []) {
      if (!te?.date) continue;
      if (!map[te.date]) map[te.date] = [];
      map[te.date].push(te);
    }
    return map;
  }, [trackEvents]);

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
    const moduleParam = moduleFilter === 'all' ? '' : `&module=${encodeURIComponent(moduleFilter)}`;
    const calCacheKey = `calendar:main:${fetchWindow.from}:${fetchWindow.to}:${moduleFilter}`;
    setError(null);

    (async () => {
      const cached = await readLocalFirst(user?._id, calCacheKey);
      if (cached && active) {
        setCalendarData(cached.cal || null);
        setSummaryData(cached.sum || null);
        setCsSummaries(cached.summaries || []);
        setLoading(false);
      } else if (active) {
        setLoading(true);
      }

      Promise.all([
        api.get(`/progress/calendar?from=${fetchWindow.from}&to=${fetchWindow.to}${moduleParam}`),
        api.get('/progress/summary'),
        api.get('/cs-mentor/ledger/summaries').catch(() => ({ data: { data: { summaries: [] } } })),
      ])
        .then(([calRes, sumRes, csSumRes]) => {
          if (!active) return;
          const cal = calRes.data?.data || null;
          const sum = sumRes.data?.data || null;
          const summaries = csSumRes.data?.data?.summaries || [];
          setCalendarData(cal);
          setSummaryData(sum);
          setCsSummaries(summaries);
          writeLocalFirst(user?._id, calCacheKey, { cal, sum, summaries });
          if (cal?.todayLocalDate && cal.todayLocalDate !== todayKey) {
            const prevToday = prevTodayRef.current;
            prevTodayRef.current = cal.todayLocalDate;
            setTodayKey(cal.todayLocalDate);
            setSelectedDate((prev) => (prev === prevToday ? cal.todayLocalDate : prev));
            setCursorDate((prev) => (prev === prevToday ? cal.todayLocalDate : prev));
          }
        })
        .catch((err) => {
          if (!active || cached) return;
          setError(err.response?.data?.message || err.message || 'Failed to load activity calendar.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    })();

    return () => {
      active = false;
    };
  }, [user?._id, fetchWindow.from, fetchWindow.to, moduleFilter, togglesSig]);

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
      <div className="pb-4 border-b border-[var(--border-subtle)] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] rounded-lg">
            Training log &amp; schedule
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] font-display mt-1.5 flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-[var(--accent)] shrink-0" />
            <span>Activity Calendar & Analytics</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Timezone: <span className="font-mono">{calendarData?.timezone || summaryData?.timezone || 'Africa/Lagos'}</span> • Consolidated from Progress Events
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            data-testid="calendar-add-event-btn"
            onClick={() => handleOpenNewEventModal(selectedDate)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" /> Event
          </button>
          <button
            type="button"
            data-testid="calendar-observances-btn"
            onClick={() => setShowObsModal(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Globe className="w-4 h-4 text-[var(--warning)]" /> Observances
          </button>
          <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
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
                className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === id
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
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
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <Flame className="w-4 h-4 text-[var(--warning)] shrink-0" />
            <span>Current Streak</span>
          </div>
          <div data-testid="calendar-current-streak" className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
            {streaks.currentStreak ?? 0}d
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <Trophy className="w-4 h-4 text-[var(--success)] shrink-0" />
            <span>Best Streak</span>
          </div>
          <div data-testid="calendar-best-streak" className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
            {streaks.longestStreak ?? 0}d
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <CalendarIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Active Days</span>
          </div>
          <div data-testid="calendar-active-days" className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
            {streaks.totalActiveDays ?? 0}
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <Activity className="w-4 h-4 text-[var(--info)] shrink-0" />
            <span>Logged Events</span>
          </div>
          <div data-testid="calendar-total-events" className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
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
          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
            moduleFilter === 'all'
              ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
          }`}
        >
          All Modules
        </button>
        {visibleModuleKeys.map((mod) => {
          const meta = MODULE_META[mod];
          const isSelected = moduleFilter === mod;
          const isHero = HERO_POINTER_MODULES.has(mod);
          return (
            <button
              key={mod}
              type="button"
              data-testid={`calendar-filter-${mod}`}
              onClick={() => setModuleFilter(mod)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
              }`}
            >
              <span
                className={`rounded-full shrink-0 ${meta.dot} ${
                  isHero ? 'w-3 h-3 ring-1 ring-black/15 dark:ring-white/25' : 'w-2 h-2'
                }`}
              />
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>

      {/* Unified Calendar Search (Internal items, CS "When did I learn X?", Reading, Feasts, Holidays, Dates, External) */}
      <CalendarSmartSearchBar
        todayKey={todayKey}
        onJumpToDate={(dateKey) => {
          setCursorDate(dateKey);
          setSelectedDate(dateKey);
          setViewMode('month');
        }}
        onQuickAddEvent={(item, withReminder) => {
          setEditingEvent({
            title: item.title,
            date: item.date,
            allDay: true,
            category: 'custom',
            notes: item.note || '',
            reminders: withReminder
              ? [{ unit: 'days', value: 1, channel: 'both', ringMode: false }]
              : [],
          });
          setEventDefaultDate(item.date);
          setShowEventModal(true);
        }}
      />

      {error && (
        <div className="p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs">
          {error}
        </div>
      )}

      {/* Main Calendar Canvas + Day Detail Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 p-4 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5">
          {/* Sub-header navigation for Month / Week */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-[var(--text-primary)] font-display">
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
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-[var(--text-primary)]"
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
                  className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-default)]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleStepCursor(1)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-[var(--text-primary)]"
                  aria-label="Next"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              Synchronizing calendar events...
            </div>
          ) : viewMode === 'month' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-xs font-medium text-[var(--text-muted)]">
                {WEEKDAY_LABELS.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {monthGridCells.map((dateKey, idx) => {
                  if (!dateKey) {
                    return <div key={`blank-${idx}`} className="min-h-[48px] sm:min-h-[64px] rounded-xl bg-transparent" />;
                  }
                  const entry = daysMap[dateKey];
                  const dayScheduled = occurrencesByDate[dateKey] || [];
                  const dayTracks = trackEventsByDate[dateKey] || [];
                  const dayObs =
                    calendarBundle.subscription?.showInCalendarGrid !== false
                      ? observancesByDate[dateKey] || []
                      : [];
                  const isToday = dateKey === todayKey;
                  const isSelected = dateKey === selectedDate;
                  return (
                    <CalendarMonthDayCell
                      key={dateKey}
                      dateKey={dateKey}
                      entry={entry}
                      dayScheduledCount={dayScheduled.length}
                      hasTracks={dayTracks.length > 0}
                      dayTracksTitle={dayTracks.map((t) => t.title).join(' • ')}
                      hasEvents={dayScheduled.length > 0 || dayObs.length > 0}
                      dayEventTitle={[...dayScheduled.map((e) => e.title), ...dayObs.map((o) => o.title)].join(' • ')}
                      spentAmount={spendingByDate[dateKey]?.totalSpent || 0}
                      showSpendingBadge={Boolean(treasuryEnabled && showSpendingLayer)}
                      isToday={isToday}
                      isSelected={isSelected}
                      onSelectDay={handleSelectDay}
                    />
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
                    className={`w-full min-h-[48px] p-3.5 rounded-xl border text-left flex flex-wrap items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 text-xs font-semibold text-[var(--text-muted)]">
                        {WEEKDAY_LABELS[idx]}
                      </span>
                      <span className="font-mono tabular-nums text-xs font-bold text-[var(--text-primary)]">
                        {dateKey}
                      </span>
                      {dateKey === todayKey && (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold">
                          Today
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {sortModulesHeroFirst(entry?.modules || []).map((m) => {
                        const isHero = HERO_POINTER_MODULES.has(m);
                        return (
                          <span
                            key={m}
                            data-pointer-module={m}
                            data-pointer-tier={isHero ? 'hero' : 'standard'}
                            className={`px-2 py-0.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${
                              MODULE_META[m]?.badge || ''
                            }`}
                          >
                            <span
                              className={`rounded-full shrink-0 ${MODULE_META[m]?.dot || 'bg-current'} ${
                                isHero ? 'w-3 h-3 ring-1 ring-black/15 dark:ring-white/25' : 'w-1.5 h-1.5'
                              }`}
                            />
                            {MODULE_META[m]?.label || m}
                          </span>
                        );
                      })}
                      <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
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
              <div className="flex items-center justify-end gap-2 text-xs text-[var(--text-muted)]">
                <span>Less</span>
                <span className="w-3 h-3 rounded-sm bg-[var(--bg-elevated)] border border-[var(--border-subtle)]" />
                <span className="w-3 h-3 rounded-sm bg-emerald-500/40" />
                <span className="w-3 h-3 rounded-sm bg-emerald-500/70" />
                <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                <span>More</span>
              </div>
            </div>
          )}

          {/* Module Color Legend */}
          <div
            data-testid="calendar-module-legend"
            className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]"
          >
            {visibleModuleKeys.map((mod) => {
              const isHero = HERO_POINTER_MODULES.has(mod);
              return (
                <div key={mod} className="flex items-center gap-1.5 tabular-nums">
                  <span
                    className={`rounded-full shrink-0 ${MODULE_META[mod].dot} ${
                      isHero ? 'w-3.5 h-3.5 ring-1 ring-black/15 dark:ring-white/25' : 'w-2 h-2'
                    }`}
                  />
                  <span className={isHero ? 'font-semibold text-[var(--text-primary)]' : ''}>
                    {MODULE_META[mod].label}
                  </span>
                  <span className="text-[var(--text-muted)] font-mono">({totalsByModule[mod] || 0})</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Day Detail Drawer */}
        <div
          data-testid="calendar-day-drawer"
          className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <div>
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Selected Local Date
              </div>
              <h2 className="font-mono tabular-nums text-base font-bold text-[var(--text-primary)] mt-0.5">
                {selectedDate}
              </h2>
            </div>
            {drawerOpen && (
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-muted)]"
                aria-label="Close day detail"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="text-xs text-[var(--text-muted)]">Events</div>
              <div className="font-bold font-mono tabular-nums text-base text-[var(--text-primary)] mt-0.5">{selectedDayData.count || 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="text-xs text-[var(--text-muted)]">Duration</div>
              <div className="font-bold font-mono tabular-nums text-base text-[var(--text-primary)] mt-0.5">
                {formatDuration(selectedDayData.totalDurationSec)}
              </div>
            </div>
          </div>

          {/* Enriched CS Track Day Ledger */}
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
                className="p-3.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-2 text-xs"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent)]">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    CS Track Day Log
                  </span>
                  <span className="font-mono tabular-nums">
                    {csDay.hoursLearned || 0}h Learn · {csDay.hoursBuilt || 0}h Build
                  </span>
                </div>

                {csDay.topicsStudied?.length > 0 && (
                  <div className="space-y-1">
                    {csDay.topicsStudied.slice(0, 4).map((t, i) => (
                      <div key={i} className="text-xs text-[var(--text-primary)]">
                        • <strong>{t.topicName}</strong>
                        {t.userNote || t.mentorSummary ? `: ${t.userNote || t.mentorSummary}` : ''}
                      </div>
                    ))}
                  </div>
                )}

                {csDay.mentorDayVerdict?.summary && (
                  <div className="pt-1.5 border-t border-[var(--accent-border)] text-xs text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">Mentor Verdict:</strong> {csDay.mentorDayVerdict.summary}
                  </div>
                )}

                {csDay.moneyLogs?.length > 0 && (
                  <div className="pt-1.5 border-t border-[var(--accent-border)] space-y-1 font-mono text-xs tabular-nums">
                    <div className="font-semibold text-[var(--success)]">Money Log (₦)</div>
                    {csDay.moneyLogs.map((m) => (
                      <div key={m._id} className="flex justify-between text-[var(--text-primary)]">
                        <span>{m.type === 'cost' ? 'Cost' : 'Received'}: {m.source}</span>
                        <span className={m.type === 'cost' ? 'text-[var(--danger)]' : 'text-[var(--success)]'}>
                          {m.type === 'cost' ? '-' : '+'}{m.displayAmount}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Scheduled Events & Observances for Selected Date */}
          {(() => {
            const dayEvents = occurrencesByDate[selectedDate] || [];
            const dayObs = observancesByDate[selectedDate] || [];
            return (
              <div
                data-testid="calendar-day-scheduled"
                className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Events &amp; Observances ({dayEvents.length + dayObs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenNewEventModal(selectedDate)}
                    className="min-h-[44px] px-2.5 text-xs font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                {dayEvents.map((ev) => (
                  <div
                    key={`${ev.id}-${ev.occurrenceDate}`}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                  >
                    <div className="min-w-0">
                      <div className={`font-semibold text-[var(--text-primary)] truncate ${ev.completed ? 'line-through opacity-60' : ''}`}>
                        {ev.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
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
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
                        title="Edit event"
                        aria-label="Edit event"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(ev.id || ev._id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                        title="Delete event"
                        aria-label="Delete event"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {dayObs.map((obs) => (
                  <div
                    key={obs.id}
                    className="p-2.5 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-xs"
                  >
                    <div className="font-semibold text-[var(--text-primary)]">{obs.title}</div>
                    {obs.note && <div className="text-xs text-[var(--text-secondary)] mt-0.5">{obs.note}</div>}
                  </div>
                ))}
                {dayEvents.length === 0 && dayObs.length === 0 && (
                  <div className="text-xs text-[var(--text-muted)]">
                    No events or observances on {selectedDate}.
                  </div>
                )}
              </div>
            );
          })()}

          {/* Conquest Track Steps, Checkpoints & Follow-ups (Category: Tracks) */}
          {conquestEnabled && (trackEventsByDate[selectedDate] || []).length > 0 && (
            <div
              data-testid="calendar-day-tracks"
              className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5 text-indigo-500" />
                  Tracks ({(trackEventsByDate[selectedDate] || []).length})
                </span>
                <Link
                  to="/conquest"
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
                >
                  Open Conquest →
                </Link>
              </div>
              {(trackEventsByDate[selectedDate] || []).map((te) => (
                <div
                  key={te._id || te.sourceKey}
                  className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-semibold text-[var(--text-primary)] ${
                        te.completed ? 'line-through opacity-60' : ''
                      }`}
                    >
                      {te.title}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[10px] font-medium text-[var(--text-muted)]">
                      {te.category || 'Tracks'}
                    </span>
                  </div>
                  {te.details && (
                    <div className="text-xs text-[var(--text-muted)] line-clamp-2">{te.details}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Treasury Daily Spending Layer (P4: shows what was spent, on what & grand total) */}
          {treasuryEnabled && (
            <div
              data-testid="calendar-day-spending"
              className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Daily Spending (Treasury)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSpendingLayer((v) => !v)}
                    className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showSpendingLayer ? 'Hide badges' : 'Show badges'}
                  </button>
                  <Link
                    to="/treasury"
                    className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    Treasury →
                  </Link>
                </div>
              </div>
              {spendingByDate[selectedDate]?.items?.length > 0 ? (
                <div className="space-y-1.5">
                  {spendingByDate[selectedDate].items.map((sp) => (
                    <div
                      key={sp.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-primary)] truncate">
                          {sp.category}
                          {sp.note ? ` · ${sp.note}` : ''}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] capitalize">
                          {sp.recipient} · {sp.reasonTag}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          sp.direction === 'income'
                            ? 'text-[var(--success)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {sp.direction === 'income' ? '+' : '-'}₦
                        {Math.round(sp.amount || 0).toLocaleString('en-US')}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-subtle)] font-mono font-bold text-[var(--text-primary)]">
                    <span>Grand Total Spent</span>
                    <span>
                      ₦{Math.round(spendingByDate[selectedDate].totalSpent || 0).toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-[var(--text-muted)]">
                  No spending recorded on {selectedDate}.
                </div>
              )}
            </div>
          )}

          {/* Reading Log for Selected Date */}
          {libraryEnabled && (() => {
            const readingItems = (selectedDayData.items || []).filter((it) => it.module === 'reading');
            if (readingItems.length === 0) return null;
            const totalMins = readingItems.reduce(
              (acc, it) => acc + Number(it.metrics?.minutesRead || Math.round((it.durationSec || 0) / 60) || 0),
              0
            );
            return (
              <div
                data-testid="calendar-day-reading"
                className="p-3.5 rounded-xl border border-violet-500/30 bg-violet-500/10 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-violet-700 dark:text-violet-300">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    Reading Session{readingItems.length === 1 ? '' : 's'} ({readingItems.length})
                  </span>
                  <span className="font-mono tabular-nums">{totalMins}m read</span>
                </div>
                <div className="space-y-1.5">
                  {readingItems.map((it) => {
                    const mins = Number(it.metrics?.minutesRead || Math.round((it.durationSec || 0) / 60) || 0);
                    const pages = Number(it.metrics?.pagesRead || it.metrics?.currentPage || 0);
                    const totalPages = Number(it.metrics?.totalPages || 0);
                    const pct = Number(it.metrics?.progressPct || 0);
                    return (
                      <div
                        key={it.id}
                        className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-0.5"
                      >
                        <div className="font-semibold text-[var(--text-primary)] truncate">
                          {it.meta?.bookTitle || 'Book'}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--text-secondary)]">
                          <span>{mins}m</span>
                          {pages > 0 && (
                            <span>
                              · {totalPages > 0 ? `Page ${pages}/${totalPages}` : `${pages} pages`}
                            </span>
                          )}
                          <span>· {pct}%</span>
                          {it.meta?.lastChapter && (
                            <span className="truncate">· {it.meta.lastChapter}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {!selectedDayData.items || selectedDayData.items.length === 0 ? (
            <div
              data-testid="calendar-day-empty"
              className="p-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]"
            >
              No activity recorded on this date.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {selectedDayData.items.map((item) => {
                const meta = MODULE_META[item.module] || { label: item.module, badge: '', dot: 'bg-[var(--text-muted)]' };
                const metricEntries = Object.entries(item.metrics || {}).filter(
                  ([, v]) => v !== null && v !== undefined && v !== ''
                );
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${meta.badge}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot || 'bg-current'}`} />
                        {meta.label}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {item.localTime || '00:00'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[var(--text-primary)]">
                      <span>{item.kind}</span>
                      {typeof item.score === 'number' && (
                        <span className="font-bold font-mono tabular-nums text-[var(--success)]">Score: {item.score}</span>
                      )}
                    </div>

                    {metricEntries.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 text-xs text-[var(--text-muted)]">
                        {metricEntries.slice(0, 4).map(([k, v]) => (
                          <span
                            key={k}
                            className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono"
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
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
          <Layers className="w-4 h-4 text-[var(--accent)]" />
          <span>Module Performance Breakdown</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {activeModuleBreakdown.map((mod) => (
            <div
              key={mod.key}
              className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${mod.dot}`} />
                  {mod.label}
                </span>
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">{mod.stats.count || 0} evt</span>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Sessions: <span className="text-[var(--text-primary)] font-mono tabular-nums font-bold">{mod.stats.completedSessions || 0}</span>
                {mod.stats.avgScore !== null && mod.stats.avgScore !== undefined
                  ? ` • Avg: ${mod.stats.avgScore}`
                  : ''}
              </div>
              <div className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                Time: {formatDuration(mod.stats.totalDurationSec)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Scheduled Events, Multi-Lead Reminders & Observances */}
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

      {/* CS Track Automated Weekly & Monthly Mentor Summaries */}
      {csSummaries.length > 0 && (
        <div
          data-testid="calendar-cs-summaries"
          className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
            <Sparkles className="w-4 h-4" />
            <span>CS Track Weekly &amp; Monthly Summaries</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {csSummaries.slice(0, 4).map((s) => (
              <div
                key={s._id}
                className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5 text-xs"
              >
                <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold">
                  <span className="text-[var(--accent)] capitalize">{s.periodType} · {s.periodKey}</span>
                  <span className="text-[var(--text-muted)] font-mono tabular-nums">
                    {s.metrics?.hoursLearned || 0}h learn / {s.metrics?.hoursBuilt || 0}h build
                    {s.moneyMetrics ? ` · Net ₦${Math.round(s.moneyMetrics.netNaira || 0).toLocaleString('en-US')}` : ''}
                  </span>
                </div>
                <p className="text-[var(--text-primary)] leading-relaxed">{s.narrativeSummary}</p>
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
