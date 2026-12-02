import {
  FIXED_PUBLIC_HOLIDAYS,
  LUNAR_ISLAMIC_OBSERVANCES,
  MOON_SIGHTING_CAVEAT,
} from './holidaysNgBj.data.js';
import { CalendarEvent } from '../../models/CalendarEvent.js';
import { ProgressEvent } from '../../models/ProgressEvent.js';
import { TrackCalendarEvent } from '../conquest/TrackCalendarEvent.model.js';
import { TreasuryTransaction } from '../treasury/TreasuryTransaction.model.js';
import { decryptTransactionDoc } from '../treasury/treasury.service.js';
import { searchLedger, extractTopicSearchQuery } from '../../services/csMentorLedger.service.js';
import { safeFetch } from '../security/safeFetch.js';

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const WEEKDAYS = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

function fmtDate(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDaysKey(dateKey, delta) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + delta * 86400000).toISOString().slice(0, 10);
}

/**
 * Pure Anonymous Gregorian Computus (Meeus/Jones/Butcher algorithm).
 * Verified: Easter 2025 = 2025-04-20, 2026 = 2026-04-05, 2027 = 2027-03-28, 2028 = 2028-04-16.
 */
export function computeEasterSunday(year) {
  const y = Math.trunc(Number(year));
  if (!Number.isFinite(y) || y < 1583 || y > 4099) {
    throw new Error('Year out of Gregorian computus bounds (1583-4099).');
  }
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return fmtDate(y, month, day);
}

export function computeFirstSundayOfAdvent(year) {
  const dec25 = new Date(Date.UTC(year, 11, 25));
  const dow = dec25.getUTCDay(); // 0=Sun..6=Sat
  const daysBackTo4thSunday = dow === 0 ? 7 : dow;
  const fourthAdvent = addDaysKey(fmtDate(year, 12, 25), -daysBackTo4thSunday);
  return addDaysKey(fourthAdvent, -21);
}

export function computeMovableFeastsForYear(year) {
  const easter = computeEasterSunday(year);
  return [
    { key: 'ash_wednesday', title: 'Ash Wednesday', date: addDaysKey(easter, -46), aliases: ['ash wednesday', 'lent starts'], countries: [] },
    { key: 'palm_sunday', title: 'Palm Sunday', date: addDaysKey(easter, -7), aliases: ['palm sunday', 'passion sunday'], countries: [] },
    { key: 'maundy_thursday', title: 'Holy Thursday (Maundy Thursday)', date: addDaysKey(easter, -3), aliases: ['maundy thursday', 'holy thursday'], countries: [] },
    { key: 'good_friday', title: 'Good Friday', date: addDaysKey(easter, -2), aliases: ['good friday'], countries: ['NG'] },
    { key: 'holy_saturday', title: 'Holy Saturday', date: addDaysKey(easter, -1), aliases: ['holy saturday', 'easter vigil'], countries: [] },
    { key: 'easter_sunday', title: 'Easter Sunday', date: easter, aliases: ['easter', 'easter sunday', 'resurrection sunday'], countries: ['NG', 'BJ'] },
    { key: 'easter_monday', title: 'Easter Monday', date: addDaysKey(easter, 1), aliases: ['easter monday', 'lundi de paques'], countries: ['NG', 'BJ'] },
    { key: 'ascension', title: 'Ascension Day', date: addDaysKey(easter, 39), aliases: ['ascension', 'ascension day'], countries: ['BJ'] },
    { key: 'pentecost', title: 'Pentecost Sunday', date: addDaysKey(easter, 49), aliases: ['pentecost', 'whit sunday'], countries: ['BJ'] },
    { key: 'whit_monday', title: 'Whit Monday (Pentecost Monday)', date: addDaysKey(easter, 50), aliases: ['whit monday', 'pentecost monday', 'lundi de pentecote'], countries: ['BJ'] },
    { key: 'trinity_sunday', title: 'Trinity Sunday', date: addDaysKey(easter, 56), aliases: ['trinity sunday'], countries: [] },
    { key: 'corpus_christi', title: 'Corpus Christi', date: addDaysKey(easter, 60), aliases: ['corpus christi'], countries: [] },
    { key: 'advent', title: 'First Sunday of Advent', date: computeFirstSundayOfAdvent(year), aliases: ['advent', 'first sunday of advent'], countries: [] },
  ];
}

function levenshtein(a, b) {
  const s = String(a || '').toLowerCase();
  const t = String(b || '').toLowerCase();
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i += 1) {
    let cur = [i];
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= t.length; j += 1) prev[j] = cur[j];
  }
  return prev[t.length];
}

