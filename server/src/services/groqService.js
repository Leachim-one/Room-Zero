import crypto from 'crypto';
import Groq from 'groq-sdk';
import { z } from 'zod';
import { env } from '../config/env.js';
import { aiGateway } from './aiGateway.service.js';
import { MENTOR_SYSTEM_PROMPT } from '../prompts/mentor.js';
import { DRILL_INSTRUCTOR_SYSTEM_PROMPT } from '../prompts/drillInstructor.js';
import { WRITING_GRADER_SYSTEM_PROMPT } from '../prompts/writingGrader.js';

const PLACEHOLDER_KEYS = new Set([
  '',
  'dummy_groq_api_key_for_local_development',
  'your_groq_api_key_here',
]);

/**
 * Removes any raw Groq API keys before strings enter logs, errors, or API responses.
 */
export function sanitizeSecrets(text = '') {
  return String(text || '').replace(/gsk_[a-zA-Z0-9_-]+/g, '[REDACTED_KEY]');
}

/**
 * Masks an API key so only prefix + last 4 chars are ever visible in diagnostics.
 */
export function maskGroqKey(key = '') {
  const clean = String(key || '').trim();
  if (!clean) return 'unconfigured';
  if (clean.length <= 10) return 'gsk_****';
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}

/**
 * Parses primary + optional comma-separated backup keys while preserving order & uniqueness.
 */
export function parseGroqKeys(primaryKey = '', extraKeysCsv = '') {
  const rawList = [
    String(primaryKey || '').trim(),
    ...String(extraKeysCsv || '')
      .split(',')
      .map((s) => s.trim()),
  ];

  const seen = new Set();
  const valid = [];
  for (const k of rawList) {
    if (!k || PLACEHOLDER_KEYS.has(k) || seen.has(k)) continue;
    seen.add(k);
    valid.push(k);
  }
  return valid;
}

/**
 * Per-feature model selection, token budgets, TTL caches, and timeouts.
 */
export function getGroqFeatureConfig(defaultModel = env.GROQ_MODEL, explicitFastModel = env.GROQ_FAST_MODEL) {
  const primary = defaultModel || 'openai/gpt-oss-120b';
  const fast =
    (explicitFastModel && explicitFastModel.trim()) ||
    (primary === 'openai/gpt-oss-120b' ? 'openai/gpt-oss-20b' : primary);

  return {
    instructor_debrief: {
      model: primary,
      maxTokens: 600,
      temperature: 0.55,
      cacheTtlMs: 10 * 60 * 1000,
      timeoutMs: 6000,
    },
    french_writing: {
      model: primary,
      maxTokens: 1200,
      temperature: 0.2,
      cacheTtlMs: 30 * 60 * 1000,
      timeoutMs: 8000,
    },
    dictation_story: {
      model: primary,
      maxTokens: 1600,
      temperature: 0.65,
      cacheTtlMs: 60 * 60 * 1000,
      timeoutMs: 10000,
    },
    word_meaning: {
      model: fast,
      maxTokens: 600,
      temperature: 0.2,
      cacheTtlMs: 24 * 60 * 60 * 1000,
      timeoutMs: 6000,
    },
    cs_grading: {
      model: primary,
      maxTokens: 1100,
      temperature: 0.2,
      cacheTtlMs: 15 * 60 * 1000,
      timeoutMs: 7000,
    },
    chess_review: {
      model: fast,
      maxTokens: 700,
      temperature: 0.3,
      cacheTtlMs: 60 * 60 * 1000,
      timeoutMs: 7000,
    },
    bodyweight_coach: {
      model: fast,
      maxTokens: 600,
      temperature: 0.3,
      cacheTtlMs: 15 * 60 * 1000,
      timeoutMs: 6000,
    },
    general_json: {
      model: primary,
      maxTokens: 1000,
      temperature: 0.2,
      cacheTtlMs: 15 * 60 * 1000,
      timeoutMs: 7000,
    },
    cs_mentor_chat: {
      model: primary,
      maxTokens: 2000,
      temperature: 0.45,
      cacheTtlMs: 0,
      timeoutMs: 25000,
    },
  };
}

/**
 * Estimates realistic daily Groq upstream call volume across all White Room modules.
 */
