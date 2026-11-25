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
    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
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
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 p-3.5 text-xs space-y-2.5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
          <Sparkles className="w-3.5 h-3.5 text-sky-500 shrink-0" />
          <span>Study Plan · v{card.version || 1}</span>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
            isAccepted
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : isProposed
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          {isAccepted ? 'Active Plan' : isProposed ? 'Awaiting Your OK' : effectiveStatus || 'Saved'}
        </span>
      </div>

      {card.summary && (
        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{card.summary}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        {card.dailyHours ? (
          <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            Target pace: <strong className="text-slate-800 dark:text-slate-200">{card.dailyHours}h/day</strong>
          </span>
        ) : null}
        {card.scheduleConstraints ? (
          <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
            Schedule: {card.scheduleConstraints}
          </span>
        ) : null}
        {card.changeReason ? (
          <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {card.changeReason}
          </span>
        ) : null}
        {card.nextAction ? (
          <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300">
            Next step: {card.nextAction}
          </span>
        ) : null}
      </div>

      {stages.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {visibleStages.map((s, idx) => (
            <div
              key={s.stageId || idx}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 min-w-0"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                {idx + 1}. {s.title}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400">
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
              className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline pt-0.5"
            >
              {showAllStages ? (
                <>
                  <ChevronUp className="w-3 h-3" /> Show fewer stages
                </>
              ) : (
                <>
                  <ChevronDown className="w-3 h-3" /> Show all {stages.length} stages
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
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-medium transition-colors"
          >
            {isBusy ? 'Saving...' : 'Accept Plan'}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onPromptAdjust?.(`Can we adjust Plan v${card.version || 1}? Here's what I'd change: `)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Adjust
          </button>
          {onRejectPlan && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onRejectPlan?.(card.planId)}
              className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {Array.isArray(planVersions) && planVersions.length > 1 && (
        <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
          <button
            type="button"
            data-testid="cs-plan-history-toggle"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400"
          >
            {showHistory ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            Plan History ({planVersions.length} versions)
          </button>
          {showHistory && (
            <div data-testid="cs-plan-history-list" className="mt-1.5 space-y-1">
              {planVersions.map((pv) => (
                <div
                  key={pv._id || pv.version}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-white dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 text-[11px]"
                >
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    <strong>v{pv.version}</strong> · {pv.summary}
                  </span>
                  <span className="shrink-0 font-mono uppercase text-[10px] text-slate-500 dark:text-slate-400">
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
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 p-3.5 text-xs space-y-2"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100 min-w-0 flex-1">
          <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span className="truncate">{label}</span>
        </div>
        <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 capitalize">
          {card.event || effectiveTimer?.status || 'timer'}
        </span>
      </div>

      {card.event === 'stopped' ? (
        <p className="text-slate-600 dark:text-slate-300">
          Logged <strong>{card.loggedMin ?? 0} min</strong> toward your current stage.
        </p>
      ) : card.event === 'auto_ended' ? (
        <p className="text-amber-700 dark:text-amber-300">
          Auto-checked out at the 4-hour safety cap ({card.loggedMin ?? 240} min logged). Take a real break before starting your next block.
        </p>
      ) : effectiveTimer ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isCurrentActive && effectiveTimer.status === 'running' ? (
            <LiveRunningTimerReadout timer={effectiveTimer} />
          ) : (
            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {Math.ceil((effectiveTimer.remainingSec ?? 0) / 60)}m remaining
            </span>
          )}
          {isCurrentActive && onTimerAction && (
            <div className="flex items-center gap-1.5">
              {effectiveTimer.status === 'running' ? (
                <button
                  type="button"
                  onClick={() => onTimerAction('pause')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <Pause className="w-3 h-3" /> Pause
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onTimerAction('resume')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Play className="w-3 h-3" /> Resume
                </button>
              )}
              <button
                type="button"
                onClick={() => onTimerAction('stop')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white"
              >
                <Square className="w-3 h-3" /> Stop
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
    <div className="space-y-2.5 mt-2.5">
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
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 p-3.5 text-xs space-y-2"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <BookOpen className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span>{card.topicTitle || 'Lesson'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {card.wordCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {card.wordCount} words
                    </span>
                  )}
                  {card.fleschKincaidGrade > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Grade {Number(card.fleschKincaidGrade).toFixed(1)}
                    </span>
                  )}
                  {card.depth && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      {card.depth}
                    </span>
                  )}
                </div>
              </div>
              {card.summary && (
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{card.summary}</p>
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
              >
                <BookOpen className="w-3.5 h-3.5" /> Open Full Lesson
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
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 p-3.5 text-xs space-y-2"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <ClipboardCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>
                    Stage Check · {card.title}
                    {card.attemptNumber ? ` (Attempt #${card.attemptNumber})` : ''}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {isGraded ? `Score: ${card.scorePct ?? 0}%` : `Pass: ${card.passMarkPct ?? 75}%`}
                </span>
              </div>
              {isGraded ? (
                <p className="text-slate-600 dark:text-slate-300">
                  {card.passed
                    ? 'Passed cleanly — next stage unlocked.'
                    : 'Revision assigned on missed concepts before your fresh retest.'}
                </p>
              ) : (
                <p className="text-slate-600 dark:text-slate-300">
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" /> Open Stage Test
                </button>
              )}
              {!card.ready && card.blockedByRevision && onOpenRevisions && (
                <button
                  type="button"
                  data-testid="cs-card-open-revisions"
                  onClick={() => onOpenRevisions(card.stageId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Open Revision Tasks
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
              className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-xs space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>Revision Focus · {card.stageId}</span>
                </div>
                {card.taskCount ? (
                  <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
                    {card.taskCount} task(s)
                  </span>
                ) : null}
              </div>
              {Array.isArray(card.concepts) && card.concepts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {card.concepts.map((c, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-200"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
              {card.note && <p className="text-slate-600 dark:text-slate-300">{card.note}</p>}
              <div className="flex flex-wrap items-center gap-2">
                {onOpenRevisions && (
                  <button
                    type="button"
                    data-testid="cs-card-open-revisions"
                    onClick={() => onOpenRevisions(card.stageId)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium"
                  >
                    Open Revision Tasks
                  </button>
                )}
                {onSendMessage && (
                  <button
                    type="button"
                    onClick={() => onSendMessage(`Help me revise ${card.concepts?.[0] || 'this stage'} simply`)}
                    className="px-3 py-1.5 rounded-lg border border-amber-500/35 text-amber-800 dark:text-amber-200 hover:bg-amber-500/10 font-medium"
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
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 p-3.5 text-xs space-y-2"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <FolderGit2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isReady ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  />
                  <span>{card.projectTitle || 'Portfolio / Build Review'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isReady
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {card.verdictLabel || (isReady ? 'Ready for Portfolio' : 'Not Ready Yet')}
                  </span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                    {card.score ?? 0}/100
                  </span>
                </div>
              </div>
              {totalChecklist > 0 && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Checklist: {passedChecklist}/{totalChecklist} bars passed (target{' '}
                  {card.passingThreshold ?? 75}/100)
                </div>
              )}
              {card.rubricNarrative && (
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.rubricNarrative}
                </p>
              )}
              {card.whatsGood?.length > 0 && (
                <div>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">What's good:</span>
                  <ul className="list-disc pl-4 mt-0.5 text-slate-600 dark:text-slate-300 space-y-0.5">
                    {card.whatsGood.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </div>
              )}
              {card.whatsMissing?.length > 0 && (
                <div>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">Missing or broken:</span>
                  <ul className="list-disc pl-4 mt-0.5 text-slate-600 dark:text-slate-300 space-y-0.5">
                    {card.whatsMissing.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </div>
              )}
              {card.nextThreeActions?.length > 0 && (
                <div>
                  <span className="font-semibold text-sky-600 dark:text-sky-400">Next 3 fixes:</span>
                  <ol className="list-decimal pl-4 mt-0.5 text-slate-600 dark:text-slate-300 space-y-0.5">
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
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 p-3.5 text-xs space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <Compass className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span>Career Paths &amp; Realistic Earning Routes</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {card.proactiveReason && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                      Proactive Check-In
                    </span>
                  )}
                  {card.asOfDate && (
                    <span
                      data-testid="cs-paths-date"
                      className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      As of {card.asOfDate}
                    </span>
                  )}
                  <span
                    data-testid="cs-paths-provenance"
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      isLiveSearch
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {isLiveSearch ? 'Live Search' : 'General Knowledge'}
                  </span>
                </div>
              </div>

              {card.honestAiVerdict && (
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {card.honestAiVerdict}
                </p>
              )}

              {card.corePath && (
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      {card.corePath.name}
                    </div>
                    {onExplorePath && card.corePath.key && (
                      <button
                        type="button"
                        disabled={busyPathKey === card.corePath.key}
                        data-testid={`cs-path-explore-${card.corePath.key}`}
                        onClick={() => onExplorePath(card.corePath.key)}
                        className="px-2.5 py-1 rounded-md border border-sky-500/40 text-sky-700 dark:text-sky-300 hover:bg-sky-500/10 text-[11px] font-medium disabled:opacity-50"
                      >
                        {busyPathKey === card.corePath.key ? 'Pinning...' : 'Pin Focus'}
                      </button>
                    )}
                  </div>
                  {card.corePath.summary && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {card.corePath.summary}
                    </p>
                  )}
                  {card.corePath.keepSkills?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {card.corePath.keepSkills.map((sk, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[11px]"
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
                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                    Use AI as a multiplier (without skipping basics):
                  </div>
                  <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
                    {card.aiMultiplierTips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(card.whatIDoNotKnow) && card.whatIDoNotKnow.length > 0 && (
                <div
                  data-testid="cs-paths-unknowns"
                  className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-1"
                >
                  <div className="font-semibold text-amber-800 dark:text-amber-300">
                    What I don&apos;t know (check directly before betting big):
                  </div>
                  <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
                    {card.whatIDoNotKnow.map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>
              )}

              {card.adjacentPaths?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                    Adjacent paths that fit your JS base:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {card.adjacentPaths.map((p, i) => (
                      <div
                        key={p.key || i}
                        className="p-2 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {p.name}
                          </span>
                          {onExplorePath && p.key && (
                            <button
                              type="button"
                              disabled={busyPathKey === p.key}
                              data-testid={`cs-path-explore-${p.key}`}
                              onClick={() => onExplorePath(p.key)}
                              className="shrink-0 px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-[10px] font-medium"
                            >
                              {busyPathKey === p.key ? 'Saving...' : 'Explore in Plan'}
                            </button>
                          )}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-snug">
                          {p.reason}
                        </p>
                        {p.whenToExplore && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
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
                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                    Realistic earning routes (rough NGN ranges — no guarantees):
                  </div>
                  <div className="space-y-1.5">
                    {card.earningRoutes.map((r, i) => {
                      if (typeof r === 'string') {
                        return (
                          <div key={i} className="text-slate-600 dark:text-slate-300">
                            • {r}
                          </div>
                        );
                      }
                      return (
                        <div
                          key={r.key || i}
                          className="p-2 rounded-lg bg-white/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-medium text-slate-800 dark:text-slate-100">
                              {r.title}
                            </span>
                            {r.stageHint && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                  r.stageReady
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {r.stageHint}
                              </span>
                            )}
                          </div>
                          {r.ngnRangeEstimate && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              {r.ngnRangeEstimate}
                            </div>
                          )}
                          {r.realisticNote && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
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
                <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    Side-Hustle Fit Screening ({card.m8Evaluations.length} user-supplied list items · unverified):
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {card.m8Evaluations.map((h) => (
                      <span
                        key={h.id}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          h.verdict === 'Park'
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            : h.verdict === 'Learn now'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {h.title}: {h.totalScore}/100 ({h.verdict})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(card.sources) && card.sources.length > 0 && (
                <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Sources ({card.sources.length}):
                  </div>
                  <div className="space-y-0.5">
                    {card.sources.map((src, i) => (
                      <div key={i} className="truncate">
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline break-all"
                        >
                          {src.title || src.url}
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 pt-1 border-t border-slate-200/70 dark:border-slate-800">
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
              className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                isScam
                  ? 'border-rose-500/45 bg-rose-500/5'
                  : isOffTrack
                  ? 'border-amber-500/40 bg-amber-500/5'
                  : isRelevant
                  ? 'border-emerald-500/40 bg-emerald-500/5'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <ShieldAlert
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isScam
                        ? 'text-rose-500'
                        : isOffTrack
                        ? 'text-amber-500'
                        : isRelevant
                        ? 'text-emerald-500'
                        : 'text-sky-500'
                    }`}
                  />
                  <span>
                    Idea Fit Check{card.sourceLabel ? ` · ${card.sourceLabel}` : ''}
                  </span>
                </div>
                <span
                  data-testid="cs-friend-verdict-badge"
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                    isScam
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : isOffTrack
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      : isRelevant
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {String(card.verdict || '').replace(/_/g, ' ')}
                </span>
              </div>

              {card.reasoning && (
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {card.reasoning}
                </p>
              )}

              {card.redFlags?.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {card.redFlags.map((flag, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[11px] font-medium"
                    >
                      Red flag: {flag}
                    </span>
                  ))}
                </div>
              )}

              {card.unlockStageHint && (
                <div className="px-2.5 py-1.5 rounded-lg bg-sky-500/10 text-sky-800 dark:text-sky-300 text-[11px]">
                  {card.unlockStageHint}
                </div>
              )}

              {card.suggestedAction && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>Next step:</strong> {card.suggestedAction}
                </div>
              )}

              {card.disclaimer && (
                <div className="text-[10px] text-slate-500 dark:text-slate-400 italic">
                  {card.disclaimer}
                </div>
              )}

              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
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
              className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${
                nudgeStatus === 'dismissed'
                  ? 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-75'
                  : 'border-sky-500/35 bg-sky-500/5'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-semibold text-sky-800 dark:text-sky-300">
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span>{nudgeTitle}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {card.nudgeType && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      {typeLabels[card.nudgeType] || 'Check-In'}
                    </span>
                  )}
                  {nudgeStatus !== 'delivered' && (
                    <span
                      data-testid="nudge-status-pill"
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      {nudgeStatus === 'acted' ? 'Started' : nudgeStatus}
                    </span>
                  )}
                </div>
              </div>
              {nudgeBody && (
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium"
                  >
                    <BookOpen className="w-3 h-3" /> {card.ctaLabel || 'Open Revisions'}
                  </button>
                ) : (
                  onStartTimer && (
                    <button
                      type="button"
                      data-testid="nudge-cta-start-timer"
                      onClick={() => onStartTimer(card.ctaDurationMin || 25, card.nudgeId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
                    >
                      <Play className="w-3 h-3" /> {card.ctaLabel || `Start ${card.ctaDurationMin || 25}m Timer`}
                    </button>
                  )
                )}
                {card.nudgeId && onNudgeAction && !isResolved && (
                  <>
                    <button
                      type="button"
                      data-testid="nudge-snooze-1h"
                      onClick={() => onNudgeAction(card.nudgeId, 'snooze', { snoozeHours: 1 })}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Snooze 1h
                    </button>
                    <button
                      type="button"
                      data-testid="nudge-snooze-3h"
                      onClick={() => onNudgeAction(card.nudgeId, 'snooze', { snoozeHours: 3 })}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Snooze 3h
                    </button>
                    <button
                      type="button"
                      data-testid="nudge-mute-24h"
                      onClick={() => onNudgeAction(card.nudgeId, 'mute', { muteHours: 24 })}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10"
                    >
                      Mute 24h
                    </button>
                    <button
                      type="button"
                      data-testid="nudge-dismiss-btn"
                      onClick={() => onNudgeAction(card.nudgeId, 'dismiss')}
                      className="px-2 py-1.5 text-slate-500 hover:text-slate-700 dark:text-slate-400"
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
            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300"
          >
            <CheckCircle2 className="w-3.5 h-3.5 inline mr-1.5 text-emerald-500" />
            {card.summary || card.title || card.type}
          </div>
        );
      })}
    </div>
  );
}
