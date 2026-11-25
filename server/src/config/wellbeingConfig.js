/**
 * Body Forge v2 - Wellbeing, Check-Ins & Motivational Guardrails Configuration (BF-7)
 * Every threshold, crisis keyword, local helpline, volume adjustment,
 * and instructor tone protocol lives here for easy tuning.
 */

export const WELLBEING_CONFIG = {
  // Biometric & Psychological Check-In Thresholds
  THRESHOLDS: {
    LOW_MOOD_THRESHOLD: 2, // Mood <= 2 triggers light movement & Mentor care
    LOW_ENERGY_THRESHOLD: 2, // Energy <= 2 triggers volume ease
    LOW_SLEEP_HOURS_THRESHOLD: 6.0, // < 6 hours sleep triggers CNS recovery ease
    HIGH_STRESS_THRESHOLD: 4, // Stress >= 4 triggers restorative advice
    PERSISTENT_LOW_MOOD_DAYS: 3, // >= 3 consecutive days flags compassionate check-in
  },

  // Intensity & Volume Adjustments based on Check-in
  ADJUSTMENTS: {
    LOW_ENERGY_OR_SLEEP: {
      volumeScaleMultiplier: 0.8, // -20% volume ease
      rationale: 'Low sleep or energy reported. Calisthenic volume reduced by 20% to prevent central nervous system depletion.',
    },
    MILD_SORENESS: {
      volumeScaleMultiplier: 0.9, // -10% volume ease
      rationale: 'Mild muscular soreness reported. Adjusted set volume to support blood flow without excessive tissue breakdown.',
    },
    SHARP_PAIN_OR_JOINT_STRAIN: {
      volumeScaleMultiplier: 0.0, // Complete stop or mobility only
      sessionAdjustment: 'mandatory_rest',
      rationale: 'Sharp joint discomfort reported. Immediate cessation of mechanical loading. Rest and mobility prioritized.',
    },
  },

  // Crisis & Self-Harm Detection Keywords
  // STRICT SAFETY RULE: Any match triggers a DETERMINISTIC supportive message (NO GROQ).
  CRISIS_KEYWORDS: [
    'suicide',
    'kill myself',
    'killing myself',
    'end my life',
    'ending my life',
    'want to die',
    'wishing i was dead',
    'better off dead',
    'self-harm',
    'self harm',
    'cut myself',
    'cutting myself',
    'hurt myself',
    'hurting myself',
    'no reason to live',
    'give up on life',
    'can\'t go on',
    'cant go on',
    'end it all',
    'ending it all',
    'feel hopeless',
    'feeling hopeless',
    'completely hopeless',
    'totally hopeless',
    'life is hopeless',
  ],

  // Deterministic Supportive Emergency Response (Strictly NO Groq, NO hallucination)
  DETERMINISTIC_SAFETY_RESPONSE: {
    headline: 'You Are Not Alone. Your Life and Wellbeing Come First.',
    message:
      'We hear that things are feeling overwhelming right now. Body Forge and Antigravity are athletic training tools, not a therapy or emergency service. Your health, safety, and life are infinitely more important than any workout, quota, or program. Please pause training and connect right now with someone you trust, or reach out to compassionate professionals available 24/7.',
    localHelplines: [
      {
        country: 'Nigeria (Lagos & Nationwide)',
        name: 'Nigeria Suicide Prevention & Crisis Helpline',
        contact: '0806 210 6493 / 0809 210 6493',
        description: '24/7 confidential crisis intervention and mental health support.',
      },
      {
        country: 'Nigeria (Lagos)',
        name: 'She Writes Woman Mental Health Helpline',
        contact: '0800 800 2000 (Toll Free)',
        description: 'Toll-free compassionate listening and professional counseling referral.',
      },
      {
        country: 'Nigeria (Lagos State Emergency)',
        name: 'Lagos State Emergency Service',
        contact: '112 / 767',
        description: 'Immediate emergency medical and crisis response.',
      },
      {
        country: 'International / Global',
        name: 'Find A Helpline Worldwide',
        contact: 'https://findahelpline.com',
        description: 'Free, confidential support from local crisis centers in 130+ countries.',
      },
      {
        country: 'United States & Canada',
        name: 'Suicide & Crisis Lifeline',
        contact: 'Call or Text 988',
        description: '24/7 free, confidential crisis counseling.',
      },
      {
        country: 'United Kingdom',
        name: 'Samaritans Helpline',
        contact: 'Call 116 123',
        description: '24/7 free listening service.',
      },
    ],
  },

  // Deterministic Rule-Based Fallback Messages for "I Feel Down"
  // Used if Groq is offline or unavailable.
  // 3 sentences at most with ONE tiny action and 1% better framing, zero shame.
  FEEL_DOWN_MENTOR_FALLBACKS: [
    {
      tinyAction: 'Drink a full glass of cold water and step outside for 2 minutes of fresh air.',
      message:
        'Heavy days are a natural part of being human, not a failure of your discipline. Your only job right now is not to conquer the mountain, but to take one breath and take care of your body. Drink a full glass of cold water, step outside for two minutes, and let today be a gentle 1% better.',
    },
    {
      tinyAction: 'Lie flat on the floor with your legs elevated on a chair or bed for 3 minutes.',
      message:
        'When your nervous system is carrying heavy weight, pushing harder produces friction instead of power. Give yourself full permission to stand down from all expectations today without guilt. Lie flat on the floor with your legs elevated for three minutes, breathe slowly, and let your body reset.',
    },
    {
      tinyAction: 'Write down one small thing that is out of your hands, and set the paper aside.',
      message:
        'You do not have to fix everything today to keep your foundation intact. Progress in Room Zero is built on showing up kindly for yourself when momentum feels far away. Take one small breath, write down one worry to set aside, and know that resting today is productive training.',
    },
    {
      tinyAction: 'Perform 5 slow, unhurried neck rolls and gentle wrist circles.',
      message:
        'Low mood often locks tension directly into your posture and breathing without you noticing. Notice where your shoulders are resting right now and consciously drop them away from your ears. Do five slow neck rolls and gentle wrist circles; that small release is your 1% victory for today.',
    },
  ],

  // System Prompt for Groq when generating "I Feel Down" response (Online mode)
  FEEL_DOWN_GROQ_SYSTEM_PROMPT: `You are The Mentor inside Room Zero's Body Forge.
A trainee has pressed the "I feel down" button.
STRICT PERSONA RULES:
1. Warm, practical, stoic yet deeply compassionate.
2. EXACTLY 3 SENTENCES AT MOST. Never exceed 3 sentences.
3. Include EXACTLY ONE tiny, accessible physical or mental action (e.g. drinking water, 2 minutes of sunlight, 3 slow diaphragmatic breaths, lying down with elevated legs).
4. Emphasize White Room "1% better" framing: showing kindness to yourself when low is an elite discipline.
5. ZERO shame, ZERO toxic positivity, ZERO demanding athletic hustle.
6. The Drill Instructor is STRICTLY SILENT. Do not include drill instructor commentary.
7. Return JSON format: { "mentorMessage": "3 sentences max", "tinyAction": "Single concise action phrase" }`,
};
