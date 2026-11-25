export const MIN_TIMER_DURATION_SEC = 1;
export const MAX_TIMER_DURATION_SEC = 43200; // 12 hours

const START_VERB_WHITELIST = ['start', 'set', 'begin', 'run', 'launch', 'create', 'put'];

function levenshtein(a = '', b = '') {
  const s = String(a).toLowerCase();
  const t = String(b).toLowerCase();
  const dp = Array.from({ length: s.length + 1 }, () => Array(t.length + 1).fill(0));
  for (let i = 0; i <= s.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= t.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[s.length][t.length];
}

function isFuzzyTimerWord(word = '') {
  const clean = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!clean || clean.length < 3) return false;
  if (clean === 'timer' || clean === 'timr' || clean === 'tiemr') return true;
  if (clean.length >= 4 && levenshtein(clean, 'timer') <= 1) return true;
  return false;
}

function isFuzzyStartVerb(word = '') {
  const clean = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!clean || clean.length < 3) return false;
  if (START_VERB_WHITELIST.includes(clean)) return true;
  return START_VERB_WHITELIST.some((v) => v.length >= 4 && levenshtein(clean, v) <= 1);
}

const WORD_NUMBERS = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fortyfive: 45,
  fifty: 50,
  sixty: 60,
  ninety: 90,
};

/**
 * Deterministically parses natural English durations (seconds, minutes, hours, combined "1h30", "an hour", "half an hour").
 * Returns { matched: boolean, durationSec: number|null, label: string } or matched: false when no duration found.
 */
export function parseDurationToSeconds(text = '') {
  const clean = String(text || '')
    .toLowerCase()
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return { matched: false, durationSec: null };

  // Explicit Pomodoro opt-in only when user actually requests pomodoro
  if (/\bpomodoro\b/i.test(clean) && !/\d+\s*(s|m|h)/i.test(clean)) {
    return { matched: true, durationSec: 1500, source: 'explicit_pomodoro' };
  }

  // Special phrases first
  if (/\bhalf\s+(?:an\s+)?hour\b/i.test(clean)) {
    return { matched: true, durationSec: 1800, source: 'half_hour' };
  }
  if (/\bquarter\s+(?:of\s+an\s+)?hour\b/i.test(clean)) {
    return { matched: true, durationSec: 900, source: 'quarter_hour' };
  }

  // Combined compact form: 1h30 or 1h30m or 2h15m30s
  const compactCombined = /\b(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\s*(\d{1,2})\s*(?:m(?:in(?:ute)?s?)?)?(?:\s*(\d{1,2})\s*s(?:ec(?:ond)?s?)?)?\b/i.exec(
    clean
  );
  if (compactCombined && compactCombined[2] !== undefined) {
    const h = Number(compactCombined[1]) || 0;
    const m = Number(compactCombined[2]) || 0;
    const s = Number(compactCombined[3] || 0) || 0;
    const total = Math.round(h * 3600 + m * 60 + s);
    return {
      matched: total > 0,
      durationSec: Math.min(MAX_TIMER_DURATION_SEC, Math.max(MIN_TIMER_DURATION_SEC, total)),
      source: 'combined_hms',
    };
  }

  // Multi-unit natural phrases ("1 hour 20 minutes", "1 minute 30 seconds")
  let totalSec = 0;
  let anyMatched = false;

  const replaceWordNum = clean.replace(
    /\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty|ninety)\b/gi,
    (w) => String(WORD_NUMBERS[w.toLowerCase()] ?? w)
  );

  const unitRegex =
    /(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|hr|h)(?=\b|\s|$)/gi;
  let match;
  while ((match = unitRegex.exec(replaceWordNum)) !== null) {
    const num = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (!Number.isFinite(num) || num <= 0) continue;
    anyMatched = true;
    if (unit.startsWith('h')) {
      totalSec += num * 3600;
    } else if (unit.startsWith('m')) {
      totalSec += num * 60;
    } else if (unit.startsWith('s')) {
      totalSec += num;
    }
  }

  // Also catch standalone word "for an hour" where \b might match
  if (!anyMatched && /\b(?:for\s+)?(?:an|1)\s+hour\b/i.test(clean)) {
    anyMatched = true;
    totalSec = 3600;
  }

  if (!anyMatched || totalSec <= 0) {
    return { matched: false, durationSec: null };
  }

  const clamped = Math.min(
    MAX_TIMER_DURATION_SEC,
    Math.max(MIN_TIMER_DURATION_SEC, Math.round(totalSec))
  );
  return {
    matched: true,
    durationSec: clamped,
    source: 'parsed_units',
  };
}

/**
 * Typo-tolerant timer command parser.
 * Never silently substitutes 25m unless user explicitly asks for pomodoro.
 */
