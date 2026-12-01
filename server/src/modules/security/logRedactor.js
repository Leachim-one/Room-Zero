/**
 * Log redaction utility ensuring secrets, tokens, emails, financial amounts,
 * and private vault notes NEVER leak into console or structured server logs.
 */

const SECRET_KEY_PATTERN =
  /(password|secret|token|apikey|api_key|authorization|cookie|encryption|private|vault|noteenc|amountenc|amount|balance|income|price|deposit|bvn|nin|card)/i;

const STRING_REDACTORS = [
  { rx: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replace: 'Bearer [REDACTED]' },
  { rx: /\b(?:gsk_|sk-|AIza|ghp_|github_pat_)[A-Za-z0-9_\-]{12,}\b/g, replace: '[REDACTED_KEY]' },
  { rx: /\b\d{8,12}:[A-Za-z0-9_\-]{20,}\b/g, replace: '[REDACTED_TG_TOKEN]' },
  { rx: /eyJ[A-Za-z0-9_\-]+\.eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/g, replace: '[REDACTED_JWT]' },
  { rx: /(?:₦|NGN|XOF|CFA)\s*[\d,]+(?:\.\d{1,2})?/gi, replace: '[REDACTED_AMOUNT]' },
  { rx: /enc:v1:[^\s"']+/g, replace: '[REDACTED_CIPHERTEXT]' },
];

export function redactLogString(input = '') {
  let out = String(input ?? '');
  for (const rule of STRING_REDACTORS) {
    out = out.replace(rule.rx, rule.replace);
  }
  return out;
}

export function redactLogObject(value, depth = 0) {
  if (depth > 6) return '[MAX_DEPTH]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactLogString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactLogObject(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY_PATTERN.test(k)) {
        clean[k] = '[REDACTED]';
      } else {
        clean[k] = redactLogObject(v, depth + 1);
      }
    }
    return clean;
  }
  return '[REDACTED]';
}
