import React, { useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  History,
  ClipboardCheck,
  Lock,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function CsRevisionPanel({
  stage,
  revisionTasks = [],
  failedTestLogs = [],
  onTaskCompleted,
  onStartRetest,
}) {
  const toast = useToast();
  const [selectedChoice, setSelectedChoice] = useState({});
  const [wrongMsg, setWrongMsg] = useState({});
  const [busyTaskId, setBusyTaskId] = useState(null);
  const [showFailedLog, setShowFailedLog] = useState(false);

  const stageTasks = revisionTasks.filter((t) => t.stageId === stage.stageId);
  const stageLogs = failedTestLogs.filter((l) => l.stageId === stage.stageId);
  const pendingTasks = stageTasks.filter((t) => t.status === 'pending');

  if (stage.status !== 'revision' && stageTasks.length === 0 && stageLogs.length === 0) {
    return null;
  }

  const handleCompleteTask = async (task) => {
    try {
      setBusyTaskId(task._id);
      const picked = selectedChoice[task._id];
      const res = await api.post(`/cs-mentor/revisions/${task._id}/complete`, {
        selectedIndex: picked !== undefined ? picked : undefined,
      });
      const data = res.data?.data;
      if (data && data.completed === false) {
        setWrongMsg((prev) => ({ ...prev, [task._id]: data.explanation || 'Try another answer.' }));
        toast.info('Check the micro-lesson and try that quick check again.');
        return;
      }
      setWrongMsg((prev) => {
        const next = { ...prev };
        delete next[task._id];
        return next;
      });
      toast.success(
        data?.readyForRetest
          ? 'Revision complete! Fresh non-repeating retest unlocked.'
          : 'Revision task completed!'
      );
      onTaskCompleted?.(data);
    } catch (err) {
      toast.error(err?.message || 'Could not complete revision task');
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <div
      data-testid={`cs-revision-panel-${stage.stageId}`}
      className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-3.5 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>
            {pendingTasks.length > 0
              ? `Revision Tasks (${pendingTasks.length} left before fresh retest)`
              : 'Revisions Completed — Ready for Fresh Retest'}
          </span>
        </div>

        {pendingTasks.length === 0 && stage.status === 'revision' ? (
          <button
            type="button"
            data-testid={`stage-retest-btn-${stage.stageId}`}
            onClick={() => onStartRetest?.(stage.stageId)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
          >
            <ClipboardCheck className="w-3.5 h-3.5" /> Take Fresh Retest
          </button>
        ) : pendingTasks.length > 0 ? (
          <span
            data-testid={`stage-retest-locked-${stage.stageId}`}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px]"
          >
            <Lock className="w-3 h-3" /> Finish revisions to retest
          </span>
        ) : null}
      </div>

      {pendingTasks.map((task) => {
        const hasChoices = Array.isArray(task.checkQuestion?.choices) && task.checkQuestion.choices.length > 0;
        const picked = selectedChoice[task._id];
        return (
          <div
            key={task._id}
            data-testid={`revision-task-${task._id}`}
            className="p-3 rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-semibold text-slate-900 dark:text-white">{task.title}</div>
              <span className="px-2 py-0.5 rounded-md font-mono text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-300">
                {task.conceptId}
              </span>
            </div>

            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{task.microLesson}</p>

            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300">
              <strong>Try this:</strong> {task.practicePrompt}
            </div>

            {hasChoices && (
              <div className="space-y-1.5 pt-1">
                <div className="font-medium text-slate-800 dark:text-slate-200">
                  Quick Check: {task.checkQuestion.prompt}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {task.checkQuestion.choices.map((ch, idx) => (
                    <button
                      key={idx}
                      type="button"
                      data-testid={`revision-opt-${task._id}-${idx}`}
                      onClick={() =>
                        setSelectedChoice((prev) => ({ ...prev, [task._id]: idx }))
                      }
                      className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors ${
                        picked === idx
                          ? 'border-sky-500 bg-sky-500/10 text-sky-900 dark:text-sky-100 font-medium'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {wrongMsg[task._id] && (
              <div className="text-[11px] text-rose-600 dark:text-rose-400">
                {wrongMsg[task._id]}
              </div>
            )}

            <button
              type="button"
              disabled={busyTaskId === task._id || (hasChoices && picked === undefined)}
              data-testid={`revision-complete-btn-${task._id}`}
              onClick={() => handleCompleteTask(task)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-medium"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {busyTaskId === task._id ? 'Saving...' : 'Complete Revision'}
            </button>
          </div>
        );
      })}

      {stageLogs.length > 0 && (
        <div className="pt-1 border-t border-amber-500/20">
          <button
            type="button"
            data-testid={`failed-test-log-toggle-${stage.stageId}`}
            onClick={() => setShowFailedLog((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:underline"
          >
            <History className="w-3.5 h-3.5" />
            <span>Past Failed Test Log ({stageLogs.length})</span>
            {showFailedLog ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {showFailedLog && (
            <div data-testid={`failed-test-log-list-${stage.stageId}`} className="mt-2 space-y-2">
              {stageLogs.map((log) => (
                <div
                  key={log._id}
                  className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-200">
                    <span>
                      Attempt #{log.attemptNumber} · Scored {log.scorePct}% (need {log.passMarkPct}%)
                    </span>
                    {log.resolvedByRetestAt && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px]">
                        Resolved on Retest
                      </span>
                    )}
                  </div>
                  {(log.wrongItems || []).map((w, wIdx) => (
                    <div key={wIdx} className="text-slate-600 dark:text-slate-400">
                      • <strong>{w.conceptId}:</strong> {w.correctionNote || w.userAnswerSummary}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
