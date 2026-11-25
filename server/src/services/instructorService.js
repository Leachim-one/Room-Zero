import { InstructorMessage } from '../models/InstructorMessage.js';
import { requestInstructorFeedback } from './groqService.js';
import { env } from '../config/env.js';
import { getEffectiveDisabledFeatures } from './featureToggleGuard.service.js';
import {
  getFeatureIdForProgressModule,
  getFeatureIdForStatsTrack,
} from '../config/featureRegistry.js';

/**
 * Deterministic rule-based fallback messages when Groq is unreachable,
 * times out, or runs offline. Ensures Room Zero NEVER crashes.
 */
export const generateFallbackFeedback = (facts = {}) => {
  const { outcome, accuracy, track, trigger, quotaMet, exhaustionReported } = facts;

  // Safety override for exhaustion
  if (exhaustionReported) {
    return {
      mentor: 'Your indicators reveal severe cognitive depletion. Stand down immediately, take your full rest, and speak with someone you trust.',
      drill: 'Training through acute exhaustion produces negative adaptations. Stand down, get at least 8 hours of sleep, and return recovered.',
      isFallback: true,
      model: 'safety-rule-override',
    };
  }

  // Day close feedback
  if (trigger === 'day_close') {
    if (quotaMet) {
      return {
        mentor: 'Daily quota satisfied with steady focus. Secure your full 7+ hours of sleep so neural consolidation takes effect.',
        drill: 'Quota met for today. Tomorrow the standard rises again; get your rest and do not compromise on sleep.',
        isFallback: true,
        model: 'rule-based-fallback',
      };
    } else {
      return {
        mentor: 'You fell short of today\'s quota target. Reflect on where the friction occurred, but never compromise your sleep or meals to make up for it.',
        drill: 'You left targets incomplete today. Excuses change nothing; adjust your focus tomorrow and execute.',
        isFallback: true,
        model: 'rule-based-fallback',
      };
    }
  }

  // Drill outcome feedback
  switch (outcome) {
    case 'up':
      return {
        mentor: `Superb execution with ${Math.round((accuracy || 1) * 100)}% accuracy. As difficulty rises, stay calm and rely on pure technique.`,
        drill: 'You cleared the speed and accuracy thresholds. Do not get comfortable; the next level will expose any remaining hesitation.',
        isFallback: true,
        model: 'rule-based-fallback',
      };
    case 'hold-tight':
      return {
        mentor: 'Your accuracy was solid, but response pace lagged behind the target. Time pressure is tightened to encourage faster recall.',
        drill: 'Accurate, but slow. Room Zero demands decisive calculation under pressure, not cautious delay.',
        isFallback: true,
        model: 'rule-based-fallback',
      };
    case 'down':
      return {
        mentor: 'Accuracy fell below 55%, indicating baseline strain. Stepping down one level provides space to rebuild clean precision.',
        drill: 'Inadequate precision. We drop one level not to coddle you, but to eliminate sloppy errors at the source.',
        isFallback: true,
        model: 'rule-based-fallback',
      };
    default:
      return {
        mentor: 'Performance was steady within the target boundary. Keep refining the edge cases where hesitation crept in.',
        drill: 'You held the line, but holding is not mastering. Increase your pace and sharpen your focus next round.',
        isFallback: true,
        model: 'rule-based-fallback',
      };
  }
};

/**
 * Coordinates instructor feedback generation:
 * Attempts Groq first, and seamlessly switches to rule-based fallback if Groq fails or times out.
 */
export const createInstructorFeedback = async ({
  userId,
  trigger = 'drill',
  track = 'maths',
  facts = {},
  exhaustionReported = false,
}) => {
  const payloadFacts = {
    trigger,
    track,
    ...facts,
    exhaustionReported,
  };

  let feedback;
  let fallbackReason = null;

  try {
    // Attempt Groq AI generation
    feedback = await requestInstructorFeedback(payloadFacts);
  } catch (groqError) {
    fallbackReason = groqError.message
      ? groqError.message.replace(/gsk_[a-zA-Z0-9_-]+/g, '[REDACTED]')
      : 'Groq API call failed or timed out';
    console.warn(`⚠️ Groq AI unavailable (${fallbackReason}). Seamlessly engaging rule-based instructor fallback.`);
    feedback = generateFallbackFeedback(payloadFacts);
  }

  // Persist message to database
  const messageDoc = await InstructorMessage.create({
    userId,
    trigger,
    track,
    facts: payloadFacts,
    mentor: feedback.mentor,
    drill: feedback.drill,
    isFallback: feedback.isFallback,
    fallbackReason,
    model: feedback.model,
  });

  const messageObj = messageDoc.toObject();
  if (env.NODE_ENV === 'development' && fallbackReason) {
    messageObj.fallbackReason = fallbackReason;
  }

  return messageObj;
};

/**
 * Retrieves the latest instructor message for a user.
 */
export const getLatestInstructorFeedback = async (userId) => {
  const effectiveDisabled = await getEffectiveDisabledFeatures(userId);
  const disabledSet = new Set(effectiveDisabled);

  const candidates = await InstructorMessage.find({ userId })
    .sort({ createdAt: -1 })
    .limit(20);

  const latest = candidates.find((doc) => {
    const featId =
      getFeatureIdForStatsTrack(doc.track) ||
      getFeatureIdForProgressModule(doc.track);
    return !featId || !disabledSet.has(featId);
  });

  if (!latest) {
    // Default initial greeting if no sessions yet (Groq AI active and ready)
    return {
      mentor: 'Welcome to Room Zero. Progress is built on steady deliberate practice, accurate self-assessment, and uncompromising recovery.',
      drill: 'Boilerplate is finished. Your first drill is ready. Step up and execute with precision.',
      isFallback: false,
      isInitial: true,
      fallbackReason: null,
      model: env.GROQ_MODEL || 'groq-ai',
      createdAt: new Date(),
    };
  }

  const latestObj = latest.toObject();
  if (env.NODE_ENV === 'development' && latest.fallbackReason) {
    latestObj.fallbackReason = latest.fallbackReason;
  }

  return latestObj;
};
