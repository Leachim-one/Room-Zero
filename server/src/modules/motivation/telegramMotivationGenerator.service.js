import crypto from 'node:crypto';
import { z } from 'zod';
import { WhyAnchor } from './WhyAnchor.model.js';
import { MotivationVault } from './MotivationVault.model.js';
import { MotivationWisdom } from './MotivationWisdom.model.js';
import { MOTIVATION_TONES, MOTIVATION_OPENING_STYLES } from './MotivationLog.model.js';
import { decryptFieldText } from '../security/fieldCrypto.js';
import { sanitizeMotivationTypography, findForbiddenDashes } from './typographySanitizer.js';
import { aiGateway } from '../../services/aiGateway.service.js';
import { env } from '../../config/env.js';

export const BANNED_AI_FILLER_PHRASES = Object.freeze([
  'journey',
  'unlock your potential',
  'embrace',
  'remember:',
  'pathetic',
  'worthless',
  'loser',
  'ashamed',
  'guaranteed to succeed',
  'guaranteed to get rich',
]);

const BANNED_CONTRAST_REGEX = /\bit['’]?s\s+not\s+[^,.!?;]{2,40},\s*it['’]?s\s+/i;
const EMOJI_REGEX = /\p{Extended_Pictographic}/gu;

export function normalizeTextForHash(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeTextHash(text = '') {
  return crypto.createHash('sha256').update(normalizeTextForHash(text)).digest('hex');
}

export function extractOpeningKey(text = '') {
  const words = normalizeTextForHash(text).split(' ').filter(Boolean);
  return words.slice(0, 3).join(' ');
}

function getWordTrigrams(text = '') {
  const words = normalizeTextForHash(text).split(' ').filter(Boolean);
  const set = new Set();
  for (let i = 0; i <= words.length - 3; i += 1) {
    set.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  return set;
}

export function computeTrigramOverlap(textA = '', textB = '') {
  const a = getWordTrigrams(textA);
  const b = getWordTrigrams(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const tri of a) {
    if (b.has(tri)) intersection += 1;
  }
  return intersection / Math.min(a.size, b.size);
}

export function countSentences(text = '') {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 0;
  const parts = clean
    .split(/(?<=[.!?])\s+/)
    .map((p) => p.trim())
    .filter((p) => /[a-z0-9]/i.test(p));
  return parts.length;
}

export function validateMotivationCandidate(
  rawText = '',
  {
    recent90DayHashes = new Set(),
    recent30Entries = [], // [{ text, opening_key }]
    similarityThreshold = 0.4,
    maxChars = 450,
  } = {}
) {
  const cleaned = sanitizeMotivationTypography(rawText);
  const reasons = [];

  if (!cleaned) reasons.push('empty');
  if (findForbiddenDashes(cleaned).length > 0) reasons.push('forbidden_dash');
  if (cleaned.length > maxChars) reasons.push(`too_long:${cleaned.length}`);

  const sentenceCount = countSentences(cleaned);
  if (sentenceCount < 2 || sentenceCount > 4) {
    reasons.push(`sentence_count:${sentenceCount}`);
  }

  const emojiMatches = cleaned.match(EMOJI_REGEX) || [];
  if (emojiMatches.length > 1) {
    reasons.push(`too_many_emojis:${emojiMatches.length}`);
  }

  const lower = cleaned.toLowerCase();
  for (const phrase of BANNED_AI_FILLER_PHRASES) {
    if (lower.includes(phrase)) {
      reasons.push(`banned_phrase:${phrase}`);
    }
  }
  if (BANNED_CONTRAST_REGEX.test(cleaned)) {
    reasons.push('banned_contrast_pattern');
  }

  const textHash = computeTextHash(cleaned);
  if (recent90DayHashes instanceof Set ? recent90DayHashes.has(textHash) : Array.isArray(recent90DayHashes) && recent90DayHashes.includes(textHash)) {
    reasons.push('duplicate_90_days');
  }

  const openingKey = extractOpeningKey(cleaned);
  if (!openingKey) reasons.push('missing_opening_key');

  for (const prev of recent30Entries.slice(0, 30)) {
    if (prev?.opening_key && prev.opening_key === openingKey) {
      reasons.push('duplicate_opening_key_last_30');
      break;
    }
    if (prev?.text) {
      const overlap = computeTrigramOverlap(cleaned, prev.text);
      if (overlap >= similarityThreshold) {
        reasons.push(`high_trigram_overlap:${overlap.toFixed(2)}`);
        break;
      }
    }
  }

  return {
    ok: reasons.length === 0,
    text: cleaned,
    textHash,
    openingKey,
    sentenceCount,
    reasons,
  };
}

// =========================================================================
// LARGE COMPOSABLE GENERATOR POOLS (Thousands of Unique Combinations, 0 API Required)
// =========================================================================

const OPENERS_BY_STYLE = {
  question: {
    EXERCISE: [
      'Ready to give your body fifteen focused minutes before the hour moves on?',
      'What would today look like if you knocked out Set One before touching anything else?',
      'Can we trade five minutes of hesitation for your first warm-up set right now?',
      'Will you let tonight end without giving your strength one honest session?',
      'How fast does reluctance disappear once your palms hit the floor for warm-ups?',
      'Want to bank your Body Forge work now so the rest of the evening feels light?',
    ],
    CS_TRACK: [
      'Which single concept on CS Track can you master in the next twenty minutes?',
      'Would twenty calm minutes of coding move you closer to the builder you want to be?',
      'Ready to turn the blank screen into one working solution today?',
      'What happens to your momentum when you clear just one CS lesson before stopping?',
      'Can you lock into one clean problem block on CS Track right now?',
      'Why wait for a bigger window when twenty focused CS minutes are sitting right in front of you?',
    ],
    AI_META: [
      'What if the next AI Meta ad video lesson holds the hook that lands your next client?',
      'Ready to study one AI Meta ad framework and turn notes into action today?',
      'Can you carve out fifteen minutes for one AI Meta module before distractions win?',
      'Which creative detail in the AI Meta track deserves your full attention right now?',
      'Want to finish one Meta video step cleanly so your outreach stays sharp tomorrow?',
      'What separates watchers from closers except taking one AI Meta lesson and testing it?',
    ],
    LANGUAGES: [
      'Ready to sharpen your ear with five Igbo tone lines before tonight closes?',
      'What new phrase sticks permanently when you say it aloud ten minutes right now?',
      'Can you give Igbo Studio one clean round at slow speed before switching tasks?',
      'Will today add another brick to your speaking confidence in Igbo and French?',
      'Want to protect your language streak with one focused drill session right now?',
      'How good does it feel when a tricky tone pattern clicks smoothly on the second try?',
    ],
    CHESS: [
      'Your rolling seven-day chess window needs one active day; want a quick match now?',
      'Can you spare fifteen minutes for one sharp rapid game to protect your five-day target?',
      'Ready to spot tactics on one clean board before today closes?',
      'What better pause between deep work blocks than one intentional chess game?',
      'Want to safeguard your weekly chess rhythm with one focused game today?',
    ],
    ALL_DONE: [
      'Look at today’s scoreboard: every planned box is already checked off, how good feels that calm?',
      'You handled every priority on today’s board; are you ready to enjoy your evening guilt-free?',
      'With today’s training and study banked, what small rest ritual will recharge you best tonight?',
      'Everything for today is done cleanly; can you let yourself rest without guilt tonight?',
    ],
  },
  statement: {
    EXERCISE: [
      'Your Body Forge slot is still open on today’s ledger, Michael.',
      'Real physical strength grows on ordinary days when nobody is watching you train.',
      'Action cures sluggish energy faster than waiting around for a sudden burst of mood.',
      'Your muscles adapt to the work you refuse to postpone today.',
      'Conditioning is quiet insurance for the long road you are building.',
      'Today is an active training day, and your future frame is built rep by rep.',
    ],
    CS_TRACK: [
      'Consistent engineering fluency comes from touching real code every single day.',
      'Your CS Track quota is still waiting on today’s desk, Michael.',
      'Every function you debug today compounds your confidence for full-stack shipping.',
      'Small daily CS blocks quietly outperform occasional all-nighters by a wide margin.',
      'Sharp software instincts are earned one solved problem at a time.',
      'Your technical craft grows every time you sit down and finish one clean lesson.',
    ],
    AI_META: [
      'Your AI Meta ad training is still waiting for its daily rep today, Michael.',
      'Skill in creative strategy turns cold outreach into confident client conversations.',
      'One focused lesson from the AI Meta videos keeps your agency craft ahead of amateurs.',
      'Real client value starts with knowing how strong ad creative actually hooks attention.',
      'Today’s AI Meta step is small enough to finish right now and useful enough to pay off soon.',
      'Building your agency means learning the craft daily before chasing shortcuts.',
    ],
    LANGUAGES: [
      'Languages lock into long-term memory through frequent short touches, not rare cramming.',
      'Today’s language practice slot is still open on your board, Michael.',
      'Five careful tonal repetitions today beat fifty hurried minutes next week.',
      'Each Igbo sentence you shadow brings family roots and clear speech closer together.',
      'Your language streak stays alive through one brief, deliberate drill today.',
    ],
    CHESS: [
      'Your rolling seven-day chess window is lagging behind target today.',
      'A single focused rapid match protects your five-active-days standard this week.',
      'Chess rewards pattern recognition built steadily across the week rather than last-minute games.',
      'Stepping onto the board for one match keeps your calculation sharp without stress.',
      'Today is a clean chance to bring your rolling chess streak back into green standing.',
    ],
    ALL_DONE: [
      'Every single planned block for today is signed off cleanly.',
      'Zero pending items remain on today’s slate, Michael.',
      'You earned real quiet time tonight through solid execution earlier today.',
      'Today’s work is locked in, and recovery now protects tomorrow’s ceiling.',
    ],
  },
  small_challenge: {
    EXERCISE: [
      'Give me just a four-minute joint warm-up and your very first push-up set right now.',
      'Try setting a twelve-minute timer and completing the opening rounds with clean form.',
      'Clear two square meters on the floor and prove Set One starts easily.',
      'Commit to only the first eight minutes of Body Forge, then let momentum decide the rest.',
      'Step away from screens for fifteen minutes and bank your training reps now.',
      'Do one slow, full-extension warm-up set right now before sitting back down.',
    ],
    CS_TRACK: [
      'Open CS Track and clear just one sub-topic cleanly in the next fifteen minutes.',
      'Write twenty lines of real solution code right now without switching browser tabs.',
      'Pick the top pending CS module item and finish reading plus one exercise before checking your phone.',
      'Run a strict twenty-minute focus block on CS Track starting this exact minute.',
      'Take one stubborn bug or concept on CS Track and wrestle it down to clarity now.',
      'Close extra tabs, open the CS workspace, and log one tangible unit before dinner.',
    ],
    AI_META: [
      'Watch ten focused minutes of your next AI Meta video and write two actionable notes down.',
      'Open Ventures, play the next AI Meta ad module, and draft one fresh hook idea immediately.',
      'Trade ten minutes of scrolling for one concrete AI Meta creative breakdown right now.',
      'Finish one AI Meta video chapter and extract one test angle you could pitch locally.',
      'Put your notebook beside the screen and digest one full AI Meta lesson before stopping.',
    ],
    LANGUAGES: [
      'Shadow six Igbo sentences at slow speed right now and grade every tone honestly.',
      'Open Languages for one five-minute burst and knock out ten due SRS cards cleanly.',
      'Play one audio pack phrase three times, record yourself, and compare the pitch curve.',
      'Complete eight minutes of calm French or Igbo drills right now before moving on.',
      'Pick one vocab pack and clear twelve cards cleanly before today closes.',
    ],
    CHESS: [
      'Play one thoughtful ten-minute game on Chess Lab now and review the single biggest turning point.',
      'Solve five tactical puzzles and play one clean game to put your week back on track.',
      'Open Chess Lab for fifteen minutes and lock in today’s active chess mark cleanly.',
      'Challenge a steady bot or rapid board for one match and protect your weekly ratio.',
    ],
    ALL_DONE: [
      'Challenge for tonight: shut down all hustle talk early and protect seven full hours of sleep.',
      'Keep your phone across the room tonight so tomorrow starts with full mental battery.',
      'Put a glass of water by your bed, stretch your shoulders for two minutes, and rest deep.',
      'Enjoy the win calmly tonight without inventing extra fake urgency before bed.',
    ],
  },
  observation: {
    EXERCISE: [
      'Notice how energy usually rises halfway through Set Two once blood starts moving.',
      'Checking the calendar shows today is built for training, not skipping.',
      'Most stalled fitness weeks start with pushing today’s simple session to an imaginary tomorrow.',
      'Physical confidence carries straight into how calmly you sit down for technical work later.',
      'A completed workout removes invisible background friction for the whole evening.',
    ],
    CS_TRACK: [
      'CS Track is still untouched today while small open loops quietly drain attention.',
      'Notice that starting the editor for three minutes breaks 90% of technical resistance.',
      'Solid full-stack fluency comes from stacking unspectacular sessions across calm weeks.',
      'Every clear CS block moves you closer to shipping dependable products on your own.',
      'One completed topic today saves twice the catch-up friction tomorrow morning.',
    ],
    AI_META: [
      'AI Meta ads only turn into real revenue when you pair consistent study with honest execution.',
      'Ventures shows your AI Meta block still waiting for today’s check-in.',
      'Knowing how to craft and test winning Meta creative gives your outreach real weight.',
      'Steady study inside the AI Meta track builds competence you can demonstrate openly.',
      'Consistent tiny blocks in Ventures compound faster than sporadic weekend marathons.',
    ],
    LANGUAGES: [
      'Languages is still waiting for its daily touch in today’s log.',
      'Notice how Igbo tones stick far better after three short spaced repetitions than forced study.',
      'Keeping daily language rhythm steady turns intimidating phrases into effortless recall.',
      'Just five calm minutes in Languages keeps neural pathways fresh without fatigue.',
    ],
    CHESS: [
      'Notice your 7-day rolling chess tally is close to slipping below five days.',
      'Chess Lab needs just one logged active day now to stabilize your rolling average.',
      'Staying consistent across five of seven days keeps tactical vision natural and fun.',
    ],
    ALL_DONE: [
      'Notice how calm the room feels when you actually finish what you planned earlier.',
      'Every core block on your ledger is green today, leaving clean space to breathe and recover.',
      'Great weeks are just collections of honest, finished days stacked one after another.',
    ],
  },
};

const TIME_FRAMING = {
  morning: [
    'Morning air is clear and uninterrupted right now.',
    'Starting early buys you peace for the rest of the day.',
    'The best hour to set the tone is while the day is still young.',
    'Banking an early win puts wind behind everything else you touch today.',
    'Morning momentum carries calmly straight through afternoon noise.',
  ],
  afternoon: [
    'Midday slump fades quickly once you commit to one concrete small target.',
    'There is plenty of daylight left to put a real win on the board.',
    'A crisp afternoon reset turns a slow stretch into a solid day.',
    'Before the sun drops, one focused sprint flips the entire mood of today.',
    'Right now is the hinge point between drifting and finishing proud.',
  ],
  evening: [
    'Evening focus is quiet when outside distractions wind down.',
    'Even a compact night session closes today on your own terms.',
    'Finish cleanly now so you can shut the desk without lingering regret.',
    'One deliberate evening push turns today into a solid win before sleep.',
    'Wrap this one priority neatly so tonight’s rest feels completely earned.',
  ],
  late_evening: [
    'It is late now, so keep effort light and protect at least seven hours of sleep.',
    'At this hour, do only a gentle five-minute setup and set tomorrow up smoothly.',
    'Do not push into exhaustion tonight; touch it gently or mark it first thing tomorrow morning.',
    'Late night calls for calm judgment: prep one small note for tomorrow and guard your sleep.',
  ],
};

const CONCRETE_FIRST_STEPS = {
  EXERCISE: [
    'Start with shoulder rolls and ten squats.',
    'Queue your timer and complete Set One calmly.',
    'Open Workout Chamber and clear your opening set.',
    'Drop for controlled incline push-ups right now.',
    'Begin five easy minutes of mobility flow.',
    'Lace up and nail your warm-up circuit cleanly.',
    'Step to the floor and finish round one.',
    'Put twelve clean minutes into body control now.',
    'Knock out half of your first exercise block.',
    'Get breathing steady and complete two honest sets.',
  ],
  CS_TRACK: [
    'Open CS Track and clear one concept note.',
    'Launch your code editor and write one function.',
    'Read one topic and write three test lines.',
    'Set a 15-minute timer for your queued stage.',
    'Finish page one of your active CS lesson.',
    'Open the repo and solve one tiny bug.',
    'Sketch one architecture diagram in plain notes.',
    'Refactor one small helper inside CS Track today.',
    'Draft twenty lines toward your active CS project.',
    'Review one missed concept and type an example.',
    'Run your test file once and trace output.',
    'Complete a single focused CS drill without switching tabs.',
  ],
  AI_META: [
    'Open Ventures and watch ten minutes of Meta lessons.',
    'Draft one local Nigeria Meta ad hook right now.',
    'Watch one AI Meta clip and write two takeaways.',
    'Pick one creative angle and outline one client pitch.',
    'Check off the very next Meta ads checklist item.',
    'Review one winning ad structure inside Ventures.',
    'Write three short headline hooks for local businesses.',
    'Study one short targeting tip in the Meta module.',
  ],
  LANGUAGES: [
    'Open Igbo Studio and shadow five short phrases.',
    'Clear eight due vocabulary cards inside Languages.',
    'Speak three dotted-vowel lines slowly at 0.75x.',
    'Finish one calm ten-minute drill inside Languages.',
    'Review the Greetings pack for five focused minutes.',
    'Listen once cleanly and repeat two Igbo sentences.',
    'Write down four daily Igbo words from recall.',
    'Do one tone-curve check inside Igbo Studio today.',
  ],
  CHESS: [
    'Open Chess Lab and play one focused 10+0 match.',
    'Finish one guided opening lesson in Chess Lab.',
    'Play one calm game and log today cleanly.',
    'Take ten deliberate minutes for one rapid board game.',
    'Solve five quick tactical motifs inside Chess Lab.',
    'Review your opening moves carefully after one quick match.',
  ],
  ALL_DONE: [
    'Close active tabs cleanly and stretch with water.',
    'Glance at tomorrow in one minute, then disconnect.',
    'Protect seven hours of sleep tonight cleanly.',
    'Enjoy quiet family time away from bright screens.',
    'Put work away gently and reset for tomorrow.',
    'Rest easy tonight knowing every core block landed.',
  ],
};

const DAD_STANDARD_LINES = [
  'Train patiently toward the grit your dad showed in his US military days: 10 rounds of 100 push-ups in 60 seconds with 60 seconds rest starts with today’s reps.',
  'Long-range strength like your dad’s 10 rounds of 100 push-ups is built calmly one clean workout at a time.',
  'Honor the athlete inside you and the bar your dad set with his 10x100 push-up endurance by putting honest form into today’s session.',
  'Every controlled rep today quietly stacks toward your dad’s 10 rounds of 100 push-up standard without rushing or burning out.',
];

const CLOSERS_BY_TONE = {
  calm: [
    'Steady pace beats frantic bursts every single time.',
    'Keep breathing smooth and take one honest step forward.',
    'No drama needed, only calm execution.',
    'Small steps stacked daily carry heavy weight over time.',
    'Move gently into motion and let clarity catch up.',
    'Let quiet consistency do the heavy lifting today.',
  ],
  'fired-up': [
    'Michael means greatness in every field, now go claim your square.',
    'Make today count toward the home and comfort you are building for your family.',
    'Show up like your name belongs beside the best in your craft.',
    'Standards outlast moods; execute this block cleanly right now.',
    'Turn today’s effort into proof you can trust tomorrow.',
    'Lock in and deliver the work your future self relies on.',
  ],
  playful: [
    'Your future self is cheering quietly for this ten-minute move.',
    'Bonus points if you start within thirty seconds of reading this.',
    'Even five clean minutes beats waiting for lightning to strike.',
    'Future Michael owes you cold water if you knock this out right now.',
    'Treat this like grabbing an easy pawn sitting unprotected on the board.',
  ],
  reflective: [
    'Remember who you are building for when focus feels slow.',
    'Turn every small miss into tuition and walk forward wiser today.',
    'Real independence grows quietly out of hours like this one.',
    'Patient effort today protects your peace and dignity tomorrow.',
    'Every honest rep honors the promises you made to yourself.',
  ],
};

const ACTIVITY_LABELS = {
  EXERCISE: 'Body Forge training',
  CS_TRACK: 'CS Track',
  AI_META: 'AI Meta videos',
  LANGUAGES: 'Languages practice',
  CHESS: 'Chess habit',
};

/**
 * Loads user's preserved anchors, vault reasons, and wisdom entries (all sanitized cleanly).
 */
export async function loadPreservedMotivationPool(userId) {
  const [anchors, vault, wisdom] = await Promise.all([
    WhyAnchor.find({ userId, enabled: true }).lean().catch(() => []),
    MotivationVault.findOne({ userId }).lean().catch(() => null),
    MotivationWisdom.find({ userId, enabled: true }).sort({ useCount: 1 }).limit(20).lean().catch(() => []),
  ]);

  const personalWhys = [];
  for (const a of anchors) {
    if (a?.text) {
      personalWhys.push({
        key: a.key,
        title: sanitizeMotivationTypography(a.title || a.key),
        text: sanitizeMotivationTypography(a.text),
        privacy: a.privacy || 'normal',
      });
    }
  }
  for (const entry of vault?.entries || []) {
    if (entry?.enabled !== false && entry?.textEnc) {
      const dec = decryptFieldText(entry.textEnc);
      if (dec) {
        personalWhys.push({
          key: entry.key,
          title: entry.theme || 'Why',
          text: sanitizeMotivationTypography(dec),
          privacy: entry.theme === 'family_hardship' ? 'private' : 'normal',
        });
      }
    }
  }

  const wisdomLines = wisdom
    .map((w) => sanitizeMotivationTypography(w.text))
    .filter(Boolean);

  return { personalWhys, wisdomLines };
}

const LEAD_IN_PHRASES = [
  'Quick check today:',
  'Pause a moment:',
  'Fresh perspective here:',
  'Take stock now:',
  'Real talk, Michael:',
  'Clean slate today:',
  'One honest look:',
  'Right this minute:',
  'Steady focus now:',
  'Honest signal here:',
  'Clear priority today:',
  'Sharp reminder now:',
  'Eyes ahead today:',
  'Quiet nudge now:',
  'Check your radar:',
  'Hold the line:',
  'Own this hour:',
  'Next clear move:',
  'Simple reminder here:',
  'Notice the gap:',
  'Zero excuses today:',
  'Pick your lane:',
  'Momentum check now:',
  'Stay sharp today:',
  'Dial back in:',
  'Cut the noise:',
  'Ground yourself first:',
  'Move with intent:',
  'Lock in briefly:',
  'Make space now:',
  'Direct check in:',
  'Time well spent:',
  'Keep things honest:',
  'Give yourself room:',
  'Shift gears smoothly:',
  'Step back briefly:',
];

function formatOpenerAfterLeadIn(opener = '') {
  const s = String(opener || '').trim();
  if (!s) return '';
  if (/^(I\b|CS\b|AI\b|Igbo\b|Body\b|Room\b|Meta\b|Michael\b|Telegram\b)/.test(s)) {
    return s;
  }
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function buildCompositionalCandidate({
  activityType,
  secondaryPending = null,
  timeWindow = 'morning',
  isRestDay = false,
  tone = 'calm',
  openingStyle = 'statement',
  sentenceTarget = 3,
  variantCursor = 0,
  recentOpeningKeys = new Set(),
  recentTextHashes = new Set(),
  recent30Entries = [],
  userPool = { personalWhys: [], wisdomLines: [] },
  includeOptionalEmoji = false,
}) {
  const openers = OPENERS_BY_STYLE[openingStyle]?.[activityType] || OPENERS_BY_STYLE.statement.CS_TRACK;
  const frames = TIME_FRAMING[timeWindow] || TIME_FRAMING.morning;
  const steps = CONCRETE_FIRST_STEPS[activityType] || CONCRETE_FIRST_STEPS.CS_TRACK;
  const closers = CLOSERS_BY_TONE[tone] || CLOSERS_BY_TONE.calm;

  // Deterministic rotation across combinatorial + lead-in indices so thousands of unique openers exist
  const totalCombos = LEAD_IN_PHRASES.length * openers.length * frames.length * steps.length * closers.length;
  for (let probe = 0; probe < Math.min(360, totalCombos); probe += 1) {
    const idx = variantCursor + probe * 11;
    const rawOpener = openers[idx % openers.length];
    const leadCycle = Math.floor(idx / openers.length);
    const useLeadIn = probe > 0 || leadCycle > 0;
    const leadPhrase = LEAD_IN_PHRASES[(idx + probe * 13) % LEAD_IN_PHRASES.length];
    const opener = useLeadIn ? `${leadPhrase} ${formatOpenerAfterLeadIn(rawOpener)}` : rawOpener;

    const frame = frames[(Math.floor(idx / openers.length) + probe * 3) % frames.length];
    const step = steps[(Math.floor(idx / (openers.length * frames.length)) + probe * 5) % steps.length];
    const closer = closers[(Math.floor(idx / (openers.length * frames.length * steps.length)) + probe * 7) % closers.length];

    // ~30% of EXERCISE messages naturally include the dad 10x100 push-ups standard
    const useDadGoal = activityType === 'EXERCISE' && idx % 3 === 0;
    const dadLine = useDadGoal ? DAD_STANDARD_LINES[idx % DAD_STANDARD_LINES.length] : null;

    // Optionally weave one preserved user anchor cleanly
    const safeWhys = (userPool.personalWhys || []).filter((w) => w.privacy !== 'private');
    const anchorLine =
      !useDadGoal && safeWhys.length > 0 && idx % 4 === 1
        ? `Keep your anchor close: ${safeWhys[idx % safeWhys.length].text}`
        : null;

    let secondaryLine = null;
    if (secondaryPending && ACTIVITY_LABELS[secondaryPending] && idx % 2 === 0) {
      secondaryLine = `After that, keep ${ACTIVITY_LABELS[secondaryPending]} in mind too.`;
    }

    const effectiveTarget = probe >= 30 && sentenceTarget === 2 ? 3 : sentenceTarget;
    let chosenParts = [];
    if (activityType === 'ALL_DONE' && isRestDay) {
      chosenParts = [
        `${leadPhrase} planned Body Forge rest day holds and today’s study goals are handled.`,
        step,
        closer,
      ];
    } else if (effectiveTarget === 2) {
      chosenParts = [opener, dadLine || step];
    } else if (effectiveTarget === 4) {
      chosenParts = [opener, dadLine || anchorLine || frame, step, secondaryLine || closer];
    } else {
      chosenParts = [opener, dadLine || (idx % 2 === 0 ? frame : closer), secondaryLine || step];
    }

    // Ensure 2-4 crisp sentences and <450 chars
    let text = chosenParts
      .filter(Boolean)
      .map((part) => {
        const s = sanitizeMotivationTypography(part);
        return /[.!?]$/.test(s) ? s : `${s}.`;
      })
      .join(' ');

    if (includeOptionalEmoji && idx % 5 === 0 && text.length < 430) {
      const emojiMap = {
        EXERCISE: ' 💪',
        CS_TRACK: ' 💻',
        AI_META: ' 🎯',
        LANGUAGES: ' 🗣️',
        CHESS: ' ♟️',
        ALL_DONE: ' ✅',
      };
      text = `${text}${emojiMap[activityType] || ''}`;
    }

    if (text.length > 445) {
      text = chosenParts
        .slice(0, 3)
        .filter(Boolean)
        .map((p) => {
          const s = sanitizeMotivationTypography(p);
          return /[.!?]$/.test(s) ? s : `${s}.`;
        })
        .join(' ');
    }

    const opKey = extractOpeningKey(text);
    const tHash = computeTextHash(text);
    if (recentOpeningKeys.has(opKey) || recentTextHashes.has(tHash)) {
      continue;
    }

    const check = validateMotivationCandidate(text, {
      recent90DayHashes: recentTextHashes,
      recent30Entries,
    });
    if (check.ok) {
      return check.text;
    }
  }

  // Natural sentence fallback picking an unused opening key from recent 30
  const unusedLeads = LEAD_IN_PHRASES.filter((p) => !recentOpeningKeys.has(extractOpeningKey(p)));
  const fallbackPool = unusedLeads.length > 0 ? unusedLeads : LEAD_IN_PHRASES;
  const fallbackLead = fallbackPool[variantCursor % fallbackPool.length];
  const stepPool = CONCRETE_FIRST_STEPS[activityType] || CONCRETE_FIRST_STEPS.CS_TRACK;
  const baseStep = stepPool[variantCursor % stepPool.length];
  return sanitizeMotivationTypography(
    `${fallbackLead} ${ACTIVITY_LABELS[activityType] || 'today’s priority'} still waits for you. ${baseStep}`
  );
}

const aiMsgSchema = z.object({
  text: z.string().min(40).max(440),
});

/**
 * Generates an original, unique, validated motivation message for Telegram delivery (D7).
 * Tries optional AI Gateway when enabled, retries up to 10 times against the validator,
 * and falls back cleanly to the massive composable local pool.
 */
export async function generateUniqueTelegramMotivation({
  activityType = 'CS_TRACK',
  secondaryPending = null,
  timeWindow = 'morning',
  isRestDay = false,
  recent90DayLogs = [], // newest first
  userPool = { personalWhys: [], wisdomLines: [] },
  useAi = true,
  seedOffset = 0,
} = {}) {
  const recent90DayHashes = new Set(recent90DayLogs.map((l) => l.text_hash).filter(Boolean));
  const recent30Entries = recent90DayLogs.slice(0, 30);
  const recentOpeningKeys = new Set(recent30Entries.map((l) => l.opening_key).filter(Boolean));

  // Rotate tone, opening style & target length away from recent messages
  const lastTone = recent90DayLogs[0]?.tone;
  const lastStyle = recent90DayLogs[0]?.opening_style;
  const tonePool = MOTIVATION_TONES.filter((t) => t !== lastTone);
  const stylePool = MOTIVATION_OPENING_STYLES.filter((s) => s !== lastStyle);

  const tone =
    timeWindow === 'late_evening'
      ? 'calm'
      : tonePool[(recent90DayLogs.length + seedOffset) % tonePool.length];
  const openingStyle = stylePool[(recent90DayLogs.length + seedOffset) % stylePool.length];
  const sentenceTarget = [2, 3, 4][(recent90DayLogs.length + seedOffset) % 3];

  const recentAvoidSnippet = recent30Entries
    .slice(0, 10)
    .map((e, i) => `${i + 1}. "${String(e.text || '').slice(0, 110)}"`)
    .join('\n');

  // Optional AI generation (never mandatory; validated identically to fallback)
  if (useAi && env.NODE_ENV !== 'test' && env.AI_GATEWAY_ENABLED) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const prompt = [
          `Write one unique personal motivation message for Michael targeting "${activityType}" (${ACTIVITY_LABELS[activityType] || 'daily excellence'}).`,
          `Time of day: ${timeWindow}. Tone: ${tone}. Opening style: ${openingStyle}. Sentences: ${sentenceTarget} sentences (under 420 chars total).`,
          secondaryPending ? `Optionally mention ${ACTIVITY_LABELS[secondaryPending]} in one brief closing line.` : '',
          activityType === 'EXERCISE' && attempt === 0
            ? 'You may naturally reference his goal of becoming as strong as his dad (US military, 10 rounds of 100 push-ups in 60s with 60s rest) without guilt.'
            : '',
          'STRICT RULES:',
          '- Include one tiny concrete first step (e.g. open CS Track, 5-min warm-up).',
          '- Never use em dashes, en dashes, spaced hyphens, or double hyphens. Only use standard periods, commas, colons, or in-word hyphens.',
          '- Avoid cliché AI filler ("journey", "unlock your potential", "embrace", "it’s not X, it’s Y", "Remember:").',
          '- Maximum ONE emoji (or zero). No shaming, no fake quotes.',
          recentAvoidSnippet ? `Differ completely in opening 3 words and phrasing from these recent messages:\n${recentAvoidSnippet}` : '',
          'Return strict JSON: {"text":"..."}',
        ]
          .filter(Boolean)
          .join('\n');

        const aiRes = await aiGateway.completeJson({
          messages: [
            { role: 'system', content: 'You are Michael’s warm, concise accountability coach. Strict JSON only.' },
            { role: 'user', content: prompt },
          ],
          schema: aiMsgSchema,
          temperature: 0.9,
        });

        const parsed = aiMsgSchema.safeParse(aiRes?.data || aiRes);
        if (parsed.success) {
          const check = validateMotivationCandidate(parsed.data.text, {
            recent90DayHashes,
            recent30Entries,
          });
          if (check.ok) {
            return {
              text: check.text,
              textHash: check.textHash,
              openingKey: check.openingKey,
              tone,
              openingStyle,
              usedAi: true,
              activityType,
            };
          }
        }
      } catch {
        // Fall through cleanly to next AI try or local generator
      }
    }
  }

  // Local composable generator with up to 10 explicit rotated attempts + guaranteed unique fallback
  for (let tryIdx = 0; tryIdx < 10; tryIdx += 1) {
    const attemptTone =
      timeWindow === 'late_evening'
        ? 'calm'
        : MOTIVATION_TONES[(recent90DayLogs.length + seedOffset + tryIdx) % MOTIVATION_TONES.length];
    const attemptStyle =
      MOTIVATION_OPENING_STYLES[(recent90DayLogs.length + seedOffset + tryIdx) % MOTIVATION_OPENING_STYLES.length];
    const attemptSentenceTarget = [2, 3, 4][(recent90DayLogs.length + seedOffset + tryIdx) % 3];

    const candidateText = buildCompositionalCandidate({
      activityType,
      secondaryPending,
      timeWindow,
      isRestDay,
      tone: attemptTone,
      openingStyle: attemptStyle,
      sentenceTarget: attemptSentenceTarget,
      variantCursor: recent90DayLogs.length * 13 + seedOffset * 17 + tryIdx * 31,
      recentOpeningKeys,
      recentTextHashes: recent90DayHashes,
      recent30Entries,
      userPool,
      includeOptionalEmoji: tryIdx % 2 === 0,
    });

    const check = validateMotivationCandidate(candidateText, {
      recent90DayHashes,
      recent30Entries,
    });

    if (check.ok) {
      return {
        text: check.text,
        textHash: check.textHash,
        openingKey: check.openingKey,
        tone: attemptTone,
        openingStyle: attemptStyle,
        usedAi: false,
        activityType,
      };
    }
  }

  // Natural multi-phrase fallback picking strictly an unused opening key & unique hash
  const unusedLeads = LEAD_IN_PHRASES.filter((p) => !recentOpeningKeys.has(extractOpeningKey(p)));
  const leadPool = unusedLeads.length > 0 ? unusedLeads : LEAD_IN_PHRASES;
  const stepPool = CONCRETE_FIRST_STEPS[activityType] || CONCRETE_FIRST_STEPS.CS_TRACK;
  const closerPool = CLOSERS_BY_TONE[tone] || CLOSERS_BY_TONE.calm;
  const sAOptions = ['Right now,', 'This minute,', 'Before anything else,', 'Today cleanly,', 'With steady focus,'];

  let guaranteed = '';
  for (let fbIdx = 0; fbIdx < leadPool.length * sAOptions.length; fbIdx += 1) {
    const pickIdx = recent90DayLogs.length + seedOffset + fbIdx;
    const saltLead = leadPool[pickIdx % leadPool.length];
    const sA = sAOptions[(pickIdx + fbIdx) % sAOptions.length];
    const finalStep = stepPool[(pickIdx + fbIdx * 3) % stepPool.length];
    const finalCloser = closerPool[(pickIdx * 3 + fbIdx * 5) % closerPool.length];
    const candidate = sanitizeMotivationTypography(
      `${saltLead} ${sA.toLowerCase()} ${ACTIVITY_LABELS[activityType] || 'today’s plan'} still counts for you, Michael. ${finalStep} ${finalCloser}`
    );
    if (!recent90DayHashes.has(computeTextHash(candidate))) {
      guaranteed = candidate;
      break;
    }
  }
  if (!guaranteed) {
    const saltLead = leadPool[(recent90DayLogs.length + seedOffset) % leadPool.length];
    guaranteed = sanitizeMotivationTypography(
      `${saltLead} ${ACTIVITY_LABELS[activityType] || 'today’s plan'} still counts for you, Michael. ${stepPool[0]} ${closerPool[0]}`
    );
  }

  return {
    text: guaranteed,
    textHash: computeTextHash(guaranteed),
    openingKey: extractOpeningKey(guaranteed),
    tone,
    openingStyle,
    usedAi: false,
    activityType,
  };
}
