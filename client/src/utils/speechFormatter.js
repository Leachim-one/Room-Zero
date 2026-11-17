/**
 * Pure speech text formatting & sanitization helpers for Body Forge Voice Coach.
 * Ensures every spoken utterance contains clean, natural English words with zero
 * markdown, emojis, symbol clusters, exercise IDs, or awkward abbreviations.
 */

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];

const TENS = [
  '', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
];

/**
 * Convert a finite number (integer up to 9999) into English words.
 * Standalone rep/countdown calls ('1'..'10') stay compact unless words are requested,
 * while durations, sets, and prose numbers render as full English words.
 */
export function numberToWords(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  if (num < 0) return `minus ${numberToWords(Math.abs(num))}`;

  if (!Number.isInteger(num)) {
    const [whole, frac] = String(num).split('.');
    const fracWords = frac.split('').map((d) => ONES[Number(d)] || d).join(' ');
    return `${numberToWords(Number(whole))} point ${fracWords}`.trim();
  }

  if (num < 20) return ONES[num];
  if (num < 100) {
    const ten = Math.floor(num / 10);
    const rem = num % 10;
    return rem === 0 ? TENS[ten] : `${TENS[ten]} ${ONES[rem]}`;
  }
  if (num < 1000) {
    const hundred = Math.floor(num / 100);
    const rem = num % 100;
    return rem === 0
      ? `${ONES[hundred]} hundred`
      : `${ONES[hundred]} hundred ${numberToWords(rem)}`;
  }
  if (num < 10000) {
    const thousand = Math.floor(num / 1000);
    const rem = num % 1000;
    return rem === 0
      ? `${numberToWords(thousand)} thousand`
      : `${numberToWords(thousand)} thousand ${numberToWords(rem)}`;
  }
  return String(num);
}

/**
 * Format rest/hold duration cleanly in spoken English words:
 * - Under 120 seconds: expressed as seconds ("sixty seconds", "ninety seconds")
 * - 120 seconds and over: expressed as minutes (and seconds if non-zero) ("two minutes", "two minutes and fifteen seconds")
 */
export function formatDurationWords(seconds) {
  const totalSec = Math.max(0, Math.round(Number(seconds) || 0));
  if (totalSec < 120) {
    const unit = totalSec === 1 ? 'second' : 'seconds';
    return `${numberToWords(totalSec)} ${unit}`;
  }
  const mins = Math.floor(totalSec / 60);
  const rem = totalSec % 60;
  const minUnit = mins === 1 ? 'minute' : 'minutes';
  const minPart = `${numberToWords(mins)} ${minUnit}`;
  if (rem === 0) return minPart;
  const secUnit = rem === 1 ? 'second' : 'seconds';
  return `${minPart} and ${numberToWords(rem)} ${secUnit}`;
}

/**
 * Format set/rep prescription cleanly ("three sets of twelve" or "three sets of thirty seconds").
 */
export function formatRepsSetsWords(sets, reps, isIsometric = false) {
  const s = Math.max(1, Math.round(Number(sets) || 1));
  const r = Math.max(1, Math.round(Number(reps) || 1));
  const setWord = s === 1 ? 'set' : 'sets';
  if (isIsometric) {
    return `${numberToWords(s)} ${setWord} of ${formatDurationWords(r)}`;
  }
  return `${numberToWords(s)} ${setWord} of ${numberToWords(r)}`;
}

/**
 * Sanitize arbitrary UI or cue text before passing it to SpeechSynthesis.
 * Strips markdown, emojis, snake_case IDs, symbols, tempo strings, ellipses,
 * expands "RPE" -> "effort", and converts duration/set tokens ("60s", "3x12") into words.
 */
export function sanitizeSpeechText(raw) {
  if (raw == null) return '';
  let text = String(raw);
  if (!text.trim()) return '';

  // Remove bracketed annotations/tier tags like [Step 1] or (Beginner Step 1)
  text = text.replace(/\[[^\]]*\]/g, ' ');

  // Remove emojis and symbol pictographs
  text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ');

  // Strip tempo patterns like "2-1-2-0", "1.2-0.5-1.7-0", or "tempo 2-1-2-0"
  text = text.replace(/\btempo\s*[:=]?\s*\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?){2,3}\b/gi, ' ');
  text = text.replace(/\b\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?){2,3}\b/g, ' ');

  // Remove snake_case identifiers (e.g. standard_pushup, plank_hold) or key prefixes
  text = text.replace(/\b[a-z]+(?:_[a-z0-9]+)+\b/gi, (match) => match.replace(/_/g, ' '));

  // Expand "3x12" / "3 × 12" patterns to spoken words
  text = text.replace(/\b(\d{1,2})\s*[x×]\s*(\d{1,3})\s*(s|sec|secs|seconds)?\b/gi, (_, s, r, unit) => {
    return formatRepsSetsWords(Number(s), Number(r), Boolean(unit));
  });

  // Expand explicit duration abbreviations like "60s", "90 sec", "2m", "2 min"
  text = text.replace(/\b(\d{1,4})\s*(?:s|sec|secs|seconds)\b/gi, (_, s) => formatDurationWords(Number(s)));
  text = text.replace(/\b(\d{1,3})\s*(?:m|min|mins|minutes)\b/gi, (_, m) => formatDurationWords(Number(m) * 60));

  // Replace terminology & symbols
  text = text
    .replace(/\bRPE\b/gi, 'effort')
    .replace(/\bROM\b/g, 'range of motion')
    .replace(/\bAMRAP\b/gi, 'as many reps as possible')
    .replace(/%/g, ' percent ')
    .replace(/&/g, ' and ')
    .replace(/\.{2,}|…/g, '. ')
    .replace(/[*_`#~^<>|\\]/g, ' ')
    .replace(/[·•→←↑↓=+]/g, ' ')
    .replace(/\s*\/\s*/g, ' or ');

  // Strip standalone long digits with attached punctuation/hyphens not needed in prose
  // Keep standalone integer tokens if caller intentionally passes "1".."10" as whole string.
  const trimmedRaw = text.trim();
  if (/^\d{1,3}$/.test(trimmedRaw)) {
    return trimmedRaw;
  }

  // Convert remaining multi-digit prose integers inside longer sentences if followed by reps/sets
  text = text.replace(/\b(\d{1,3})\s+(reps?|sets?)\b/gi, (_, n, unit) => `${numberToWords(Number(n))} ${unit}`);

  // Clean whitespace and punctuation spacing
  text = text
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([,.;!?]){2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}
