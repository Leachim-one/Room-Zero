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
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col shadow-[var(--shadow-lg)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
              <Zap size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-base text-[var(--text-primary)]">
                  Guided Voice &amp; Timing Settings
                </h2>
                <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                  Hands-Free
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Configure Golden Script voice cadence, countdown timers &amp; alerts
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-pre-workout-modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors shrink-0"
            aria-label="Close setup modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {session && (
            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-medium text-[var(--text-secondary)] block">
                    Session target
                  </span>
                  <h3 className="text-base font-bold text-[var(--text-primary)] capitalize">
                    {session.programName || session.muscleGroup || 'Body Forge'} Workout
                  </h3>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                  <div className="text-right">
                    <span className="text-[var(--text-secondary)] font-sans block text-xs">Volume</span>
                    <span className="font-semibold text-[var(--accent)]">
                      {totalExercises} Ex • {totalSets} Sets
                    </span>
                  </div>
                  <div className="text-right border-l border-[var(--border-subtle)] pl-4">
                    <span className="text-[var(--text-secondary)] font-sans block text-xs">Estimated</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      ~{estimatedMin} min
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {session.exercises?.map((ex, i) => (
                  <div
                    key={i}
                    className="px-2.5 py-1 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center gap-1.5"
                  >
                    <span className="text-[var(--accent)] font-mono font-bold">{i + 1}.</span>
                    <span className="text-[var(--text-primary)] font-medium">{ex.name}</span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      ({ex.sets?.length} sets)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Voice & Audio Calibration */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Volume2 size={16} className="text-[var(--accent)] shrink-0" />
                <span>Voice synthesizer &amp; cadence</span>
              </span>
              <button
                type="button"
                data-testid="test-voice-btn"
                onClick={handleTestVoice}
                disabled={isTestingVoice}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {isTestingVoice ? 'Speaking...' : 'Test Voice'}
              </button>
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                Voice synthesizer model
              </label>
              <select
                value={selectedVoiceURI}
                onChange={(e) => handleVoiceChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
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
                <div className="flex justify-between text-xs text-[var(--text-secondary)] mb-1">
                  <span>Speech rate</span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                    {speechRate.toFixed(2)}x
                  </span>
                </div>
                <div className="min-h-[28px] flex items-center">
                  <input
                    type="range"
                    min="0.8"
                    max="1.4"
                    step="0.05"
                    value={speechRate}
                    onChange={(e) => setSpeechRate(Number(e.target.value))}
                    className="w-full h-2 bg-[var(--bg-elevated)] rounded-lg accent-[var(--accent)] cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-[var(--text-secondary)] mb-1">
                  <span>Speech volume</span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                    {Math.round(speechVolume * 100)}%
                  </span>
                </div>
                <div className="min-h-[28px] flex items-center">
                  <input
                    type="range"
                    min="0.2"
                    max="1.0"
                    step="0.05"
                    value={speechVolume}
                    onChange={(e) => setSpeechVolume(Number(e.target.value))}
                    className="w-full h-2 bg-[var(--bg-elevated)] rounded-lg accent-[var(--accent)] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Countdown Timing & Verbosity Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--text-primary)] font-semibold">Initial setup</span>
                  <span className="font-mono tabular-nums text-[var(--accent)] font-semibold">{firstSetupSec}s</span>
                </div>
                <div className="flex gap-2">
                  {[5, 10, 15].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      data-testid={`setup-first-sec-${sec}`}
                      onClick={() => setFirstSetupSec(sec)}
                      className={`flex-1 min-h-[44px] rounded-xl text-xs font-mono font-semibold border transition-colors ${
                        firstSetupSec === sec
                          ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--text-primary)] font-semibold">Next countdown</span>
                  <span className="font-mono tabular-nums text-[var(--accent)] font-semibold">{transitionCountdownSec}s</span>
                </div>
                <div className="min-h-[28px] flex items-center">
                  <input
                    type="range"
                    data-testid="setup-transition-sec-slider"
                    min="3"
                    max="15"
                    step="1"
                    value={transitionCountdownSec}
                    onChange={(e) => setTransitionCountdownSec(Number(e.target.value))}
                    className="w-full h-2 bg-[var(--bg-surface)] rounded-lg accent-[var(--accent)] cursor-pointer"
                  />
                </div>
                <span className="text-xs text-[var(--text-secondary)] block">
                  Counts down {transitionCountdownSec} to 1 before Go (3s–15s)
                </span>
              </div>
            </div>

            {/* Verbosity Selector */}
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Voice verbosity
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  Minimal uses the crisp Golden Script; Coach adds one form reminder per set.
                </span>
              </div>
              <div className="flex items-center rounded-xl border border-[var(--border-subtle)] overflow-hidden text-xs shrink-0 self-start sm:self-auto">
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
                    className={`min-h-[44px] px-3 py-1.5 font-semibold transition-colors ${
                      verbosity === opt.key
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Feature Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Rep-by-Rep Voice
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    Count every rep aloud (ON by default; steps by 5 on fast moves)
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={repByRepVoice}
                  onChange={(e) => setRepByRepVoice(e.target.checked)}
                  className="rounded accent-[var(--accent)] focus:ring-2 focus:ring-[var(--focus-ring)] w-5 h-5 shrink-0"
                />
              </label>

              <label className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Form Cues During Sets
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    Optional brief form reminder mid-set (OFF by default)
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={cuesEnabled}
                  onChange={(e) => setCuesEnabled(e.target.checked)}
                  className="rounded accent-[var(--accent)] focus:ring-2 focus:ring-[var(--focus-ring)] w-5 h-5 shrink-0"
                />
              </label>

              <label className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Countdown Ticks &amp; Chimes
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    WebAudio soft second ticks &amp; Go chime
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={beepsEnabled}
                  onChange={(e) => setBeepsEnabled(e.target.checked)}
                  className="rounded accent-[var(--accent)] focus:ring-2 focus:ring-[var(--focus-ring)] w-5 h-5 shrink-0"
                />
              </label>

              <label className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Manual Set Logging Opt-In
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    Tap Log Set manually instead of hands-free progression
                  </span>
                </div>
                <input
                  type="checkbox"
                  data-testid="setup-manual-opt-in"
                  checked={manualModeOptIn}
                  onChange={(e) => setManualModeOptIn(e.target.checked)}
                  className="rounded accent-[var(--accent)] focus:ring-2 focus:ring-[var(--focus-ring)] w-5 h-5 shrink-0"
                />
              </label>
            </div>
          </div>

          {/* Exertion Logging Mode Setting */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Exertion logging detail
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  Quick rates effort once per exercise; Detailed adds per-set effort.
                </span>
              </div>
              <div className="flex items-center rounded-xl border border-[var(--border-subtle)] overflow-hidden text-xs shrink-0 self-start sm:self-auto">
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
                    className={`min-h-[44px] px-3 py-1.5 font-semibold transition-colors ${
                      localRpeMode === opt.key
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Wake Lock Info */}
          <label className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-start justify-between gap-3 text-xs text-[var(--text-secondary)] cursor-pointer min-h-[44px]">
            <div className="flex items-start gap-2.5 min-w-0">
              <Shield size={16} className="text-[var(--success)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--text-primary)] block text-xs">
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
              className="rounded accent-[var(--success)] focus:ring-2 focus:ring-[var(--focus-ring)] w-5 h-5 shrink-0 mt-0.5"
            />
          </label>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onSaveOnly && (
              <button
                type="button"
                data-testid="save-guided-settings-btn"
                onClick={handleSaveSettingsOnly}
                className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors"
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
                className="min-h-[44px] flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] transition-colors"
              >
                <Play size={15} className="fill-current" />
                <span>Start Guided Workout</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