export const DAILY_CALL_VOLUME_ESTIMATE = {
  breakdown: {
    instructorDebriefs: 2,
    writingAndDictation: 5,
    wordMeaningLookups: 10,
    chessPostGameReviews: 2,
    bodyForgeAndCsReviews: 2,
  },
  estimatedRawCallsPerDay: 21,
  estimatedCachedUpstreamCallsPerDay: 11,
  extraKeysRequired: false,
  recommendation:
    'A single free Groq API key (typically >= 1,000-14,400 req/day depending on model) comfortably covers ~21 calls/day (~11 upstream after caching). Extra keys via GROQ_API_KEYS are only a secondary failover safety net.',
};

function normalizePromptMessages(messages = []) {
  return messages.map((m) => ({
    role: String(m.role || 'user').trim().toLowerCase(),
    content: String(m.content || '')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
}

function parseRetryAfterMs(error) {
  const headerVal =
    error?.headers?.['retry-after'] ??
    error?.headers?.['Retry-After'] ??
    error?.response?.headers?.['retry-after'] ??
    error?.response?.headers?.['Retry-After'];

  if (headerVal === undefined || headerVal === null) return null;
  const numeric = Number(headerVal);
  if (!Number.isNaN(numeric) && numeric >= 0) {
    return Math.min(30000, Math.round(numeric * 1000));
  }
  const parsedDate = Date.parse(String(headerVal));
  if (!Number.isNaN(parsedDate)) {
    return Math.min(30000, Math.max(0, parsedDate - Date.now()));
  }
  return null;
}

function isRetryableStatusError(error) {
  const status = error?.status ?? error?.statusCode ?? error?.response?.status;
  if (status === 429) return true;
  if (typeof status === 'number' && status >= 500 && status < 600) return true;
  if (error?.name === 'AbortError' || error?.code === 'ETIMEDOUT' || error?.code === 'ECONNRESET') {
    return true;
  }
  return false;
}

/**
 * Builds an isolated Groq resilience engine (dedupe -> cache -> backoff -> budgets -> key pool).
 */
export function createGroqResilienceEngine({
  keys = [],
  defaultModel = env.GROQ_MODEL,
  fastModel = env.GROQ_FAST_MODEL || env.GROQ_MODEL,
  clientFactory = (apiKey) => new Groq({ apiKey, maxRetries: 0 }),
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  nowFn = () => Date.now(),
  maxCacheEntries = 500,
  baseBackoffMs = 250,
  maxRetries = 3,
  keyCooldownMs = 30000,
} = {}) {
  const featureConfigs = getGroqFeatureConfig(defaultModel, fastModel);

  const keyPool = keys.map((k, index) => ({
    index,
    key: k,
    maskedKey: maskGroqKey(k),
    calls: 0,
    successes: 0,
    errors: 0,
    rateLimits: 0,
    cooldownUntil: 0,
    lastUsedAt: null,
    lastError: null,
    client: clientFactory(k),
  }));

  const inFlightRequests = new Map();
  const responseCache = new Map();

  const metrics = {
    totalRequests: 0,
    upstreamCalls: 0,
    cacheHits: 0,
    cacheMisses: 0,
    deduplicatedHits: 0,
    retriesAttempted: 0,
    failoverRotations: 0,
    byFeature: {},
  };

  function getActiveClient() {
    if (keyPool.length === 0) return null;
    const now = nowFn();
    const ready = keyPool.find((entry) => entry.cooldownUntil <= now);
    return (ready || keyPool[0]).client;
  }

  function pickAvailableKeyEntry(excludedIndices = new Set()) {
    if (keyPool.length === 0) return null;
    const now = nowFn();

    // First look for a ready key not in cooldown and not already excluded in this attempt chain
    const healthy = keyPool.find(
      (k) => k.cooldownUntil <= now && !excludedIndices.has(k.index)
    );
    if (healthy) return healthy;

    // Next try any ready key even if previously retried
    const anyReady = keyPool.find((k) => k.cooldownUntil <= now);
    if (anyReady) return anyReady;

    // All keys cooling down: pick the one expiring soonest
    const sorted = [...keyPool].sort((a, b) => a.cooldownUntil - b.cooldownUntil);
    return sorted[0];
  }

  function computeCacheKey({ feature, model, temperature, maxTokens, responseFormat, messages }) {
    const normalized = {
      feature,
      model,
      temperature,
      maxTokens,
      responseFormat: responseFormat || null,
      messages: normalizePromptMessages(messages),
    };
    return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
  }

  function setCacheEntry(key, value, ttlMs) {
    if (ttlMs <= 0) return;
    if (responseCache.size >= maxCacheEntries) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey !== undefined) responseCache.delete(oldestKey);
    }
    responseCache.set(key, {
      value,
      expiresAt: nowFn() + ttlMs,
      cachedAt: nowFn(),
    });
  }

  async function completeChat({
    feature = 'general_json',
    messages,
    model: overrideModel,
    temperature: overrideTemp,
    maxTokens: overrideMaxTokens,
    responseFormat = { type: 'json_object' },
    timeoutMs: overrideTimeoutMs,
    cacheTtlMs: overrideCacheTtlMs,
    skipCache = false,
  }) {
    if (keyPool.length === 0) {
      throw new Error('Groq client uninitialized (no valid GROQ_API_KEY configured).');
    }

    const budget = featureConfigs[feature] || featureConfigs.general_json;
    const model = overrideModel || budget.model;
    const temperature = overrideTemp ?? budget.temperature;
    const maxTokens = overrideMaxTokens ?? budget.maxTokens;
    const timeoutMs = overrideTimeoutMs ?? budget.timeoutMs;
    const cacheTtlMs = overrideCacheTtlMs ?? budget.cacheTtlMs;

    metrics.totalRequests += 1;
    metrics.byFeature[feature] = (metrics.byFeature[feature] || 0) + 1;

    const cacheKey = computeCacheKey({
      feature,
      model,
      temperature,
      maxTokens,
      responseFormat,
      messages,
    });

    // Priority 2: Server-side response cache check
    if (!skipCache) {
      const cached = responseCache.get(cacheKey);
      if (cached && cached.expiresAt > nowFn()) {
        metrics.cacheHits += 1;
        return {
          ...cached.value,
          cacheHit: true,
          deduplicated: false,
        };
      }
      if (cached) responseCache.delete(cacheKey);
    }
    metrics.cacheMisses += 1;

    // Priority 1: In-flight request deduplication
    if (inFlightRequests.has(cacheKey)) {
      metrics.deduplicatedHits += 1;
      const sharedResult = await inFlightRequests.get(cacheKey);
      return {
        ...sharedResult,
        deduplicated: true,
      };
    }

    const executionPromise = (async () => {
      const excludedIndices = new Set();
      let lastError = null;
      let previousKeyIndex = null;

      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        const keyEntry = pickAvailableKeyEntry(excludedIndices);
        if (!keyEntry) {
          throw new Error('No Groq API keys available.');
        }

        if (previousKeyIndex !== null && keyEntry.index !== previousKeyIndex) {
          metrics.failoverRotations += 1;
        }
        previousKeyIndex = keyEntry.index;

        // If the selected key is cooling down and we have to wait before using it (e.g. single-key mode)
        const now = nowFn();
        if (keyEntry.cooldownUntil > now && attempt > 0) {
          const remaining = Math.min(keyEntry.cooldownUntil - now, 10000);
          if (remaining > 0) {
            await sleepFn(remaining);
          }
        }

        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), timeoutMs);

        try {
          keyEntry.calls += 1;
          keyEntry.lastUsedAt = new Date(nowFn()).toISOString();
          metrics.upstreamCalls += 1;

          const requestBody = {
            messages,
            model,
            temperature,
            max_tokens: maxTokens,
          };
          if (responseFormat) {
            requestBody.response_format = responseFormat;
          }

          const chatCompletion = await keyEntry.client.chat.completions.create(
            requestBody,
            { signal: controller.signal }
          );

          clearTimeout(timerId);

          const content = chatCompletion?.choices?.[0]?.message?.content;
          if (!content) {
            throw new Error('Empty response received from Groq.');
          }

          keyEntry.successes += 1;
          keyEntry.cooldownUntil = 0;
          keyEntry.lastError = null;

          const payload = {
            content,
            model,
            keyMasked: keyEntry.maskedKey,
            cacheHit: false,
            deduplicated: false,
          };

          if (!skipCache) {
            setCacheEntry(cacheKey, payload, cacheTtlMs);
          }

          return payload;
        } catch (err) {
          clearTimeout(timerId);
          keyEntry.errors += 1;
          const safeMsg = sanitizeSecrets(err?.message || 'Groq upstream error');
          keyEntry.lastError = safeMsg;
          lastError = new Error(safeMsg);
          lastError.status = err?.status ?? err?.statusCode;

          const status = err?.status ?? err?.statusCode ?? err?.response?.status;
          const isRetryable = isRetryableStatusError(err);

          if (status === 429 || (typeof status === 'number' && status >= 500)) {
            const retryAfterMs = parseRetryAfterMs(err);
            const cooldownDuration = retryAfterMs !== null ? retryAfterMs : keyCooldownMs;
            keyEntry.cooldownUntil = nowFn() + cooldownDuration;
            if (status === 429) {
              keyEntry.rateLimits += 1;
            }
            excludedIndices.add(keyEntry.index);
          }

          if (!isRetryable || attempt >= maxRetries) {
            throw lastError;
          }

          metrics.retriesAttempted += 1;

          // Priority 5: If another healthy non-cooling key exists, rotate directly without sleeping long
          const readyAlternate = keyPool.find(
            (k) => k.index !== keyEntry.index && k.cooldownUntil <= nowFn()
          );
          if (!readyAlternate) {
            // Fast-fail immediately if this key hit daily TPD quota or demands a >15s cooldown (preventing 34s UI hangs)
            const isDailyQuotaLimit = /tokens per day|\bTPD\b/i.test(safeMsg);
            const retryAfterMs = parseRetryAfterMs(err);
            if (isDailyQuotaLimit || (retryAfterMs !== null && retryAfterMs > 15000)) {
              throw lastError;
            }
            // Priority 3: Exponential backoff with jitter, honouring short Retry-After windows
            const jitter = Math.floor(Math.random() * 100);
            const backoff =
              retryAfterMs !== null
                ? retryAfterMs
                : Math.min(10000, baseBackoffMs * Math.pow(2, attempt) + jitter);
            await sleepFn(backoff);
          }
        }
      }

      throw lastError || new Error('Groq request failed after retries.');
    })();

    inFlightRequests.set(cacheKey, executionPromise);
    try {
      return await executionPromise;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  }

  function getStats() {
    const now = nowFn();
    const totalLookups = metrics.cacheHits + metrics.cacheMisses;
    return {
      configuredKeysCount: keyPool.length,
      multiKeyRotationEnabled: keyPool.length > 1,
      cacheHitRatePct: totalLookups > 0 ? Math.round((metrics.cacheHits / totalLookups) * 1000) / 10 : 0,
      cacheSize: responseCache.size,
      inFlightCount: inFlightRequests.size,
      metrics: { ...metrics },
      dailyEstimate: DAILY_CALL_VOLUME_ESTIMATE,
      keys: keyPool.map((k) => ({
        slot: `Key #${k.index + 1}`,
        maskedKey: k.maskedKey,
        calls: k.calls,
        successes: k.successes,
        errors: k.errors,
        rateLimits: k.rateLimits,
        inCooldown: k.cooldownUntil > now,
        cooldownRemainingSec: k.cooldownUntil > now ? Math.ceil((k.cooldownUntil - now) / 1000) : 0,
        lastUsedAt: k.lastUsedAt,
        lastError: k.lastError ? sanitizeSecrets(k.lastError) : null,
      })),
    };
  }

  function clearCache() {
    responseCache.clear();
  }

  /**
   * Executes a single tool-capable Groq completion through the pooled key manager
   * with fast-fail TPD checks, Retry-After backoff, and clean key rotation.
   */
  async function completeWithTools({
    feature = 'cs_mentor_chat',
    messages,
    tools = [],
    toolChoice = 'auto',
    model: overrideModel,
    temperature: overrideTemp,
    maxTokens: overrideMaxTokens,
    timeoutMs: overrideTimeoutMs,
  }) {
    if (keyPool.length === 0) {
      throw new Error('Groq client uninitialized (no valid GROQ_API_KEY configured).');
    }
    const budget = featureConfigs[feature] || featureConfigs.cs_mentor_chat || featureConfigs.general_json;
    const model = overrideModel || budget.model;
    const temperature = overrideTemp ?? 0.25;
    const maxTokens = overrideMaxTokens ?? budget.maxTokens;
    const timeoutMs = overrideTimeoutMs ?? budget.timeoutMs;
    const excludedIndices = new Set();
    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const keyEntry = pickAvailableKeyEntry(excludedIndices);
      if (!keyEntry) throw new Error('No Groq API keys available.');

      const now = nowFn();
      if (keyEntry.cooldownUntil > now && attempt > 0) {
        const remaining = Math.min(keyEntry.cooldownUntil - now, 10000);
        if (remaining > 0) await sleepFn(remaining);
      }

      const controller = new AbortController();
      const timerId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        keyEntry.calls += 1;
        keyEntry.lastUsedAt = new Date(nowFn()).toISOString();
        metrics.upstreamCalls += 1;

        const body = {
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
        };
        if (Array.isArray(tools) && tools.length > 0) {
          body.tools = tools;
          body.tool_choice = toolChoice;
        }

        const resp = await keyEntry.client.chat.completions.create(body, {
          signal: controller.signal,
        });
        clearTimeout(timerId);

        const msg = resp?.choices?.[0]?.message || {};
        keyEntry.successes += 1;
        keyEntry.cooldownUntil = 0;
        keyEntry.lastError = null;

        return {
          message: msg,
          content: msg.content || '',
          toolCalls: Array.isArray(msg.tool_calls) ? msg.tool_calls : [],
          finishReason: resp?.choices?.[0]?.finish_reason || null,
          model,
        };
      } catch (err) {
        clearTimeout(timerId);
        keyEntry.errors += 1;
        const safeMsg = sanitizeSecrets(err?.message || 'Groq tool call error');
        keyEntry.lastError = safeMsg;
        lastError = new Error(safeMsg);
        lastError.status = err?.status ?? err?.statusCode ?? err?.response?.status;

        const status = lastError.status;
        const retryable = isRetryableStatusError(err);
        if (status === 429 || (typeof status === 'number' && status >= 500)) {
          const retryAfterMs = parseRetryAfterMs(err);
          keyEntry.cooldownUntil = nowFn() + (retryAfterMs !== null ? retryAfterMs : keyCooldownMs);
          if (status === 429) keyEntry.rateLimits += 1;
          excludedIndices.add(keyEntry.index);
        }

        if (!retryable || attempt >= maxRetries) throw lastError;

        metrics.retriesAttempted += 1;
        const readyAlternate = keyPool.find((k) => k.index !== keyEntry.index && k.cooldownUntil <= nowFn());
        if (!readyAlternate) {
          const isDailyQuotaLimit = /tokens per day|\bTPD\b/i.test(safeMsg);
          const retryAfterMs = parseRetryAfterMs(err);
          if (isDailyQuotaLimit || (retryAfterMs !== null && retryAfterMs > 5000) || retryAfterMs === null && attempt >= 1) {
            throw lastError;
          }
          const jitter = Math.floor(Math.random() * 100);
          const backoff =
            retryAfterMs !== null
              ? retryAfterMs
              : Math.min(2000, baseBackoffMs * Math.pow(2, attempt) + jitter);
          await sleepFn(backoff);
        }
      }
    }
    throw lastError || new Error('Groq tool completion failed.');
  }

  /**
   * Streams tokens from Groq chat completions through the pooled key manager.
   */
  async function streamChat({
    feature = 'cs_mentor_chat',
    messages,
    model: overrideModel,
    temperature: overrideTemp,
    maxTokens: overrideMaxTokens,
    onDelta,
    signal,
  }) {
    if (keyPool.length === 0) {
      throw new Error('Groq client uninitialized (no valid GROQ_API_KEY configured).');
    }
    const budget = featureConfigs[feature] || featureConfigs.cs_mentor_chat || featureConfigs.general_json;
    const model = overrideModel || budget.model;
    const temperature = overrideTemp ?? budget.temperature;
    const maxTokens = overrideMaxTokens ?? budget.maxTokens;
    const excludedIndices = new Set();
    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const keyEntry = pickAvailableKeyEntry(excludedIndices);
      if (!keyEntry) throw new Error('No Groq API keys available.');

      const now = nowFn();
      if (keyEntry.cooldownUntil > now && attempt > 0) {
        const remaining = Math.min(keyEntry.cooldownUntil - now, 10000);
        if (remaining > 0) await sleepFn(remaining);
      }

      keyEntry.calls += 1;
      keyEntry.lastUsedAt = new Date(nowFn()).toISOString();
      metrics.upstreamCalls += 1;
      let fullText = '';

      try {
        const stream = await keyEntry.client.chat.completions.create(
          {
            model,
            messages,
            temperature,
            max_tokens: maxTokens,
            stream: true,
          },
          signal ? { signal } : undefined
        );

        for await (const chunk of stream) {
          if (signal?.aborted) break;
          const delta = chunk?.choices?.[0]?.delta?.content || '';
          if (delta) {
            fullText += delta;
            if (typeof onDelta === 'function') {
              await onDelta(delta, fullText);
            }
          }
        }

        keyEntry.successes += 1;
        keyEntry.cooldownUntil = 0;
        keyEntry.lastError = null;
        return { content: fullText, model };
      } catch (err) {
        if (signal?.aborted) throw err;
        keyEntry.errors += 1;
        const safeMsg = sanitizeSecrets(err?.message || 'Stream error');
        keyEntry.lastError = safeMsg;
        lastError = new Error(safeMsg);
        lastError.status = err?.status ?? err?.statusCode ?? err?.response?.status;
        excludedIndices.add(keyEntry.index);

        const status = lastError.status;
        const retryable = isRetryableStatusError(err);
        if (status === 429 || (typeof status === 'number' && status >= 500)) {
          const retryAfterMs = parseRetryAfterMs(err);
          keyEntry.cooldownUntil = nowFn() + (retryAfterMs !== null ? retryAfterMs : keyCooldownMs);
          if (status === 429) keyEntry.rateLimits += 1;
        }

        if (!retryable || attempt >= maxRetries) {
          throw lastError;
        }

        metrics.retriesAttempted += 1;
        const readyAlternate = keyPool.find((k) => k.index !== keyEntry.index && k.cooldownUntil <= nowFn());
        if (!readyAlternate) {
          const isDailyQuotaLimit = /tokens per day|\bTPD\b/i.test(safeMsg);
          const retryAfterMs = parseRetryAfterMs(err);
          if (isDailyQuotaLimit || (retryAfterMs !== null && retryAfterMs > 5000) || retryAfterMs === null && attempt >= 1) {
            throw lastError;
          }
          const jitter = Math.floor(Math.random() * 100);
          const backoff =
            retryAfterMs !== null
              ? retryAfterMs
              : Math.min(2000, baseBackoffMs * Math.pow(2, attempt) + jitter);
          await sleepFn(backoff);
        }
      }
    }

    throw lastError || new Error('Groq stream request failed.');
  }

  return {
    completeChat,
    completeWithTools,
    streamChat,
    getActiveClient,
    getStats,
    clearCache,
    featureConfigs,
  };
}

