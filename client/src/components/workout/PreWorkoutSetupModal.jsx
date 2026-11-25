import React, { useState, useEffect } from 'react';
import {
  Volume2,
  Play,
  X,
  Zap,
  Shield,
  Save,
} from 'lucide-react';
import voiceAudioService, { classifyVoiceQualityTier } from '../../services/voiceAudioService.js';
import { DEFAULT_GUIDED_SETTINGS } from '../../config/workoutVoiceConfig.js';

export default function PreWorkoutSetupModal({
  session,
  isOpen,
  mode = 'launch', // 'launch' | 'settings'
  onStart,
  onSaveOnly,
  onClose,
  rpeMode = 'quick',
  onChangeRpeMode,
}) {
  const initialSettings = voiceAudioService.getSettings() || DEFAULT_GUIDED_SETTINGS;

  const [voices, setVoices] = useState([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState(initialSettings.selectedVoiceURI || '');
  const [speechRate, setSpeechRate] = useState(initialSettings.speechRate ?? 1.05);
  const [speechVolume, setSpeechVolume] = useState(initialSettings.speechVolume ?? 1.0);
  const [repByRepVoice, setRepByRepVoice] = useState(initialSettings.repByRepVoice !== false);
  const [beepsEnabled, setBeepsEnabled] = useState(initialSettings.beepsEnabled !== false);
  const [cuesEnabled, setCuesEnabled] = useState(Boolean(initialSettings.cuesEnabled));
  const [wakeLockEnabled, setWakeLockEnabled] = useState(initialSettings.wakeLockEnabled !== false);
  const [manualModeOptIn, setManualModeOptIn] = useState(Boolean(initialSettings.manualModeOptIn));
  const [firstSetupSec, setFirstSetupSec] = useState(initialSettings.firstSetupSec ?? 10);
  const [transitionCountdownSec, setTransitionCountdownSec] = useState(
    initialSettings.transitionCountdownSec ?? 5
  );
  const [verbosity, setVerbosity] = useState(initialSettings.verbosity || 'minimal');
  const [localRpeMode, setLocalRpeMode] = useState(rpeMode);
  const [isTestingVoice, setIsTestingVoice] = useState(false);

  useEffect(() => {
    setLocalRpeMode(rpeMode);
  }, [rpeMode]);

  useEffect(() => {
    if (!isOpen) return;
    const latest = voiceAudioService.getSettings();
    setSpeechRate(latest.speechRate ?? 1.05);
    setSpeechVolume(latest.speechVolume ?? 1.0);
    setRepByRepVoice(latest.repByRepVoice !== false);
    setBeepsEnabled(latest.beepsEnabled !== false);
    setCuesEnabled(Boolean(latest.cuesEnabled));
    setWakeLockEnabled(latest.wakeLockEnabled !== false);
    setManualModeOptIn(Boolean(latest.manualModeOptIn));
    setFirstSetupSec(latest.firstSetupSec ?? 10);
    setTransitionCountdownSec(latest.transitionCountdownSec ?? 5);
    setVerbosity(latest.verbosity || 'minimal');
    if (latest.selectedVoiceURI) setSelectedVoiceURI(latest.selectedVoiceURI);
  }, [isOpen]);

  useEffect(() => {
    const updateVoices = () => {
      const vList = voiceAudioService.getAvailableVoices('en');
      setVoices(vList);
      if (vList.length > 0 && !selectedVoiceURI) {
        const defaultVoice = voiceAudioService.getBestHumanVoice('en') || vList[0];
        if (defaultVoice) {
          setSelectedVoiceURI(defaultVoice.voiceURI);
          voiceAudioService.setVoice(defaultVoice);
        }
      }
    };

    updateVoices();
    voiceAudioService.onVoicesChanged = updateVoices;
    return () => {
      if (voiceAudioService.onVoicesChanged === updateVoices) {
        voiceAudioService.onVoicesChanged = null;
      }
    };
  }, [selectedVoiceURI]);

  if (!isOpen) return null;

  const persistCurrentSettings = () => {
    return voiceAudioService.updateSettings({
      selectedVoiceURI,
      speechRate,
      speechVolume,
      repByRepVoice,
      beepsEnabled,
      cuesEnabled,
      wakeLockEnabled,
      manualModeOptIn,
      firstSetupSec,
      transitionCountdownSec,
      verbosity,
    });
  };

  const handleVoiceChange = (uri) => {
    setSelectedVoiceURI(uri);
    const chosen = voices.find((v) => v.voiceURI === uri);
    if (chosen) {
      voiceAudioService.setVoice(chosen);
    }
  };

  const handleTestVoice = () => {
    setIsTestingVoice(true);
    persistCurrentSettings();
    voiceAudioService.speak('Testing voice synthesis. Ready for guided training.', {
      state: 'SETTINGS',
      source: 'test_voice',
      onEnd: () => setIsTestingVoice(false),
    });
  };

  const handleSaveSettingsOnly = () => {
    const updated = persistCurrentSettings();
    onSaveOnly?.(updated);
    onClose?.();
  };

  const handleBeginWorkout = async () => {
    const updated = persistCurrentSettings();
    await voiceAudioService.unlockAudio({ requestWakeLock: wakeLockEnabled });
    onStart?.({
      ...updated,
      rpeMode: localRpeMode,
    });
  };

  const totalExercises = session?.exercises?.length || 0;
  const totalSets =
    session?.exercises?.reduce((acc, ex) => acc + (ex.sets?.length || 0), 0) || 0;
  const estimatedMin = session?.durationMin || Math.max(1, Math.round(totalSets * 2.1));

  return (
    <div
      data-testid="pre-workout-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in"
    >
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-2xl bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
              <Zap size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mono font-bold text-base text-slate-900 dark:text-white">
                  Guided Voice &amp; Timing Settings
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                  Hands-Free
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Configure Golden Script voice cadence, countdown timers &amp; alerts
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-pre-workout-modal"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {session && (
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase font-bold text-slate-400 block">
                    Session Target
                  </span>
                  <h3 className="text-base font-black text-slate-900 dark:text-white capitalize">
                    {session.programName || session.muscleGroup || 'Body Forge'} Workout
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono">
                  <div className="text-right">
                    <span className="text-slate-400 block text-[10px]">Volume</span>
                    <span className="font-bold text-orange-500">
                      {totalExercises} Ex • {totalSets} Sets
                    </span>
                  </div>
                  <div className="text-right border-l border-slate-200 dark:border-slate-800 pl-3">
                    <span className="text-slate-400 block text-[10px]">Estimated</span>
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      ~{estimatedMin} min
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {session.exercises?.map((ex, i) => (
                  <div
                    key={i}
                    className="px-2.5 py-1 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-1.5"
                  >
                    <span className="text-orange-500 font-bold">{i + 1}.</span>
                    <span className="text-slate-800 dark:text-slate-200">{ex.name}</span>
                    <span className="text-[10px] text-slate-400 font-sans">
                      ({ex.sets?.length} sets)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Voice & Audio Calibration */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Volume2 size={15} className="text-orange-500" />
                <span>Voice Synthesizer &amp; Cadence</span>
              </span>
              <button
                type="button"
                data-testid="test-voice-btn"
                onClick={handleTestVoice}
                disabled={isTestingVoice}
                className="px-3 py-1 rounded-xl border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 font-mono text-xs font-bold transition-all disabled:opacity-50"
              >
                {isTestingVoice ? 'Speaking...' : 'Test Voice'}
              </button>
            </div>

            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Voice Synthesizer Model
              </label>
              <select
                value={selectedVoiceURI}
                onChange={(e) => handleVoiceChange(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs font-mono focus:outline-none focus:border-orange-500"
              >
                {voices.length === 0 ? (
                  <option value="">Default Natural Human Voice</option>
                ) : (
                  voices.map((v) => {
                    const tierInfo = classifyVoiceQualityTier(v, 'en');
                    return (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang}) — [{tierInfo.badgeLabel}]
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs font-mono text-slate-400 mb-1">
                  <span>Speech Rate</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {speechRate.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min="0.8"
                  max="1.4"
                  step="0.05"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded accent-orange-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-mono text-slate-400 mb-1">
                  <span>Speech Volume</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {Math.round(speechVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="1.0"
                  step="0.05"
                  value={speechVolume}
                  onChange={(e) => setSpeechVolume(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded accent-orange-500"
                />
              </div>
            </div>

            {/* Countdown Timing & Verbosity Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 space-y-2">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-600 dark:text-slate-300 font-bold">Initial Setup</span>
                  <span className="text-orange-500 font-bold">{firstSetupSec}s</span>
                </div>
                <div className="flex gap-1.5">
                  {[5, 10, 15].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      data-testid={`setup-first-sec-${sec}`}
                      onClick={() => setFirstSetupSec(sec)}
                      className={`flex-1 py-1 rounded-lg text-xs font-mono font-bold border transition-colors ${
                        firstSetupSec === sec
                          ? 'bg-orange-600 text-white border-orange-500'
                          : 'bg-white dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 space-y-2">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-600 dark:text-slate-300 font-bold">Next Countdown</span>
                  <span className="text-orange-500 font-bold">{transitionCountdownSec}s</span>
                </div>
                <input
                  type="range"
                  data-testid="setup-transition-sec-slider"
                  min="3"
                  max="15"
                  step="1"
                  value={transitionCountdownSec}
                  onChange={(e) => setTransitionCountdownSec(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded accent-orange-500"
                />
                <span className="text-[10px] text-slate-400 block">
                  Counts down {transitionCountdownSec} to 1 before Go (3s–15s)
                </span>
              </div>
            </div>

            {/* Verbosity Selector */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 block">
                  Voice Verbosity
                </span>
                <span className="text-[10px] text-slate-400">
                  Minimal uses the crisp Golden Script; Coach adds one form reminder per set.
                </span>
              </div>
              <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-mono shrink-0">
                {[
                  { key: 'minimal', label: 'Minimal' },
                  { key: 'standard', label: 'Standard' },
                  { key: 'coach', label: 'Coach' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    data-testid={`setup-verbosity-${opt.key}`}
                    onClick={() => setVerbosity(opt.key)}
                    className={`px-2.5 py-1 font-bold transition-colors ${
                      verbosity === opt.key
                        ? 'bg-orange-600 text-white'
                        : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Feature Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 flex items-center justify-between cursor-pointer">
                <div>
                  <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 block">
                    Rep-by-Rep Voice
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Count every rep aloud (ON by default; steps by 5 on fast moves)
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={repByRepVoice}
                  onChange={(e) => setRepByRepVoice(e.target.checked)}
                  className="rounded text-orange-500 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 flex items-center justify-between cursor-pointer">
                <div>
                  <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 block">
                    Form Cues During Sets
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Optional brief form reminder mid-set (OFF by default)
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={cuesEnabled}
                  onChange={(e) => setCuesEnabled(e.target.checked)}
                  className="rounded text-orange-500 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 flex items-center justify-between cursor-pointer">
                <div>
                  <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 block">
                    Countdown Ticks &amp; Chimes
                  </span>
                  <span className="text-[10px] text-slate-400">
                    WebAudio soft second ticks &amp; Go chime
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={beepsEnabled}
                  onChange={(e) => setBeepsEnabled(e.target.checked)}
                  className="rounded text-orange-500 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 flex items-center justify-between cursor-pointer">
                <div>
                  <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 block">
                    Manual Set Logging Opt-In
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Tap Log Set manually instead of hands-free progression
                  </span>
                </div>
                <input
                  type="checkbox"
                  data-testid="setup-manual-opt-in"
                  checked={manualModeOptIn}
                  onChange={(e) => setManualModeOptIn(e.target.checked)}
                  className="rounded text-orange-500 focus:ring-0 w-4 h-4"
                />
              </label>
            </div>
          </div>

          {/* Exertion Logging Mode Setting */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 block">
                  Exertion Logging Detail
                </span>
                <span className="text-[10px] text-slate-400">
                  Quick rates effort once per exercise; Detailed adds per-set effort.
                </span>
              </div>
              <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-mono shrink-0">
                {[
                  { key: 'quick', label: 'Quick (Default)' },
                  { key: 'detailed', label: 'Detailed' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    data-testid={`pre-rpe-mode-${opt.key}`}
                    onClick={() => {
                      setLocalRpeMode(opt.key);
                      onChangeRpeMode?.(opt.key);
                    }}
                    className={`px-2.5 py-1 font-bold transition-colors ${
                      localRpeMode === opt.key
                        ? 'bg-orange-600 text-white'
                        : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Wake Lock Info */}
          <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-start justify-between gap-3 text-xs text-slate-500 cursor-pointer">
            <div className="flex items-start gap-2.5">
              <Shield size={16} className="text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-300 block font-mono text-[11px]">
                  Screen Wake Lock &amp; Hands-Free Audio Policy
                </span>
                <span>
                  Keeps your screen awake and runs sets, rests, and transitions automatically without tapping.
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={wakeLockEnabled}
              onChange={(e) => setWakeLockEnabled(e.target.checked)}
              className="rounded text-emerald-500 focus:ring-0 w-4 h-4 shrink-0 mt-0.5"
            />
          </label>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-mono font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {onSaveOnly && (
              <button
                type="button"
                data-testid="save-guided-settings-btn"
                onClick={handleSaveSettingsOnly}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-mono font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Save size={14} />
                <span>Save Settings</span>
              </button>
            )}

            {mode === 'launch' && onStart && (
              <button
                type="button"
                data-testid="start-workout-player-btn"
                onClick={handleBeginWorkout}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-mono font-bold bg-orange-600 hover:bg-orange-500 text-white shadow-lg shadow-orange-600/25 transition-all hover:scale-[1.02]"
              >
                <Play size={15} className="fill-white" />
                <span>Start Guided Workout</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
