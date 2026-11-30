import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Flame, ShieldCheck, SlidersHorizontal, ArrowUpRight } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { MOTIVATION_CHANGED_EVENT } from './TodaysWhyWidget';

function TogglePill({ checked, disabled, onClick, testId, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center shrink-0 rounded-xl ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
          checked
            ? 'bg-[var(--accent)] border-[var(--accent)]'
            : 'bg-[var(--bg-inset)] border-[var(--border-default)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

export default function MotivationSettingsCard() {
  const toast = useToast();
  const [settings, setSettings] = useState(null);
  const [capabilities, setCapabilities] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const res = await api.get('/motivation/settings');
      setSettings(res.data?.data?.settings || null);
      setCapabilities(res.data?.data?.channelCapabilities || null);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const patchSettings = async (patch, successMsg = 'Motivation Engine settings saved.') => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await api.put('/motivation/settings', patch);
      if (res.data?.data?.settings) {
        setSettings(res.data.data.settings);
      }
      window.dispatchEvent(new CustomEvent(MOTIVATION_CHANGED_EVENT));
      toast.success(successMsg);
    } catch (err) {
      toast.error(err.message || 'Could not save Motivation Engine settings.');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return null;

  return (
    <section
      data-testid="settings-motivation-card"
      aria-labelledby="settings-motivation-heading"
      className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Flame className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <h2
              id="settings-motivation-heading"
              className="text-base font-bold text-[var(--text-primary)] font-display"
            >
              Motivation Engine
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              Personal reminders grounded in your own why. Turning this off stops all motivation messages immediately while keeping your anchors and library intact.
            </p>
          </div>
        </div>

        <TogglePill
          checked={Boolean(settings.enabled)}
          disabled={saving}
          onClick={() =>
            patchSettings(
              { enabled: !settings.enabled },
              !settings.enabled
                ? 'Motivation Engine turned on.'
                : 'Motivation Engine turned off. All motivation messages stopped.'
            )
          }
          testId="motivation-master-toggle"
          label="Toggle Motivation Engine"
        />
      </div>

      {settings.enabled && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Intensity */}
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Intensity
              </div>
              <div className="flex gap-1.5">
                {[
                  [1, '1 Calm'],
                  [2, '2 Steady'],
                  [3, '3 Fire'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    disabled={saving}
                    data-testid={`motivation-intensity-${val}`}
                    onClick={() => patchSettings({ intensity: val })}
                    className={`flex-1 min-h-[44px] px-2 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                      settings.intensity === val
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Max per day */}
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>Max messages per day</span>
                <span className="font-mono text-[var(--text-primary)]">{settings.max_per_day}</span>
              </div>
              <div className="flex gap-1.5">
                {[2, 4, 6, 8].map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    disabled={saving}
                    onClick={() => patchSettings({ max_per_day: cap })}
                    className={`flex-1 min-h-[44px] py-2 rounded-xl border font-mono text-xs font-semibold transition-colors ${
                      settings.max_per_day === cap
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {cap}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Lock-screen safe & Rest-aware */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[var(--success)]" />
                  <span>Lock-screen safe (Default ON)</span>
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Shows &ldquo;Your why is waiting.&rdquo; externally. Private family anchors never appear on lock screens.
                </p>
              </div>
              <TogglePill
                checked={Boolean(settings.lockscreen_safe)}
                disabled={saving}
                onClick={() => patchSettings({ lockscreen_safe: !settings.lockscreen_safe })}
                testId="motivation-lockscreen-toggle"
                label="Toggle lock-screen-safe mode"
              />
            </div>

            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Rest-aware recovery (Default ON)
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  After 3 days of short sleep, exhaustion, or heavy mood, switches to recovery messages and cuts frequency.
                </p>
              </div>
              <TogglePill
                checked={Boolean(settings.rest_aware)}
                disabled={saving}
                onClick={() => patchSettings({ rest_aware: !settings.rest_aware })}
                testId="motivation-rest-aware-toggle"
                label="Toggle rest-aware mode"
              />
            </div>
          </div>

          {/* Quiet Hours & Delivery Channels */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-primary)]">Quiet Hours</span>
                <TogglePill
                  checked={Boolean(settings.quiet_hours?.enabled)}
                  disabled={saving}
                  onClick={() =>
                    patchSettings({
                      quiet_hours: {
                        ...settings.quiet_hours,
                        enabled: !settings.quiet_hours?.enabled,
                      },
                    })
                  }
                  testId="motivation-quiet-hours-toggle"
                  label="Toggle quiet hours"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-[var(--text-muted)]">Start</span>
                  <input
                    type="time"
                    value={settings.quiet_hours?.start || '23:00'}
                    onChange={(e) =>
                      patchSettings({
                        quiet_hours: { ...settings.quiet_hours, start: e.target.value },
                      })
                    }
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-muted)]">End</span>
                  <input
                    type="time"
                    value={settings.quiet_hours?.end || '06:00'}
                    onChange={(e) =>
                      patchSettings({
                        quiet_hours: { ...settings.quiet_hours, end: e.target.value },
                      })
                    }
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono"
                  />
                </label>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <div className="text-xs font-bold text-[var(--text-primary)]">Delivery Channels</div>
              {[
                ['inApp', 'In-App Notification Center', true],
                [
                  'webPush',
                  `Web Push (VAPID ${capabilities?.webPush?.ready ? 'Ready' : 'Needs server keys'})`,
                  true,
                ],
                [
                  'telegram',
                  `Telegram (Optional · ${capabilities?.telegram?.ready ? 'Bot configured' : 'Set bot token'})`,
                  true,
                ],
              ].map(([chKey, chLabel]) => (
                <div key={chKey} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-secondary)]">{chLabel}</span>
                  <TogglePill
                    checked={Boolean(settings.channels?.[chKey])}
                    disabled={saving}
                    onClick={() =>
                      patchSettings({
                        channels: {
                          ...settings.channels,
                          [chKey]: !settings.channels?.[chKey],
                        },
                      })
                    }
                    testId={`motivation-channel-${chKey}`}
                    label={`Toggle ${chLabel}`}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-[var(--text-muted)]">
              14-day no-repeat protection active across all 40+ messages.
            </span>
            <Link
              to="/motivation"
              data-testid="settings-open-motivation-admin"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors no-underline"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Manage Anchors &amp; Messages</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
