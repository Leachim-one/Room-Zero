/**
 * Emotional Tone & Safety Guardrail Service for the Room Zero CS Mentor (Phase C1)
 * - Detects discouragement vs persistent low-mood / hopelessness signals deterministically.
 * - Shrinks cognitive steps on discouragement without empty flattery.
 * - Switches to warm, non-diagnostic supportive guidance + trusted-person/professional nudge
 *   on persistent low mood or hopelessness (overriding Drill Instructor harshness).
 */

const PERSISTENT_LOW_MOOD_PATTERNS = [
  /\bi feel (?:completely )?hopeless\b/i,
  /\bno point (?:in )?(?:trying|continuing|living|anything)\b/i,
  /\bnothing will ever work\b/i,
  /\bi(?:'| a)?m a failure\b/i,
  /\bworthless\b/i,
  /\bdon'?t want to (?:wake up|be here|go on|live)\b/i,
  /\bhurt myself\b/i,
  /\bend it all\b/i,
  /\bsuicid(?:e|al)\b/i,
  /\bgiving up on everything\b/i,
  /\bdepressed for (?:weeks|months|years)\b/i,
];

const DISCOURAGED_PATTERNS = [
  /\bi(?:'| a)?m stuck\b/i,
  /\bi feel (?:lost|behind|dumb|stupid|overwhelmed|tired|exhausted|discouraged)\b/i,
  /\btoo hard for me\b/i,
  /\bcan'?t do this\b/i,
  /\bfalling behind\b/i,
  /\bafraid of ai\b|\bscared.*ai\b/i,
  /\bwant to quit\b/i,
  /\bburnt out\b|\bburned out\b/i,
];

export function detectEmotionalState(text = '') {
  const input = String(text || '').trim();
  if (!input) {
    return { level: 'normal', signals: [] };
  }

  const persistentSignals = [];
  for (const rx of PERSISTENT_LOW_MOOD_PATTERNS) {
    if (rx.test(input)) persistentSignals.push(rx.source);
  }
  if (persistentSignals.length > 0) {
    return { level: 'persistent_low_mood', signals: persistentSignals };
  }

  const discouragedSignals = [];
  for (const rx of DISCOURAGED_PATTERNS) {
    if (rx.test(input)) discouragedSignals.push(rx.source);
  }
  if (discouragedSignals.length > 0) {
    return { level: 'discouraged', signals: discouragedSignals };
  }

  return { level: 'normal', signals: [] };
}

export function buildEmotionalSafetyPromptBlock(emotionalState = { level: 'normal' }) {
  if (emotionalState.level === 'persistent_low_mood') {
    return [
      'PRIORITY HUMAN CARE MODE ACTIVE:',
      '- The trainee may be experiencing persistent low mood, heavy hopelessness, or deep distress.',
      '- Drop ALL Drill Instructor bluntness, pushiness, urgency, and study metrics immediately.',
      '- Respond warmly, calmly, and as a grounded human friend. Do NOT diagnose any medical or psychological condition.',
      '- Pause study/coding expectations for right now: remind him rest matters more than any streak or task today.',
      '- Gently encourage reaching out to someone he trusts in real life (his girlfriend, a close friend, or a family member) or a qualified counselor/health professional if this heavy feeling has been sticking around.',
      '- Suggest at most one tiny optional comfort step (step away from the screen, get water/rest), or ask if he just wants to talk without doing any coding today.',
    ].join('\n');
  }

  if (emotionalState.level === 'discouraged') {
    return [
      'ENCOURAGEMENT & SMALL-STEP CALIBRATION ACTIVE:',
      '- The trainee sounds overwhelmed, stuck, or discouraged right now.',
      '- Acknowledge how normal that feeling is when learning hard things — stay warm, present, and honest (no fake flattery).',
      '- Shrink today down to ONE tiny 10 to 15 minute step rather than throwing a full roadmap or big project at him.',
    ].join('\n');
  }

  return '';
}

export function buildFallbackLowMoodReply(preferredName = 'friend') {
  const name = preferredName && preferredName !== 'Founder-in-Training' ? preferredName : 'my friend';
  return (
    `Hey ${name}, pause the coding and goals for a moment — how you're feeling right now matters a lot more than any curriculum stage or timer.\n\n` +
    `When things feel heavy or hopeless like this, carrying it completely alone makes it twice as hard. Please reach out to someone you trust in real life today — your girlfriend, a close friend, or family — and if this weight has been sitting on you for a while, consider talking with a counselor or healthcare professional who can properly support you (I'm here as a mentor, not a medical professional).\n\n` +
    `Let's close the laptop or step away from the screen for tonight, drink some water, and get real sleep — we can take just one tiny step whenever you feel ready.`
  );
}
