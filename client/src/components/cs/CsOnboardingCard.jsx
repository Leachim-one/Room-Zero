import React, { useState } from 'react';
import { Sparkles, Clock, Calendar, Target, HelpCircle, X } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const HOUR_OPTIONS = [1, 2, 2.5, 3, 4];
const SCHEDULE_PRESETS = [
  'Weekdays free',
  'Internship / Work weekdays',
  'Evenings & weekends',
];
const GOAL_PRESETS = [
  'Full-Stack Job',
  'Freelance / Earn Online',
  'Build My Own Apps',
];

export default function CsOnboardingCard({
  isVisible = false,
  onCompleted,
  onOpenDiagnostic,
  onDismiss,
}) {
  const toast = useToast();
  const [dailyHours, setDailyHours] = useState(2.5);
  const [schedulePreset, setSchedulePreset] = useState('Weekdays free');
  const [customNote, setCustomNote] = useState('');
  const [goal, setGoal] = useState('Full-Stack Job');
  const [submitting, setSubmitting] = useState(false);

  if (!isVisible) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const scheduleConstraints = customNote.trim()
        ? `${schedulePreset} (${customNote.trim()})`
        : schedulePreset;
      const res = await api.post('/cs-mentor/onboarding/conversational', {
        dailyAvailableHours: dailyHours,
        scheduleConstraints,
        goals: goal,
      });
      toast.success('Personalized starter plan ready below — review and accept when ready!');
      onCompleted?.(res.data?.data);
    } catch (err) {
      toast.error(err.message || 'Could not build starter plan');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      data-testid="cs-onboarding-card"
      className="rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4 text-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--accent)] mt-1 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Set Your Daily Pace in 20 Seconds
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
              Tell your mentor how much time you actually have so your JavaScript stages match your real life. Beginners start right at <strong className="text-[var(--text-primary)]">Stage 1: JS Variables</strong>.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Skip onboarding setup"
          className="min-h-[44px] px-3 py-2 rounded-[10px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <X className="w-4 h-4" /> Skip
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Daily Hours */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Realistic coding time per day</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {HOUR_OPTIONS.map((hrs) => (
              <button
                key={hrs}
                type="button"
                data-testid={`onb-hours-${hrs}`}
                onClick={() => setDailyHours(hrs)}
                className={`px-3.5 py-2 rounded-[10px] border font-mono tabular-nums text-xs min-h-[44px] transition-colors ${
                  dailyHours === hrs
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {hrs}h/day
              </button>
            ))}
          </div>
        </div>

        {/* Schedule pattern + Goal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Calendar className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Weekly schedule</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {SCHEDULE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  data-testid={`onb-schedule-${preset.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  onClick={() => setSchedulePreset(preset)}
                  className={`px-3 py-2 rounded-[10px] border text-xs min-h-[44px] transition-colors ${
                    schedulePreset === preset
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Target className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Main goal right now</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {GOAL_PRESETS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  className={`px-3 py-2 rounded-[10px] border text-xs min-h-[44px] transition-colors ${
                    goal === g
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        </div>

        <input
          type="text"
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
          placeholder="Optional note (e.g. classes Tue/Thu mornings, NEPA power drops afternoons)"
          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            data-testid="cs-onboarding-diagnostic-btn"
            onClick={onOpenDiagnostic}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] text-xs font-medium min-h-[44px] transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Optional Placement Check (Already know some JS?)</span>
          </button>

          <button
            type="submit"
            disabled={submitting}
            data-testid="cs-onboarding-submit"
            className="px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] font-semibold text-sm min-h-[44px] transition-colors"
          >
            {submitting ? 'Building Plan...' : 'Build My Starter Plan'}
          </button>
        </div>
      </form>
    </section>
  );
}
