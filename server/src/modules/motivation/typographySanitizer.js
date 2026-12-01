/**
 * Strict Motivation & Telegram Typography Sanitizer (D5 / D6).
 * - Removes em dashes (—), en dashes (–) used as punctuation, spaced hyphens (" - "), and double hyphens ("--").
 * - Preserves legitimate in-word hyphens (e.g. well-being, day-to-day, push-ups, 5-minute, full-stack).
 */

export const FORBIDDEN_DASH_REGEX =
  /[\u2014\u2013]|--|\s+-\s+|(?:^|\s)-\s+|\s-(?=\s|$)/g;

/**
 * Cleans punctuation dashes while keeping legitimate in-word hyphens intact.
 */
export function sanitizeMotivationTypography(input = '', { stripBulletPrefix = false } = {}) {
  let text = String(input || '');
  if (!text) return '';

  // Normalize Windows newlines
  text = text.replace(/\r\n/g, '\n');

  // Protect numeric / time ranges written with an en dash or em dash (e.g. "20–30 minutes", "09:30–14:30")
  text = text.replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, '$1 to $2');

  // Replace spaced em dashes, en dashes, double hyphens, and spaced hyphens used as punctuation
  text = text.replace(/\s*[\u2014\u2013]\s*/g, ', ');
  text = text.replace(/\s*--+\s*/g, ', ');
  text = text.replace(/\s+-\s+/g, ', ');

  // Replace trailing or leading dash tokens per line if present
  if (stripBulletPrefix) {
    text = text.replace(/^\s*-\s+/gm, '');
  } else {
    text = text.replace(/(^|\n)\s*-\s+/g, '$1');
  }

  // Clean up accidental punctuation collisions like "., ", ",,", ":, ", "?, ", "!, "
  text = text
    .replace(/([.!?]),\s*/g, '$1 ')
    .replace(/([:;]),\s*/g, '$1 ')
    .replace(/,\s*,+/g, ',')
    .replace(/\(\s*,\s*/g, '(')
    .replace(/,\s*\)/g, ')');

  // Collapse multiple spaces within each line while keeping paragraph breaks
  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

/**
 * Returns an array of matches if any forbidden dash pattern remains in `input`.
 */
export function findForbiddenDashes(input = '') {
  const str = String(input || '');
  const matches = str.match(FORBIDDEN_DASH_REGEX);
  return matches ? [...matches] : [];
}

/**
 * Formats plain prose or multi-part messages into orderly paragraph / list blocks (D6)
 * with no raw typed "-" bullet lines and consistent sentence flow.
 */
export function splitIntoOrderlyBlocks(input = '') {
  const cleaned = sanitizeMotivationTypography(input, { stripBulletPrefix: true });
  if (!cleaned) return [];

  const rawLines = cleaned.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (rawLines.length > 1) {
    return rawLines.map((line) => ({ type: 'paragraph', text: line }));
  }

  // Single block: if it has >= 4 sentences, split into 2 balanced paragraphs for easier reading
  const single = rawLines[0] || '';
  const sentences = single.match(/[^.!?]+[.!?]+(?=\s|$)/g);
  if (sentences && sentences.length >= 4) {
    const mid = Math.ceil(sentences.length / 2);
    const p1 = sentences.slice(0, mid).join(' ').trim();
    const p2 = sentences.slice(mid).join(' ').trim();
    return [
      { type: 'paragraph', text: p1 },
      { type: 'paragraph', text: p2 },
    ].filter((b) => Boolean(b.text));
  }

  return single ? [{ type: 'paragraph', text: single }] : [];
}
