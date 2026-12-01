import { runTelegramMotivationSchedulerTick } from './telegramMotivation.service.js';

const TICK_INTERVAL_MS = 5 * 60 * 1000;
let motivationTimer = null;

/**
 * Runs scheduled Telegram-only Motivation checks (default slots 09:30, 14:30, 18:30 Africa/Porto-Novo).
 * Disabled until MOTIVATION_SCHEDULE_ENABLED=true (after live Phase 6 user approval).
 */
export async function runMotivationSchedulerTick(opts = {}) {
  return runTelegramMotivationSchedulerTick(opts);
}

export function startMotivationScheduler() {
  if (motivationTimer) return motivationTimer;
  motivationTimer = setInterval(() => {
    runTelegramMotivationSchedulerTick().catch((err) => {
      console.warn('[Motivation Scheduler] Tick warning:', err.message);
    });
  }, TICK_INTERVAL_MS);
  if (typeof motivationTimer.unref === 'function') {
    motivationTimer.unref();
  }
  return motivationTimer;
}

export function stopMotivationScheduler() {
  if (motivationTimer) {
    clearInterval(motivationTimer);
    motivationTimer = null;
  }
}
