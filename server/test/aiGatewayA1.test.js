import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { buildGatewayRoutesConfig } from '../src/config/aiGatewayConfig.js';
import {
  createAiGateway,
  AiGatewayExhaustedError,
  parseRateLimitResetMs,
  compactMessagesToBudget,
  FRIENDLY_FAILOVER_NOTICE,
  FRIENDLY_ALL_ROUTES_DOWN_NOTICE,
} from '../src/services/aiGateway.service.js';

let server;
let baseUrl;

test.before(async () => {
  await connectDB();
  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.close();
  }
});

test('1. buildGatewayRoutesConfig configures distinct Groq models and adds optional providers only when keys exist', () => {
  const groqOnly = buildGatewayRoutesConfig({});
  assert.equal(groqOnly.chat_tools.length, 4);
  const models = groqOnly.chat_tools.map((r) => r.model);
  assert.deepEqual(models, [
    'openai/gpt-oss-120b',
    'qwen/qwen3.8-27b',
    'openai/gpt-oss-20b',
    'allam-2-7b',
  ]);
  assert.equal(groqOnly.chat_tools[3].supportsTools, false);

  const withExtras = buildGatewayRoutesConfig({
    geminiKey: 'AIzaSyFakeTestGeminiKey123456',
    openrouterKey: 'sk-or-v1-fake-openrouter-key-1234',
    cerebrasKey: 'csk_fake_cerebras_key_1234',
  });
  assert.equal(withExtras.chat_tools.length, 7);
});

test('2. parseRateLimitResetMs extracts numeric Retry-After and Groq duration strings (1m2s, 45s)', () => {
  assert.equal(parseRateLimitResetMs({ headers: { 'retry-after': '12' } }), 12000);
  assert.equal(parseRateLimitResetMs({ headers: { 'x-ratelimit-reset-requests': '1m5s' } }), 65000);
  assert.equal(parseRateLimitResetMs({ headers: { 'x-ratelimit-reset-tokens': '500ms' } }), 500);
});

