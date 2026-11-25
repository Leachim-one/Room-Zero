import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { usePreferences, PREFERENCES_STORAGE_KEY } from '../context/PreferencesContext';
import { useFeatureToggles, FEATURE_TOGGLES_CACHE_PREFIX } from '../context/FeatureTogglesContext';
import ModulesFeaturesCard from '../components/ModulesFeaturesCard';
import TelegramHubCard from '../components/settings/TelegramHubCard';
import VoiceLabCard from '../components/settings/VoiceLabCard';
import voiceAudioService from '../services/voiceAudioService';
import {
  RotateCcw,
  ShieldAlert,
  CheckCircle2,
  Cpu,
  RefreshCw,
  Zap,
  Crown,
  Sliders,
  Download,
  Upload,
  Info,
} from 'lucide-react';

export const SettingsPage = () => {
  const { user, refreshUser } = useAuth();
  const { preferences, updatePreference, resetPreferences } = usePreferences();
  const {
    isFeatureEnabled,
    refreshFeatures,
    loaded: togglesLoaded,
    saving: togglesSaving,
  } = useFeatureToggles();
  const bodyweightEnabled = togglesLoaded && isFeatureEnabled('bodyweight');
  const chessEnabled = togglesLoaded && isFeatureEnabled('chess');
  const [scope, setScope] = useState('everything');
  const [confirmationInput, setConfirmationInput] = useState('');
  const [alsoResetSettings, setAlsoResetSettings] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const [error, setError] = useState(null);

  // AI diagnostics state
  const [aiHealth, setAiHealth] = useState(null);
  const [checkingAi, setCheckingAi] = useState(false);

  // Chess rating reset state (preserved inside Unified Reset Quick Actions)
  const [isResettingChess, setIsResettingChess] = useState(false);
  const [chessResetResult, setChessResetResult] = useState(null);

  // Portable Data Backup (JSON Export / Import)
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [backupStatus, setBackupStatus] = useState(null);
  const importInputRef = useRef(null);

  // Body Forge Exertion Logging Mode (R1 C4)
  const [rpeMode, setRpeMode] = useState(() =>
    typeof window !== 'undefined' && localStorage.getItem('bf_rpe_mode') === 'detailed'
      ? 'detailed'
      : 'quick'
  );
  const [savingRpeMode, setSavingRpeMode] = useState(false);
  const [voiceDefaultEnabled, setVoiceDefaultEnabled] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('bf_voice_enabled') !== 'false' : true
  );

  const handleSaveRpeMode = async (mode) => {
    const cleanMode = mode === 'detailed' ? 'detailed' : 'quick';
    setRpeMode(cleanMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('bf_rpe_mode', cleanMode);
    }
    try {
      setSavingRpeMode(true);
      await api.put('/bodyweight/profile', { rpeMode: cleanMode });
    } catch {
      // ignore if offline
    } finally {
      setSavingRpeMode(false);
    }
  };

  const handleResetChessRating = async () => {
    if (!window.confirm('Reset all your Chess ratings (Bullet, Blitz, Rapid) to 400? This cannot be undone.')) {
      return;
    }
    setIsResettingChess(true);
    setChessResetResult(null);
    setError(null);
    try {
      const res = await api.post('/chess/reset-rating');
      setChessResetResult(res.data.data);
      if (refreshUser) await refreshUser();
    } catch (err) {
      setError(err.message || 'Failed to reset chess rating.');
    } finally {
      setIsResettingChess(false);
    }
  };

  const checkAiHealth = async () => {
    setCheckingAi(true);
    try {
      const res = await api.get('/ai/health?probe=1');
      setAiHealth(res.data);
    } catch (err) {
      setAiHealth({ ok: false, reason: err.message || 'AI health probe failed' });
    } finally {
      setCheckingAi(false);
    }
  };

  useEffect(() => {
    checkAiHealth();
  }, []);

  useEffect(() => {
    if (!togglesLoaded || togglesSaving || !bodyweightEnabled) return;
    api
      .get('/bodyweight/profile')
      .then((res) => {
        const mode = res.data?.data?.profile?.rpeMode;
        if (mode === 'quick' || mode === 'detailed') {
          setRpeMode(mode);
          if (typeof window !== 'undefined') {
            localStorage.setItem('bf_rpe_mode', mode);
          }
        }
      })
      .catch(() => {});
  }, [togglesLoaded, togglesSaving, bodyweightEnabled]);

  const handleExecuteReset = async (e) => {
    e.preventDefault();
    if (confirmationInput !== 'RESET') {
      setError('You must type RESET in all caps to confirm.');
      return;
    }

    setIsResetting(true);
    setError(null);
    setResetResult(null);

    const resetSettingsFlag = scope === 'everything' && alsoResetSettings;

    try {
      const res = await api.post('/account/reset', {
        scope,
        confirmation: confirmationInput,
        resetSettings: resetSettingsFlag,
      });

      setResetResult(res.data.data);
      setConfirmationInput('');

      // Wipe training caches while preserving settings & feature toggles unless opted in
      try {
        const preservedTheme = localStorage.getItem('theme');
        const preservedPrefs = !resetSettingsFlag
          ? localStorage.getItem(PREFERENCES_STORAGE_KEY)
          : null;
        const preservedFeatureEntries = [];
        if (!resetSettingsFlag) {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(FEATURE_TOGGLES_CACHE_PREFIX)) {
              preservedFeatureEntries.push([k, localStorage.getItem(k)]);
            }
          }
        }

        localStorage.clear();
        sessionStorage.clear();

        if (preservedTheme !== null) localStorage.setItem('theme', preservedTheme);
        if (preservedPrefs !== null) localStorage.setItem(PREFERENCES_STORAGE_KEY, preservedPrefs);
        for (const [k, v] of preservedFeatureEntries) {
          if (v !== null) localStorage.setItem(k, v);
        }

        if (resetSettingsFlag) {
          resetPreferences();
        }
      } catch (storageErr) {
        console.warn('Storage clear warning:', storageErr);
      }

      if (refreshFeatures) {
        await refreshFeatures();
      }
      if (refreshUser) {
        await refreshUser();
      }
    } catch (err) {
      setError(err.message || 'Failed to execute reset operation.');
    } finally {
      setIsResetting(false);
    }
  };

  const handleExportJson = async () => {
    setIsExporting(true);
    setBackupStatus(null);
    setError(null);
    try {
      const res = await api.get('/account/export');
      const payload = res.data?.data;
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `white-room-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      const totalEvents = Array.isArray(payload?.progressEvents) ? payload.progressEvents.length : 0;
      const totalWords = Array.isArray(payload?.missedWords) ? payload.missedWords.length : 0;
      setBackupStatus({
        type: 'success',
        message: `Exported portable JSON backup (${totalEvents} progress events, ${totalWords} SRS words).`,
      });
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Failed to export backup.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportJson = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    setBackupStatus(null);
    setError(null);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const res = await api.post('/account/import', {
        schemaVersion: parsed.schemaVersion || '1.0',
        trackStates: parsed.trackStates,
        missedWords: parsed.missedWords,
        progressEvents: parsed.progressEvents,
        dayLogs: parsed.dayLogs,
      });
      const counts = res.data?.data?.imported || {};
      if (refreshUser) await refreshUser();
      setBackupStatus({
        type: 'success',
        message: `Imported backup: ${counts.trackStates || 0} tracks, ${counts.progressEvents || 0} events, ${counts.missedWords || 0} words, ${counts.dayLogs || 0} day logs.`,
      });
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Invalid backup JSON file.',
      });
    } finally {
      setIsImporting(false);
      if (importInputRef.current) {
        importInputRef.current.value = '';
      }
    }
  };

  const scopeDescriptions = {
    everything:
      'Wipes all training attempts, progress events, CS progress, SRS missed words, habit history, and instructor records. Resets trainee clock to Day 1, track levels to 1, time scale to 1.0, and CS quota to 2. Preserves your account credentials and shared reference libraries.',
    cs: 'Clears all checked CS topics, project completions, CS progress events, and resets your CS daily quota to 2 and streak to 0.',
    maths: 'Deletes all Cognitive Drills history (maths, working memory, logic, speed), drills progress events, and resets level to 1.',
    languages:
      'Deletes French/English/Igbo drill history, SRS missed words, language progress events, and uploaded audio recordings.',
    bodyweight:
      'Wipes all workout sessions, adaptive muscle states, personal records, cardio runs/routes, progress events, and permanently removes uploaded private photos.',
    chess: 'Resets chess games, Glicko rating profile, tactics history, chess progress events, and habit checklists.',
    instructors: 'Purges all stored feedback from The Mentor and The Drill Instructor.',
    calendar:
      'Deletes your custom Calendar events, reminder schedules, and Catholic/Muslim observance subscriptions while keeping Progress Event activity history.',
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 rounded">
            System Control
          </span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Settings & Diagnostics</h1>
      </div>

      {/* Modules & Features Toggles (N2) */}
      <ModulesFeaturesCard />

      {/* AI Health Diagnostics Card (Dev Mode) */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-indigo-500" />
            <h2 className="font-mono text-sm font-bold uppercase tracking-wider">
              Groq AI Overseer Diagnostics
            </h2>
          </div>
          <button
            type="button"
            onClick={checkAiHealth}
            disabled={checkingAi}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-xs flex items-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingAi ? 'animate-spin' : ''}`} />
            <span>Test Connection</span>
          </button>
        </div>

        {aiHealth ? (
          <div data-testid="ai-overseer-diagnostics" className="space-y-3">
            <div
              className={`p-4 rounded-xl border font-mono text-xs space-y-2 ${
                aiHealth.ok
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span>Status: {aiHealth.ok ? 'OPERATIONAL (Groq Online)' : 'FALLBACK ACTIVE (Groq Unreachable)'}</span>
                {aiHealth.latencyMs && <span>Latency: {aiHealth.latencyMs}ms</span>}
              </div>
              <div>Model: {aiHealth.model || 'Unknown'}</div>
              {!aiHealth.ok && (
                <div className="text-[11px] pt-1 border-t border-rose-500/20">
                  Reason: {aiHealth.reason}
                </div>
              )}
              {aiHealth.ok && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  AI response verified: "{aiHealth.response}"
                </div>
              )}
            </div>

            {aiHealth.resilience && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-mono text-xs space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[10px] text-slate-500 uppercase">Cache Hit Rate</div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {aiHealth.resilience.cacheHitRatePct ?? 0}% ({aiHealth.resilience.metrics?.cacheHits ?? 0})
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[10px] text-slate-500 uppercase">Deduped Calls</div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {aiHealth.resilience.metrics?.deduplicatedHits ?? 0}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[10px] text-slate-500 uppercase">Key Failovers</div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {aiHealth.resilience.metrics?.failoverRotations ?? 0}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[10px] text-slate-500 uppercase">Est. Daily Load</div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      ~{aiHealth.resilience.dailyEstimate?.estimatedCachedUpstreamCallsPerDay ?? 11}/day
                    </div>
                  </div>
                </div>

                {Array.isArray(aiHealth.resilience.keys) && aiHealth.resilience.keys.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                      API Key Pool ({aiHealth.resilience.configuredKeysCount} configured • Rotation {aiHealth.resilience.multiKeyRotationEnabled ? 'Ready' : 'Single-Key'})
                    </div>
                    {aiHealth.resilience.keys.map((k) => (
                      <div
                        key={k.slot}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-[11px]"
                      >
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {k.slot}: {k.maskedKey}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Calls: {k.calls} | 429s: {k.rateLimits} | Cooldown: {k.inCooldown ? `${k.cooldownRemainingSec}s` : 'Ready'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs font-mono text-slate-400">Probing AI status...</div>
        )}
      </div>

      {/* Units, Audio & Accessibility Preferences */}
      <div
        data-testid="settings-preferences-card"
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <Sliders className="w-5 h-5 text-cyan-500" />
          <div>
            <h2 className="font-mono text-sm font-bold uppercase tracking-wider">
              Units, Audio & Accessibility
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Persisted across reloads for Cardio GPS, Body Forge strength tracking, and TTS drills.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Distance Unit */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
              Distance Unit
            </div>
            <div className="flex gap-2">
              {['km', 'mi'].map((unit) => (
                <button
                  key={unit}
                  type="button"
                  data-testid={`pref-distance-${unit}`}
                  onClick={() => updatePreference('distanceUnit', unit)}
                  className={`flex-1 py-1.5 rounded-lg border font-mono text-xs font-bold uppercase transition-colors ${
                    preferences.distanceUnit === unit
                      ? 'bg-cyan-600 text-white border-cyan-500'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          {/* Weight Unit */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
              Weight Unit
            </div>
            <div className="flex gap-2">
              {['kg', 'lb'].map((unit) => (
                <button
                  key={unit}
                  type="button"
                  data-testid={`pref-weight-${unit}`}
                  onClick={() => updatePreference('weightUnit', unit)}
                  className={`flex-1 py-1.5 rounded-lg border font-mono text-xs font-bold uppercase transition-colors ${
                    preferences.weightUnit === unit
                      ? 'bg-cyan-600 text-white border-cyan-500'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          {/* Audio Voice Speed */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
              TTS Voice Speed
            </div>
            <div className="flex gap-1.5">
              {[0.75, 1.0, 1.25].map((speed) => (
                <button
                  key={speed}
                  type="button"
                  data-testid={`pref-voice-${speed}`}
                  onClick={() => {
                    updatePreference('voiceSpeed', speed);
                    voiceAudioService.updateSettings({ speechRate: speed });
                  }}
                  className={`flex-1 py-1.5 rounded-lg border font-mono text-xs font-bold transition-colors ${
                    Number(preferences.voiceSpeed) === speed
                      ? 'bg-cyan-600 text-white border-cyan-500'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            data-testid="pref-reduced-motion-toggle"
            onClick={() => updatePreference('reducedMotion', !preferences.reducedMotion)}
            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 text-left hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <div>
              <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                Reduced Motion
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Minimize transitions and UI animations
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold uppercase ${
                preferences.reducedMotion
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {preferences.reducedMotion ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            data-testid="pref-high-contrast-toggle"
            onClick={() => updatePreference('highContrastOutdoor', !preferences.highContrastOutdoor)}
            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 text-left hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <div>
              <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                High-Contrast Outdoor Mode
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Boost HUD legibility under direct sunlight
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold uppercase ${
                preferences.highContrastOutdoor
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {preferences.highContrastOutdoor ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {/* Human Voice Lab & Neural TTS Engine (R12 / Q7) */}
      <VoiceLabCard
        voiceSpeed={preferences.voiceSpeed}
        onChangeVoiceSpeed={(speed) => {
          updatePreference('voiceSpeed', speed);
          voiceAudioService.updateSettings({ speechRate: speed });
        }}
      />

      {/* Unified Telegram Platform Hub (R11 / Q4) */}
      <TelegramHubCard />

      {/* Body Forge Exertion Logging Mode & Quiet Hours (hidden cleanly when Body Forge is turned off) */}
      {bodyweightEnabled && (
        <>
          {/* Body Forge Exertion Logging Mode (R1 C4) */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Zap className="w-5 h-5 text-orange-500" />
                <div>
                  <h2 className="font-mono text-sm font-bold uppercase tracking-wider">
                    Body Forge Exertion Logging Mode
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose Quick (per-exercise + session effort, fastest) or Detailed (adds per-set RPE inside sets).
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingRpeMode}
                  data-testid="settings-rpe-quick-btn"
                  onClick={() => handleSaveRpeMode('quick')}
                  className={`px-3 py-1.5 rounded-lg border font-mono text-xs font-bold uppercase transition-colors ${
                    rpeMode === 'quick'
                      ? 'bg-orange-600 text-white border-orange-500'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Quick (Default)
                </button>
                <button
                  type="button"
                  disabled={savingRpeMode}
                  data-testid="settings-rpe-detailed-btn"
                  onClick={() => handleSaveRpeMode('detailed')}
                  className={`px-3 py-1.5 rounded-lg border font-mono text-xs font-bold uppercase transition-colors ${
                    rpeMode === 'detailed'
                      ? 'bg-orange-600 text-white border-orange-500'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Detailed
                </button>
              </div>
            </div>
          </div>

          {/* Body Forge Quiet Hours & Night Schedule (TG8) */}
          <div
            data-testid="settings-quiet-hours-card"
            className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4"
          >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-mono text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Body Forge Quiet Hours Schedule
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically defaults Quiet Mode (silent, low-impact exercises + captions-first voice) during local rest hours.
            </p>
          </div>

          <button
            type="button"
            data-testid="quiet-hours-enabled-toggle"
            onClick={() =>
              updatePreference('quietHours', {
                ...(preferences.quietHours || { enabled: true, start: '22:00', end: '07:00' }),
                enabled: !(preferences.quietHours?.enabled ?? true),
              })
            }
            className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold uppercase border transition-colors shrink-0 ${
              (preferences.quietHours?.enabled ?? true)
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
            }`}
          >
            {(preferences.quietHours?.enabled ?? true) ? 'Quiet Hours ON' : 'Quiet Hours OFF'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 text-xs font-mono">
          <div>
            <span className="font-bold text-slate-800 dark:text-slate-200 block">
              Guided Start Voice Guidance (Default ON)
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
              Speaks exercise intro, 3-2-1 countdown, and tempo cues automatically (automatically uses captions + vibration in Quiet Mode).
            </span>
          </div>
          <button
            type="button"
            data-testid="settings-voice-default-toggle"
            onClick={() => {
              const next = !voiceDefaultEnabled;
              setVoiceDefaultEnabled(next);
              voiceAudioService.setVoiceEnabled(next);
            }}
            className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold uppercase border transition-colors shrink-0 ${
              voiceDefaultEnabled
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
            }`}
          >
            {voiceDefaultEnabled ? 'Voice ON' : 'Voice OFF'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
            <span className="font-bold text-slate-700 dark:text-slate-300">Start Time (Local)</span>
            <input
              type="time"
              data-testid="quiet-hours-start-input"
              value={preferences.quietHours?.start || '22:00'}
              onChange={(e) =>
                updatePreference('quietHours', {
                  ...(preferences.quietHours || { enabled: true, start: '22:00', end: '07:00' }),
                  start: e.target.value,
                })
              }
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
            <span className="font-bold text-slate-700 dark:text-slate-300">End Time (Local)</span>
            <input
              type="time"
              data-testid="quiet-hours-end-input"
              value={preferences.quietHours?.end || '07:00'}
              onChange={(e) =>
                updatePreference('quietHours', {
                  ...(preferences.quietHours || { enabled: true, start: '22:00', end: '07:00' }),
                  end: e.target.value,
                })
              }
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </label>
        </div>
      </div>
        </>
      )}

      {/* Portable Data Backup (JSON Export / Import) */}
      <div
        data-testid="settings-backup-card"
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Download className="w-5 h-5 text-emerald-500" />
            <div>
              <h2 className="font-mono text-sm font-bold uppercase tracking-wider">
                Portable Data Backup
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Download your track states, progress events, SRS missed words, and training logs as portable JSON, or restore from backup.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="settings-export-json-btn"
              onClick={handleExportJson}
              disabled={isExporting}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExporting ? 'Exporting...' : 'Export JSON'}</span>
            </button>

            <label className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>{isImporting ? 'Importing...' : 'Import JSON'}</span>
              <input
                ref={importInputRef}
                data-testid="settings-import-json-input"
                type="file"
                accept="application/json,.json"
                onChange={handleImportJson}
                disabled={isImporting}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {backupStatus && (
          <div
            data-testid="settings-backup-status"
            className={`p-3 rounded-xl border font-mono text-xs ${
              backupStatus.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
            }`}
          >
            {backupStatus.message}
          </div>
        )}
      </div>

      {/* App Version & Level-Up Changelog */}
      <div
        data-testid="settings-version-card"
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Info className="w-5 h-5 text-slate-500 dark:text-slate-400" />
            <h2 className="font-mono text-sm font-bold uppercase tracking-wider">
              White Room Build & Release Notes
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-mono text-[11px] font-bold">
            v2.4.0 — Adaptive Crucible
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
            Account: <span className="font-bold text-slate-900 dark:text-white">{user?.email || 'Unknown'}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
            Timezone: <span className="font-bold text-slate-900 dark:text-white">{user?.timezone || 'Africa/Lagos'}</span>
          </div>
        </div>

        <ul className="text-xs text-slate-500 dark:text-slate-400 space-y-1 list-disc list-inside">
          <li>Unified Progress Events backbone + Groq resilience cache/dedupe/failover pool</li>
          <li>Chess Lab 25-tier calibrated bot ladder, GM character profiles, stars & Glicko-1</li>
          <li>Separated Cognitive Drills, dynamic EN/FR word engine, SM-2 SRS & Igbo Tonality Studio</li>
          <li>Cardio GPS checkpoint resilience, Body Forge recovery guardrails & portable JSON backup</li>
        </ul>
      </div>

      {/* Danger Zone: Scoped Account Reset & Quick Calibration */}
      <div className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/5 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-6 h-6 shrink-0" />
            <div>
              <h2 className="font-mono text-base font-bold uppercase tracking-wider">
                Danger Zone: Scoped Reset & Calibration
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Reset training data to recalibrate your baseline. Operations are irreversible.
              </p>
            </div>
          </div>

          {chessEnabled && (
            <button
              data-testid="reset-chess-rating-btn"
              type="button"
              onClick={handleResetChessRating}
              disabled={isResettingChess}
              className="px-3.5 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all disabled:opacity-50 shrink-0"
            >
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              <span>{isResettingChess ? 'Recalibrating...' : 'Reset Chess Rating to 400'}</span>
            </button>
          )}
        </div>

        {chessResetResult && (
          <div
            data-testid="chess-reset-success-alert"
            className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-mono flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Chess ratings recalibrated to 400 (provisional) successfully!</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-mono">
            {error}
          </div>
        )}

        {resetResult && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-mono space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>Reset successfully completed for scope: {resetResult.scope}</span>
            </div>
            <pre className="text-[11px] bg-white/40 dark:bg-black/20 p-2.5 rounded-lg overflow-x-auto">
              {JSON.stringify(resetResult.deletedCounts, null, 2)}
            </pre>
          </div>
        )}

        <form onSubmit={handleExecuteReset} className="space-y-4">
          {/* Scope Selector */}
          <div>
            <label className="block text-xs font-mono font-bold uppercase text-slate-700 dark:text-slate-300 mb-2">
              Select Reset Scope
            </label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            >
              <option value="everything">Everything (Return to Day 1 baseline)</option>
              <option value="cs">CS Track (Wipe completed topics & projects)</option>
              <option value="maths">Cognitive Drills (Maths, Memory, Logic, Speed)</option>
              <option value="languages">Languages (French, English & Igbo SRS/Audio)</option>
              <option value="bodyweight">Body Forge & Cardio (Sessions, Runs, Photos)</option>
              <option value="chess">Chess Lab (Games, Ratings & Tactics)</option>
              <option value="calendar">Calendar Events & Reminders (Personal dates & subscriptions)</option>
              <option value="instructors">Instructor Messages (Purge feedback logs)</option>
            </select>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-1.5 leading-relaxed">
              {scopeDescriptions[scope]}
            </p>
          </div>

          {scope === 'everything' && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 cursor-pointer text-xs">
              <input
                type="checkbox"
                data-testid="reset-also-settings-checkbox"
                checked={alsoResetSettings}
                onChange={(e) => setAlsoResetSettings(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-rose-600 focus:ring-rose-500"
              />
              <div>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200 block">
                  Also reset settings
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Leave unchecked to preserve your Modules & Features toggles and display preferences during a full reset.
                </span>
              </div>
            </label>
          )}

          {/* Type RESET Confirmation */}
          <div>
            <label className="block text-xs font-mono text-slate-700 dark:text-slate-300 mb-1">
              Type <strong className="text-rose-600 dark:text-rose-400 font-bold">RESET</strong> to confirm:
            </label>
            <input
              type="text"
              value={confirmationInput}
              onChange={(e) => setConfirmationInput(e.target.value)}
              placeholder="RESET"
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          {/* Submit Reset Button */}
          <button
            type="submit"
            disabled={confirmationInput !== 'RESET' || isResetting}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-mono text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
            <span>{isResetting ? 'Executing Reset...' : `Execute ${scope.toUpperCase()} Reset`}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
