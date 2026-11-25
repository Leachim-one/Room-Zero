import { CsMentorMemory, MENTOR_MEMORY_CATEGORIES } from '../models/CsMentorMemory.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { z } from 'zod';
import { callGroqJson } from './groqService.js';
import { ApiError } from '../utils/ApiError.js';

const SENSITIVE_MEMORY_REGEX =
  /(?:\b(?:password|passcode|pin\b|bvn\b|nin\b|ssn\b|credit[\s_]*card|cvv|secret[\s_]*key|api[\s_]*key|token|private\s*health|diagnosis|medication|hiv|std)\b|\bgsk_[a-z0-9_-]{4,}|\bsk-[a-z0-9_-]{8,})/i;

function normalizeFactText(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagsFromText(text = '') {
  return Array.from(
    new Set(
      String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'that', 'this', 'have', 'from', 'into'].includes(w))
    )
  ).slice(0, 12);
}

export function isSensitiveFactBlocked(fact = '', explicitSaveRequested = false) {
  if (!SENSITIVE_MEMORY_REGEX.test(String(fact || ''))) return false;
  // Never store API keys/passwords/BVN/PINs even if requested; only non-credential items if explicitly asked
  if (/(?:\b(?:password|passcode|pin|bvn|nin|ssn|credit[\s_]*card|cvv|secret[\s_]*key|api[\s_]*key)\b|\bgsk_[a-z0-9_-]{4,}|\bsk-[a-z0-9_-]{8,})/i.test(fact)) {
    return true;
  }
  return !explicitSaveRequested;
}

/**
 * Saves or updates a durable memory fact cleanly, rejecting sensitive categories and deduplicating.
 */
export async function upsertMentorMemory({
  userId,
  category = 'goal',
  fact = '',
  source = 'app',
  confidence = 0.9,
  explicitSaveRequested = false,
} = {}) {
  const cleanFact = String(fact || '').trim().slice(0, 480);
  if (cleanFact.length < 4) {
    throw ApiError.badRequest('Memory fact must be at least 4 characters long.');
  }
  if (isSensitiveFactBlocked(cleanFact, explicitSaveRequested)) {
    return { skipped: true, reason: 'sensitive_category_blocked' };
  }

  const safeCat = MENTOR_MEMORY_CATEGORIES.includes(category) ? category : 'goal';
  const normalizedFact = normalizeFactText(cleanFact);
  const tags = extractTagsFromText(cleanFact);

  const doc = await CsMentorMemory.findOneAndUpdate(
    { userId, normalizedFact },
    {
      $set: {
        category: safeCat,
        fact: cleanFact,
        tags,
        source: ['app', 'telegram', 'manual', 'seed'].includes(source) ? source : 'app',
        confidence: Math.min(1, Math.max(0.1, Number(confidence) || 0.9)),
        lastUsedAt: new Date(),
      },
    },
    { upsert: true, new: true }
  );

  // Mirror compact summary back to CsMentorProfile.memoryFacts for 100% backwards compatibility
  await CsMentorProfile.updateOne(
    { userId, 'memoryFacts.fact': { $ne: cleanFact } },
    {
      $push: {
        memoryFacts: {
          $each: [{ category: safeCat === 'education' ? 'context' : safeCat === 'struggle' ? 'blocker' : safeCat === 'commitment' ? 'decision' : safeCat === 'constraint' ? 'preference' : safeCat, fact: cleanFact }],
          $position: 0,
          $slice: 80,
        },
      },
    }
  ).catch(() => {});

  return { saved: true, memory: doc.toObject() };
}

export async function listMentorMemories(userId, limit = 80) {
  return CsMentorMemory.find({ userId })
    .sort({ lastUsedAt: -1, updatedAt: -1 })
    .limit(limit)
    .lean();
}

export async function updateMentorMemory(userId, memoryId, { fact, category } = {}) {
  const doc = await CsMentorMemory.findOne({ _id: memoryId, userId });
  if (!doc) throw ApiError.notFound('Memory item not found');
  if (fact !== undefined) {
    const clean = String(fact || '').trim().slice(0, 480);
    if (clean.length < 4) throw ApiError.badRequest('Memory fact must be at least 4 characters.');
    if (isSensitiveFactBlocked(clean, true)) {
      throw ApiError.badRequest('Cannot store sensitive credentials in mentor memory.');
    }
    doc.fact = clean;
    doc.normalizedFact = normalizeFactText(clean);
    doc.tags = extractTagsFromText(clean);
  }
  if (category !== undefined && MENTOR_MEMORY_CATEGORIES.includes(category)) {
    doc.category = category;
  }
  doc.lastUsedAt = new Date();
  await doc.save();
  return doc.toObject();
}

export async function deleteMentorMemory(userId, memoryId) {
  const deleted = await CsMentorMemory.findOneAndDelete({ _id: memoryId, userId });
  if (!deleted) throw ApiError.notFound('Memory item not found');
  return { deletedId: String(deleted._id) };
}

