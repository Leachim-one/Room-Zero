import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { CsLedgerSummary } from '../models/CsLedgerSummary.js';
import { PersonalLifeEntry } from '../models/PersonalLifeEntry.js';
import { DayLog } from '../models/DayLog.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { CurriculumLevel } from '../models/CurriculumLevel.js';
import { CsMoneyLogEntry } from '../models/CsMoneyLogEntry.js';
import { formatMoneyDual, formatNaira, getMoneyOverviewAndLedger } from './csCurrency.service.js';
import { safeRecordProgressEvent, toLocalDateString, toLocalTimeString } from './progressEvents.service.js';
import { callGroqJson } from './groqService.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function roundHours(sec = 0) {
  return Math.round(((Number(sec) || 0) / 3600) * 100) / 100;
}

function formatSecLabel(sec = 0) {
  const m = Math.round((Number(sec) || 0) / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h}h ${rem}m`;
}

/**
 * Resolves a human-readable lookup map of topic/project IDs -> names from CurriculumLevel.
 */
async function buildCurriculumNameMap() {
  const levels = await CurriculumLevel.find().select('levelId title topics projects').lean();
  const topicMap = {};
  const projectMap = {};
  for (const lvl of levels) {
    for (const t of lvl.topics || []) {
      topicMap[t.id] = { name: t.text, levelId: lvl.levelId, levelTitle: lvl.title };
    }
    for (const p of lvl.projects || []) {
      projectMap[p.id] = { name: p.name, levelId: lvl.levelId, levelTitle: lvl.title };
    }
  }
  return { topicMap, projectMap };
}

/**
 * Idempotently migrates existing DayLog & legacy CS ProgressEvents into CsDayLedger
 * WITHOUT modifying or deleting any old DayLog or ProgressEvent rows.
 */
const migratedUserIdsCache = new Set();

export async function migrateLegacyDayLogsForUser(userId) {
  const userKey = String(userId || '');
  if (userKey && migratedUserIdsCache.has(userKey)) {
    return { migratedDays: 0, cached: true };
  }

  const dayLogs = await DayLog.find({
    userId,
    $or: [
      { topicsCompleted: { $exists: true, $ne: [] } },
      { projectsCompleted: { $exists: true, $ne: [] } },
    ],
  }).lean();

  if (dayLogs.length === 0) {
    if (userKey) migratedUserIdsCache.add(userKey);
    return { migratedDays: 0 };
  }

  const existingMigratedDates = new Set(
    (
      await CsDayLedger.find({ userId, migratedLegacyDayLog: true })
        .select('date')
        .lean()
    ).map((d) => d.date)
  );

  const unmigratedLogs = dayLogs.filter((dl) => !existingMigratedDates.has(dl.date));
  if (unmigratedLogs.length === 0) {
    if (userKey) migratedUserIdsCache.add(userKey);
    return { migratedDays: 0 };
  }

  const { topicMap, projectMap } = await buildCurriculumNameMap();
  let migratedDays = 0;

  for (const dl of unmigratedLogs) {
    const topicsToAdd = (dl.topicsCompleted || []).map((tId) => ({
      topicId: tId,
      topicName: topicMap[tId]?.name || tId,
      levelId: topicMap[tId]?.levelId || null,
      userNote: '',
      mentorSummary: 'Migrated from legacy CS Track daily log.',
      recordedAt: dl.updatedAt || new Date(),
    }));

    const projectsToAdd = (dl.projectsCompleted || []).map((pId) => ({
      projectId: pId,
      projectName: projectMap[pId]?.name || pId,
      milestone: 'Completed project item',
      whatBuilt: 'Migrated from legacy CS Track daily log.',
      durationSec: 0,
      recordedAt: dl.updatedAt || new Date(),
    }));

    const existing = await CsDayLedger.findOne({ userId, date: dl.date });
    if (!existing) {
      await CsDayLedger.create({
        userId,
        date: dl.date,
        topicsStudied: topicsToAdd,
        projectWork: projectsToAdd,
        migratedLegacyDayLog: true,
      });
    } else if (!existing.migratedLegacyDayLog) {
      const seenT = new Set((existing.topicsStudied || []).map((t) => t.topicId || t.topicName));
      for (const t of topicsToAdd) {
        if (!seenT.has(t.topicId || t.topicName)) {
          existing.topicsStudied.push(t);
        }
      }
      const seenP = new Set((existing.projectWork || []).map((p) => p.projectId || p.projectName));
      for (const p of projectsToAdd) {
        if (!seenP.has(p.projectId || p.projectName)) {
          existing.projectWork.push(p);
        }
      }
      existing.migratedLegacyDayLog = true;
      await existing.save();
    }
    migratedDays += 1;
  }

  return { migratedDays };
}

/**
 * Generates an honest Mentor fallback summary when trainee skips writing wrap-up notes.
 */
async function buildMentorSessionFallbackSummary({
  type,
  durationSec,
  status,
  abandonReason,
  topicName,
  projectName,
  milestone,
}) {
  const durLabel = formatSecLabel(durationSec);
  const targetLabel = projectName || topicName || 'CS Track focus';
  if (status === 'abandoned') {
    return `Ended ${type} session on ${targetLabel} early after ${durLabel}${abandonReason ? ` (${abandonReason})` : ''}. Log one concrete adjustment next block.`;
  }
  return `Completed ${durLabel} ${type} block on ${targetLabel}${milestone ? ` — milestone: ${milestone}` : ''}. (Wrap-up note skipped; review key takeaway before next block.)`;
}

/**
 * Logs a CS study/build/reading/review session + wrap-up into CsStudySession,
 * updates CsDayLedger, and emits a ProgressEvent so /calendar stays completely in sync.
 */
export async function logStudySessionAndWrapUp(userId, payload = {}, timezone = DEFAULT_TZ) {
  const tz = timezone || DEFAULT_TZ;
  const startAt = payload.startAt ? new Date(payload.startAt) : new Date();
  const endAt = payload.endAt ? new Date(payload.endAt) : new Date();
  const durationSec =
    payload.durationSec !== undefined
      ? Math.max(0, Math.round(Number(payload.durationSec)))
      : Math.max(0, Math.round((endAt - startAt) / 1000));
  const localDate =
    payload.localDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.localDate)
      ? payload.localDate
      : toLocalDateString(startAt, tz);

  const type = ['learning', 'building', 'reading', 'review'].includes(payload.type)
    ? payload.type
    : 'learning';
  const status = ['completed', 'abandoned', 'in_progress'].includes(payload.status)
    ? payload.status
    : 'completed';

  const whatLearned = String(payload.whatLearned || '').trim();
  const wrapUpSkipped = Boolean(payload.wrapUpSkipped || !whatLearned);

  let mentorSummary = '';
  if (wrapUpSkipped || whatLearned) {
    mentorSummary = await buildMentorSessionFallbackSummary({
      type,
      durationSec,
      status,
      abandonReason: payload.abandonReason,
      topicName: payload.topicName,
      projectName: payload.projectName,
      milestone: payload.milestone,
    });
  }

  const session = await CsStudySession.create({
    userId,
    localDate,
    type,
    startAt,
    endAt,
    durationSec,
    status,
    abandonReason: payload.abandonReason || null,
    abandonNote: String(payload.abandonNote || '').trim(),
    topicId: payload.topicId || null,
    topicName: String(payload.topicName || '').trim(),
    levelId: payload.levelId || null,
    projectId: payload.projectId || null,
    projectName: String(payload.projectName || '').trim(),
    milestone: String(payload.milestone || '').trim(),
    whatLearned,
    mentorSummary,
    confidence:
      payload.confidence !== undefined && payload.confidence !== null && payload.confidence !== ''
        ? Math.min(5, Math.max(1, Number(payload.confidence)))
        : null,
    blockers: String(payload.blockers || '').trim(),
    wrapUpSkipped,
  });

  // Update CsDayLedger counters + topic/project arrays
  const incFields = {};
  if (type === 'building') {
    incFields.secondsBuilt = durationSec;
  } else if (type === 'reading') {
    incFields.secondsRead = durationSec;
    incFields.secondsLearned = durationSec;
  } else {
    incFields.secondsLearned = durationSec;
  }

  const pushFields = { sessionIds: session._id };
  if (payload.topicName || payload.topicId) {
    pushFields.topicsStudied = {
      topicId: payload.topicId || null,
      topicName: payload.topicName || payload.topicId,
      levelId: payload.levelId || null,
      userNote: whatLearned,
      mentorSummary,
      confidence: session.confidence,
      recordedAt: endAt,
    };
  }
  if (type === 'building' && (payload.projectName || payload.projectId)) {
    pushFields.projectWork = {
      projectId: payload.projectId || null,
      projectName: payload.projectName || payload.projectId,
      milestone: payload.milestone || '',
      whatBuilt: whatLearned || mentorSummary,
      durationSec,
      recordedAt: endAt,
    };
  }

  const ledger = await CsDayLedger.findOneAndUpdate(
    { userId, date: localDate },
    {
      $setOnInsert: { userId, date: localDate },
      $inc: incFields,
      $push: pushFields,
    },
    { upsert: true, new: true }
  );

  // Sync to unified ProgressEvent calendar ledger
  await safeRecordProgressEvent(
    userId,
    {
      module: 'cs',
      page: '/cs',
      kind: 'session_completed',
      date: endAt.toISOString(),
      durationSec,
      passed: status === 'completed',
      score: session.confidence ? session.confidence * 20 : undefined,
      metrics: {
        sessionType: type,
        status,
        topicName: payload.topicName || undefined,
        projectName: payload.projectName || undefined,
        milestone: payload.milestone || undefined,
      },
      meta: {
        csStudySessionId: String(session._id),
      },
      dedupeKey: `cs_session:${session._id}`,
    },
    tz
  );

  return {
    session: session.toObject(),
    ledger: formatDayLedgerResponse(ledger.toObject()),
  };
}

export function formatDayLedgerResponse(ledger = {}, includePrivateMood = false) {
  const moodEnergy =
    ledger.moodEnergy?.isPrivate && !includePrivateMood
      ? { mood: null, energy: null, focus: null, isPrivate: true }
      : ledger.moodEnergy || null;

  return {
    date: ledger.date,
    hoursLearned: roundHours(ledger.secondsLearned),
    hoursBuilt: roundHours(ledger.secondsBuilt),
    hoursRead: roundHours(ledger.secondsRead),
    secondsLearned: ledger.secondsLearned || 0,
    secondsBuilt: ledger.secondsBuilt || 0,
    secondsRead: ledger.secondsRead || 0,
    topicsStudied: ledger.topicsStudied || [],
    projectWork: ledger.projectWork || [],
    proofOfWork: ledger.proofOfWork || [],
    wealthRungsReached: ledger.wealthRungsReached || [],
    decisionJournalIds: ledger.decisionJournalIds || [],
    moodEnergy,
    mentorDayVerdict: ledger.mentorDayVerdict || null,
  };
}

/**
 * Returns full enriched CS Progress Ledger for a specific YYYY-MM-DD local date.
 */
export async function getDayLedger(userId, dateKey, timezone = DEFAULT_TZ) {
  await migrateLegacyDayLogsForUser(userId);
  const targetDate =
    dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
      ? dateKey
      : toLocalDateString(new Date(), timezone);

  const [ledger, sessions, lifeEntries, legacyDayLog, csEvents, dayMoneyLogs] = await Promise.all([
    CsDayLedger.findOne({ userId, date: targetDate }).lean(),
    CsStudySession.find({ userId, localDate: targetDate }).sort({ startAt: 1 }).lean(),
    PersonalLifeEntry.find({ userId, date: targetDate }).sort({ createdAt: 1 }).lean(),
    DayLog.findOne({ userId, date: targetDate }).lean(),
    ProgressEvent.find({ userId, module: 'cs', localDate: targetDate }).sort({ date: 1 }).lean(),
    CsMoneyLogEntry.find({ userId, date: targetDate }).sort({ createdAt: 1 }).lean(),
  ]);

  const base = ledger ? formatDayLedgerResponse(ledger, true) : formatDayLedgerResponse({ date: targetDate }, true);

  return {
    ...base,
    sessions: sessions.map((s) => ({
      ...s,
      id: String(s._id),
      localTime: toLocalTimeString(s.startAt, timezone),
    })),
    lifeEvents: lifeEntries,
    moneyLogs: dayMoneyLogs.map((m) => ({
      ...m,
      displayAmount: formatMoneyDual(m.nairaValue, m.originalAmount, m.originalCurrency, m.exchangeRateUsed),
    })),
    legacyDayLog: legacyDayLog
      ? {
          topicsCompleted: legacyDayLog.topicsCompleted || [],
          projectsCompleted: legacyDayLog.projectsCompleted || [],
          csQuota: legacyDayLog.csQuota,
          csQuotaMet: legacyDayLog.csQuotaMet,
        }
      : null,
    csProgressEventsCount: csEvents.length,
  };
}

/**
 * Returns a date-keyed map of rich CS Ledger metadata across [fromKey, toKey] for /calendar.
 */
export async function getCalendarCsLedgerMap(userId, fromKey, toKey) {
  await migrateLegacyDayLogsForUser(userId);
  const [ledgers, sessions] = await Promise.all([
    CsDayLedger.find({ userId, date: { $gte: fromKey, $lte: toKey } }).lean(),
    CsStudySession.find({ userId, localDate: { $gte: fromKey, $lte: toKey } })
      .sort({ startAt: 1 })
      .lean(),
  ]);

  const sessionsByDate = {};
  for (const s of sessions) {
    if (!sessionsByDate[s.localDate]) sessionsByDate[s.localDate] = [];
    sessionsByDate[s.localDate].push({
      id: String(s._id),
      type: s.type,
      startAt: s.startAt,
      endAt: s.endAt,
      durationSec: s.durationSec,
      status: s.status,
      abandonReason: s.abandonReason,
      topicName: s.topicName,
      projectName: s.projectName,
      milestone: s.milestone,
      whatLearned: s.whatLearned,
      mentorSummary: s.mentorSummary,
      confidence: s.confidence,
      blockers: s.blockers,
    });
  }

  const map = {};
  for (const l of ledgers) {
    const daySessions = sessionsByDate[l.date] || [];
    const hasLearning =
      (l.secondsLearned || 0) > 0 ||
      (l.topicsStudied?.length || 0) > 0 ||
      daySessions.some((s) => s.type === 'learning' || s.type === 'reading');
    const hasBuilding =
      (l.secondsBuilt || 0) > 0 ||
      (l.projectWork?.length || 0) > 0 ||
      daySessions.some((s) => s.type === 'building');

    map[l.date] = {
      ...formatDayLedgerResponse(l, true),
      hasLearning,
      hasBuilding,
      sessions: daySessions,
    };
  }
  return map;
}

/**
 * Strips conversational question phrasing from "When did I learn X?" queries so topic/project matching works reliably.
 */
export function extractTopicSearchQuery(rawQuery = '') {
  const cleaned = String(rawQuery || '')
    .trim()
    .replace(
      /^(?:when\s+did\s+i\s+(?:learn|study|build|code|work\s+on|practice|read|complete|do)|what\s+day\s+did\s+i\s+(?:learn|study|build|read|do)|find\s+(?:days?\s+(?:for|on|about))?|show\s+me\s+(?:days?\s+(?:for|on|about))?|search\s+(?:for\s+)?)(?:\s+(?:the|a|an|about|on))?\s+/i,
      ''
    )
    .replace(/[?"'“”]+$/g, '')
    .replace(/^["'“”]+/g, '')
    .trim();
  return cleaned || String(rawQuery || '').trim();
}

/**
 * Search across ledgers & study sessions ("When did I learn X?" or filter by topic/project).
 */
export async function searchLedger(userId, { query = '', topic = '', project = '', type = '', limit = 40 } = {}) {
  await migrateLegacyDayLogsForUser(userId);
  const rawQ = String(query || topic || project || '').trim();
  const q = extractTopicSearchQuery(rawQ);
  const sessionFilter = { userId };
  if (type && ['learning', 'building', 'reading', 'review'].includes(type)) {
    sessionFilter.type = type;
  }

  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    sessionFilter.$or = [
      { topicName: rx },
      { projectName: rx },
      { milestone: rx },
      { whatLearned: rx },
      { mentorSummary: rx },
      { blockers: rx },
    ];
  }

  const sessions = await CsStudySession.find(sessionFilter)
    .sort({ localDate: -1, startAt: -1 })
    .limit(limit)
    .lean();

  // Also check CsDayLedger migrated items / topicsStudied when no CsStudySession exists yet
  const ledgerQuery = { userId };
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    ledgerQuery.$or = [
      { 'topicsStudied.topicName': rx },
      { 'topicsStudied.userNote': rx },
      { 'projectWork.projectName': rx },
      { 'projectWork.whatBuilt': rx },
    ];
  }

  const matchingLedgers = await CsDayLedger.find(ledgerQuery)
    .sort({ date: -1 })
    .limit(limit)
    .lean();

  const matchingDates = new Set([
    ...sessions.map((s) => s.localDate),
    ...matchingLedgers.map((l) => l.date),
  ]);

  return {
    query: q,
    matchingDates: [...matchingDates].sort().reverse(),
    sessions,
    ledgerHighlights: matchingLedgers.map((l) => ({
      date: l.date,
      hoursLearned: roundHours(l.secondsLearned),
      hoursBuilt: roundHours(l.secondsBuilt),
      topicsStudied: l.topicsStudied || [],
      projectWork: l.projectWork || [],
      mentorDayVerdict: l.mentorDayVerdict || null,
    })),
  };
}

/**
 * Computes and stores an honest Mentor Verdict on a specific day's ledger.
 */
export async function generateDayVerdict(userId, dateKey, timezone = DEFAULT_TZ) {
  const dayData = await getDayLedger(userId, dateKey, timezone);
  const nonPrivateLife = (dayData.lifeEvents || []).filter((e) => !e.isPrivate);

  let verdictObj = {
    verdict: dayData.hoursLearned + dayData.hoursBuilt >= 2 ? 'solid_day' : dayData.sessions.length > 0 ? 'mixed_day' : 'recovery_day',
    summary:
      dayData.sessions.length > 0
        ? `Logged ${dayData.hoursLearned}h learning and ${dayData.hoursBuilt}h building across ${dayData.sessions.length} session(s).`
        : 'No study/build sessions recorded on this date yet.',
    nextStep:
      dayData.hoursBuilt === 0
        ? 'Pair your next learning topic with at least 60 minutes of concrete code shipping.'
        : 'Open tomorrow with a clear 1h learn -> 2h build commitment.',
  };

  try {
    const aiVerdict = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        'You are the Room Zero CS Mentor giving an honest, concise end-of-day verdict. Never flatter. Encourage consistency and shipping. Return JSON { "verdict": "solid_day"|"mixed_day"|"recovery_day"|"slump_alert", "summary": "2 concise sentences", "nextStep": "1 concrete next step" }.',
      userPrompt: JSON.stringify({
        date: dayData.date,
        hoursLearned: dayData.hoursLearned,
        hoursBuilt: dayData.hoursBuilt,
        sessions: dayData.sessions.map((s) => ({
          type: s.type,
          durationMin: Math.round((s.durationSec || 0) / 60),
          status: s.status,
          abandonReason: s.abandonReason,
          topic: s.topicName,
          project: s.projectName,
          whatLearned: s.whatLearned,
          confidence: s.confidence,
        })),
        nonPrivateLife,
      }),
      maxTokens: 350,
    });
    if (aiVerdict?.summary && aiVerdict?.verdict) {
      verdictObj = aiVerdict;
    }
  } catch {
    // Keep clean deterministic verdict if Groq offline
  }

  const saved = await CsDayLedger.findOneAndUpdate(
    { userId, date: dayData.date },
    {
      $setOnInsert: { userId, date: dayData.date },
      $set: {
        mentorDayVerdict: {
          ...verdictObj,
          generatedAt: new Date(),
        },
      },
    },
    { upsert: true, new: true }
  );

  return saved.mentorDayVerdict;
}

/**
 * Generates or refreshes an automated Weekly or Monthly Progress Summary.
 */
export async function generatePeriodicSummary(
  userId,
  { periodType = 'weekly', targetDate = null, timezone = DEFAULT_TZ } = {}
) {
  const refDate =
    targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)
      ? targetDate
      : toLocalDateString(new Date(), timezone);

  const [y, m, d] = refDate.split('-').map(Number);
  let startDate;
  let endDate;
  let periodKey;

  if (periodType === 'monthly') {
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    startDate = `${y}-${String(m).padStart(2, '0')}-01`;
    endDate = `${y}-${String(m).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
    periodKey = `${y}-${String(m).padStart(2, '0')}`;
  } else {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dayMonZero = (dt.getUTCDay() + 6) % 7;
    const mon = new Date(dt.getTime() - dayMonZero * 86400000);
    const sun = new Date(mon.getTime() + 6 * 86400000);
    startDate = mon.toISOString().slice(0, 10);
    endDate = sun.toISOString().slice(0, 10);
    const temp = new Date(Date.UTC(y, m - 1, d));
    const dayNum = temp.getUTCDay() || 7;
    temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((temp - yearStart) / 86400000) + 1) / 7);
    periodKey = `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  const [sessions, ledgers, periodMoney, moneyOverview] = await Promise.all([
    CsStudySession.find({ userId, localDate: { $gte: startDate, $lte: endDate } }).lean(),
    CsDayLedger.find({ userId, date: { $gte: startDate, $lte: endDate } }).lean(),
    CsMoneyLogEntry.find({ userId, date: { $gte: startDate, $lte: endDate } }).lean(),
    getMoneyOverviewAndLedger(userId, timezone).catch(() => null),
  ]);

  let secLearn = 0;
  let secBuild = 0;
  let secRead = 0;
  const topicsSet = new Set();
  const projectsSet = new Set();

  for (const l of ledgers) {
    secLearn += l.secondsLearned || 0;
    secBuild += l.secondsBuilt || 0;
    secRead += l.secondsRead || 0;
    (l.topicsStudied || []).forEach((t) => t.topicName && topicsSet.add(t.topicName));
    (l.projectWork || []).forEach((p) => p.projectName && projectsSet.add(p.projectName));
  }

  const completed = sessions.filter((s) => s.status === 'completed').length;
  const abandoned = sessions.filter((s) => s.status === 'abandoned').length;

  const periodIncomeNaira = periodMoney
    .filter((m) => m.type === 'income' && m.settlementStatus === 'received')
    .reduce((sum, m) => sum + (m.nairaValue || 0), 0);
  const periodCostsNaira = periodMoney
    .filter((m) => m.type === 'cost')
    .reduce((sum, m) => sum + (m.nairaValue || 0), 0);
  const periodNetNaira = periodIncomeNaira - periodCostsNaira;
  const moneyMetrics = {
    incomeNaira: periodIncomeNaira,
    costsNaira: periodCostsNaira,
    netNaira: periodNetNaira,
    runwayMonths: moneyOverview?.summary?.runwayMonths ?? null,
    fxRateSummary: moneyOverview?.rates?.available
      ? `USD/NGN ₦${moneyOverview.rates.parallelRate || moneyOverview.rates.officialRate} (${moneyOverview.rates.rateDate})`
      : '',
  };

  const metrics = {
    hoursLearned: roundHours(secLearn),
    hoursBuilt: roundHours(secBuild),
    hoursRead: roundHours(secRead),
    sessionsCompleted: completed,
    sessionsAbandoned: abandoned,
    topicsCount: topicsSet.size,
    projectsTouchedCount: projectsSet.size,
  };

  const cashNote = ` | Cashflow (${periodType}): Received ${formatNaira(periodIncomeNaira)}, Costs ${formatNaira(periodCostsNaira)}, Net ${formatNaira(periodNetNaira)}${moneyMetrics.runwayMonths !== null ? `, Runway ${moneyMetrics.runwayMonths} mo` : ''}.`;

  let aiData = {
    whatLearned: [...topicsSet].slice(0, 8),
    whatBuilt: [...projectsSet].slice(0, 8),
    patterns: [
      abandoned > 0
        ? `${abandoned} session(s) exited early — inspect abandon reasons to adjust block duration.`
        : 'Clean session completion discipline.',
    ],
    wins: completed > 0 ? [`Completed ${completed} focused CS block(s).`] : ['Ready to log your first session this period.'],
    gaps: metrics.hoursBuilt < metrics.hoursLearned ? ['Build hours trail learning hours — shift weight toward shipping code.'] : [],
    nextFocus: 'Commit daily to 1h learning -> 2h shipping real features.',
    narrativeSummary: `${periodType === 'monthly' ? 'Monthly' : 'Weekly'} telemetry (${startDate} to ${endDate}): ${metrics.hoursLearned}h learned, ${metrics.hoursBuilt}h built across ${metrics.topicsCount} topics and ${metrics.projectsTouchedCount} projects${cashNote}`,
  };

  if (sessions.length > 0 || ledgers.length > 0) {
    try {
      const parsed = await callGroqJson({
        feature: 'general_json',
        systemPrompt:
          'You are the Room Zero CS Mentor writing an honest periodic review summary. Respond in strict JSON: { "whatLearned": string[], "whatBuilt": string[], "patterns": string[], "wins": string[], "gaps": string[], "nextFocus": string, "narrativeSummary": string }. Never invent activity that is not in the telemetry.',
        userPrompt: JSON.stringify({
          periodType,
          periodKey,
          startDate,
          endDate,
          metrics,
          topics: [...topicsSet],
          projects: [...projectsSet],
          sessionNotes: sessions.slice(0, 20).map((s) => ({
            date: s.localDate,
            type: s.type,
            status: s.status,
            abandonReason: s.abandonReason,
            whatLearned: s.whatLearned || s.mentorSummary,
          })),
        }),
        maxTokens: 700,
      });
      if (parsed?.narrativeSummary) {
        aiData = { ...aiData, ...parsed };
      }
    } catch {
      // Deterministic summary fallback stays intact
    }
  }

  const saved = await CsLedgerSummary.findOneAndUpdate(
    { userId, periodType, periodKey },
    {
      $set: {
        userId,
        periodType,
        periodKey,
        startDate,
        endDate,
        metrics,
        moneyMetrics,
        ...aiData,
      },
    },
    { upsert: true, new: true }
  );

  return saved.toObject();
}

export async function listPeriodicSummaries(userId, { periodType = null, limit = 12 } = {}) {
  const query = { userId };
  if (periodType) query.periodType = periodType;
  return CsLedgerSummary.find(query).sort({ endDate: -1 }).limit(limit).lean();
}
