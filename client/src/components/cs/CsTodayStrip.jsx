import React from 'react';
import {
  MessageSquare,
  Map,
  Hammer,
  Briefcase,
  Settings,
  Clock,
  Play,
  Pause,
  Square,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { formatMMSS } from '../../utils/csTimerAlarm';
import { useFeatureToggles } from '../../context/FeatureTogglesContext';
import {
  formatAuthoritativeClock,
  formatAuthoritativeFull,
  DEFAULT_TIMEZONE,
} from '../../utils/liveClock';

const DESTINATIONS = [
  { id: 'mentor', label: 'Mentor', icon: MessageSquare },
  { id: 'roadmap', label: 'Roadmap', icon: Map },
  { id: 'build', label: 'Build', icon: Hammer },
  { id: 'opportunities', label: 'Opportunities', icon: Briefcase, featureId: 'cs.opportunities' },
];

export default function CsTodayStrip({
  activeView = 'mentor',
  onSelectView,
  unreadNudgeCount = 0,
  onMarkAllNudgesRead,
  onOpenPreferences,
  now = null,
  nowMs = null,
  timezone = DEFAULT_TIMEZONE,
  currentStage = null,
  activeTimer = null,
  displayRemainingSec = 0,
  nextActionLabel = '',
  onStartTimer,
  onPauseOrResumeTimer,
  onStopTimer,
  onTriggerNextAction,
  timerBusy = false,
}) {
  const stageOrder = currentStage?.order ?? 1;
  const stageTitle = currentStage?.title || 'JavaScript Basics I: Variables, Types & Strings';
  const daysElapsed = currentStage?.daysElapsed ?? 1;
  const plannedDays = currentStage?.plannedDays ?? 4;
  const isOverdue = Boolean(currentStage?.overdue);
  const daysOverdue = currentStage?.daysOverdue ?? 0;

  const { isFeatureEnabled } = useFeatureToggles();

  return (
    <header className="space-y-3" data-testid="cs-shell-header">
      {/* Row 1: Clean CS destinations + Settings gear */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <nav
          aria-label="CS Track views"
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-w-full overflow-x-auto"
        >
          {DESTINATIONS.filter((dest) => !dest.featureId || isFeatureEnabled(dest.featureId)).map((dest) => {
            const Icon = dest.icon;
            const active = activeView === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                data-testid={`cs-nav-${dest.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectView?.(dest.id)}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors min-h-[40px] ${
                  active
                    ? 'bg-white dark:bg-[#0c1220] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-500' : ''}`} />
                <span>{dest.label}</span>
                {dest.id === 'mentor' && unreadNudgeCount > 0 && (
                  <span
                    data-testid="cs-unread-badge"
                    className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-sky-500 text-white leading-tight"
                  >
                    {unreadNudgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          {unreadNudgeCount > 0 && onMarkAllNudgesRead && (
            <button
              type="button"
              data-testid="cs-mark-all-read"
              onClick={onMarkAllNudgesRead}
              className="px-2 py-1 rounded-lg border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-[11px] font-medium whitespace-nowrap"
            >
              Mark read
            </button>
          )}
          {(nowMs || now?.localTime12h) && (
            <span
              data-testid="cs-authoritative-clock"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap"
              title={
                nowMs
                  ? formatAuthoritativeFull(nowMs, { timezone: timezone || now?.timezone || DEFAULT_TIMEZONE })
                  : now?.formattedFull || now?.timezone
              }
            >
              <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-500 shrink-0" />
              <span>
                {nowMs
                  ? formatAuthoritativeClock(nowMs, {
                      timezone: timezone || now?.timezone || DEFAULT_TIMEZONE,
                      includeSeconds: true,
                    })
                  : now.localTime12h}
              </span>
            </span>
          )}
          <button
            type="button"
            data-testid="cs-prefs-btn"
            aria-label="Mentor preferences"
            onClick={onOpenPreferences}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-700 dark:text-slate-200 hover:border-sky-400 transition-colors min-h-[40px] text-xs font-medium"
          >
            <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span className="hidden sm:inline">Preferences</span>
          </button>
        </div>
      </div>

      {/* Row 2: Slim Today Telemetry Strip */}
      <div
        data-testid="cs-today-strip"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] px-3.5 py-2.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 shadow-sm"
      >
        {/* Active Stage + Day X of Y */}
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300 font-mono text-[11px] font-semibold shrink-0">
            Stage {stageOrder}
          </span>
          <span className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 truncate max-w-[260px] sm:max-w-[360px]">
            {stageTitle}
          </span>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
            Day {daysElapsed} of {plannedDays}
          </span>
          {currentStage?.status === 'ready_for_test' && (
            <span
              data-testid="cs-strip-ready-for-test"
              className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0"
            >
              Ready for Test
            </span>
          )}
          {currentStage?.status === 'testing' && (
            <span
              data-testid="cs-strip-testing"
              className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 shrink-0"
            >
              Testing
            </span>
          )}
          {currentStage?.status === 'revision' && (
            <span
              data-testid="cs-strip-revision-needed"
              className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0"
            >
              Revision Needed
            </span>
          )}
          {isOverdue && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
              <AlertTriangle className="w-3 h-3" />
              Overdue +{daysOverdue}d
            </span>
          )}
        </div>

        {/* Live Timer + Single Next Action */}
        <div className="flex items-center gap-2 flex-wrap">
          {activeTimer ? (
            <div
              data-testid="cs-strip-active-timer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-xs"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {formatMMSS(displayRemainingSec)}
              </span>
              <span className="hidden sm:inline text-slate-600 dark:text-slate-300 truncate max-w-[140px]">
                {activeTimer.label}
              </span>
              <button
                type="button"
                disabled={timerBusy}
                onClick={onPauseOrResumeTimer}
                aria-label={activeTimer.status === 'running' ? 'Pause timer' : 'Resume timer'}
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
              >
                {activeTimer.status === 'running' ? (
                  <Pause className="w-3 h-3 inline" />
                ) : (
                  <Play className="w-3 h-3 inline" />
                )}
              </button>
              <button
                type="button"
                disabled={timerBusy}
                onClick={onStopTimer}
                aria-label="Stop timer"
                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium"
              >
                <Square className="w-3 h-3 inline" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={timerBusy}
              data-testid="cs-strip-start-timer"
              onClick={() => onStartTimer?.(25)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium min-h-[34px] transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start 25m Timer</span>
            </button>
          )}

          {nextActionLabel && (
            <button
              type="button"
              data-testid="cs-strip-next-action"
              onClick={onTriggerNextAction}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 hover:border-sky-400 text-xs text-slate-700 dark:text-slate-200 min-h-[34px] max-w-full transition-colors"
            >
              <span className="truncate max-w-[200px] sm:max-w-[240px]">
                Next: {nextActionLabel}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