/**
 * Retrieves top-K relevant durable memories for ANY user query (shared identically across Web App & Telegram).
 */
export async function retrieveRelevantMemories(userId, query = '', { limit = 8 } = {}) {
  const all = await CsMentorMemory.find({ userId }).sort({ updatedAt: -1 }).limit(100).lean();
  if (all.length === 0) return [];

  const qTags = new Set(extractTagsFromText(query));
  const scored = all.map((m) => {
    let score = 1;
    if (['goal', 'education', 'constraint'].includes(m.category)) score += 2;
    for (const tag of m.tags || []) {
      if (qTags.has(tag)) score += 3;
    }
    const ageDays = Math.max(0, (Date.now() - new Date(m.updatedAt || m.createdAt).getTime()) / 86400000);
    score += Math.max(0, 2 - ageDays * 0.05);
    return { ...m, relevanceScore: score };
  });

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return scored.slice(0, limit);
}

const extractorSchema = z.object({
  facts: z
    .array(
      z.object({
        category: z.enum(['goal', 'constraint', 'preference', 'decision', 'commitment', 'struggle', 'skill', 'education']),
        fact: z.string().min(6).max(300),
      })
    )
    .max(3)
    .default([]),
});

/**
 * Post-turn memory extractor: runs deterministic extraction first (fast & offline-safe),
 * then optionally validates LLM-extracted durable facts, skipping small talk & sensitive data.
 */
export async function extractAndSaveMemoriesFromTurn({
  userId,
  userMessage = '',
  source = 'app',
  useLlm = false,
} = {}) {
  const msg = String(userMessage || '').trim();
  if (msg.length < 10) return [];

  const saved = [];
  const lower = msg.toLowerCase();
  const explicitRemember = /\bremember\s+that|note\s+that|save\s+this\b/i.test(lower);

  const deterministicMatches = [];
  if (/\bbsc\b|\bbachelor|\bdone with university|\bgraduated\b/i.test(lower)) {
    deterministicMatches.push({
      category: 'education',
      fact: 'Completed university with a BSc in Computer Science.',
    });
  }
  if (/\binternship\b|\bmon\b.*\bwed\b.*\bfri\b|\bfree hours\b|\bafter work\b/i.test(lower)) {
    deterministicMatches.push({
      category: 'constraint',
      fact: `Schedule/time constraint noted: ${msg.slice(0, 200)}`,
    });
  }
  if (/\brepay my dad\b|\bsupport my family\b|\bprovide for my family\b/i.test(lower)) {
    deterministicMatches.push({
      category: 'goal',
      fact: 'Core family purpose: build real skills and honest income to support family and repay dad for his sacrifices.',
    });
  }
  if (/\bi struggle with\b|\bstuck on\b|\bhard for me\b|\bfind it difficult\b/i.test(lower)) {
    deterministicMatches.push({
      category: 'struggle',
      fact: `Learning struggle reported: ${msg.slice(0, 220)}`,
    });
  }
  if (/\bi prefer\b|\bdon't like\b|\bstop giving\b|\bprefer learning\b/i.test(lower)) {
    deterministicMatches.push({
      category: 'preference',
      fact: `Preference shared: ${msg.slice(0, 220)}`,
    });
  }

  for (const item of deterministicMatches) {
    const res = await upsertMentorMemory({
      userId,
      ...item,
      source,
      explicitSaveRequested: explicitRemember,
    });
    if (res.saved) saved.push(res.memory);
  }

  if (useLlm && msg.length >= 25 && deterministicMatches.length === 0) {
    try {
      const raw = await callGroqJson({
        feature: 'word_meaning',
        systemPrompt:
          `Extract AT MOST 2 durable facts (goal, constraint, preference, decision, commitment, struggle, skill, education) worth remembering long-term across sessions. Return [] for transient questions, small talk, timers, or sensitive personal info. JSON only: {"facts":[{"category":"...","fact":"..."}]}`,
        userPrompt: msg.slice(0, 700),
        maxTokens: 200,
        temperature: 0.1,
      });
      const parsed = extractorSchema.safeParse(raw);
      if (parsed.success) {
        for (const item of parsed.data.facts) {
          const res = await upsertMentorMemory({
            userId,
            ...item,
            source,
            confidence: 0.8,
            explicitSaveRequested: explicitRemember,
          });
          if (res.saved) saved.push(res.memory);
        }
      }
    } catch {
      // Deterministic extraction suffices
    }
  }

  return saved;
}

export const MEMORY_ARCHITECTURE_EXPLANATION = Object.freeze({
  before:
    'Previously, the mentor only saw the last few messages of the active web thread plus an unshared rolling summary, and saved facts only if the AI happened to emit a hidden tag — with no cross-sync to Telegram or UI editor.',
  now:
    'Now Room Zero uses Layered Unified Memory: (1) recent active turns within your token budget, (2) a compacted rolling conversation summary, and (3) durable tagged memories (goals, constraints, BSc background, decisions, struggles) extracted automatically, retrieved by relevance, editable right here, and shared live between Web Chat and Telegram.',
});
