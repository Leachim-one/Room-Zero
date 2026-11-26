import { TELEGRAM_COACHING_CONFIG, resolvePriorityWeight } from '../config/telegramCoaching.config.js';
import { addDaysToDateKey, computeEasterSunday, computeFirstSundayOfAdvent } from './calendarObservances.service.js';
import { formatNorthStarSummary } from './northStar.service.js';

export const ROSARY_MYSTERY_SETS = Object.freeze({
  Joyful: Object.freeze([
    '1. The Annunciation',
    '2. The Visitation',
    '3. The Nativity (Birth of Jesus)',
    '4. The Presentation in the Temple',
    '5. The Finding of Jesus in the Temple',
  ]),
  Luminous: Object.freeze([
    '1. The Baptism of Jesus in the Jordan',
    '2. The Wedding at Cana',
    '3. The Proclamation of the Kingdom of God',
    '4. The Transfiguration',
    '5. The Institution of the Eucharist',
  ]),
  Sorrowful: Object.freeze([
    '1. The Agony in the Garden',
    '2. The Scourging at the Pillar',
    '3. The Crowning with Thorns',
    '4. The Carrying of the Cross',
    '5. The Crucifixion and Death of Jesus',
  ]),
  Glorious: Object.freeze([
    '1. The Resurrection',
    '2. The Ascension',
    '3. The Descent of the Holy Spirit',
    '4. The Assumption of Mary',
    '5. The Coronation of Mary as Queen of Heaven and Earth',
  ]),
});

// 0=Sun -> Glorious, 1=Mon -> Joyful, 2=Tue -> Sorrowful, 3=Wed -> Glorious,
// 4=Thu -> Luminous, 5=Fri -> Sorrowful, 6=Sat -> Joyful
const WEEKDAY_ROSARY_MAP = Object.freeze({
  0: 'Glorious',
  1: 'Joyful',
  2: 'Sorrowful',
  3: 'Glorious',
  4: 'Luminous',
  5: 'Sorrowful',
  6: 'Joyful',
});

export function getRosaryForDate(localDate = '', { seasonalSundayOverride = false } = {}) {
  const dt = new Date(`${localDate}T12:00:00Z`);
  const dayIdx = Number.isNaN(dt.getUTCDay()) ? 0 : dt.getUTCDay();
  let setName = WEEKDAY_ROSARY_MAP[dayIdx] || 'Glorious';

  if (seasonalSundayOverride && dayIdx === 0 && /^\d{4}-\d{2}-\d{2}$/.test(localDate)) {
    const year = Number(localDate.slice(0, 4));
    const easter = computeEasterSunday(year).dateKey;
    const ashWed = addDaysToDateKey(easter, -46);
    const advent1 = computeFirstSundayOfAdvent(year);
    const prevDec25 = `${year}-12-25`;
    const jan6 = `${year}-01-06`;

    if (localDate >= ashWed && localDate < easter) {
      setName = 'Sorrowful';
    } else if (localDate >= advent1 || localDate <= jan6 || localDate >= prevDec25) {
      setName = 'Joyful';
    }
  }

  return {
    dayIndex: dayIdx,
    setName,
    mysteries: ROSARY_MYSTERY_SETS[setName] || ROSARY_MYSTERY_SETS.Glorious,
  };
}

/**
 * Picks a deterministic variant index not used within the last 14 days for the same message type.
 */
