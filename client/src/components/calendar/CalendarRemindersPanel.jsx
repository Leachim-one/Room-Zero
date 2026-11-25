import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  Edit3,
  Globe,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';

const CATEGORY_META = {
  document_expiry: {
    label: 'Document Expiry',
    badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  },
  birthday: {
    label: 'Birthday',
    badge: 'bg-pink-500/15 text-pink-600 dark:text-pink-300 border-pink-500/30',
  },
  catholic: {
    label: 'Catholic',
    badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  },
  muslim: {
    label: 'Muslim Festival',
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  },
  milestone: {
    label: 'Milestone',
    badge: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  },
  appointment: {
    label: 'Appointment',
    badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  },
  custom: {
    label: 'Custom',
    badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  },
};

const QUICK_TEMPLATES = [
  {
    key: 'document_expiry',
    label: 'Document Expiry (Passport/ID)',
    category: 'document_expiry',
    recurrence: { freq: 'none', interval: 1 },
    reminders: [
      { unit: 'months', value: 6, channel: 'both', ringMode: false },
      { unit: 'months', value: 1, channel: 'both', ringMode: false },
      { unit: 'weeks', value: 1, channel: 'both', ringMode: false },
      { unit: 'days', value: 1, channel: 'both', ringMode: true },
    ],
  },
  {
    key: 'birthday',
    label: "Friend's Birthday",
    category: 'birthday',
    recurrence: { freq: 'yearly', interval: 1 },
    reminders: [
      { unit: 'weeks', value: 1, channel: 'both', ringMode: false },
      { unit: 'days', value: 1, channel: 'both', ringMode: false },
    ],
  },
  {
    key: 'catholic',
    label: 'Catholic Feast / Parish Event',
    category: 'catholic',
    recurrence: { freq: 'yearly', interval: 1 },
    reminders: [{ unit: 'days', value: 1, channel: 'both', ringMode: false }],
  },
  {
    key: 'custom',
    label: 'Custom Event',
    category: 'custom',
    recurrence: { freq: 'none', interval: 1 },
    reminders: [{ unit: 'days', value: 1, channel: 'both', ringMode: false }],
  },
];

function formatRuleSummary(r) {
  const n = Number(r?.value ?? 1);
  if (n === 0) return 'At event time';
  const unitLabel = {
    minutes: 'min',
    hours: 'hr',
    days: 'day',
    weeks: 'wk',
    months: 'mo',
  }[r?.unit] || 'day';
  return `${n} ${unitLabel}${n === 1 ? '' : 's'} before`;
}