function fuzzyMatches(queryClean, candidate) {
  const q = queryClean.toLowerCase().trim();
  const c = String(candidate || '').toLowerCase().trim();
  if (!q || !c) return false;
  if (c.includes(q) || q.includes(c)) return true;
  const qTokens = q.split(/\s+/).filter((w) => w.length >= 3);
  const cTokens = c.split(/\s+/).filter((w) => w.length >= 3);
  if (qTokens.length > 0 && qTokens.every((qt) => cTokens.some((ct) => ct.includes(qt) || levenshtein(qt, ct) <= 1))) {
    return true;
  }
  return q.length >= 5 && levenshtein(q, c) <= 2;
}

/**
 * Date-aware query parser:
 * - "2027-03-21"
 * - "15 march", "25 December", "March 21 2027"
 * - "today", "tomorrow", "yesterday", "next friday", "this sunday"
 */
export function parseDateQuery(rawQuery = '', todayKey = new Date().toISOString().slice(0, 10)) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return null;
  const todayYear = Number(todayKey.slice(0, 4));

  if (q === 'today') return { date: todayKey, label: 'Today' };
  if (q === 'tomorrow') return { date: addDaysKey(todayKey, 1), label: 'Tomorrow' };
  if (q === 'yesterday') return { date: addDaysKey(todayKey, -1), label: 'Yesterday' };

  const iso = q.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const [, y, m, d] = iso;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return { date: `${y}-${m}-${d}`, label: `${y}-${m}-${d}` };
    }
  }

  // Relative weekday: "next friday", "this sunday", "last monday"
  const relWd = q.match(/^(next|this|last)\s+([a-z]+)$/);
  if (relWd && WEEKDAYS[relWd[2]] !== undefined) {
    const targetDow = WEEKDAYS[relWd[2]];
    const [y, m, d] = todayKey.split('-').map(Number);
    const curDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    let delta = targetDow - curDow;
    if (relWd[1] === 'next') {
      if (delta <= 0) delta += 7;
    } else if (relWd[1] === 'this') {
      if (delta < 0) delta += 7;
    } else {
      if (delta >= 0) delta -= 7;
    }
    const target = addDaysKey(todayKey, delta);
    return { date: target, label: `${relWd[1][0].toUpperCase()}${relWd[1].slice(1)} ${relWd[2]}` };
  }

  // "15 march" / "25 december 2027"
  const dmy = q.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{4}))?$/);
  if (dmy && MONTHS[dmy[2]]) {
    const day = Number(dmy[1]);
    const month = MONTHS[dmy[2]];
    let year = dmy[3] ? Number(dmy[3]) : todayYear;
    if (!dmy[3]) {
      const candidate = fmtDate(year, month, day);
      if (candidate < todayKey) year += 1;
    }
    if (day >= 1 && day <= 31) {
      return { date: fmtDate(year, month, day), label: `${day} ${dmy[2]} ${year}` };
    }
  }

  // "march 21" / "march 21, 2027"
  const mdy = q.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/);
  if (mdy && MONTHS[mdy[1]]) {
    const month = MONTHS[mdy[1]];
    const day = Number(mdy[2]);
    let year = mdy[3] ? Number(mdy[3]) : todayYear;
    if (!mdy[3]) {
      const candidate = fmtDate(year, month, day);
      if (candidate < todayKey) year += 1;
    }
    if (day >= 1 && day <= 31) {
      return { date: fmtDate(year, month, day), label: `${mdy[1]} ${day}, ${year}` };
    }
  }

  return null;
}

/**
 * Pure resolver for Tiers 2 & 3 (Movable Feasts + Nigeria/Benin Public Holidays + Lunar Observances + Plain Dates).
 */