// Singleton default engine wired from environment & unified aiGateway
const configuredKeys = parseGroqKeys(env.GROQ_API_KEY, env.GROQ_API_KEYS);
const defaultEngine = createGroqResilienceEngine({ keys: configuredKeys });
const featureBudgetDefaults = getGroqFeatureConfig(env.GROQ_MODEL, env.GROQ_FAST_MODEL);

export const getGroqClient = () => defaultEngine.getActiveClient();
export const getGroqObservabilityStats = () => ({
  ...defaultEngine.getStats(),
  gateway: aiGateway.getHealth(),
});
export const resetGroqCache = () => {
  defaultEngine.clearCache();
  aiGateway.clearCache();
};

export const streamGroqChat = async (opts = {}) => {
  if (!env.AI_GATEWAY_ENABLED) return defaultEngine.streamChat(opts);
  const budget = featureBudgetDefaults[opts.feature] || featureBudgetDefaults.cs_mentor_chat;
  return aiGateway.executeWithFailover({
    feature: opts.feature || 'cs_mentor_chat',
    messages: opts.messages || [],
    temperature: opts.temperature ?? budget.temperature,
    maxTokens: opts.maxTokens ?? budget.maxTokens,
    stream: true,
    onDelta: opts.onDelta,
    signal: opts.signal,
  });
};