export function parseTimerCommand(userMessage = '') {
  const raw = String(userMessage || '').trim();
  if (!raw) return { isTimerCommand: false };
  const lower = raw.toLowerCase();
  const tokens = lower.split(/\s+/);

  if (/\b(pause|hold)\b.*\btimer\b/i.test(lower)) {
    return { isTimerCommand: true, action: 'pause_timer', args: { action: 'pause' } };
  }
  if (/\b(resume|unpause|continue)\b.*\btimer\b/i.test(lower)) {
    return { isTimerCommand: true, action: 'pause_timer', args: { action: 'resume' } };
  }
  if (/\b(stop|end|cancel|finish)\b.*\btimer\b/i.test(lower)) {
    return { isTimerCommand: true, action: 'stop_timer', args: {} };
  }
  if (/\b(check|status|how much.*left|remaining)\b.*\btimer\b/i.test(lower)) {
    return { isTimerCommand: true, action: 'get_timer', args: {} };
  }

  const hasTimerWord = tokens.some(isFuzzyTimerWord) || /\bpomodoro\b/i.test(lower);
  const hasStartVerb = tokens.some(isFuzzyStartVerb);
  const dur = parseDurationToSeconds(raw);

  // Require either (timer keyword + start/duration) OR explicit timer verb + duration + study/focus/rest cue
  const isStartIntent =
    (hasTimerWord && (hasStartVerb || dur.matched)) ||
    (hasStartVerb && dur.matched && /\b(study|learn|build|code|focus|rest|break|pomodoro)\b/i.test(lower));

  if (!isStartIntent) {
    return { isTimerCommand: false };
  }

  const mode = /\b(rest|break|walk|nap)\b/i.test(lower)
    ? 'rest'
    : /\b(build|code|project)\b/i.test(lower)
    ? 'building'
    : /\breview\b/i.test(lower)
    ? 'review'
    : 'learning';

  if (!dur.matched || !dur.durationSec) {
    return {
      isTimerCommand: true,
      action: 'start_timer',
      needsDurationClarification: true,
      mode,
      args: { mode },
    };
  }

  return {
    isTimerCommand: true,
    action: 'start_timer',
    needsDurationClarification: false,
    mode,
    durationSec: dur.durationSec,
    args: {
      mode,
      durationSec: dur.durationSec,
    },
  };
}

export function formatHumanDuration(totalSec = 60) {
  const sTotal = Math.max(1, Math.round(Number(totalSec) || 60));
  const hrs = Math.floor(sTotal / 3600);
  const remAfterH = sTotal % 3600;
  const mins = Math.floor(remAfterH / 60);
  const secs = remAfterH % 60;

  const parts = [];
  if (hrs > 0) parts.push(`${hrs} hour${hrs === 1 ? '' : 's'}`);
  if (mins > 0) parts.push(`${mins} minute${mins === 1 ? '' : 's'}`);
  if (secs > 0) parts.push(`${secs} second${secs === 1 ? '' : 's'}`);
  return parts.join(' ');
}

export function buildAuthoritativeTimerConfirmation(timer = {}, nowObj = null) {
  const targetSec = Math.max(1, Number(timer?.targetDurationSec || 60));
  const humanDur = formatHumanDuration(targetSec);

  const startedMs = timer?.startedAt
    ? new Date(timer.startedAt).getTime()
    : nowObj?.epochMs || Date.now();
  const endsAtDate = new Date(startedMs + targetSec * 1000);
  const tz = timer?.timezone || nowObj?.timezone || 'Africa/Lagos';

  let endsLocalStr = '';
  try {
    endsLocalStr = endsAtDate.toLocaleTimeString('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    endsLocalStr = endsAtDate.toISOString().slice(11, 19);
  }

  return `Timer started: **${humanDur}** (ends ${endsLocalStr}).`;
}

/**
 * Post-validates LLM coaching text alongside an authoritative timer result, stripping or
 * correcting any conflicting duration claim (e.g. LLM claiming "3 seconds" on a "1 minute" timer).
 */
export function reconcileTimerReplyText(llmText = '', timer = null, nowObj = null) {
  if (!timer || !timer.targetDurationSec) return String(llmText || '').trim();
  const authLine = buildAuthoritativeTimerConfirmation(timer, nowObj);
  const authHuman = formatHumanDuration(timer.targetDurationSec);

  let cleaned = String(llmText || '').trim();
  if (!cleaned) return authLine;

  // Replace any sentence in LLM output that tries to declare its own timer duration ("timer started for X...", "set a Y timer")
  cleaned = cleaned.replace(
    /(?:^|[.!?]\s+)(?:your\s+)?(?:timer|countdown|session)\s+(?:has\s+)?(?:been\s+)?(?:started|set|running|begun)\s*(?:for|:)?\s*[^.!?\n]*[.!?]?/gi,
    ' '
  );

  // Also check if remaining coaching text quotes any wrong explicit duration number+unit
  const unitRegex = /(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)/gi;
  cleaned = cleaned.replace(unitRegex, (full, numStr, unitStr) => {
    const val = Number(numStr);
    const u = unitStr.toLowerCase();
    const secApprox = u.startsWith('h') ? val * 3600 : u.startsWith('m') ? val * 60 : val;
    if (Math.abs(secApprox - timer.targetDurationSec) > 1) {
      return authHuman;
    }
    return full;
  });

  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  return cleaned ? `${authLine}\n\n${cleaned}` : authLine;
}
