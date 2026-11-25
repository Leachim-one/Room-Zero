import crypto from 'node:crypto';
import Groq from 'groq-sdk';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  buildGatewayRoutesConfig,
  FEATURE_TO_GATEWAY_PURPOSE,
  FRIENDLY_FAILOVER_NOTICE,
  FRIENDLY_ALL_ROUTES_DOWN_NOTICE,
} from '../config/aiGatewayConfig.js';

export { FRIENDLY_FAILOVER_NOTICE, FRIENDLY_ALL_ROUTES_DOWN_NOTICE };

const PLACEHOLDER_KEYS = new Set([
  '',
  'dummy_groq_api_key_for_local_development',
  'your_groq_api_key_here',
]);

export function sanitizeAiSecrets(text = '') {
  return String(text || '')
    .replace(/gsk_[a-zA-Z0-9_-]+/g, '[REDACTED_KEY]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/sk-or-v1-[a-zA-Z0-9_-]+/g, '[REDACTED_OR_KEY]');
}

export function parseGroqKeyList(primaryKey = '', extraKeysCsv = '') {
  const raw = [
    String(primaryKey || '').trim(),
    ...String(extraKeysCsv || '')
      .split(',')
      .map((s) => s.trim()),
  ];
  const seen = new Set();
  const valid = [];
  for (const k of raw) {
    if (!k || PLACEHOLDER_KEYS.has(k) || seen.has(k)) continue;
    seen.add(k);
    valid.push(k);
  }
  return valid;
}

/**
 * Parses Retry-After and Groq `x-ratelimit-reset-*` duration headers (`45`, `1m12s`, `500ms`, or HTTP date).
 */
export function parseRateLimitResetMs(error, nowMs = Date.now()) {
  const headers = error?.headers || error?.response?.headers || {};
  const getHeader = (name) => {
    if (typeof headers?.get === 'function') return headers.get(name);
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers || {})) {
      if (String(k).toLowerCase() === lower) return v;
    }
    return undefined;
  };

  const candidates = [
    getHeader('retry-after'),
    getHeader('x-ratelimit-reset-requests'),
    getHeader('x-ratelimit-reset-tokens'),
  ];

  let maxMs = null;
  for (const val of candidates) {
    if (val === undefined || val === null || val === '') continue;
    const str = String(val).trim();
    if (/^\d+(\.\d+)?$/.test(str)) {
      const ms = Math.min(120000, Math.round(Number(str) * 1000));
      maxMs = maxMs === null ? ms : Math.max(maxMs, ms);
      continue;
    }
    // Parse Groq durations like "1m2.5s", "45s", "300ms"
    if (/^(\d+h)?(\d+m(?!s))?(\d+(?:\.\d+)?s)?(\d+ms)?$/i.test(str)) {
      let ms = 0;
      const hM = /(\d+)h/i.exec(str);
      const mM = /(\d+)m(?!s)/i.exec(str);
      const sM = /(\d+(?:\.\d+)?)s/i.exec(str);
      const msM = /(\d+)ms/i.exec(str);
      if (hM) ms += Number(hM[1]) * 3600000;
      if (mM) ms += Number(mM[1]) * 60000;
      if (sM) ms += Math.round(Number(sM[1]) * 1000);
      if (msM) ms += Number(msM[1]);
      if (ms > 0) {
        ms = Math.min(120000, ms);
        maxMs = maxMs === null ? ms : Math.max(maxMs, ms);
      }
      continue;
    }
    const parsedDate = Date.parse(str);
    if (!Number.isNaN(parsedDate)) {
      const ms = Math.min(120000, Math.max(0, parsedDate - nowMs));
      maxMs = maxMs === null ? ms : Math.max(maxMs, ms);
    }
  }
  return maxMs;
}

