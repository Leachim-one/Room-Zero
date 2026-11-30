import { MotivationSetting } from './MotivationSetting.model.js';
import { triggerMotivationEvent } from './motivationEngine.service.js';
import { CsDailySchedule } from '../../models/CsDailySchedule.js';
import { ProgressEvent } from '../../models/ProgressEvent.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../../services/csClock.service.js';
import { addDaysToDateKey } from '../../services/calendarObservances.service.js';

const TICK_INTERVAL_MS = 5 * 60 * 1000;
let motivationTimer = null;

function hhmmToMinutes(hhmm = '') {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Evaluates scheduled Motivation Engine triggers for all enabled users.
 * Strictly skips any user whose motivation_settings.enabled === false.
 */
export async function runMotivationSchedulerTick({ now = new Date() } = {}) {
  const settingsList = await MotivationSetting.find({ enabled: true }).lean();
  let triggeredCount = 0;

  for (const setting of settingsList) {
    const userId = setting.userId;
    const tz = sanitizeTimezone(setting.timezone || 'Africa/Porto-Novo');
    const nowObj = getAuthoritativeNow(tz, now);
    const nowMin = hhmmToMinutes(nowObj.localTimeHHMM);
    if (nowMin === null) continue;

    const withinSlot = (slotHHMM) => {
      const slotMin = hhmmToMinutes(slotHHMM);
      if (slotMin === null) return false;
      const diff = nowMin - slotMin;
      return diff >= 0 && diff < 20;
    };

    const sched = setting.schedule || {};

    // 1. Morning kickoff (or comeback if yesterday had zero logged ProgressEvents)
    if (withinSlot(sched.morningTime || '07:00')) {
      const yesterdayKey = addDaysToDateKey(nowObj.localDate, -1);
      const hadActivityYesterday = await ProgressEvent.exists({
        userId,
        localDate: yesterdayKey,
      });
      const morningTrigger = hadActivityYesterday ? 'morning' : 'comeback';
      const r = await triggerMotivationEvent({
        userId,
        trigger: morningTrigger,
        module: 'all',
        now,
        idempotencyKey: `${nowObj.localDate}:${morningTrigger}`,
      });
      if (r.delivered) triggeredCount += 1;
    }

    // 2. Daily 'my name' reminder
    if (withinSlot(sched.nameReminderTime || '12:30')) {
      const r = await triggerMotivationEvent({
        userId,
        trigger: 'name',
        module: 'all',
        now,
        idempotencyKey: `${nowObj.localDate}:name`,
      });
      if (r.delivered) triggeredCount += 1;
    }

    // 3. 30 minutes before any planned work block in CsDailySchedule
    const todaySchedule = await CsDailySchedule.findOne({
      userId,
      localDate: nowObj.localDate,
    }).lean();
    if (Array.isArray(todaySchedule?.blocks)) {
      for (const block of todaySchedule.blocks) {
        if (block?.status !== 'planned' || !block?.startTime) continue;
        const blockMin = hhmmToMinutes(block.startTime);
        if (blockMin === null) continue;
        const minsUntil = blockMin - nowMin;
        if (minsUntil >= 15 && minsUntil <= 35) {
          const r = await triggerMotivationEvent({
            userId,
            trigger: 'pre_block',
            module: 'cs',
            context: { next_step: block.title || 'your planned block' },
            now,
            idempotencyKey: `${nowObj.localDate}:pre_block:${block.startTime}`,
          });
          if (r.delivered) triggeredCount += 1;
        }
      }
    }

    // 4. Friday checkpoint
    const isFriday = String(nowObj.weekday || '').toLowerCase().startsWith('fri');
    if (isFriday && withinSlot(sched.fridayCheckpointTime || '17:00')) {
      const r = await triggerMotivationEvent({
        userId,
        trigger: 'friday_checkpoint',
        module: 'meta_ads',
        now,
        idempotencyKey: `${nowObj.localDate}:friday_checkpoint`,
      });
      if (r.delivered) triggeredCount += 1;
    }

    // 5. Evening close
    if (withinSlot(sched.eveningTime || '21:15')) {
      const r = await triggerMotivationEvent({
        userId,
        trigger: 'evening',
        module: 'all',
        now,
        idempotencyKey: `${nowObj.localDate}:evening`,
      });
      if (r.delivered) triggeredCount += 1;
    }
  }

  return { checkedUsers: settingsList.length, triggeredCount };
}

export function startMotivationScheduler() {
  if (motivationTimer) return motivationTimer;
  motivationTimer = setInterval(() => {
    runMotivationSchedulerTick().catch((err) => {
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
