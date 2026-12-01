import { z } from 'zod';
import { MotivationVault } from './MotivationVault.model.js';
import { MotivationWisdom } from './MotivationWisdom.model.js';
import { MotivationSetting } from './MotivationSetting.model.js';
import { MotivationDelivery } from './MotivationDelivery.model.js';
import {
  ensureUserMotivationSeeded,
  evaluateRestAndHeavyState,
  isMotivationQuietHours,
  NEUTRAL_LOCKSCREEN_TITLE,
  NEUTRAL_LOCKSCREEN_BODY,
} from './motivationEngine.service.js';
import {
  encryptFieldText,
  decryptFieldText,
} from '../security/fieldCrypto.js';
import { WellbeingLog } from '../../models/WellbeingLog.js';
import { TrackState } from '../../models/TrackState.js';
import { DayLog } from '../../models/DayLog.js';
import { ConquestTrack } from '../conquest/ConquestTrack.model.js';
import { TrackStep } from '../conquest/TrackStep.model.js';
import { aiGateway } from '../../services/aiGateway.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../../services/csClock.service.js';
import { env } from '../../config/env.js';

export const SEED_VAULT_REASONS = Object.freeze([
  {
    key: 'love_family',
    theme: 'family',
    text: 'I love my family.',
  },
  {
    key: 'father_comfort',
    theme: 'family',
    text: 'I want to provide for my father with a comfortable home, a reliable car, and rest.',
  },
  {
    key: 'michael_the_great',
    theme: 'identity',
    text: 'Michael the Great — the discipline of Jordan, Tyson, and Phelps.',
  },
  {
    key: 'rise_and_try_again',
    theme: 'ambition',
    text: 'I will rise higher than anyone in Nigeria has before, and if I fail I try again and again.',
  },
  {
    key: 'thorn_into_strength',
    theme: 'resilience',
    text: 'Failure is a lesson and I turn the thorn into strength.',
  },
  {
    key: 'compete_with_yesterday',
    theme: 'identity',
    text: 'Every day I compete with who I was yesterday.',
  },
]);

export const SEED_WISDOM_ENTRIES = Object.freeze([
  {
    seedKey: 'stoic_marcus_obstacle',
    source: 'public_domain',
    attribution: 'Marcus Aurelius, Meditations (public domain)',
    text: 'The impediment to action advances action. What stands in the way becomes the way.',
    tags: ['setback', 'stoic', 'resilience'],
  },
  {
    seedKey: 'stoic_epictetus_control',
    source: 'public_domain',
    attribution: 'Epictetus, Enchiridion (public domain)',
    text: 'Focus your energy on what is within your control: your effort, your craft, and your next honest step.',
    tags: ['focus', 'stoic', 'steady'],
  },
  {
    seedKey: 'stoic_seneca_begin',
    source: 'public_domain',
    attribution: 'Seneca, Letters from a Stoic (public domain)',
    text: 'We suffer more often in imagination than in reality. Begin the first five minutes and clarity follows.',
    tags: ['morning', 'pre_task', 'stoic'],
  },
  {
    seedKey: 'paraphrase_jordan_reps',
    source: 'athlete_paraphrase',
    attribution: 'Paraphrased principle — Michael Jordan',
    text: 'Mastery is built by repeating fundamentals after thousands of misses, turning every missed shot into sharper footwork.',
    tags: ['identity', 'michael', 'setback'],
  },
  {
    seedKey: 'paraphrase_tyson_discipline',
    source: 'athlete_paraphrase',
    attribution: 'Paraphrased principle — Mike Tyson',
    text: 'Discipline means doing the quiet, unglamorous work even on mornings when you do not feel like doing it.',
    tags: ['morning', 'discipline', 'michael'],
  },
  {
    seedKey: 'paraphrase_phelps_consistency',
    source: 'athlete_paraphrase',
    attribution: 'Paraphrased principle — Michael Phelps',
    text: 'Stacking ordinary training days without skipping builds a margin that shows up when the race gets hard.',
    tags: ['consistency', 'bodyforge', 'michael'],
  },
  {
    seedKey: 'chess_pawn_promotion',
    source: 'chess_metaphor',
    attribution: 'Chess Craft — Original',
    text: 'A single pawn moving one square at a time under protection eventually promotes into a queen. Protect your structure and advance one square today.',
    tags: ['chess', 'steady', 'morning'],
  },
  {
    seedKey: 'chess_tactical_retreat',
    source: 'chess_metaphor',
    attribution: 'Chess Craft — Original',
    text: 'Grandmasters retreat a piece to a stronger square on purpose. Recovery is a tactical retreat that wins the endgame.',
    tags: ['chess', 'exhausted', 'recovery'],
  },
  {
    seedKey: 'original_tuition',
    source: 'original',
    attribution: 'Room Zero Original',
    text: 'A setback is tuition, not a verdict. Extract one lesson, write it down, and turn it into tomorrow’s first rep.',
    tags: ['setback', 'resilience'],
  },
]);

