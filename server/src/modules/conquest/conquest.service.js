import mongoose from 'mongoose';
import { ConquestTrack } from './ConquestTrack.model.js';
import { TrackStep } from './TrackStep.model.js';
import { TrackCheckpoint } from './TrackCheckpoint.model.js';
import { ConquestDailyLog } from './ConquestDailyLog.model.js';
import { MetaAdsLead, LEAD_CHANNELS, LEAD_STATUSES } from './MetaAdsLead.model.js';
import { MetaAdsTemplate } from './MetaAdsTemplate.model.js';
import { MetaAdsJob } from './MetaAdsJob.model.js';
import { MetaAdsPriceMenu } from './MetaAdsPriceMenu.model.js';
import { TrackCalendarEvent } from './TrackCalendarEvent.model.js';
import { TreasuryIncomeQueue } from './TreasuryIncomeQueue.model.js';
import {
  PINNED_META_ADS_RULES,
  FUNNEL_PLANNING_ASSUMPTION,
  SEED_TRACKS,
  SEED_META_ADS_STEPS,
  SEED_META_ADS_CHECKPOINTS,
  SEED_PERFUME_STEPS,
  SEED_PERFUME_CHECKPOINTS,
  SEED_EMPTY_TEMPLATES,
  SEED_PRICE_MENU,
} from './conquestSeed.data.js';
import { parseCsvRecords, serializeLeadsToCsv } from './csv.util.js';
import { TrackState } from '../../models/TrackState.js';
import { CsStageProgress } from '../../models/CsStageProgress.js';
import { User } from '../../models/User.js';
import { isModuleEnabledForUser } from '../navigation/moduleFlags.service.js';
import { triggerMotivationEvent } from '../motivation/motivationEngine.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../../services/csClock.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { env } from '../../config/env.js';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const STAGE_ORDER = Object.freeze({
  found: 0,
  messaged: 1,
  replied: 2,
  'preview sent': 3,
  quoted: 4,
  'deposit paid': 5,
  delivered: 6,
  'balance paid': 7,
  lost: -1,
});

export function addDaysToDateKey(dateKey, deltaDays) {
  if (!DATE_KEY_REGEX.test(String(dateKey || ''))) return null;
  const [y, m, d] = String(dateKey).split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d) + Number(deltaDays || 0) * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

export async function getUserLocalDateKey(userId, now = new Date()) {
  const user = await User.findById(userId).select('timezone').lean();
  const tz = sanitizeTimezone(user?.timezone || env.DEFAULT_TZ || 'Africa/Lagos');
  return getAuthoritativeNow(tz, now).localDate;
}

async function fireMotivationSafe(params) {
  try {
    return await triggerMotivationEvent({
      ...params,
      requestedChannels: ['inApp'],
    });
  } catch {
    return null;
  }
}

async function upsertCalendarEventForStep(userId, track, step) {
  if (!step.due_date || !DATE_KEY_REGEX.test(step.due_date)) return null;
  const sourceKey = `step:${step._id}`;
  return TrackCalendarEvent.findOneAndUpdate(
    { userId, sourceKey },
    {
      $set: {
        category: 'Tracks',
        kind: 'step',
        trackId: track._id,
        trackName: track.name,
        stepId: step._id,
        title: `[${track.name}] ${step.title}`,
        date: step.due_date,
        details: step.details || '',
        completed: Boolean(step.done_at),
      },
      $setOnInsert: {
        userId,
        sourceKey,
      },
    },
    { upsert: true, new: true }
  );
}

async function upsertCalendarEventForCheckpoint(userId, track, cp) {
  if (!cp.date || !DATE_KEY_REGEX.test(cp.date)) return null;
  const sourceKey = `checkpoint:${cp._id}`;
  return TrackCalendarEvent.findOneAndUpdate(
    { userId, sourceKey },
    {
      $set: {
        category: 'Tracks',
        kind: 'checkpoint',
        trackId: track._id,
        trackName: track.name,
        checkpointId: cp._id,
        title: `[Checkpoint] ${cp.title}`,
        date: cp.date,
        details: `Target: ${cp.target}`,
        completed: cp.status === 'hit',
      },
      $setOnInsert: {
        userId,
        sourceKey,
      },
    },
    { upsert: true, new: true }
  );
}

export async function syncTrackCalendarEvents(userId, track) {
  if (!track || (track.status !== 'active' && track.status !== 'done')) {
    return { stepsSynced: 0, checkpointsSynced: 0 };
  }
  const [steps, checkpoints] = await Promise.all([
    TrackStep.find({ userId, track_id: track._id, due_date: { $ne: null } }).lean(),
    TrackCheckpoint.find({ userId, track_id: track._id, date: { $ne: null } }).lean(),
  ]);

  const ops = [];
  let stepsSynced = 0;
  for (const step of steps) {
    if (!step.due_date || !DATE_KEY_REGEX.test(step.due_date)) continue;
    const sourceKey = `step:${step._id}`;
    ops.push({
      updateOne: {
        filter: { userId, sourceKey },
        update: {
          $set: {
            category: 'Tracks',
            kind: 'step',
            trackId: track._id,
            trackName: track.name,
            stepId: step._id,
            title: `[${track.name}] ${step.title}`,
            date: step.due_date,
            details: step.details || '',
            completed: Boolean(step.done_at),
          },
          $setOnInsert: { userId, sourceKey },
        },
        upsert: true,
      },
    });
    stepsSynced += 1;
  }

  let checkpointsSynced = 0;
  for (const cp of checkpoints) {
    if (!cp.date || !DATE_KEY_REGEX.test(cp.date)) continue;
    const sourceKey = `checkpoint:${cp._id}`;
    ops.push({
      updateOne: {
        filter: { userId, sourceKey },
        update: {
          $set: {
            category: 'Tracks',
            kind: 'checkpoint',
            trackId: track._id,
            trackName: track.name,
            checkpointId: cp._id,
            title: `[Checkpoint] ${cp.title}`,
            date: cp.date,
            details: `Target: ${cp.target}`,
            completed: cp.status === 'hit',
          },
          $setOnInsert: { userId, sourceKey },
        },
        upsert: true,
      },
    });
    checkpointsSynced += 1;
  }

  if (ops.length > 0) {
    await TrackCalendarEvent.bulkWrite(ops, { ordered: false });
  }

  return { stepsSynced, checkpointsSynced };
}

/**
 * Idempotently seeds tracks, Meta AI Ads & Perfume E-commerce phases/checkpoints,
 * empty templates, and the editable price menu for a user.
 */