export const completeGroqWithTools = async (opts = {}) => {
  if (!env.AI_GATEWAY_ENABLED) return defaultEngine.completeWithTools(opts);
  const budget = featureBudgetDefaults[opts.feature] || featureBudgetDefaults.cs_mentor_chat;
  return aiGateway.executeWithFailover({
    feature: opts.feature || 'cs_mentor_chat',
    messages: opts.messages || [],
    tools: opts.tools || [],
    toolChoice: opts.toolChoice || 'auto',
    temperature: opts.temperature ?? 0.25,
    maxTokens: opts.maxTokens ?? budget.maxTokens,
    signal: opts.signal,
  });
};

/**
 * Live ping helper routed through the multi-model AI Gateway so diagnostics
 * accurately reflect active routes, failover, and sanitized health states.
 */
export const pingGroqHealth = async () => {
  const start = Date.now();
  const result = env.AI_GATEWAY_ENABLED
    ? await aiGateway.executeWithFailover({
        feature: 'word_meaning',
        maxTokens: 120,
        skipCache: true,
        messages: [{ role: 'user', content: 'Say OK' }],
      })
    : await defaultEngine.completeChat({
        feature: 'general_json',
        model: env.GROQ_MODEL,
        responseFormat: null,
        maxTokens: 120,
        timeoutMs: 6000,
        skipCache: true,
        messages: [{ role: 'user', content: 'Say OK' }],
      });
  return {
    ok: true,
    model: result.model,
    routeId: result.routeId || result.model,
    failoverUsed: Boolean(result.failoverUsed),
    latencyMs: Date.now() - start,
    response: String(result.content || '').trim() || 'OK',
  };
};