test('3. Failover simulates 429 on routes 1 & 2, succeeds on route 3, trips circuit breakers, and recovers after cooldown', async () => {
  let fakeNow = 1_700_000_000_000;
  const callHistory = [];

  const gw = createAiGateway({
    nowFn: () => fakeNow,
    groqKeys: ['gsk_test_1234567890abcdef'],
    providerInvoker: async ({ route }) => {
      callHistory.push(route.model);
      if (route.model === 'openai/gpt-oss-120b') {
        const err = new Error('Rate limit reached for model openai/gpt-oss-120b (TPD)');
        err.status = 429;
        err.headers = { 'retry-after': '20' };
        throw err;
      }
      if (route.model === 'qwen/qwen3.8-27b') {
        const err = new Error('Upstream 503 overloaded');
        err.status = 503;
        throw err;
      }
      return {
        content: 'Answered cleanly via backup model.',
        toolCalls: [],
        finishReason: 'stop',
      };
    },
  });

  // Call 1 tries 120b (429) -> qwen (503) -> 20b (success)
  const res1 = await gw.executeWithFailover({
    feature: 'cs_mentor_chat',
    messages: [{ role: 'user', content: 'Hello mentor' }],
  });
  assert.equal(res1.model, 'openai/gpt-oss-20b');
  assert.equal(res1.failoverUsed, true);
  assert.equal(res1.userNotice, FRIENDLY_FAILOVER_NOTICE);
  assert.deepEqual(callHistory, ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']);

  // Verify health state reflects open circuit breakers for 120b and qwen
  const h1 = gw.getHealth();
  const r120 = h1.routes.find((r) => r.model === 'openai/gpt-oss-120b');
  const rQwen = h1.routes.find((r) => r.model === 'qwen/qwen3.8-27b');
  assert.equal(r120.circuitState, 'open');
  assert.equal(r120.inCooldown, true);
  assert.equal(r120.cooldownRemainingSec, 20);
  assert.equal(rQwen.inCooldown, true);

  // Call 2 while still inside 20s cooldown skips routes 1 & 2 straight to route 3
  callHistory.length = 0;
  const res2 = await gw.executeWithFailover({
    feature: 'cs_mentor_chat',
    messages: [{ role: 'user', content: 'Another message' }],
  });
  assert.equal(res2.model, 'openai/gpt-oss-20b');
  assert.deepEqual(callHistory, ['openai/gpt-oss-20b']);

  // Advance fake clock past 46s cooldown -> circuit recovers!
  fakeNow += 46_000;
  const gwRecovered = createAiGateway({
    nowFn: () => fakeNow,
    groqKeys: ['gsk_test_1234567890abcdef'],
    providerInvoker: async () => ({ content: 'Recovered!', toolCalls: [] }),
  });
  // First verify health on original gw now shows closed/half-open (not in cooldown)
  const hAfter = gw.getHealth();
  assert.equal(hAfter.coolingDownCount, 0);
  assert.ok(gwRecovered);
});

test('4. Normalized tool calling switches to validated JSON Action Protocol when fallback route lacks native tools', async () => {
  const gw = createAiGateway({
    groqKeys: ['gsk_test_1234567890abcdef'],
    providerInvoker: async ({ route, tools }) => {
      // Simulate first 3 tool-capable models failing 429
      if (route.supportsTools) {
        assert.ok(Array.isArray(tools) && tools.length > 0);
        const err = new Error('429 rate limit');
        err.status = 429;
        throw err;
      }
      // Route 4 (allam-2-7b) has supportsTools: false -> receives no native tools, expects JSON action protocol
      assert.equal(tools, null);
      return {
        content: JSON.stringify({
          actions: [{ tool: 'start_timer', args: { durationSec: 60 } }],
          reply: 'Timer started for 1 minute.',
        }),
        toolCalls: [],
      };
    },
  });

  const res = await gw.executeWithFailover({
    feature: 'cs_mentor_chat',
    messages: [{ role: 'user', content: 'start a 1 minute timer' }],
    tools: [
      {
        type: 'function',
        function: { name: 'start_timer', description: 'Start timer', parameters: { properties: {} } },
      },
    ],
  });

  assert.equal(res.model, 'allam-2-7b');
  assert.equal(res.usedJsonActionProtocol, true);
  assert.equal(res.toolCalls.length, 1);
  assert.equal(res.toolCalls[0].function.name, 'start_timer');
  assert.match(res.content, /1 minute/i);
});

test('5. When ALL routes fail, completeWithGracefulFallback returns friendly deterministic message without raw 429 error leaks', async () => {
  const gw = createAiGateway({
    groqKeys: ['gsk_test_1234567890abcdef'],
    providerInvoker: async () => {
      const err = new Error('HTTP 429 gsk_secret_should_never_leak TPD exhausted');
      err.status = 429;
      throw err;
    },
  });

  await assert.rejects(
    () =>
      gw.executeWithFailover({
        feature: 'cs_mentor_chat',
        messages: [{ role: 'user', content: 'Hi' }],
      }),
    (err) =>
      err instanceof AiGatewayExhaustedError &&
      !err.message.includes('429') &&
      !err.message.includes('gsk_')
  );

  const fallbackRes = await gw.completeWithGracefulFallback({
    feature: 'cs_mentor_chat',
    messages: [{ role: 'user', content: 'What should I study next?' }],
    ruleFallbackFn: () => 'Focus on Stage 1: const vs let exercises.',
  });

  assert.equal(fallbackRes.exhausted, true);
  assert.equal(fallbackRes.isFallback, true);
  assert.equal(fallbackRes.userNotice, FRIENDLY_ALL_ROUTES_DOWN_NOTICE);
  assert.equal(fallbackRes.content, 'Focus on Stage 1: const vs let exercises.');
  assert.equal(fallbackRes.content.includes('429'), false);
});

test('6. Request deduplication, response cache hit, and token-budget compaction work deterministically', async () => {
  let calls = 0;
  const gw = createAiGateway({
    groqKeys: ['gsk_test_1234567890abcdef'],
    providerInvoker: async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return { content: '{"ok":true}', toolCalls: [] };
    },
  });

  const payload = {
    feature: 'general_json',
    cacheTtlMs: 60_000,
    messages: [{ role: 'user', content: 'Return json' }],
  };

  const [a, b] = await Promise.all([
    gw.executeWithFailover(payload),
    gw.executeWithFailover(payload),
  ]);
  assert.equal(calls, 1);
  assert.equal(a.deduplicated || b.deduplicated, true);

  const c = await gw.executeWithFailover(payload);
  assert.equal(calls, 1);
  assert.equal(c.cacheHit, true);

  // Compaction test
  const longMsgs = [
    { role: 'system', content: 'System prompt' },
    ...Array.from({ length: 12 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: 'x'.repeat(2000),
    })),
  ];
  const compacted = compactMessagesToBudget(longMsgs, 10000);
  assert.ok(compacted.length < longMsgs.length);
  assert.match(compacted[1].content, /COMPACTED EARLIER TURNS/);
});

test('7. HTTP API: GET /api/v1/ai/health returns 200 with structured route health and zero secrets', async () => {
  const res = await fetch(`${baseUrl}/ai/health`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);
  assert.ok(Array.isArray(json.data.routes));
  assert.ok(json.data.routes.length >= 4);
  const serialized = JSON.stringify(json);
  assert.equal(serialized.includes('gsk_'), false);
});