// Automated banned-pattern checks enforced across ALL intensities (Gentle, Steady, Fire)
export const BANNED_MOTIVATION_PATTERNS = Object.freeze([
  { code: 'shame', regex: /\b(pathetic|worthless|loser|disgusting|lazy\s+idiot|you\s+should\s+be\s+ashamed|you\s+disgust)\b/i },
  { code: 'family_leverage', regex: /\b(dad\s+will\s+die|mom\s+is\s+suffering\s+because\s+of\s+you|failing\s+your\s+sick|illness\s+is\s+on\s+you|before\s+it'?s\s+too\s+late\s+for\s+your\s+(dad|mom|father|mother))\b/i },
  { code: 'catastrophising', regex: /\b(you\s+will\s+ruin\s+your\s+life|everything\s+will\s+collapse|you'?ll\s+end\s+up\s+broke|total\s+failure\s+forever)\b/i },
  { code: 'belittling_others', regex: /\b(crush\s+those\s+losers|step\s+on\s+others|everyone\s+else\s+is\s+weak|inferior\s+people)\b/i },
  { code: 'false_guarantee', regex: /\b(100%\s+guaranteed|guaranteed\s+to\s+succeed|guaranteed\s+to\s+make\s+millions|you\s+will\s+definitely\s+get\s+rich)\b/i },
  { code: 'human_impersonation', regex: /\b(i\s+am\s+a\s+real\s+human|as\s+your\s+doctor|i\s+diagnose\s+you)\b/i },
]);

export const DISTRESS_KEYWORDS_REGEX =
  /\b(hopeless|worthless|can'?t\s+go\s+on|give\s+up\s+on\s+life|want\s+to\s+disappear|no\s+point\s+living|suicid|self-?harm)\b/i;

export const DETERMINISTIC_SUPPORTIVE_MESSAGE =
  'You have been carrying a heavy stretch, and you do not have to push through it alone. Please step back from intense targets today, protect your sleep, and reach out to someone you trust — a close friend, family member, or professional — to talk honestly about how you are feeling. (I am an automated software tool, not a human or clinician, and I have paused intense motivation prompts so you can breathe.)';

export function validateMotivationTone(text = '', { excludedThemes = [] } = {}) {
  const clean = String(text || '').trim();
  if (!clean) return { ok: false, violations: ['empty'] };

  const violations = [];
  for (const rule of BANNED_MOTIVATION_PATTERNS) {
    if (rule.regex.test(clean)) {
      violations.push(rule.code);
    }
  }

  if (
    Array.isArray(excludedThemes) &&
    excludedThemes.includes('family_hardship') &&
    /\b(illness|sick|hospital|cracked\s+plates|rusty\s+fridge|suffering|poverty)\b/i.test(clean)
  ) {
    violations.push('excluded_theme:family_hardship');
  }

  return { ok: violations.length === 0, violations };
}

export async function ensureMotivationVaultAndWisdomSeeded(userId) {
  let vault = await MotivationVault.findOne({ userId });
  if (!vault) {
    vault = await MotivationVault.create({
      userId,
      entries: SEED_VAULT_REASONS.map((r) => ({
        key: r.key,
        theme: r.theme,
        textEnc: encryptFieldText(r.text),
        enabled: true,
      })),
      excludedThemes: ['family_hardship'],
      chessMetaphorsEnabled: false,
    });
  }

  const wisdomCount = await MotivationWisdom.countDocuments({ userId });
  if (wisdomCount === 0) {
    await MotivationWisdom.bulkWrite(
      SEED_WISDOM_ENTRIES.map((w) => ({
        updateOne: {
          filter: { userId, seedKey: w.seedKey },
          update: {
            $setOnInsert: {
              userId,
              seedKey: w.seedKey,
              source: w.source,
              attribution: w.attribution,
              sourceUrl: '',
              text: w.text,
              tags: w.tags,
              useCount: 0,
              enabled: true,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }

  return vault;
}

export function decryptVaultDoc(vault) {
  if (!vault) return null;
  return {
    excludedThemes: vault.excludedThemes || ['family_hardship'],
    chessMetaphorsEnabled: Boolean(vault.chessMetaphorsEnabled),
    intensePausedUntil: vault.intensePausedUntil || null,
    entries: (vault.entries || []).map((e) => ({
      id: String(e._id),
      key: e.key,
      theme: e.theme,
      text: decryptFieldText(e.textEnc),
      enabled: e.enabled !== false,
    })),
  };
}

export function evaluateExhaustionGuard({ wellbeingLogs = [], pressureIndex = 50, userText = '' } = {}) {
  const restState = evaluateRestAndHeavyState(wellbeingLogs, { restAware: true, maxPerDay: 4 });
  const latest = wellbeingLogs[0] || null;
  const shortSleep = latest && typeof latest.sleepHours === 'number' && latest.sleepHours < 6;
  const lowEnergy = latest && typeof latest.energy === 'number' && latest.energy <= 2;
  const highPressure = Number(pressureIndex || 0) >= 80;
  const distressDetected =
    restState.shouldSuggestTrustedPerson ||
    Boolean(latest?.safetyEscalation) ||
    DISTRESS_KEYWORDS_REGEX.test(String(userText || ''));

  const exhausted = Boolean(restState.recoveryMode || shortSleep || lowEnergy || highPressure);

  const nonNegotiables = [
    '10 minutes of CS Track (one small concept or commit)',
    'Body Forge: respect rest days & pain limits — light mobility or 10-minute walk only',
    'Active Venture: one tiny 5-minute step (1 observation or 1 log entry)',
  ];

  return {
    exhausted,
    distressDetected,
    sleepHours: latest?.sleepHours ?? null,
    energy: latest?.energy ?? null,
    consecutiveHeavyDays: restState.consecutiveHeavyDays,
    consecutiveStrainedDays: restState.consecutiveStrainedDays,
    minimumViableDay: nonNegotiables,
  };
}

const composedSchema = z.object({
  text: z.string().min(40).max(650),
  nextAction: z.string().min(5).max(160),
});

export function buildDeterministicComposedMessage({
  userName = 'Michael',
  trigger = 'morning',
  intensity = 'steady', // 'gentle' | 'steady' | 'fire'
  realStats = {},
  reasonText = '',
  wisdomText = '',
  exhaustion = {},
  chessStyle = false,
}) {
  if (exhaustion.distressDetected) {
    return {
      text: DETERMINISTIC_SUPPORTIVE_MESSAGE,
      nextAction: 'Protect tonight’s sleep and message someone you trust.',
      mode: 'deterministic_support',
      intensityUsed: 'gentle',
    };
  }

  const streak = Number(realStats.csStreak || 0);
  const doneToday = Number(realStats.doneToday || 0);
  const nextTask = realStats.nextAction || 'start a focused 5-minute block on your top priority';

  if (exhaustion.exhausted) {
    const sleepNote =
      exhaustion.sleepHours !== null ? `${exhaustion.sleepHours}h sleep logged. ` : '';
    const metaphor = chessStyle
      ? 'Strong players make a tactical retreat to win the endgame.'
      : 'Strong people retreat on purpose so they can climb tomorrow.';
    return {
      text:
        `${sleepNote}${metaphor} Shrink today to your minimum viable day (3 non-negotiables, never sacrificing 7+ hours of sleep or training through pain): ` +
        `10 minutes of CS, gentle recovery only, and one 5-minute check-in. Start with just 5 minutes right now, then rest early.`,
      nextAction: 'Do 5 calm minutes on one non-negotiable, then protect 7+ hours of sleep.',
      mode: 'tactical_retreat',
      intensityUsed: 'gentle',
    };
  }

  const ack =
    streak > 0
      ? `${userName}, ${streak}-day CS streak active (${doneToday} logged today).`
      : `${userName}, fresh board today (${doneToday} logged so far).`;

  const reasonLine = reasonText
    ? `Anchor: ${reasonText}`
    : 'You are building a life of real craft, independence, and comfort for the people you love.';

  const futureImage =
    trigger === 'setback'
      ? 'That miss is tuition — write down the one lesson and turn it into tomorrow’s sharper first rep.'
      : 'Picture the quiet satisfaction of a home built on real skill and steady daily execution.';

  const closingByIntensity = {
    gentle: 'Five quiet minutes counts. Open the file and begin gently.',
    steady: chessStyle
      ? 'One protected pawn move at a time. Make the next 5-minute move now.'
      : 'You do not need to feel ready — only start the first five minutes.',
    fire: chessStyle
      ? 'The board is yours, Michael. Every square is earned by discipline — play your best 5-minute move right now.'
      : 'Discipline beats mood every time, Michael. Claim the next five minutes and build the craft.',
  };

  const wisdomSuffix = wisdomText ? ` (${wisdomText})` : '';
  const text = `${ack} ${reasonLine} ${futureImage} Next 5-minute action: ${nextTask}. ${
    closingByIntensity[intensity] || closingByIntensity.steady
  }${wisdomSuffix}`;

  return {
    text,
    nextAction: nextTask,
    mode: 'deterministic_composed',
    intensityUsed: intensity,
  };
}

/**
 * Full P2 Structured Motivation Composer (Groq via AI Gateway + Zod + Tone Filter + Deterministic Fallback).
 */
export async function composeMotivationMessage(
  userId,
  {
    trigger = 'morning',
    intensity = null, // 'gentle' | 'steady' | 'fire'
    userText = '',
    useAi = true,
    isExternalPush = false,
    now = new Date(),
  } = {}
) {
  const [setting, vaultDoc, wellbeingLogs, csState, todayLog, activeTrack] = await Promise.all([
    ensureUserMotivationSeeded(userId),
    ensureMotivationVaultAndWisdomSeeded(userId),
    WellbeingLog.find({ userId }).sort({ date: -1 }).limit(7).lean(),
    TrackState.findOne({ userId, track: 'cs' }).lean(),
    DayLog.findOne({ userId }).sort({ date: -1 }).lean(),
    ConquestTrack.findOne({ userId, kind: 'exclusive', status: 'active' }).lean(),
  ]);

  const vault = decryptVaultDoc(vaultDoc);
  const exhaustion = evaluateExhaustionGuard({ wellbeingLogs, userText });

  // Pause intense messaging automatically when persistent low mood / distress is detected
  if (exhaustion.distressDetected) {
    vaultDoc.intensePausedUntil = new Date(now.getTime() + 48 * 3600 * 1000);
    await vaultDoc.save();
    const support = buildDeterministicComposedMessage({ exhaustion });
    return {
      ...support,
      usedAi: false,
      exhaustion,
      lockScreen: { title: NEUTRAL_LOCKSCREEN_TITLE, body: NEUTRAL_LOCKSCREEN_BODY },
    };
  }

  let effectiveIntensity =
    intensity ||
    (setting.intensity === 1 ? 'gentle' : setting.intensity === 3 ? 'fire' : 'steady');
  if (vault.intensePausedUntil && new Date(vault.intensePausedUntil) > now && effectiveIntensity === 'fire') {
    effectiveIntensity = 'steady';
  }
  if (exhaustion.exhausted) {
    effectiveIntensity = 'gentle';
  }

  let nextVentureStep = null;
  if (activeTrack) {
    nextVentureStep = await TrackStep.findOne({
      userId,
      track_id: activeTrack._id,
      done_at: null,
    })
      .sort({ phase: 1, position: 1 })
      .lean();
  }

  const excluded = isExternalPush ? vault.excludedThemes : [];
  const allowedReasons = vault.entries.filter(
    (e) => e.enabled && !excluded.includes(e.theme)
  );
  const pickedReason =
    allowedReasons.length > 0
      ? allowedReasons[Math.floor(now.getTime() / 60000) % allowedReasons.length]
      : null;

  const wisdomFilter = { userId, enabled: true };
  if (vault.chessMetaphorsEnabled) {
    wisdomFilter.source = { $in: ['chess_metaphor', 'public_domain', 'athlete_paraphrase', 'channel_note', 'original'] };
  }
  const wisdomPool = await MotivationWisdom.find(wisdomFilter).sort({ useCount: 1 }).limit(10).lean();
  const pickedWisdom = wisdomPool[0] || null;

  const realStats = {
    csStreak: csState?.csStreak || 0,
    doneToday: todayLog?.topicsCompletedCount || 0,
    nextAction: nextVentureStep
      ? `Spend 5 minutes starting "${nextVentureStep.title}"`
      : 'Spend 5 minutes on your active CS Track stage',
  };

  let result = buildDeterministicComposedMessage({
    userName: 'Michael',
    trigger,
    intensity: effectiveIntensity,
    realStats,
    reasonText: pickedReason?.text || '',
    wisdomText: pickedWisdom ? `${pickedWisdom.text} — ${pickedWisdom.attribution}` : '',
    exhaustion,
    chessStyle: vault.chessMetaphorsEnabled,
  });
  let usedAi = false;

  // Optional Groq polishing via AI Gateway (strictly validated; NEVER used on distress/exhaustion)
  if (useAi && !exhaustion.exhausted && !exhaustion.distressDetected && env.NODE_ENV !== 'test') {
    try {
      const prompt = [
        `Write one motivating message for Michael (trigger: ${trigger}, intensity: ${effectiveIntensity}).`,
        `Real data ONLY (never invent any numbers): CS streak ${realStats.csStreak} days, topics done today ${realStats.doneToday}.`,
        pickedReason ? `Personal reason excerpt: "${pickedReason.text}"` : '',
        `One <=5 min next action: "${realStats.nextAction}"`,
        vault.chessMetaphorsEnabled ? 'Optional light chess metaphor encouraged.' : '',
        'STRICT RULES: Zero shame, zero guilt-tripping, zero family illness/hardship leverage, zero guarantees of wealth/success, zero belittling others. Warm, hopeful, grounded, concise (under 480 chars).',
        'Return ONLY JSON: {"text":"...","nextAction":"..."}',
      ]
        .filter(Boolean)
        .join('\n');

      const aiRes = await aiGateway.completeJson({
        messages: [
          { role: 'system', content: 'You are a grounded performance coach. Output strict JSON only.' },
          { role: 'user', content: prompt },
        ],
        schema: composedSchema,
        temperature: 0.5,
      });

      const parsed = composedSchema.safeParse(aiRes?.data || aiRes);
      if (parsed.success) {
        const toneCheck = validateMotivationTone(parsed.data.text, { excludedThemes: excluded });
        if (toneCheck.ok) {
          result = {
            text: parsed.data.text,
            nextAction: parsed.data.nextAction,
            mode: 'ai_composed',
            intensityUsed: effectiveIntensity,
          };
          usedAi = true;
        }
      }
    } catch {
      // Fall back cleanly to deterministic message
    }
  }

  // Final tone-guard verification even on deterministic output
  const finalCheck = validateMotivationTone(result.text, { excludedThemes: excluded });
  if (!finalCheck.ok) {
    result = buildDeterministicComposedMessage({
      userName: 'Michael',
      trigger,
      intensity: 'gentle',
      realStats,
      reasonText: '',
      exhaustion,
      chessStyle: false,
    });
  }

  if (pickedWisdom?._id) {
    await MotivationWisdom.updateOne({ _id: pickedWisdom._id }, { $inc: { useCount: 1 } }).catch(() => {});
  }

  const tz = sanitizeTimezone(setting.timezone || env.DEFAULT_TZ || 'Africa/Lagos');
  const nowObj = getAuthoritativeNow(tz, now);
  const quietActive = isMotivationQuietHours(nowObj.localTimeHHMM, setting.quiet_hours);

  const delivery = await MotivationDelivery.create({
    userId,
    localDate: nowObj.localDate,
    trigger: 'name',
    module: activeTrack?.slug === 'meta_ai_ads' ? 'meta_ads' : 'all',
    intensity: effectiveIntensity === 'gentle' ? 1 : effectiveIntensity === 'fire' ? 3 : 2,
    inAppTitle: exhaustion.exhausted ? 'Tactical Retreat' : 'Motivate Me',
    inAppBody: result.text,
    lockScreenTitle: NEUTRAL_LOCKSCREEN_TITLE,
    lockScreenBody: NEUTRAL_LOCKSCREEN_BODY,
    targetUrl: activeTrack ? '/ventures' : '/cs',
    isPrivate: true,
    isRecoveryMode: Boolean(exhaustion.exhausted),
    isHeavySupport: Boolean(exhaustion.distressDetected),
    channelsAttempted: [{ channel: 'inApp', status: 'sent', detail: 'On-demand composer' }],
  });

  return {
    ...result,
    usedAi,
    quietActive,
    exhaustion,
    deliveryId: String(delivery._id),
    lockScreen: {
      title: NEUTRAL_LOCKSCREEN_TITLE,
      body: NEUTRAL_LOCKSCREEN_BODY,
    },
  };
}
