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
      className="rounded-[12px] border border-[var(--border-default)] bg-[var(--warning-soft)] p-4 space-y-3 text-xs sm:text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-[var(--warning)] shrink-0" />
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
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" /> Take Fresh Retest
          </button>
        ) : pendingTasks.length > 0 ? (
          <span
            data-testid={`stage-retest-locked-${stage.stageId}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--warning)] text-xs font-medium"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" /> Finish revisions to retest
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
            className="p-3.5 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-semibold text-[var(--text-primary)]">{task.title}</div>
              <span className="px-2 py-0.5 rounded-[6px] font-mono text-xs bg-[var(--warning-soft)] text-[var(--warning)]">
                {task.conceptId}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">{task.microLesson}</p>

            <div className="p-3 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)]">
              <strong>Try this:</strong> {task.practicePrompt}
            </div>

            {hasChoices && (
              <div className="space-y-2 pt-1">
                <div className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">
                  Quick Check: {task.checkQuestion.prompt}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {task.checkQuestion.choices.map((ch, idx) => (
                    <button
                      key={idx}
                      type="button"
                      data-testid={`revision-opt-${task._id}-${idx}`}
                      onClick={() =>
                        setSelectedChoice((prev) => ({ ...prev, [task._id]: idx }))
                      }
                      className={`text-left min-h-[44px] px-3 py-2 rounded-[10px] border text-xs transition-colors ${
                        picked === idx
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {wrongMsg[task._id] && (
              <div className="text-xs text-[var(--danger)] font-medium">
                {wrongMsg[task._id]}
              </div>
            )}

            <button
              type="button"
              disabled={busyTaskId === task._id || (hasChoices && picked === undefined)}
              data-testid={`revision-complete-btn-${task._id}`}
              onClick={() => handleCompleteTask(task)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {busyTaskId === task._id ? 'Saving...' : 'Complete Revision'}
            </button>
          </div>
        );
      })}

      {stageLogs.length > 0 && (
        <div className="pt-1 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            data-testid={`failed-test-log-toggle-${stage.stageId}`}
            onClick={() => setShowFailedLog((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-[8px] text-xs font-semibold text-[var(--text-primary)] hover:underline"
          >
            <History className="w-4 h-4 shrink-0" />
            <span>Past Failed Test Log ({stageLogs.length})</span>
            {showFailedLog ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showFailedLog && (
            <div data-testid={`failed-test-log-list-${stage.stageId}`} className="mt-2 space-y-2">
              {stageLogs.map((log) => (
                <div
                  key={log._id}
                  className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[var(--text-primary)]">
                    <span className="tabular-nums">
                      Attempt #{log.attemptNumber} · Scored {log.scorePct}% (need {log.passMarkPct}%)
                    </span>
                    {log.resolvedByRetestAt && (
                      <span className="px-2 py-0.5 rounded-[6px] bg-[var(--success-soft)] text-[var(--success)] text-xs font-medium">
                        Resolved on Retest
                      </span>
                    )}
                  </div>
                  {(log.wrongItems || []).map((w, wIdx) => (
                    <div key={wIdx} className="text-[var(--text-secondary)] leading-relaxed">
                      • <strong className="text-[var(--text-primary)]">{w.conceptId}:</strong> {w.correctionNote || w.userAnswerSummary}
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
