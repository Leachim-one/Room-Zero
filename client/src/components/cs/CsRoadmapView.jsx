import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Lock,
  BookOpen,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Clock,
  ClipboardCheck,
  History,
} from 'lucide-react';
import CsRevisionPanel from './CsRevisionPanel';
import { useNow } from '../../context/NowContext';
import {
  DEFAULT_TIMEZONE,
  computeLiveStageTiming,
  formatLocalDateKey,
} from '../../utils/liveClock';

const PHASE_GROUPS = [
  {
    id: 'beginner',
    title: 'Beginner JavaScript Foundations (Stages 1–8)',
    subtitle: 'Variables -> Operators -> Conditionals -> Loops -> Functions -> Data -> Async -> DOM',
    match: (p) => p === 'beginner',
  },
  {
    id: 'core',
    title: 'Core Full-Stack Track',
    subtitle: 'Git, Node.js, TypeScript, Express, Databases, React, Security & Deployments',
    match: (p) => p === 'core',
  },
  {
    id: 'levelup_specialize',
    title: 'Level Up & Specialize',
    subtitle: 'Deep computer science, testing, architectures, performance & systems mastery',
    match: (p) => p === 'levelup' || p === 'specialize',
  },
  {
    id: 'career_boss',
    title: 'Career & Boss Capstone',
    subtitle: 'Production portfolio polish, interviews, engineering proof & Boss stage',
    match: (p) => p === 'career' || p === 'boss',
  },
];

