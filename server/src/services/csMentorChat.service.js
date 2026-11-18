import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import {
  buildCsMentorSystemPrompt,
  CS_MENTOR_QUICK_ACTIONS,
} from '../config/csMentorPrompt.js';
import {
  buildPrivacySafeAiContext,
  getOrCreateProfile,
} from './csMentorProfile.service.js';
import { formatDayLedgerResponse } from './csMentorLedger.service.js';
import { getCurrentCurriculumState } from './curriculum.service.js';
import { performWebResearch, shouldRunWebResearch } from './csWebResearch.service.js';
import { getMoneyOverviewAndLedger } from './csCurrency.service.js';
import { streamGroqChat } from './groqService.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function parseStructuredMarkers(rawText = '') {
  const memoryFacts = [];
  let targetedForm = null;

  let clean = String(rawText || '').replace(
    /<!--MEMORY_FACT:\s*(\{[\s\S]*?\})\s*-->/g,
    (_, jsonStr) => {
      try {
        const obj = JSON.parse(jsonStr);
        if (obj?.fact && typeof obj.fact === 'string') {
          memoryFacts.push({
            category: ['decision', 'preference', 'blocker', 'goal', 'skill', 'life', 'context'].includes(
              obj.category
            )
              ? obj.category
              : 'context',
            fact: obj.fact.trim().slice(0, 480),
          });
        }
      } catch {
        // Ignore malformed control comment
      }
      return '';
    }
  );

  clean = clean.replace(
    /<!--TARGETED_FORM:\s*(\{[\s\S]*?\})\s*-->/g,
    (_, jsonStr) => {
      try {
        const obj = JSON.parse(jsonStr);
        if (obj?.title && Array.isArray(obj?.fields) && obj.fields.length > 0) {
          targetedForm = obj;
        }
      } catch {
        // Ignore malformed targeted form
      }
      return '';
    }
  );

  return {
    cleanText: clean.trim(),
    memoryFacts,
    targetedForm,
  };
}

export async function listThreads(userId) {
  return CsMentorThread.find({ userId, archived: { $ne: true } })
    .sort({ lastMessageAt: -1 })
    .limit(40)
    .lean();
}

export async function createThread(userId, { title = 'New Mentor Session' } = {}) {
  const doc = await CsMentorThread.create({
    userId,
    title: String(title || 'New Mentor Session').trim().slice(0, 140),
    lastMessageAt: new Date(),
  });
  return doc.toObject();
}

export async function deleteThread(userId, threadId) {
  const thread = await CsMentorThread.findOneAndDelete({ _id: threadId, userId });
  if (!thread) throw ApiError.notFound('Mentor thread not found');
  await CsMentorMessage.deleteMany({ threadId: thread._id, userId });
  return { deletedId: String(thread._id) };
}

export async function getThreadMessages(userId, threadId) {
  const thread = await CsMentorThread.findOne({ _id: threadId, userId }).lean();
  if (!thread) throw ApiError.notFound('Mentor thread not found');
  const messages = await CsMentorMessage.find({ threadId: thread._id, userId })
    .sort({ createdAt: 1 })
    .limit(120)
    .lean();
  return { thread, messages };
}

export async function deleteMemoryFact(userId, memoryId) {
  const profile = await getOrCreateProfile(userId);
  const before = profile.memoryFacts.length;
  profile.memoryFacts = profile.memoryFacts.filter((m) => String(m._id) !== String(memoryId));
  if (profile.memoryFacts.length === before) {
    throw ApiError.notFound('Memory fact not found');
  }
  await profile.save();
  return { memoryFacts: profile.memoryFacts };
}

/**
 * Streams a live AI Mentor reply using Section 2B vision, profile, privacy-safe life context,
 * CS curriculum progress, recent day ledger, persistent memory, and live cited web research.
 */
