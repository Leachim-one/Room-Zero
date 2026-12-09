import React, { useEffect, useRef, useState } from 'react';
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
  MoreHorizontal,
} from 'lucide-react';
import { BottomSheet } from '../ui';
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

  const navScrollerRef = useRef(null);
  const btnRefs = useRef({});
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);
  const [tabsSheetOpen, setTabsSheetOpen] = useState(false);
  const visibleDestinations = DESTINATIONS.filter((dest) => !dest.featureId || isFeatureEnabled(dest.featureId));

  const updateFades = () => {
    const el = navScrollerRef.current;
    if (!el) return;
    setFadeLeft(el.scrollLeft > 4);
    setFadeRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateFades();
    const el = navScrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(updateFades);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeView]);

  useEffect(() => {
    const activeBtn = btnRefs.current[activeView];
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeView]);

  return (
    <header className="space-y-3" data-testid="cs-shell-header">
      {/* Row 1: Scrollable edge-faded CS tabs + Preferences & Clock */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="relative flex items-center w-full sm:flex-1 sm:w-auto min-w-0 gap-1">
          <div className="relative flex-1 min-w-0">
            <nav
              ref={navScrollerRef}
              onScroll={updateFades}
              aria-label="CS Track views"
              className="rz-tabs-scroller flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-0.5"
            >
              {visibleDestinations.map((dest) => {
                const Icon = dest.icon;
                const active = activeView === dest.id;
                return (
                  <button
                    key={dest.id}
                    ref={(node) => {
                      btnRefs.current[dest.id] = node;
                    }}
                    type="button"
                    data-testid={`cs-nav-${dest.id}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onSelectView?.(dest.id)}
                    className={`relative inline-flex items-center gap-1.5 min-h-[48px] min-w-[48px] px-3.5 py-2 -mb-px border-b-2 text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'border-[var(--accent)] text-[var(--text-primary)] font-semibold'
                        : 'border-transparent text-[var(--text-muted)] font-medium hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon
                      className="w-4 h-4 shrink-0"
                      strokeWidth={1.75}
                      style={{ color: active ? 'var(--accent-text)' : 'currentColor' }}
                    />
                    <span>{dest.label}</span>
                    {dest.id === 'mentor' && unreadNudgeCount > 0 && (
                      <span
                        data-testid="cs-unread-badge"
                        className="ml-0.5 min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold bg-[var(--accent)] text-[var(--accent-ink)] tabular-nums inline-flex items-center justify-center"
                      >
                        {unreadNudgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {fadeLeft && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 bottom-0.5 w-6"
                style={{ background: 'linear-gradient(to right, var(--bg-canvas), transparent)' }}
              />
            )}
            {fadeRight && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 bottom-0.5 w-6"
                style={{ background: 'linear-gradient(to left, var(--bg-canvas), transparent)' }}
              />
            )}
          </div>

          {visibleDestinations.length > 3 && (
            <button
              type="button"
              data-testid="cs-tabs-overflow-btn"
              onClick={() => setTabsSheetOpen(true)}
              aria-label="All CS Track sections"
              className="md:hidden shrink-0 inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>

        <BottomSheet
          isOpen={tabsSheetOpen}
          onClose={() => setTabsSheetOpen(false)}
          title="CS Track Sections"
          subtitle="Jump cleanly to any module view"
        >
          <div className="space-y-1.5 pb-2">
            {visibleDestinations.map((dest) => {
              const Icon = dest.icon;
              const active = activeView === dest.id;
              return (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => {
                    onSelectView?.(dest.id);
                    setTabsSheetOpen(false);
                  }}
                  className={`w-full min-h-[48px] px-4 py-2.5 rounded-[12px] border flex items-center justify-between text-sm font-medium transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-primary)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{dest.label}</span>
                  </span>
                  {active && <span className="text-xs font-semibold">Active</span>}
                </button>
              );
            })}
          </div>
        </BottomSheet>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          {unreadNudgeCount > 0 && onMarkAllNudgesRead && (
            <button
              type="button"
              data-testid="cs-mark-all-read"
              onClick={onMarkAllNudgesRead}
              className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              Mark read
            </button>
          )}
          {(nowMs || now?.localTime12h) && (
            <span
              data-testid="cs-authoritative-clock"
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] font-mono tabular-nums whitespace-nowrap"
              title={
                nowMs
                  ? formatAuthoritativeFull(nowMs, { timezone: timezone || now?.timezone || DEFAULT_TIMEZONE })
                  : now?.formattedFull || now?.timezone
              }
            >
              <Clock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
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
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors text-sm font-medium cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="hidden sm:inline">Preferences</span>
          </button>
        </div>
      </div>

      {/* Row 2: Calm Telemetry Strip — non-truncated wrapping title & Next step */}
      <div
        data-testid="cs-today-strip"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 flex flex-col gap-3"
      >
        <div className="space-y-1.5 min-w-0">
          {/* Metadata pills (>= 12px sentence case, calm tints) */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] text-xs font-semibold tabular-nums">
              Stage {stageOrder}
            </span>
            <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
              Day {daysElapsed} of {plannedDays}
            </span>
            {currentStage?.status === 'ready_for_test' && (
              <span
                data-testid="cs-strip-ready-for-test"
                className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--success-tint)] border border-[var(--success-border)] text-[var(--success-text)]"
              >
                Ready for test
              </span>
            )}
            {currentStage?.status === 'testing' && (
              <span
                data-testid="cs-strip-testing"
                className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--info-tint)] border border-[var(--info-border)] text-[var(--info-text)]"
              >
                Testing
              </span>
            )}
            {currentStage?.status === 'revision' && (
              <span
                data-testid="cs-strip-revision-needed"
                className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--warning-tint)] border border-[var(--warning-border)] text-[var(--warning-text)]"
              >
                Revision needed
              </span>
            )}
            {isOverdue && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--warning-tint)] border border-[var(--warning-border)] text-[var(--warning-text)] tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>Overdue +{daysOverdue}d</span>
              </span>
            )}
          </div>

          {/* Full wrapping Stage Title (O8 fix — never clipped) */}
          <div className="text-base sm:text-lg font-display font-bold text-[var(--text-primary)] leading-snug break-words">
            {stageTitle}
          </div>
        </div>

        {/* Live Timer + Full-wrapping Next Action */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-wrap">
          {activeTimer ? (
            <div
              data-testid="cs-strip-active-timer"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border border-[var(--success-border)] bg-[var(--success-tint)] text-sm flex-wrap"
            >
              <Clock className="w-4 h-4 text-[var(--success)] shrink-0" strokeWidth={1.75} />
              <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
                {formatMMSS(displayRemainingSec)}
              </span>
              {activeTimer.label && (
                <span className="text-xs text-[var(--text-secondary)] break-words">
                  {activeTimer.label}
                </span>
              )}
              <div className="inline-flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  disabled={timerBusy}
                  onClick={onPauseOrResumeTimer}
                  aria-label={activeTimer.status === 'running' ? 'Pause timer' : 'Resume timer'}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  {activeTimer.status === 'running' ? (
                    <Pause className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <Play className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
                <button
                  type="button"
                  disabled={timerBusy}
                  onClick={onStopTimer}
                  aria-label="Stop timer"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] bg-[var(--danger)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                >
                  <Square className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={timerBusy}
              data-testid="cs-strip-start-timer"
              onClick={() => onStartTimer?.(25)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-ink)] text-sm font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Start 25m Timer</span>
            </button>
          )}

          {nextActionLabel && (
            <button
              type="button"
              data-testid="cs-strip-next-action"
              onClick={onTriggerNextAction}
              className="min-h-[44px] inline-flex items-center justify-between gap-2 px-3.5 py-2 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-sm text-[var(--text-primary)] text-left max-w-full transition-colors cursor-pointer"
            >
              <span className="leading-snug break-words">
                <strong className="font-semibold">Next:</strong> {nextActionLabel}
              </span>
              <ArrowRight className="w-4 h-4 text-[var(--accent-text)] shrink-0" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