export function classifyUpstreamFailure(error) {
  const status = error?.status ?? error?.statusCode ?? error?.response?.status ?? null;
  const msg = String(error?.message || '');
  if (status === 429 || /rate limit|too many requests|\b429\b|\bTPD\b|\bTPM\b|\bRPM\b/i.test(msg)) {
    return { kind: 'rate_limit', status: 429, shouldCooldown: true };
  }
  if (status === 404 || /model.*not.*found|does not exist|decommissioned/i.test(msg)) {
    return { kind: 'model_not_found', status: 404, shouldCooldown: true };
  }
  if (
    error?.name === 'AbortError' ||
    error?.code === 'ETIMEDOUT' ||
    error?.code === 'ECONNRESET' ||
    /timed out|timeout|aborted/i.test(msg)
  ) {
    return { kind: 'timeout', status: 504, shouldCooldown: true };
  }
  if (status === 400 && /tool|function|schema|tool_use_failed/i.test(msg)) {
    return { kind: 'tool_call_error', status: 400, shouldCooldown: true };
  }
  if (typeof status === 'number' && status >= 500 && status < 600) {
    return { kind: 'server_error', status, shouldCooldown: true };
  }
  return { kind: 'other_error', status: status || 500, shouldCooldown: false };
}

/**
 * Compacts message history within a character/token budget by summarizing older middle turns
 * while always keeping the system prompt and the most recent turns verbatim.
 */
export function compactMessagesToBudget(messages = [], maxChars = 14000) {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const totalChars = messages.reduce((sum, m) => sum + String(m?.content || '').length, 0);
  if (totalChars <= maxChars || messages.length <= 4) {
    return messages;
  }

  const systemMsgs = messages.filter((m) => m.role === 'system');
  const nonSystem = messages.filter((m) => m.role !== 'system');
  if (nonSystem.length <= 4) return messages;

  const recentCount = Math.min(6, nonSystem.length);
  const older = nonSystem.slice(0, nonSystem.length - recentCount);
  const recent = nonSystem.slice(nonSystem.length - recentCount);

  const summaryLines = older
    .slice(-8)
    .map((m) => `- ${m.role === 'user' ? 'Learner' : 'Mentor'}: ${String(m.content || '').replace(/\s+/g, ' ').slice(0, 140)}`);

  const compacted = [
    ...systemMsgs.map((s) => ({
      ...s,
      content: String(s.content || '').slice(0, Math.max(3000, maxChars - 3500)),
    })),
    {
      role: 'system',
      content: `=== COMPACTED EARLIER TURNS ===\n${summaryLines.join('\n')}`,
    },
    ...recent,
  ];
  return compacted;
}

const jsonActionProtocolSchema = z.object({
  actions: z
    .array(
      z.object({
        tool: z.string().min(1),
        args: z.record(z.any()).optional().default({}),
      })
    )
    .optional()
    .default([]),
  reply: z.string().optional().default(''),
});

export class AiGatewayExhaustedError extends Error {
  constructor(technicalReason = 'All AI routes unavailable', routeErrors = []) {
    super(FRIENDLY_ALL_ROUTES_DOWN_NOTICE);
    this.name = 'AiGatewayExhaustedError';
    this.userMessage = FRIENDLY_ALL_ROUTES_DOWN_NOTICE;
    this.technicalReason = sanitizeAiSecrets(technicalReason);
    this.routeErrors = routeErrors;
    this.statusCode = 503;
  }
}

function estimateTokens(messages = [], maxTokens = 800) {
  const chars = messages.reduce((sum, m) => sum + String(m?.content || '').length, 0);
  return Math.ceil(chars / 4) + Math.min(2000, Number(maxTokens) || 500);
}

/**
 * Unified server-side AI Gateway factory supporting:
 * - Multi-model / multi-provider ordered routes & automatic failover
 * - Per-route circuit breakers & token buckets
 * - Retry-After / Groq rate-limit header awareness
 * - Request deduplication & deterministic LRU response cache
 * - Normalized native tool calling with automatic validated JSON Action Protocol fallback
 */
