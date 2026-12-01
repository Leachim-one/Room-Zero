/**
 * Client-side Motivation Typography Sanitizer (mirrors server sanitizer for D4–D6).
 */

export const FORBIDDEN_DASH_REGEX =
  /[\u2014\u2013]|--|\s+-\s+|(?:^|\s)-\s+|\s-(?=\s|$)/g;

export function sanitizeMotivationTypography(input = '', { stripBulletPrefix = false } = {}) {
  let text = String(input || '');
  if (!text) return '';

  text = text.replace(/\r\n/g, '\n');
  text = text.replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, '$1 to $2');
  text = text.replace(/\s*[\u2014\u2013]\s*/g, ', ');
  text = text.replace(/\s*--+\s*/g, ', ');
  text = text.replace(/\s+-\s+/g, ', ');

  if (stripBulletPrefix) {
    text = text.replace(/^\s*-\s+/gm, '');
  } else {
    text = text.replace(/(^|\n)\s*-\s+/g, '$1');
  }

  text = text
    .replace(/([.!?]),\s*/g, '$1 ')
    .replace(/([:;]),\s*/g, '$1 ')
    .replace(/,\s*,+/g, ',')
    .replace(/\(\s*,\s*/g, '(')
    .replace(/,\s*\)/g, ')');

  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

export function findForbiddenDashes(input = '') {
  const str = String(input || '');
  const matches = str.match(FORBIDDEN_DASH_REGEX);
  return matches ? [...matches] : [];
}

export function splitIntoOrderlyBlocks(input = '') {
  const cleaned = sanitizeMotivationTypography(input, { stripBulletPrefix: true });
  if (!cleaned) return [];

  const rawLines = cleaned.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (rawLines.length > 1) {
    return rawLines.map((line) => ({ type: 'paragraph', text: line }));
  }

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