export function resolveFeastsAndHolidays(rawQuery = '', todayKey = new Date().toISOString().slice(0, 10)) {
  const clean = String(rawQuery || '').trim();
  if (!clean) return { dateJump: null, feasts: [], holidays: [] };

  const yearMatch = clean.match(/\b(19\d{2}|20\d{2}|21\d{2})\b/);
  const explicitYear = yearMatch ? Number(yearMatch[1]) : null;
  const queryWithoutYear = clean.replace(/\b(19\d{2}|20\d{2}|21\d{2})\b/g, '').trim();
  const baseYear = Number(todayKey.slice(0, 4));

  const dateJump = parseDateQuery(clean, todayKey);
  const feasts = [];
  const holidays = [];

  // Tier 2: Movable Christian feasts
  const targetYears = explicitYear ? [explicitYear] : [baseYear, baseYear + 1];
  const feastSeen = new Set();

  for (const probe of computeMovableFeastsForYear(baseYear)) {
    const names = [probe.title, ...probe.aliases];
    if (!queryWithoutYear || !names.some((n) => fuzzyMatches(queryWithoutYear, n))) continue;

    let chosen = null;
    let previousDate = null;

    if (explicitYear) {
      chosen = computeMovableFeastsForYear(explicitYear).find((f) => f.key === probe.key);
      previousDate = computeMovableFeastsForYear(explicitYear - 1).find((f) => f.key === probe.key)?.date || null;
    } else {
      const thisYr = computeMovableFeastsForYear(baseYear).find((f) => f.key === probe.key);
      const nextYr = computeMovableFeastsForYear(baseYear + 1).find((f) => f.key === probe.key);
      const prevYr = computeMovableFeastsForYear(baseYear - 1).find((f) => f.key === probe.key);
      if (thisYr && thisYr.date >= todayKey) {
        chosen = thisYr;
        previousDate = prevYr?.date || null;
      } else {
        chosen = nextYr;
        previousDate = thisYr?.date || null;
      }
    }

    if (chosen && !feastSeen.has(chosen.key)) {
      feastSeen.add(chosen.key);
      feasts.push({
        id: `feast:${chosen.key}:${chosen.date}`,
        source: 'feasts',
        sourceLabel: 'Movable Feast',
        title: `${chosen.title} (${chosen.date.slice(0, 4)})`,
        date: chosen.date,
        previousDate,
        note: chosen.countries.length > 0 ? `Public holiday in ${chosen.countries.join(' & ')}` : 'Computed via Gregorian computus',
      });
    }
  }

  // Tier 3a: Fixed public holidays (Nigeria & Benin)
  for (const h of FIXED_PUBLIC_HOLIDAYS) {
    const names = [h.title, ...h.aliases, ...h.countries];
    if (!queryWithoutYear || !names.some((n) => fuzzyMatches(queryWithoutYear, n))) continue;
    let yr = explicitYear || baseYear;
    let dt = fmtDate(yr, h.month, h.day);
    let prevDt = fmtDate(yr - 1, h.month, h.day);
    if (!explicitYear && dt < todayKey) {
      prevDt = dt;
      yr += 1;
      dt = fmtDate(yr, h.month, h.day);
    }
    holidays.push({
      id: `holiday:${h.key}:${dt}`,
      source: 'holidays',
      sourceLabel: `Public Holiday (${h.countries.join('/')})`,
      title: `${h.title} (${yr})`,
      date: dt,
      previousDate: prevDt,
      note: `Official public holiday (${h.countries.join(', ')})`,
    });
  }

  // Tier 3b: Lunar Islamic observances
  for (const obs of LUNAR_ISLAMIC_OBSERVANCES) {
    const names = [obs.title, ...obs.aliases];
    if (!queryWithoutYear || !names.some((n) => fuzzyMatches(queryWithoutYear, n))) continue;
    let chosenDate = null;
    let prevDate = null;
    if (explicitYear && obs.dates[explicitYear]) {
      chosenDate = obs.dates[explicitYear];
      prevDate = obs.dates[explicitYear - 1] || null;
    } else {
      for (const yr of targetYears) {
        if (obs.dates[yr] && obs.dates[yr] >= todayKey) {
          chosenDate = obs.dates[yr];
          prevDate = obs.dates[yr - 1] || null;
          break;
        }
      }
      if (!chosenDate && obs.dates[baseYear]) {
        chosenDate = obs.dates[baseYear];
      }
    }
    if (chosenDate) {
      holidays.push({
        id: `lunar:${obs.key}:${chosenDate}`,
        source: 'holidays',
        sourceLabel: 'Islamic Observance (NG/BJ)',
        title: `${obs.title} (${chosenDate.slice(0, 4)})`,
        date: chosenDate,
        previousDate: prevDate,
        note: MOON_SIGHTING_CAVEAT,
      });
    }
  }

  return { dateJump, feasts, holidays };
}

/**
 * Full 4-Tier Calendar Search Pipeline:
 * (1) Internal items (events, venture steps, workouts/activities, finance days)
 * (2) Computed movable feasts
 * (3) Nigeria & Benin public holidays / Islamic observances
 * (4) Optional external lookup via SSRF-safe Wikipedia REST summary (labelled external with citation & date)
 */