export default function CsRoadmapView({
  stages = [],
  curriculumData = null,
  planVersions = [],
  overrunCheckIn = null,
  revisionTasks = [],
  failedTestLogs = [],
  conceptMastery = [],
  onToggleTopic,
  togglingId = null,
  onOpenLesson,
  onAskMentorAboutStage,
  onOpenStageTest,
  onRevisionTaskCompleted,
  liveLocalDate = null,
}) {
  const { epochMs: nowMs } = useNow(60000);
  const effectiveLocalDate = liveLocalDate || formatLocalDateKey(nowMs, DEFAULT_TIMEZONE);
  const activeStage =
    stages.find((s) => ['active', 'ready_for_test', 'revision', 'testing'].includes(s.status)) ||
    stages[0] ||
    null;

  const [expandedStageId, setExpandedStageId] = useState(activeStage?.stageId || 's1_js_vars');
  const [openGroups, setOpenGroups] = useState(() => ({
    beginner: true,
    core: false,
    levelup_specialize: false,
    career_boss: false,
  }));
  const [showFullMap, setShowFullMap] = useState(false);
  const [showPlanHistory, setShowPlanHistory] = useState(false);

  useEffect(() => {
    if (!activeStage) return;
    setExpandedStageId(activeStage.stageId);
    const matchingGroup = PHASE_GROUPS.find((g) => g.match(activeStage.phase));
    if (matchingGroup) {
      setOpenGroups((prev) => ({ ...prev, [matchingGroup.id]: true }));
    }
  }, [activeStage?.stageId, activeStage?.phase]);

  const { topicById, totals } = useMemo(() => {
    const map = new Map();
    const levels = curriculumData?.levelsOverview || [];
    let totalTopics = 0;
    let doneTopics = 0;
    const completedMap = curriculumData?.completedItemMap || {};

    for (const lvl of levels) {
      for (const topic of lvl.topics || []) {
        map.set(topic.id, { ...topic, levelId: lvl.levelId, levelTitle: lvl.title });
        totalTopics += 1;
        if (completedMap[topic.id]?.completed) doneTopics += 1;
      }
    }
    return {
      topicById: map,
      totals: {
        levelsCount: levels.length,
        totalTopics,
        doneTopics,
      },
    };
  }, [curriculumData]);

  const completedMap = curriculumData?.completedItemMap || {};

  const renderStageCard = (stage) => {
    const isExpanded = expandedStageId === stage.stageId;
    const isActive = stage.status === 'active';
    const isReady = stage.status === 'ready_for_test';
    const isTesting = stage.status === 'testing';
    const isDone = stage.status === 'passed' || stage.status === 'completed';
    const isRevision = stage.status === 'revision';
    const isLocked = stage.status === 'locked' || stage.status === 'up_next';

    const statusBadge = isDone
      ? { label: 'Passed', cls: 'bg-[var(--success-soft)] text-[var(--success)]' }
      : isReady
      ? { label: 'Ready for Test', cls: 'bg-[var(--success-soft)] text-[var(--success)]' }
      : isTesting
      ? { label: 'Testing', cls: 'bg-[var(--info-soft)] text-[var(--info)]' }
      : isRevision
      ? { label: 'Revision Needed', cls: 'bg-[var(--warning-soft)] text-[var(--warning)]' }
      : isActive
      ? { label: 'Active Stage', cls: 'bg-[var(--accent-soft)] text-[var(--accent)]' }
      : { label: 'Up Next', cls: 'bg-[var(--bg-elevated)] text-[var(--text-tertiary)]' };

    const topics = (stage.topicIds || []).map((tid) => topicById.get(tid)).filter(Boolean);
    const liveTiming = computeLiveStageTiming(stage, effectiveLocalDate);

    return (
      <div
        key={stage.stageId}
        data-testid={`roadmap-stage-${stage.stageId}`}
        data-stage-status={stage.status}
        className={`rounded-[14px] border transition-colors bg-[var(--bg-surface)] overflow-hidden shadow-[var(--shadow-sm)] ${
          isActive || isReady || isTesting
            ? 'border-[var(--accent)]'
            : isRevision
            ? 'border-[var(--warning)]'
            : isDone
            ? 'border-[var(--success-border)]'
            : 'border-[var(--border-subtle)]'
        }`}
      >
        <button
          type="button"
          onClick={() =>
            setExpandedStageId((curr) => (curr === stage.stageId ? null : stage.stageId))
          }
          className="w-full min-h-[56px] text-left p-4 flex items-start sm:items-center justify-between gap-3"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-[6px] font-mono tabular-nums text-xs font-semibold bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                Stage {stage.order}
              </span>
              <span
                data-testid={`stage-status-pill-${stage.stageId}`}
                className={`px-2.5 py-0.5 rounded-[6px] text-xs font-medium ${statusBadge.cls}`}
              >
                {statusBadge.label}
              </span>
              {liveTiming.overdue && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--warning-soft)] text-[var(--warning)]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Overdue +{liveTiming.daysOverdue}d
                </span>
              )}
            </div>

            <h3 className="font-display text-sm sm:text-base font-semibold text-[var(--text-primary)]">
              {stage.title}
            </h3>
            {stage.plainSummary && (
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                {stage.plainSummary}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              <div>
                {liveTiming.plannedDays}d · {stage.hoursLogged ?? 0}h/{stage.plannedHours}h
              </div>
              <div>
                {stage.completedTopicsCount ?? 0}/{stage.topicCount ?? topics.length} topics
              </div>
            </div>
            {isLocked ? (
              <Lock className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
            ) : isExpanded ? (
              <ChevronUp className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
            )}
          </div>
        </button>

        {isExpanded && (
          <div className="px-4 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-3.5">
            {liveTiming.overdue && overrunCheckIn?.stageId === stage.stageId && (
              <div className="p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--warning-soft)] text-xs sm:text-sm text-[var(--text-primary)]">
                {overrunCheckIn.message}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" />
                Day {liveTiming.daysElapsed || 1} of {liveTiming.plannedDays} planned days
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {isReady && (
                  <button
                    type="button"
                    data-testid={`stage-take-test-${stage.stageId}`}
                    onClick={() => onOpenStageTest?.(stage.stageId)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                  >
                    <ClipboardCheck className="w-4 h-4 shrink-0" /> Ready for Stage Test
                  </button>
                )}
                {isTesting && (
                  <button
                    type="button"
                    data-testid={`stage-resume-test-${stage.stageId}`}
                    onClick={() => onOpenStageTest?.(stage.stageId)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                  >
                    <ClipboardCheck className="w-4 h-4 shrink-0" /> Resume Stage Test
                  </button>
                )}
                {isActive && onOpenStageTest && (
                  <button
                    type="button"
                    data-testid={`stage-early-test-${stage.stageId}`}
                    onClick={() => onOpenStageTest(stage.stageId)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-medium transition-colors"
                  >
                    <ClipboardCheck className="w-4 h-4 text-[var(--accent)] shrink-0" /> Request Early Test
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onAskMentorAboutStage?.(
                      `Give me a simple 1-day plan to make progress on ${stage.title}.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent-soft)] hover:opacity-90 text-[var(--accent)] text-xs font-semibold transition-opacity"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" /> Ask Mentor About This Stage
                </button>
              </div>
            </div>

            <CsRevisionPanel
              stage={stage}
              revisionTasks={revisionTasks}
              failedTestLogs={failedTestLogs}
              onTaskCompleted={onRevisionTaskCompleted}
              onStartRetest={onOpenStageTest}
            />

            {conceptMastery.filter((m) => m.stageId === stage.stageId).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[var(--text-tertiary)] font-medium">Concept checks:</span>
                {conceptMastery
                  .filter((m) => m.stageId === stage.stageId)
                  .map((m) => (
                    <span
                      key={m.conceptId}
                      className={`px-2 py-0.5 rounded-[6px] font-mono tabular-nums text-xs ${
                        m.masteryScore >= 75
                          ? 'bg-[var(--success-soft)] text-[var(--success)]'
                          : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                      }`}
                    >
                      {m.conceptId}: {m.masteryScore}%
                    </span>
                  ))}
              </div>
            )}

            {topics.length > 0 ? (
              <div className="space-y-2">
                {topics.map((topic) => {
                  const checked = Boolean(completedMap[topic.id]?.completed);
                  const busy = togglingId === topic.id;
                  return (
                    <div
                      key={topic.id}
                      data-testid={`roadmap-topic-${topic.id}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)]"
                    >
                      <button
                        type="button"
                        disabled={busy}
                        data-testid={`roadmap-toggle-${topic.id}`}
                        onClick={() => onToggleTopic?.(topic.id, !checked, topic.levelId)}
                        className="flex items-start gap-2.5 text-left min-w-0 min-h-[44px] py-1 flex-1"
                      >
                        {checked ? (
                          <CheckCircle2 className="w-5 h-5 text-[var(--success)] mt-0.5 shrink-0" />
                        ) : (
                          <Circle className="w-5 h-5 text-[var(--text-tertiary)] mt-0.5 shrink-0" />
                        )}
                        <span
                          className={`text-sm leading-relaxed ${
                            checked
                              ? 'line-through text-[var(--text-tertiary)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {topic.text}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid={`roadmap-explain-${topic.id}`}
                        onClick={() =>
                          onOpenLesson?.({
                            topicId: topic.id,
                            topicTitle: topic.text,
                            levelId: topic.levelId,
                          })
                        }
                        className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--accent)] transition-colors"
                      >
                        <BookOpen className="w-4 h-4 shrink-0" /> Explain Simply
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                This later curriculum unit unlocks as you progress through the earlier stages.
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div data-testid="cs-roadmap-view" className="space-y-5">
      {/* Beginner Intro Banner */}
      <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-2 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)]">
            Your Beginner-First Stage Spine
          </h2>
          <span className="px-2.5 py-1 rounded-[8px] text-xs font-mono tabular-nums bg-[var(--accent-soft)] text-[var(--accent)] font-medium">
            Start: JavaScript Variables · Pass mark: 75% · {stages.length} Stages
          </span>
        </div>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
          You start directly at <strong className="text-[var(--text-primary)]">JavaScript Variables</strong> and cross one short timed stage at a time. Check off topics as you learn them, tap <strong className="text-[var(--text-primary)]">Explain Simply</strong> whenever jargon shows up, and pass each stage test before unlocking the next milestone.
        </p>
      </div>

      {/* Collapsible 4-Group Stage Spine */}
      <div className="space-y-4">
        {PHASE_GROUPS.map((group) => {
          const groupStages = stages.filter((s) => group.match(s.phase));
          if (groupStages.length === 0) return null;
          const isOpen = Boolean(openGroups[group.id]);
          const passedCount = groupStages.filter(
            (s) => s.status === 'passed' || s.status === 'completed'
          ).length;

          return (
            <section key={group.id} data-testid={`roadmap-group-${group.id}`} className="space-y-2.5">
              <button
                type="button"
                onClick={() =>
                  setOpenGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                }
                className="w-full min-h-[52px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    {group.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                    {group.subtitle}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                  <span>
                    {passedCount}/{groupStages.length} passed
                  </span>
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
              </button>

              {isOpen && <div className="space-y-3">{groupStages.map(renderStageCard)}</div>}
            </section>
          );
        })}
      </div>

      {/* Plan Version History */}
      {planVersions.length > 0 && (
        <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowPlanHistory((v) => !v)}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--accent)] shrink-0" />
              Plan Version History ({planVersions.length} {planVersions.length === 1 ? 'version' : 'versions'})
            </span>
            {showPlanHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showPlanHistory && (
            <div className="px-4 pb-4 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
              {planVersions.map((pv) => (
                <div
                  key={pv._id || pv.version}
                  className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      Plan v{pv.version} · {pv.dailyHours}h/day
                    </span>
                    <span className="px-2 py-0.5 rounded-[6px] text-xs font-mono bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                      {pv.status}
                    </span>
                  </div>
                  <p className="text-[var(--text-secondary)] leading-relaxed">{pv.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Full Curriculum Reference Accordion */}
      <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFullMap((v) => !v)}
          className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors text-left gap-2"
        >
          <span>
            Full Engineering Map Reference ({totals.doneTopics}/{totals.totalTopics} curriculum topics across {totals.levelsCount} levels)
          </span>
          {showFullMap ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
        </button>

        {showFullMap && (
          <div className="px-4 pb-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
            {(curriculumData?.levelsOverview || []).map((lvl) => {
              const done = (lvl.topics || []).filter((t) => completedMap[t.id]?.completed).length;
              return (
                <div
                  key={lvl.levelId}
                  className="flex items-center justify-between gap-2 p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[var(--accent)] mr-2 uppercase font-semibold">
                      {lvl.levelId}
                    </span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {lvl.title}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                    {done}/{(lvl.topics || []).length} topics
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
