import crypto from 'node:crypto';

/**
 * Normalizes a question prompt into lowercase tokens while preserving core JS operators
 * so paraphrases and punctuation changes are detected reliably.
 */
export function normalizePromptText(text = '') {
  const spacedOps = String(text || '')
    .toLowerCase()
    .replace(/(!==|===|<=|>=|&&|\|\||=>|==|!=)/g, ' $1 ')
    .replace(/([+\-*/%<>])/g, ' $1 ')
    .replace(/[^a-z0-9_=!<>&|+\-*/%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return spacedOps;
}

/**
 * Deterministic SHA-256 fingerprint hash for a normalized prompt.
 */
export function computePromptHash(text = '') {
  const normalized = normalizePromptText(text);
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Extracts unique normalized word 3-grams (falling back to 2-grams/1-grams on short text).
 */
export function extractTokenTrigrams(text = '') {
  const normalized = normalizePromptText(text);
  if (!normalized) return [];
  const tokens = normalized.split(' ').filter(Boolean);
  if (tokens.length === 0) return [];
  if (tokens.length < 3) {
    return Array.from(new Set([tokens.join(' ')]));
  }
  const set = new Set();
  for (let i = 0; i <= tokens.length - 3; i += 1) {
    set.add(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`);
  }
  return Array.from(set);
}

/**
 * Computes Jaccard similarity |A ∩ B| / |A ∪ B| between two trigram collections.
 */
export function computeJaccardSimilarity(trigramsA = [], trigramsB = []) {
  const a = new Set(Array.isArray(trigramsA) ? trigramsA : []);
  const b = new Set(Array.isArray(trigramsB) ? trigramsB : []);
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Rejects exact SHA-256 prompt collisions OR high token-3-gram overlap (>= threshold).
 */
export function isDuplicateQuestion(
  candidatePrompt = '',
  existingFingerprints = [],
  threshold = 0.65
) {
  const normalizedPrompt = normalizePromptText(candidatePrompt);
  const normalizedHash = crypto.createHash('sha256').update(normalizedPrompt).digest('hex');
  const tokenTrigrams = extractTokenTrigrams(candidatePrompt);

  let maxSimilarity = 0;
  for (const fp of existingFingerprints || []) {
    if (!fp) continue;
    const fpHash = fp.normalizedHash || (fp.prompt ? computePromptHash(fp.prompt) : '');
    if (fpHash && fpHash === normalizedHash) {
      return {
        duplicate: true,
        reason: 'exact_hash',
        maxSimilarity: 1,
        normalizedHash,
        normalizedPrompt,
        tokenTrigrams,
      };
    }

    const fpTrigrams =
      Array.isArray(fp.tokenTrigrams) && fp.tokenTrigrams.length > 0
        ? fp.tokenTrigrams
        : fp.normalizedPrompt
        ? extractTokenTrigrams(fp.normalizedPrompt)
        : fp.prompt
        ? extractTokenTrigrams(fp.prompt)
        : [];

    const sim = computeJaccardSimilarity(tokenTrigrams, fpTrigrams);
    if (sim > maxSimilarity) maxSimilarity = sim;
    if (sim >= threshold) {
      return {
        duplicate: true,
        reason: 'trigram_similarity',
        maxSimilarity: sim,
        normalizedHash,
        normalizedPrompt,
        tokenTrigrams,
      };
    }
  }

  return {
    duplicate: false,
    reason: null,
    maxSimilarity,
    normalizedHash,
    normalizedPrompt,
    tokenTrigrams,
  };
}
