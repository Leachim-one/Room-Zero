import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  Dumbbell,
  Play,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Flame,
  Clock,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  TrendingUp,
  Award,
  Layers,
  Zap,
  Info,
  Check,
  Pause,
  Shuffle,
  SkipForward,
} from 'lucide-react';

const MUSCLE_GROUPS = [
  { key: 'chest', label: 'Chest (Push-Ups)' },
  { key: 'abs', label: 'Abs & Core' },
  { key: 'back', label: 'Back & Pulling' },
  { key: 'shoulders', label: 'Shoulders & Overhead' },
  { key: 'legs', label: 'Legs & Quads' },
  { key: 'glutes', label: 'Glutes & Posterior' },
  { key: 'triceps', label: 'Triceps' },
  { key: 'biceps', label: 'Biceps & Arms' },
  { key: 'conditioning', label: 'Conditioning' },
];

export const BodyweightPage = () => {
  const toast = useToast();
  const [viewMode, setViewMode] = useState('planner'); // 'planner' | 'player' | 'stats'
  const [scheduleData, setScheduleData] = useState(null);
  const [selectedMuscle, setSelectedMuscle] = useState('chest');
  const [activeSession, setActiveSession] = useState(null);
  const [currentExIdx, setCurrentExIdx] = useState(0);
  const [currentSetIdx, setCurrentSetIdx] = useState(0);

  // Player state
  const [repInput, setRepInput] = useState(10);
  const [holdInput, setHoldInput] = useState(0);
  const [setRpe, setSetRpe] = useState(7);
  const [overallRpe, setOverallRpe] = useState(7);
  const [sessionNotes, setSessionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [workoutResult, setWorkoutResult] = useState(null);

  // Rest timer
  const [restTimeRemaining, setRestTimeRemaining] = useState(0);
  const [isRestActive, setIsRestActive] = useState(false);
  const restIntervalRef = useRef(null);

  // Hold timer (for isometric exercises)
  const [holdTimerActive, setHoldTimerActive] = useState(false);
  const [holdTimeRemaining, setHoldTimeRemaining] = useState(0);
  const holdIntervalRef = useRef(null);

  // Analytics & PRs
  const [analytics, setAnalytics] = useState(null);

  // Fetch Weekly Schedule & Planner
  const fetchSchedule = async () => {
    try {
      const res = await api.get('/bodyweight/schedule');
      setScheduleData(res.data.data);
      if (res.data.data?.todaySchedule?.muscleGroup !== 'rest') {
        setSelectedMuscle(res.data.data?.todaySchedule?.muscleGroup || 'chest');
      }
    } catch (err) {
      console.warn('Failed to load bodyweight schedule:', err);
    }
  };

  // Fetch Analytics & PRs
  const fetchAnalytics = async () => {
    try {
      const res = await api.get('/bodyweight/stats');
      setAnalytics(res.data.data);
    } catch (err) {
      console.warn('Failed to load bodyweight stats:', err);
    }
  };

  useEffect(() => {
    fetchSchedule();
    fetchAnalytics();
  }, []);

  // Generate & Launch Workout Session
  const handleLaunchSession = async (muscle = selectedMuscle) => {
    try {
      setWorkoutResult(null);
      const res = await api.get(`/bodyweight/session/generate?muscleGroup=${muscle}`);
      const session = res.data.data;
      setActiveSession(session);
      setCurrentExIdx(0);
      setCurrentSetIdx(0);

      // Pre-fill first exercise set target
      const firstEx = session.exercises[0];
      if (firstEx) {
        setRepInput(firstEx.sets[0]?.targetReps || 10);
        setHoldInput(firstEx.sets[0]?.targetHoldSec || 0);
        setHoldTimeRemaining(firstEx.sets[0]?.targetHoldSec || 0);
      }

      setViewMode('player');
      toast.info(`Commencing ${session.programName}`);
    } catch (err) {
      toast.error(err.message || 'Failed to generate workout session');
    }
  };

  // Start Rest Timer
  const startRestTimer = (seconds = 60) => {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    setRestTimeRemaining(seconds);
    setIsRestActive(true);

    restIntervalRef.current = setInterval(() => {
      setRestTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(restIntervalRef.current);
          setIsRestActive(false);
          toast.success('Rest concluded. Next set ready.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Start Hold Timer for Isometrics
  const toggleHoldTimer = (targetSec = 30) => {
    if (holdTimerActive) {
      clearInterval(holdIntervalRef.current);
      setHoldTimerActive(false);
      return;
    }

    if (holdTimeRemaining <= 0) {
      setHoldTimeRemaining(targetSec);
    }

    setHoldTimerActive(true);
    holdIntervalRef.current = setInterval(() => {
      setHoldTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(holdIntervalRef.current);
          setHoldTimerActive(false);
          setHoldInput(targetSec);
          toast.success('Isometric hold target reached!');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Log Current Set & Advance
  const handleCompleteSet = () => {
    if (!activeSession) return;
    const exercisesCopy = [...activeSession.exercises];
    const ex = exercisesCopy[currentExIdx];
    const currentSet = ex.sets[currentSetIdx];

    currentSet.actualReps = ex.isIsometric ? 0 : Number(repInput) || 0;
    currentSet.actualHoldSec = ex.isIsometric ? Number(holdInput) || 0 : 0;
    currentSet.rpe = Number(setRpe) || 7;
    currentSet.completed = true;

    setActiveSession({ ...activeSession, exercises: exercisesCopy });

    // Check if more sets remain in this exercise
    if (currentSetIdx + 1 < ex.sets.length) {
      setCurrentSetIdx((prev) => prev + 1);
      const nextSet = ex.sets[currentSetIdx + 1];
      setRepInput(nextSet.targetReps);
      setHoldInput(nextSet.targetHoldSec);
      setHoldTimeRemaining(nextSet.targetHoldSec);
      startRestTimer(ex.defaultRestSec || 60);
    } else if (currentExIdx + 1 < exercisesCopy.length) {
      // Advance to next exercise
      const nextExIdx = currentExIdx + 1;
      setCurrentExIdx(nextExIdx);
      setCurrentSetIdx(0);
      const nextEx = exercisesCopy[nextExIdx];
      setRepInput(nextEx.sets[0]?.targetReps || 10);
      setHoldInput(nextEx.sets[0]?.targetHoldSec || 0);
      setHoldTimeRemaining(nextEx.sets[0]?.targetHoldSec || 0);
      startRestTimer(90); // slightly longer rest between different exercises
      toast.info(`Exercise completed. Next up: ${nextEx.name}`);
    } else {
      toast.success('All exercises and sets completed! Ready to commit session.');
    }
  };

  // Swap Exercise Variation (Easier or Harder)
  const handleSwapVariation = async (direction = 'easier') => {
    if (!activeSession) return;
    const currentEx = activeSession.exercises[currentExIdx];

    try {
      const res = await api.post('/bodyweight/session/swap', {
        exerciseKey: currentEx.exerciseKey,
        direction,
      });

      const replacement = res.data.data;
      if (replacement.key === currentEx.exerciseKey) {
        toast.info(
          direction === 'easier'
            ? 'Already at the baseline progression step.'
            : 'Already at the maximum progression step in this chain.'
        );
        return;
      }

      const exercisesCopy = [...activeSession.exercises];
      exercisesCopy[currentExIdx] = {
        ...currentEx,
        exerciseId: replacement._id,
        exerciseKey: replacement.key,
        name: replacement.name,
        tier: replacement.tier,
        isIsometric: replacement.isIsometric,
        cues: replacement.cues,
        commonMistakes: replacement.commonMistakes,
        safety: replacement.safety,
        progressionOrder: replacement.progressionOrder,
        swappedFrom: currentEx.exerciseKey,
      };

      setActiveSession({ ...activeSession, exercises: exercisesCopy });
      toast.success(`Swapped to ${replacement.name} (${replacement.tier}).`);
    } catch (err) {
      toast.error('Failed to swap variation');
    }
  };

  // Submit Workout Session
  const handleSubmitSession = async () => {
    if (!activeSession) return;
    setIsSubmitting(true);

    try {
      const res = await api.post('/bodyweight/session/submit', {
        muscleGroup: activeSession.muscleGroup,
        programName: activeSession.programName,
        durationMin: activeSession.targetDurationMin,
        exercises: activeSession.exercises,
        overallRPE: overallRpe,
        notes: sessionNotes,
      });

      setWorkoutResult(res.data.data);
      toast.success('Workout session logged! Dashboard habit checklist auto-completed.');
      fetchSchedule();
      fetchAnalytics();
    } catch (err) {
      toast.error(err.message || 'Failed to submit workout');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentEx = activeSession?.exercises[currentExIdx];
  const currentSet = currentEx?.sets[currentSetIdx];
  const isLastSet =
    activeSession &&
    currentExIdx === activeSession.exercises.length - 1 &&
    currentSetIdx === currentEx.sets.length - 1;

  return (
    <div className="space-y-8 animate-fade-in font-mono">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
              Module 04 // Body Forge
            </span>
            <span className="text-xs text-slate-400">Zero Equipment Progressive Calisthenics</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
            Body Forge // Calisthenic Overload
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl mt-1 font-sans">
            Progressive zero-equipment bodyweight training built around your Lagos internship
            schedule. Auto-completes your daily habit checklist upon logging.
          </p>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('planner')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              viewMode === 'planner'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            📅 Weekly Split
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeSession) setViewMode('player');
              else handleLaunchSession(selectedMuscle);
            }}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              viewMode === 'player'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            🏋️ Workout Chamber
          </button>
          <button
            type="button"
            onClick={() => setViewMode('stats')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              viewMode === 'stats'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            📊 PRs & Volume
          </button>
        </div>
      </div>

      {/* Safety Guardrail Banner */}
      <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        <div className="space-y-0.5 font-sans">
          <span className="font-bold uppercase tracking-wider block font-mono">
            Safety & Biomechanical Guardrail
          </span>
          <p className="leading-relaxed text-[11px] opacity-90">
            Stop immediately if you experience sharp or stabbing joint pain. The Crucible pushes
            intense muscular effort, never reckless joint strain. Sunday is a mandatory full rest
            day for central nervous system restoration.
          </p>
        </div>
      </div>

      {/* ========================================================= */}
      {/* VIEW 1: WEEKLY PLANNER & MUSCLE PROGRAM SELECTOR */}
      {/* ========================================================= */}
      {viewMode === 'planner' && (
        <div className="space-y-6">
          {/* Today's Mission Card */}
          {scheduleData?.todaySchedule && (
            <div className="p-6 rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-500/10 via-transparent to-transparent bg-white dark:bg-[#0c1220] shadow-card space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-orange-500/20 text-orange-600 dark:text-orange-400">
                      Today's Assignment // {scheduleData.todaySchedule.dayName}
                    </span>
                    {scheduleData.todaySchedule.isInternshipDay && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                        Internship Day (Condensed)
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                    {scheduleData.todaySchedule.sessionType}
                  </h2>
                  <p className="text-xs text-slate-500 font-sans">
                    {scheduleData.todaySchedule.tagline}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right text-xs">
                    <span className="text-slate-400 block text-[10px] uppercase">Duration</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      ~{scheduleData.todaySchedule.targetDurationMin} min
                    </span>
                  </div>

                  {scheduleData.todaySchedule.focus !== 'rest' ? (
                    <button
                      type="button"
                      onClick={() => handleLaunchSession(scheduleData.todaySchedule.muscleGroup)}
                      className="py-2.5 px-5 rounded-xl bg-orange-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-orange-500 flex items-center gap-2 shadow-sm"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Launch Session</span>
                    </button>
                  ) : (
                    <span className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold text-xs uppercase">
                      Mandatory Rest Day
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 7-Day Internship Calibrated Calendar */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Calendar className="w-4 h-4 text-orange-500" />
                <span>Internship Schedule Matrix (Lagos Protocol)</span>
              </h3>
              <span className="text-xs text-slate-400">Adaptive Weekly Rhythm</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
              {scheduleData?.schedule?.map((item) => (
                <div
                  key={item.dayIndex}
                  className={`p-3.5 rounded-xl border text-xs flex flex-col justify-between transition-all ${
                    item.isToday
                      ? 'border-orange-500 bg-orange-500/5 ring-1 ring-orange-500 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-black text-xs uppercase text-slate-900 dark:text-white">
                        {item.dayName.slice(0, 3)}
                      </span>
                      {item.isToday && (
                        <span className="w-2 h-2 rounded-full bg-orange-500 animate-ping"></span>
                      )}
                    </div>
                    <span className="font-bold text-[11px] block text-orange-600 dark:text-orange-400 truncate">
                      {item.sessionType.split(' ')[0]}
                    </span>
                    <span className="text-[10px] text-slate-400 block font-sans">
                      {item.targetDurationMin} min
                    </span>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-200/60 dark:border-slate-800/60 text-[10px]">
                    {item.isCompleted ? (
                      <span className="text-emerald-500 font-bold flex items-center gap-1">
                        <Check className="w-3 h-3" /> Done
                      </span>
                    ) : item.focus === 'rest' ? (
                      <span className="text-slate-400 italic">Rest & Mobility</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleLaunchSession(item.muscleGroup)}
                        className="text-orange-500 hover:underline font-bold"
                      >
                        Start →
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Muscle-Group Selector for Targeted Custom Workouts */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider">
                Select Muscle-Group Focus Program
              </h3>
              <p className="text-xs text-slate-500 font-sans mt-0.5">
                Pick any calisthenic discipline. The adaptive engine calibrates progression tier
                (Beginner to Elite) automatically.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3">
              {MUSCLE_GROUPS.map((mg) => (
                <button
                  key={mg.key}
                  type="button"
                  onClick={() => {
                    setSelectedMuscle(mg.key);
                    handleLaunchSession(mg.key);
                  }}
                  className={`p-4 rounded-xl border text-left transition-all hover:border-orange-500/50 hover:shadow-sm ${
                    selectedMuscle === mg.key
                      ? 'border-orange-500 bg-orange-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                  }`}
                >
                  <span className="font-bold text-xs text-slate-900 dark:text-white block">
                    {mg.label}
                  </span>
                  <span className="text-[10px] text-slate-400 font-sans block mt-1">
                    Zero equipment progression chain
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 2: WORKOUT PLAYER CHAMBER */}
      {/* ========================================================= */}
      {viewMode === 'player' && activeSession && (
        <div className="space-y-6">
          {/* Post-Workout Completion Summary Modal */}
          {workoutResult && (
            <div className="p-6 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-xs space-y-4 shadow-card">
              <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
                <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  <span>Workout Logged // Crucible Auto-Completed</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold uppercase">
                  Adaptive Overload Saved
                </span>
              </div>

              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 font-sans">
                {workoutResult.message}
              </p>

              {workoutResult.newPRs?.length > 0 && (
                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-1">
                  <span className="font-bold text-amber-600 dark:text-amber-400 uppercase text-[11px] flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    <span>New Personal Records Set!</span>
                  </span>
                  {workoutResult.newPRs.map((pr, i) => (
                    <div key={i} className="text-slate-700 dark:text-slate-300">
                      • <strong>{pr.exercise}</strong>: {pr.value} {pr.metric === 'reps' ? 'reps' : 'seconds hold'}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setViewMode('planner')}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold uppercase text-xs"
                >
                  Return to Planner
                </button>
              </div>
            </div>
          )}

          {!workoutResult && currentEx && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-card space-y-6">
              {/* Exercise Header & Progress */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-orange-500/20 text-orange-600 dark:text-orange-400">
                      Exercise {currentExIdx + 1} of {activeSession.exercises.length}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-400">
                      Tier: {currentEx.tier}
                    </span>
                    {currentEx.equipment === 'optional' && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                        Improvised Table/Towel (Optional)
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                    {currentEx.name}
                  </h2>
                </div>

                {/* Progression Variation Swapper */}
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => handleSwapVariation('easier')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-slate-600 dark:text-slate-400"
                    title="Swap to easier progression variation"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Easier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwapVariation('harder')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-slate-600 dark:text-slate-400"
                    title="Swap to harder progression variation"
                  >
                    <span>Harder</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Form Cues & Common Mistakes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                  <span className="font-bold uppercase tracking-wider text-slate-400 block font-mono text-[10px]">
                    Form Execution Checkpoints
                  </span>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {currentEx.cues?.map((cue, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-orange-500 font-bold">•</span>
                        <span>{cue}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                  <span className="font-bold uppercase tracking-wider text-slate-400 block font-mono text-[10px]">
                    Mistakes to Avoid
                  </span>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {currentEx.commonMistakes?.map((m, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-rose-500 font-bold">×</span>
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                  {currentEx.safety && (
                    <p className="pt-1 text-[11px] text-amber-600 dark:text-amber-400 italic">
                      Safety: {currentEx.safety}
                    </p>
                  )}
                </div>
              </div>

              {/* Current Set & Execution Inputs */}
              <div className="p-5 rounded-xl border border-orange-500/30 bg-orange-500/5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase text-slate-700 dark:text-slate-300 font-mono">
                    Set {currentSetIdx + 1} of {currentEx.sets.length} Target:{' '}
                    {currentEx.isIsometric
                      ? `${currentSet?.targetHoldSec}s Hold`
                      : `${currentSet?.targetReps} Reps`}
                  </span>

                  {/* Isometric Timer Trigger */}
                  {currentEx.isIsometric && (
                    <button
                      type="button"
                      onClick={() => toggleHoldTimer(currentSet?.targetHoldSec || 30)}
                      className={`px-3 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 uppercase transition-all ${
                        holdTimerActive
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'bg-orange-600 text-white'
                      }`}
                    >
                      {holdTimerActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>
                        {holdTimerActive
                          ? `Holding (${holdTimeRemaining}s)`
                          : `Start ${currentSet?.targetHoldSec}s Hold`}
                      </span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Reps or Hold Input */}
                  <div>
                    <label className="block text-[11px] text-slate-400 uppercase font-bold mb-1">
                      {currentEx.isIsometric ? 'Actual Hold (Seconds)' : 'Reps Completed'}
                    </label>
                    <input
                      type="number"
                      value={currentEx.isIsometric ? holdInput : repInput}
                      onChange={(e) =>
                        currentEx.isIsometric
                          ? setHoldInput(e.target.value)
                          : setRepInput(e.target.value)
                      }
                      className="w-full text-center py-3 text-2xl font-bold rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:border-orange-500 outline-none"
                    />
                  </div>

                  {/* RPE Selector (1 to 10) */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase font-bold mb-1">
                      <span>Rate of Perceived Exertion (RPE)</span>
                      <span className="text-orange-500 font-bold">{setRpe} / 10</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[6, 7, 8, 9, 10].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setSetRpe(num)}
                          className={`flex-1 py-3 rounded-lg border font-bold text-xs transition-all ${
                            setRpe === num
                              ? 'border-orange-500 bg-orange-600 text-white shadow-sm'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Log Set Action */}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleCompleteSet}
                    className="py-2.5 px-6 rounded-lg bg-orange-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-orange-500 flex items-center gap-2 shadow-sm"
                  >
                    <span>Log Set {currentSetIdx + 1}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Active Rest Countdown Bar */}
              {isRestActive && (
                <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300 text-xs flex items-center justify-between animate-pulse">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-sky-500" />
                    <span className="font-bold uppercase tracking-wider">
                      Rest Interval: {restTimeRemaining}s Remaining
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (restIntervalRef.current) clearInterval(restIntervalRef.current);
                      setIsRestActive(false);
                    }}
                    className="px-2.5 py-1 rounded bg-sky-600 text-white text-[10px] uppercase font-bold"
                  >
                    Skip Rest
                  </button>
                </div>
              )}

              {/* Session Finalization Section */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <span className="text-xs text-slate-400">
                  {isLastSet
                    ? 'All sets accounted for. Commit to record progress.'
                    : 'Log all sets or commit early if fatigue dictates.'}
                </span>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmitSession}
                  className="w-full sm:w-auto py-2.5 px-6 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-wider hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  <span>Finish & Commit Workout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 3: BODYWEIGHT PRS & MUSCLE VOLUME STATS */}
      {/* ========================================================= */}
      {viewMode === 'stats' && (
        <div className="space-y-6">
          {/* Summary Metric Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Workouts Completed
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {analytics?.totalSessionsCompleted || 0}
              </span>
              <span className="text-[10px] text-orange-500">Zero Equipment</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Total Reps Accumulated
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {analytics?.totalRepsAllTime || 0}
              </span>
              <span className="text-[10px] text-emerald-500 font-bold">Bodyweight Load</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Training Streak
              </span>
              <span className="text-2xl font-black text-amber-500 mt-1 block flex items-center gap-1">
                <Flame className="w-5 h-5 fill-current" />
                <span>{analytics?.streak || 0} Days</span>
              </span>
              <span className="text-[10px] text-slate-400">Consistent Effort</span>
            </div>
          </div>

          {/* Personal Records (PRs) */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Award className="w-4 h-4 text-orange-500" />
                <span>Calisthenic Personal Records (PRs)</span>
              </h3>
              <span className="text-xs text-slate-400">Peak Performance</span>
            </div>

            {analytics?.personalRecords?.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-4">
                No Personal Records recorded yet. Complete a workout session to establish baseline records.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {analytics?.personalRecords?.map((pr) => (
                  <div
                    key={pr._id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-xs flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white block">
                        {pr.exerciseName}
                      </span>
                      <span className="text-[10px] text-slate-400 uppercase">
                        {pr.muscleGroup}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="font-black text-lg text-orange-600 dark:text-orange-400 block font-mono">
                        {pr.value} {pr.metricType === 'reps' ? 'reps' : 'sec'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default BodyweightPage;
