import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Heart,
  Moon,
  Zap,
  Activity,
  AlertTriangle,
  X,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  PhoneCall,
  Clock,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const MOOD_LEVELS = [
  { val: 1, label: 'Depleted', desc: 'Heavy / struggling', color: 'text-red-500 border-red-500/30 bg-red-500/10' },
  { val: 2, label: 'Low', desc: 'Fatigued / muted', color: 'text-amber-500 border-amber-500/30 bg-amber-500/10' },
  { val: 3, label: 'Steady', desc: 'Balanced / calm', color: 'text-blue-500 border-blue-500/30 bg-blue-500/10' },
  { val: 4, label: 'High', desc: 'Focused / driven', color: 'text-emerald-500 border-emerald-500/30 bg-emerald-500/10' },
  { val: 5, label: 'Peak', desc: 'Unstoppable / sharp', color: 'text-purple-500 border-purple-500/30 bg-purple-500/10' },
];

const BODY_AREAS = [
  { key: 'wrists', label: 'Wrists' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'elbows', label: 'Elbows' },
  { key: 'chest', label: 'Chest' },
  { key: 'upper_back', label: 'Upper Back' },
  { key: 'lower_back', label: 'Lower Back' },
  { key: 'core', label: 'Core / Abs' },
  { key: 'legs', label: 'Quads / Hamstrings' },
  { key: 'knees', label: 'Knees' },
  { key: 'hips', label: 'Hips / Glutes' },
];