export async function streamMentorReply({
  userId,
  user = null,
  threadId = null,
  userMessage = '',
  quickActionId = null,
  enableWebResearch = 'auto', // 'auto' | 'always' | 'off'
  extraContext = null,
  onEvent,
  signal,
}) {
  const tz = user?.timezone || DEFAULT_TZ;
  let thread = threadId
    ? await CsMentorThread.findOne({ _id: threadId, userId })
    : null;
  if (!thread) {
    thread = await CsMentorThread.create({
      userId,
      title: 'Mentor Consultation',
      lastMessageAt: new Date(),
    });
  }

  let effectiveText = String(userMessage || '').trim();
  const quickAction = CS_MENTOR_QUICK_ACTIONS.find((q) => q.id === quickActionId) || null;
  if (!effectiveText && quickAction) {
    effectiveText = quickAction.prompt;
  }
  if (!effectiveText) {
    throw ApiError.badRequest('Message content cannot be empty');
  }

  // Save user turn
  const savedUserMsg = await CsMentorMessage.create({
    userId,
    threadId: thread._id,
    role: 'user',
    content: effectiveText,
    quickAction: quickAction?.id || null,
  });

  if (thread.messageCount === 0 && (thread.title === 'New Mentor Session' || thread.title === 'Mentor Consultation')) {
    thread.title = (quickAction?.label || effectiveText).slice(0, 70);
  }
  thread.lastMessageAt = new Date();
  thread.messageCount = (thread.messageCount || 0) + 1;
  await thread.save();

  if (typeof onEvent === 'function') {
    onEvent('thread', { thread: thread.toJSON(), userMessage: savedUserMsg.toJSON() });
  }

  // Gather privacy-safe context in parallel
  const [aiCtx, curriculumState, recentLedgers, historyMsgs, moneyOverview] = await Promise.all([
    buildPrivacySafeAiContext(userId, tz),
    getCurrentCurriculumState(userId, tz).catch(() => null),
    CsDayLedger.find({ userId }).sort({ date: -1 }).limit(7).lean(),
    CsMentorMessage.find({ threadId: thread._id, userId })
      .sort({ createdAt: -1 })
      .limit(18)
      .lean(),
    getMoneyOverviewAndLedger(userId, tz).catch(() => null),
  ]);

  const curriculumSummary = curriculumState
    ? {
        currentLevel: curriculumState.currentLevel?.title,
        currentLevelId: curriculumState.currentLevel?.levelId,
        overallPercent: curriculumState.overallProgress?.percent,
        completedItems: curriculumState.overallProgress?.completedItems,
        totalItems: curriculumState.overallProgress?.totalItems,
        dailyQuota: curriculumState.quota,
        todaysMissionTopics: (curriculumState.todaysMission?.topics || []).map((t) => t.text),
      }
    : null;

  const recentLedgerSummary =
    recentLedgers.length > 0
      ? recentLedgers.map((l) => formatDayLedgerResponse(l, false))
      : null;

  // Live web research if triggered
  let researchData = { results: [], usedLiveSearch: false, providers: [] };
  const needsResearch =
    enableWebResearch === 'always' ||
    (enableWebResearch !== 'off' &&
      (shouldRunWebResearch(effectiveText) ||
        ['audit_curriculum', 'wealth_ladder'].includes(quickAction?.id)));

  if (needsResearch) {
    if (typeof onEvent === 'function') {
      onEvent('status', { phase: 'researching', label: 'Running live web research...' });
    }
    researchData = await performWebResearch(effectiveText, { maxResults: 4 });
    if (typeof onEvent === 'function' && researchData.results.length > 0) {
      onEvent('sources', { sources: researchData.results, providers: researchData.providers });
    }
  }

  const systemPrompt = buildCsMentorSystemPrompt({
    profile: aiCtx.profile,
    memoryFacts: aiCtx.memoryFacts,
    curriculumSummary,
    recentLedgerSummary,
    publicLifeSummary: aiCtx.publicLifeSummary,
    webResearchResults: researchData.results,
    moneyOverview,
  });

  const chronologicalHistory = [...historyMsgs]
    .reverse()
    .slice(0, 16)
    .map((m) => ({ role: m.role, content: m.content }));

  if (extraContext) {
    chronologicalHistory.push({
      role: 'user',
      content: `Additional UI context: ${JSON.stringify(extraContext)}`,
    });
  }

  let rawAssistantText = '';
  let modelUsed = env.GROQ_MODEL;

  try {
    const streamed = await streamGroqChat({
      feature: 'cs_mentor_chat',
      messages: [{ role: 'system', content: systemPrompt }, ...chronologicalHistory],
      signal,
      onDelta: (delta) => {
        // Guard against leaking partial HTML comment control tags in visible stream?
        // Clean markers at end; strip comment marker prefixes progressively if starting
        if (typeof onEvent === 'function') {
          onEvent('delta', { delta });
        }
      },
    });
    rawAssistantText = streamed.content || '';
    modelUsed = streamed.model || env.GROQ_MODEL;
  } catch (err) {
    if (signal?.aborted) throw err;
    // Honest degraded fallback when Groq is offline/rate-limited
    const nextTopic = curriculumSummary?.todaysMissionTopics?.[0] || 'your current core module';
    rawAssistantText = `The live AI model couldn't respond right now (${err?.message || 'upstream timeout'}), so let's keep things simple from your saved progress. Today, open ${nextTopic} and run a focused one-hour learning block followed by two hours of building something small you can actually test.\n\nKeep moving forward for the real reason you set: "${aiCtx.profile.ambitionStatement}"\n\nStart a timer on your next block now, and tell me what you get working when you wrap up.`;
    if (typeof onEvent === 'function') {
      onEvent('delta', { delta: rawAssistantText });
    }
  }

  const { cleanText, memoryFacts, targetedForm } = parseStructuredMarkers(rawAssistantText);

  if (memoryFacts.length > 0) {
    const profile = await CsMentorProfile.findOne({ userId });
    if (profile) {
      const existingFacts = new Set(profile.memoryFacts.map((m) => m.fact.toLowerCase()));
      let changed = false;
      for (const mf of memoryFacts) {
        if (!existingFacts.has(mf.fact.toLowerCase())) {
          profile.memoryFacts.unshift({
            ...mf,
            sourceThreadId: thread._id,
          });
          changed = true;
        }
      }
      if (changed) {
        profile.memoryFacts = profile.memoryFacts.slice(0, 80);
        await profile.save();
      }
    }
  }

  const savedAssistantMsg = await CsMentorMessage.create({
    userId,
    threadId: thread._id,
    role: 'assistant',
    content: cleanText || rawAssistantText,
    quickAction: quickAction?.id || null,
    sources: researchData.results,
    targetedForm,
    modelUsed,
  });

  thread.lastMessageAt = new Date();
  thread.messageCount = (thread.messageCount || 0) + 1;
  await thread.save();

  return {
    thread: thread.toJSON(),
    userMessage: savedUserMsg.toJSON(),
    assistantMessage: savedAssistantMsg.toJSON(),
    extractedMemoryFacts: memoryFacts,
    sources: researchData.results,
  };
}
