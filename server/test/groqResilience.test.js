import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  createGroqResilienceEngine,
  parseGroqKeys,
  maskGroqKey,
  sanitizeSecrets,
  DAILY_CALL_VOLUME_ESTIMATE,
} from '../src/services/groqService.js';

describe('TG1: Groq Resilience Layer', () => {
  test('parses single and comma-separated keys cleanly without placeholders', () => {
    assert.deepStrictEqual(parseGroqKeys('gsk_single_1234567890', ''), ['gsk_single_1234567890']);
    assert.deepStrictEqual(
      parseGroqKeys('your_groq_api_key_here', 'gsk_key1_aaaa, gsk_key2_bbbb, gsk_key1_aaaa'),
      ['gsk_key1_aaaa', 'gsk_key2_bbbb']
    );
    assert.strictEqual(maskGroqKey('gsk_secret_1234567890abcd').includes('123456'), false);
    assert.ok(maskGroqKey('gsk_secret_1234567890abcd').endsWith('abcd'));
    assert.strictEqual(
      sanitizeSecrets('Error with gsk_abcdefghijklmnopqrstuvwxyz1234'),
      'Error with [REDACTED_KEY]'
    );
  });

  test('deduplicates N=5 identical concurrent calls into 1 upstream call, then hits TTL cache on repeat', async () => {
    let upstreamCount = 0;
    const engine = createGroqResilienceEngine({
      keys: ['gsk_test_primary_key_0001'],
      clientFactory: () => ({
        chat: {
          completions: {
            create: async () => {
              upstreamCount += 1;
              await new Promise((r) => setTimeout(r, 40));
              return {
                choices: [{ message: { content: '{"ok":true}' } }],
              };
            },
          },
        },
      }),
    });

    const payload = {
      feature: 'word_meaning',
      messages: [{ role: 'user', content: 'Define salut in French' }],
    };

    const results = await Promise.all([
      engine.completeChat(payload),
      engine.completeChat(payload),
      engine.completeChat(payload),
      engine.completeChat(payload),
      engine.completeChat(payload),
    ]);

    assert.strictEqual(upstreamCount, 1);
    assert.strictEqual(results.length, 5);
    assert.strictEqual(results[0].deduplicated, false);
    assert.strictEqual(results.slice(1).filter((r) => r.deduplicated).length, 4);

    // Repeat call with different spacing hits normalized cache
    const cachedRes = await engine.completeChat({
      feature: 'word_meaning',
      messages: [{ role: 'user', content: '  Define   salut   in French  ' }],
    });
    assert.strictEqual(cachedRes.cacheHit, true);
    assert.strictEqual(upstreamCount, 1);
  });

  test('single-key mode handles 429 with Retry-After backoff and succeeds', async () => {
    let attempt = 0;
    const sleepCalls = [];
    const engine = createGroqResilienceEngine({
      keys: ['gsk_test_single_key_0001'],
      sleepFn: async (ms) => {
        sleepCalls.push(ms);
      },
      clientFactory: () => ({
        chat: {
          completions: {
            create: async () => {
              attempt += 1;
              if (attempt === 1) {
                const err = new Error('Rate limit exceeded with key gsk_test_single_key_0001');
                err.status = 429;
                err.headers = { 'retry-after': '1.2' };
                throw err;
              }
              return {
                choices: [{ message: { content: '{"recovered":true}' } }],
              };
            },
          },
        },
      }),
    });

    const statsBefore = engine.getStats();
    assert.strictEqual(statsBefore.configuredKeysCount, 1);
    assert.strictEqual(statsBefore.multiKeyRotationEnabled, false);

    const res = await engine.completeChat({
      feature: 'general_json',
      messages: [{ role: 'user', content: 'ping backoff' }],
    });

    assert.strictEqual(attempt, 2);
    assert.strictEqual(JSON.parse(res.content).recovered, true);
    assert.ok(sleepCalls.some((ms) => ms >= 1200), `Expected Retry-After >= 1200ms, got ${sleepCalls}`);

    const statsAfter = engine.getStats();
    // Ensure secret key never leaked in lastError or maskedKey
    const serialized = JSON.stringify(statsAfter);
    assert.strictEqual(serialized.includes('gsk_test_single_key_0001'), false);
  });

  test('multi-key rotation only engages when Key #1 hits cooldown and fails over to Key #2', async () => {
    const callsPerKey = new Map();
    const engine = createGroqResilienceEngine({
      keys: ['gsk_test_key_one_1111', 'gsk_test_key_two_2222'],
      sleepFn: async () => {},
      clientFactory: (apiKey) => ({
        chat: {
          completions: {
            create: async () => {
              callsPerKey.set(apiKey, (callsPerKey.get(apiKey) || 0) + 1);
              if (apiKey === 'gsk_test_key_one_1111' && callsPerKey.get(apiKey) === 1) {
                const err = new Error('429 Too Many Requests');
                err.status = 429;
                throw err;
              }
              return {
                choices: [{ message: { content: '{"fromKey":"second"}' } }],
              };
            },
          },
        },
      }),
    });

    const res = await engine.completeChat({
      feature: 'french_writing',
      messages: [{ role: 'user', content: 'Evaluate French paragraph' }],
    });

    assert.strictEqual(callsPerKey.get('gsk_test_key_one_1111'), 1);
    assert.strictEqual(callsPerKey.get('gsk_test_key_two_2222'), 1);
    assert.strictEqual(JSON.parse(res.content).fromKey, 'second');

    const stats = engine.getStats();
    assert.strictEqual(stats.metrics.failoverRotations, 1);
    assert.strictEqual(stats.keys[0].inCooldown, true);
    assert.strictEqual(stats.keys[1].inCooldown, false);
    assert.strictEqual(stats.keys[0].maskedKey.endsWith('1111'), true);
    assert.strictEqual(stats.keys[1].maskedKey.endsWith('2222'), true);
  });

  test('verifies per-feature model & token budgets plus daily call volume estimate', () => {
    const engine = createGroqResilienceEngine({
      keys: ['gsk_test_key_0000'],
      defaultModel: 'openai/gpt-oss-120b',
      fastModel: 'openai/gpt-oss-20b',
    });

    assert.strictEqual(engine.featureConfigs.word_meaning.model, 'openai/gpt-oss-20b');
    assert.strictEqual(engine.featureConfigs.word_meaning.maxTokens, 600);
    assert.strictEqual(engine.featureConfigs.dictation_story.model, 'openai/gpt-oss-120b');
    assert.strictEqual(engine.featureConfigs.dictation_story.maxTokens, 1600);
    assert.strictEqual(DAILY_CALL_VOLUME_ESTIMATE.extraKeysRequired, false);
  });

  test('verifies zero gsk_ secret leaks in client source and built client bundle (if present)', () => {
    const clientSrcDir = path.resolve(process.cwd(), process.cwd().endsWith('server') ? '../client/src' : 'client/src');
    const clientDistDir = path.resolve(process.cwd(), process.cwd().endsWith('server') ? '../client/dist' : 'client/dist');

    const scanDir = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) scanDir(full);
        else if (/\.(js|jsx|ts|tsx|css|html|json)$/.test(entry.name)) {
          const txt = fs.readFileSync(full, 'utf8');
          assert.strictEqual(/gsk_[a-zA-Z0-9_-]{10,}/.test(txt), false, `Found gsk_ pattern in ${full}`);
        }
      }
    };

    scanDir(clientSrcDir);
    scanDir(clientDistDir);
  });
});
