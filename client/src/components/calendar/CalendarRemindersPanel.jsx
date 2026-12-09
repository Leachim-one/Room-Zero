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
    badge: 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]',
  },
  birthday: {
    label: 'Birthday',
    badge: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  catholic: {
    label: 'Catholic',
    badge: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  muslim: {
    label: 'Muslim Festival',
    badge: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  milestone: {
    label: 'Milestone',
    badge: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  appointment: {
    label: 'Appointment',
    badge: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)]',
  },
  custom: {
    label: 'Custom',
    badge: 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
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
      className="fixed inset-0 z-[var(--z-modal)] flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-2xl md:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl p-5 sm:p-6 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] md:pb-6 space-y-4 md:my-auto">
        <div className="md:hidden w-10 h-1.5 rounded-full bg-[var(--border-default)] mx-auto -mt-1 mb-1" />
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarPlus className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <h3 className="text-base font-bold font-display text-[var(--text-primary)] break-words">
              {initialEvent ? 'Edit Calendar Event' : 'Add Calendar Event & Reminders'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
            aria-label="Close event modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Templates */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[var(--text-muted)]">
            Quick Templates
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                data-testid={`calendar-template-${t.key}`}
                onClick={() => applyTemplate(t)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  templateKey === t.key
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Title
            </label>
            <input
              type="text"
              data-testid="calendar-event-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Nigerian Passport Renewal or Chinedu's Birthday"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Date
              </label>
              <input
                type="date"
                data-testid="calendar-event-date-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-mono tabular-nums text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Category
              </label>
              <select
                data-testid="calendar-event-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)]"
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
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Recurrence
              </label>
              <select
                data-testid="calendar-event-recurrence-select"
                value={recurrenceFreq}
                onChange={(e) => setRecurrenceFreq(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)]"
              >
                <option value="none">One-time</option>
                <option value="yearly">Yearly</option>
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="min-h-[44px] inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--accent)]"
              />
              <span>All-day (notifies around 09:00)</span>
            </label>
            {!allDay && (
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-mono tabular-nums text-base text-[var(--text-primary)]"
              />
            )}
          </div>

          {/* Multi-Lead Reminders Builder */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-[var(--accent)]" />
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
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] text-[var(--accent)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Offset
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {reminders.map((rem, idx) => (
                <div
                  key={idx}
                  data-testid={`calendar-reminder-row-${idx}`}
                  className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
                    className="w-20 min-h-[44px] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-mono tabular-nums text-base"
                  />
                  <select
                    value={rem.unit}
                    onChange={(e) => {
                      const unit = e.target.value;
                      setReminders((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, unit } : item))
                      );
                    }}
                    className="min-h-[44px] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-base"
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
                    className="min-h-[44px] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-base"
                  >
                    <option value="both">Telegram + App</option>
                    <option value="telegram">Telegram Only</option>
                    <option value="in_app">In-App Only</option>
                  </select>
                  <label className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--warning-soft)] text-[var(--warning)] text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rem.ringMode)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setReminders((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, ringMode: checked } : item))
                        );
                      }}
                      className="w-4 h-4 accent-[var(--warning)]"
                    />
                    <BellRing className="w-3.5 h-3.5" /> Ring
                  </label>
                  {reminders.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setReminders((prev) => prev.filter((_, i) => i !== idx))}
                      className="ml-auto min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      aria-label="Remove reminder"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Location, reference number, gift idea..."
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-base resize-none"
            />
          </div>

          {localError && (
            <div className="p-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] text-xs">
              {localError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="calendar-event-save-btn"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 transition-colors"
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
      className="fixed inset-0 z-[var(--z-modal)] flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-2xl md:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl p-5 sm:p-6 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] md:pb-6 space-y-4 md:my-auto">
        <div className="md:hidden w-10 h-1.5 rounded-full bg-[var(--border-default)] mx-auto -mt-1 mb-1" />
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-5 h-5 text-[var(--warning)] shrink-0" />
            <h3 className="text-base font-bold font-display text-[var(--text-primary)] break-words">
              Catholic &amp; Muslim Observances
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close observances modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0"
          >
            <X className="w-5 h-5" />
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
              className="min-h-[44px] flex items-start justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] cursor-pointer"
            >
              <div>
                <div className="font-semibold text-[var(--text-primary)]">{item.title}</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                data-testid={`obs-toggle-${item.key}`}
                checked={Boolean(form[item.key])}
                onChange={() => toggle(item.key)}
                className="mt-1 w-4 h-4 rounded accent-[var(--accent)] shrink-0"
              />
            </label>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <span className="font-semibold text-[var(--text-primary)]">
              Default Advance Notice (Observances)
            </span>
            <select
              value={form.defaultLeadDays}
              onChange={(e) => setForm((p) => ({ ...p, defaultLeadDays: Number(e.target.value) }))}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-base"
            >
              <option value={0}>Same day</option>
              <option value={1}>1 day before (Default)</option>
              <option value={3}>3 days before</option>
              <option value={7}>1 week before</option>
            </select>
          </div>

          <div className="p-3 rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)] text-xs text-[var(--success)] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Novelty/internet days (e.g., Dog Day, Cat Day) are never added or notified.
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs font-semibold"
          >
            Close
          </button>
          <button
            type="button"
            data-testid="obs-save-btn"
            disabled={saving}
            onClick={() => onSave(form)}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold disabled:opacity-50 transition-colors"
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
      className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)] font-display">
            <Bell className="w-4 h-4 text-[var(--accent)]" />
            <span>Scheduled Events, Reminders &amp; Observances</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Track passport expiries, birthdays, and Catholic &amp; Muslim dates with Telegram multi-lead alerts (default 1 day before).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenObservances}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)]"
          >
            Observances
          </button>
          <button
            type="button"
            onClick={() => onOpenNewEvent(todayKey)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Event
          </button>
        </div>
      </div>

      {/* Due In-App Reminders */}
      {dueInAppReminders.length > 0 && (
        <div className="p-3.5 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] space-y-2">
          <div className="text-xs font-semibold text-[var(--warning)]">
            Active Reminders ({dueInAppReminders.length})
          </div>
          <div className="space-y-1.5">
            {dueInAppReminders.slice(0, 5).map((r) => (
              <div
                key={r._id || r.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--warning-border)] text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">{r.title}</span>
                  <span className="text-[var(--text-muted)] ml-2 font-mono tabular-nums">
                    ({r.leadLabel} • {r.eventDate})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissReminder(r._id || r.id)}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)]"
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
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            Personal Events &amp; Expiries ({upcomingEvents.length})
          </div>
          {upcomingEvents.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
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
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-md border text-xs font-medium ${cat.badge}`}>
                            {cat.label}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[var(--text-muted)]">
                            {ev.date}
                          </span>
                          {ev.recurrence?.freq && ev.recurrence.freq !== 'none' && (
                            <span className="text-xs text-[var(--accent)] capitalize">
                              · {ev.recurrence.freq}
                            </span>
                          )}
                        </div>
                        <div
                          className={`font-semibold text-sm text-[var(--text-primary)] mt-1 ${
                            ev.completed ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {ev.title}
                        </div>
                        {remText && (
                          <div className="text-xs text-[var(--text-muted)] mt-0.5">
                            Alerts: {remText}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleComplete(ev)}
                          title={ev.completed ? 'Reopen event' : 'Mark completed'}
                          aria-label={ev.completed ? 'Reopen event' : 'Mark completed'}
                          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors ${
                            ev.completed
                              ? 'bg-[var(--success)] text-[var(--accent-fg)] border-[var(--success)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--success)]'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditEvent(ev)}
                          title="Edit event"
                          aria-label="Edit event"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent)]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(ev)}
                          title="Delete event"
                          aria-label="Delete event"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="w-4 h-4" />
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
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            Upcoming Catholic &amp; Muslim Dates ({upcomingObservances.length})
          </div>
          {upcomingObservances.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
              No subscribed observances in this horizon. Click Observances to customize subscriptions.
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingObservances.map((obs) => {
                const isMuslim = obs.category === 'muslim';
                return (
                  <div
                    key={obs.id}
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            obs.isObligation ? 'bg-[var(--warning)]' : isMuslim ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'
                          }`}
                        />
                        {obs.isObligation ? 'CBCN Obligation' : isMuslim ? 'Muslim Festival' : 'Catholic Feast'}
                      </span>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[var(--text-muted)]">
                        {obs.date}
                      </span>
                    </div>
                    <div className="font-semibold text-sm text-[var(--text-primary)]">{obs.title}</div>
                    {obs.note && (
                      <div className="text-xs text-[var(--text-muted)]">{obs.note}</div>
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
