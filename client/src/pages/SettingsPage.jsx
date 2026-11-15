import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import {
  AlertTriangle,
  RotateCcw,
  ShieldAlert,
  CheckCircle2,
  Cpu,
  RefreshCw,
  Server,
  Zap,
  Crown,
} from 'lucide-react';

export const SettingsPage = () => {
  const { user, refreshUser } = useAuth();
  const [scope, setScope] = useState('everything');
  const [confirmationInput, setConfirmationInput] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const [error, setError] = useState(null);

  // AI diagnostics state
  const [aiHealth, setAiHealth] = useState(null);
  const [checkingAi, setCheckingAi] = useState(false);

  // Chess rating reset state (WP-R3)
  const [isResettingChess, setIsResettingChess] = useState(false);
  const [chessResetResult, setChessResetResult] = useState(null);

  // Body Forge Exertion Logging Mode (R1 C4)
  const [rpeMode, setRpeMode] = useState(() =>
    typeof window !== 'undefined' && localStorage.getItem('bf_rpe_mode') === 'detailed'
      ? 'detailed'
      : 'quick'
  );
  const [savingRpeMode, setSavingRpeMode] = useState(false);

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
      const res = await api.get('/health/ai');
      setAiHealth(res.data);
    } catch (err) {
      setAiHealth({ ok: false, reason: err.message || 'AI health probe failed' });
    } finally {
      setCheckingAi(false);
    }
  };

  useEffect(() => {
    checkAiHealth();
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
  }, []);

  const handleExecuteReset = async (e) => {
    e.preventDefault();
    if (confirmationInput !== 'RESET') {
      setError('You must type RESET in all caps to confirm.');
      return;
    }

    setIsResetting(true);
    setError(null);
    setResetResult(null);

    try {
      const res = await api.post('/account/reset', {
        scope,
        confirmation: confirmationInput,
      });

      setResetResult(res.data.data);
      setConfirmationInput('');

      // Wipe client caches
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch (storageErr) {
        console.warn('Storage clear warning:', storageErr);
      }

      // Refresh authentication and state
      if (refreshUser) {
        await refreshUser();
      }
    } catch (err) {
      setError(err.message || 'Failed to execute reset operation.');
    } finally {
      setIsResetting(false);
    }
  };

  const scopeDescriptions = {
    everything:
      'Wipes all training attempts, CS progress, habit history, and instructor records. Resets trainee clock to Day 1, track levels to 1, time scale to 1.0, and CS quota to 2. Preserves your account credentials and seeded curriculum/puzzles.',
    cs: 'Clears all checked CS topics, project completions, and resets your CS daily quota to 2 and streak to 0.',
    maths: 'Deletes all Mental Maths drill history and resets mental maths track level to 1.',
    languages:
      'Deletes French spelling/writing session history, resets levels, and removes uploaded audio recordings.',
    bodyweight:
      'Wipes all workout sessions, adaptive muscle states, personal records, trainee profile data, weight history, and permanently removes uploaded private photos.',
    chess: 'Resets chess habit checklists and tactics history.',
    instructors: 'Purges all stored feedback from The Mentor and The Drill Instructor.',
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

      {/* Chess Lab Rating Recalibration (WP-R3) */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-amber-500" />
            <div>
              <h2 className="font-mono text-sm font-bold uppercase tracking-wider">
                Chess Rating Recalibration
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reset your chess ratings (Bullet, Blitz, Rapid) to baseline 400 with provisional deviation (350 RD).
              </p>
            </div>
          </div>
        </div>

        {chessResetResult && (
          <div data-testid="chess-reset-success-alert" className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-mono flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Chess ratings recalibrated to 400 (provisional) successfully!</span>
          </div>
        )}

        <div className="pt-2">
          <button
            data-testid="reset-chess-rating-btn"
            type="button"
            onClick={handleResetChessRating}
            disabled={isResettingChess}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isResettingChess ? 'animate-spin' : ''}`} />
            <span>{isResettingChess ? 'Recalibrating...' : 'Reset Chess Rating to 400'}</span>
          </button>
        </div>
      </div>

      {/* Danger Zone: Scoped Account Reset */}
      <div className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/5 shadow-sm space-y-6">
        <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
          <ShieldAlert className="w-6 h-6 shrink-0" />
          <div>
            <h2 className="font-mono text-base font-bold uppercase tracking-wider">
              Danger Zone: Scoped Reset
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Reset training data to recalibrate your baseline. Operations are irreversible.
            </p>
          </div>
        </div>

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
              <option value="maths">Mental Maths (Wipe drill attempts & level)</option>
              <option value="languages">Languages (French Spelling, Writing & Audio)</option>
              <option value="bodyweight">Bodyweight Training (Reset habit records)</option>
              <option value="chess">Tactics / Chess (Reset habit records)</option>
              <option value="instructors">Instructor Messages (Purge feedback logs)</option>
            </select>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-1.5 leading-relaxed">
              {scopeDescriptions[scope]}
            </p>
          </div>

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
