import mongoose from 'mongoose';
import { ConquestTrack } from './ConquestTrack.model.js';
import { TrackStep } from './TrackStep.model.js';
import { TrackCheckpoint } from './TrackCheckpoint.model.js';
import { VentureChapter } from './VentureChapter.model.js';
import { TrackCalendarEvent } from './TrackCalendarEvent.model.js';
import {
  SEED_META_ADS_CHAPTERS,
  META_ADS_THREE_TRACKS,
  PERFUME_ECOMMERCE_RESEARCH,
} from './ventureExtensions.data.js';
import {
  ensureUserConquestSeeded,
  addDaysToDateKey,
  syncTrackCalendarEvents,
  getUserLocalDateKey,
} from './conquest.service.js';
import { aiGateway } from '../../services/aiGateway.service.js';
import { sendModuleTelegramNotification } from '../../services/telegramComposer.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { env } from '../../config/env.js';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function daysBetweenDateKeys(fromKey, toKey) {
  const [y1, m1, d1] = fromKey.split('-').map(Number);
  const [y2, m2, d2] = toKey.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export async function ensureVentureChaptersSeeded(userId) {
  const count = await VentureChapter.countDocuments({ userId, trackSlug: 'meta_ai_ads' });
  if (count === 0) {
    await VentureChapter.bulkWrite(
      SEED_META_ADS_CHAPTERS.map((ch) => ({
        updateOne: {
          filter: { userId, trackSlug: 'meta_ai_ads', chapterNumber: ch.chapterNumber },
          update: {
            $setOnInsert: {
              userId,
              trackSlug: 'meta_ai_ads',
              chapterNumber: ch.chapterNumber,
              title: ch.title,
              sourceStatus: ch.sourceStatus,
              content: ch.content,
              aiDisclaimer: '',
              reviewedByUser: ch.sourceStatus === 'imported_from_source',
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }
  return VentureChapter.find({ userId, trackSlug: 'meta_ai_ads' })
    .sort({ chapterNumber: 1 })
    .lean();
}

/**
 * Computes weekly capacity across fixed commitments (internship, CS, Languages, Body Forge)
 * plus active venture hours; warns if overloaded while protecting >=7h sleep/night.
 */
export function computeVentureCapacity({
  internshipHoursPerWeek = 24,
  csHoursPerWeek = 12,
  languagesHoursPerWeek = 4,
  workoutsHoursPerWeek = 4,
  ventureHoursPerWeek = 13,
  healthyMaxHours = 56,
} = {}) {
  const fixedHours =
    Number(internshipHoursPerWeek || 0) +
    Number(csHoursPerWeek || 0) +
    Number(languagesHoursPerWeek || 0) +
    Number(workoutsHoursPerWeek || 0);
  const totalHours = fixedHours + Number(ventureHoursPerWeek || 0);
  const overloaded = totalHours > healthyMaxHours;
  const excessHours = Math.max(0, totalHours - healthyMaxHours);

  const suggestions = overloaded
    ? [
        `Trim ${Math.min(excessHours, 4)}h from lower-priority research/polish before cutting sleep (always protect >=7h sleep/night).`,
        'Use the 3 Non-Negotiables on heavy internship days: CS minimum block, Body Forge rest/mobility respect, and 15 minutes of manual outreach.',
        'Move heavy creative production to Saturday (4h) and Tue/Thu focused blocks.',
      ]
    : ['Weekly capacity fits within a sustainable schedule while protecting >=7h sleep/night.'];

  return {
    internshipHoursPerWeek: Number(internshipHoursPerWeek || 0),
    csHoursPerWeek: Number(csHoursPerWeek || 0),
    languagesHoursPerWeek: Number(languagesHoursPerWeek || 0),
    workoutsHoursPerWeek: Number(workoutsHoursPerWeek || 0),
    ventureHoursPerWeek: Number(ventureHoursPerWeek || 0),
    fixedHours,
    totalHours,
    healthyMaxHours,
    overloaded,
    excessHours,
    suggestions,
    threeNonNegotiables: [
      'CS Track (main full-stack roadmap — never replaced)',
      'Body Forge (respect rest days and pain limits)',
      'Active Venture (one focused daily step)',
    ],
  };
}

/**
 * Evaluates Rule 8: "If numbers are low, change the message or niche before the effort."
 */
export function evaluateFunnelRule8(funnelActual = {}) {
  const messages = Number(funnelActual.messages || 0);
  const replies = Number(funnelActual.replies || 0);
  const rate = messages > 0 ? replies / messages : 0;
  const triggered = messages >= 50 && rate < 0.03;
  return {
    triggered,
    messages,
    replies,
    replyRatePct: Number((rate * 100).toFixed(1)),
    planningRangePct: '5% to 10% (planning assumption, not data)',
    guidance: triggered
      ? 'Rule 8 triggered: reply rate is far below the planning assumption. Change your opening line or test your backup niche before increasing raw DM volume.'
      : 'Keep logging numbers daily. Rule 8 automatically flags if reply rate drops below 3% after 50+ messages.',
  };
}

/**
 * Rebase Plan: shifts every incomplete step & checkpoint on a track relative to `newStartDate`,
 * syncs Calendar 'Tracks' events, and builds a practical catch-up plan for any missed days.
 */
export async function rebaseTrackPlan(
  userId,
  trackId,
  { newStartDate, now = new Date() } = {}
) {
  await ensureUserConquestSeeded(userId);
  if (!mongoose.isValidObjectId(String(trackId))) {
    throw ApiError.badRequest('Invalid track ID.');
  }
  if (!newStartDate || !DATE_KEY_REGEX.test(newStartDate)) {
    throw ApiError.badRequest('Valid newStartDate (YYYY-MM-DD) is required.');
  }

  const track = await ConquestTrack.findOne({ _id: trackId, userId });
  if (!track) throw ApiError.notFound('Track not found.');

  const [steps, checkpoints] = await Promise.all([
    TrackStep.find({ userId, track_id: track._id }).sort({ phase: 1, position: 1 }).lean(),
    TrackCheckpoint.find({ userId, track_id: track._id }).sort({ phase: 1 }).lean(),
  ]);

  const datedSteps = steps.filter((s) => s.due_date && DATE_KEY_REGEX.test(s.due_date));
  const originalBase =
    datedSteps.length > 0
      ? datedSteps.map((s) => s.due_date).sort()[0]
      : await getUserLocalDateKey(userId, now);

  const deltaDays = daysBetweenDateKeys(originalBase, newStartDate);

  const stepOps = [];
  for (const s of steps) {
    if (s.done_at) continue; // Keep completed history intact
    const nextDate = s.due_date
      ? addDaysToDateKey(s.due_date, deltaDays)
      : addDaysToDateKey(newStartDate, s.offsetDays != null ? s.offsetDays : s.phase * 7);
    stepOps.push({
      updateOne: {
        filter: { _id: s._id, userId },
        update: { $set: { due_date: nextDate } },
      },
    });
  }
  if (stepOps.length > 0) {
    await TrackStep.bulkWrite(stepOps, { ordered: false });
  }

  const cpOps = [];
  for (const cp of checkpoints) {
    if (cp.status === 'hit') continue;
    const nextDate = cp.date
      ? addDaysToDateKey(cp.date, deltaDays)
      : addDaysToDateKey(newStartDate, cp.offsetDays != null ? cp.offsetDays : cp.phase * 7);
    cpOps.push({
      updateOne: {
        filter: { _id: cp._id, userId },
        update: { $set: { date: nextDate } },
      },
    });
  }
  if (cpOps.length > 0) {
    await TrackCheckpoint.bulkWrite(cpOps, { ordered: false });
  }

  const syncRes = await syncTrackCalendarEvents(userId, track);

  const todayKey = await getUserLocalDateKey(userId, now);
  const refreshedSteps = await TrackStep.find({
    userId,
    track_id: track._id,
    done_at: null,
  })
    .sort({ due_date: 1, phase: 1, position: 1 })
    .lean();

  const missedSteps = refreshedSteps.filter((s) => s.due_date && s.due_date < todayKey);
  const catchUpPlan = missedSteps.slice(0, 5).map((s, idx) => ({
    stepId: String(s._id),
    title: s.title,
    originalDue: s.due_date,
    suggestedCatchUpDate: addDaysToDateKey(todayKey, idx),
    tip: idx === 0 ? 'Cut polish, finish the core output today.' : 'Pair with tomorrow’s regular block without cutting sleep.',
  }));

  return {
    trackId: String(track._id),
    originalBase,
    newStartDate,
    deltaDays,
    stepsRebased: stepOps.length,
    checkpointsRebased: cpOps.length,
    calendarSynced: syncRes,
    catchUpPlan,
  };
}

/**
 * Pause current active exclusive venture and switch to another exclusive venture.
 * Strictly requires explicit `confirmedMomentumLoss: true` and enforces 1-active-exclusive invariant.
 */
export async function pauseAndSwitchExclusiveTrack(
  userId,
  targetTrackId,
  { confirmedMomentumLoss = false, now = new Date() } = {}
) {
  await ensureUserConquestSeeded(userId);
  if (!confirmedMomentumLoss) {
    throw ApiError.badRequest(
      'Switching active ventures mid-stream costs momentum. Confirm with confirmedMomentumLoss: true to pause the current venture and activate the selected one.'
    );
  }
  if (!mongoose.isValidObjectId(String(targetTrackId))) {
    throw ApiError.badRequest('Invalid target track ID.');
  }

  const target = await ConquestTrack.findOne({ _id: targetTrackId, userId, kind: 'exclusive' });
  if (!target) throw ApiError.notFound('Exclusive venture not found.');
  if (target.status === 'active') {
    return { pausedTrack: null, activeTrack: target.toJSON(), alreadyActive: true };
  }

  const currentActive = await ConquestTrack.findOne({
    userId,
    kind: 'exclusive',
    status: 'active',
    _id: { $ne: target._id },
  });

  if (currentActive) {
    currentActive.status = 'ready';
    currentActive.alertPending = {
      active: false,
      message: `${currentActive.name} was paused to switch ventures.`,
      createdAt: currentActive.alertPending?.createdAt || null,
      dismissedAt: new Date(now),
    };
    await currentActive.save();
  }

  target.status = 'active';
  target.started_at = target.started_at || new Date(now);
  target.alertPending = { active: false, message: '', createdAt: null, dismissedAt: new Date(now) };
  await target.save();

  const todayKey = await getUserLocalDateKey(userId, now);
  const unscheduled = await TrackStep.find({
    userId,
    track_id: target._id,
    due_date: null,
  }).lean();
  if (unscheduled.length > 0) {
    await TrackStep.bulkWrite(
      unscheduled.map((s) => ({
        updateOne: {
          filter: { _id: s._id, userId },
          update: {
            $set: {
              due_date: addDaysToDateKey(todayKey, s.offsetDays != null ? s.offsetDays : s.phase * 7),
            },
          },
        },
      })),
      { ordered: false }
    );
  }
  await syncTrackCalendarEvents(userId, target);

  return {
    pausedTrack: currentActive ? currentActive.toJSON() : null,
    activeTrack: target.toJSON(),
    momentumWarningAcknowledged: true,
  };
}

/**
 * Sends a non-blocking [Ventures] Telegram completion alert with Accept & Later inline buttons.
 */
export async function sendVentureReadyTelegramAlert(userId, nextReadyTrack) {
  if (!nextReadyTrack) return null;
  try {
    return await sendModuleTelegramNotification({
      userId,
      source: 'ventures',
      type: 'VENTURE_READY',
      title: `${nextReadyTrack.name} Ready`,
      text: `${nextReadyTrack.name} is now unlocked and ready. It will NOT auto-start until you accept it.`,
      deepLinkPath: '/ventures',
      replyMarkup: {
        inline_keyboard: [
          [
            { text: `Accept ${nextReadyTrack.name}`, callback_data: `venture:accept:${nextReadyTrack._id}` },
            { text: 'Later', callback_data: `venture:later:${nextReadyTrack._id}` },
          ],
        ],
      },
    });
  } catch {
    return null;
  }
}

export async function draftChapterWithAi(userId, chapterId) {
  if (!mongoose.isValidObjectId(String(chapterId))) {
    throw ApiError.badRequest('Invalid chapter ID.');
  }
  const ch = await VentureChapter.findOne({ _id: chapterId, userId });
  if (!ch) throw ApiError.notFound('Chapter not found.');

  const disclaimer =
    'AI-drafted outline — NOT from the source PDF. Review carefully before acting; contains zero guaranteed income figures.';
  let content =
    `AI-Drafted Action Outline for Chapter ${ch.chapterNumber}: ${ch.title}\n\n` +
    `1. Core Principle: Keep claims honest, grounded in real products and customer proof, and never store sensitive ID/card data in checklists.\n` +
    `2. Practical Checklist: Define one concrete deliverable, test it manually on 3 real prospects, and log outcomes in Daily Log.\n` +
    `3. Review Note: Replace or supplement this draft when you import Chapter ${ch.chapterNumber} from your source PDF.`;

  if (env.NODE_ENV !== 'test') {
    try {
      const res = await aiGateway.completeText({
        messages: [
          {
            role: 'system',
            content:
              'You draft practical, honest playbook outlines for a Nigerian solo creator selling Meta video ads. Never invent income guarantees, fake stats, or legal claims. Label assumptions clearly.',
          },
          {
            role: 'user',
            content: `Write a concise 3-section practical outline for Chapter ${ch.chapterNumber}: "${ch.title}" of a Meta AI Ads playbook. Under 220 words.`,
          },
        ],
        temperature: 0.4,
      });
      if (res?.text && res.text.trim().length > 40) {
        content = res.text.trim();
      }
    } catch {
      // Deterministic outline fallback preserved
    }
  }

  ch.sourceStatus = 'ai_drafted_needs_review';
  ch.content = content;
  ch.aiDisclaimer = disclaimer;
  ch.reviewedByUser = false;
  await ch.save();
  return ch.toJSON();
}

export async function getVentureExtensionsPayload(userId, funnelActual = {}) {
  const chapters = await ensureVentureChaptersSeeded(userId);
  return {
    chapters,
    threeTracks: META_ADS_THREE_TRACKS,
    capacity: computeVentureCapacity(),
    rule8Check: evaluateFunnelRule8(funnelActual),
    perfumeResearch: PERFUME_ECOMMERCE_RESEARCH,
    noSensitiveIdNotice:
      'Security rule: Payment sign-up steps (Grey/Raenest/Cleva) are status checklists only — never enter BVN, NIN, or bank card numbers into notes.',
  };
}
