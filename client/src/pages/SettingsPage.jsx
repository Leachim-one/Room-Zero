import React, { useState, useEffect, useRef } from 'react';
import api, { getActiveApiHost } from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useHomeLocation } from '../context/HomeLocationContext';
import { usePreferences, PREFERENCES_STORAGE_KEY } from '../context/PreferencesContext';
import { useFeatureToggles, FEATURE_TOGGLES_CACHE_PREFIX } from '../context/FeatureTogglesContext';
import { MODULE_FLAGS_CACHE_PREFIX } from '../modules/navigation/ModuleRegistryContext';
import ModulesFeaturesCard from '../components/ModulesFeaturesCard';
import MotivationSettingsCard from '../modules/motivation/MotivationSettingsCard';
import TelegramHubCard from '../components/settings/TelegramHubCard';
import VoiceLabCard from '../components/settings/VoiceLabCard';
import DeviceSecurityCard from '../components/settings/DeviceSecurityCard';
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
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Layers,
  BellRing,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

export const SettingsPage = () => {
  const { user, refreshUser } = useAuth();
  const { homeLocation, updateHomeLocation } = useHomeLocation();
  const [homeCityInput, setHomeCityInput] = useState(homeLocation?.city || 'Lagos');
  const [homeTzInput, setHomeTzInput] = useState(homeLocation?.timezone || 'Africa/Porto-Novo');
  const [homeLatInput, setHomeLatInput] = useState(String(homeLocation?.lat ?? 6.435));
  const [homeLngInput, setHomeLngInput] = useState(String(homeLocation?.lng ?? 3.448));
  const [savingHomeLocation, setSavingHomeLocation] = useState(false);
  const [homeLocationMsg, setHomeLocationMsg] = useState(null);
  const [mobileGroup, setMobileGroup] = useState(null);

  useEffect(() => {
    setHomeCityInput(homeLocation?.city || 'Lagos');
    setHomeTzInput(homeLocation?.timezone || 'Africa/Porto-Novo');
    setHomeLatInput(String(homeLocation?.lat ?? 6.435));
    setHomeLngInput(String(homeLocation?.lng ?? 3.448));
  }, [homeLocation]);

  const handleSaveHomeLocation = async (e) => {
    e.preventDefault();
    setSavingHomeLocation(true);
    setHomeLocationMsg(null);
    try {
      const latNum = Number(homeLatInput);
      const lngNum = Number(homeLngInput);
      await updateHomeLocation({
        city: homeCityInput.trim() || 'Lagos',
        timezone: homeTzInput.trim() || 'Africa/Porto-Novo',
        lat: Number.isFinite(latNum) ? latNum : 6.435,
        lng: Number.isFinite(lngNum) ? lngNum : 3.448,
      });
      setHomeLocationMsg('Home location updated.');
    } catch (err) {
      setHomeLocationMsg(err.message || 'Failed to save home location.');
    } finally {
      setSavingHomeLocation(false);
    }
  };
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
  const [readingAiEnabled, setReadingAiEnabled] = useState(false);
  const [savingReadingAi, setSavingReadingAi] = useState(false);

  useEffect(() => {
    api
      .get('/reading/settings')
      .then((res) => {
        if (typeof res.data?.data?.allowAiReadBookText === 'boolean') {
          setReadingAiEnabled(res.data.data.allowAiReadBookText);
        }
      })
      .catch(() => {});
  }, []);

  const handleToggleReadingAi = async () => {
    const nextVal = !readingAiEnabled;
    setSavingReadingAi(true);
    setReadingAiEnabled(nextVal);
    try {
      await api.patch('/reading/settings', { allowAiReadBookText: nextVal });
    } catch {
      setReadingAiEnabled(!nextVal);
    } finally {
      setSavingReadingAi(false);
    }
  };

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
            if (
              k &&
              (k.startsWith(FEATURE_TOGGLES_CACHE_PREFIX) ||
                k.startsWith(MODULE_FLAGS_CACHE_PREFIX))
            ) {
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

  const settingsMobileGroups = [
    { id: 'modules', title: 'Modules & Features', desc: 'Toggle Training, Ventures, Reading, Scent Guide, and Treasury cards', icon: Layers },
    { id: 'telegram', title: 'Telegram & Notifications', desc: 'Bot linking, delivery channels, quiet hours & test alert', icon: BellRing },
    { id: 'voice', title: 'Voice, Units & Location', desc: 'Metric/Imperial, TTS speed, Home Location & Body Forge schedule', icon: Sliders },
    { id: 'diagnostics', title: 'AI & Diagnostics', desc: 'Groq overseer health, key pool & Active API Host', icon: Cpu },
    { id: 'security', title: 'Device, Privacy & Battery', desc: 'App Unlock Gate, Treasury biometrics, theme & OEM reliability guide', icon: ShieldCheck },
    { id: 'account', title: 'Account, Backup & Reset', desc: 'JSON export/import, device sign-out & scoped reset', icon: UserCheck },
  ];

  const groupCls = (id) => (mobileGroup === id ? 'space-y-6 block' : 'space-y-6 hidden md:block');
  const activeMobileMeta = settingsMobileGroups.find((g) => g.id === mobileGroup);

  return (
    <div data-testid="settings-page" className="max-w-4xl mx-auto space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="pb-6 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="px-2.5 py-0.5 text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] rounded-lg">
            System control
          </span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] font-display">Settings & Diagnostics</h1>
      </div>

      {/* Mobile Grouped Drill-In List (<768px only; desktop shows full flow unchanged) */}
      {!mobileGroup ? (
        <div data-testid="settings-mobile-groups" className="md:hidden space-y-2.5">
          {settingsMobileGroups.map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.id}
                type="button"
                data-testid={`settings-group-${g.id}`}
                onClick={() => setMobileGroup(g.id)}
                className="w-full min-h-[56px] p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--text-primary)] font-display">
                      {g.title}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5 break-words">
                      {g.desc}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="md:hidden sticky top-2 z-20">
          <button
            type="button"
            data-testid="settings-mobile-back"
            onClick={() => setMobileGroup(null)}
            className="w-full min-h-[48px] px-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur-sm text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>All Settings</span>
            {activeMobileMeta && (
              <span className="ml-auto text-[var(--accent-text)] font-bold truncate">
                {activeMobileMeta.title}
              </span>
            )}
          </button>
        </div>
      )}

      {/* AI Health Diagnostics Card (Moved to top above Modules) */}
      <div className={groupCls('diagnostics')}>
      <div
        data-testid="ai-diagnostics-section"
        className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
              Groq AI Overseer Diagnostics
            </h2>
          </div>
          <button
            type="button"
            onClick={checkAiHealth}
            disabled={checkingAi}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${checkingAi ? 'animate-spin' : ''}`} />
            <span>Test Connection</span>
          </button>
        </div>

        {aiHealth ? (
          <div data-testid="ai-overseer-diagnostics" className="space-y-3">
            <div
              className={`p-4 rounded-xl border font-mono text-xs space-y-2 ${
                aiHealth.ok
                  ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                  : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                <span>Status: {aiHealth.ok ? 'OPERATIONAL (Groq Online)' : 'FALLBACK ACTIVE (Groq Unreachable)'}</span>
                {aiHealth.latencyMs && <span className="tabular-nums">Latency: {aiHealth.latencyMs}ms</span>}
              </div>
              <div>Model: {aiHealth.model || 'Unknown'}</div>
              {!aiHealth.ok && (
                <div className="text-xs pt-1.5 border-t border-[var(--danger-border)]">
                  Reason: {aiHealth.reason}
                </div>
              )}
              {aiHealth.ok && (
                <div className="text-xs">
                  AI response verified: "{aiHealth.response}"
                </div>
              )}
            </div>

            {aiHealth.resilience && (
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <div className="text-xs text-[var(--text-muted)]">Cache Hit Rate</div>
                    <div className="font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
                      {aiHealth.resilience.cacheHitRatePct ?? 0}% ({aiHealth.resilience.metrics?.cacheHits ?? 0})
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <div className="text-xs text-[var(--text-muted)]">Deduped Calls</div>
                    <div className="font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
                      {aiHealth.resilience.metrics?.deduplicatedHits ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <div className="text-xs text-[var(--text-muted)]">Key Failovers</div>
                    <div className="font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
                      {aiHealth.resilience.metrics?.failoverRotations ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <div className="text-xs text-[var(--text-muted)]">Est. Daily Load</div>
                    <div className="font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
                      ~{aiHealth.resilience.dailyEstimate?.estimatedCachedUpstreamCallsPerDay ?? 11}/day
                    </div>
                  </div>
                </div>

                {Array.isArray(aiHealth.resilience.keys) && aiHealth.resilience.keys.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs text-[var(--text-muted)] font-semibold">
                      API Key Pool ({aiHealth.resilience.configuredKeysCount} configured • Rotation {aiHealth.resilience.multiKeyRotationEnabled ? 'Ready' : 'Single-Key'})
                    </div>
                    {aiHealth.resilience.keys.map((k) => (
                      <div
                        key={k.slot}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums"
                      >
                        <span className="font-bold text-[var(--text-primary)]">
                          {k.slot}: {k.maskedKey}
                        </span>
                        <span className="text-[var(--text-muted)]">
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
          <div className="text-xs text-[var(--text-muted)]">Probing AI status...</div>
        )}
      </div>
      </div>

      {/* Unified Modules Section */}
      <div className={groupCls('modules')}>
        <ModulesFeaturesCard />
        <MotivationSettingsCard />
      </div>

      {/* Reading & AI Chapter Teaching */}
      <div className={groupCls('security')}>
      <div
        data-testid="settings-reading-ai-card"
        className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <BookOpen className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                Reading &amp; AI
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Allow AI to read uploaded book text by default for deep chapter teaching, quizzes, and exercises. Only the chapter text you choose to study is sent, solely to generate your teaching content.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="settings-reading-ai-toggle"
            disabled={savingReadingAi}
            onClick={handleToggleReadingAi}
            className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold shrink-0 transition-colors ${
              readingAiEnabled
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {readingAiEnabled ? 'AI Reading: ON' : 'AI Reading: OFF'}
          </button>
        </div>
      </div>
      <DeviceSecurityCard showSection="security" />
      </div>

      {/* Units, Audio & Accessibility Preferences */}
      <div className={groupCls('voice')}>
      <div
        data-testid="settings-preferences-card"
        className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
      >
        <div className="flex items-start gap-2.5">
          <Sliders className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
              Units, Audio & Accessibility
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Persisted across reloads for Cardio GPS, Body Forge strength tracking, and TTS drills.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Distance Unit */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
            <div className="text-xs text-[var(--text-secondary)] font-semibold">
              Distance Unit
            </div>
            <div className="flex gap-2">
              {['km', 'mi'].map((unit) => (
                <button
                  key={unit}
                  type="button"
                  data-testid={`pref-distance-${unit}`}
                  onClick={() => updatePreference('distanceUnit', unit)}
                  className={`flex-1 min-h-[44px] py-2 rounded-xl border text-xs font-semibold uppercase transition-colors ${
                    preferences.distanceUnit === unit
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          {/* Weight Unit */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
            <div className="text-xs text-[var(--text-secondary)] font-semibold">
              Weight Unit
            </div>
            <div className="flex gap-2">
              {['kg', 'lb'].map((unit) => (
                <button
                  key={unit}
                  type="button"
                  data-testid={`pref-weight-${unit}`}
                  onClick={() => updatePreference('weightUnit', unit)}
                  className={`flex-1 min-h-[44px] py-2 rounded-xl border text-xs font-semibold uppercase transition-colors ${
                    preferences.weightUnit === unit
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          {/* Audio Voice Speed */}
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
            <div className="text-xs text-[var(--text-secondary)] font-semibold">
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
                  className={`flex-1 min-h-[44px] py-2 rounded-xl border font-mono tabular-nums text-xs font-semibold transition-colors ${
                    Number(preferences.voiceSpeed) === speed
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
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
            className="min-h-[44px] flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left hover:border-[var(--border-default)] transition-colors"
          >
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">
                Reduced Motion
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">
                Minimize transitions and UI animations
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-lg text-xs font-semibold shrink-0 ${
                preferences.reducedMotion
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {preferences.reducedMotion ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            data-testid="pref-high-contrast-toggle"
            onClick={() => updatePreference('highContrastOutdoor', !preferences.highContrastOutdoor)}
            className="min-h-[44px] flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left hover:border-[var(--border-default)] transition-colors"
          >
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">
                High-Contrast Outdoor Mode
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">
                Boost HUD legibility under direct sunlight
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-lg text-xs font-semibold shrink-0 ${
                preferences.highContrastOutdoor
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]'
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
      </div>

      {/* Unified Telegram Platform Hub & Notification Channels */}
      <div className={groupCls('telegram')}>
        <TelegramHubCard />
        <DeviceSecurityCard showSection="telegram" />
      </div>

      {/* Body Forge Exertion Logging Mode & Quiet Hours (hidden cleanly when Body Forge is turned off) */}
      <div className={groupCls('voice')}>
      {bodyweightEnabled && (
        <>
          {/* Body Forge Exertion Logging Mode */}
          <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Zap className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                    Body Forge Exertion Logging Mode
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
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
                  className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    rpeMode === 'quick'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Quick (Default)
                </button>
                <button
                  type="button"
                  disabled={savingRpeMode}
                  data-testid="settings-rpe-detailed-btn"
                  onClick={() => handleSaveRpeMode('detailed')}
                  className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    rpeMode === 'detailed'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Detailed
                </button>
              </div>
            </div>
          </div>

          {/* Body Forge Quiet Hours & Night Schedule */}
          <div
            data-testid="settings-quiet-hours-card"
            className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                  Body Forge Quiet Hours Schedule
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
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
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                  (preferences.quietHours?.enabled ?? true)
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                {(preferences.quietHours?.enabled ?? true) ? 'Quiet Hours ON' : 'Quiet Hours OFF'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs">
              <div>
                <span className="font-semibold text-[var(--text-primary)] block">
                  Guided Start Voice Guidance (Default ON)
                </span>
                <span className="text-xs text-[var(--text-muted)] mt-0.5 block">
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
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                  voiceDefaultEnabled
                    ? 'bg-[var(--success)] text-[var(--accent-fg)] border-[var(--success)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                {voiceDefaultEnabled ? 'Voice ON' : 'Voice OFF'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="min-h-[44px] flex items-center justify-between gap-2 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                <span className="font-semibold text-[var(--text-primary)]">Start Time (Local)</span>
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
                  className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono tabular-nums text-base"
                />
              </label>
              <label className="min-h-[44px] flex items-center justify-between gap-2 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                <span className="font-semibold text-[var(--text-primary)]">End Time (Local)</span>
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
                  className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono tabular-nums text-base"
                />
              </label>
            </div>
          </div>
        </>
      )}
      </div>

      {/* Portable Data Backup (JSON Export / Import) */}
      <div className={groupCls('account')}>
      <DeviceSecurityCard showSection="account" />
      <div
        data-testid="settings-backup-card"
        className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Download className="w-5 h-5 text-[var(--success)] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                Portable Data Backup
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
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
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--success)] hover:opacity-90 disabled:opacity-50 text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 transition-opacity"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? 'Exporting...' : 'Export JSON'}</span>
            </button>

            <label className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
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
            className={`p-3.5 rounded-xl border text-xs ${
              backupStatus.type === 'success'
                ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
            }`}
          >
            {backupStatus.message}
          </div>
        )}
      </div>
      </div>

      {/* App Version & Level-Up Changelog (Diagnostics) */}
      <div className={groupCls('diagnostics')}>
      <div
        data-testid="settings-version-card"
        className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Info className="w-5 h-5 text-[var(--text-muted)] shrink-0" />
            <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
              White Room Build & Release Notes
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] font-mono text-xs font-semibold">
            v2.4.0 — Adaptive Crucible
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-[var(--text-secondary)]">
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            Account: <span className="font-mono font-semibold text-[var(--text-primary)]">{user?.email || 'Unknown'}</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            Timezone: <span className="font-mono font-semibold text-[var(--text-primary)]">{homeLocation?.timezone || user?.timezone || 'Africa/Porto-Novo'}</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            API Host: <span data-testid="diagnostics-api-host" className="font-mono font-semibold text-[var(--text-primary)]">{getActiveApiHost()}</span>
          </div>
        </div>
      </div>
      </div>

      {/* Home Location & Timezone (Voice & Clock) */}
      <div className={groupCls('voice')}>
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <form onSubmit={handleSaveHomeLocation} className="space-y-3">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            Home Location & Timezone (Cardio Default & Schedule Clock)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">City</label>
              <input
                type="text"
                value={homeCityInput}
                onChange={(e) => setHomeCityInput(e.target.value)}
                data-testid="home-location-city"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">IANA Timezone</label>
              <input
                type="text"
                value={homeTzInput}
                onChange={(e) => setHomeTzInput(e.target.value)}
                data-testid="home-location-timezone"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Latitude</label>
              <input
                type="number"
                step="0.0001"
                value={homeLatInput}
                onChange={(e) => setHomeLatInput(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Longitude</label>
              <input
                type="number"
                step="0.0001"
                value={homeLngInput}
                onChange={(e) => setHomeLngInput(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={savingHomeLocation}
              data-testid="save-home-location-btn"
              className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)]"
            >
              {savingHomeLocation ? 'Saving...' : 'Save Home Location'}
            </button>
            {homeLocationMsg && (
              <span className="text-xs text-[var(--accent-text)] font-medium">{homeLocationMsg}</span>
            )}
          </div>
        </form>

        <ul className="text-xs text-[var(--text-muted)] space-y-1 list-disc list-inside leading-relaxed">
          <li>Unified Progress Events backbone + Groq resilience cache/dedupe/failover pool</li>
          <li>Chess Lab 25-tier calibrated bot ladder, GM character profiles, stars & Glicko-1</li>
          <li>Separated Cognitive Drills, dynamic EN/FR word engine, SM-2 SRS & Igbo Tonality Studio</li>
          <li>Cardio GPS checkpoint resilience, Body Forge recovery guardrails & portable JSON backup</li>
        </ul>
      </div>
      </div>

      {/* Danger Zone: Scoped Account Reset & Quick Calibration */}
      <div className={groupCls('account')}>
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--danger-border)] bg-[var(--bg-surface)] space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 text-[var(--danger)]">
            <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold font-display">
                Danger Zone: Scoped Reset & Calibration
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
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
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-default)] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 shrink-0"
            >
              <Crown className="w-4 h-4 text-[var(--warning)]" />
              <span>{isResettingChess ? 'Recalibrating...' : 'Reset Chess Rating to 400'}</span>
            </button>
          )}
        </div>

        {chessResetResult && (
          <div
            data-testid="chess-reset-success-alert"
            className="p-3.5 rounded-xl bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)] text-xs flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Chess ratings recalibrated to 400 (provisional) successfully!</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] text-xs">
            {error}
          </div>
        )}

        {resetResult && (
          <div className="p-4 rounded-xl bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)] text-xs space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>Reset successfully completed for scope: {resetResult.scope}</span>
            </div>
            <pre className="text-xs font-mono bg-[var(--bg-surface)] text-[var(--text-primary)] p-2.5 rounded-lg overflow-x-auto">
              {JSON.stringify(resetResult.deletedCounts, null, 2)}
            </pre>
          </div>
        )}

        <form onSubmit={handleExecuteReset} className="space-y-4">
          {/* Scope Selector */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Select Reset Scope
            </label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger)]"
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
            <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
              {scopeDescriptions[scope]}
            </p>
          </div>

          {scope === 'everything' && (
            <label className="min-h-[44px] flex items-start gap-2.5 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] cursor-pointer text-xs">
              <input
                type="checkbox"
                data-testid="reset-also-settings-checkbox"
                checked={alsoResetSettings}
                onChange={(e) => setAlsoResetSettings(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[var(--danger)]"
              />
              <div>
                <span className="font-semibold text-[var(--text-primary)] block">
                  Also reset settings
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  Leave unchecked to preserve your Modules & Features toggles and display preferences during a full reset.
                </span>
              </div>
            </label>
          )}

          {/* Type RESET Confirmation */}
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
              Type <strong className="text-[var(--danger)] font-bold">RESET</strong> to confirm:
            </label>
            <input
              type="text"
              value={confirmationInput}
              onChange={(e) => setConfirmationInput(e.target.value)}
              placeholder="RESET"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-mono text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger)]"
            />
          </div>

          {/* Submit Reset Button */}
          <button
            type="submit"
            disabled={confirmationInput !== 'RESET' || isResetting}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[var(--danger)] hover:opacity-90 disabled:opacity-40 text-[var(--accent-fg)] text-sm font-semibold transition-opacity flex items-center justify-center gap-2"
          >
            <RotateCcw className={`w-4 h-4 ${isResetting ? 'animate-spin' : ''}`} />
            <span>{isResetting ? 'Executing Reset...' : `Execute ${scope.toUpperCase()} Reset`}</span>
          </button>
        </form>
      </div>
      </div>
    </div>
  );
};
