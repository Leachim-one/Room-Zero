import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Play,
  Pause,
  CheckCircle2,
  AlertCircle,
  Bell,
  Volume2,
  VolumeX,
  Calendar,
  TrendingUp,
  Zap,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatMMSS } from '../../utils/csTimerAlarm';

const FREE_HOURS_PRESETS = [
  { label: 'Not Free / Rest', hours: 0, free: false },
  { label: '1.5h Light', hours: 1.5, free: true },
  { label: '3h Standard (1h+2h)', hours: 3, free: true },
  { label: '4.5h Push', hours: 4.5, free: true },
  { label: '6h+ Deep Sprint', hours: 6, free: true },
];

export default function CsTimeCoachPanel({ focusTimer, levelsOverview = [], todaysMission = null }) {
  const toast = useToast();
  const {
    overview,
    refreshOverview,
    timer,
    clock,
    alarmMuted,
    setAlarmMuted,
    notifPermission,
    startTimer,
    pauseTimer,
    resumeTimer,
    openDoneWrapUp,
    openEarlyExitPrompt,
    latestFeedback,
    testAlarmAndNotification,
  } = focusTimer;

  const [selectedHours, setSelectedHours] = useState(3);
  const [isFreeToday, setIsFreeToday] = useState(true);
  const [energyRating, setEnergyRating] = useState(7);
  const [startTimePref, setStartTimePref] = useState('09:00');
  const [learnMinutes, setLearnMinutes] = useState(60);
  const [buildMinutes, setBuildMinutes] = useState(120);
  const [planning, setPlanning] = useState(false);

  const [selectedTopicName, setSelectedTopicName] = useState('');
  const [selectedProjectName, setSelectedProjectName] = useState('');

  const topicChoices = useMemo(
    () =>
      levelsOverview.flatMap((lvl) =>
        (lvl.topics || []).map((t) => ({ id: t.id, name: t.text, levelId: lvl.levelId }))
      ),
    [levelsOverview]
  );

  const projectChoices = useMemo(
    () =>
      levelsOverview.flatMap((lvl) =>
        (lvl.projects || []).map((p) => ({
          id: p.id,
          name: p.name,
          levelId: lvl.levelId,
          milestone: p.reqs?.[0]?.text || '',
        }))
      ),
    [levelsOverview]
  );

  useEffect(() => {
    if (overview?.todaySchedule) {
      setIsFreeToday(overview.todaySchedule.isFreeToday);
      setSelectedHours(overview.todaySchedule.plannedHours);
      setEnergyRating(overview.todaySchedule.energyRating || 7);
      setLearnMinutes(overview.todaySchedule.learnMinutesPerBlock || 60);
      setBuildMinutes(overview.todaySchedule.buildMinutesPerBlock || 120);
      if (overview.todaySchedule.startTimePreference) {
        setStartTimePref(overview.todaySchedule.startTimePreference);
      }
    } else if (overview?.recommendedCadence) {
      setLearnMinutes(overview.recommendedCadence.learnMin || 60);
      setBuildMinutes(overview.recommendedCadence.buildMin || 120);
      setSelectedHours(overview.recommendedCadence.dailyHours || 3);
    }
    if (overview?.nowLocalHHMM && !overview?.todaySchedule) {
      setStartTimePref(overview.nowLocalHHMM);
    }
  }, [overview]);

  useEffect(() => {
    if (!selectedTopicName && todaysMission?.topics?.[0]?.text) {
      setSelectedTopicName(todaysMission.topics[0].text);
    }
    if (!selectedProjectName && todaysMission?.nextRequirement?.projectName) {
      setSelectedProjectName(todaysMission.nextRequirement.projectName);
    }
  }, [todaysMission, selectedTopicName, selectedProjectName]);

  const handlePlanDay = async (overrideHours = selectedHours, overrideFree = isFreeToday) => {
    setPlanning(true);
    try {
      const matchedTopic = topicChoices.find((t) => t.name === selectedTopicName);
      const matchedProj = projectChoices.find((p) => p.name === selectedProjectName);
      await api.post('/cs-mentor/coach/plan-day', {
        isFreeToday: overrideFree,
        plannedHours: overrideFree ? Number(overrideHours) : 0,
        energyRating: Number(energyRating),
        startTime: startTimePref,
        learnMinutesPerBlock: Number(learnMinutes),
        buildMinutesPerBlock: Number(buildMinutes),
        topicId: matchedTopic?.id || null,
        topicName: selectedTopicName,
        levelId: matchedTopic?.levelId || matchedProj?.levelId || null,
        projectId: matchedProj?.id || null,
        projectName: selectedProjectName,
        milestone: matchedProj?.milestone || todaysMission?.nextRequirement?.text || '',
      });
      await refreshOverview();
      toast.success(
        overrideFree
          ? `Day planned cleanly: ${overrideHours}h (${learnMinutes}m Learn -> ${buildMinutes}m Build).`
          : 'Rest / off day logged cleanly.'
      );
    } catch (err) {
      toast.error(err.message || 'Could not update daily plan');
    } finally {
      setPlanning(false);
    }
  };

  const handleNudgeAction = async (blockId, action) => {
    try {
      await api.post('/cs-mentor/coach/nudge-respond', { blockId, action });
      if (action === 'start_now') {
        const blk = overview?.todaySchedule?.blocks?.find((b) => b.blockId === blockId);
        if (blk) {
          startTimer({
            mode: blk.type,
            durationMin: blk.durationMin,
            topicId: blk.topicId,
            topicName: blk.topicName,
            projectId: blk.projectId,
            projectName: blk.projectName,
            milestone: blk.milestone,
            levelId: blk.levelId,
            blockId: blk.blockId,
            linkedBuildDurationMin: buildMinutes,
          });
        }
      }
      await refreshOverview();
    } catch (err) {
      toast.error(err.message || 'Could not respond to schedule prompt');
    }
  };

  const handleProposeReplan = async (lighterMode = false) => {
    try {
      await api.post('/cs-mentor/coach/replan-propose', {
        lighterMode,
        reason: lighterMode
          ? 'Switch to lighter recovery cadence for the rest of today?'
          : 'Shift remaining planned blocks to start right now?',
      });
      await refreshOverview();
    } catch (err) {
      toast.error(err.message || 'Could not generate re-plan proposal');
    }
  };

  const handleApplyRecommendedAdaptation = async () => {
    try {
      await api.post('/cs-mentor/coach/apply-adaptation', {
        dailyHours: overview?.recommendedCadence?.dailyHours,
        learnMin: overview?.recommendedCadence?.learnMin,
        buildMin: overview?.recommendedCadence?.buildMin,
      });
      await refreshOverview();
      toast.success('Adapted block lengths & daily plan cleanly!');
    } catch (err) {
      toast.error(err.message || 'Could not apply adaptation');
    }
  };

  const handleLaunchMode = (mode, customBlock = null) => {
    const matchedTopic = topicChoices.find((t) => t.name === selectedTopicName);
    const matchedProj = projectChoices.find((p) => p.name === selectedProjectName);

    startTimer({
      mode,
      durationMin: customBlock?.durationMin || (mode === 'learning' ? Number(learnMinutes) : Number(buildMinutes)),
      topicId: customBlock?.topicId || matchedTopic?.id || null,
      topicName: customBlock?.topicName || selectedTopicName || todaysMission?.topics?.[0]?.text || '',
      levelId: customBlock?.levelId || matchedTopic?.levelId || matchedProj?.levelId || todaysMission?.levelId || null,
      projectId: customBlock?.projectId || matchedProj?.id || null,
      projectName: customBlock?.projectName || selectedProjectName || todaysMission?.nextRequirement?.projectName || '',
      milestone: customBlock?.milestone || matchedProj?.milestone || todaysMission?.nextRequirement?.text || '',
      blockId: customBlock?.blockId || null,
      linkedBuildDurationMin: Number(buildMinutes || 120),
    });
  };

  const todaySchedule = overview?.todaySchedule;
  const stats = overview?.stats || {};
  const patterns = overview?.patterns || [];
  const rec = overview?.recommendedCadence;

  return (
    <div data-testid="cs-time-coach-panel" className="space-y-6 animate-fadeIn">
      {/* 1. Quiet Past Planned Start Nudge ("Are you free now?") */}
      {overview?.pendingNudge?.shouldNudge && (
        <div
          data-testid="coach-block-nudge"
          className="p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
        >
          <div className="space-y-1">
            <div className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <Bell className="w-4 h-4" />
              <span>Are you free now? Planned start ({overview.pendingNudge.plannedStart}) passed</span>
            </div>
            <p className="font-sans text-slate-700 dark:text-slate-200">{overview.pendingNudge.message}</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNudgeAction(overview.pendingNudge.blockId, 'start_now')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
            >
              Yes — Start Now
            </button>
            <button
              type="button"
              onClick={() => handleNudgeAction(overview.pendingNudge.blockId, 'propose_shift')}
              className="px-3 py-1.5 rounded-xl bg-sky-600 text-white font-bold"
            >
              Shift Blocks
            </button>
            <button
              type="button"
              onClick={() => handleNudgeAction(overview.pendingNudge.blockId, 'propose_light')}
              className="px-3 py-1.5 rounded-xl border border-amber-500/40 text-amber-600 dark:text-amber-400 font-bold"
            >
              Lighter Plan
            </button>
            <button
              type="button"
              onClick={() => handleNudgeAction(overview.pendingNudge.blockId, 'dismiss')}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-500 font-bold"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* 2. Explicit Ask-Before-Assuming Replan Proposal */}
      {todaySchedule?.replanProposal?.hasProposal && (
        <div
          data-testid="coach-replan-proposal"
          className="p-4 rounded-2xl border border-sky-500/40 bg-sky-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="space-y-1">
            <div className="font-bold text-sky-600 dark:text-sky-400 uppercase">
              Proposed Schedule Adjustment (Ask Before Assuming)
            </div>
            <p className="font-sans text-slate-700 dark:text-slate-200">
              {todaySchedule.replanProposal.reason} New target: <strong>{todaySchedule.replanProposal.suggestedHours}h</strong> ({todaySchedule.replanProposal.suggestedLearnMin}m Learn / {todaySchedule.replanProposal.suggestedBuildMin}m Build).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="confirm-replan-btn"
              onClick={() => handleNudgeAction(null, 'confirm_replan')}
              className="px-3.5 py-2 rounded-xl bg-sky-600 text-white font-bold"
            >
              Confirm Re-Plan
            </button>
            <button
              type="button"
              data-testid="reject-replan-btn"
              onClick={() => handleNudgeAction(null, 'reject_replan')}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-500 font-bold"
            >
              Keep Current
            </button>
          </div>
        </div>
      )}

      {/* Main Grid: Live Timer (Left) + Daily "Are You Free?" Planner (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Session Timer & Alarm Card (Section 3.12) */}
        <div
          data-testid="coach-timer-card"
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-500" />
                <span>Session Timer &amp; Background Alarm</span>
              </h3>
              <p className="text-[11px] font-sans text-slate-500 mt-0.5">
                Default cadence: {learnMinutes}m Learn -&gt; {buildMinutes}m Build. Fires sound + background notification at 00:00.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="mute-alarm-toggle"
                onClick={() => setAlarmMuted((m) => !m)}
                title={alarmMuted ? 'Unmute alarm chime' : 'Mute alarm chime'}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-sky-500"
              >
                {alarmMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
              </button>
              <button
                type="button"
                data-testid="test-alarm-btn"
                onClick={testAlarmAndNotification}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 text-[10px] font-bold flex items-center gap-1"
              >
                <Bell className="w-3 h-3 text-sky-500" />
                <span>Test Alarm</span>
              </button>
            </div>
          </div>

          {/* Clock Display */}
          <div className="p-5 rounded-2xl border border-sky-500/20 bg-gradient-to-br from-sky-500/5 via-transparent to-transparent text-center space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {timer
                ? `${timer.mode.toUpperCase()} BLOCK — ${timer.status === 'paused' ? 'PAUSED' : 'LOCKED IN'}`
                : 'READY TO START BLOCK'}
            </div>
            <div
              data-testid="timer-countdown-display"
              className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              {timer ? formatMMSS(clock.remainingSec) : `${String(learnMinutes).padStart(2, '0')}:00`}
            </div>
            {timer && (
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-2">
                <div
                  className={`h-full transition-all ${timer.mode === 'building' ? 'bg-emerald-500' : 'bg-sky-500'}`}
                  style={{ width: `${clock.progressPct}%` }}
                />
              </div>
            )}
            <div className="text-[11px] font-sans text-slate-500">
              Notification permission: <strong>{notifPermission}</strong>
              {timer ? ` • Focus: ${timer.mode === 'learning' ? timer.topicName : timer.projectName}` : ''}
            </div>
          </div>

          {/* Configurable Durations + Linked Target Selectors */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Learn Block (min)</label>
              <input
                type="number"
                min={5}
                max={180}
                data-testid="learn-minutes-input"
                value={learnMinutes}
                onChange={(e) => setLearnMinutes(Number(e.target.value || 60))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Build Block (min)</label>
              <input
                type="number"
                min={5}
                max={300}
                data-testid="build-minutes-input"
                value={buildMinutes}
                onChange={(e) => setBuildMinutes(Number(e.target.value || 120))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Linked Topic</label>
              <select
                value={selectedTopicName}
                onChange={(e) => setSelectedTopicName(e.target.value)}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans text-[11px]"
              >
                <option value="">Auto ({todaysMission?.topics?.[0]?.text || 'Next Mission Topic'})</option>
                {topicChoices.slice(0, 80).map((t) => (
                  <option key={t.id} value={t.name}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Linked Build Project</label>
              <select
                value={selectedProjectName}
                onChange={(e) => setSelectedProjectName(e.target.value)}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans text-[11px]"
              >
                <option value="">Auto ({todaysMission?.nextRequirement?.projectName || 'Next Project'})</option>
                {projectChoices.map((p) => (
                  <option key={p.id} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Primary Timer Actions */}
          {!timer ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="start-learn-timer-btn"
                onClick={() => handleLaunchMode('learning')}
                className="py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start {learnMinutes}m Learn</span>
              </button>
              <button
                type="button"
                data-testid="start-build-timer-btn"
                onClick={() => handleLaunchMode('building')}
                className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Start {buildMinutes}m Build</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {timer.status === 'running' ? (
                <button
                  type="button"
                  data-testid="pause-timer-btn"
                  onClick={pauseTimer}
                  className="py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold flex items-center justify-center gap-1"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="resume-timer-btn"
                  onClick={resumeTimer}
                  className="py-2.5 rounded-xl bg-sky-600 text-white font-bold flex items-center justify-center gap-1"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              )}

              <button
                type="button"
                data-testid="complete-timer-btn"
                onClick={openDoneWrapUp}
                className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>

              <button
                type="button"
                data-testid="leave-early-timer-btn"
                onClick={openEarlyExitPrompt}
                className="py-2.5 rounded-xl border border-amber-500/40 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center gap-1"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Leave Early</span>
              </button>
            </div>
          )}
        </div>

        {/* Daily "Are You Free Today?" Time Manager Card (Section 3.6) */}
        <div
          data-testid="coach-daily-planner"
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-500" />
                <span>Are You Free Today? Daily Plan Builder</span>
              </h3>
              <p className="text-[11px] font-sans text-slate-500 mt-0.5">
                Tap your available hours today (3h normal baseline, 6h+ under extreme lock-in). Respects life constraints &amp; sleep.
              </p>
            </div>
            {todaySchedule && todaySchedule.blocks?.length > 0 && (
              <button
                type="button"
                onClick={() => handleProposeReplan(false)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 text-[10px] font-bold flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Re-Plan</span>
              </button>
            )}
          </div>

          {/* Tappable Quick Presets */}
          <div className="flex flex-wrap gap-2">
            {FREE_HOURS_PRESETS.map((p) => {
              const active = isFreeToday === p.free && Number(selectedHours) === p.hours;
              return (
                <button
                  key={p.label}
                  type="button"
                  data-testid={`preset-hours-${p.hours}`}
                  onClick={() => {
                    setIsFreeToday(p.free);
                    setSelectedHours(p.hours);
                    handlePlanDay(p.hours, p.free);
                  }}
                  disabled={planning}
                  className={`px-3 py-1.5 rounded-xl border font-bold text-[11px] transition-all ${
                    active
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:border-sky-400'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Hours Today</label>
              <input
                type="number"
                step={0.5}
                min={0}
                max={14}
                value={selectedHours}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSelectedHours(v);
                  setIsFreeToday(v > 0);
                }}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Start (HH:mm)</label>
              <input
                type="text"
                value={startTimePref}
                onChange={(e) => setStartTimePref(e.target.value)}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Energy (1–10)</label>
              <input
                type="number"
                min={1}
                max={10}
                value={energyRating}
                onChange={(e) => setEnergyRating(Number(e.target.value || 7))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
          </div>

          <button
            type="button"
            data-testid="plan-day-btn"
            disabled={planning}
            onClick={() => handlePlanDay(selectedHours, isFreeToday)}
            className="w-full py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-bold uppercase tracking-wider disabled:opacity-50"
          >
            {planning ? 'Updating Schedule...' : 'Build / Update Today’s Blocks'}
          </button>

          {/* Planned Blocks Timeline */}
          {todaySchedule && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] font-sans text-slate-500">{todaySchedule.coachNote}</p>
              {todaySchedule.blocks?.length === 0 ? (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 text-[11px] font-sans text-slate-500">
                  No heavy blocks scheduled for today. Rest cleanly or tap an availability preset above if time frees up.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {todaySchedule.blocks.map((blk) => (
                    <div
                      key={blk.blockId}
                      data-testid="planned-block-item"
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              blk.type === 'building'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'bg-sky-500/15 text-sky-500'
                            }`}
                          >
                            {blk.type}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {blk.startTime}–{blk.endTime} ({blk.durationMin}m)
                          </span>
                          {blk.status === 'completed' && (
                            <span className="text-[10px] font-bold text-emerald-500 uppercase">Done</span>
                          )}
                        </div>
                        <div className="font-sans font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                          {blk.title}
                        </div>
                      </div>
                      {blk.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleLaunchMode(blk.type, blk)}
                          className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold shrink-0"
                        >
                          Launch
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Specific Completion Feedback + Adaptive Pattern Detection (Section 3.6) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div
          data-testid="coach-feedback-card"
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-500" />
              <span>Specific Mentor Session Feedback</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              Today: {overview?.todayLedgerSummary?.hoursLearned || 0}h Learn / {overview?.todayLedgerSummary?.hoursBuilt || 0}h Build
            </span>
          </div>

          {!latestFeedback ? (
            <p className="font-sans text-slate-500">
              Finish a timed block or log an early exit — I will reflect exact minutes, topic/project deliverables, and adjusted cadence back to you here.
            </p>
          ) : (
            <div className="space-y-2 font-sans">
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                {latestFeedback.headline}
              </h4>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {latestFeedback.message}
              </p>
              {latestFeedback.nextStep && (
                <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20 text-sky-600 dark:text-sky-400 text-[11px]">
                  <strong>Recommended Next:</strong> {latestFeedback.nextStep}
                </div>
              )}
            </div>
          )}
        </div>

        <div
          data-testid="coach-patterns-card"
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold uppercase text-slate-500 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-500" />
              <span>Pattern Detection &amp; Adaptive Cadence</span>
            </span>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500">
              {stats.completionRate ?? 100}% Completion ({stats.totalSessions ?? 0} sessions)
            </span>
          </div>

          {rec && (
            <div className="p-3 rounded-xl border border-sky-500/30 bg-sky-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-sans text-[11px] text-slate-700 dark:text-slate-200">
                <strong>Recommended Cadence:</strong> {rec.learnMin}m Learn -&gt; {rec.buildMin}m Build ({rec.dailyHours}h/day). {rec.reason}
              </div>
              <button
                type="button"
                data-testid="apply-adaptation-btn"
                onClick={handleApplyRecommendedAdaptation}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-[10px] shrink-0"
              >
                Apply Adaptation
              </button>
            </div>
          )}

          {patterns.length === 0 ? (
            <p className="font-sans text-slate-500">
              No early-abandonment or burnout slump patterns detected yet. Baseline 1h Learn + 2h Build holds cleanly.
            </p>
          ) : (
            <div className="space-y-2">
              {patterns.map((p) => (
                <div
                  key={p.id}
                  data-testid={`coach-pattern-${p.id}`}
                  className={`p-3 rounded-xl border text-[11px] font-sans space-y-0.5 ${
                    p.severity === 'warning'
                      ? 'border-rose-500/30 bg-rose-500/5'
                      : p.severity === 'positive'
                      ? 'border-emerald-500/30 bg-emerald-500/5'
                      : 'border-amber-500/30 bg-amber-500/5'
                  }`}
                >
                  <div className="font-bold text-slate-900 dark:text-white">{p.title}</div>
                  <div className="text-slate-500">{p.evidence}</div>
                  <div className="text-sky-600 dark:text-sky-400">
                    <strong>Adaptation:</strong> {p.suggestedAdaptation}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
