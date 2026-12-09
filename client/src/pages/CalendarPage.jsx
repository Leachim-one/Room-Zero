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
import { useHomeLocation } from '../context/HomeLocationContext';
import { BottomSheet } from '../components/ui';
import CalendarRemindersPanel, {
  CalendarEventModal,
  CalendarObservancesModal,
} from '../components/calendar/CalendarRemindersPanel';
import CalendarDayDetailContent from '../components/calendar/CalendarDayDetailContent';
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
  const { homeLocation } = useHomeLocation();
  const activeTimezone = homeLocation?.timezone || DEFAULT_TIMEZONE;
  const liveTodayKey = useMemo(
    () => formatLocalDateKey(nowMs, activeTimezone),
    [nowMs, activeTimezone]
  );
  const prevTodayRef = useRef(liveTodayKey);
  const [todayKey, setTodayKey] = useState(liveTodayKey);
  const [selectedDate, setSelectedDate] = useState(liveTodayKey);
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week' | 'year'
  const [moduleFilter, setModuleFilter] = useState('all');
  const [cursorDate, setCursorDate] = useState(liveTodayKey);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [mobileDaySheetOpen, setMobileDaySheetOpen] = useState(false);
  const [pendingDeleteEvent, setPendingDeleteEvent] = useState(null);
  const [deletingEvent, setDeletingEvent] = useState(false);
  const monthSwipeStartRef = useRef(null);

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

  const handleRequestDeleteEvent = (evOrId) => {
    if (!evOrId) return;
    if (typeof evOrId === 'string') {
      const found = (calendarBundle.events || []).find((item) => (item.id || item._id) === evOrId);
      setPendingDeleteEvent({
        id: evOrId,
        title: found?.title || 'this scheduled event',
      });
      return;
    }
    const id = evOrId.id || evOrId._id;
    if (!id) return;
    setPendingDeleteEvent({
      id,
      title: evOrId.title || 'this scheduled event',
    });
  };

  const handleConfirmDeleteEvent = async () => {
    if (!pendingDeleteEvent?.id) return;
    setDeletingEvent(true);
    try {
      await api.delete(`/calendar/events/${pendingDeleteEvent.id}`);
      toast.success('Event deleted.');
      setPendingDeleteEvent(null);
      await loadCalendarBundle();
    } catch {
      toast.error('Could not delete event.');
    } finally {
      setDeletingEvent(false);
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
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDaySheetOpen(true);
    }
  };

  const handleCanvasTouchStart = (e) => {
    if (viewMode === 'year') return;
    const touch = e.touches?.[0];
    if (!touch) return;
    monthSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleCanvasTouchEnd = (e) => {
    if (viewMode === 'year' || !monthSwipeStartRef.current) return;
    const touch = e.changedTouches?.[0];
    const start = monthSwipeStartRef.current;
    monthSwipeStartRef.current = null;
    if (!touch || !start) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      handleStepCursor(dx < 0 ? 1 : -1);
    }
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
            Timezone: <span className="font-mono">{calendarData?.timezone || summaryData?.timezone || activeTimezone}</span> • Consolidated from Progress Events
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="p-3 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <Flame className="w-4 h-4 text-[var(--warning)] shrink-0" />
            <span>Current Streak</span>
          </div>
          <div data-testid="calendar-current-streak" className="text-xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 sm:mt-1.5">
            {streaks.currentStreak ?? 0}d
          </div>
        </div>

        <div className="p-3 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <Trophy className="w-4 h-4 text-[var(--success)] shrink-0" />
            <span>Best Streak</span>
          </div>
          <div data-testid="calendar-best-streak" className="text-xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 sm:mt-1.5">
            {streaks.longestStreak ?? 0}d
          </div>
        </div>

        <div className="p-3 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <CalendarIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Active Days</span>
          </div>
          <div data-testid="calendar-active-days" className="text-xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 sm:mt-1.5">
            {streaks.totalActiveDays ?? 0}
          </div>
        </div>

        <div className="p-3 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <Activity className="w-4 h-4 text-[var(--info)] shrink-0" />
            <span>Logged Events</span>
          </div>
          <div data-testid="calendar-total-events" className="text-xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 sm:mt-1.5">
            {calendarData?.totalEvents ?? 0}
          </div>
        </div>
      </div>

      {/* Module Filter Pills — single horizontal scrollable row on phones */}
      <div
        data-testid="calendar-filter-strip"
        className="flex flex-nowrap overflow-x-auto no-scrollbar md:flex-wrap md:overflow-visible items-center gap-2 -mx-4 px-4 md:mx-0 md:px-0 pb-1 md:pb-0"
      >
        <button
          type="button"
          data-testid="calendar-filter-all"
          onClick={() => setModuleFilter('all')}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold shrink-0 whitespace-nowrap transition-colors ${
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
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 shrink-0 whitespace-nowrap transition-colors ${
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
        <div
          data-testid="calendar-canvas"
          onTouchStart={handleCanvasTouchStart}
          onTouchEnd={handleCanvasTouchEnd}
          className="lg:col-span-2 p-4 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
        >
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

        {/* Day Detail Drawer (desktop sidebar) */}
        <div
          data-testid="calendar-day-drawer"
          className="hidden lg:block p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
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
          </div>

          <CalendarDayDetailContent
            selectedDate={selectedDate}
            selectedDayData={selectedDayData}
            selectedDayExtra={selectedDayExtra}
            occurrencesByDate={occurrencesByDate}
            observancesByDate={observancesByDate}
            trackEventsByDate={trackEventsByDate}
            spendingByDate={spendingByDate}
            conquestEnabled={conquestEnabled}
            treasuryEnabled={treasuryEnabled}
            libraryEnabled={libraryEnabled}
            showSpendingLayer={showSpendingLayer}
            onToggleSpendingLayer={() => setShowSpendingLayer((v) => !v)}
            onOpenNewEventModal={handleOpenNewEventModal}
            onEditEvent={(ev) => {
              setEditingEvent(ev);
              setShowEventModal(true);
            }}
            onRequestDeleteEvent={handleRequestDeleteEvent}
            formatDuration={formatDuration}
            moduleMeta={MODULE_META}
          />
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
        onDeleteEvent={handleRequestDeleteEvent}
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

      {/* Mobile Day Detail Bottom Sheet */}
      <BottomSheet
        open={mobileDaySheetOpen}
        onClose={() => setMobileDaySheetOpen(false)}
        title={`Selected Local Date · ${selectedDate}`}
        subtitle={`${selectedDayData.count || 0} logged event${(selectedDayData.count || 0) === 1 ? '' : 's'} · ${formatDuration(selectedDayData.totalDurationSec)}`}
        testId="calendar-day-sheet"
      >
        <div data-testid="calendar-day-drawer-mobile">
          <CalendarDayDetailContent
            selectedDate={selectedDate}
            selectedDayData={selectedDayData}
            selectedDayExtra={selectedDayExtra}
            occurrencesByDate={occurrencesByDate}
            observancesByDate={observancesByDate}
            trackEventsByDate={trackEventsByDate}
            spendingByDate={spendingByDate}
            conquestEnabled={conquestEnabled}
            treasuryEnabled={treasuryEnabled}
            libraryEnabled={libraryEnabled}
            showSpendingLayer={showSpendingLayer}
            onToggleSpendingLayer={() => setShowSpendingLayer((v) => !v)}
            onOpenNewEventModal={(dateStr) => {
              setMobileDaySheetOpen(false);
              handleOpenNewEventModal(dateStr);
            }}
            onEditEvent={(ev) => {
              setMobileDaySheetOpen(false);
              setEditingEvent(ev);
              setShowEventModal(true);
            }}
            onRequestDeleteEvent={handleRequestDeleteEvent}
            formatDuration={formatDuration}
            moduleMeta={MODULE_META}
          />
        </div>
      </BottomSheet>

      {/* Delete Event Confirmation Sheet */}
      <BottomSheet
        open={Boolean(pendingDeleteEvent)}
        onClose={() => {
          if (!deletingEvent) setPendingDeleteEvent(null);
        }}
        title="Remove calendar event?"
        subtitle={pendingDeleteEvent?.title || 'This event and its reminders will be removed.'}
        testId="calendar-delete-confirm-sheet"
      >
        <div className="space-y-3 pt-1">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Scheduled alerts and repeat reminders for <strong className="text-[var(--text-primary)]">{pendingDeleteEvent?.title}</strong> will stop immediately.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={deletingEvent}
              data-testid="calendar-delete-cancel-btn"
              onClick={() => setPendingDeleteEvent(null)}
              className="min-h-[48px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
            >
              Keep Event
            </button>
            <button
              type="button"
              disabled={deletingEvent}
              data-testid="calendar-delete-confirm-btn"
              onClick={handleConfirmDeleteEvent}
              className="min-h-[48px] px-4 rounded-xl bg-[var(--danger)] text-white text-xs font-semibold disabled:opacity-60"
            >
              {deletingEvent ? 'Removing...' : 'Remove Event'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};

export default CalendarPage;
