import React, { useState, useEffect } from 'react';
import {
  Clock,
  Pause,
  Play,
  CheckCircle2,
  AlertCircle,
  Code,
  X,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { formatMMSS } from '../../utils/csTimerAlarm';

const EARLY_EXIT_REASONS = [
  { id: 'distracted', label: 'Distracted' },
  { id: 'tired', label: 'Tired / Low Energy' },
  { id: 'interrupted', label: 'Interrupted / Power / Life' },
  { id: 'stuck', label: 'Stuck / Confused' },
  { id: 'bored', label: 'Bored / Dragging' },
  { id: 'emergency', label: 'Urgent Emergency' },
  { id: 'finished_early', label: 'Finished Early!' },
];

export function ActiveTimerMiniBar({ focusTimer, showMiniBar, onOpenCoachTab }) {
  const { timer, clock, pauseTimer, resumeTimer, openDoneWrapUp, openEarlyExitPrompt } = focusTimer;
  if (!showMiniBar || !timer) return null;

  const isLearn = timer.mode === 'learning';

  return (
    <div
      data-testid="active-timer-minibar"
      className="p-3.5 rounded-2xl border border-sky-500/40 bg-sky-500/10 flex flex-wrap items-center justify-between gap-3 text-xs animate-fadeIn"
    >
      <div className="flex items-center gap-3">
        <span
          className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
            isLearn ? 'bg-sky-500 text-white' : 'bg-emerald-500 text-white'
          }`}
        >
          {isLearn ? 'Learning' : 'Building'}
        </span>
        <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
          {formatMMSS(clock.remainingSec)}
        </span>
        <span className="font-sans text-slate-600 dark:text-slate-300 truncate max-w-[260px]">
          {isLearn ? timer.topicName || 'CS Concept Focus' : timer.projectName || 'Practical Build'}
        </span>
        {timer.status === 'paused' && (
          <span className="text-[10px] font-bold uppercase text-amber-500">(Paused)</span>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {timer.status === 'running' ? (
          <button
            type="button"
            onClick={pauseTimer}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1 hover:border-sky-500"
          >
            <Pause className="w-3 h-3" />
            <span>Pause</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={resumeTimer}
            className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white font-bold flex items-center gap-1"
          >
            <Play className="w-3 h-3" />
            <span>Resume</span>
          </button>
        )}
        <button
          type="button"
          onClick={openDoneWrapUp}
          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1"
        >
          <CheckCircle2 className="w-3 h-3" />
          <span>Done</span>
        </button>
        <button
          type="button"
          onClick={openEarlyExitPrompt}
          className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1"
        >
          <AlertCircle className="w-3 h-3" />
          <span>Leave Early</span>
        </button>
        {onOpenCoachTab && (
          <button
            type="button"
            onClick={onOpenCoachTab}
            className="px-2.5 py-1.5 rounded-lg text-sky-600 dark:text-sky-400 font-bold hover:underline"
          >
            Open Timer
          </button>
        )}
      </div>
    </div>
  );
}

export default function CsTimerModals({ focusTimer, hideFloatingFeedback = false }) {
  const {
    wrapUpPrompt,
    setWrapUpPrompt,
    earlyExitPrompt,
    setEarlyExitPrompt,
    pendingBuildTransition,
    setPendingBuildTransition,
    submitSessionLog,
    submittingSession,
    startTimer,
    latestFeedback,
    setLatestFeedback,
  } = focusTimer;

  const [whatLearned, setWhatLearned] = useState('');
  const [confidence, setConfidence] = useState(4);
  const [blockers, setBlockers] = useState('');

  const [earlyReason, setEarlyReason] = useState('distracted');
  const [earlyNote, setEarlyNote] = useState('');

  useEffect(() => {
    if (wrapUpPrompt) {
      setWhatLearned('');
      setConfidence(4);
      setBlockers('');
    }
  }, [wrapUpPrompt]);

  useEffect(() => {
    if (earlyExitPrompt) {
      setEarlyReason('distracted');
      setEarlyNote('');
    }
  }, [earlyExitPrompt]);

  const handleSaveWrapUp = async (skipNotes = false) => {
    await submitSessionLog({
      status: 'completed',
      whatLearned: skipNotes ? '' : whatLearned,
      confidence,
      blockers,
      wrapUpSkipped: skipNotes || !whatLearned.trim(),
      snapshot: wrapUpPrompt.timerSnapshot,
      durationSecOverride: wrapUpPrompt.durationSec,
    });
  };

  const handleSubmitEarlyExit = async (e) => {
    e.preventDefault();
    await submitSessionLog({
      status: earlyReason === 'finished_early' ? 'completed' : 'abandoned',
      abandonReason: earlyReason,
      abandonNote: earlyNote,
      whatLearned: earlyReason === 'finished_early' ? earlyNote || 'Finished block target ahead of time' : earlyNote,
      wrapUpSkipped: !earlyNote.trim(),
      snapshot: earlyExitPrompt.timerSnapshot,
      durationSecOverride: earlyExitPrompt.durationSec,
    });
  };

  return (
    <>
      {/* 1. Wrap-Up Modal (Section 3.6 & 3.11) */}
      {wrapUpPrompt && (
        <div
          data-testid="timer-wrapup-modal"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 space-y-4 shadow-2xl text-xs animate-fadeIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Session Wrap-Up ({Math.round((wrapUpPrompt.durationSec || 60) / 60)}m {wrapUpPrompt.mode})</span>
              </div>
              <button
                type="button"
                onClick={() => setWrapUpPrompt(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">
                  What did you learn or ship in this block?
                </label>
                <textarea
                  rows={3}
                  data-testid="wrapup-what-learned-input"
                  value={whatLearned}
                  onChange={(e) => setWhatLearned(e.target.value)}
                  placeholder="Write 1–3 concrete lines so Mentor & Calendar Ledger remember exactly what you covered..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">
                    Understanding / Execution Confidence (1–5)
                  </label>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setConfidence(c)}
                        className={`flex-1 py-1.5 rounded-lg border font-bold ${
                          confidence === c
                            ? 'border-sky-500 bg-sky-500/15 text-sky-500'
                            : 'border-slate-200 dark:border-slate-800 text-slate-500'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">
                    Any Blockers / Confusing Piece?
                  </label>
                  <input
                    type="text"
                    value={blockers}
                    onChange={(e) => setBlockers(e.target.value)}
                    placeholder="Optional blocker"
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                data-testid="skip-wrapup-btn"
                disabled={submittingSession}
                onClick={() => handleSaveWrapUp(true)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 font-bold"
              >
                Skip Notes (Auto-Summary)
              </button>
              <button
                type="button"
                data-testid="submit-wrapup-btn"
                disabled={submittingSession}
                onClick={() => handleSaveWrapUp(false)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                {submittingSession ? 'Logging...' : 'Save & Log Session'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Compassionate Early-Exit Interruption Modal (Section 3.6) */}
      {earlyExitPrompt && (
        <div
          data-testid="early-exit-modal"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitEarlyExit}
            className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-white dark:bg-[#0c1220] p-6 space-y-4 shadow-2xl text-xs animate-fadeIn"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <Clock className="w-4 h-4 text-amber-500" />
                <span>
                  {earlyExitPrompt.detectedIdle
                    ? 'Welcome Back — Looks Like Your Block Was Interrupted'
                    : 'Stepping Away Early? No Guilt — Quick Check-In'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEarlyExitPrompt(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="font-sans text-slate-600 dark:text-slate-300 leading-relaxed">
              No judgment — knowing why you stopped after{' '}
              <strong>{Math.max(1, Math.round((earlyExitPrompt.durationSec || 60) / 60))}m</strong>{' '}
              helps me adapt your block length or suggest better timing instead of letting burnout accumulate.
            </p>

            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-2">
                What pulled you away? (Tap one)
              </label>
              <div className="flex flex-wrap gap-2">
                {EARLY_EXIT_REASONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`early-reason-${r.id}`}
                    onClick={() => setEarlyReason(r.id)}
                    className={`px-3 py-1.5 rounded-xl border font-bold transition-all ${
                      earlyReason === r.id
                        ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-500'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">
                Anything extra to note? (Optional)
              </label>
              <textarea
                rows={2}
                data-testid="early-exit-note-input"
                value={earlyNote}
                onChange={(e) => setEarlyNote(e.target.value)}
                placeholder="e.g. Power went out / lost focus around minute 38 / got stuck on async/await"
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEarlyExitPrompt(null)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 font-bold"
              >
                Keep Timer
              </button>
              <button
                type="submit"
                data-testid="submit-early-exit-btn"
                disabled={submittingSession}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold"
              >
                {submittingSession ? 'Saving...' : 'Log Honest Exit'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. Auto Learn -> Build Transition Prompt + Specific Earned Feedback Modal (Section 3.12) */}
      {pendingBuildTransition && (
        <div
          data-testid="learn-to-build-transition"
          className="fixed bottom-4 right-4 z-40 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-emerald-500/40 bg-white dark:bg-[#0c1220] p-5 shadow-2xl space-y-3 text-xs animate-fadeIn"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-emerald-600 dark:text-emerald-400">
              <Code className="w-4 h-4" />
              <span>Ready for Paired Building Block!</span>
            </div>
            <button
              type="button"
              onClick={() => setPendingBuildTransition(null)}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {latestFeedback?.message && (
            <p className="font-sans text-slate-600 dark:text-slate-300 leading-relaxed">
              {latestFeedback.message}
            </p>
          )}

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="text-[10px] uppercase text-slate-400 font-bold">Paired Build Target</div>
            <div className="font-bold text-slate-900 dark:text-white">{pendingBuildTransition.projectName}</div>
            {pendingBuildTransition.milestone && (
              <div className="text-[11px] font-sans text-slate-500">{pendingBuildTransition.milestone}</div>
            )}
          </div>

          <button
            type="button"
            data-testid="start-linked-build-btn"
            onClick={() =>
              startTimer({
                mode: 'building',
                durationMin: pendingBuildTransition.buildMin || 120,
                projectId: pendingBuildTransition.projectId,
                projectName: pendingBuildTransition.projectName,
                milestone: pendingBuildTransition.milestone,
                levelId: pendingBuildTransition.levelId,
              })
            }
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1.5"
          >
            <span>Start {pendingBuildTransition.buildMin || 120}m Build Block</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Earned Feedback Toast Card when viewing another tab */}
      {!pendingBuildTransition && !hideFloatingFeedback && latestFeedback && (
        <div
          data-testid="coach-floating-feedback"
          className="fixed bottom-4 left-4 z-40 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-sky-500/40 bg-white dark:bg-[#0c1220] p-4 shadow-xl space-y-2 text-xs animate-fadeIn"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-sky-600 dark:text-sky-400">
              <Sparkles className="w-4 h-4" />
              <span>{latestFeedback.headline}</span>
            </div>
            <button
              type="button"
              onClick={() => setLatestFeedback(null)}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="font-sans text-slate-600 dark:text-slate-300">{latestFeedback.message}</p>
          {latestFeedback.nextStep && (
            <p className="font-sans text-[11px] text-sky-600 dark:text-sky-400">
              <strong>Next:</strong> {latestFeedback.nextStep}
            </p>
          )}
        </div>
      )}
    </>
  );
}