export async function ensureUserConquestSeeded(userId) {
  const existingTracks = await ConquestTrack.find({ userId }).lean();
  const bySlug = new Map(existingTracks.map((t) => [t.slug, t]));

  for (const seed of SEED_TRACKS) {
    if (!bySlug.has(seed.slug)) {
      const created = await ConquestTrack.findOneAndUpdate(
        { userId, slug: seed.slug },
        {
          $setOnInsert: {
            userId,
            slug: seed.slug,
            name: seed.name,
            kind: seed.kind,
            status: seed.status,
            sequenceOrder: seed.sequenceOrder,
            description: seed.description,
            offerText: seed.offerText,
            timeBudget: seed.timeBudget,
            realisticTarget: seed.realisticTarget,
            started_at: seed.status === 'active' ? new Date() : null,
            done_at: null,
            alertPending: { active: false, message: '', createdAt: null, dismissedAt: null },
          },
        },
        { upsert: true, new: true }
      ).lean();
      bySlug.set(seed.slug, created);
    }
  }

  const metaTrack = bySlug.get('meta_ai_ads');
  const perfumeTrack = bySlug.get('perfume_ecommerce');

  // Seed steps & checkpoints idempotently
  const seedTrackItems = async (track, steps, checkpoints) => {
    if (!track) return;
    const existingStepCount = await TrackStep.countDocuments({ userId, track_id: track._id });
    if (existingStepCount === 0) {
      await TrackStep.bulkWrite(
        steps.map((s) => ({
          updateOne: {
            filter: { userId, track_id: track._id, seedKey: s.seedKey },
            update: {
              $setOnInsert: {
                userId,
                track_id: track._id,
                seedKey: s.seedKey,
                phase: s.phase,
                phaseTitle: s.phaseTitle,
                phaseWindow: s.phaseWindow || '',
                position: s.position,
                title: s.title,
                details: s.details || '',
                due_date: s.due_date || null,
                offsetDays: s.offsetDays ?? null,
                required: s.required !== false,
                done_at: null,
                evidence_note: '',
              },
            },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }

    const existingCpCount = await TrackCheckpoint.countDocuments({ userId, track_id: track._id });
    if (existingCpCount === 0) {
      await TrackCheckpoint.bulkWrite(
        checkpoints.map((cp) => ({
          updateOne: {
            filter: { userId, track_id: track._id, seedKey: cp.seedKey },
            update: {
              $setOnInsert: {
                userId,
                track_id: track._id,
                seedKey: cp.seedKey,
                phase: cp.phase,
                title: cp.title,
                date: cp.date || null,
                offsetDays: cp.offsetDays ?? null,
                target: cp.target,
                actual: '',
                status: 'pending',
                action_if_missed: cp.action_if_missed,
                evaluated_at: null,
              },
            },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
  };

  await Promise.all([
    seedTrackItems(metaTrack, SEED_META_ADS_STEPS, SEED_META_ADS_CHECKPOINTS),
    seedTrackItems(perfumeTrack, SEED_PERFUME_STEPS, SEED_PERFUME_CHECKPOINTS),
  ]);

  // Seed empty templates
  const tplCount = await MetaAdsTemplate.countDocuments({ userId });
  if (tplCount === 0) {
    await MetaAdsTemplate.bulkWrite(
      SEED_EMPTY_TEMPLATES.map((tpl) => ({
        updateOne: {
          filter: { userId, seedKey: tpl.seedKey },
          update: {
            $setOnInsert: {
              userId,
              seedKey: tpl.seedKey,
              category: tpl.category,
              title: tpl.title,
              placeholderHint: tpl.placeholderHint,
              content: tpl.content,
              isSeed: true,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }

  // Seed default editable price menu
  await MetaAdsPriceMenu.findOneAndUpdate(
    { userId },
    {
      $setOnInsert: {
        userId,
        fxRateNgnPerUsd: SEED_PRICE_MENU.fxRateNgnPerUsd,
        fxReminderNote: SEED_PRICE_MENU.fxReminderNote,
        tiers: SEED_PRICE_MENU.tiers,
      },
    },
    { upsert: true, new: true }
  );

  // Sync active Meta AI Ads calendar events if none exist yet for active track
  if (metaTrack && metaTrack.status === 'active') {
    const existingTrackCal = await TrackCalendarEvent.countDocuments({
      userId,
      trackId: metaTrack._id,
    });
    if (existingTrackCal === 0) {
      await syncTrackCalendarEvents(userId, metaTrack);
    }
  }

  return ConquestTrack.find({ userId }).sort({ sequenceOrder: 1 }).lean();
}

/**
 * Read-only summary of Michael's untouched CS / Full-Stack primary track.
 */
export async function getPrimaryCsSummary(userId) {
  const [csState, stages] = await Promise.all([
    TrackState.findOne({ userId, track: 'cs' }).lean(),
    CsStageProgress.find({ userId }).sort({ order: 1 }).lean(),
  ]);

  const totalStages = stages.length;
  const passedStages = stages.filter((s) => s.status === 'passed').length;
  const activeStage =
    stages.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
    stages[0] ||
    null;

  return {
    name: 'CS / Full-Stack Roadmap',
    kind: 'primary',
    status: 'active',
    route: '/cs',
    readOnly: true,
    currentLevelId: csState?.currentLevelId || 'l0',
    csQuota: csState?.csQuota || 2,
    csStreak: csState?.csStreak || 0,
    totalStages,
    passedStages,
    activeStageTitle: activeStage?.title || 'Open CS Track to continue your roadmap',
    progressPct: totalStages > 0 ? Math.round((passedStages / totalStages) * 100) : 0,
  };
}

export function buildPhasesSummary(steps = []) {
  const map = new Map();
  for (const step of steps) {
    if (!map.has(step.phase)) {
      map.set(step.phase, {
        phase: step.phase,
        phaseTitle: step.phaseTitle,
        phaseWindow: step.phaseWindow || '',
        totalSteps: 0,
        requiredSteps: 0,
        doneSteps: 0,
        doneRequiredSteps: 0,
        steps: [],
      });
    }
    const bucket = map.get(step.phase);
    bucket.totalSteps += 1;
    if (step.required) bucket.requiredSteps += 1;
    if (step.done_at) {
      bucket.doneSteps += 1;
      if (step.required) bucket.doneRequiredSteps += 1;
    }
    bucket.steps.push(step);
  }

  return [...map.values()]
    .sort((a, b) => a.phase - b.phase)
    .map((p) => ({
      ...p,
      progressPct:
        p.totalSteps > 0 ? Math.round((p.doneSteps / p.totalSteps) * 100) : 0,
    }));
}

/**
 * Pure funnel builder from leads, jobs, and daily logs, explicitly paired with
 * the planning assumption ("Planning assumption, not data").
 */
export function computeMetaAdsFunnel(leads = [], jobs = [], dailyLogs = []) {
  let messagedLeads = 0;
  let repliedLeads = 0;
  let previewLeads = 0;
  let quotedLeads = 0;
  let depositLeads = 0;
  let paidLeads = 0;

  for (const lead of leads) {
    const rank = STAGE_ORDER[lead.status] ?? 0;
    const hasBeenMessaged = Boolean(lead.date_messaged) || rank >= 1;
    if (hasBeenMessaged) messagedLeads += 1;
    if (rank >= 2) repliedLeads += 1;
    if (rank >= 3) previewLeads += 1;
    if (rank >= 4) quotedLeads += 1;
    if (rank >= 5) depositLeads += 1;
    if (rank >= 7) paidLeads += 1;
  }

  const jobDeposits = jobs.filter((j) => j.depositReceived).length;
  const jobFullyPaid = jobs.filter((j) => j.balancePaid).length;

  const dailyTotals = dailyLogs.reduce(
    (acc, log) => {
      acc.hours += Number(log.hours || 0);
      acc.messages += Number(log.counters?.messages || 0);
      acc.replies += Number(log.counters?.replies || 0);
      acc.previews += Number(log.counters?.previews || 0);
      acc.quotes += Number(log.counters?.quotes || 0);
      acc.deposits += Number(log.counters?.deposits || 0);
      acc.income += Number(log.counters?.income || 0);
      return acc;
    },
    { hours: 0, messages: 0, replies: 0, previews: 0, quotes: 0, deposits: 0, income: 0 }
  );

  const actual = {
    totalLeads: leads.length,
    messages: Math.max(messagedLeads, dailyTotals.messages),
    replies: Math.max(repliedLeads, dailyTotals.replies),
    previews: Math.max(previewLeads, dailyTotals.previews),
    quotes: Math.max(quotedLeads, dailyTotals.quotes),
    deposits: Math.max(depositLeads, jobDeposits, dailyTotals.deposits),
    paid: Math.max(paidLeads, jobFullyPaid),
    pipelineCounts: {
      found: leads.filter((l) => l.status === 'found').length,
      messaged: messagedLeads,
      replied: repliedLeads,
      previews: previewLeads,
      quotes: quotedLeads,
      deposits: Math.max(depositLeads, jobDeposits),
      paid: Math.max(paidLeads, jobFullyPaid),
      lost: leads.filter((l) => l.status === 'lost').length,
    },
    dailyLogTotals: dailyTotals,
  };

  const replyRatePct =
    actual.messages > 0 ? Number(((actual.replies / actual.messages) * 100).toFixed(1)) : 0;

  return {
    actual,
    replyRatePct,
    planningAssumption: FUNNEL_PLANNING_ASSUMPTION,
  };
}

export async function getConquestOverview(userId, { now = new Date() } = {}) {
  const tracks = await ensureUserConquestSeeded(userId);
  const todayKey = await getUserLocalDateKey(userId, now);

  const exclusiveTracks = tracks.filter((t) => t.kind === 'exclusive');
  const activeExclusive = exclusiveTracks.find((t) => t.status === 'active') || null;
  const readyTracks = exclusiveTracks.filter((t) => t.status === 'ready');
  const pendingAlerts = readyTracks
    .filter((t) => t.alertPending?.active)
    .map((t) => ({
      trackId: String(t._id),
      slug: t.slug,
      trackName: t.name,
      message: t.alertPending.message || `${t.name} is ready. Accept to start?`,
      createdAt: t.alertPending.createdAt,
    }));

  const [
    primaryCs,
    allSteps,
    allCheckpoints,
    dailyLogs,
    leads,
    templates,
    jobs,
    priceMenu,
    treasuryFeed,
    treasuryEnabled,
  ] = await Promise.all([
    getPrimaryCsSummary(userId),
    TrackStep.find({ userId }).sort({ phase: 1, position: 1 }).lean(),
    TrackCheckpoint.find({ userId }).sort({ phase: 1, date: 1 }).lean(),
    ConquestDailyLog.find({ userId }).sort({ date: -1 }).limit(60).lean(),
    MetaAdsLead.find({ userId }).sort({ updatedAt: -1 }).lean(),
    MetaAdsTemplate.find({ userId }).sort({ category: 1, createdAt: 1 }).lean(),
    MetaAdsJob.find({ userId }).sort({ createdAt: -1 }).lean(),
    MetaAdsPriceMenu.findOne({ userId }).lean(),
    TreasuryIncomeQueue.find({ userId }).sort({ paidAt: -1 }).limit(50).lean(),
    isModuleEnabledForUser(userId, 'treasury'),
  ]);

  const tracksDetailed = exclusiveTracks.map((track) => {
    const tSteps = allSteps.filter((s) => String(s.track_id) === String(track._id));
    const tCheckpoints = allCheckpoints.filter((c) => String(c.track_id) === String(track._id));
    const requiredSteps = tSteps.filter((s) => s.required);
    const doneRequiredSteps = requiredSteps.filter((s) => Boolean(s.done_at));
    const doneTotalSteps = tSteps.filter((s) => Boolean(s.done_at));
    const nextStep = tSteps.find((s) => !s.done_at) || null;
    return {
      ...track,
      totalSteps: tSteps.length,
      doneSteps: doneTotalSteps.length,
      requiredStepsCount: requiredSteps.length,
      doneRequiredStepsCount: doneRequiredSteps.length,
      progressPct: tSteps.length > 0 ? Math.round((doneTotalSteps.length / tSteps.length) * 100) : 0,
      phases: buildPhasesSummary(tSteps),
      checkpoints: tCheckpoints,
      nextStep,
    };
  });

  // Today panel computation (manual tracking only; never sends messages)
  const metaTrack = exclusiveTracks.find((t) => t.slug === 'meta_ai_ads');
  const todayLog =
    dailyLogs.find(
      (l) =>
        l.date === todayKey &&
        (!activeExclusive || String(l.track_id) === String(activeExclusive._id))
    ) ||
    dailyLogs.find((l) => l.date === todayKey) ||
    null;

  const followupsDue = [];
  for (const lead of leads) {
    if (lead.status === 'lost' || lead.status === 'balance paid') continue;
    for (const fu of lead.followups || []) {
      if (!fu.doneAt && fu.dueDate && fu.dueDate <= todayKey) {
        followupsDue.push({
          leadId: String(lead._id),
          business: lead.business,
          channel: lead.channel,
          status: lead.status,
          dayOffset: fu.dayOffset,
          dueDate: fu.dueDate,
          overdue: fu.dueDate < todayKey,
        });
      }
    }
  }
  followupsDue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const activeSteps = activeExclusive
    ? allSteps.filter((s) => String(s.track_id) === String(activeExclusive._id))
    : [];
  const stepsDueToday = activeSteps.filter(
    (s) => !s.done_at && s.due_date && s.due_date <= todayKey
  );
  const unmessagedLeadsCount = leads.filter((l) => l.status === 'found').length;

  const dmGoal = 15;
  const dmsSentToday = Number(todayLog?.counters?.messages || 0);

  const funnel = computeMetaAdsFunnel(leads, jobs, dailyLogs);

  return {
    todayKey,
    primaryCs,
    tracks: tracksDetailed,
    activeExclusiveTrackId: activeExclusive ? String(activeExclusive._id) : null,
    metaTrackId: metaTrack ? String(metaTrack._id) : null,
    pendingAlerts,
    todayPanel: {
      date: todayKey,
      dmGoal,
      dmsSentToday,
      dmsRemaining: Math.max(0, dmGoal - dmsSentToday),
      messagesDue: Math.max(0, dmGoal - dmsSentToday),
      unmessagedLeadsCount,
      followupsDue,
      stepsDueToday,
      manualOnlyNote: 'Manual tracking only — you write and send every message yourself.',
    },
    dailyLogs,
    todayLog,
    leads,
    funnel,
    templates,
    jobs,
    priceMenu,
    pinnedRules: PINNED_META_ADS_RULES,
    treasuryEnabled,
    treasuryFeed,
  };
}

/**
 * Lightweight Dashboard "Next step" card payload.
 */
export async function getConquestNextStepSummary(userId, { now = new Date() } = {}) {
  const tracks = await ensureUserConquestSeeded(userId);
  const todayKey = await getUserLocalDateKey(userId, now);

  const exclusiveTracks = tracks.filter((t) => t.kind === 'exclusive');
  const activeExclusive = exclusiveTracks.find((t) => t.status === 'active') || null;
  const readyTrack = exclusiveTracks.find((t) => t.status === 'ready') || null;

  let nextStep = null;
  let nextCheckpoint = null;
  let progressPct = 0;
  let doneSteps = 0;
  let totalSteps = 0;

  if (activeExclusive) {
    const [steps, checkpoints] = await Promise.all([
      TrackStep.find({ userId, track_id: activeExclusive._id })
        .sort({ phase: 1, position: 1 })
        .lean(),
      TrackCheckpoint.find({ userId, track_id: activeExclusive._id })
        .sort({ phase: 1, date: 1 })
        .lean(),
    ]);
    totalSteps = steps.length;
    doneSteps = steps.filter((s) => Boolean(s.done_at)).length;
    progressPct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;
    nextStep = steps.find((s) => !s.done_at) || null;
    nextCheckpoint = checkpoints.find((c) => c.status === 'pending') || checkpoints[0] || null;
  }

  const leads = await MetaAdsLead.find({
    userId,
    status: { $nin: ['lost', 'balance paid'] },
    'followups.0': { $exists: true },
  })
    .select('followups')
    .lean();

  let followupsDueCount = 0;
  for (const l of leads) {
    for (const fu of l.followups || []) {
      if (!fu.doneAt && fu.dueDate && fu.dueDate <= todayKey) {
        followupsDueCount += 1;
      }
    }
  }

  return {
    todayKey,
    activeTrack: activeExclusive
      ? {
          id: String(activeExclusive._id),
          slug: activeExclusive.slug,
          name: activeExclusive.name,
          status: activeExclusive.status,
          progressPct,
          doneSteps,
          totalSteps,
        }
      : null,
    nextStep: nextStep
      ? {
          id: String(nextStep._id),
          phase: nextStep.phase,
          phaseTitle: nextStep.phaseTitle,
          title: nextStep.title,
          details: nextStep.details,
          due_date: nextStep.due_date,
        }
      : null,
    nextCheckpoint: nextCheckpoint
      ? {
          id: String(nextCheckpoint._id),
          title: nextCheckpoint.title,
          date: nextCheckpoint.date,
          target: nextCheckpoint.target,
          status: nextCheckpoint.status,
        }
      : null,
    readyTrackAlert: readyTrack
      ? {
          trackId: String(readyTrack._id),
          trackName: readyTrack.name,
          active: Boolean(readyTrack.alertPending?.active),
          message:
            readyTrack.alertPending?.message || `${readyTrack.name} is ready. Accept to start?`,
        }
      : null,
    followupsDueCount,
  };
}

/**
 * Marks the currently active exclusive track as 'done', transitions the next locked
 * exclusive track to 'ready' (NEVER 'active'), and creates its ready alert.
 */
export async function completeExclusiveTrack(
  userId,
  trackId,
  { confirmed = false, reason = 'manual', now = new Date() } = {}
) {
  await ensureUserConquestSeeded(userId);
  if (!mongoose.isValidObjectId(String(trackId))) {
    throw ApiError.badRequest('Invalid track ID.');
  }

  const track = await ConquestTrack.findOne({ _id: trackId, userId });
  if (!track) throw ApiError.notFound('Track not found.');
  if (track.kind !== 'exclusive') {
    throw ApiError.badRequest('The primary CS / Full-Stack track cannot be closed from Conquest.');
  }
  if (reason === 'manual' && !confirmed) {
    throw ApiError.badRequest('Manual track completion requires explicit confirmation.');
  }
  if (track.status === 'done') {
    const readyNext = await ConquestTrack.findOne({
      userId,
      kind: 'exclusive',
      status: 'ready',
    })
      .sort({ sequenceOrder: 1 })
      .lean();
    return {
      completedTrack: track.toJSON(),
      nextReadyTrack: readyNext,
      alert: readyNext?.alertPending?.active ? readyNext.alertPending : null,
      alreadyDone: true,
    };
  }
  if (track.status !== 'active') {
    throw ApiError.badRequest('Only an active exclusive track can be marked complete.');
  }

  track.status = 'done';
  track.done_at = new Date(now);
  await track.save();

  // Transition the next locked exclusive track to 'ready' (NEVER auto-start!)
  const nextLocked = await ConquestTrack.findOne({
    userId,
    kind: 'exclusive',
    status: 'locked',
    sequenceOrder: { $gt: track.sequenceOrder },
  }).sort({ sequenceOrder: 1 });

  let nextReadyTrack = null;
  let alert = null;
  if (nextLocked) {
    nextLocked.status = 'ready';
    nextLocked.alertPending = {
      active: true,
      message: `${nextLocked.name} is ready. Accept to start?`,
      createdAt: new Date(now),
      dismissedAt: null,
    };
    await nextLocked.save();
    nextReadyTrack = nextLocked.toJSON();
    alert = {
      trackId: String(nextLocked._id),
      trackName: nextLocked.name,
      message: nextLocked.alertPending.message,
      createdAt: nextLocked.alertPending.createdAt,
    };
  }

  // Fire Motivation Engine trigger for track completion
  await fireMotivationSafe({
    userId,
    trigger: 'checkpoint_hit',
    module: track.slug === 'meta_ai_ads' ? 'meta_ads' : 'all',
    tokensOverride: {
      goal: `${track.name} completed`,
      next_step: nextReadyTrack
        ? `Review ${nextReadyTrack.name} and Accept when ready`
        : 'Celebrate and review your numbers',
    },
    bypassQuietHours: true,
    bypassCap: true,
  });

  return {
    completedTrack: track.toJSON(),
    nextReadyTrack,
    alert,
    alreadyDone: false,
  };
}

/**
 * Accepts a 'ready' exclusive track, enforcing that NO other exclusive track is active,
 * sets it to 'active', computes due dates from the accept date, and creates its
 * calendar events under category 'Tracks'.
 */
export async function acceptReadyTrack(userId, trackId, { startDate = null, now = new Date() } = {}) {
  await ensureUserConquestSeeded(userId);
  if (!mongoose.isValidObjectId(String(trackId))) {
    throw ApiError.badRequest('Invalid track ID.');
  }

  const track = await ConquestTrack.findOne({ _id: trackId, userId });
  if (!track) throw ApiError.notFound('Track not found.');
  if (track.kind !== 'exclusive') {
    throw ApiError.badRequest('Only exclusive tracks use Accept activation.');
  }

  const existingActive = await ConquestTrack.findOne({
    userId,
    kind: 'exclusive',
    status: 'active',
    _id: { $ne: track._id },
  }).lean();
  if (existingActive) {
    throw ApiError.conflict(
      `Cannot activate ${track.name}: "${existingActive.name}" is still active. Only one exclusive track may be active at a time.`
    );
  }

  if (track.status !== 'ready') {
    throw ApiError.badRequest(
      track.status === 'active'
        ? `${track.name} is already active.`
        : `${track.name} is currently "${track.status}". Complete the previous exclusive track first.`
    );
  }

  const baseDateKey =
    startDate && DATE_KEY_REGEX.test(startDate)
      ? startDate
      : await getUserLocalDateKey(userId, now);

  track.status = 'active';
  track.started_at = new Date(now);
  track.alertPending = {
    active: false,
    message: track.alertPending?.message || '',
    createdAt: track.alertPending?.createdAt || null,
    dismissedAt: new Date(now),
  };

  try {
    await track.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw ApiError.conflict(
        'Another exclusive track is already active. Only one exclusive track may be active at a time.'
      );
    }
    throw err;
  }

  // Schedule due dates for every step & checkpoint using offsetDays from Accept date
  const [steps, checkpoints] = await Promise.all([
    TrackStep.find({ userId, track_id: track._id }).sort({ phase: 1, position: 1 }).lean(),
    TrackCheckpoint.find({ userId, track_id: track._id }).sort({ phase: 1 }).lean(),
  ]);

  const stepOps = [];
  for (const step of steps) {
    if (!step.due_date) {
      const offset = step.offsetDays != null ? step.offsetDays : step.phase * 7;
      stepOps.push({
        updateOne: {
          filter: { _id: step._id, userId },
          update: { $set: { due_date: addDaysToDateKey(baseDateKey, offset) } },
        },
      });
    }
  }
  if (stepOps.length > 0) {
    await TrackStep.bulkWrite(stepOps, { ordered: false });
  }

  const cpOps = [];
  for (const cp of checkpoints) {
    if (!cp.date) {
      const offset = cp.offsetDays != null ? cp.offsetDays : cp.phase * 7;
      cpOps.push({
        updateOne: {
          filter: { _id: cp._id, userId },
          update: { $set: { date: addDaysToDateKey(baseDateKey, offset) } },
        },
      });
    }
  }
  if (cpOps.length > 0) {
    await TrackCheckpoint.bulkWrite(cpOps, { ordered: false });
  }

  const { stepsSynced: scheduledStepsCount, checkpointsSynced: scheduledCheckpointsCount } =
    await syncTrackCalendarEvents(userId, track);

  await fireMotivationSafe({
    userId,
    trigger: 'track_step',
    module: 'all',
    tokensOverride: {
      goal: track.name,
      next_step: steps[0]?.title || track.name,
    },
    bypassQuietHours: true,
    bypassCap: true,
  });

  return {
    track: track.toJSON(),
    startDate: baseDateKey,
    scheduledStepsCount,
    scheduledCheckpointsCount,
  };
}

/**
 * "Not yet" action on a ready track: dismisses the banner without activating or scheduling.
 */
export async function deferReadyTrack(userId, trackId, { now = new Date() } = {}) {
  await ensureUserConquestSeeded(userId);
  if (!mongoose.isValidObjectId(String(trackId))) {
    throw ApiError.badRequest('Invalid track ID.');
  }
  const track = await ConquestTrack.findOne({ _id: trackId, userId });
  if (!track) throw ApiError.notFound('Track not found.');
  if (track.status !== 'ready') {
    throw ApiError.badRequest('Only a ready track can be deferred.');
  }

  track.alertPending = {
    active: false,
    message: track.alertPending?.message || `${track.name} is ready. Accept to start?`,
    createdAt: track.alertPending?.createdAt || null,
    dismissedAt: new Date(now),
  };
  await track.save();
  return track.toJSON();
}

export async function updateTrackStep(userId, stepId, updates = {}, { now = new Date() } = {}) {
  await ensureUserConquestSeeded(userId);
  if (!mongoose.isValidObjectId(String(stepId))) {
    throw ApiError.badRequest('Invalid step ID.');
  }
  const step = await TrackStep.findOne({ _id: stepId, userId });
  if (!step) throw ApiError.notFound('Track step not found.');

  const track = await ConquestTrack.findOne({ _id: step.track_id, userId });
  if (!track) throw ApiError.notFound('Parent track not found.');
  if (track.status === 'locked' || track.status === 'ready') {
    throw ApiError.badRequest(`Accept "${track.name}" before checking off its steps.`);
  }

  const wasDone = Boolean(step.done_at);
  if (typeof updates.done === 'boolean') {
    step.done_at = updates.done ? new Date(now) : null;
  }
  if (typeof updates.evidence_note === 'string') {
    step.evidence_note = updates.evidence_note.trim();
  }
  if (updates.due_date !== undefined) {
    step.due_date =
      updates.due_date && DATE_KEY_REGEX.test(updates.due_date) ? updates.due_date : null;
  }
  await step.save();

  // Sync calendar event
  if (step.due_date) {
    await upsertCalendarEventForStep(userId, track, step);
  } else {
    await TrackCalendarEvent.deleteOne({ userId, sourceKey: `step:${step._id}` });
  }

  let trackCompletion = null;
  const isNowDone = Boolean(step.done_at);

  if (!wasDone && isNowDone) {
    const remainingRequired = await TrackStep.find({
      userId,
      track_id: track._id,
      required: true,
      done_at: null,
    })
      .sort({ phase: 1, position: 1 })
      .lean();

    const nextStepTitle = remainingRequired[0]?.title || track.name;
    await fireMotivationSafe({
      userId,
      trigger: 'track_step',
      module: track.slug === 'meta_ai_ads' ? 'meta_ads' : 'all',
      tokensOverride: {
        goal: track.name,
        next_step: nextStepTitle,
      },
    });

    if (track.kind === 'exclusive' && track.status === 'active' && remainingRequired.length === 0) {
      trackCompletion = await completeExclusiveTrack(userId, track._id, {
        confirmed: true,
        reason: 'all_required_steps_done',
        now,
      });
    }
  }

  return {
    step: step.toJSON(),
    trackCompletion,
  };
}

export async function updateTrackCheckpoint(
  userId,
  checkpointId,
  updates = {},
  { now = new Date() } = {}
) {
  await ensureUserConquestSeeded(userId);
  if (!mongoose.isValidObjectId(String(checkpointId))) {
    throw ApiError.badRequest('Invalid checkpoint ID.');
  }
  const cp = await TrackCheckpoint.findOne({ _id: checkpointId, userId });
  if (!cp) throw ApiError.notFound('Checkpoint not found.');

  const track = await ConquestTrack.findOne({ _id: cp.track_id, userId }).lean();
  const prevStatus = cp.status;

  if (typeof updates.actual === 'string') {
    cp.actual = updates.actual.trim();
  }
  if (updates.status && ['pending', 'hit', 'missed'].includes(updates.status)) {
    cp.status = updates.status;
    cp.evaluated_at = updates.status === 'pending' ? null : new Date(now);
  }
  await cp.save();

  if (track && cp.date) {
    await upsertCalendarEventForCheckpoint(userId, track, cp);
  }

  if (cp.status !== prevStatus && (cp.status === 'hit' || cp.status === 'missed')) {
    const mod = track?.slug === 'meta_ai_ads' ? 'meta_ads' : 'all';
    await fireMotivationSafe({
      userId,
      trigger: cp.status === 'hit' ? 'checkpoint_hit' : 'checkpoint_missed',
      module: mod,
      tokensOverride: {
        goal: cp.title,
        next_step: cp.status === 'missed' ? cp.action_if_missed : 'Keep the standard high',
      },
    });
  }

  return cp.toJSON();
}

export async function upsertDailyLog(userId, payload = {}, { now = new Date() } = {}) {
  const tracks = await ensureUserConquestSeeded(userId);
  const dateKey =
    payload.date && DATE_KEY_REGEX.test(payload.date)
      ? payload.date
      : await getUserLocalDateKey(userId, now);

  let trackId = payload.track_id;
  if (!trackId) {
    const active =
      tracks.find((t) => t.kind === 'exclusive' && t.status === 'active') ||
      tracks.find((t) => t.slug === 'meta_ai_ads') ||
      tracks[0];
    trackId = active?._id;
  }
  if (!trackId || !mongoose.isValidObjectId(String(trackId))) {
    throw ApiError.badRequest('Valid track_id is required.');
  }

  const existing = await ConquestDailyLog.findOne({ userId, track_id: trackId, date: dateKey });
  const prevCounters = existing?.counters || {
    messages: 0,
    replies: 0,
    previews: 0,
    quotes: 0,
    deposits: 0,
    income: 0,
  };

  const nextCounters = {
    messages:
      payload.incrementMessages !== undefined
        ? Math.max(0, Number(prevCounters.messages || 0) + Number(payload.incrementMessages || 0))
        : payload.counters?.messages !== undefined
        ? Math.max(0, Number(payload.counters.messages))
        : Number(prevCounters.messages || 0),
    replies:
      payload.counters?.replies !== undefined
        ? Math.max(0, Number(payload.counters.replies))
        : Number(prevCounters.replies || 0),
    previews:
      payload.counters?.previews !== undefined
        ? Math.max(0, Number(payload.counters.previews))
        : Number(prevCounters.previews || 0),
    quotes:
      payload.counters?.quotes !== undefined
        ? Math.max(0, Number(payload.counters.quotes))
        : Number(prevCounters.quotes || 0),
    deposits:
      payload.counters?.deposits !== undefined
        ? Math.max(0, Number(payload.counters.deposits))
        : Number(prevCounters.deposits || 0),
    income:
      payload.counters?.income !== undefined
        ? Math.max(0, Number(payload.counters.income))
        : Number(prevCounters.income || 0),
  };

  const updateSet = {
    counters: nextCounters,
  };
  if (payload.hours !== undefined) {
    updateSet.hours = Math.max(0, Math.min(24, Number(payload.hours)));
  }
  if (typeof payload.lesson === 'string') {
    updateSet.lesson = payload.lesson.trim();
  }

  const saved = await ConquestDailyLog.findOneAndUpdate(
    { userId, track_id: trackId, date: dateKey },
    {
      $set: updateSet,
      $setOnInsert: {
        userId,
        track_id: trackId,
        date: dateKey,
      },
    },
    { upsert: true, new: true }
  );

  return saved.toJSON();
}

function buildLeadFollowups(dateMessaged, existingFollowups = []) {
  if (!dateMessaged || !DATE_KEY_REGEX.test(dateMessaged)) return [];
  const d3 = addDaysToDateKey(dateMessaged, 3);
  const d7 = addDaysToDateKey(dateMessaged, 7);
  const existingMap = new Map(existingFollowups.map((f) => [f.dayOffset, f]));

  return [
    {
      dayOffset: 3,
      dueDate: d3,
      doneAt: existingMap.get(3)?.dueDate === d3 ? existingMap.get(3).doneAt : null,
    },
    {
      dayOffset: 7,
      dueDate: d7,
      doneAt: existingMap.get(7)?.dueDate === d7 ? existingMap.get(7).doneAt : null,
    },
  ];
}

async function syncLeadFollowupCalendarEvents(userId, lead) {
  if (!lead.followups || lead.followups.length === 0) {
    await TrackCalendarEvent.deleteMany({ userId, leadId: lead._id });
    return;
  }

  const isClosed = lead.status === 'lost' || lead.status === 'balance paid';
  for (const fu of lead.followups) {
    const sourceKey = `followup:${lead._id}:${fu.dayOffset}`;
    if (isClosed) {
      await TrackCalendarEvent.updateOne(
        { userId, sourceKey },
        { $set: { completed: true } }
      );
      continue;
    }
    await TrackCalendarEvent.findOneAndUpdate(
      { userId, sourceKey },
      {
        $set: {
          category: 'Tracks',
          kind: fu.dayOffset === 3 ? 'followup_day3' : 'followup_day7',
          trackName: 'Meta AI Ads',
          leadId: lead._id,
          title: `Day ${fu.dayOffset} follow-up: ${lead.business}`,
          date: fu.dueDate,
          details: `${lead.channel}${lead.niche ? ` · ${lead.niche}` : ''}${
            lead.observation ? ` — ${lead.observation}` : ''
          }`,
          completed: Boolean(fu.doneAt),
        },
        $setOnInsert: {
          userId,
          sourceKey,
        },
      },
      { upsert: true, new: true }
    );
  }
}

export async function createMetaAdsLead(userId, data = {}, { now = new Date() } = {}) {
  await ensureUserConquestSeeded(userId);
  const todayKey = await getUserLocalDateKey(userId, now);

  const status = LEAD_STATUSES.includes(data.status) ? data.status : 'found';
  const channel = LEAD_CHANNELS.includes(data.channel) ? data.channel : 'Instagram';
  const rank = STAGE_ORDER[status] ?? 0;

  let dateMessaged =
    data.date_messaged && DATE_KEY_REGEX.test(data.date_messaged) ? data.date_messaged : null;
  if (!dateMessaged && rank >= 1) {
    dateMessaged = todayKey;
  }

  const followups = buildLeadFollowups(dateMessaged);

  const lead = await MetaAdsLead.create({
    userId,
    business: String(data.business || '').trim(),
    niche: String(data.niche || '').trim(),
    channel,
    observation: String(data.observation || '').trim(),
    status,
    date_messaged: dateMessaged,
    followups,
    notes: String(data.notes || '').trim(),
  });

  await syncLeadFollowupCalendarEvents(userId, lead);
  return lead.toJSON();
}

export async function updateMetaAdsLead(userId, leadId, updates = {}, { now = new Date() } = {}) {
  await ensureUserConquestSeeded(userId);
  if (!mongoose.isValidObjectId(String(leadId))) {
    throw ApiError.badRequest('Invalid lead ID.');
  }
  const lead = await MetaAdsLead.findOne({ _id: leadId, userId });
  if (!lead) throw ApiError.notFound('Lead not found.');

  const todayKey = await getUserLocalDateKey(userId, now);

  if (typeof updates.business === 'string') lead.business = updates.business.trim();
  if (typeof updates.niche === 'string') lead.niche = updates.niche.trim();
  if (updates.channel && LEAD_CHANNELS.includes(updates.channel)) lead.channel = updates.channel;
  if (typeof updates.observation === 'string') lead.observation = updates.observation.trim();
  if (typeof updates.notes === 'string') lead.notes = updates.notes.trim();

  if (updates.status && LEAD_STATUSES.includes(updates.status)) {
    lead.status = updates.status;
  }

  if (updates.date_messaged !== undefined) {
    lead.date_messaged =
      updates.date_messaged && DATE_KEY_REGEX.test(updates.date_messaged)
        ? updates.date_messaged
        : null;
  }

  const rank = STAGE_ORDER[lead.status] ?? 0;
  if (!lead.date_messaged && rank >= 1) {
    lead.date_messaged = todayKey;
  }

  lead.followups = buildLeadFollowups(lead.date_messaged, lead.followups || []);
  await lead.save();
  await syncLeadFollowupCalendarEvents(userId, lead);

  return lead.toJSON();
}

export async function toggleLeadFollowup(userId, leadId, dayOffset, done, { now = new Date() } = {}) {
  if (!mongoose.isValidObjectId(String(leadId))) {
    throw ApiError.badRequest('Invalid lead ID.');
  }
  const offset = Number(dayOffset);
  if (offset !== 3 && offset !== 7) {
    throw ApiError.badRequest('Follow-up offset must be 3 or 7.');
  }

  const lead = await MetaAdsLead.findOne({ _id: leadId, userId });
  if (!lead) throw ApiError.notFound('Lead not found.');

  const fu = (lead.followups || []).find((f) => f.dayOffset === offset);
  if (!fu) {
    throw ApiError.notFound(`Day ${offset} follow-up not found on this lead.`);
  }

  fu.doneAt = done ? new Date(now) : null;
  await lead.save();
  await syncLeadFollowupCalendarEvents(userId, lead);
  return lead.toJSON();
}

export async function deleteMetaAdsLead(userId, leadId) {
  if (!mongoose.isValidObjectId(String(leadId))) {
    throw ApiError.badRequest('Invalid lead ID.');
  }
  const deleted = await MetaAdsLead.findOneAndDelete({ _id: leadId, userId });
  if (!deleted) throw ApiError.notFound('Lead not found.');
  await TrackCalendarEvent.deleteMany({ userId, leadId: deleted._id });
  return { deletedId: String(deleted._id) };
}

export async function exportLeadsAsCsv(userId) {
  await ensureUserConquestSeeded(userId);
  const leads = await MetaAdsLead.find({ userId }).sort({ createdAt: -1 }).lean();
  return serializeLeadsToCsv(leads);
}

export async function importLeadsFromCsv(userId, csvText, { now = new Date() } = {}) {
  await ensureUserConquestSeeded(userId);
  const records = parseCsvRecords(csvText);
  if (records.length === 0) {
    throw ApiError.badRequest(
      'No valid rows found in CSV. Include a header row with at least "business".'
    );
  }
  if (records.length > 500) {
    throw ApiError.badRequest('CSV import is limited to 500 rows per batch.');
  }

  const created = [];
  let skipped = 0;

  for (const rec of records) {
    const business = String(rec.business || rec.company || rec.brand || '').trim();
    if (!business) {
      skipped += 1;
      continue;
    }

    const rawChannel = String(rec.channel || 'Instagram').trim();
    const matchedChannel =
      LEAD_CHANNELS.find((c) => c.toLowerCase() === rawChannel.toLowerCase()) || 'Instagram';

    const rawStatus = String(rec.status || 'found').trim().toLowerCase();
    const matchedStatus =
      LEAD_STATUSES.find((s) => s.toLowerCase() === rawStatus) || 'found';

    const rawDate = String(rec.date_messaged || rec.messaged_date || '').trim();
    const dateMessaged = DATE_KEY_REGEX.test(rawDate) ? rawDate : null;

    const lead = await createMetaAdsLead(
      userId,
      {
        business,
        niche: rec.niche || '',
        channel: matchedChannel,
        observation: rec.observation || rec.ad_observation || '',
        status: matchedStatus,
        date_messaged: dateMessaged,
        notes: rec.notes || '',
      },
      { now }
    );
    created.push(lead);
  }

  return { importedCount: created.length, skippedCount: skipped, leads: created };
}

async function recordTreasuryIncomeEntry(userId, job, paymentKind, amount, { now = new Date() } = {}) {
  const numericAmount = Math.max(0, Number(amount || 0));
  if (numericAmount <= 0) return null;

  const fxRate = Number(job.fxRateUsed || 1400);
  const nairaAmount =
    job.currency === 'USD' ? Math.round(numericAmount * fxRate) : Math.round(numericAmount);
  const treasuryEnabled = await isModuleEnabledForUser(userId, 'treasury');

  // Always records to treasury_income_queue with category 'Meta Ads'
  // (queued when Treasury is off, ready for Phase 4 encrypted Treasury sync).
  const entry = await TreasuryIncomeQueue.findOneAndUpdate(
    { userId, jobId: job._id, paymentKind },
    {
      $setOnInsert: {
        userId,
        sourceModule: 'conquest',
        jobId: job._id,
        paymentKind,
        client: job.client,
        category: 'Meta Ads',
        amount: numericAmount,
        currency: job.currency,
        nairaAmount,
        fxRateUsed: fxRate,
        status: 'queued',
        treasuryWasEnabled: Boolean(treasuryEnabled),
        paidAt: new Date(now),
        note: `${job.offer} (${paymentKind}) — ${job.client}`,
      },
    },
    { upsert: true, new: true }
  );

  return entry.toJSON();
}

export async function createMetaAdsJob(userId, payload = {}, { now = new Date() } = {}) {
  await ensureUserConquestSeeded(userId);
  const menu = await MetaAdsPriceMenu.findOne({ userId }).lean();
  const fxRateUsed = Number(payload.fxRateUsed || menu?.fxRateNgnPerUsd || 1400);
  const price = Math.max(0, Number(payload.price || 0));
  const depositDue = Math.round(price * 0.5 * 100) / 100;

  const depositReceived = Boolean(payload.depositReceived);
  const balancePaid = Boolean(payload.balancePaid);
  const cleanFilesReleased = Boolean(payload.cleanFilesReleased);

  // Rule 4: Balance paid gate MUST be ticked before releasing clean files
  if (cleanFilesReleased && !balancePaid) {
    throw ApiError.badRequest(
      'Rule 4 gate: mark "Balance paid" before unlocking "Release clean files".'
    );
  }

  const job = await MetaAdsJob.create({
    userId,
    leadId:
      payload.leadId && mongoose.isValidObjectId(String(payload.leadId)) ? payload.leadId : null,
    client: String(payload.client || '').trim(),
    offer: payload.offer || 'Starter',
    price,
    currency: payload.currency || 'NGN',
    fxRateUsed,
    depositDue,
    depositReceived,
    depositReceivedAt: depositReceived ? new Date(now) : null,
    balancePaid,
    balancePaidAt: balancePaid ? new Date(now) : null,
    cleanFilesReleased,
    cleanFilesReleasedAt: cleanFilesReleased ? new Date(now) : null,
    revisionRoundUsed: Math.max(0, Number(payload.revisionRoundUsed || 0)),
    deliveryDate:
      payload.deliveryDate && DATE_KEY_REGEX.test(payload.deliveryDate)
        ? payload.deliveryDate
        : null,
    testimonialReceived: Boolean(payload.testimonialReceived),
    notes: String(payload.notes || '').trim(),
  });

  const treasuryEntries = [];
  if (job.depositReceived) {
    const depEntry = await recordTreasuryIncomeEntry(userId, job, 'deposit', job.depositDue, {
      now,
    });
    if (depEntry) treasuryEntries.push(depEntry);
    await fireMotivationSafe({
      userId,
      trigger: 'deposit',
      module: 'meta_ads',
      tokensOverride: { goal: `Deposit received from ${job.client}` },
      bypassQuietHours: true,
      bypassCap: true,
    });
  }
  if (job.balancePaid) {
    const balAmount = Math.max(0, Math.round((job.price - job.depositDue) * 100) / 100);
    const balEntry = await recordTreasuryIncomeEntry(userId, job, 'balance', balAmount, { now });
    if (balEntry) treasuryEntries.push(balEntry);
  }

  return { job: job.toJSON(), treasuryEntries };
}

export async function updateMetaAdsJob(userId, jobId, updates = {}, { now = new Date() } = {}) {
  await ensureUserConquestSeeded(userId);
  if (!mongoose.isValidObjectId(String(jobId))) {
    throw ApiError.badRequest('Invalid job ID.');
  }
  const job = await MetaAdsJob.findOne({ _id: jobId, userId });
  if (!job) throw ApiError.notFound('Job not found.');

  const prevDepositReceived = Boolean(job.depositReceived);
  const prevBalancePaid = Boolean(job.balancePaid);

  if (typeof updates.client === 'string') job.client = updates.client.trim();
  if (updates.offer) job.offer = updates.offer;
  if (updates.currency) job.currency = updates.currency;
  if (updates.fxRateUsed !== undefined) job.fxRateUsed = Math.max(1, Number(updates.fxRateUsed));
  if (updates.price !== undefined) {
    job.price = Math.max(0, Number(updates.price));
    job.depositDue = Math.round(job.price * 0.5 * 100) / 100;
  }
  if (typeof updates.depositReceived === 'boolean') {
    job.depositReceived = updates.depositReceived;
    job.depositReceivedAt = updates.depositReceived ? job.depositReceivedAt || new Date(now) : null;
  }

  const nextBalancePaid =
    typeof updates.balancePaid === 'boolean' ? updates.balancePaid : Boolean(job.balancePaid);
  const nextCleanFilesReleased =
    typeof updates.cleanFilesReleased === 'boolean'
      ? updates.cleanFilesReleased
      : Boolean(job.cleanFilesReleased);

  // Strict Rule 4 enforcement
  if (nextCleanFilesReleased && !nextBalancePaid) {
    throw ApiError.badRequest(
      'Rule 4 gate: mark "Balance paid" before unlocking "Release clean files".'
    );
  }

  job.balancePaid = nextBalancePaid;
  if (typeof updates.balancePaid === 'boolean') {
    job.balancePaidAt = updates.balancePaid ? job.balancePaidAt || new Date(now) : null;
  }

  job.cleanFilesReleased = nextCleanFilesReleased;
  if (typeof updates.cleanFilesReleased === 'boolean') {
    job.cleanFilesReleasedAt = updates.cleanFilesReleased
      ? job.cleanFilesReleasedAt || new Date(now)
      : null;
  }

  if (updates.revisionRoundUsed !== undefined) {
    job.revisionRoundUsed = Math.max(0, Number(updates.revisionRoundUsed));
  }
  if (updates.deliveryDate !== undefined) {
    job.deliveryDate =
      updates.deliveryDate && DATE_KEY_REGEX.test(updates.deliveryDate)
        ? updates.deliveryDate
        : null;
  }
  if (typeof updates.testimonialReceived === 'boolean') {
    job.testimonialReceived = updates.testimonialReceived;
  }
  if (typeof updates.notes === 'string') {
    job.notes = updates.notes.trim();
  }

  await job.save();

  const treasuryEntries = [];
  if (!prevDepositReceived && job.depositReceived) {
    const depEntry = await recordTreasuryIncomeEntry(userId, job, 'deposit', job.depositDue, {
      now,
    });
    if (depEntry) treasuryEntries.push(depEntry);
    await fireMotivationSafe({
      userId,
      trigger: 'deposit',
      module: 'meta_ads',
      tokensOverride: { goal: `Deposit received from ${job.client}` },
      bypassQuietHours: true,
      bypassCap: true,
    });
  }

  if (!prevBalancePaid && job.balancePaid) {
    const balAmount = Math.max(0, Math.round((job.price - job.depositDue) * 100) / 100);
    const balEntry = await recordTreasuryIncomeEntry(userId, job, 'balance', balAmount, { now });
    if (balEntry) treasuryEntries.push(balEntry);
  }

  return { job: job.toJSON(), treasuryEntries };
}

export async function getConquestCalendarEvents(userId, { from = null, to = null } = {}) {
  await ensureUserConquestSeeded(userId);
  const query = { userId };
  if (from && to && DATE_KEY_REGEX.test(from) && DATE_KEY_REGEX.test(to)) {
    query.date = { $gte: from, $lte: to };
  }
  return TrackCalendarEvent.find(query).sort({ date: 1, kind: 1 }).lean();
}

export async function getTreasuryIncomeFeed(userId) {
  const [items, treasuryEnabled] = await Promise.all([
    TreasuryIncomeQueue.find({ userId }).sort({ paidAt: -1 }).limit(100).lean(),
    isModuleEnabledForUser(userId, 'treasury'),
  ]);

  const totalNaira = items.reduce((sum, item) => sum + Number(item.nairaAmount || 0), 0);
  const queuedCount = items.filter((item) => item.status === 'queued').length;

  return {
    treasuryEnabled,
    totalNaira,
    queuedCount,
    items,
  };
}