export function createAiGateway({
  routesByPurpose = null,
  groqKeys = null,
  geminiKey = env.GEMINI_API_KEY || '',
  openrouterKey = env.OPENROUTER_API_KEY || '',
  cerebrasKey = env.CEREBRAS_API_KEY || '',
  groqClientFactory = (apiKey) => new Groq({ apiKey, maxRetries: 0 }),
  fetchImpl = fetch,
  providerInvoker = null, // Custom mockable invoker for deterministic tests
  nowFn = () => Date.now(),
  maxCacheEntries = 500,
} = {}) {
  const effectiveGroqKeys = Array.isArray(groqKeys)
    ? groqKeys
    : parseGroqKeyList(env.GROQ_API_KEY, env.GROQ_API_KEYS);

  const routesConfig =
    routesByPurpose ||
    buildGatewayRoutesConfig({
      groqPrimaryModel: env.GROQ_MODEL || 'openai/gpt-oss-120b',
      groqFastModel: env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b',
      geminiKey,
      openrouterKey,
      cerebrasKey,
    });

  const groqClients = effectiveGroqKeys.map((apiKey, index) => ({
    index,
    apiKey,
    client: groqClientFactory(apiKey),
  }));
  let groqKeyCursor = 0;

  // Initialize shared per-route circuit breaker & token-bucket state across purposes
  const routeStates = new Map();
  for (const purposeList of Object.values(routesConfig)) {
    for (const r of purposeList) {
      if (!routeStates.has(r.id)) {
        routeStates.set(r.id, {
          ...r,
          circuitState: 'closed', // 'closed' | 'open' | 'half_open'
          cooldownUntil: 0,
          calls: 0,
          successes: 0,
          errors: 0,
          rateLimits: 0,
          failoversTriggered: 0,
          consecutiveFailures: 0,
          windowStartedAt: nowFn(),
          windowRequests: 0,
          windowTokens: 0,
          lastUsedAt: null,
          lastSuccessAt: null,
          lastError: null,
          lastErrorKind: null,
        });
      }
    }
  }

  const inFlight = new Map();
  const responseCache = new Map();
  const metrics = {
    totalRequests: 0,
    upstreamCalls: 0,
    cacheHits: 0,
    cacheMisses: 0,
    deduplicatedHits: 0,
    failoverCount: 0,
    exhaustedCount: 0,
    jsonActionFallbackCount: 0,
  };

  function resolvePurpose(feature = 'general_json', purposeOverride = null) {
    if (purposeOverride && routesConfig[purposeOverride]) return purposeOverride;
    return FEATURE_TO_GATEWAY_PURPOSE[feature] || 'json_strict';
  }

  function refreshTokenBucket(st, now) {
    if (now - st.windowStartedAt >= 60000) {
      st.windowStartedAt = now;
      st.windowRequests = 0;
      st.windowTokens = 0;
    }
    if (st.circuitState === 'open' && st.cooldownUntil <= now) {
      st.circuitState = 'half_open';
    }
  }

  function hasCapacity(st, estTokens, now) {
    refreshTokenBucket(st, now);
    if (st.cooldownUntil > now) return false;
    if (st.rpmLimit && st.windowRequests >= st.rpmLimit) return false;
    if (st.tpmLimit && st.windowTokens + estTokens > st.tpmLimit && st.windowRequests > 0) {
      return false;
    }
    return true;
  }

  function tripCooldown(st, failureInfo, error, now) {
    const resetMs = parseRateLimitResetMs(error, now);
    const baseCd = Number(st.defaultCooldownMs || 30000);
    const duration =
      failureInfo.kind === 'tool_call_error'
        ? 5000 // Don't block a model for 45s just because one tool schema failed; allow quick retry cleanly
        : resetMs !== null
        ? Math.max(1000, resetMs)
        : Math.min(120000, baseCd * Math.min(3, Math.max(1, st.consecutiveFailures)));

    st.cooldownUntil = now + duration;
    st.circuitState = 'open';
    st.failoversTriggered += 1;
    if (failureInfo.kind === 'rate_limit') {
      st.rateLimits += 1;
    }
  }

  function computeCacheKey(payload) {
    const normalized = {
      ...payload,
      messages: (payload.messages || []).map((m) => ({
        role: m.role,
        content: String(m.content || '').replace(/\s+/g, ' ').trim(),
      })),
    };
    return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
  }

  function setCacheEntry(key, value, ttlMs, now) {
    if (!ttlMs || ttlMs <= 0) return;
    if (responseCache.size >= maxCacheEntries) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey !== undefined) responseCache.delete(oldestKey);
    }
    responseCache.set(key, {
      value,
      expiresAt: now + ttlMs,
      cachedAt: now,
    });
  }

  async function invokeProviderNative({ route, messages, tools, toolChoice, temperature, maxTokens, responseFormat, stream, onDelta, signal }) {
    if (typeof providerInvoker === 'function') {
      return providerInvoker({
        route,
        messages,
        tools,
        toolChoice,
        temperature,
        maxTokens,
        responseFormat,
        stream,
        onDelta,
        signal,
      });
    }

    const controller = new AbortController();
    const timeoutMs = route.timeoutMs || 20000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      if (route.provider === 'groq') {
        if (groqClients.length === 0) {
          const e = new Error('No Groq API key configured.');
          e.status = 503;
          throw e;
        }
        const clientEntry = groqClients[groqKeyCursor % groqClients.length];
        groqKeyCursor = (groqKeyCursor + 1) % groqClients.length;

        const body = {
          model: route.model,
          messages,
          temperature,
          max_tokens: maxTokens,
        };
        if (Array.isArray(tools) && tools.length > 0) {
          body.tools = tools;
          body.tool_choice = toolChoice || 'auto';
        } else if (responseFormat) {
          body.response_format = responseFormat;
        }

        if (stream && (!tools || tools.length === 0)) {
          body.stream = true;
          const streamResp = await clientEntry.client.chat.completions.create(body, {
            signal: controller.signal,
          });
          let fullText = '';
          for await (const chunk of streamResp) {
            if (controller.signal.aborted) break;
            const delta = chunk?.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullText += delta;
              if (typeof onDelta === 'function') await onDelta(delta, fullText);
            }
          }
          return { content: fullText, toolCalls: [], finishReason: 'stop', streamed: true };
        }

        const resp = await clientEntry.client.chat.completions.create(body, {
          signal: controller.signal,
        });
        const msg = resp?.choices?.[0]?.message || {};
        return {
          message: msg,
          content: msg.content || '',
          toolCalls: Array.isArray(msg.tool_calls) ? msg.tool_calls : [],
          finishReason: resp?.choices?.[0]?.finish_reason || 'stop',
          usageTokens: resp?.usage?.total_tokens || 0,
        };
      }

      if (route.provider === 'gemini') {
        const gKey = String(geminiKey || env.GEMINI_API_KEY || '').trim();
        if (!gKey) throw Object.assign(new Error('Gemini key unconfigured'), { status: 503 });
        const sys = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
        const contents = messages
          .filter((m) => m.role !== 'system')
          .map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: String(m.content || '') }],
          }));
        const resp = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(route.model)}:generateContent?key=${encodeURIComponent(gKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}),
              contents: contents.length > 0 ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }],
              generationConfig: {
                temperature,
                maxOutputTokens: maxTokens,
                ...(responseFormat?.type === 'json_object' ? { responseMimeType: 'application/json' } : {}),
              },
            }),
          }
        );
        if (!resp.ok) {
          const err = new Error(`Gemini upstream status ${resp.status}`);
          err.status = resp.status;
          err.headers = resp.headers;
          throw err;
        }
        const json = await resp.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return { content: text, toolCalls: [], finishReason: 'stop' };
      }

      if (route.provider === 'openrouter' || route.provider === 'cerebras') {
        const isOr = route.provider === 'openrouter';
        const apiKey = String(isOr ? (openrouterKey || env.OPENROUTER_API_KEY) : (cerebrasKey || env.CEREBRAS_API_KEY)).trim();
        if (!apiKey) throw Object.assign(new Error(`${route.provider} key unconfigured`), { status: 503 });
        const endpoint = isOr
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : 'https://api.cerebras.ai/v1/chat/completions';
        const headers = {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        };
        if (isOr) {
          headers['HTTP-Referer'] = env.APP_BASE_URL || env.CLIENT_URL || 'http://localhost:5174';
          headers['X-Title'] = 'Room Zero';
        }
        const resp = await fetchImpl(endpoint, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            model: route.model,
            messages,
            temperature,
            max_tokens: maxTokens,
            ...(responseFormat ? { response_format: responseFormat } : {}),
          }),
        });
        if (!resp.ok) {
          const err = new Error(`${route.provider} status ${resp.status}`);
          err.status = resp.status;
          err.headers = resp.headers;
          throw err;
        }
        const json = await resp.json();
        const msg = json?.choices?.[0]?.message || {};
        return {
          message: msg,
          content: msg.content || '',
          toolCalls: Array.isArray(msg.tool_calls) ? msg.tool_calls : [],
          finishReason: json?.choices?.[0]?.finish_reason || 'stop',
        };
      }

      throw new Error(`Unsupported AI provider: ${route.provider}`);
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onExternalAbort);
    }
  }

  async function executeWithFailover({
    feature = 'general_json',
    purpose = null,
    messages = [],
    tools = null,
    toolChoice = 'auto',
    temperature = 0.35,
    maxTokens = 1000,
    responseFormat = null,
    cacheTtlMs = 0,
    skipCache = false,
    stream = false,
    onDelta = null,
    signal = null,
  }) {
    metrics.totalRequests += 1;
    const resolvedPurpose = resolvePurpose(feature, purpose);
    const candidateRoutes = routesConfig[resolvedPurpose] || routesConfig.json_strict || [];
    const compactedMessages = compactMessagesToBudget(messages);
    const estTokens = estimateTokens(compactedMessages, maxTokens);
    const hasTools = Array.isArray(tools) && tools.length > 0;

    const cacheKey = computeCacheKey({
      feature,
      resolvedPurpose,
      hasTools,
      temperature,
      maxTokens,
      responseFormat,
      messages: compactedMessages,
    });

    if (!skipCache && !stream && !hasTools && cacheTtlMs > 0) {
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
    if (!stream && !hasTools) metrics.cacheMisses += 1;

    // Request deduplication for non-streaming identical calls
    if (!stream && !hasTools && inFlight.has(cacheKey)) {
      metrics.deduplicatedHits += 1;
      const shared = await inFlight.get(cacheKey);
      return { ...shared, deduplicated: true };
    }

    const runner = (async () => {
      const now = nowFn();
      const routeErrors = [];
      let failoverUsed = false;

      // Build attempt list: prioritize routes with capacity & closed circuit, then half-open, then non-cooling
      const orderedStates = candidateRoutes.map((r) => routeStates.get(r.id)).filter(Boolean);
      const readyRoutes = orderedStates.filter((st) => hasCapacity(st, estTokens, now));

      if (orderedStates.some((st, idx) => idx === 0 && !hasCapacity(st, estTokens, now)) && readyRoutes.length > 0) {
        failoverUsed = true;
      }

      const routesToTry = readyRoutes.length > 0 ? readyRoutes : [];

      for (let i = 0; i < routesToTry.length; i += 1) {
        if (signal?.aborted) {
          throw new Error('Request aborted');
        }
        const st = routesToTry[i];
        const routeIdxInCatalog = orderedStates.findIndex((x) => x.id === st.id);
        if (routeIdxInCatalog > 0 || i > 0) {
          failoverUsed = true;
        }

        const attemptNow = nowFn();
        st.calls += 1;
        st.windowRequests += 1;
        st.windowTokens += estTokens;
        st.lastUsedAt = new Date(attemptNow).toISOString();
        metrics.upstreamCalls += 1;

        try {
          let rawResult;
          if (hasTools && !st.supportsTools) {
            // Normalized JSON Action Protocol fallback for models lacking native function calling
            metrics.jsonActionFallbackCount += 1;
            const toolCatalogText = tools
              .map((t) => `- ${t.function?.name}: ${t.function?.description || ''} args=${JSON.stringify(t.function?.parameters?.properties || {})}`)
              .join('\n');
            const protocolMessages = [
              ...compactedMessages,
              {
                role: 'system',
                content:
                  `TOOL CALLING FALLBACK PROTOCOL: Respond with a valid JSON object matching:\n` +
                  `{ "actions": [{ "tool": "<tool_name>", "args": { ... } }], "reply": "<concise helpful reply>" }\n` +
                  `Only include actions if genuinely needed. Available tools:\n${toolCatalogText}`,
              },
            ];
            rawResult = await invokeProviderNative({
              route: st,
              messages: protocolMessages,
              tools: null,
              temperature: Math.min(0.3, temperature),
              maxTokens,
              responseFormat: { type: 'json_object' },
              stream: false,
              signal,
            });
            const cleaned = String(rawResult.content || '')
              .replace(/^```json\s*/i, '')
              .replace(/```\s*$/i, '')
              .trim();
            const parsedJson = jsonActionProtocolSchema.safeParse(JSON.parse(cleaned));
            if (!parsedJson.success) {
              const badErr = new Error('JSON Action Protocol validation failed');
              badErr.status = 400;
              throw badErr;
            }
            const syntheticToolCalls = (parsedJson.data.actions || []).map((act, idx) => ({
              id: `gateway_json_tc_${attemptNow}_${idx}`,
              type: 'function',
              function: {
                name: act.tool,
                arguments: JSON.stringify(act.args || {}),
              },
            }));
            rawResult = {
              message: {
                role: 'assistant',
                content: parsedJson.data.reply || '',
                tool_calls: syntheticToolCalls,
              },
              content: parsedJson.data.reply || '',
              toolCalls: syntheticToolCalls,
              finishReason: 'stop',
              usedJsonActionProtocol: true,
            };
          } else {
            rawResult = await invokeProviderNative({
              route: st,
              messages: compactedMessages,
              tools: hasTools ? tools : null,
              toolChoice,
              temperature,
              maxTokens,
              responseFormat,
              stream: stream && !hasTools && st.supportsStreaming,
              onDelta,
              signal,
            });

            if (stream && !hasTools && !rawResult.streamed && rawResult.content && typeof onDelta === 'function') {
              await onDelta(rawResult.content, rawResult.content);
            }
          }

          if (!rawResult || (!rawResult.content && (!rawResult.toolCalls || rawResult.toolCalls.length === 0))) {
            const emptyErr = new Error('Empty AI route completion');
            emptyErr.status = 502;
            throw emptyErr;
          }

          st.successes += 1;
          st.consecutiveFailures = 0;
          st.cooldownUntil = 0;
          st.circuitState = 'closed';
          st.lastSuccessAt = new Date(nowFn()).toISOString();
          st.lastError = null;
          st.lastErrorKind = null;

          if (failoverUsed) {
            metrics.failoverCount += 1;
          }

          const payload = {
            ...rawResult,
            model: st.model,
            routeId: st.id,
            provider: st.provider,
            failoverUsed,
            userNotice: failoverUsed ? FRIENDLY_FAILOVER_NOTICE : null,
            cacheHit: false,
            deduplicated: false,
          };

          if (!skipCache && !stream && !hasTools && cacheTtlMs > 0) {
            setCacheEntry(cacheKey, payload, cacheTtlMs, nowFn());
          }
          return payload;
        } catch (err) {
          if (signal?.aborted) throw err;
          st.errors += 1;
          st.consecutiveFailures += 1;
          const failureInfo = classifyUpstreamFailure(err);
          const safeMsg = sanitizeAiSecrets(err?.message || 'AI route error');
          st.lastError = safeMsg;
          st.lastErrorKind = failureInfo.kind;

          const failNow = nowFn();
          if (failureInfo.shouldCooldown) {
            tripCooldown(st, failureInfo, err, failNow);
          }
          routeErrors.push({
            routeId: st.id,
            kind: failureInfo.kind,
            status: failureInfo.status,
            message: safeMsg,
          });
          console.warn(`[AI Gateway] Route ${st.id} failed (${failureInfo.kind}); trying next route.`);
        }
      }

      metrics.exhaustedCount += 1;
      const reason = routeErrors.length
        ? routeErrors.map((e) => `${e.routeId}:${e.kind}`).join(', ')
        : 'All routes currently in circuit-breaker cooldown';
      throw new AiGatewayExhaustedError(reason, routeErrors);
    })();

    if (!stream && !hasTools) {
      inFlight.set(cacheKey, runner);
      try {
        return await runner;
      } finally {
        inFlight.delete(cacheKey);
      }
    }
    return runner;
  }

  /**
   * Executes a gateway call and, if all upstream routes fail/cooldown, invokes ruleFallbackFn
   * instead of throwing raw provider errors.
   */
  async function completeWithGracefulFallback({ ruleFallbackFn, ...opts }) {
    try {
      return await executeWithFailover(opts);
    } catch (err) {
      if (opts?.signal?.aborted) throw err;
      const fallbackContent =
        typeof ruleFallbackFn === 'function'
          ? await ruleFallbackFn(err)
          : FRIENDLY_ALL_ROUTES_DOWN_NOTICE;
      return {
        content: fallbackContent || FRIENDLY_ALL_ROUTES_DOWN_NOTICE,
        toolCalls: [],
        model: 'deterministic_rule_fallback',
        routeId: 'deterministic_fallback',
        provider: 'local_rules',
        failoverUsed: true,
        isFallback: true,
        exhausted: true,
        userNotice: FRIENDLY_ALL_ROUTES_DOWN_NOTICE,
        cacheHit: false,
        deduplicated: false,
      };
    }
  }

  function getHealth() {
    const now = nowFn();
    const routes = Array.from(routeStates.values()).map((st) => {
      refreshTokenBucket(st, now);
      const inCooldown = st.cooldownUntil > now;
      return {
        id: st.id,
        provider: st.provider,
        model: st.model,
        supportsTools: Boolean(st.supportsTools),
        purposeTags: st.purposeTags || [],
        circuitState: inCooldown ? 'open' : st.circuitState,
        inCooldown,
        cooldownRemainingSec: inCooldown ? Math.ceil((st.cooldownUntil - now) / 1000) : 0,
        calls: st.calls,
        successes: st.successes,
        errors: st.errors,
        rateLimits: st.rateLimits,
        failoversTriggered: st.failoversTriggered,
        rpmRemaining: Math.max(0, (st.rpmLimit || 30) - st.windowRequests),
        lastUsedAt: st.lastUsedAt,
        lastSuccessAt: st.lastSuccessAt,
        lastErrorKind: st.lastErrorKind,
      };
    });

    const coolingDownCount = routes.filter((r) => r.inCooldown).length;
    const totalLookups = metrics.cacheHits + metrics.cacheMisses;
    return {
      status: coolingDownCount < routes.length ? 'operational' : 'degraded_fallback',
      enabled: Boolean(env.AI_GATEWAY_ENABLED),
      activeRoutesCount: routes.length - coolingDownCount,
      coolingDownCount,
      totalRoutesCount: routes.length,
      totalRequests: metrics.totalRequests,
      upstreamCalls: metrics.upstreamCalls,
      failoverCount: metrics.failoverCount,
      exhaustedCount: metrics.exhaustedCount,
      jsonActionFallbackCount: metrics.jsonActionFallbackCount,
      cacheStats: {
        entries: responseCache.size,
        maxEntries: maxCacheEntries,
        hitRatePct: totalLookups > 0 ? Math.round((metrics.cacheHits / totalLookups) * 1000) / 10 : 0,
      },
      routes,
    };
  }

  function clearCache() {
    responseCache.clear();
  }

  function resetRoutesForTests() {
    const now = nowFn();
    for (const st of routeStates.values()) {
      st.circuitState = 'closed';
      st.cooldownUntil = 0;
      st.consecutiveFailures = 0;
      st.windowStartedAt = now;
      st.windowRequests = 0;
      st.windowTokens = 0;
      st.lastError = null;
      st.lastErrorKind = null;
    }
    responseCache.clear();
  }

  return {
    executeWithFailover,
    completeWithGracefulFallback,
    getHealth,
    clearCache,
    resetRoutesForTests,
    routeStates,
  };
}

export const aiGateway = createAiGateway();
export default aiGateway;
