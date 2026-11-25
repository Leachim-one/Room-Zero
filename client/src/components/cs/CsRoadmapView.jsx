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
      ? { label: 'Passed', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' }
      : isReady
      ? { label: 'Ready for Test', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' }
      : isTesting
      ? { label: 'Testing', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' }
      : isRevision
      ? { label: 'Revision Needed', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' }
      : isActive
      ? { label: 'Active Stage', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' }
      : { label: 'Up Next', cls: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400' };

    const topics = (stage.topicIds || []).map((tid) => topicById.get(tid)).filter(Boolean);
    const liveTiming = computeLiveStageTiming(stage, effectiveLocalDate);

    return (
      <div
        key={stage.stageId}
        data-testid={`roadmap-stage-${stage.stageId}`}
        data-stage-status={stage.status}
        className={`rounded-2xl border transition-colors bg-white dark:bg-[#0c1220] overflow-hidden shadow-sm ${
          isActive || isReady || isTesting
            ? 'border-sky-500/60 ring-1 ring-sky-500/20'
            : isRevision
            ? 'border-amber-500/50'
            : isDone
            ? 'border-emerald-500/35'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <button
          type="button"
          onClick={() =>
            setExpandedStageId((curr) => (curr === stage.stageId ? null : stage.stageId))
          }
          className="w-full text-left p-4 flex items-start sm:items-center justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                Stage {stage.order}
              </span>
              <span
                data-testid={`stage-status-pill-${stage.stageId}`}
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${statusBadge.cls}`}
              >
                {statusBadge.label}
              </span>
              {liveTiming.overdue && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-3 h-3" /> Overdue +{liveTiming.daysOverdue}d
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
              {stage.title}
            </h3>
            {stage.plainSummary && (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {stage.plainSummary}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <div>
                {liveTiming.plannedDays}d · {stage.hoursLogged ?? 0}h/{stage.plannedHours}h
              </div>
              <div>
                {stage.completedTopicsCount ?? 0}/{stage.topicCount ?? topics.length} topics
              </div>
            </div>
            {isLocked ? (
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
            ) : isExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </div>
        </button>

        {isExpanded && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
            {liveTiming.overdue && overrunCheckIn?.stageId === stage.stageId && (
              <div className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200">
                {overrunCheckIn.message}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Clock className="w-3.5 h-3.5 text-sky-500" />
                Day {liveTiming.daysElapsed || 1} of {liveTiming.plannedDays} planned days
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {isReady && (
                  <button
                    type="button"
                    data-testid={`stage-take-test-${stage.stageId}`}
                    onClick={() => onOpenStageTest?.(stage.stageId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" /> Ready for Stage Test
                  </button>
                )}
                {isTesting && (
                  <button
                    type="button"
                    data-testid={`stage-resume-test-${stage.stageId}`}
                    onClick={() => onOpenStageTest?.(stage.stageId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" /> Resume Stage Test
                  </button>
                )}
                {isActive && onOpenStageTest && (
                  <button
                    type="button"
                    data-testid={`stage-early-test-${stage.stageId}`}
                    onClick={() => onOpenStageTest(stage.stageId)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-sky-400 text-slate-700 dark:text-slate-200 font-medium"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-indigo-500" /> Request Early Test
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onAskMentorAboutStage?.(
                      `Give me a simple 1-day plan to make progress on ${stage.title}.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-medium"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Ask Mentor About This Stage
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
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="text-slate-400 uppercase font-mono">Concept checks:</span>
                {conceptMastery
                  .filter((m) => m.stageId === stage.stageId)
                  .map((m) => (
                    <span
                      key={m.conceptId}
                      className={`px-2 py-0.5 rounded-md font-mono ${
                        m.masteryScore >= 75
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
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
                      className="flex items-start sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800"
                    >
                      <button
                        type="button"
                        disabled={busy}
                        data-testid={`roadmap-toggle-${topic.id}`}
                        onClick={() => onToggleTopic?.(topic.id, !checked, topic.levelId)}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                      >
                        {checked ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        )}
                        <span
                          className={`text-xs sm:text-sm ${
                            checked
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {topic.text}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onOpenLesson?.({
                            topicId: topic.id,
                            topicTitle: topic.text,
                            levelId: topic.levelId,
                          })
                        }
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0c1220] hover:border-sky-400 text-[11px] font-medium text-sky-700 dark:text-sky-300"
                      >
                        <BookOpen className="w-3 h-3" /> Explain Simply
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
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
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 sm:p-5 space-y-2 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Your Beginner-First Stage Spine
          </h2>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-sky-500/10 text-sky-700 dark:text-sky-300">
            Start: JavaScript Variables · Pass mark: 75% · {stages.length} Stages
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          You start directly at <strong>JavaScript Variables</strong> and cross one short timed stage at a time. Check off topics as you learn them, tap <strong>Explain Simply</strong> whenever jargon shows up, and pass each stage test before unlocking the next milestone.
        </p>
      </div>

      {/* Collapsible 4-Group Stage Spine (Zero Nested Sub-Navbars) */}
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
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 flex items-center justify-between gap-3 text-left"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    {group.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {group.subtitle}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-slate-500 dark:text-slate-400">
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
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowPlanHistory((v) => !v)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            <span className="inline-flex items-center gap-2">
              <History className="w-4 h-4 text-sky-500" />
              Plan Version History ({planVersions.length} {planVersions.length === 1 ? 'version' : 'versions'})
            </span>
            {showPlanHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showPlanHistory && (
            <div className="px-4 pb-4 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
              {planVersions.map((pv) => (
                <div
                  key={pv._id || pv.version}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Plan v{pv.version} · {pv.dailyHours}h/day
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {pv.status}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{pv.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Full Curriculum Reference Accordion */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFullMap((v) => !v)}
          className="w-full px-4 py-3.5 flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          <span>
            Full Engineering Map Reference ({totals.doneTopics}/{totals.totalTopics} curriculum topics across {totals.levelsCount} levels)
          </span>
          {showFullMap ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showFullMap && (
          <div className="px-4 pb-4 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            {(curriculumData?.levelsOverview || []).map((lvl) => {
              const done = (lvl.topics || []).filter((t) => completedMap[t.id]?.completed).length;
              return (
                <div
                  key={lvl.levelId}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-sky-600 dark:text-sky-400 mr-2 uppercase">
                      {lvl.levelId}
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {lvl.title}
                    </span>
                  </div>
                  <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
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
