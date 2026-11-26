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
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess for fun today!\n` +
      `• Goal: play on at least ${requiredDays} distinct days in every rolling ${windowDays}-day period.\n` +
      `• Progress: you played on ${P} of your last 6 days (${P}/${requiredDays} required active days, today not logged yet).\n` +
      `• Play 1 enjoyable game today to reach ${requiredDays}/${requiredDays} required active days cleanly!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Light Chess check-in:\n` +
      `• Current rolling count: ${P} of ${requiredDays} required active days played across the past 6 days.\n` +
      `• Today isn't logged yet — hop on 1 relaxed Rapid or Blitz game today to hit ${requiredDays} active days out of the last ${windowDays}!` +
      (windowLine ? `\n• Rolling 7-day board log: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess board beckons!\n` +
      `• Standing: you've played on ${P} of the ${requiredDays} required days in your current ${windowDays}-day rolling window (1 game counts a whole day).\n` +
      `• Play 1 fun game today to lock in ${requiredDays} active Chess days across the last ${windowDays} days!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Have fun with 1 Chess game today:\n` +
      `• Habit rule: at least ${requiredDays} distinct active Chess days in any rolling ${windowDays}-day window.\n` +
      `• You're at ${P} active days in the prior 6 days — 1 enjoyable game today completes day #${requiredDays} (${P + 1}/${requiredDays} required active days).` +
      (windowLine ? `\n• 7-day strip: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Afternoon Chess break?\n` +
      `• Rolling ${windowDays}-day status: ${P} active days completed in the prior 6 days (${requiredDays} active days required).\n` +
      `• Play 1 unhurried game today to move from ${P} to ${P + 1} active days in this rolling week.` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `1 fun Chess game today keeps your rolling ${windowDays}-day habit green!\n` +
      `• Logged so far: ${P} distinct days out of ${requiredDays} required before today.\n` +
      `• A single relaxed match today gets you to ${requiredDays} active days in the trailing ${windowDays} days.` +
      (windowLine ? `\n• Window tracker: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Quick board cue:\n` +
      `• You have ${P} active Chess days logged over the previous 6 days (target: ${requiredDays} distinct days per ${windowDays}-day window).\n` +
      `• Enjoy 1 match today to reach ${requiredDays}/${requiredDays} active days!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Play a fun game on Chess Lab during your study break:\n` +
      `• Progress: ${P} of ${requiredDays} required Chess days completed across the last 6 days.\n` +
      `• Playing 1 game today marks today active and locks in your ${requiredDays}-out-of-${windowDays} days goal!` +
      (windowLine ? `\n• Rolling window: ${windowLine}` : ''),
  ],
  CHESS_AT_RISK_2: [
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Evening Chess nudge (2/3):\n` +
      `• Rolling ${windowDays}-day standing: ${P} active days logged in the prior 6 days (target: ${requiredDays} distinct active days).\n` +
      `• Play 1 quick game tonight to hit ${requiredDays} active days in the last ${windowDays} days!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess reminder (2/3):\n` +
      `• You've played on ${P} of the ${requiredDays} required days over the last 6 days; today isn't logged yet.\n` +
      `• One enjoyable game tonight locks in ${requiredDays}/${requiredDays} active days in your ${windowDays}-day window!` +
      (windowLine ? `\n• Rolling 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Take a 10-minute breather over the chessboard:\n` +
      `• Current window: ${P} active days completed out of ${requiredDays} needed across ${windowDays} days.\n` +
      `• Play 1 fun match to seal all ${requiredDays} required days tonight.` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Firm friendly check (2/3):\n` +
      `• ${P} active Chess days recorded in the prior 6 days (goal: ${requiredDays} distinct days per rolling ${windowDays} days).\n` +
      `• Just 1 game tonight keeps your habit compliant!` +
      (windowLine ? `\n• 7-day strip: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Still need today's Chess day:\n` +
      `• Rolling ${windowDays}-day window shows ${P} of ${requiredDays} active days done prior to today.\n` +
      `• Play 1 enjoyable game when you unwind to reach ${requiredDays} active days.` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Evening board check:\n` +
      `• Currently at ${P} distinct active days in the past 6 days (${requiredDays} needed in any ${windowDays}-day window).\n` +
      `• 1 fun match tonight turns ${P} into ${requiredDays}/${requiredDays} active days!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess AT RISK tonight:\n` +
      `• Logged: ${P} active days in the prior 6 days (goal: ${requiredDays} active days in trailing ${windowDays} days).\n` +
      `• Knock out 1 fun game and enjoy the tactics!` +
      (windowLine ? `\n• Rolling 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `One focused Rapid or 5|3 Blitz tonight:\n` +
      `• Your rolling ${windowDays}-day tracker stands at ${P}/${requiredDays} required active days before today.\n` +
      `• 1 game tonight completes day #${requiredDays} cleanly!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
  ],
  CHESS_AT_RISK_3: [
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Last call for Chess tonight!\n` +
      `• Rolling ${windowDays}-day habit: you played on ${P} of the prior 6 days (${requiredDays} distinct active days required per ${windowDays}-day window).\n` +
      `• Play 1 quick fun game (or tap Done if already played elsewhere) before bedtime to reach ${requiredDays}/${requiredDays} active days!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Final Chess window call (AT RISK — 1 day left today):\n` +
      `• You're at ${P} active days out of ${requiredDays} needed in your rolling ${windowDays}-day period.\n` +
      `• One enjoyable game before 23:00 completes all ${requiredDays} required days!` +
      (windowLine ? `\n• Rolling 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Last call before bedtime wind-down:\n` +
      `• Chess 7-day rolling count: ${P}/${requiredDays} required active days completed in the last 6 days.\n` +
      `• 1 quick match tonight keeps your ${requiredDays}-active-days-in-${windowDays} habit unbroken!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess last call:\n` +
      `• ${P} active days logged in the prior 6 days — you are 1 fun game away from ${requiredDays}/${requiredDays} active days across this rolling ${windowDays}-day window.\n` +
      `• 10 relaxed minutes on the board right now finishes it cleanly!` +
      (windowLine ? `\n• 7-day tracker: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Closing Chess reminder:\n` +
      `• Rolling standing: ${P} of ${requiredDays} required active days played over the past 6 days.\n` +
      `• Play 1 quick game tonight to lock in ${requiredDays} active days out of ${windowDays}!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Final Chess check:\n` +
      `• You've logged ${P} active Chess days across the last 6 days (goal: ${requiredDays} distinct days in every ${windowDays}-day window).\n` +
      `• Hop in for 1 short enjoyable match before wind-down!` +
      (windowLine ? `\n• Rolling 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Last chance before tonight's cut-off on Chess Lab:\n` +
      `• Current rolling count: ${P} distinct days played prior to today (${requiredDays} active days required in ${windowDays} days).\n` +
      `• One relaxed game puts you at ${requiredDays}/${requiredDays} active days!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ P, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Night Chess last call:\n` +
      `• Progress: ${P}/${requiredDays} active days completed across your previous 6 days.\n` +
      `• Play 1 relaxed match before sleep to seal your ${requiredDays}-of-${windowDays} distinct days goal!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
  ],
  CHESS_BEHIND_1: [
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess recovery note:\n` +
      `• Rolling ${windowDays}-day standing: ${totalCount} of ${requiredDays} required active days completed in the last ${windowDays} days (1 game counts a whole day).\n` +
      `• No stress — play 1 enjoyable game today to lift your count to ${totalCount + 1}/${requiredDays} active days!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Hey — quick Chess window check:\n` +
      `• You've played on ${totalCount} distinct days in the last ${windowDays} days (target: ${requiredDays} active days per rolling ${windowDays}-day window).\n` +
      `• Play 1 fun game today to step forward to ${totalCount + 1}/${requiredDays} active days!` +
      (windowLine ? `\n• Rolling 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Fresh roll on Chess:\n` +
      `• Current standing: ${totalCount} of ${requiredDays} active days logged across the trailing ${windowDays} days.\n` +
      `• Zero pressure — enjoy 1 match today to add an active day and move to ${totalCount + 1}/${requiredDays}!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `One fun game starts lifting your Chess window!\n` +
      `• Progress: ${totalCount} active days played out of ${requiredDays} required in the past ${windowDays} days.\n` +
      `• Enjoy 1 crisp board session today (${totalCount + 1}/${requiredDays} active days).` +
      (windowLine ? `\n• 7-day tracker: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Light Chess check:\n` +
      `• Rolling count is ${totalCount} of ${requiredDays} distinct active days across the last ${windowDays} days.\n` +
      `• Sit down for 1 match purely for the joy of tactics and add today's day!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess rolling ${windowDays}-day summary:\n` +
      `• Completed: ${totalCount} active days out of ${requiredDays} target days over the last week.\n` +
      `• Play 1 relaxed game today to build momentum toward ${requiredDays}/${requiredDays}!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess recovery nudge:\n` +
      `• Current window sits at ${totalCount} active days played in the past ${windowDays} days (goal: ${requiredDays} distinct days).\n` +
      `• Enjoy 1 game today and rebuild cleanly!` +
      (windowLine ? `\n• Rolling window: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Back on the chessboard today?\n` +
      `• Standing: ${totalCount}/${requiredDays} active Chess days completed in the rolling ${windowDays}-day window.\n` +
      `• 1 enjoyable match today moves you to ${totalCount + 1} of ${requiredDays} active days.` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
  ],
  CHESS_BEHIND_2: [
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Evening Chess check (2/2):\n` +
      `• Current rolling window: ${totalCount} of ${requiredDays} required active days played across the last ${windowDays} days.\n` +
      `• 1 fun game tonight climbs you to ${totalCount + 1}/${requiredDays} active days!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Second gentle nudge for Chess:\n` +
      `• Rolling ${windowDays}-day tally: ${totalCount} distinct active days so far (target: ${requiredDays} active days).\n` +
      `• Zero pressure — enjoy 1 quick match tonight to mark today active!` +
      (windowLine ? `\n• Rolling 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Recovery Chess reminder (2/2):\n` +
      `• You've played on ${totalCount} of ${requiredDays} target days across the last ${windowDays} days.\n` +
      `• Playing 1 game this evening moves your rolling window up to ${totalCount + 1}/${requiredDays} active days.` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Take 10 relaxed minutes on Chess Lab tonight:\n` +
      `• Standing: ${totalCount} active days out of ${requiredDays} needed in the trailing ${windowDays} days.\n` +
      `• Every active day counts forward cleanly!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Evening Chess check-in:\n` +
      `• Rolling ${windowDays}-day window currently holds ${totalCount} active days (target: ${requiredDays}).\n` +
      `• Play 1 game tonight to move up from ${totalCount} to ${totalCount + 1} of ${requiredDays} active days.` +
      (windowLine ? `\n• 7-day strip: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Chess for relaxation tonight:\n` +
      `• ${totalCount}/${requiredDays} active days recorded over the last ${windowDays} days.\n` +
      `• One fun game puts today's ✅ in your rolling column!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Final gentle Chess nudge today (2/2):\n` +
      `• ${totalCount} active days out of ${requiredDays} required across your past ${windowDays} days.\n` +
      `• Play 1 quick enjoyable game before wind-down and build tomorrow's window!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
    ({ totalCount, requiredDays, windowDays = 7, windowLine = '' }) =>
      `Evening Chess wrap-up:\n` +
      `• Rolling count is ${totalCount}/${requiredDays} distinct active days over the trailing ${windowDays} days.\n` +
      `• One match tonight lifts it to ${totalCount + 1}/${requiredDays} — enjoy the board!` +
      (windowLine ? `\n• Last 7 days: ${windowLine}` : ''),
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
    ({ name }) =>
      `Time to start winding down, ${name}.\n\n` +
      `• Wrap up heavy study/work tabs and ease out of the grind.\n` +
      `• Call Layo before you turn in and let her know you'll be sleeping soon.\n` +
      `• Enjoy a relaxing chapter or two of a manhwa while you settle in.\n\n` +
      `Strength and clarity both rebuild while you sleep — ease calmly toward bed.`,
    ({ name }) =>
      `Evening wind-down cue, ${name} — bedtime isn't far off.\n\n` +
      `Put the desk to rest, give Layo a quick call to say goodnight and let her know you're heading to sleep soon, then unwind with a relaxed manhwa read before lights out.\n\n` +
      `Goodnight check and Rosary are up soon — protect your sleep tonight.`,
    ({ name }) =>
      `Slow things down nicely, ${name} — it's wind-down hour.\n\n` +
      `• Close out today's heavy tasks and dim down.\n` +
      `• Ring Layo before sleeping so she knows you're calling it a night.\n` +
      `• Take time for a chill manhwa chapter or two before drifting off.\n\n` +
      `Deep rest tonight powers tomorrow's sharp focus and training.`,
    ({ name }) =>
      `Nearly bedtime, ${name} — time to shift gears calmly.\n\n` +
      `Step back from coding and drills, call Layo to check in and let her know you'll be asleep soon, and relax with a good manhwa while keeping one eye on the clock.\n\n` +
      `Rest well — recovery is part of the discipline.`,
    ({ name }) =>
      `21:45 wind-down check, ${name}:\n\n` +
      `• Step away from active work mode and prep your space for bed.\n` +
      `• Call Layo before you sleep to let her know you're turning in soon.\n` +
      `• Unwind lightly with a manhwa before your Goodnight & Rosary check.\n\n` +
      `Protect 7+ hours tonight so tomorrow starts sharp.`,
    ({ name }) =>
      `Sleep window is approaching soon, ${name}.\n\n` +
      `Give yourself permission to close the laptop cleanly, call Layo to let her know you'll be sleeping soon, and enjoy a calm manhwa read as your mind cools down for sleep.\n\n` +
      `Both your strength and focus recover overnight — wind down peacefully.`,
    ({ name }) =>
      `Gentle wind-down reminder, ${name} — start easing into your night routine.\n\n` +
      `• Lock up today's work and take a breather.\n` +
      `• Call Layo and let her know you're getting ready to sleep soon.\n` +
      `• Kick back with a manhwa chapter or two without staying up past lights out.\n\n` +
      `Goodnight and evening Rosary follow shortly.`,
    ({ name }) =>
      `Start winding down for the night, ${name}.\n\n` +
      `Put heavy work down, give Layo a warm call before bed so she knows you'll be sleeping soon, and unwind with a bit of manhwa before your final prayer & rest.\n\n` +
      `Tomorrow belongs to the rested.`,
  ],
  GOODNIGHT: [
    ({ fullName = 'Oji Michael', recapBlock = '', followupLine = '' }) =>
      `Closing the day together — here is where today stood:\n\n${recapBlock}\n\n${followupLine}\n\n` +
      `A little progress every day is a step closer toward success — keep up this consistency and you will become great.\n\n` +
      `Alright, have a peaceful night, ${fullName}. Evening Rosary cue follows in a moment.`,
    ({ fullName = 'Oji Michael', recapBlock = '', followupLine = '' }) =>
      `End-of-day check-in before rest:\n\n${recapBlock}\n\n${followupLine}\n\n` +
      `Small honest deposits each day stack into mastery over time. Stay consistent and watch how far you go.\n\n` +
      `Have a restful night, ${fullName} — prayer time comes next.`,
    ({ fullName = 'Oji Michael', recapBlock = '', followupLine = '' }) =>
      `Here's your full daily summary before turning in:\n\n${recapBlock}\n\n${followupLine}\n\n` +
      `Every bit of progress every single day moves you one step closer to greatness. Consistency builds what talent alone cannot.\n\n` +
      `Sleep peacefully tonight, ${fullName}.`,
    ({ fullName = 'Oji Michael', recapBlock = '', followupLine = '' }) =>
      `Before screens go dark tonight, let's review the whole board:\n\n${recapBlock}\n\n${followupLine}\n\n` +
      `Remember: a little progress daily adds up to huge results. Keep showing up consistently — you will be great.\n\n` +
      `Alright, have a good night, ${fullName}.`,
    ({ fullName = 'Oji Michael', recapBlock = '', followupLine = '' }) =>
      `Goodnight review — honest accounting of today:\n\n${recapBlock}\n\n${followupLine}\n\n` +
      `Little progress every day is a step further toward success. Protect that daily consistency and greatness takes care of itself.\n\n` +
      `Rest easy tonight, ${fullName}.`,
    ({ fullName = 'Oji Michael', recapBlock = '', followupLine = '' }) =>
      `Shutting down the desk cleanly — today's ledger:\n\n${recapBlock}\n\n${followupLine}\n\n` +
      `Steady, unglamorous progress each day is how champions are forged. Keep your consistency tight — you're built for greatness.\n\n` +
      `Alright, have a nice night, ${fullName}.`,
    ({ fullName = 'Oji Michael', recapBlock = '', followupLine = '' }) =>
      `Day wrap-up before sleep:\n\n${recapBlock}\n\n${followupLine}\n\n` +
      `Even small steps forward every day pull you steadily closer to success. Stay faithful to the routine and you will be great.\n\n` +
      `Peaceful night ahead, ${fullName}.`,
    ({ fullName = 'Oji Michael', recapBlock = '', followupLine = '' }) =>
      `Closing the book on today:\n\n${recapBlock}\n\n${followupLine}\n\n` +
      `A little progress every day is another brick on the road to success — keep the consistency alive and nothing can stop your growth.\n\n` +
      `Have a restful goodnight, ${fullName}. Evening Prayer & Rosary follow shortly.`,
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
  const name = context.name || TELEGRAM_COACHING_CONFIG.USER_NAME || 'Oji Michael';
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
    const shortDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const windowDates = Array.isArray(context.chessWindow?.windowDates)
      ? context.chessWindow.windowDates
      : [];
    const windowLine = windowDates
      .map((d) => {
        const label = d.isToday
          ? 'Today'
          : shortDays[new Date(`${d.date}T12:00:00Z`).getUTCDay()];
        return `${label} ${d.counted ? '✅' : '⬜'}`;
      })
      .join(' · ');
    body = pick.template({
      P: context.chessWindow?.P ?? 4,
      totalCount: context.chessWindow?.totalCount ?? 3,
      requiredDays: context.chessWindow?.requiredDays ?? 5,
      windowDays: 7,
      windowLine,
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

    const completed = Array.isArray(context.completedToday) ? context.completedToday : [];
    const missed = Array.isArray(context.missedToday) ? context.missedToday : [];
    const fullName = context.fullName || name;

    let recapBlock = '';
    let followupLine = '';
    if (completed.length > 0 || missed.length > 0) {
      const blocks = [];
      if (completed.length > 0) {
        blocks.push(`✅ Completed today:\n${completed.map((item) => `• ${item}`).join('\n')}`);
      }
      if (missed.length > 0) {
        blocks.push(`⚠️ Not completed today:\n${missed.map((item) => `• ${item}`).join('\n')}`);
      }
      recapBlock = blocks.join('\n\n');

      if (completed.length > 0 && missed.length > 0) {
        followupLine = `You completed ${completed.join(' and ')}, but you couldn't complete ${missed.join(' and ')} today — push harder next time to get everything done cleanly.`;
      } else if (missed.length === 0) {
        followupLine = `Full clean sweep today! You completed every single commitment you set for yourself.`;
      } else {
        followupLine = `You missed ${missed.join(', ')} today — reset tonight and push harder tomorrow to knock them out early.`;
      }
    } else {
      recapBlock = context.winsSummary || 'Today is in the books.';
      followupLine = 'Take pride in every honest effort today and push even stronger tomorrow.';
    }

    body = pick.template({
      name,
      fullName,
      recapBlock,
      followupLine,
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