export function CalendarEventModal({
  open,
  initialEvent,
  defaultDate,
  onClose,
  onSave,
  saving,
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('custom');
  const [date, setDate] = useState(defaultDate || '');
  const [time, setTime] = useState('09:00');
  const [allDay, setAllDay] = useState(true);
  const [recurrenceFreq, setRecurrenceFreq] = useState('none');
  const [templateKey, setTemplateKey] = useState('custom');
  const [reminders, setReminders] = useState([
    { unit: 'days', value: 1, channel: 'both', ringMode: false },
  ]);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!open) return;
    setLocalError('');
    if (initialEvent) {
      setTitle(initialEvent.title || '');
      setDescription(initialEvent.description || '');
      setCategory(initialEvent.category || 'custom');
      setDate(initialEvent.date || defaultDate || '');
      setTime(initialEvent.time || '09:00');
      setAllDay(initialEvent.allDay !== false);
      setRecurrenceFreq(initialEvent.recurrence?.freq || 'none');
      setTemplateKey(initialEvent.templateKey || 'custom');
      setReminders(
        Array.isArray(initialEvent.reminders) && initialEvent.reminders.length > 0
          ? initialEvent.reminders.map((r) => ({ ...r }))
          : [{ unit: 'days', value: 1, channel: 'both', ringMode: false }]
      );
    } else {
      setTitle('');
      setDescription('');
      setCategory('custom');
      setDate(defaultDate || '');
      setTime('09:00');
      setAllDay(true);
      setRecurrenceFreq('none');
      setTemplateKey('custom');
      setReminders([{ unit: 'days', value: 1, channel: 'both', ringMode: false }]);
    }
  }, [open, initialEvent, defaultDate]);

  if (!open) return null;

  const applyTemplate = (tmpl) => {
    setTemplateKey(tmpl.key);
    setCategory(tmpl.category);
    setRecurrenceFreq(tmpl.recurrence.freq);
    setReminders(tmpl.reminders.map((r) => ({ ...r })));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setLocalError('Please enter an event title.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setLocalError('Please select a valid date.');
      return;
    }
    setLocalError('');
    await onSave({
      id: initialEvent?.id || initialEvent?._id || null,
      title: title.trim(),
      description: description.trim(),
      category,
      date,
      time: allDay ? '09:00' : time || '09:00',
      allDay,
      recurrence: { freq: recurrenceFreq, interval: 1 },
      reminders,
      templateKey,
    });
  };

  return (
    <div
      data-testid="calendar-event-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-5 sm:p-6 space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <CalendarPlus className="w-5 h-5 text-sky-500" />
            <h3 className="font-mono text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              {initialEvent ? 'Edit Calendar Event' : 'Add Calendar Event & Reminders'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close event modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Templates */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase font-bold text-slate-500">
            Quick Templates
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                data-testid={`calendar-template-${t.key}`}
                onClick={() => applyTemplate(t)}
                className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] font-bold transition-colors ${
                  templateKey === t.key
                    ? 'bg-sky-600 text-white border-sky-500'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-500/50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-slate-500 mb-1">
              Title
            </label>
            <input
              type="text"
              data-testid="calendar-event-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Nigerian Passport Renewal or Chinedu's Birthday"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase text-slate-500 mb-1">
                Date
              </label>
              <input
                type="date"
                data-testid="calendar-event-date-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] font-bold uppercase text-slate-500 mb-1">
                Category
              </label>
              <select
                data-testid="calendar-event-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
              >
                <option value="custom">Custom</option>
                <option value="document_expiry">Document Expiry</option>
                <option value="birthday">Birthday</option>
                <option value="catholic">Catholic</option>
                <option value="muslim">Muslim</option>
                <option value="milestone">Milestone</option>
                <option value="appointment">Appointment</option>
              </select>
            </div>

            <div>
              <label className="block font-mono text-[10px] font-bold uppercase text-slate-500 mb-1">
                Recurrence
              </label>
              <select
                data-testid="calendar-event-recurrence-select"
                value={recurrenceFreq}
                onChange={(e) => setRecurrenceFreq(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
              >
                <option value="none">One-time</option>
                <option value="yearly">Yearly</option>
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-sky-600"
              />
              <span>All-day (notifies around 09:00)</span>
            </label>
            {!allDay && (
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
              />
            )}
          </div>

          {/* Multi-Lead Reminders Builder */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold uppercase text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-sky-500" />
                Notifications &amp; Lead Times (Default: 1 day before)
              </span>
              {reminders.length < 8 && (
                <button
                  type="button"
                  data-testid="calendar-add-reminder-row-btn"
                  onClick={() =>
                    setReminders((prev) => [
                      ...prev,
                      { unit: 'hours', value: 2, channel: 'both', ringMode: false },
                    ])
                  }
                  className="px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 font-mono text-[10px] font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Offset
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {reminders.map((rem, idx) => (
                <div
                  key={idx}
                  data-testid={`calendar-reminder-row-${idx}`}
                  className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                >
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={rem.value}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(365, Number(e.target.value) || 0));
                      setReminders((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, value: val } : item))
                      );
                    }}
                    className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  />
                  <select
                    value={rem.unit}
                    onChange={(e) => {
                      const unit = e.target.value;
                      setReminders((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, unit } : item))
                      );
                    }}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  >
                    <option value="months">month(s) before</option>
                    <option value="weeks">week(s) before</option>
                    <option value="days">day(s) before</option>
                    <option value="hours">hour(s) before</option>
                    <option value="minutes">minute(s) before</option>
                  </select>
                  <select
                    value={rem.channel}
                    onChange={(e) => {
                      const ch = e.target.value;
                      setReminders((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, channel: ch } : item))
                      );
                    }}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                  >
                    <option value="both">Telegram + App</option>
                    <option value="telegram">Telegram Only</option>
                    <option value="in_app">In-App Only</option>
                  </select>
                  <label className="inline-flex items-center gap-1 px-1.5 py-1 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 font-mono text-[10px] font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rem.ringMode)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setReminders((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, ringMode: checked } : item))
                        );
                      }}
                    />
                    <BellRing className="w-3 h-3" /> Ring
                  </label>
                  {reminders.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setReminders((prev) => prev.filter((_, i) => i !== idx))}
                      className="ml-auto p-1 text-slate-400 hover:text-rose-500"
                      aria-label="Remove reminder"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase text-slate-500 mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Location, reference number, gift idea..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white resize-none"
            />
          </div>

          {localError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 font-mono text-xs">
              {localError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-mono font-bold text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="calendar-event-save-btn"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-mono font-bold disabled:opacity-50"
            >
              {saving ? 'Saving...' : initialEvent ? 'Update Event' : 'Save Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CalendarObservancesModal({
  open,
  subscription,
  onClose,
  onSave,
  saving,
}) {
  const [form, setForm] = useState({
    cbcnHolyDays: true,
    catholicMajorFeasts: true,
    muslimFestivals: true,
    nigerianPublicHolidays: false,
    showInCalendarGrid: true,
    notifyOnSubscribed: true,
    defaultLeadDays: 1,
  });

  useEffect(() => {
    if (!open || !subscription) return;
    setForm({
      cbcnHolyDays: subscription.cbcnHolyDays !== false,
      catholicMajorFeasts: subscription.catholicMajorFeasts !== false,
      muslimFestivals: subscription.muslimFestivals !== false,
      nigerianPublicHolidays: Boolean(subscription.nigerianPublicHolidays),
      showInCalendarGrid: subscription.showInCalendarGrid !== false,
      notifyOnSubscribed: subscription.notifyOnSubscribed !== false,
      defaultLeadDays: Number(subscription.defaultLeadDays ?? 1),
    });
  }, [open, subscription]);

  if (!open) return null;

  const toggle = (key) => setForm((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div
      data-testid="calendar-observances-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-5 sm:p-6 space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-amber-500" />
            <h3 className="font-mono text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Catholic &amp; Muslim Observances
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs">
          {[
            {
              key: 'cbcnHolyDays',
              title: 'CBCN 4 Holy Days of Obligation (Nigeria)',
              desc: 'Ascension Thursday, Assumption (Aug 15), All Saints (Nov 1), Christmas (Dec 25).',
            },
            {
              key: 'catholicMajorFeasts',
              title: 'Major Catholic Feasts & Liturgical Days',
              desc: 'Ash Wednesday, Palm Sunday, Good Friday, Easter Sunday, Pentecost, Corpus Christi, Immaculate Conception.',
            },
            {
              key: 'muslimFestivals',
              title: 'Major Muslim Festivals (For Wishing Friends)',
              desc: 'Ramadan start, Eid al-Fitr, Arafah, Eid al-Adha, Mawlid (±1 day moon-sighting note included).',
            },
            {
              key: 'nigerianPublicHolidays',
              title: 'Nigerian Federal Public Holidays',
              desc: "New Year's Day, Workers' Day, Democracy Day, Independence Day, Boxing Day.",
            },
            {
              key: 'showInCalendarGrid',
              title: 'Display Observance Indicators on Calendar Grid',
              desc: 'Show gold/green indicators on observance dates cleanly alongside activity.',
            },
            {
              key: 'notifyOnSubscribed',
              title: 'Send Telegram & In-App Observance Alerts',
              desc: 'Receive advance reminders before your subscribed observances.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 cursor-pointer"
            >
              <div>
                <div className="font-bold text-slate-800 dark:text-slate-100">{item.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                data-testid={`obs-toggle-${item.key}`}
                checked={Boolean(form[item.key])}
                onChange={() => toggle(item.key)}
                className="mt-1 rounded border-slate-300 dark:border-slate-700 text-sky-600"
              />
            </label>
          ))}

          <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
            <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
              Default Advance Notice (Observances)
            </span>
            <select
              value={form.defaultLeadDays}
              onChange={(e) => setForm((p) => ({ ...p, defaultLeadDays: Number(e.target.value) }))}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
            >
              <option value={0}>Same day</option>
              <option value={1}>1 day before (Default)</option>
              <option value={3}>3 days before</option>
              <option value={7}>1 week before</option>
            </select>
          </div>

          <div className="p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-[11px] font-mono text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Novelty/internet days (e.g., Dog Day, Cat Day) are never added or notified.
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-mono text-xs font-bold"
          >
            Close
          </button>
          <button
            type="button"
            data-testid="obs-save-btn"
            disabled={saving}
            onClick={() => onSave(form)}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-mono text-xs font-bold disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Subscriptions'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CalendarRemindersPanel({
  events = [],
  observances = [],
  dueInAppReminders = [],
  todayKey = '',
  onOpenNewEvent,
  onEditEvent,
  onToggleComplete,
  onDeleteEvent,
  onDismissReminder,
  onOpenObservances,
}) {
  const upcomingEvents = events.filter((e) => !e.completed || e.date >= todayKey).slice(0, 10);
  const upcomingObservances = observances.filter((o) => o.date >= todayKey).slice(0, 10);

  return (
    <div
      data-testid="calendar-upcoming-section"
      className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <Bell className="w-4 h-4 text-sky-500" />
            <span>Scheduled Events, Reminders &amp; Observances</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track passport expiries, birthdays, and Catholic &amp; Muslim dates with Telegram multi-lead alerts (default 1 day before).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenObservances}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-xs font-bold"
          >
            Observances
          </button>
          <button
            type="button"
            onClick={() => onOpenNewEvent(todayKey)}
            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-mono text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Add Event
          </button>
        </div>
      </div>

      {/* Due In-App Reminders */}
      {dueInAppReminders.length > 0 && (
        <div className="p-3.5 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-2">
          <div className="font-mono text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
            Active Reminders ({dueInAppReminders.length})
          </div>
          <div className="space-y-1.5">
            {dueInAppReminders.slice(0, 5).map((r) => (
              <div
                key={r._id || r.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-amber-500/20 text-xs font-mono"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">{r.title}</span>
                  <span className="text-slate-500 dark:text-slate-400 ml-2">
                    ({r.leadLabel} • {r.eventDate})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissReminder(r._id || r.id)}
                  className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-[10px] font-bold"
                >
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Personal Events */}
        <div className="space-y-2.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Personal Events &amp; Expiries ({upcomingEvents.length})
          </div>
          {upcomingEvents.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-500">
              No personal events yet. Add a passport expiry, birthday, or appointment above.
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingEvents.map((ev) => {
                const cat = CATEGORY_META[ev.category] || CATEGORY_META.custom;
                const remText = (ev.reminders || []).map(formatRuleSummary).join(', ');
                return (
                  <div
                    key={ev.id || ev._id}
                    data-testid={`calendar-event-item-${ev.id || ev._id}`}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${cat.badge}`}>
                            {cat.label}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-500">
                            {ev.date}
                          </span>
                          {ev.recurrence?.freq && ev.recurrence.freq !== 'none' && (
                            <span className="font-mono text-[10px] text-sky-500 uppercase">
                              · {ev.recurrence.freq}
                            </span>
                          )}
                        </div>
                        <div
                          className={`font-bold text-slate-900 dark:text-white mt-1 ${
                            ev.completed ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {ev.title}
                        </div>
                        {remText && (
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            Alerts: {remText}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleComplete(ev)}
                          title={ev.completed ? 'Reopen event' : 'Mark completed'}
                          className={`p-1.5 rounded-lg border ${
                            ev.completed
                              ? 'bg-emerald-600 text-white border-emerald-500'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-500'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditEvent(ev)}
                          title="Edit event"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-sky-500"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(ev.id || ev._id)}
                          title="Delete event"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Upcoming Observances */}
        <div className="space-y-2.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Upcoming Catholic &amp; Muslim Dates ({upcomingObservances.length})
          </div>
          {upcomingObservances.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-500">
              No subscribed observances in this horizon. Click Observances to customize subscriptions.
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingObservances.map((obs) => {
                const isMuslim = obs.category === 'muslim';
                return (
                  <div
                    key={obs.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${
                          obs.isObligation
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30'
                            : isMuslim
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30'
                        }`}
                      >
                        {obs.isObligation ? 'CBCN Obligation' : isMuslim ? 'Muslim Festival' : 'Catholic Feast'}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-slate-500">
                        {obs.date}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white">{obs.title}</div>
                    {obs.note && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{obs.note}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