// Zod validation schema for instructor output
export const instructorResponseSchema = z.object({
  mentor: z.string().min(1, 'Mentor feedback cannot be empty'),
  drill: z.string().min(1, 'Drill Instructor feedback cannot be empty'),
});

// Zod validation schema for writing grader output
export const writingGradeSchema = z.object({
  score: z.number().min(0).max(100),
  wordUsage: z
    .array(
      z.object({
        word: z.string(),
        usedCorrectly: z.boolean(),
        note: z.string(),
      })
    )
    .optional()
    .default([]),
  corrections: z.array(
    z.object({
      original: z.string(),
      fixed: z.string(),
      reason: z.string(),
    })
  ),
  strengths: z.array(z.string()).optional().default([]),
  rewrite: z.string().optional().default(''),
});

/**
 * Requests structured dual-instructor feedback from Groq through the resilience layer.
 */
export const requestInstructorFeedback = async (facts) => {
  const promptMessage = `
You must evaluate the following session telemetry and output a single JSON object with keys "mentor" and "drill".
Each value must be AT MOST 2 CONCISE SENTENCES strictly adhering to your defined persona and safety rules.

Session Facts:
${JSON.stringify(facts, null, 2)}

Output format:
{
  "mentor": "Max 2 sentences from The Mentor.",
  "drill": "Max 2 sentences from The Drill Instructor."
}
`;

  const msgs = [
    {
      role: 'system',
      content: `${MENTOR_SYSTEM_PROMPT}\n\n---\n\n${DRILL_INSTRUCTOR_SYSTEM_PROMPT}`,
    },
    {
      role: 'user',
      content: promptMessage,
    },
  ];
  const result = env.AI_GATEWAY_ENABLED
    ? await aiGateway.executeWithFailover({
        feature: 'instructor_debrief',
        messages: msgs,
        temperature: 0.55,
        maxTokens: 600,
        responseFormat: { type: 'json_object' },
        cacheTtlMs: 10 * 60 * 1000,
      })
    : await defaultEngine.completeChat({
        feature: 'instructor_debrief',
        messages: msgs,
      });

  const cleanJson = String(result.content || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  const parsedJson = JSON.parse(cleanJson);
  const validated = instructorResponseSchema.parse(parsedJson);

  return {
    ...validated,
    model: result.model,
    isFallback: false,
    cacheHit: result.cacheHit,
  };
};

/**
 * Requests structured French writing grading and orthographic analysis through the resilience layer.
 */
export const requestWritingGrade = async ({
  promptText,
  requiredWords = [],
  targetWords = [],
  tenseLabel = '',
  minWords = 15,
  studentText,
}) => {
  const targetListStr =
    Array.isArray(targetWords) && targetWords.length > 0
      ? targetWords
          .map((t) =>
            typeof t === 'string'
              ? t
              : `${t.word} (${t.partOfSpeech || 'word'}: ${t.english || ''})`
          )
          .join('; ')
      : 'None';

  const promptMessage = `
Evaluate the following student submission against the prompt and requirements.

PROMPT:
${promptText}

TARGET TENSE / GRAMMAR FOCUS: ${tenseLabel || 'Natural French matching the prompt'}
MINIMUM WORDS REQUIRED: ${minWords}
MANDATORY EXPRESSIONS: ${requiredWords.length > 0 ? requiredWords.join(', ') : 'None'}
3 TARGET VOCABULARY WORDS TO WEAVE NATURALLY INTO THE TEXT: ${targetListStr}

STUDENT SUBMISSION:
"""
${studentText}
"""

Evaluate strictly for French orthography, accents, verb forms, tense control, agreement, and natural contextual usage of the 3 target words.
Explain all correction reasons and wordUsage notes IN ENGLISH.
Output ONLY a single valid JSON object matching the required schema.
`;

  const msgs = [
    {
      role: 'system',
      content: WRITING_GRADER_SYSTEM_PROMPT,
    },
    {
      role: 'user',
      content: promptMessage,
    },
  ];
  const result = env.AI_GATEWAY_ENABLED
    ? await aiGateway.executeWithFailover({
        feature: 'french_writing',
        messages: msgs,
        temperature: 0.2,
        maxTokens: 1200,
        responseFormat: { type: 'json_object' },
        cacheTtlMs: 30 * 60 * 1000,
      })
    : await defaultEngine.completeChat({
        feature: 'french_writing',
        messages: msgs,
      });

  const cleanJson = String(result.content || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  const parsedJson = JSON.parse(cleanJson);
  const validated = writingGradeSchema.parse(parsedJson);

  return {
    ...validated,
    model: result.model,
    isFallback: false,
    cacheHit: result.cacheHit,
  };
};

/**
 * General helper to request and parse JSON from Groq through the resilience layer.
 */
export const callGroqJson = async ({
  feature = 'general_json',
  systemPrompt,
  userPrompt,
  temperature,
  maxTokens,
  timeoutMs,
  skipCache = false,
}) => {
  const budget = featureBudgetDefaults[feature] || featureBudgetDefaults.general_json;
  const result = env.AI_GATEWAY_ENABLED
    ? await aiGateway.executeWithFailover({
        feature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: temperature ?? budget.temperature,
        maxTokens: maxTokens ?? budget.maxTokens,
        responseFormat: { type: 'json_object' },
        cacheTtlMs: budget.cacheTtlMs,
        skipCache,
      })
    : await defaultEngine.completeChat({
        feature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature,
        maxTokens,
        timeoutMs,
        skipCache,
      });

  const cleanJson = String(result.content || '')
    .replace(/^```json\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const parsed = JSON.parse(cleanJson);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    Object.defineProperty(parsed, '_groqMeta', {
      value: {
        model: result.model,
        routeId: result.routeId || result.model,
        failoverUsed: Boolean(result.failoverUsed),
        userNotice: result.userNotice || null,
        cacheHit: Boolean(result.cacheHit),
        deduplicated: Boolean(result.deduplicated),
      },
      enumerable: false,
    });
  }
  return parsed;
};

/**
 * Vision-capable Groq inspection helper (for uploaded build screenshots / extracted video keyframes).
 * Uses `env.GROQ_VISION_MODEL` or `meta-llama/llama-4-scout-17b-16e-instruct`; callers handle fallback cleanly.
 */
export const callGroqVision = async ({
  systemPrompt,
  textPrompt,
  imageDataUrls = [],
  maxTokens = 900,
  timeoutMs = 14000,
}) => {
  const client = defaultEngine.getActiveClient();
  if (!client || !Array.isArray(imageDataUrls) || imageDataUrls.length === 0) {
    throw new Error('Vision client or images unavailable.');
  }

  const visionModel =
    process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct';

  const contentParts = [{ type: 'text', text: textPrompt }];
  for (const dataUrl of imageDataUrls.slice(0, 3)) {
    contentParts.push({
      type: 'image_url',
      image_url: { url: dataUrl },
    });
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const completion = await client.chat.completions.create(
      {
        model: visionModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: contentParts },
        ],
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
      },
      { signal: controller.signal }
    );
    clearTimeout(timerId);
    const raw = completion?.choices?.[0]?.message?.content;
    if (!raw) throw new Error('Empty vision response.');
    return {
      parsed: JSON.parse(raw),
      model: visionModel,
    };
  } catch (err) {
    clearTimeout(timerId);
    throw new Error(sanitizeSecrets(err?.message || 'Groq vision error'));
  }
};
