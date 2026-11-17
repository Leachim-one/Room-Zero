import { CsDailySchedule } from '../models/CsDailySchedule.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { PersonalLifeEntry } from '../models/PersonalLifeEntry.js';
import { getOrCreateProfile } from './csMentorProfile.service.js';
import { getCurrentCurriculumState } from './curriculum.service.js';
import { logStudySessionAndWrapUp, getDayLedger } from './csMentorLedger.service.js';
import { toLocalDateString, toLocalTimeString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

export function parseHHMMToMinutes(hhmm = '09:00') {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return 540;
  return Math.min(23, Math.max(0, Number(m[1]))) * 60 + Math.min(59, Math.max(0, Number(m[2])));
}

export function minutesToHHMM(totalMin = 540) {
  const safe = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function roundToQuarter(val) {
  return Math.round(Number(val) * 4) / 4;
}

/**
 * Pure deterministic pattern analyzer across session logs + sleep/energy profile (Section 3.6 & 3.12).
 */
export function analyzeSessionPatterns({ sessions = [], profile = null, timezone = DEFAULT_TZ } = {}) {
  const completed = sessions.filter((s) => s.status === 'completed');
  const abandoned = sessions.filter((s) => s.status === 'abandoned');
  const total = completed.length + abandoned.length;
  const completionRate = total > 0 ? Math.round((completed.length / total) * 100) : 100;

  const avgCompletedMin =
    completed.length > 0
      ? Math.round(completed.reduce((acc, s) => acc + (s.durationSec || 0), 0) / completed.length / 60)
      : 60;
  const avgAbandonedMin =
    abandoned.length > 0
      ? Math.round(abandoned.reduce((acc, s) => acc + (s.durationSec || 0), 0) / abandoned.length / 60)
      : 0;

  const reasonCounts = {};
  const bucketStats = {
    morning: { total: 0, abandoned: 0 }, // 05:00 - 11:59
    afternoon: { total: 0, abandoned: 0 }, // 12:00 - 16:59
    evening: { total: 0, abandoned: 0 }, // 17:00 - 23:59
    late: { total: 0, abandoned: 0 }, // 00:00 - 04:59
  };

  for (const s of sessions) {
    if (s.status === 'abandoned' && s.abandonReason) {
      const r = String(s.abandonReason).toLowerCase();
      reasonCounts[r] = (reasonCounts[r] || 0) + 1;
    }
    const hhmm = toLocalTimeString(s.startAt || new Date(), timezone);
    const hr = Number(hhmm.split(':')[0] || 9);
    const bucket =
      hr >= 5 && hr < 12 ? 'morning' : hr >= 12 && hr < 17 ? 'afternoon' : hr >= 17 ? 'evening' : 'late';
    bucketStats[bucket].total += 1;
    if (s.status === 'abandoned') {
      bucketStats[bucket].abandoned += 1;
    }
  }

  const sortedReasons = Object.entries(reasonCounts).sort((a, b) => b[1] - a[1]);
  const topAbandonReason = sortedReasons[0]?.[0] || null;
  const topAbandonCount = sortedReasons[0]?.[1] || 0;

  const baseHours = Number(profile?.onboarding?.dailyAvailableHours || 3);
  const extremeHours = Number(profile?.onboarding?.extremeCapacityHours || 6);
  const latestCheckIn = Array.isArray(profile?.dailyCheckIns) && profile.dailyCheckIns.length > 0
    ? profile.dailyCheckIns[profile.dailyCheckIns.length - 1]
    : null;
  const recentSleep = latestCheckIn?.sleepHours !== undefined ? Number(latestCheckIn.sleepHours) : 7.5;

  let recommendedLearnMin = 60;
  let recommendedBuildMin = 120;
  let recommendedHours = baseHours;
  const patterns = [];

  // Pattern 1: Early-quit duration cluster
  if (abandoned.length >= 2 && avgAbandonedMin > 0 && avgAbandonedMin < 52) {
    const adaptedLearn = Math.max(25, Math.min(45, Math.round((avgAbandonedMin - 5) / 5) * 5));
    recommendedLearnMin = adaptedLearn;
    recommendedBuildMin = Math.min(120, adaptedLearn * 2);
    patterns.push({
      id: 'early_dropoff_window',
      severity: 'action',
      title: `Drop-off tends to happen around ~${avgAbandonedMin} min`,
      evidence: `${abandoned.length} recent sessions ended early around an average of ${avgAbandonedMin}m.`,
      suggestedAdaptation: `Shift Learn blocks to ${recommendedLearnMin}m + ${recommendedBuildMin}m Build sprints so you clear blocks cleanly before fatigue hits.`,
    });
  }

  // Pattern 2: Time-of-day abandonment cluster
  if (bucketStats.evening.abandoned >= 2 && bucketStats.evening.abandoned >= bucketStats.morning.abandoned) {
    patterns.push({
      id: 'evening_slump',
      severity: 'info',
      title: 'Evening blocks carry more interruptions/fatigue',
      evidence: `${bucketStats.evening.abandoned} of ${bucketStats.evening.total} evening blocks ended early.`,
      suggestedAdaptation: 'Front-load your 1h Learn block earlier (morning/afternoon) when free, saving lighter review or build wrap-ups for evening.',
    });
  }

  // Pattern 3: Stuck / confusion cluster
  if (topAbandonReason === 'stuck' && topAbandonCount >= 2) {
    patterns.push({
      id: 'stuck_on_concepts',
      severity: 'action',
      title: 'Repeatedly getting stuck mid-session',
      evidence: `${topAbandonCount} early exits cited "stuck / confused".`,
      suggestedAdaptation: 'Ask AI Mentor to "Break down this topic" or test a micro-example BEFORE starting the Learn timer.',
    });
  } else if ((topAbandonReason === 'distracted' || topAbandonReason === 'tired') && topAbandonCount >= 2) {
    patterns.push({
      id: `reason_${topAbandonReason}`,
      severity: 'action',
      title: topAbandonReason === 'tired' ? 'Low energy cutting blocks short' : 'Focus drift mid-block',
      evidence: `${topAbandonCount} recent early exits cited "${topAbandonReason}".`,
      suggestedAdaptation:
        topAbandonReason === 'tired'
          ? 'Use a shorter 40m Learn + 60m Build recovery sprint today and guard sleep >= 7h.'
          : 'Try 40m phone-away Learn sprint with explicit single-topic focus before switching to Build.',
    });
  }

  // Sleep & Burnout Safeguard (Section 2B.B #5)
  if (recentSleep > 0 && recentSleep < 6.5) {
    recommendedHours = Math.min(recommendedHours, 2);
    recommendedLearnMin = Math.min(recommendedLearnMin, 40);
    recommendedBuildMin = Math.min(recommendedBuildMin, 80);
    patterns.push({
      id: 'sleep_recovery_guard',
      severity: 'warning',
      title: `Sleep recovery protection (${recentSleep}h logged)`,
      evidence: 'Latest check-in showed under 6.5h sleep.',
      suggestedAdaptation: `Capped today's suggested target at ${recommendedHours}h (${recommendedLearnMin}m Learn + ${recommendedBuildMin}m Build) so tomorrow's execution stays sharp.`,
    });
  } else if (completionRate >= 85 && completed.length >= 5 && recommendedLearnMin === 60) {
    recommendedHours = Math.min(extremeHours, roundToQuarter(Math.max(baseHours, 4.5)));
    patterns.push({
      id: 'high_completion_momentum',
      severity: 'positive',
      title: `Strong consistency (${completionRate}% across ${total} sessions)`,
      evidence: `Completed ${completed.length} sessions averaging ${avgCompletedMin}m.`,
      suggestedAdaptation: `You're ready for optional ${recommendedHours}h push blocks on free days (keeping at least 7h sleep).`,
    });
  }

  return {
    stats: {
      totalSessions: total,
      completedSessions: completed.length,
      abandonedSessions: abandoned.length,
      completionRate,
      avgCompletedMin,
      avgAbandonedMin,
      topAbandonReason,
      bucketStats,
    },
    patterns,
    recommendedCadence: {
      dailyHours: recommendedHours,
      learnMin: recommendedLearnMin,
      buildMin: recommendedBuildMin,
      reason:
        patterns[0]?.suggestedAdaptation ||
        'Standard 1h Learn -> 2h Build cadence (3h baseline) aligned with your Room Zero capacity.',
    },
  };
}

/**
 * Generates concrete, specific completion/early-exit Mentor feedback citing real numbers & progress (Section 3.6).
 */
export function buildEarnedSessionFeedback({ session, ledger, quota = null }) {
  const mins = Math.max(1, Math.round((session.durationSec || 0) / 60));
  const target =
    session.type === 'building'
      ? session.projectName || session.topicName || 'building focus'
      : session.topicName || session.projectName || `${session.type} focus`;
  const hLearned = ledger?.hoursLearned ?? 0;
  const hBuilt = ledger?.hoursBuilt ?? 0;
  const totalDayHours = Math.round((hLearned + hBuilt) * 100) / 100;

  if (session.status === 'abandoned') {
    const reasonLabel = session.abandonReason || 'stepped away';
    return {
      tone: 'curious_supportive',
      headline: `Logged ${mins}m ${session.type} block (${reasonLabel}) — no guilt`,
      message: `You worked ${mins}m on "${target}" before stopping (${reasonLabel}). Logging early exits honestly lets us adapt block lengths rather than forcing burnout. Today stands at ${totalDayHours}h (${hLearned}h learn / ${hBuilt}h build).`,
      nextStep:
        reasonLabel === 'stuck'
          ? `Open AI Mentor for a step-by-step breakdown of "${target}", then do one 25m unblock sprint.`
          : reasonLabel === 'tired'
          ? 'Hydrate, rest properly tonight (protect 7h sleep), and take only a light 30m build pass if energy returns.'
          : 'When ready, resume with a shorter focused sprint so you finish clean.',
    };
  }

  const finishedEarlyMsg =
    session.abandonReason === 'finished_early'
      ? `You cleared "${target}" ahead of schedule in ${mins}m!`
      : `Solid execution: you stayed locked in for ${mins}m on "${target}".`;

  const quotaBit = quota
    ? ` Quota today: ${quota.topicsDoneToday}/${quota.dailyQuota} topics.`
    : '';

  if (session.type === 'learning') {
    return {
      tone: 'earned_praise',
      headline: `${mins}m Learn Block Complete — Shift to Building`,
      message: `${finishedEarlyMsg} Today's verified output: ${totalDayHours}h (${hLearned}h learned, ${hBuilt}h built).${quotaBit}`,
      nextStep: 'Lock this concept into muscle memory immediately: transition directly into your paired Building block on a live project requirement.',
    };
  }

  return {
    tone: 'earned_praise',
    headline: `${mins}m Build Block Shipped!`,
    message: `${finishedEarlyMsg} Verified daily output is now ${totalDayHours}h (${hLearned}h learned, ${hBuilt}h built).${quotaBit} Real shipped code is what compounds toward Horizon 1 income.`,
    nextStep: 'Commit your changes / note one concrete deliverable in Progress Ledger, or review today’s win.',
  };
}

/**
 * Checks if any planned block in today's schedule passed its startTime by >=10m without starting (Section 3.6 nudge).
 */
export function detectPendingBlockNudge(schedule, now = new Date(), timezone = DEFAULT_TZ) {
  if (!schedule || !schedule.isFreeToday || !Array.isArray(schedule.blocks) || schedule.blocks.length === 0) {
    return null;
  }
  const nowHHMM = toLocalTimeString(now, timezone);
  const nowMins = parseHHMMToMinutes(nowHHMM);
  const firstStartMins = parseHHMMToMinutes(schedule.blocks[0]?.startTime || '09:00');

  for (const block of schedule.blocks) {
    if (block.status !== 'planned') continue;
    const startMins = parseHHMMToMinutes(block.startTime);
    // Late-night schedule crossing midnight (e.g., 23:57 plan -> 01:02 block) is still in the future
    if (startMins < firstStartMins && nowMins >= firstStartMins) {
      continue;
    }
    const diff = nowMins - startMins;
    if (diff >= 10 && diff < 12 * 60) {
      if (block.nudgeDismissedAt && Date.now() - new Date(block.nudgeDismissedAt).getTime() < 45 * 60000) {
        continue;
      }
      return {
        shouldNudge: true,
        blockId: block.blockId,
        blockTitle: block.title,
        plannedStart: block.startTime,
        minutesLate: diff,
        message: `Your planned ${block.type} block ("${block.title}") was scheduled for ${block.startTime} (${diff}m ago). Are you free now, or should we shift/shrink today's plan?`,
      };
    }
  }
  return null;
}

/**
 * Generates concrete Learn -> Build blocks in exact 1:2 default cadence (or custom ratio).
 */
export function buildPlannedBlocks({
  totalHours = 3,
  learnMin = 60,
  buildMin = 120,
  startTimeHHMM = '09:00',
  nextTopic = null,
  nextProject = null,
  startNowTimestamp = null,
} = {}) {
  const totalMinutesBudget = Math.max(0, Math.round(Number(totalHours || 0) * 60));
  if (totalMinutesBudget < 20) return [];

  const blocks = [];
  let cursorMin = parseHHMMToMinutes(startTimeHHMM);
  let remaining = totalMinutesBudget;
  let cycle = 1;

  while (remaining >= 20 && blocks.length < 8) {
    // Allocate Learn chunk (roughly 1/3 of cycle up to learnMin)
    const cycleTarget = Math.min(remaining, learnMin + buildMin);
    const thisLearn =
      remaining <= 45
        ? remaining
        : Math.min(learnMin, Math.max(20, Math.round((cycleTarget * (learnMin / (learnMin + buildMin))) / 5) * 5));

    if (thisLearn >= 15) {
      const endL = cursorMin + thisLearn;
      blocks.push({
        blockId: `blk_learn_${cycle}_${startNowTimestamp || 'plan'}`,
        type: 'learning',
        title: nextTopic?.topicName ? `Learn: ${nextTopic.topicName}` : `Learn Sprint #${cycle}`,
        startTime: minutesToHHMM(cursorMin),
        endTime: minutesToHHMM(endL),
        durationMin: thisLearn,
        topicId: nextTopic?.topicId || null,
        topicName: nextTopic?.topicName || 'CS Fundamentals & Core Track',
        levelId: nextTopic?.levelId || null,
        projectId: null,
        projectName: '',
        milestone: '',
        status: 'planned',
      });
      cursorMin = endL + 5; // 5m breather between learn & build
      remaining -= thisLearn;
    }

    if (remaining >= 20) {
      const thisBuild = Math.min(buildMin, remaining);
      const endB = cursorMin + thisBuild;
      blocks.push({
        blockId: `blk_build_${cycle}_${startNowTimestamp || 'plan'}`,
        type: 'building',
        title: nextProject?.projectName
          ? `Build: ${nextProject.projectName}`
          : `Build Implementation #${cycle}`,
        startTime: minutesToHHMM(cursorMin),
        endTime: minutesToHHMM(endB),
        durationMin: thisBuild,
        topicId: null,
        topicName: '',
        levelId: nextProject?.levelId || nextTopic?.levelId || null,
        projectId: nextProject?.projectId || null,
        projectName: nextProject?.projectName || 'Practical Project Build',
        milestone: nextProject?.milestone || '',
        status: 'planned',
      });
      cursorMin = endB + 10;
      remaining -= thisBuild;
    }

    cycle += 1;
  }

  return blocks;
}

async function resolveMissionTargets(userId, timezone) {
  const currState = await getCurrentCurriculumState(userId, timezone).catch(() => null);
  const tm = currState?.todaysMission;
  const firstTopic = tm?.topics?.[0];
  const nextReq = tm?.nextRequirement;
  return {
    nextTopic: firstTopic
      ? {
          topicId: firstTopic.id,
          topicName: firstTopic.text,
          levelId: tm.levelId,
        }
      : { topicId: null, topicName: tm?.levelTitle || 'Next Unchecked CS Topic', levelId: tm?.levelId || null },
    nextProject: nextReq
      ? {
          projectId: nextReq.projectId || null,
          projectName: nextReq.projectName,
          milestone: nextReq.text,
          levelId: tm.levelId,
        }
      : { projectId: null, projectName: 'Applied CS Portfolio Build', milestone: 'Ship working feature & verify cleanly', levelId: tm?.levelId || null },
    quota: currState?.quota || null,
  };
}

export async function getTimeCoachOverview(userId, timezone = DEFAULT_TZ, dateKey = null) {
  const targetDate =
    dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : toLocalDateString(new Date(), timezone);

  const [profile, existingSchedule, recentSessions, publicLifeEntries, dayLedger, mission] = await Promise.all([
    getOrCreateProfile(userId),
    CsDailySchedule.findOne({ userId, date: targetDate }).lean(),
    CsStudySession.find({ userId }).sort({ startAt: -1 }).limit(45).lean(),
    PersonalLifeEntry.find({ userId, date: targetDate, isPrivate: false }).lean(),
    getDayLedger(userId, targetDate, timezone).catch(() => null),
    resolveMissionTargets(userId, timezone),
  ]);

  const analysis = analyzeSessionPatterns({
    sessions: recentSessions,
    profile,
    timezone,
  });

  const pendingNudge = existingSchedule
    ? detectPendingBlockNudge(existingSchedule, new Date(), timezone)
    : null;

  return {
    date: targetDate,
    nowLocalHHMM: toLocalTimeString(new Date(), timezone),
    todaySchedule: existingSchedule || null,
    recommendedCadence: analysis.recommendedCadence,
    stats: analysis.stats,
    patterns: analysis.patterns,
    pendingNudge,
    publicLifeEntries: publicLifeEntries.map((e) => ({
      title: e.title,
      category: e.category,
      impactOnStudy: e.impactOnStudy,
    })),
    missionTargets: {
      nextTopic: mission.nextTopic,
      nextProject: mission.nextProject,
      quota: mission.quota,
    },
    todayLedgerSummary: dayLedger
      ? {
          hoursLearned: dayLedger.hoursLearned,
          hoursBuilt: dayLedger.hoursBuilt,
          hoursRead: dayLedger.hoursRead,
          sessionsCount: dayLedger.sessions?.length || 0,
        }
      : { hoursLearned: 0, hoursBuilt: 0, hoursRead: 0, sessionsCount: 0 },
    recentSessions: recentSessions.slice(0, 12),
  };
}

export async function planDailySchedule(userId, payload = {}, timezone = DEFAULT_TZ) {
  const dateKey =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : toLocalDateString(new Date(), timezone);

  const [profile, mission, publicLifeEntries, recentSessions] = await Promise.all([
    getOrCreateProfile(userId),
    resolveMissionTargets(userId, timezone),
    PersonalLifeEntry.find({ userId, date: dateKey, isPrivate: false }).lean(),
    CsStudySession.find({ userId }).sort({ startAt: -1 }).limit(30).lean(),
  ]);

  const analysis = analyzeSessionPatterns({ sessions: recentSessions, profile, timezone });
  const isFreeToday = payload.isFreeToday !== false;
  let plannedHours = isFreeToday ? Math.max(0, Math.min(14, Number(payload.plannedHours ?? analysis.recommendedCadence.dailyHours))) : 0;

  // Check for heavy life/power blocks on this date (never touches isPrivate entries)
  const lifeNotes = [];
  const skipTrigger = publicLifeEntries.find((e) => e.impactOnStudy === 'no_study');
  const lighterTrigger = publicLifeEntries.find((e) => e.impactOnStudy === 'lighter_load');
  if (skipTrigger && plannedHours > 1.5 && !payload.overrideLifeCap) {
    lifeNotes.push(`Life calendar noted "${skipTrigger.title}" (skip/light day advised). Planned cap adjusted kindly.`);
    plannedHours = Math.min(plannedHours, 1.5);
  } else if (lighterTrigger && plannedHours > 3 && !payload.overrideLifeCap) {
    lifeNotes.push(`Personal Life noted "${lighterTrigger.title}" (${lighterTrigger.impactOnStudy}). Capped softly at ${Math.min(plannedHours, 3)}h.`);
    plannedHours = Math.min(plannedHours, 3);
  }

  const learnMin = Math.max(15, Math.min(180, Number(payload.learnMinutesPerBlock || analysis.recommendedCadence.learnMin || 60)));
  const buildMin = Math.max(15, Math.min(300, Number(payload.buildMinutesPerBlock || analysis.recommendedCadence.buildMin || 120)));

  const nowLocal = toLocalTimeString(new Date(), timezone);
  const startHHMM =
    payload.startTime && /^\d{1,2}:\d{2}$/.test(payload.startTime) ? payload.startTime : nowLocal;

  const blocks = isFreeToday
    ? buildPlannedBlocks({
        totalHours: plannedHours,
        learnMin,
        buildMin,
        startTimeHHMM: startHHMM,
        nextTopic: payload.topicName
          ? { topicId: payload.topicId || null, topicName: payload.topicName, levelId: payload.levelId || null }
          : mission.nextTopic,
        nextProject: payload.projectName
          ? { projectId: payload.projectId || null, projectName: payload.projectName, milestone: payload.milestone || '' }
          : mission.nextProject,
        startNowTimestamp: Date.now(),
      })
    : [];

  const energyRating = Math.min(10, Math.max(1, Number(payload.energyRating || 7)));

  const coachNote = !isFreeToday
    ? 'Rest/recovery day logged cleanly. Protect your energy and relationships — consistency over years beats burnout today.'
    : lifeNotes.length > 0
    ? lifeNotes.join(' ')
    : `Planned ${plannedHours}h (${learnMin}m Learn -> ${buildMin}m Build cadence) starting ${startHHMM}.`;

  const schedule = await CsDailySchedule.findOneAndUpdate(
    { userId, date: dateKey },
    {
      $set: {
        isFreeToday,
        plannedHours,
        energyRating,
        startTimePreference: startHHMM,
        learnMinutesPerBlock: learnMin,
        buildMinutesPerBlock: buildMin,
        coachNote,
        lifeConstraintsApplied: publicLifeEntries.map((e) => `${e.category}: ${e.title}`),
        blocks,
        replanProposal: { hasProposal: false, reason: '', suggestedHours: plannedHours, proposedBlocks: [] },
      },
    },
    { upsert: true, new: true }
  );

  // Sync quick daily availability check-in into CsMentorProfile (if today)
  const todayStr = toLocalDateString(new Date(), timezone);
  if (dateKey === todayStr) {
    profile.dailyCheckIns.push({
      date: todayStr,
      freeToday: isFreeToday,
      freeHours: plannedHours,
      energy: energyRating,
      mood: energyRating >= 7 ? 'locked_in' : 'steady',
      sleepHours: profile.dailyCheckIns[profile.dailyCheckIns.length - 1]?.sleepHours || 7,
      priorityNote: coachNote.slice(0, 480),
      isPrivate: false,
    });
    await profile.save();
  }

  return schedule.toObject();
}

/**
 * Section 3.6: "Re-plan automatically when I miss or move a block. Ask before assuming."
 */
export async function proposeReplan(userId, payload = {}, timezone = DEFAULT_TZ) {
  const dateKey =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : toLocalDateString(new Date(), timezone);

  const schedule = await CsDailySchedule.findOne({ userId, date: dateKey });
  if (!schedule) {
    throw ApiError.notFound('No daily plan exists for today yet');
  }

  const remainingBlocks = (schedule.blocks || []).filter((b) => b.status === 'planned' || b.status === 'missed');
  const mission = await resolveMissionTargets(userId, timezone);
  const remainingMinutes = remainingBlocks.reduce((acc, b) => acc + (b.durationMin || 0), 0);
  const suggestedHours = payload.lighterMode
    ? Math.max(0.75, Math.min(2, roundToQuarter(remainingMinutes / 60)))
    : Math.max(0.75, roundToQuarter(remainingMinutes / 60 || schedule.plannedHours));

  const learnMin = payload.lighterMode ? Math.min(40, schedule.learnMinutesPerBlock) : schedule.learnMinutesPerBlock;
  const buildMin = payload.lighterMode ? Math.min(80, schedule.buildMinutesPerBlock) : schedule.buildMinutesPerBlock;
  const nowHHMM = toLocalTimeString(new Date(), timezone);

  const proposedBlocks = buildPlannedBlocks({
    totalHours: suggestedHours,
    learnMin,
    buildMin,
    startTimeHHMM: payload.startTime || nowHHMM,
    nextTopic: mission.nextTopic,
    nextProject: mission.nextProject,
    startNowTimestamp: Date.now(),
  });

  schedule.replanProposal = {
    hasProposal: true,
    reason:
      payload.reason ||
      'A planned block shifted or ran late. Confirm if you want to re-anchor the remaining blocks starting now.',
    suggestedHours,
    suggestedLearnMin: learnMin,
    suggestedBuildMin: buildMin,
    proposedBlocks,
    createdAt: new Date(),
  };
  await schedule.save();

  return schedule.toObject();
}

export async function respondToBlockNudge(userId, { blockId, action, date } = {}, timezone = DEFAULT_TZ) {
  const dateKey = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : toLocalDateString(new Date(), timezone);
  const schedule = await CsDailySchedule.findOne({ userId, date: dateKey });
  if (!schedule) throw ApiError.notFound('Daily schedule not found');

  if (blockId) {
    const blk = schedule.blocks.find((b) => b.blockId === blockId);
    if (blk) {
      if (action === 'start_now') {
        blk.status = 'in_progress';
        blk.startedAt = new Date();
      } else if (action === 'dismiss') {
        blk.nudgeDismissedAt = new Date();
      } else if (action === 'mark_missed') {
        blk.status = 'missed';
      }
    }
  }

  schedule.nudgeResponses.push({ blockId: blockId || 'day', action: String(action || 'acknowledged') });
  await schedule.save();

  if (action === 'propose_shift' || action === 'propose_light') {
    return proposeReplan(
      userId,
      {
        date: dateKey,
        lighterMode: action === 'propose_light',
        reason:
          action === 'propose_light'
            ? 'Proposed lighter sprint for remaining window today — confirm to apply.'
            : 'Proposed shifting remaining blocks to start now — confirm to apply.',
      },
      timezone
    );
  }

  if (action === 'confirm_replan' && schedule.replanProposal?.hasProposal) {
    schedule.blocks = schedule.replanProposal.proposedBlocks;
    schedule.plannedHours = schedule.replanProposal.suggestedHours;
    schedule.learnMinutesPerBlock = schedule.replanProposal.suggestedLearnMin;
    schedule.buildMinutesPerBlock = schedule.replanProposal.suggestedBuildMin;
    schedule.replanProposal.hasProposal = false;
    await schedule.save();
  } else if (action === 'reject_replan' && schedule.replanProposal?.hasProposal) {
    schedule.replanProposal.hasProposal = false;
    await schedule.save();
  }

  return schedule.toObject();
}

/**
 * Records a completed OR early-exit study/build timer block into CsStudySession + CsDayLedger + ProgressEvent,
 * updates CsDailySchedule block state, analyzes updated patterns, and returns earned feedback.
 */
export async function recordSessionFromTimer(userId, payload = {}, timezone = DEFAULT_TZ) {
  const dateKey =
    payload.localDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.localDate)
      ? payload.localDate
      : toLocalDateString(new Date(), timezone);

  // 'finished_early' counts as a completed session (Section 3.6) rather than an abandonment!
  const effectiveStatus =
    payload.abandonReason === 'finished_early'
      ? 'completed'
      : payload.status === 'abandoned'
      ? 'abandoned'
      : 'completed';

  const logged = await logStudySessionAndWrapUp(
    userId,
    {
      ...payload,
      localDate: dateKey,
      status: effectiveStatus,
    },
    timezone
  );

  // Link to CsDailySchedule block if supplied
  let updatedSchedule = await CsDailySchedule.findOne({ userId, date: dateKey });
  if (updatedSchedule && payload.blockId) {
    const blk = updatedSchedule.blocks.find((b) => b.blockId === payload.blockId);
    if (blk) {
      blk.status = effectiveStatus === 'completed' ? 'completed' : 'missed';
      blk.completedAt = new Date();
      blk.sessionId = logged.session._id;
      await updatedSchedule.save();
    }
  }

  const [profile, recentSessions, mission] = await Promise.all([
    getOrCreateProfile(userId),
    CsStudySession.find({ userId }).sort({ startAt: -1 }).limit(45).lean(),
    resolveMissionTargets(userId, timezone),
  ]);

  const analysis = analyzeSessionPatterns({ sessions: recentSessions, profile, timezone });
  const feedback = buildEarnedSessionFeedback({
    session: logged.session,
    ledger: logged.ledger,
    quota: mission.quota,
  });

  // Store latest pattern insight in profile memoryFact if newly triggered
  const topPattern = analysis.patterns[0];

  return {
    session: logged.session,
    ledger: logged.ledger,
    feedback,
    stats: analysis.stats,
    patterns: analysis.patterns,
    recommendedCadence: analysis.recommendedCadence,
    topPatternAlert: topPattern || null,
    updatedSchedule: updatedSchedule ? updatedSchedule.toObject() : null,
  };
}

export async function applyRecommendedAdaptation(userId, payload = {}, timezone = DEFAULT_TZ) {
  const dateKey =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : toLocalDateString(new Date(), timezone);

  const overview = await getTimeCoachOverview(userId, timezone, dateKey);
  const rec = overview.recommendedCadence;

  const updated = await planDailySchedule(
    userId,
    {
      date: dateKey,
      isFreeToday: true,
      plannedHours: Number(payload.dailyHours || rec.dailyHours),
      learnMinutesPerBlock: Number(payload.learnMin || rec.learnMin),
      buildMinutesPerBlock: Number(payload.buildMin || rec.buildMin),
    },
    timezone
  );

  return {
    schedule: updated,
    appliedCadence: {
      dailyHours: updated.plannedHours,
      learnMin: updated.learnMinutesPerBlock,
      buildMin: updated.buildMinutesPerBlock,
    },
  };
}