export const DailyCheckInModal = ({ isOpen, onClose, onCheckInComplete, existingLog = null }) => {
  const toast = useToast();
  const previouslyFocusedElementRef = useRef(null);
  const modalDialogRef = useRef(null);

  const [mood, setMood] = useState(existingLog?.mood || 3);
  const [energy, setEnergy] = useState(existingLog?.energy || 3);
  const [sleepHours, setSleepHours] = useState(existingLog?.sleepHours || 7.5);
  const [sorenessAreas, setSorenessAreas] = useState(existingLog?.sorenessAreas || []);
  const [sorenessSeverity, setSorenessSeverity] = useState(existingLog?.sorenessSeverity || 'none');
  const [painReported, setPainReported] = useState(existingLog?.painReported || false);
  const [painLocation, setPainLocation] = useState(existingLog?.painLocation || 'none');
  const [painSeverity, setPainSeverity] = useState(existingLog?.painSeverity || 'none');
  const [stress, setStress] = useState(existingLog?.stress || 3);
  const [notes, setNotes] = useState(existingLog?.notes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [safetyResponse, setSafetyResponse] = useState(null);

  // Re-sync local form state cleanly whenever modal opens or existingLog updates
  useEffect(() => {
    if (!isOpen) return;
    setMood(existingLog?.mood ?? 3);
    setEnergy(existingLog?.energy ?? 3);
    setSleepHours(existingLog?.sleepHours ?? 7.5);
    setSorenessAreas(
      Array.isArray(existingLog?.sorenessAreas)
        ? existingLog.sorenessAreas.map((a) => (a === 'back' ? 'upper_back' : a))
        : []
    );
    setSorenessSeverity(existingLog?.sorenessSeverity || 'none');
    setPainReported(Boolean(existingLog?.painReported));
    setPainLocation(existingLog?.painLocation === 'back' ? 'upper_back' : existingLog?.painLocation || 'none');
    setPainSeverity(existingLog?.painSeverity || 'none');
    setStress(existingLog?.stress ?? 3);
    setNotes(existingLog?.notes || '');
    setSafetyResponse(null);
  }, [isOpen, existingLog]);

  // Background scroll locking & focus restoration
  useEffect(() => {
    if (!isOpen) return;

    previouslyFocusedElementRef.current = document.activeElement;

    const originalOverflow = document.body.style.overflow;
    const originalPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    // Immediate auto-focus first interactive element or close button
    const focusFirst = () => {
      if (modalDialogRef.current) {
        const focusable = Array.from(
          modalDialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0);
        if (focusable.length > 0) {
          focusable[0].focus();
        }
      }
    };
    const animId = requestAnimationFrame(focusFirst);

    return () => {
      cancelAnimationFrame(animId);
      document.body.style.overflow = originalOverflow;
      document.body.style.paddingRight = originalPaddingRight;
      if (previouslyFocusedElementRef.current && previouslyFocusedElementRef.current.focus) {
        previouslyFocusedElementRef.current.focus();
      }
    };
  }, [isOpen]);

  // Escape key handler & focus trapping
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab') {
        if (!modalDialogRef.current) return;
        const focusable = Array.from(
          modalDialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0);

        if (focusable.length === 0) return;

        const firstElement = focusable[0];
        const lastElement = focusable[focusable.length - 1];

        if (!modalDialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          firstElement.focus();
          return;
        }

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleSorenessArea = (areaKey) => {
    setSorenessAreas((prev) =>
      prev.includes(areaKey) ? prev.filter((a) => a !== areaKey) : [...prev, areaKey]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      const res = await api.post('/bodyweight/wellbeing/checkin', {
        mood,
        energy,
        sleepHours: Number(sleepHours),
        sorenessAreas: sorenessAreas.length > 0 ? sorenessAreas : ['none'],
        sorenessSeverity,
        painReported: painSeverity !== 'none',
        painLocation,
        painSeverity,
        stress,
        notes,
      });

      if (res.data.data?.safetyEscalated) {
        setSafetyResponse(res.data.data.safetyResponse);
        toast.error('Emergency mental health guardrail activated. Training paused.');
      } else {
        toast.success(res.data.message || 'Daily check-in logged and training intensity calibrated.');
        if (onCheckInComplete) onCheckInComplete(res.data.data);
        onClose();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to submit check-in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-md overflow-hidden"
      onClick={onClose}
    >
      <div
        ref={modalDialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkin-modal-title"
        aria-describedby="checkin-modal-desc"
        className="w-full max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl text-xs overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Safety Escalation Overlay if Triggered */}
        {safetyResponse ? (
          <div className="flex flex-col h-full max-h-full overflow-hidden">
            <header className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-red-500/20 bg-red-500/5">
              <div className="flex items-center gap-2 font-bold text-sm text-red-600 dark:text-red-400">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <span id="checkin-modal-title">{safetyResponse.headline}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 [scrollbar-width:thin] [-webkit-overflow-scrolling:touch]">
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-900 dark:text-red-300">
                <p id="checkin-modal-desc" className="leading-relaxed text-xs">{safetyResponse.message}</p>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <PhoneCall className="w-4 h-4 text-emerald-500 shrink-0" />
                  Free 24/7 Confidential Crisis Resources:
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {safetyResponse.localHelplines.map((h, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <strong className="text-slate-900 dark:text-white text-xs">{h.name}</strong>
                        <span className="text-[10px] text-slate-400">{h.country}</span>
                      </div>
                      <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                        {h.contact}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{h.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <footer className="shrink-0 flex items-center justify-end px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold hover:opacity-90 transition-opacity text-xs"
              >
                Close & Take Rest
              </button>
            </footer>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col h-full max-h-full overflow-hidden">
            {/* 1. FIXED HEADER */}
            <header className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm z-10">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 id="checkin-modal-title" className="font-bold text-sm text-slate-900 dark:text-white truncate">
                    Daily Biometric & Wellbeing Check-In
                  </h3>
                  <p id="checkin-modal-desc" className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Takes 20 seconds. Deterministically tunes today's calisthenic volume.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Check-In Modal"
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            {/* 2. SCROLLABLE BODY */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 [scrollbar-width:thin] [-webkit-overflow-scrolling:touch]">
              {/* 1. Mood Rating */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 text-xs">
                  <Heart className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  Current Mood & Cognitive Space
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {MOOD_LEVELS.map((m) => (
                    <button
                      key={m.val}
                      type="button"
                      data-testid={`mood-btn-${m.val}`}
                      onClick={() => setMood(m.val)}
                      className={`min-h-[44px] p-2 rounded-xl border text-center transition-all flex flex-col items-center justify-center ${
                        mood === m.val
                          ? `${m.color} ring-2 ring-orange-500/20 font-bold shadow-sm`
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-sm font-bold leading-none mb-0.5">{m.val}</div>
                      <div className="text-[10px] truncate max-w-full">{m.label}</div>
                    </button>
                  ))}
                </div>
                {mood <= 2 && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 italic">
                    Note: Low mood detected. Drill Instructor will stay strictly silent; session volume eased.
                  </p>
                )}
              </div>

              {/* 2. Energy & Sleep */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                {/* Energy Level */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 text-xs">
                    <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    Physical Energy (1-5)
                  </label>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        data-testid={`energy-btn-${lvl}`}
                        onClick={() => setEnergy(lvl)}
                        className={`min-h-[40px] flex-1 py-1.5 rounded-lg border font-bold text-xs transition-all flex items-center justify-center ${
                          energy === lvl
                            ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-2 ring-amber-500/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sleep Hours */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 text-xs">
                    <Moon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    Sleep: <span className="font-mono text-orange-600 dark:text-orange-400 font-bold ml-1">{sleepHours} hrs</span>
                  </label>
                  <input
                    type="range"
                    min="3"
                    max="12"
                    step="0.5"
                    value={sleepHours}
                    onChange={(e) => setSleepHours(Number(e.target.value))}
                    className="w-full accent-orange-600 h-6"
                  />
                  {sleepHours < 6 && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400">
                      &lt; 6 hrs sleep triggers automatic 20% volume reduction to protect CNS.
                    </p>
                  )}
                </div>
              </div>

              {/* 3. Joint Soreness */}
              <div className="space-y-1.5 pt-1">
                <label className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 text-xs">
                  <Activity className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  Muscular Soreness / Tightness (Select all that apply)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {BODY_AREAS.map((area) => (
                    <button
                      key={area.key}
                      type="button"
                      data-testid={`soreness-btn-${area.key}`}
                      onClick={() => toggleSorenessArea(area.key)}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-all flex items-center justify-center ${
                        sorenessAreas.includes(area.key)
                          ? 'border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {area.label}
                    </button>
                  ))}
                </div>

                {/* Soreness Severity & Stress Level */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-900 dark:text-white text-xs block">
                      Soreness Intensity
                    </label>
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { key: 'none', label: 'None' },
                        { key: 'mild', label: 'Mild' },
                        { key: 'moderate', label: 'Mod' },
                        { key: 'severe', label: 'Heavy' },
                      ].map((sev) => (
                        <button
                          key={sev.key}
                          type="button"
                          data-testid={`soreness-sev-${sev.key}`}
                          onClick={() => setSorenessSeverity(sev.key)}
                          className={`min-h-[34px] rounded-lg border text-[11px] font-bold transition-all ${
                            sorenessSeverity === sev.key
                              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {sev.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-900 dark:text-white text-xs block">
                      Daily Stress Load (1-5)
                    </label>
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          data-testid={`stress-btn-${lvl}`}
                          onClick={() => setStress(lvl)}
                          className={`min-h-[34px] flex-1 rounded-lg border font-bold text-xs transition-all ${
                            stress === lvl
                              ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 ring-2 ring-indigo-500/20'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                    {stress >= 4 && (
                      <p className="text-[10px] text-amber-600 dark:text-amber-400">
                        High stress detected: +10% recovery buffer applied automatically.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 4. Sharp Pain / Joint Distress Warning Toggle */}
              <div className="p-3.5 rounded-xl border border-red-500/20 bg-red-500/5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5 text-xs">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Sharp Pain or Joint Pinching Present?
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      data-testid="pain-btn-none"
                      onClick={() => {
                        setPainSeverity('none');
                        setPainReported(false);
                        setPainLocation('none');
                      }}
                      className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-bold transition-all flex items-center justify-center ${
                        painSeverity === 'none'
                          ? 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                          : 'border-transparent text-slate-400'
                      }`}
                    >
                      None
                    </button>
                    <button
                      type="button"
                      data-testid="pain-btn-mild"
                      onClick={() => {
                        setPainSeverity('mild');
                        setPainReported(true);
                      }}
                      className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-bold transition-all flex items-center justify-center ${
                        painSeverity === 'mild'
                          ? 'bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                          : 'border-transparent text-slate-400'
                      }`}
                    >
                      Mild
                    </button>
                    <button
                      type="button"
                      data-testid="pain-btn-sharp"
                      onClick={() => {
                        setPainSeverity('sharp');
                        setPainReported(true);
                      }}
                      className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-bold transition-all flex items-center justify-center ${
                        painSeverity === 'sharp'
                          ? 'bg-red-600 border-red-600 text-white shadow-sm'
                          : 'border-transparent text-slate-400'
                      }`}
                    >
                      Sharp (Alert)
                    </button>
                  </div>
                </div>

                {painSeverity !== 'none' && (
                  <div className="flex items-center gap-2 pt-1 text-[11px]">
                    <span className="text-slate-400">Location:</span>
                    <select
                      value={painLocation}
                      onChange={(e) => setPainLocation(e.target.value)}
                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    >
                      <option value="none">Select joint/muscle</option>
                      {BODY_AREAS.map((a) => (
                        <option key={a.key} value={a.key}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* 5. Optional Trainee Notes */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Optional Wellbeing Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any cognitive friction, physical twinges, or context for the day..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 resize-none"
                />
              </div>
            </div>

            {/* 3. FIXED FOOTER */}
            <footer className="shrink-0 flex items-center justify-end gap-3 px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-sm z-10">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Skip for Now
              </button>
              <button
                type="submit"
                data-testid="submit-checkin-btn"
                disabled={isSubmitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold transition-all shadow-sm flex items-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <span>Calibrating...</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Save Check-In & Calibrate</span>
                  </>
                )}
              </button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default DailyCheckInModal;
