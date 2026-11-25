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
      className="rounded-2xl border border-sky-500/35 bg-white dark:bg-[#0c1220] p-4 shadow-sm space-y-3 text-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-sky-500 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Set Your Daily Pace in 20 Seconds
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              Tell your mentor how much time you actually have so your JavaScript stages match your real life. Beginners start right at <strong>Stage 1: JS Variables</strong>.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Skip onboarding setup"
          className="px-2 py-1 rounded-lg text-[11px] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 inline-flex items-center gap-1 shrink-0"
        >
          <X className="w-3.5 h-3.5" /> Skip
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {/* Daily Hours */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
            <Clock className="w-3.5 h-3.5 text-sky-500" />
            <span>Realistic coding time per day</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HOUR_OPTIONS.map((hrs) => (
              <button
                key={hrs}
                type="button"
                data-testid={`onb-hours-${hrs}`}
                onClick={() => setDailyHours(hrs)}
                className={`px-3 py-1.5 rounded-lg border font-mono text-xs min-h-[34px] transition-colors ${
                  dailyHours === hrs
                    ? 'border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                {hrs}h/day
              </button>
            ))}
          </div>
        </div>

        {/* Schedule pattern + Goal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Calendar className="w-3.5 h-3.5 text-emerald-500" />
              <span>Weekly schedule</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SCHEDULE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  data-testid={`onb-schedule-${preset.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  onClick={() => setSchedulePreset(preset)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] min-h-[34px] transition-colors ${
                    schedulePreset === preset
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Target className="w-3.5 h-3.5 text-violet-500" />
              <span>Main goal right now</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_PRESETS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] min-h-[34px] transition-colors ${
                    goal === g
                      ? 'border-violet-500 bg-violet-500/15 text-violet-800 dark:text-violet-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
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
          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            data-testid="cs-onboarding-diagnostic-btn"
            onClick={onOpenDiagnostic}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-400 text-xs min-h-[38px]"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span>Optional Placement Check (Already know some JS?)</span>
          </button>

          <button
            type="submit"
            disabled={submitting}
            data-testid="cs-onboarding-submit"
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold text-xs min-h-[38px]"
          >
            {submitting ? 'Building Plan...' : 'Build My Starter Plan'}
          </button>
        </div>
      </form>
    </section>
  );
}
