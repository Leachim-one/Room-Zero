import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Play,
  Pause,
  Square,
  BookOpen,
  ClipboardCheck,
  RefreshCw,
  FolderGit2,
  Compass,
  ShieldAlert,
  Bell,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { useNow } from '../../context/NowContext';
import { computeLiveRemainingSec } from '../../utils/liveClock';
import { formatMMSS } from '../../utils/csTimerAlarm';

function LiveRunningTimerReadout({ timer }) {
  const { epochMs: nowMs } = useNow(1000);
  const remSec = computeLiveRemainingSec(timer, nowMs);
  return (
    <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
      {formatMMSS(remSec)} remaining
    </span>
  );
}

function PlanCard({
  card,
  planVersions = [],
  onAcceptPlan,
  onRejectPlan,
  onPromptAdjust,
  busyId,
}) {
  const [showAllStages, setShowAllStages] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const stages = card.stagesSnapshot || [];
  const visibleStages = showAllStages ? stages : stages.slice(0, 4);
  const livePlan = Array.isArray(planVersions)
    ? planVersions.find((p) => p?._id && String(p._id) === String(card.planId))
    : null;
  const effectiveStatus = livePlan?.status || card.status;
  const isProposed = effectiveStatus === 'proposed' && (livePlan ? true : card.requiresApproval !== false);
  const isAccepted = effectiveStatus === 'accepted';
  const isBusy = busyId === card.planId;

  return (
    <div
      data-testid="cs-card-plan"
      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs sm:text-sm space-y-3 shadow-[var(--shadow-sm)]"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
          <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span className="tabular-nums">Study Plan · v{card.version || 1}</span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-[6px] text-xs font-medium ${
            isAccepted
              ? 'bg-[var(--success-soft)] text-[var(--success)]'
              : isProposed
              ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
          }`}
        >
          {isAccepted ? 'Active Plan' : isProposed ? 'Awaiting Your OK' : effectiveStatus || 'Saved'}
        </span>
      </div>

      {card.summary && (
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">{card.summary}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
        {card.dailyHours ? (
          <span className="px-2.5 py-1 rounded-[6px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] tabular-nums">
            Target pace: <strong className="text-[var(--text-primary)]">{card.dailyHours}h/day</strong>
          </span>
        ) : null}
        {card.scheduleConstraints ? (
          <span className="px-2.5 py-1 rounded-[6px] bg-[var(--success-soft)] text-[var(--success)]">
            Schedule: {card.scheduleConstraints}
          </span>
        ) : null}
        {card.changeReason ? (
          <span className="px-2.5 py-1 rounded-[6px] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
            {card.changeReason}
          </span>
        ) : null}
        {card.nextAction ? (
          <span className="px-2.5 py-1 rounded-[6px] bg-[var(--info-soft)] text-[var(--info)]">
            Next step: {card.nextAction}
          </span>
        ) : null}
      </div>

      {stages.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {visibleStages.map((s, idx) => (
            <div
              key={s.stageId || idx}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] min-w-0 text-xs"
            >
              <span className="font-medium text-[var(--text-primary)] truncate">
                {idx + 1}. {s.title}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-xs text-[var(--text-secondary)]">
                {s.plannedDays}d{s.plannedHours ? ` · ${s.plannedHours}h` : ''}
                {s.startLocalDate && s.targetEndLocalDate
                  ? ` (${s.startLocalDate.slice(5)}→${s.targetEndLocalDate.slice(5)})`
                  : ''}
              </span>
            </div>
          ))}
          {stages.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllStages((v) => !v)}
              className="inline-flex items-center gap-1 min-h-[44px] px-2 text-xs font-medium text-[var(--accent)] hover:underline"
            >
              {showAllStages ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" /> Show fewer stages
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" /> Show all {stages.length} stages
                </>
              )}
            </button>
          )}
        </div>
      )}

      {isProposed && card.planId && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isBusy}
            data-testid="cs-plan-accept-btn"
            onClick={() => onAcceptPlan?.(card.planId)}
            className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
          >
            {isBusy ? 'Saving...' : 'Accept Plan'}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onPromptAdjust?.(`Can we adjust Plan v${card.version || 1}? Here's what I'd change: `)}
            className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] text-xs font-medium transition-colors"
          >
            Adjust
          </button>
          {onRejectPlan && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onRejectPlan?.(card.planId)}
              className="min-h-[44px] px-3 py-2 rounded-[10px] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {Array.isArray(planVersions) && planVersions.length > 1 && (
        <div className="pt-1 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            data-testid="cs-plan-history-toggle"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex items-center gap-1 min-h-[44px] px-2 text-xs text-[var(--text-secondary)] hover:text-[var(--accent)]"
          >
            {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            Plan History ({planVersions.length} versions)
          </button>
          {showHistory && (
            <div data-testid="cs-plan-history-list" className="mt-1.5 space-y-1.5">
              {planVersions.map((pv) => (
                <div
                  key={pv._id || pv.version}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs"
                >
                  <span className="truncate text-[var(--text-primary)]">
                    <strong>v{pv.version}</strong> · {pv.summary}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-[var(--text-tertiary)]">
                    {pv.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TimerCard({ card, activeTimer, onTimerAction }) {
  const isCurrentActive =
    activeTimer && (!card.timer?.id || activeTimer.id === card.timer.id);
  const effectiveTimer = isCurrentActive ? activeTimer : card.timer;
  const label = effectiveTimer?.label || card.label || 'Focus Block';

  return (
    <div
      data-testid="cs-card-timer"
      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs sm:text-sm space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] min-w-0 flex-1">
          <Clock className="w-4 h-4 text-[var(--success)] shrink-0" />
          <span className="truncate">{label}</span>
        </div>
        <span className="shrink-0 px-2.5 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--success-soft)] text-[var(--success)] capitalize">
          {card.event || effectiveTimer?.status || 'timer'}
        </span>
      </div>

      {card.event === 'stopped' ? (
        <p className="text-[var(--text-secondary)]">
          Logged <strong className="text-[var(--text-primary)] tabular-nums">{card.loggedMin ?? 0} min</strong> toward your current stage.
        </p>
      ) : card.event === 'auto_ended' ? (
        <p className="text-[var(--warning)]">
          Auto-checked out at the 4-hour safety cap ({card.loggedMin ?? 240} min logged). Take a real break before starting your next block.
        </p>
      ) : effectiveTimer ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isCurrentActive && effectiveTimer.status === 'running' ? (
            <LiveRunningTimerReadout timer={effectiveTimer} />
          ) : (
            <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
              {Math.ceil((effectiveTimer.remainingSec ?? 0) / 60)}m remaining
            </span>
          )}
          {isCurrentActive && onTimerAction && (
            <div className="flex items-center gap-2">
              {effectiveTimer.status === 'running' ? (
                <button
                  type="button"
                  onClick={() => onTimerAction('pause')}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-medium transition-colors"
                >
                  <Pause className="w-3.5 h-3.5 shrink-0" /> Pause
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onTimerAction('resume')}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                >
                  <Play className="w-3.5 h-3.5 shrink-0" /> Resume
                </button>
              )}
              <button
                type="button"
                onClick={() => onTimerAction('stop')}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--danger)] text-[var(--accent-fg)] text-xs font-semibold transition-opacity hover:opacity-90"
              >
                <Square className="w-3.5 h-3.5 shrink-0" /> Stop
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default function CsInlineCards({
  cards = [],
  activeTimer = null,
  planVersions = [],
  onAcceptPlan,
  onRejectPlan,
  onPromptAdjust,
  onTimerAction,
  onOpenLesson,
  onSendMessage,
  onStartTimer,
  onNudgeAction,
  onOpenStageTest,
  onOpenRevisions,
  onExplorePath = null,
  busyPathKey = null,
  busyPlanId = null,
}) {
  if (!Array.isArray(cards) || cards.length === 0) return null;

  return (
    <div className="space-y-3 mt-3">
      {cards.map((card, idx) => {
        if (!card || !card.type) return null;
        const key = `${card.type}-${card.planId || card.nudgeId || card.topicId || idx}`;

        if (card.type === 'plan') {
          return (
            <PlanCard
              key={key}
              card={card}
              planVersions={planVersions}
              busyId={busyPlanId}
              onAcceptPlan={onAcceptPlan}
              onRejectPlan={onRejectPlan}
              onPromptAdjust={onPromptAdjust}
            />
          );
        }

        if (card.type === 'timer') {
          return (
            <TimerCard
              key={key}
              card={card}
              activeTimer={activeTimer}
              onTimerAction={onTimerAction}
            />
          );
        }

        if (card.type === 'lesson') {
          return (
            <div
              key={key}
              data-testid="cs-card-lesson"
              className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs sm:text-sm space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>{card.topicTitle || 'Lesson'}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {card.wordCount > 0 && (
                    <span className="px-2 py-0.5 rounded-[6px] text-xs bg-[var(--bg-elevated)] text-[var(--text-secondary)] tabular-nums">
                      {card.wordCount} words
                    </span>
                  )}
                  {card.fleschKincaidGrade > 0 && (
                    <span className="px-2 py-0.5 rounded-[6px] text-xs bg-[var(--success-soft)] text-[var(--success)] tabular-nums">
                      Grade {Number(card.fleschKincaidGrade).toFixed(1)}
                    </span>
                  )}
                  {card.depth && (
                    <span className="px-2 py-0.5 rounded-[6px] text-xs bg-[var(--info-soft)] text-[var(--info)]">
                      {card.depth}
                    </span>
                  )}
                </div>
              </div>
              {card.summary && (
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">{card.summary}</p>
              )}
              <button
                type="button"
                onClick={() =>
                  onOpenLesson?.({
                    topicId: card.topicId || card.topicKey,
                    topicKey: card.topicKey || card.topicId,
                    topicTitle: card.topicTitle,
                    stageId: card.stageId,
                    depthLevel: card.depth || 'standard',
                    levelId: 'l0',
                  })
                }
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
              >
                <BookOpen className="w-4 h-4 shrink-0" /> Open Full Lesson
              </button>
            </div>
          );
        }

        if (card.type === 'stage_test') {
          const isGraded = card.status === 'graded';
          return (
            <div
              key={key}
              data-testid="cs-card-stage-test"
              className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs sm:text-sm space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <ClipboardCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>
                    Stage Check · {card.title}
                    {card.attemptNumber ? ` (Attempt #${card.attemptNumber})` : ''}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-xs text-[var(--text-secondary)]">
                  {isGraded ? `Score: ${card.scorePct ?? 0}%` : `Pass: ${card.passMarkPct ?? 75}%`}
                </span>
              </div>
              {isGraded ? (
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {card.passed
                    ? 'Passed cleanly — next stage unlocked.'
                    : 'Revision assigned on missed concepts before your fresh retest.'}
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {card.questionCount
                    ? `${card.questionCount} non-repeating checks (MCQ, Predict Output, Fix Bug, Explain, Coding)`
                    : card.note || 'Open the isolated sandbox stage test when ready.'}
                </p>
              )}
              {card.ready && onOpenStageTest && (
                <button
                  type="button"
                  data-testid="cs-card-open-stage-test"
                  onClick={() => onOpenStageTest(card.stageId)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                >
                  <ClipboardCheck className="w-4 h-4 shrink-0" /> Open Stage Test
                </button>
              )}
              {!card.ready && card.blockedByRevision && onOpenRevisions && (
                <button
                  type="button"
                  data-testid="cs-card-open-revisions"
                  onClick={() => onOpenRevisions(card.stageId)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--warning)] text-[var(--accent-fg)] text-xs font-semibold transition-opacity hover:opacity-90"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" /> Open Revision Tasks
                </button>
              )}
            </div>
          );
        }

        if (card.type === 'revision') {
          return (
            <div
              key={key}
              data-testid="cs-card-revision"
              className="rounded-[12px] border border-[var(--border-default)] bg-[var(--warning-soft)] p-4 text-xs sm:text-sm space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--warning)]">
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>Revision Focus · {card.stageId}</span>
                </div>
                {card.taskCount ? (
                  <span className="font-mono tabular-nums text-xs text-[var(--warning)]">
                    {card.taskCount} task(s)
                  </span>
                ) : null}
              </div>
              {Array.isArray(card.concepts) && card.concepts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {card.concepts.map((c, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
              {card.note && <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{card.note}</p>}
              <div className="flex flex-wrap items-center gap-2">
                {onOpenRevisions && (
                  <button
                    type="button"
                    data-testid="cs-card-open-revisions"
                    onClick={() => onOpenRevisions(card.stageId)}
                    className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                  >
                    Open Revision Tasks
                  </button>
                )}
                {onSendMessage && (
                  <button
                    type="button"
                    onClick={() => onSendMessage(`Help me revise ${card.concepts?.[0] || 'this stage'} simply`)}
                    className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] text-xs font-medium transition-colors"
                  >
                    Ask Mentor Simply
                  </button>
                )}
              </div>
            </div>
          );
        }

        if (card.type === 'portfolio_review') {
          const passedChecklist = Array.isArray(card.checklist)
            ? card.checklist.filter((c) => c.passed).length
            : 0;
          const totalChecklist = Array.isArray(card.checklist) ? card.checklist.length : 0;
          const isReady = Boolean(card.isGoodYet || card.status === 'pass');

          return (
            <div
              key={key}
              data-testid="cs-card-portfolio-review"
              className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs sm:text-sm space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <FolderGit2
                    className={`w-4 h-4 shrink-0 ${
                      isReady ? 'text-[var(--success)]' : 'text-[var(--warning)]'
                    }`}
                  />
                  <span>{card.projectTitle || 'Portfolio / Build Review'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-[6px] text-xs font-semibold ${
                      isReady
                        ? 'bg-[var(--success-soft)] text-[var(--success)]'
                        : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                    }`}
                  >
                    {card.verdictLabel || (isReady ? 'Ready for Portfolio' : 'Not Ready Yet')}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                    {card.score ?? 0}/100
                  </span>
                </div>
              </div>
              {totalChecklist > 0 && (
                <div className="text-xs text-[var(--text-secondary)]">
                  Checklist: {passedChecklist}/{totalChecklist} bars passed (target{' '}
                  {card.passingThreshold ?? 75}/100)
                </div>
              )}
              {card.rubricNarrative && (
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {card.rubricNarrative}
                </p>
              )}
              {card.whatsGood?.length > 0 && (
                <div>
                  <span className="font-semibold text-[var(--success)]">What's good:</span>
                  <ul className="list-disc pl-4 mt-1 text-xs text-[var(--text-secondary)] space-y-0.5">
                    {card.whatsGood.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </div>
              )}
              {card.whatsMissing?.length > 0 && (
                <div>
                  <span className="font-semibold text-[var(--warning)]">Missing or broken:</span>
                  <ul className="list-disc pl-4 mt-1 text-xs text-[var(--text-secondary)] space-y-0.5">
                    {card.whatsMissing.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </div>
              )}
              {card.nextThreeActions?.length > 0 && (
                <div>
                  <span className="font-semibold text-[var(--info)]">Next 3 fixes:</span>
                  <ol className="list-decimal pl-4 mt-1 text-xs text-[var(--text-secondary)] space-y-0.5">
                    {card.nextThreeActions.map((item, i) => <li key={i}>{item}</li>)}
                  </ol>
                </div>
              )}
            </div>
          );
        }

        if (card.type === 'paths_and_earning') {
          const isLiveSearch = card.knowledgeSource === 'live_search';
          return (
            <div
              key={key}
              data-testid="cs-card-paths"
              className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs sm:text-sm space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Compass className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Career Paths &amp; Realistic Earning Routes</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {card.proactiveReason && (
                    <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--info-soft)] text-[var(--info)]">
                      Proactive Check-In
                    </span>
                  )}
                  {card.asOfDate && (
                    <span
                      data-testid="cs-paths-date"
                      className="px-2 py-0.5 rounded-[6px] text-xs font-mono bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    >
                      As of {card.asOfDate}
                    </span>
                  )}
                  <span
                    data-testid="cs-paths-provenance"
                    className={`px-2 py-0.5 rounded-[6px] text-xs font-medium ${
                      isLiveSearch
                        ? 'bg-[var(--success-soft)] text-[var(--success)]'
                        : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                    }`}
                  >
                    {isLiveSearch ? 'Live Search' : 'General Knowledge'}
                  </span>
                </div>
              </div>

              {card.honestAiVerdict && (
                <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                  {card.honestAiVerdict}
                </p>
              )}

              {card.corePath && (
                <div className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-semibold text-[var(--text-primary)]">
                      {card.corePath.name}
                    </div>
                    {onExplorePath && card.corePath.key && (
                      <button
                        type="button"
                        disabled={busyPathKey === card.corePath.key}
                        data-testid={`cs-path-explore-${card.corePath.key}`}
                        onClick={() => onExplorePath(card.corePath.key)}
                        className="min-h-[44px] px-3 py-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--accent)] hover:border-[var(--border-strong)] text-xs font-semibold disabled:opacity-50"
                      >
                        {busyPathKey === card.corePath.key ? 'Pinning...' : 'Pin Focus'}
                      </button>
                    )}
                  </div>
                  {card.corePath.summary && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {card.corePath.summary}
                    </p>
                  )}
                  {card.corePath.keepSkills?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {card.corePath.keepSkills.map((sk, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-[6px] bg-[var(--info-soft)] text-[var(--info)] text-xs"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {Array.isArray(card.aiMultiplierTips) && card.aiMultiplierTips.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-xs text-[var(--text-primary)]">
                    Use AI as a multiplier (without skipping basics):
                  </div>
                  <ul className="list-disc pl-4 text-xs text-[var(--text-secondary)] space-y-0.5">
                    {card.aiMultiplierTips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(card.whatIDoNotKnow) && card.whatIDoNotKnow.length > 0 && (
                <div
                  data-testid="cs-paths-unknowns"
                  className="p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--warning-soft)] space-y-1"
                >
                  <div className="font-semibold text-xs text-[var(--warning)]">
                    What I don&apos;t know (check directly before betting big):
                  </div>
                  <ul className="list-disc pl-4 text-xs text-[var(--text-secondary)] space-y-0.5">
                    {card.whatIDoNotKnow.map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>
              )}

              {card.adjacentPaths?.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-xs text-[var(--text-primary)]">
                    Adjacent paths that fit your JS base:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {card.adjacentPaths.map((p, i) => (
                      <div
                        key={p.key || i}
                        className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-xs text-[var(--text-primary)]">
                            {p.name}
                          </span>
                          {onExplorePath && p.key && (
                            <button
                              type="button"
                              disabled={busyPathKey === p.key}
                              data-testid={`cs-path-explore-${p.key}`}
                              onClick={() => onExplorePath(p.key)}
                              className="shrink-0 min-h-[44px] px-3 py-1.5 rounded-[8px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs font-semibold"
                            >
                              {busyPathKey === p.key ? 'Saving...' : 'Explore in Plan'}
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {p.reason}
                        </p>
                        {p.whenToExplore && (
                          <div className="text-xs text-[var(--text-tertiary)]">
                            Timing: {p.whenToExplore}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {card.earningRoutes?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-xs text-[var(--text-primary)]">
                    Realistic earning routes (rough NGN ranges — no guarantees):
                  </div>
                  <div className="space-y-1.5">
                    {card.earningRoutes.map((r, i) => {
                      if (typeof r === 'string') {
                        return (
                          <div key={i} className="text-xs text-[var(--text-secondary)]">
                            • {r}
                          </div>
                        );
                      }
                      return (
                        <div
                          key={r.key || i}
                          className="p-2.5 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-medium text-xs text-[var(--text-primary)]">
                              {r.title}
                            </span>
                            {r.stageHint && (
                              <span
                                className={`px-2 py-0.5 rounded-[6px] text-xs font-medium ${
                                  r.stageReady
                                    ? 'bg-[var(--success-soft)] text-[var(--success)]'
                                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {r.stageHint}
                              </span>
                            )}
                          </div>
                          {r.ngnRangeEstimate && (
                            <div className="text-xs text-[var(--text-secondary)]">
                              {r.ngnRangeEstimate}
                            </div>
                          )}
                          {r.realisticNote && (
                            <div className="text-xs text-[var(--text-tertiary)]">
                              {r.realisticNote}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {Array.isArray(card.m8Evaluations) && card.m8Evaluations.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Side-Hustle Fit Screening ({card.m8Evaluations.length} user-supplied list items · unverified):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {card.m8Evaluations.map((h) => (
                      <span
                        key={h.id}
                        className={`px-2 py-0.5 rounded-[6px] text-xs font-medium ${
                          h.verdict === 'Park'
                            ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                            : h.verdict === 'Learn now'
                            ? 'bg-[var(--success-soft)] text-[var(--success)]'
                            : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        }`}
                      >
                        {h.title}: {h.totalScore}/100 ({h.verdict})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(card.sources) && card.sources.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Sources ({card.sources.length}):
                  </div>
                  <div className="space-y-0.5">
                    {card.sources.map((src, i) => (
                      <div key={i} className="truncate">
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[var(--accent)] hover:underline break-all"
                        >
                          {src.title || src.url}
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="text-xs text-[var(--text-tertiary)] space-y-0.5 pt-2 border-t border-[var(--border-subtle)]">
                {card.knowledgeLabel && <div>{card.knowledgeLabel}</div>}
                <div>No income guarantees · Zero tolerance for scams · Not financial advice</div>
              </div>
            </div>
          );
        }

        if (card.type === 'friend_note_verdict') {
          const isScam =
            card.verdict === 'red_flag_scam' ||
            card.verdict === 'scam_drop' ||
            (card.redFlags && card.redFlags.length > 0);
          const isOffTrack = card.verdict === 'off_track';
          const isRelevant = card.verdict === 'relevant_now';
          return (
            <div
              key={key}
              data-testid="cs-card-friend-verdict"
              className={`rounded-[12px] border p-4 text-xs sm:text-sm space-y-2.5 ${
                isScam
                  ? 'border-[var(--danger-border)] bg-[var(--danger-soft)]'
                  : isOffTrack
                  ? 'border-[var(--warning-border)] bg-[var(--warning-soft)]'
                  : isRelevant
                  ? 'border-[var(--success-border)] bg-[var(--success-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <ShieldAlert
                    className={`w-4 h-4 shrink-0 ${
                      isScam
                        ? 'text-[var(--danger)]'
                        : isOffTrack
                        ? 'text-[var(--warning)]'
                        : isRelevant
                        ? 'text-[var(--success)]'
                        : 'text-[var(--accent)]'
                    }`}
                  />
                  <span>
                    Idea Fit Check{card.sourceLabel ? ` · ${card.sourceLabel}` : ''}
                  </span>
                </div>
                <span
                  data-testid="cs-friend-verdict-badge"
                  className={`px-2.5 py-0.5 rounded-[6px] text-xs font-semibold capitalize ${
                    isScam
                      ? 'bg-[var(--bg-surface)] text-[var(--danger)]'
                      : isOffTrack
                      ? 'bg-[var(--bg-surface)] text-[var(--warning)]'
                      : isRelevant
                      ? 'bg-[var(--bg-surface)] text-[var(--success)]'
                      : 'bg-[var(--info-soft)] text-[var(--info)]'
                  }`}
                >
                  {String(card.verdict || '').replace(/_/g, ' ')}
                </span>
              </div>

              {card.reasoning && (
                <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                  {card.reasoning}
                </p>
              )}

              {card.redFlags?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {card.redFlags.map((flag, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] text-[var(--danger)] text-xs font-medium"
                    >
                      Red flag: {flag}
                    </span>
                  ))}
                </div>
              )}

              {card.unlockStageHint && (
                <div className="px-3 py-2 rounded-[8px] bg-[var(--info-soft)] text-[var(--info)] text-xs">
                  {card.unlockStageHint}
                </div>
              )}

              {card.suggestedAction && (
                <div className="text-xs text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Next step:</strong> {card.suggestedAction}
                </div>
              )}

              {card.disclaimer && (
                <div className="text-xs text-[var(--text-tertiary)] italic">
                  {card.disclaimer}
                </div>
              )}

              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {card.incorporatedIntoPlan
                  ? 'Proposed in a Plan Card below — review and click Accept Plan to apply.'
                  : 'Kept out of your active study plan.'}
              </div>
            </div>
          );
        }

        if (card.type === 'nudge') {
          const nudgeTitle = card.title || 'Mentor Check-In';
          const nudgeBody = card.message || card.messageText || '';
          const nudgeStatus = card.status || 'delivered';
          const isResolved = ['acted', 'dismissed', 'snoozed'].includes(nudgeStatus);
          const typeLabels = {
            daily_plan: 'Daily Plan',
            stage_overdue: 'Stage Pace',
            revision_due: 'Revision Due',
            timer_checkin: 'Timer Check-In',
            streak_support: 'Consistency',
            custom_reminder: 'Reminder',
          };

          return (
            <div
              key={key}
              data-testid="cs-card-nudge"
              data-nudge-status={nudgeStatus}
              className={`rounded-[12px] border p-4 text-xs sm:text-sm space-y-2.5 ${
                nudgeStatus === 'dismissed'
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-inset)] opacity-75'
                  : 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                  <Bell className="w-4 h-4 shrink-0" />
                  <span>{nudgeTitle}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {card.nudgeType && (
                    <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--bg-surface)] text-[var(--accent)]">
                      {typeLabels[card.nudgeType] || 'Check-In'}
                    </span>
                  )}
                  {nudgeStatus !== 'delivered' && (
                    <span
                      data-testid="nudge-status-pill"
                      className="px-2 py-0.5 rounded-[6px] text-xs font-semibold capitalize bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    >
                      {nudgeStatus === 'acted' ? 'Started' : nudgeStatus}
                    </span>
                  )}
                </div>
              </div>
              {nudgeBody && (
                <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                  {String(nudgeBody)
                    .split(/\n\s*\nWhy you started:/)[0]
                    .split(/(\*\*[^*]+\*\*)/g)
                    .map((seg, segIdx) =>
                      seg.startsWith('**') && seg.endsWith('**') ? (
                        <strong key={segIdx}>{seg.slice(2, -2)}</strong>
                      ) : (
                        <React.Fragment key={segIdx}>{seg}</React.Fragment>
                      )
                    )}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {card.ctaAction?.type === 'open_revisions' && onOpenRevisions ? (
                  <button
                    type="button"
                    data-testid="nudge-cta-revisions"
                    onClick={() => {
                      onOpenRevisions();
                      if (card.nudgeId && onNudgeAction) {
                        onNudgeAction(card.nudgeId, 'act');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" /> {card.ctaLabel || 'Open Revisions'}
                  </button>
                ) : (
                  onStartTimer && (
                    <button
                      type="button"
                      data-testid="nudge-cta-start-timer"
                      onClick={() => onStartTimer(card.ctaDurationMin || 25, card.nudgeId)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 shrink-0" /> {card.ctaLabel || `Start ${card.ctaDurationMin || 25}m Timer`}
                    </button>
                  )
                )}
                {card.nudgeId && onNudgeAction && !isResolved && (
                  <>
                    <button
                      type="button"
                      data-testid="nudge-snooze-1h"
                      onClick={() => onNudgeAction(card.nudgeId, 'snooze', { snoozeHours: 1 })}
                      className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      Snooze 1h
                    </button>
                    <button
                      type="button"
                      data-testid="nudge-snooze-3h"
                      onClick={() => onNudgeAction(card.nudgeId, 'snooze', { snoozeHours: 3 })}
                      className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      Snooze 3h
                    </button>
                    <button
                      type="button"
                      data-testid="nudge-mute-24h"
                      onClick={() => onNudgeAction(card.nudgeId, 'mute', { muteHours: 24 })}
                      className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--warning)] hover:border-[var(--border-strong)]"
                    >
                      Mute 24h
                    </button>
                    <button
                      type="button"
                      data-testid="nudge-dismiss-btn"
                      onClick={() => onNudgeAction(card.nudgeId, 'dismiss')}
                      className="min-h-[44px] px-3 py-2 rounded-[10px] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Dismiss
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        }

        return (
          <div
            key={key}
            className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs sm:text-sm text-[var(--text-secondary)]"
          >
            <CheckCircle2 className="w-4 h-4 inline mr-1.5 text-[var(--success)]" />
            {card.summary || card.title || card.type}
          </div>
        );
      })}
    </div>
  );
}
