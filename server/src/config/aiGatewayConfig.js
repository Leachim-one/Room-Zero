import { env } from '../config/env.js';

export const FRIENDLY_FAILOVER_NOTICE = 'The mentor is busy; switched to a backup model.';
export const FRIENDLY_ALL_ROUTES_DOWN_NOTICE =
  'Live AI models are temporarily busy right now, so I answered using your saved study state and rules.';

/**
 * Maps internal Room Zero AI features to ordered AI Gateway route purposes.
 */
export const FEATURE_TO_GATEWAY_PURPOSE = Object.freeze({
  cs_mentor_chat: 'chat_tools',
  instructor_debrief: 'json_strict',
  french_writing: 'writing',
  dictation_story: 'writing',
  word_meaning: 'chat_fast',
  cs_grading: 'json_strict',
  chess_review: 'chat_fast',
  bodyweight_coach: 'chat_fast',
  general_json: 'json_strict',
  encouragement: 'encouragement',
});

/**
 * Builds config-driven ordered route definitions across verified live Groq models
 * (whose quotas/rate limits are tracked per model) plus optional secondary providers
 * enabled strictly when their API keys exist in environment config.
 */
export function buildGatewayRoutesConfig({
  groqPrimaryModel = env.GROQ_MODEL || 'openai/gpt-oss-120b',
  groqFastModel = env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b',
  geminiKey = env.GEMINI_API_KEY || '',
  geminiModel = env.GEMINI_VISION_MODEL || 'gemini-2.5-flash',
  openrouterKey = env.OPENROUTER_API_KEY || '',
  openrouterModel = env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
  cerebrasKey = env.CEREBRAS_API_KEY || '',
  cerebrasModel = env.CEREBRAS_MODEL || 'llama3.1-8b',
} = {}) {
  const groqCatalog = {
    primary120b: {
      id: `groq:${groqPrimaryModel}`,
      provider: 'groq',
      model: groqPrimaryModel,
      supportsTools: true,
      supportsStreaming: true,
      rpmLimit: 30,
      tpmLimit: 8000,
      defaultCooldownMs: 45000,
      timeoutMs: 25000,
      purposeTags: ['chat_tools', 'json_strict', 'writing', 'encouragement'],
    },
    qwen3_27b: {
      id: 'groq:qwen/qwen3.8-27b',
      provider: 'groq',
      model: 'qwen/qwen3.8-27b',
      supportsTools: true,
      supportsStreaming: true,
      rpmLimit: 30,
      tpmLimit: 8000,
      defaultCooldownMs: 45000,
      timeoutMs: 22000,
      purposeTags: ['chat_tools', 'chat_fast', 'json_strict', 'writing', 'encouragement'],
    },
    fast20b: {
      id: `groq:${groqFastModel}`,
      provider: 'groq',
      model: groqFastModel,
      supportsTools: true,
      supportsStreaming: true,
      rpmLimit: 30,
      tpmLimit: 8000,
      defaultCooldownMs: 30000,
      timeoutMs: 18000,
      purposeTags: ['chat_tools', 'chat_fast', 'json_strict', 'encouragement'],
    },
    allam7b: {
      id: 'groq:allam-2-7b',
      provider: 'groq',
      model: 'allam-2-7b',
      supportsTools: false, // Uses validated JSON Action Protocol automatically
      supportsStreaming: true,
      rpmLimit: 30,
      tpmLimit: 6000,
      defaultCooldownMs: 30000,
      timeoutMs: 15000,
      purposeTags: ['chat_tools', 'chat_fast', 'encouragement'],
    },
  };

  const optionalRoutes = [];
  if (String(geminiKey || '').trim().length > 10) {
    optionalRoutes.push({
      id: `gemini:${geminiModel}`,
      provider: 'gemini',
      model: geminiModel,
      supportsTools: false,
      supportsStreaming: false,
      rpmLimit: 15,
      tpmLimit: 250000,
      defaultCooldownMs: 45000,
      timeoutMs: 18000,
      purposeTags: ['chat_tools', 'chat_fast', 'json_strict', 'writing', 'encouragement'],
    });
  }
  if (String(openrouterKey || '').trim().length > 10) {
    optionalRoutes.push({
      id: `openrouter:${openrouterModel}`,
      provider: 'openrouter',
      model: openrouterModel,
      supportsTools: false,
      supportsStreaming: false,
      rpmLimit: 20,
      tpmLimit: 40000,
      defaultCooldownMs: 45000,
      timeoutMs: 20000,
      purposeTags: ['chat_tools', 'chat_fast', 'json_strict', 'writing', 'encouragement'],
    });
  }
  if (String(cerebrasKey || '').trim().length > 10) {
    optionalRoutes.push({
      id: `cerebras:${cerebrasModel}`,
      provider: 'cerebras',
      model: cerebrasModel,
      supportsTools: false,
      supportsStreaming: false,
      rpmLimit: 30,
      tpmLimit: 60000,
      defaultCooldownMs: 30000,
      timeoutMs: 15000,
      purposeTags: ['chat_fast', 'encouragement', 'chat_tools'],
    });
  }

  const dedupe = (arr) => {
    const seen = new Set();
    return arr.filter((r) => {
      if (!r || seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });
  };

  return {
    chat_tools: dedupe([
      groqCatalog.primary120b,
      groqCatalog.qwen3_27b,
      groqCatalog.fast20b,
      groqCatalog.allam7b,
      ...optionalRoutes,
    ]),
    chat_fast: dedupe([
      groqCatalog.fast20b,
      groqCatalog.qwen3_27b,
      groqCatalog.primary120b,
      groqCatalog.allam7b,
      ...optionalRoutes,
    ]),
    json_strict: dedupe([
      groqCatalog.primary120b,
      groqCatalog.qwen3_27b,
      groqCatalog.fast20b,
      groqCatalog.allam7b,
      ...optionalRoutes,
    ]),
    writing: dedupe([
      groqCatalog.primary120b,
      groqCatalog.qwen3_27b,
      groqCatalog.fast20b,
      ...optionalRoutes,
    ]),
    encouragement: dedupe([
      groqCatalog.qwen3_27b,
      groqCatalog.primary120b,
      groqCatalog.fast20b,
      groqCatalog.allam7b,
      ...optionalRoutes,
    ]),
  };
}