export async function searchCalendarUnified(
  userId,
  rawQuery = '',
  { todayKey = new Date().toISOString().slice(0, 10), allowExternal = false, fetchImpl = fetch } = {}
) {
  const q = String(rawQuery || '').trim();
  if (!q) {
    return { query: '', groups: [], results: [] };
  }

  const lower = q.toLowerCase();

  const cleanTopic = extractTopicSearchQuery(q);
  const topicLower = cleanTopic.toLowerCase();

  // Tier 1: Internal items + CS Track Ledger ("When did I learn X?")
  const [calEvents, trackEvents, progressEvents, recentTx, csLedgerRes] = await Promise.all([
    CalendarEvent.find({ userId }).sort({ date: -1 }).limit(200).lean(),
    TrackCalendarEvent.find({ userId }).sort({ date: -1 }).limit(200).lean(),
    ProgressEvent.find({ userId }).sort({ date: -1 }).limit(250).lean(),
    TreasuryTransaction.find({ userId }).sort({ date: -1 }).limit(200).lean(),
    searchLedger(userId, { query: cleanTopic }).catch(() => ({ matchingDates: [], sessions: [], ledgerHighlights: [] })),
  ]);

  const internal = [];
  const csLedgerItems = [];
  const csSeenKeys = new Set();

  for (const sess of csLedgerRes?.sessions || []) {
    const label = sess.topicName || sess.projectName || sess.milestone || 'CS Study Session';
    const dKey = sess.localDate;
    if (!dKey) continue;
    const dedupeKey = `${dKey}:${label}`;
    if (csSeenKeys.has(dedupeKey)) continue;
    csSeenKeys.add(dedupeKey);
    csLedgerItems.push({
      id: `cs_sess:${sess._id}`,
      source: 'cs_ledger',
      sourceLabel: `CS (${sess.type || 'learning'})`,
      title: label,
      date: dKey,
      note: sess.whatLearned || sess.mentorSummary || sess.milestone || '',
    });
  }

  for (const hl of csLedgerRes?.ledgerHighlights || []) {
    const matchedTopics = (hl.topicsStudied || []).filter((t) =>
      fuzzyMatches(topicLower, `${t.topicName || ''} ${t.userNote || ''}`)
    );
    const matchedProjects = (hl.projectWork || []).filter((p) =>
      fuzzyMatches(topicLower, `${p.projectName || ''} ${p.whatBuilt || ''}`)
    );
    for (const t of matchedTopics) {
      const dedupeKey = `${hl.date}:${t.topicName}`;
      if (csSeenKeys.has(dedupeKey)) continue;
      csSeenKeys.add(dedupeKey);
      csLedgerItems.push({
        id: `cs_top:${hl.date}:${t._id || t.topicName}`,
        source: 'cs_ledger',
        sourceLabel: 'CS Topic Learned',
        title: t.topicName || 'CS Topic',
        date: hl.date,
        note: t.userNote || t.mentorSummary || `${hl.hoursLearned || 0}h learned`,
      });
    }
    for (const p of matchedProjects) {
      const dedupeKey = `${hl.date}:${p.projectName}`;
      if (csSeenKeys.has(dedupeKey)) continue;
      csSeenKeys.add(dedupeKey);
      csLedgerItems.push({
        id: `cs_proj:${hl.date}:${p._id || p.projectName}`,
        source: 'cs_ledger',
        sourceLabel: 'CS Project Built',
        title: p.projectName || 'CS Project',
        date: hl.date,
        note: p.whatBuilt || p.milestone || `${hl.hoursBuilt || 0}h built`,
      });
    }
  }

  for (const ev of calEvents) {
    if (fuzzyMatches(lower, ev.title) || fuzzyMatches(lower, ev.category) || (ev.notes && ev.notes.toLowerCase().includes(lower))) {
      internal.push({
        id: `ev:${ev._id}`,
        source: 'internal',
        sourceLabel: ev.category === 'birthday' ? 'Birthday' : 'Calendar Event',
        title: ev.title,
        date: ev.date,
        note: ev.notes || ev.category,
      });
    }
  }

  for (const te of trackEvents) {
    if (fuzzyMatches(lower, te.title) || (te.details && te.details.toLowerCase().includes(lower))) {
      internal.push({
        id: `track:${te._id}`,
        source: 'internal',
        sourceLabel: 'Venture Track',
        title: te.title,
        date: te.date,
        note: te.details || te.trackName,
      });
    }
  }

  for (const pe of progressEvents) {
    const extraTitle = pe.meta?.bookTitle || pe.meta?.title || '';
    const label = `${pe.module} ${pe.kind || ''} ${extraTitle}`;
    if (fuzzyMatches(topicLower, label) || fuzzyMatches(lower, label)) {
      internal.push({
        id: `act:${pe._id}`,
        source: 'internal',
        sourceLabel: pe.module === 'reading' ? 'Reading' : `Activity (${pe.module})`,
        title:
          pe.module === 'reading' && pe.meta?.bookTitle
            ? `Read: ${pe.meta.bookTitle}`
            : `${pe.module.toUpperCase()}: ${pe.kind || 'session'}`,
        date: pe.localDate || pe.date?.toISOString?.().slice(0, 10) || todayKey,
        note:
          pe.module === 'reading'
            ? `${pe.metrics?.minutesRead || Math.round((pe.durationSec || 0) / 60)}m · ${pe.metrics?.progressPct ?? 0}%`
            : typeof pe.score === 'number'
            ? `Score ${pe.score}`
            : '',
      });
    }
  }

  for (const rawTx of recentTx) {
    const tx = decryptTransactionDoc(rawTx);
    if (!tx) continue;
    if (
      fuzzyMatches(lower, tx.category) ||
      (tx.note && tx.note.toLowerCase().includes(lower)) ||
      (tx.merchant && tx.merchant.toLowerCase().includes(lower)) ||
      lower.includes('spend') ||
      lower.includes('expense')
    ) {
      internal.push({
        id: `tx:${tx.id}`,
        source: 'internal',
        sourceLabel: 'Treasury Day',
        title: `${tx.category}${tx.note ? ` · ${tx.note}` : ''}`,
        date: tx.date,
        note: `Treasury ${tx.direction}`,
      });
    }
  }

  // Tiers 2 & 3
  const { dateJump, feasts, holidays } = resolveFeastsAndHolidays(q, todayKey);

  // Tier 4: Optional external fallback ONLY when Tiers 1-3 have no matches
  const external = [];
  if (
    allowExternal &&
    !dateJump &&
    internal.length === 0 &&
    csLedgerItems.length === 0 &&
    feasts.length === 0 &&
    holidays.length === 0
  ) {
    try {
      const slug = encodeURIComponent(q.replace(/\s+/g, '_'));
      const res = await safeFetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
        allowHosts: ['en.wikipedia.org'],
        timeoutMs: 4000,
        maxBytes: 128 * 1024,
        fetchImpl,
      });
      if (res.ok) {
        const json = res.json();
        const extract = String(json.extract || '').slice(0, 220);
        const dateInExtract = extract.match(/\b(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2})\b/i);
        const parsedExt = dateInExtract ? parseDateQuery(dateInExtract[1], todayKey) : null;
        external.push({
          id: `ext:${slug}`,
          source: 'external',
          sourceLabel: 'External (Wikipedia)',
          title: json.title || q,
          date: parsedExt?.date || todayKey,
          note: `${extract} (Retrieved ${todayKey})`,
          citationUrl: json.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${slug}`,
        });
      }
    } catch {
      // Safe silent fallback on network/SSRF error
    }
  }

  const groups = [];
  if (dateJump) {
    groups.push({
      id: 'date_jump',
      label: 'Jump to Date',
      items: [
        {
          id: `jump:${dateJump.date}`,
          source: 'date_jump',
          sourceLabel: 'Date',
          title: `Jump to ${dateJump.label} (${dateJump.date})`,
          date: dateJump.date,
          note: 'Direct date jump',
        },
      ],
    });
  }
  if (csLedgerItems.length > 0) {
    groups.push({
      id: 'cs_ledger',
      label: 'CS Track Learning & Building',
      items: csLedgerItems.slice(0, 12),
    });
  }
  if (internal.length > 0) {
    groups.push({ id: 'internal', label: 'Your Room Zero Items', items: internal.slice(0, 12) });
  }
  if (feasts.length > 0) {
    groups.push({ id: 'feasts', label: 'Movable Feasts & Observances', items: feasts });
  }
  if (holidays.length > 0) {
    groups.push({ id: 'holidays', label: 'Public Holidays (Nigeria & Benin)', items: holidays });
  }
  if (external.length > 0) {
    groups.push({ id: 'external', label: 'External Reference (Verify)', items: external });
  }

  const results = groups.flatMap((g) => g.items);
  return { query: q, todayKey, groups, results };
}