export function selectNonRepeatingVariant({
  type = 'MOTIVATION',
  variantCount = 8,
  recentVariantIndices = [],
  seedStr = '',
} = {}) {
  const count = Math.max(1, Number(variantCount) || 8);
  const recentSet = new Set(
    (Array.isArray(recentVariantIndices) ? recentVariantIndices : []).filter((n) => Number.isInteger(n))
  );
  const available = [];
  for (let i = 0; i < count; i += 1) {
    if (!recentSet.has(i)) available.push(i);
  }
  const pool = available.length > 0 ? available : Array.from({ length: count }, (_, i) => i);

  let hash = 0;
  const combo = `${type}:${seedStr}`;
  for (let i = 0; i < combo.length; i += 1) {
    hash = (hash * 31 + combo.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}

// Each message type has >= 8 distinct variants to avoid repetition within 14 days
export const MESSAGE_VARIANT_BANK = Object.freeze({
  MORNING_GREETING: [
    ({ name }) => `Good morning, ${name}. New day, clear plan — let's build brick by brick.`,
    ({ name }) => `Rise and shine, ${name}. Steady consistency beats intensity every week.`,
    ({ name }) => `Morning, ${name}. Protect your focus blocks early and move with purpose.`,
    ({ name }) => `Good morning, ${name}. One honest session at a time moves you closer to mastery.`,
    ({ name }) => `Fresh morning, ${name}. Strong discipline today starts with your very first block.`,
    ({ name }) => `Top of the morning, ${name}. Keep your commitments tight and finish calm tonight.`,
    ({ name }) => `Awake and ready, ${name}. Today is another deposit into your engineering & strength bank.`,
    ({ name }) => `Good morning, ${name}. Keep your head clear, honor the schedule, and enjoy the work.`,
  ],
  DAILY_TODO: [
    ({ summaryLine }) => `Today's priority checklist:\n${summaryLine}`,
    ({ summaryLine }) => `Your full battle plan for today:\n${summaryLine}`,
    ({ summaryLine }) => `Today's commitments across Room Zero:\n${summaryLine}`,
    ({ summaryLine }) => `What is on deck today:\n${summaryLine}`,
    ({ summaryLine }) => `Today's non-negotiables:\n${summaryLine}`,
    ({ summaryLine }) => `Clear execution list for today:\n${summaryLine}`,
    ({ summaryLine }) => `Locked-in agenda for today:\n${summaryLine}`,
    ({ summaryLine }) => `Morning flight plan:\n${summaryLine}`,
  ],
  TRAINING_TODAY: [
    ({ dayName, focusLabel, exercisesBlock }) => `Today is ${dayName} (${focusLabel}). Here is today's Body Forge session:\n\n${exercisesBlock}`,
    ({ dayName, focusLabel, exercisesBlock }) => `This is today's training (${dayName} — ${focusLabel}):\n\n${exercisesBlock}`,
    ({ dayName, focusLabel, exercisesBlock }) => `${dayName} session ready (${focusLabel}). Crisp form, clean lockouts:\n\n${exercisesBlock}`,
    ({ dayName, focusLabel, exercisesBlock }) => `Training block for ${dayName} (${focusLabel}):\n\n${exercisesBlock}`,
    ({ dayName, focusLabel, exercisesBlock }) => `Your ${dayName} Body Forge prescription (${focusLabel}):\n\n${exercisesBlock}`,
    ({ dayName, focusLabel, exercisesBlock }) => `Move well today, Champion (${dayName} · ${focusLabel}):\n\n${exercisesBlock}`,
    ({ dayName, focusLabel, exercisesBlock }) => `${dayName} work is queued up (${focusLabel}):\n\n${exercisesBlock}`,
    ({ dayName, focusLabel, exercisesBlock }) => `Time to build today's strength base (${dayName} — ${focusLabel}):\n\n${exercisesBlock}`,
  ],
  TRAINING_NUDGE_1: [
    ({ focusLabel }) => `Quick check-in: you were meant to train this morning (${focusLabel}). Have you knocked it out yet?`,
    ({ focusLabel }) => `Morning window check: your ${focusLabel} session is still waiting whenever you get 20–30 minutes.`,
    ({ focusLabel }) => `Friendly reminder — today's Body Forge plan (${focusLabel}) hasn't been logged yet.`,
    ({ focusLabel }) => `You planned to train this morning (${focusLabel}). A crisp focused session now clears your afternoon.`,
    ({ focusLabel }) => `Still unlogged today: ${focusLabel}. Even starting set #1 breaks inertia cleanly.`,
    ({ focusLabel }) => `Warm nudge: today's ${focusLabel} workout is queued in Body Forge.`,
    ({ focusLabel }) => `Morning training check (${focusLabel}) — remember full form and controlled rest timers.`,
    ({ focusLabel }) => `Have you hit your ${focusLabel} reps yet? Tap Done below once finished.`,
  ],
  TRAINING_NUDGE_2: [
    ({ focusLabel }) => `Afternoon check (${focusLabel}): no workout logged yet. Carve out 25 focused minutes before dinner.`,
    ({ focusLabel }) => `Firmer nudge on today's training (${focusLabel}): do not let the evening slip past unworked.`,
    ({ focusLabel }) => `Clock check: ${focusLabel} is still open today. Warm up slowly and get your quality sets in.`,
    ({ focusLabel }) => `Still time before nightfall to complete ${focusLabel} cleanly.`,
    ({ focusLabel }) => `Afternoon accountability: your ${focusLabel} session builds tomorrow's base. Step onto the floor.`,
    ({ focusLabel }) => `Checking back on Body Forge (${focusLabel}) — finish cleanly while daylight energy holds.`,
    ({ focusLabel }) => `Hold the line today: ${focusLabel} isn't logged yet. Start the first warm-up set.`,
    ({ focusLabel }) => `Firm push: get ${focusLabel} done before evening routines take over.`,
  ],
  TRAINING_NUDGE_3: [
    ({ name, focusLabel, northStarText }) =>
      `${name}, last call tonight for ${focusLabel}.\n\n` +
      `Anyone can train when they feel fresh — the standard your dad lived by (10×100 push-ups) was built on nights when it would have been easy to quit.\n\n` +
      `You don't need motivation first; start Set #1 right now and momentum will follow. Give yourself 15–20 honest minutes of strict, full-ROM reps (${northStarText}).\n` +
      `If you're genuinely unwell or injured, tap Skip to protect recovery — otherwise step on the floor and keep your word tonight.`,
    ({ name, focusLabel, northStarText }) =>
      `Final evening push, ${name} — ${focusLabel} is still waiting.\n\n` +
      `Every set you complete tonight when part of you wants to postpone is a brick laid toward your dad's 1,000-rep standard (${northStarText}). Discipline shows up strongest at night.\n\n` +
      `Drop down, hit one clean warm-up set, and own the next 20 minutes. Tap Done as soon as you finish (or Skip only if recovering from pain/illness).`,
    ({ name, focusLabel, northStarText }) =>
      `Night window check, ${name}: don't close today leaving ${focusLabel} untouched.\n\n` +
      `Remember why you started — nobody gets to ${northStarText} or true mastery by only training on convenient days. Even a sharp, scaled 15-minute block tonight keeps your streak and self-respect unbroken.\n\n` +
      `Clean form, locked arms at the top, controlled breathing. Knock out Set #1 now (or tap Skip if recovering).`,
    ({ name, focusLabel, northStarText }) =>
      `${name}, this is where separation happens. ${focusLabel} is your final physical commitment before wind-down.\n\n` +
      `Your dad's 10-round standard wasn't built on comfort — it was forged by showing up tired and finishing anyway. Build one clean deposit toward ${northStarText} right now.\n\n` +
      `One warm-up, one working set at a time. You've got 20 strong minutes in you — go earn tonight's sleep.`,
    ({ name, focusLabel, northStarText }) =>
      `Final training call, ${name} — ${focusLabel} before bedtime.\n\n` +
      `Future-you will either thank you tomorrow morning or wish you hadn't skipped tonight. Every honest rep builds capacity toward ${northStarText}.\n\n` +
      `Get off the chair, start Set #1 immediately, keep strict form, and log Done as soon as your final set lands.`,
    ({ name, focusLabel, northStarText }) =>
      `Before the day locks in, ${name}: ${focusLabel} is still open.\n\n` +
      `Strength isn't waiting for a burst of energy — it's deciding that your standards (${northStarText}) outrank tiredness. Even 15 focused, disciplined minutes tonight compounds over months.\n\n` +
      `Strict range of motion, never train through sharp pain, finish strong and tap Done.`,
    ({ name, focusLabel, northStarText }) =>
      `Final call before evening wind-down, ${name}: ${focusLabel} awaits!\n\n` +
      `Champions don't break promises to themselves when the clock gets late. The road to 1,000 push-ups in 19 minutes (${northStarText}) runs straight through nights exactly like tonight.\n\n` +
      `Clear 20 minutes right now, attack Set #1 with full focus, and close the day proud.`,
    ({ name, focusLabel, northStarText }) =>
      `${name}, closing call for ${focusLabel} — finish what you set out to do today.\n\n` +
      `Show up for the version of yourself you're building: steady mind, strong faith, conditioned body aiming for ${northStarText}.\n\n` +
      `Start Set #1 right now — quality reps only — and hit Done when you rack it (or Skip deliberately if recovering).`,
  ],
  DAILY_CHALLENGE: [
    ({ challengeTitle, targetText, milestoneNote }) => `${challengeTitle}\n\n${targetText}\n\n${milestoneNote}`,
    ({ challengeTitle, targetText, milestoneNote }) => `Daily North Star Push — ${challengeTitle}\n\n${targetText}\n\n${milestoneNote}`,
    ({ challengeTitle, targetText, milestoneNote }) => `3:00 PM Challenge: ${challengeTitle}\n\n${targetText}\n\n${milestoneNote}`,
    ({ challengeTitle, targetText, milestoneNote }) => `Gradual step toward Dad's standard:\n${challengeTitle}\n${targetText}\n\n${milestoneNote}`,
    ({ challengeTitle, targetText, milestoneNote }) => `Form first, patience always — ${challengeTitle}\n\n${targetText}\n\n${milestoneNote}`,
    ({ challengeTitle, targetText, milestoneNote }) => `Today's controlled challenge (${challengeTitle}):\n${targetText}\n\n${milestoneNote}`,
    ({ challengeTitle, targetText, milestoneNote }) => `Building speed & lockout brick by brick:\n${challengeTitle}\n${targetText}\n\n${milestoneNote}`,
    ({ challengeTitle, targetText, milestoneNote }) => `Keep the long game steady:\n${challengeTitle}\n${targetText}\n\n${milestoneNote}`,
  ],
  BENCHMARK_INVITE: [
    ({ northStarText }) => `Bi-weekly 60-second Max Push-Up Benchmark is ready on an Upper Body day!\n1) Warm up shoulders & wrists 5 mins.\n2) Run 1 crisp 60s max push-up test (full ROM, straight line).\n3) Log with /pb pushups <reps> 60.\n\nCurrent: ${northStarText}`,
    ({ northStarText }) => `Benchmark Day (60s Pace Test)! Warm up gently first, film or count strict reps only, and update your Pace score.\n\nCurrent: ${northStarText}`,
    ({ northStarText }) => `14-day North Star Check: Upper Body session + 1 honest 60-second push-up pace test after warm-up.\n\n${northStarText}`,
    ({ northStarText }) => `Time to measure Pace! Warm up thoroughly, give 60 clean seconds, and log /pb pushups <reps> 60.\n\n${northStarText}`,
    ({ northStarText }) => `Scheduled 14-day benchmark invite — test where your 60s push-up pace stands today.\n\n${northStarText}`,
    ({ northStarText }) => `Upper-body benchmark window open: warm up first, stop if form breaks, log honest reps.\n\n${northStarText}`,
    ({ northStarText }) => `Check your milestone progression today with a warm-up + 60s strict push-up test.\n\n${northStarText}`,
    ({ northStarText }) => `Steady measurement makes strength visible — ready for today's 60s Pace check?\n\n${northStarText}`,
  ],
  MILESTONE_CELEBRATION: [
    ({ milestoneLabel, northStarText }) => `MILESTONE UNLOCKED!\n${milestoneLabel}\n\n${northStarText}\nOne calm step closer to your dad's standard.`,
    ({ milestoneLabel, northStarText }) => `Outstanding milestone reached: ${milestoneLabel}!\n\n${northStarText}`,
    ({ milestoneLabel, northStarText }) => `Earned through steady patience: ${milestoneLabel}!\n\n${northStarText}`,
    ({ milestoneLabel, northStarText }) => `Checkpoint cleared — ${milestoneLabel}!\n\n${northStarText}`,
    ({ milestoneLabel, northStarText }) => `Progress logged in ink: ${milestoneLabel}!\n\n${northStarText}`,
    ({ milestoneLabel, northStarText }) => `Respect the craft — ${milestoneLabel}!\n\n${northStarText}`,
    ({ milestoneLabel, northStarText }) => `New marker hit: ${milestoneLabel}!\n\n${northStarText}`,
    ({ milestoneLabel, northStarText }) => `Building real capacity — ${milestoneLabel}!\n\n${northStarText}`,
  ],
  REST_DAY: [
    ({ dayName }) => `${dayName} is your Rest & Recovery day. Light mobility walk, good protein, extra water, and early sleep — never rush rest.`,
    ({ dayName }) => `Active Rest (${dayName}): muscles & tendons grow during recovery. Optional 10–15 min gentle stretching only.`,
    ({ dayName }) => `${dayName} Recovery Day: step back from heavy pushing today. Hydrate, eat well, protect tonight's sleep.`,
    ({ dayName }) => `Scheduled Rest Day (${dayName}). Zero workout catch-up pressure — recharge cleanly for tomorrow's work.`,
    ({ dayName }) => `Honor rest on ${dayName}: gentle neck/shoulder circles, sunlight walk, hydration & protein.`,
    ({ dayName }) => `Rest & Rebuild (${dayName}): consistency over months requires clean recovery days too.`,
    ({ dayName }) => `${dayName} is off training by design. Stretch lightly, fuel well, sleep deep.`,
    ({ dayName }) => `Easy ${dayName} recovery reminder: let your nervous system reset cleanly.`,
  ],
  CS_TRACK: [
    ({ stageTitle, slotNote }) => `CS Track check (${slotNote}): today's study block on "${stageTitle}" isn't logged yet. Run one honest 25–45m focus timer.`,
    ({ stageTitle, slotNote }) => `Daily Engineering deposit (${slotNote}): open "${stageTitle}", study slowly without rushing, and test your code.`,
    ({ stageTitle, slotNote }) => `CS Track reminder (${slotNote}): progress on "${stageTitle}" compounds quietly every day you show up.`,
    ({ stageTitle, slotNote }) => `Your daily CS commitment awaits (${slotNote}): open "${stageTitle}" and finish one concrete concept or script.`,
    ({ stageTitle, slotNote }) => `Keep the CS chain unbroken (${slotNote}) — "${stageTitle}" is ready when you sit down.`,
    ({ stageTitle, slotNote }) => `Gentle CS nudge (${slotNote}): 30 minutes of deep work on "${stageTitle}" > 3 hours of scrolling.`,
    ({ stageTitle, slotNote }) => `CS Focus Check (${slotNote}): step into "${stageTitle}" and log today's block.`,
    ({ stageTitle, slotNote }) => `Daily Craftsmanship (${slotNote}): advance "${stageTitle}" cleanly and tap Done once logged.`,
  ],
  LANGUAGES: [
    ({ slotNote }) => `Languages reminder (${slotNote}): open your Languages page for 10–15 minutes of Igbo tones, French dictation, or English SRS.`,
    ({ slotNote }) => `Daily Languages habit (${slotNote}): train your ear & memory on Languages right now — small daily reps beat cramming.`,
    ({ slotNote }) => `Quick Language block (${slotNote}): shadow 5 phrases or clear your due flashcards on the Languages page.`,
    ({ slotNote }) => `Languages check-in (${slotNote}): keep bilingual fluency alive with one crisp French/Igbo practice round.`,
    ({ slotNote }) => `Don't skip today's Languages session (${slotNote}) — 10 focused minutes moves pronunciation noticeably.`,
    ({ slotNote }) => `Languages cue (${slotNote}): speak aloud, drill your missed words, and log Done.`,
    ({ slotNote }) => `Polyglot pulse (${slotNote}): clear today's Languages goal cleanly on Room Zero.`,
    ({ slotNote }) => `Languages nudge (${slotNote}): one short shadowing + SRS block today keeps fluency sharp.`,
  ],
  CHESS_AT_RISK_1: [
    ({ P, requiredDays }) => `Chess for fun today! You're at ${P}/${requiredDays} days over the last 6 — play 1 enjoyable game today to stay on track.`,
    ({ P, requiredDays }) => `Light Chess reminder: ${P}/${requiredDays} distinct days so far. Hop on a relaxed Rapid or Blitz game and have fun!`,
    ({ P, requiredDays }) => `Chess board beckons (${P}/${requiredDays} in your rolling window): play one fun game today to lock in 5/7!`,
    ({ P, requiredDays }) => `Have fun with 1 game of Chess today — keeps your rolling ${requiredDays}-of-7 habit green (currently ${P}).`,
    ({ P, requiredDays }) => `Afternoon Chess break? Play 1 unhurried game to move from ${P} to ${P + 1}/${requiredDays} days.`,
    ({ P, requiredDays }) => `1 fun Chess game today keeps your 7-day habit effortless (${P} of ${requiredDays} logged before today).`,
    ({ P, requiredDays }) => `Quick board cue: enjoy one match today and your 5-day Chess streak stays healthy (${P}/${requiredDays} prior).`,
    ({ P, requiredDays }) => `Play a fun game on Chess Lab when you take a study break — ${P}/${requiredDays} in window so far.`,
  ],
  CHESS_AT_RISK_2: [
    ({ P, requiredDays }) => `Evening Chess nudge (Level 2): still ${P}/${requiredDays} in your trailing 7 days — 1 quick game keeps you compliant tonight.`,
    ({ P, requiredDays }) => `Chess reminder #2: play 1 fun match this evening to hit 5/7 before midnight (${P} done prior).`,
    ({ P, requiredDays }) => `Take a 10-minute breather over the chessboard — 1 game seals your ${requiredDays}-day window cleanly.`,
    ({ P, requiredDays }) => `Firm friendly check: ${P} Chess days in the prior 6 — one game tonight keeps your rolling habit intact.`,
    ({ P, requiredDays }) => `Still need today's Chess day (${P}/${requiredDays} prior). Play just 1 enjoyable game when you unwind.`,
    ({ P, requiredDays }) => `Evening board check: 1 fun match turns ${P} into 5/7 on your rolling Chess window.`,
    ({ P, requiredDays }) => `Chess AT RISK tonight (${P} prior days) — knock out one fun game and enjoy the tactics!`,
    ({ P, requiredDays }) => `One focused Rapid or 5|3 Blitz tonight locks in your 5/7 Chess window (${P}/${requiredDays}).`,
  ],
  CHESS_AT_RISK_3: [
    ({ P, requiredDays }) => `Last call for Chess tonight! Still at ${P}/${requiredDays} in the last 7 days — play 1 quick fun game or log /done chess before sleep.`,
    ({ P, requiredDays }) => `Final Chess window call (${P}/${requiredDays}): one short enjoyable game before 23:00 keeps 5/7 intact!`,
    ({ P, requiredDays }) => `Last call before bedtime: 1 quick Chess match protects your rolling 5-day goal (currently ${P}/${requiredDays}).`,
    ({ P, requiredDays }) => `Chess last call — 10 minutes on the board right now finishes 5/7 cleanly!`,
    ({ P, requiredDays }) => `Closing reminder: you are 1 game away from 5/${requiredDays} in your rolling Chess week (${P} prior).`,
    ({ P, requiredDays }) => `Final Chess check (${P}/${requiredDays}): hop in for one quick game and have fun before wind-down.`,
    ({ P, requiredDays }) => `Last chance before tonight's cut-off to lock 5/7 on Chess Lab (${P} prior days).`,
    ({ P, requiredDays }) => `Night Chess last call: one relaxed match closes out your 5-of-7 goal cleanly.`,
  ],
  CHESS_BEHIND_1: [
    ({ totalCount, requiredDays }) => `Chess recovery note: you are at ${totalCount}/${requiredDays} days in this rolling window. No stress — one fun game today starts bringing it right back.`,
    ({ totalCount, requiredDays }) => `Hey — your Chess window dipped to ${totalCount}/${requiredDays}. Just play 1 enjoyable game today to get back in rhythm.`,
    ({ totalCount, requiredDays }) => `Fresh roll on Chess (${totalCount}/${requiredDays} last 7 days): zero guilt — enjoy one match today and rebuild the rolling count.`,
    ({ totalCount, requiredDays }) => `One game gets you back on track! Chess sits at ${totalCount}/${requiredDays} right now — have fun with a quick board session.`,
    ({ totalCount, requiredDays }) => `Light Chess check: ${totalCount}/${requiredDays} days this week. Sit down for 1 match purely for the joy of tactics.`,
    ({ totalCount, requiredDays }) => `Rolling window is ${totalCount}/${requiredDays} on Chess. Play one relaxed game today and build momentum from here.`,
    ({ totalCount, requiredDays }) => `Chess recovery nudge: no guilt over missed days (${totalCount}/${requiredDays}). Enjoy one crisp game today.`,
    ({ totalCount, requiredDays }) => `Back on the board today? ${totalCount}/${requiredDays} in the last week — one fun game kicks the window upward.`,
  ],
  CHESS_BEHIND_2: [
    ({ totalCount, requiredDays }) => `Evening Chess check (${totalCount}/${requiredDays} last 7): 1 fun game tonight starts climbing back toward 5/7.`,
    ({ totalCount, requiredDays }) => `Second gentle nudge for Chess (${totalCount}/${requiredDays}): zero pressure — play one quick match to enjoy tonight.`,
    ({ totalCount, requiredDays }) => `Recovery reminder: one Chess game this evening moves your rolling window forward (${totalCount}/${requiredDays}).`,
    ({ totalCount, requiredDays }) => `Take 10 relaxed minutes on Chess Lab tonight — ${totalCount}/${requiredDays} currently, and every day counts forward.`,
    ({ totalCount, requiredDays }) => `Evening Chess check-in: one game gets your rolling 7-day habit moving up from ${totalCount}/${requiredDays}.`,
    ({ totalCount, requiredDays }) => `Chess for relaxation tonight: ${totalCount}/${requiredDays} in your window, one fun game puts a win in today's column.`,
    ({ totalCount, requiredDays }) => `No rush, no guilt — play one quick game on Chess Lab before tonight's wind-down (${totalCount}/${requiredDays}).`,
    ({ totalCount, requiredDays }) => `Final Chess nudge today (${totalCount}/${requiredDays}): enjoy one match and build tomorrow's 7-day window.`,
  ],
  CALENDAR_SOON: [
    ({ eventTitle, eventDate, eventTime, leadText }) => `Upcoming Event (${leadText}): "${eventTitle}" on ${eventDate} at ${eventTime}.`,
    ({ eventTitle, eventDate, eventTime, leadText }) => `Heads up (${leadText}): "${eventTitle}" starts at ${eventTime} (${eventDate}).`,
    ({ eventTitle, eventDate, eventTime, leadText }) => `Calendar Alert (${leadText}): "${eventTitle}" — ${eventDate} ${eventTime}.`,
    ({ eventTitle, eventDate, eventTime, leadText }) => `Schedule Reminder (${leadText}): get ready for "${eventTitle}" (${eventTime}, ${eventDate}).`,
    ({ eventTitle, eventDate, eventTime, leadText }) => `Approaching on your Calendar (${leadText}): "${eventTitle}" at ${eventTime}.`,
    ({ eventTitle, eventDate, eventTime, leadText }) => `Time check (${leadText}): "${eventTitle}" is coming up at ${eventTime} on ${eventDate}.`,
    ({ eventTitle, eventDate, eventTime, leadText }) => `Calendar Notice (${leadText}): "${eventTitle}" scheduled for ${eventDate} (${eventTime}).`,
    ({ eventTitle, eventDate, eventTime, leadText }) => `Stay ahead (${leadText}): "${eventTitle}" begins at ${eventTime}.`,
  ],
  CATHOLIC_EVENT: [
    ({ feastTitle, feastDate, feastNote }) => `Catholic Feast Tomorrow (${feastDate}): ${feastTitle}.\n${feastNote}`,
    ({ feastTitle, feastDate, feastNote }) => `Liturgical Notice (1 day ahead — ${feastDate}): ${feastTitle}.\n${feastNote}`,
    ({ feastTitle, feastDate, feastNote }) => `Tomorrow on the Catholic Calendar (${feastDate}): ${feastTitle}.\n${feastNote}`,
    ({ feastTitle, feastDate, feastNote }) => `Prepare for tomorrow's observance (${feastDate}): ${feastTitle}.\n${feastNote}`,
    ({ feastTitle, feastDate, feastNote }) => `Church Calendar Tomorrow (${feastDate}): ${feastTitle}.\n${feastNote}`,
    ({ feastTitle, feastDate, feastNote }) => `Feast Day Notice (${feastDate}): ${feastTitle}.\n${feastNote}`,
    ({ feastTitle, feastDate, feastNote }) => `Grace ahead tomorrow (${feastDate}): ${feastTitle}.\n${feastNote}`,
    ({ feastTitle, feastDate, feastNote }) => `Catholic Observance Reminder for ${feastDate}: ${feastTitle}.\n${feastNote}`,
  ],
  BIRTHDAY: [
    ({ personTitle, targetDate, whenLabel }) => `Birthday ${whenLabel} (${targetDate}): ${personTitle}! Prepare a warm message or call.`,
    ({ personTitle, targetDate, whenLabel }) => `Celebrate ${whenLabel} (${targetDate}): ${personTitle}. Reach out personally!`,
    ({ personTitle, targetDate, whenLabel }) => `Birthday Reminder (${whenLabel} · ${targetDate}): ${personTitle}. Do not miss wishing them well.`,
    ({ personTitle, targetDate, whenLabel }) => `Personal Calendar (${whenLabel} — ${targetDate}): ${personTitle}!`,
    ({ personTitle, targetDate, whenLabel }) => `Save a thought & call ${whenLabel} (${targetDate}): ${personTitle}.`,
    ({ personTitle, targetDate, whenLabel }) => `Birthday ahead (${whenLabel} on ${targetDate}): ${personTitle}.`,
    ({ personTitle, targetDate, whenLabel }) => `Special date ${whenLabel} (${targetDate}): ${personTitle}!`,
    ({ personTitle, targetDate, whenLabel }) => `Quick heads-up for ${whenLabel} (${targetDate}): ${personTitle}.`,
  ],
  BEDTIME_REMINDER: [
    ({ name }) => `Wind-down cue, ${name}: bedtime is coming up soon. Close heavy tabs, brush up, and ease away from bright screens.`,
    ({ name }) => `Nearly sleep time, ${name}. Tomorrow's focus & push-up speed are built tonight during deep rest.`,
    ({ name }) => `21:45 check, ${name}: start winding down for bed soon so you hit 7+ uninterrupted hours cleanly.`,
    ({ name }) => `Screen-off warning, ${name}: wrap up loose notes now and get ready for bed soon.`,
    ({ name }) => `Evening wind-down, ${name}: prepare your space for sleep, prep clothes for morning, and let the brain cool down.`,
    ({ name }) => `Go to bed soon, ${name}. Strength and clarity both recover overnight.`,
    ({ name }) => `Slow down cleanly, ${name}: dim lights soon and transition toward sleep before late scrolling steals tomorrow.`,
    ({ name }) => `Sleep shield active soon, ${name} — put the day down gently and get ready for bed.`,
  ],
  GOODNIGHT: [
    ({ name, winsSummary }) => `Goodnight, ${name}. ${winsSummary}\nStep away from screens, rest easy, and wake up sharp tomorrow.`,
    ({ name, winsSummary }) => `Rest well tonight, ${name}. ${winsSummary}\nTomorrow is waiting with fresh energy.`,
    ({ name, winsSummary }) => `Goodnight, ${name}! ${winsSummary}\nSleep deep — you earned your rest today.`,
    ({ name, winsSummary }) => `Shutting down the desk cleanly, ${name}. ${winsSummary}\nPeaceful sleep tonight.`,
    ({ name, winsSummary }) => `Lights dimming soon, ${name}. ${winsSummary}\nProtect 7+ hours of sleep and let your body rebuild.`,
    ({ name, winsSummary }) => `Goodnight, ${name}. ${winsSummary}\nLeave tomorrow's worries for tomorrow morning.`,
    ({ name, winsSummary }) => `Closing the day with gratitude, ${name}. ${winsSummary}\nRest soundly.`,
    ({ name, winsSummary }) => `Have a peaceful night, ${name}. ${winsSummary}\nPrayer cue follows in a moment.`,
  ],
  PRAYER_ROSARY: [
    ({ setName, mysteriesBlock }) => `Evening Prayer Time. Offer tonight cleanly in gratitude & peace.\n\nToday's Rosary — The ${setName} Mysteries:\n${mysteriesBlock}`,
    ({ setName, mysteriesBlock }) => `Quiet time for night prayer before sleep.\n\nIf praying the Rosary tonight — ${setName} Mysteries:\n${mysteriesBlock}`,
    ({ setName, mysteriesBlock }) => `Be still and pray tonight.\n\nRosary Guide (${setName} Mysteries):\n${mysteriesBlock}`,
    ({ setName, mysteriesBlock }) => `Night prayer & thanksgiving before rest.\n\nToday's Rosary (${setName} Mysteries):\n${mysteriesBlock}`,
    ({ setName, mysteriesBlock }) => `Close the night with prayer.\n\nThe Five ${setName} Mysteries of the Rosary:\n${mysteriesBlock}`,
    ({ setName, mysteriesBlock }) => `Pause before sleep for evening prayer.\n\n${setName} Mysteries:\n${mysteriesBlock}`,
    ({ setName, mysteriesBlock }) => `Settle your heart in prayer tonight.\n\nRosary (${setName} Mysteries):\n${mysteriesBlock}`,
    ({ setName, mysteriesBlock }) => `Prayer reminder after goodnight:\n\nToday's ${setName} Mysteries:\n${mysteriesBlock}`,
  ],
  MOTIVATION: [
    ({ northStarText }) => `Remember why you train patiently: becoming as strong and disciplined as your dad takes years of honest, unglamorous days. Stay steady — ${northStarText}.`,
    ({ northStarText }) => `Your dad's standard (10 rounds x 100 push-ups) was forged through steady repetition, never rushing. Keep earning each clean rep (${northStarText}).`,
    ({ northStarText }) => `Strength like your dad's isn't built in one hero workout — it's built every quiet morning you honor the plan (${northStarText}).`,
    ({ northStarText }) => `Brick by brick in code, languages, and calisthenics: patience builds power nobody can take from you (${northStarText}).`,
    ({ northStarText }) => `Stay gentle with your joints and fierce with your consistency. Every disciplined week compounds toward dad's standard (${northStarText}).`,
    ({ northStarText }) => `When motivation dips, let schedule carry you cleanly. Small honest work today honors the man you are becoming (${northStarText}).`,
    ({ northStarText }) => `Strong mind, calm faith, conditioned body — steady steps toward your dad's standard (${northStarText}).`,
    ({ northStarText }) => `No hype needed: just show up for the next clean set and the next focused block (${northStarText}).`,
  ],
  WEEKLY_SUMMARY: [
    ({ weekSummary }) => `Sunday Weekly Reflection & Scoreboard:\n\n${weekSummary}\nProtect Sunday sleep cleanly for Monday morning.`,
    ({ weekSummary }) => `Week in Review:\n\n${weekSummary}\nReset calmly tonight.`,
    ({ weekSummary }) => `End-of-Week Check-In:\n\n${weekSummary}\nCarry momentum gently into next week.`,
    ({ weekSummary }) => `Sunday Evening Wrap-Up:\n\n${weekSummary}\nRest well for Monday Upper Body & JavaScript focus.`,
    ({ weekSummary }) => `Your Weekly Ledger:\n\n${weekSummary}`,
    ({ weekSummary }) => `7-Day Trajectory Summary:\n\n${weekSummary}`,
    ({ weekSummary }) => `Sunday Progress Snapshot:\n\n${weekSummary}`,
    ({ weekSummary }) => `Weekly Discipline & Strength Audit:\n\n${weekSummary}`,
  ],
});

function pickVariant(type, recentVariantIndices = [], seedStr = '') {
  const list = MESSAGE_VARIANT_BANK[type] || MESSAGE_VARIANT_BANK.MOTIVATION;
  const variantIndex = selectNonRepeatingVariant({
    type,
    variantCount: list.length,
    recentVariantIndices,
    seedStr,
  });
  return { template: list[variantIndex], variantIndex };
}

export function renderCoachingMessage({
  type,
  context = {},
  recentVariantIndices = [],
  isLateCatchUp = false,
  testIndex = null,
  testTotal = null,
} = {}) {
  const localDate = context.localDate || '2026-11-26';
  const name = context.name || TELEGRAM_COACHING_CONFIG.USER_NAME || 'Michael';
  const northStarText = context.northStarText || formatNorthStarSummary(context.northStarState || {});

  let source = 'encouragement';
  let deepLinkPath = '/dashboard';
  let title = type;
  let body = '';
  let priorityGroup = 'motivation';
  let replyMarkup = null;
  let variantIndex = 0;

  const testPrefix =
    Number.isInteger(testIndex) && Number.isInteger(testTotal)
      ? `[TEST ${testIndex}/${testTotal} • ${type}]\n\n`
      : '';
  const lateTag = isLateCatchUp ? ' (late)' : '';

  if (type === 'MORNING_GREETING' || type === 'DAILY_TODO') {
    source = 'encouragement';
    priorityGroup = 'training';
    deepLinkPath = '/dashboard';
    title = `Good Morning & Daily Plan${lateTag}`;

    const gPick = pickVariant('MORNING_GREETING', recentVariantIndices, `${localDate}:greet`);
    const tPick = pickVariant('DAILY_TODO', recentVariantIndices, `${localDate}:todo`);
    const mPick = pickVariant('MOTIVATION', context.motivationRecentVariants || [], `${localDate}:morn`);
    variantIndex = gPick.variantIndex;

    const todoLines = [];
    if (context.todayTrainingLine) todoLines.push(`• Training: ${context.todayTrainingLine}`);
    if (context.csLine) todoLines.push(`• CS Track: ${context.csLine}`);
    if (context.languagesLine) todoLines.push(`• Languages: ${context.languagesLine}`);
    if (context.chessWindow?.showInMorningTodo && context.chessWindow?.morningLine) {
      todoLines.push(`• ${context.chessWindow.morningLine}`);
    }
    if (Array.isArray(context.todayEvents) && context.todayEvents.length > 0) {
      todoLines.push(`• Calendar: ${context.todayEvents.map((e) => `${e.time || 'All day'} ${e.title}`).join('; ')}`);
    }
    if (Array.isArray(context.todayBirthdays) && context.todayBirthdays.length > 0) {
      todoLines.push(`• Birthdays Today: ${context.todayBirthdays.map((b) => b.title).join('; ')}`);
    }
    if (Array.isArray(context.todayCatholic) && context.todayCatholic.length > 0) {
      todoLines.push(`• Catholic Feast: ${context.todayCatholic.map((c) => c.title).join('; ')}`);
    }
    todoLines.push(`• ${northStarText}`);

    const summaryLine = todoLines.join('\n');
    const greetingText = gPick.template({ name });
    const todoText = tPick.template({ summaryLine });
    const motLine = mPick.template({ northStarText });

    body = type === 'DAILY_TODO' ? todoText : `${greetingText}\n\n${todoText}\n\n${motLine}`;
    replyMarkup = {
      inline_keyboard: [[{ text: '📋 /today', callback_data: 'cmd:today' }, { text: '📊 /status', callback_data: 'cmd:status' }]],
    };
  } else if (type === 'TRAINING_TODAY') {
    source = 'body_forge';
    priorityGroup = 'training';
    deepLinkPath = '/bodyweight/workout';
    title = `Today's Training (${context.dayName || 'Today'} · ${context.focusLabel || 'Upper'})${lateTag}`;
    const pick = pickVariant('TRAINING_TODAY', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({
      dayName: context.dayName || 'Today',
      focusLabel: context.focusLabel || 'Body Forge',
      exercisesBlock: context.exercisesBlock || 'Open Body Forge Workout Chamber for your guided sets.',
    });
    replyMarkup = {
      inline_keyboard: [
        [
          { text: '✅ Done workout', callback_data: 'coach:done:workout' },
          { text: '⏰ Snooze 1h', callback_data: 'coach:snooze:workout:60' },
          { text: '⏭️ Skip', callback_data: `coach:skip:training_${localDate}` },
        ],
      ],
    };
  } else if (type === 'REST_DAY') {
    source = 'body_forge';
    priorityGroup = 'training';
    deepLinkPath = '/bodyweight/weekly';
    title = `Active Rest Day (${context.dayName || 'Sunday'})${lateTag}`;
    const pick = pickVariant('REST_DAY', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({ dayName: context.dayName || 'Today' });
  } else if (['TRAINING_NUDGE_1', 'TRAINING_NUDGE_2', 'TRAINING_NUDGE_3'].includes(type)) {
    source = 'body_forge';
    priorityGroup = 'training';
    deepLinkPath = '/bodyweight/workout';
    const lvl = type.slice(-1);
    title = `Workout Reminder (${lvl}/3)${lateTag}`;
    const pick = pickVariant(type, recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({
      name,
      focusLabel: context.focusLabel || "Today's Body Forge plan",
      northStarText,
    });
    replyMarkup = {
      inline_keyboard: [
        [
          { text: '✅ Done', callback_data: 'coach:done:workout' },
          { text: '⏰ Snooze 1h', callback_data: 'coach:snooze:workout:60' },
          { text: '⏭️ Skip', callback_data: `coach:skip:${type}_${localDate}` },
        ],
      ],
    };
  } else if (type === 'DAILY_CHALLENGE') {
    source = 'north_star';
    priorityGroup = 'training';
    deepLinkPath = '/bodyweight/workout';
    title = `Daily North Star Challenge${lateTag}`;
    const pick = pickVariant('DAILY_CHALLENGE', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({
      challengeTitle: context.challengeTitle || 'Clean Push-Up Form & Pace',
      targetText: context.targetText || 'Complete your progressive Body Forge sets cleanly with full arm extension.',
      milestoneNote: northStarText,
    });
  } else if (type === 'BENCHMARK_INVITE') {
    source = 'north_star';
    priorityGroup = 'training';
    deepLinkPath = '/bodyweight/workout';
    title = `60s Push-Up Benchmark Invite${lateTag}`;
    const pick = pickVariant('BENCHMARK_INVITE', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({ northStarText });
    replyMarkup = {
      inline_keyboard: [
        [
          { text: '✅ Ready', callback_data: 'coach:benchmark:ready' },
          { text: '⏸️ Not today', callback_data: 'coach:benchmark:not_today' },
        ],
      ],
    };
  } else if (type === 'MILESTONE_CELEBRATION') {
    source = 'north_star';
    priorityGroup = 'training';
    deepLinkPath = '/bodyweight/weekly';
    title = `NORTH_STAR Milestone Reached!${lateTag}`;
    const pick = pickVariant('MILESTONE_CELEBRATION', recentVariantIndices, `${localDate}:${context.milestoneKey || ''}`);
    variantIndex = pick.variantIndex;
    body = pick.template({
      milestoneLabel: context.milestoneLabel || 'New push-up milestone reached!',
      northStarText,
    });
  } else if (type === 'CS_TRACK' || type === 'CS_TRACK_2') {
    source = 'cs_track';
    priorityGroup = 'cs';
    deepLinkPath = '/cs';
    title = `Daily CS Track Check${lateTag}`;
    const pick = pickVariant('CS_TRACK', recentVariantIndices, `${localDate}:${type}`);
    variantIndex = pick.variantIndex;
    body = pick.template({
      stageTitle: context.stageTitle || 'JavaScript Basics I',
      slotNote: type === 'CS_TRACK_2' ? 'Evening check' : 'Midday focus',
    });
    replyMarkup = {
      inline_keyboard: [
        [
          { text: '✅ Done', callback_data: 'coach:done:cs' },
          { text: '⏰ Snooze 1h', callback_data: 'coach:snooze:cs:60' },
          { text: '⏭️ Skip', callback_data: `coach:skip:${type}_${localDate}` },
        ],
      ],
    };
  } else if (type === 'LANGUAGES' || type === 'LANGUAGES_2') {
    source = 'languages';
    priorityGroup = 'languages';
    deepLinkPath = '/languages';
    title = `Daily Languages Practice${lateTag}`;
    const pick = pickVariant('LANGUAGES', recentVariantIndices, `${localDate}:${type}`);
    variantIndex = pick.variantIndex;
    body = pick.template({ slotNote: type === 'LANGUAGES_2' ? 'Evening check' : 'Afternoon block' });
    replyMarkup = {
      inline_keyboard: [
        [
          { text: '✅ Done', callback_data: 'coach:done:lang' },
          { text: '⏰ Snooze 1h', callback_data: 'coach:snooze:lang:60' },
          { text: '⏭️ Skip', callback_data: `coach:skip:${type}_${localDate}` },
        ],
      ],
    };
  } else if (type.startsWith('CHESS_')) {
    source = 'chess_lab';
    priorityGroup = 'chess';
    deepLinkPath = '/chess';
    const normalizedType = MESSAGE_VARIANT_BANK[type] ? type : 'CHESS_AT_RISK_1';
    title = `${normalizedType.includes('BEHIND') ? 'Chess Window Check' : 'Chess For Fun'}${lateTag}`;
    const pick = pickVariant(normalizedType, recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({
      P: context.chessWindow?.P ?? 4,
      totalCount: context.chessWindow?.totalCount ?? 3,
      requiredDays: context.chessWindow?.requiredDays ?? 5,
    });
    replyMarkup = {
      inline_keyboard: [
        [
          { text: '✅ Done', callback_data: 'coach:done:chess' },
          { text: '⏰ Snooze 1h', callback_data: 'coach:snooze:chess:60' },
          { text: '⏭️ Skip', callback_data: `coach:skip:${type}_${localDate}` },
        ],
      ],
    };
  } else if (type === 'CALENDAR_SOON') {
    source = 'calendar';
    priorityGroup = 'events';
    deepLinkPath = '/calendar';
    title = `Calendar Event Approaching${lateTag}`;
    const pick = pickVariant('CALENDAR_SOON', recentVariantIndices, `${localDate}:${context.eventTitle || ''}`);
    variantIndex = pick.variantIndex;
    body = pick.template({
      eventTitle: context.eventTitle || 'Scheduled event',
      eventDate: context.eventDate || localDate,
      eventTime: context.eventTime || '09:00',
      leadText: context.leadText || 'Soon',
    });
  } else if (type === 'CATHOLIC_EVENT') {
    source = 'calendar';
    priorityGroup = 'events';
    deepLinkPath = '/calendar';
    title = `Catholic Observance Tomorrow${lateTag}`;
    const pick = pickVariant('CATHOLIC_EVENT', recentVariantIndices, `${localDate}:${context.feastTitle || ''}`);
    variantIndex = pick.variantIndex;
    body = pick.template({
      feastTitle: context.feastTitle || 'Liturgical Feast',
      feastDate: context.feastDate || localDate,
      feastNote: context.feastNote || 'Catholic observance tomorrow.',
    });
  } else if (type === 'BIRTHDAY') {
    source = 'calendar';
    priorityGroup = 'birthdays';
    deepLinkPath = '/calendar';
    title = `Birthday Reminder${lateTag}`;
    const pick = pickVariant('BIRTHDAY', recentVariantIndices, `${localDate}:${context.personTitle || ''}`);
    variantIndex = pick.variantIndex;
    body = pick.template({
      personTitle: context.personTitle || 'Friend',
      targetDate: context.targetDate || localDate,
      whenLabel: context.whenLabel || 'tomorrow',
    });
  } else if (type === 'BEDTIME_REMINDER') {
    source = 'prayer';
    priorityGroup = 'prayer';
    deepLinkPath = '/settings';
    title = `Bedtime Reminder${lateTag}`;
    const pick = pickVariant('BEDTIME_REMINDER', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({ name });
  } else if (type === 'GOODNIGHT') {
    source = 'prayer';
    priorityGroup = 'prayer';
    deepLinkPath = '/dashboard';
    title = `Goodnight Recap${lateTag}`;
    const pick = pickVariant('GOODNIGHT', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({
      name,
      winsSummary: context.winsSummary || 'Today is in the books.',
    });
  } else if (type === 'PRAYER_ROSARY') {
    source = 'prayer';
    priorityGroup = 'prayer';
    deepLinkPath = '/calendar';
    const rosary = context.rosary || getRosaryForDate(localDate, { seasonalSundayOverride: TELEGRAM_COACHING_CONFIG.ROSARY.seasonalSundayOverride });
    title = `Evening Prayer & Rosary (${rosary.setName})${lateTag}`;
    const pick = pickVariant('PRAYER_ROSARY', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({
      setName: rosary.setName,
      mysteriesBlock: rosary.mysteries.join('\n'),
    });
  } else if (type === 'WEEKLY_SUMMARY') {
    source = 'encouragement';
    priorityGroup = 'motivation';
    deepLinkPath = '/dashboard';
    title = `Sunday Weekly Summary${lateTag}`;
    const pick = pickVariant('WEEKLY_SUMMARY', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({
      weekSummary: context.weekSummary || `${northStarText}`,
    });
  } else {
    source = 'encouragement';
    priorityGroup = 'motivation';
    deepLinkPath = '/bodyweight/weekly';
    title = `Daily Motivation${lateTag}`;
    const pick = pickVariant('MOTIVATION', recentVariantIndices, localDate);
    variantIndex = pick.variantIndex;
    body = pick.template({ northStarText });
  }

  return {
    type,
    source,
    title,
    text: `${testPrefix}${body}`,
    deepLinkPath,
    replyMarkup,
    variantIndex,
    priority: resolvePriorityWeight(priorityGroup, type),
  };
}
