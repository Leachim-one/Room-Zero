import test from 'node:test';
import assert from 'node:assert/strict';

import {
  USER_AMBITION_VERBATIM,
  CS_MENTOR_QUICK_ACTIONS,
  buildCsMentorSystemPrompt,
} from '../src/config/csMentorPrompt.js';
import { formatDayLedgerResponse } from '../src/services/csMentorLedger.service.js';

test('CS-P1-01: System prompt embeds verbatim Section 2B.A ambition, Section 2B.B rules, and Section 1 constraints', () => {
  const prompt = buildCsMentorSystemPrompt({
    profile: {
      preferredName: 'Chidi',
      timezone: 'Africa/Lagos',
      onboardingCompleted: true,
      onboarding: {
        goals: 'Build global full-stack products from Nigeria',
        dailyAvailableHours: 3,
      },
    },
    memoryFacts: [{ category: 'decision', fact: 'Focus on React + Node + Fintech APIs first.' }],
    publicLifeSummary: [
      { date: '2026-11-17', category: 'power_connectivity', title: 'Low power afternoon', impactOnStudy: 'lighter_load' },
    ],
    webResearchResults: [
      { title: 'Paystack Docs', url: 'https://paystack.com/docs', snippet: 'Payment gateway APIs in Nigeria', provider: 'duckduckgo' },
    ],
  });

  // Exact verbatim check for Section 2B.A
  assert.ok(
    prompt.includes(USER_AMBITION_VERBATIM),
    'System prompt must include Section 2B.A verbatim statement'
  );
  // Section 2B.B key safeguards
  assert.match(prompt, /ownership economics|equity in products/i);
  assert.match(prompt, /7 hours of sleep/i);
  assert.match(prompt, /Ponzi/i);
  // Section 1 constraints
  assert.match(prompt, /Nigeria/i);
  assert.match(prompt, /girlfriend/i);
  // Cited web sources injected
  assert.match(prompt, /https:\/\/paystack\.com\/docs/);
  // All 9 quick actions present
  assert.equal(CS_MENTOR_QUICK_ACTIONS.length, 9);
});

test('CS-P1-02: formatDayLedgerResponse hides private moodEnergy details from shared/AI views', () => {
  const secretHidden = formatDayLedgerResponse(
    {
      date: '2026-11-17',
      secondsLearned: 3600,
      secondsBuilt: 7200,
      moodEnergy: { mood: 'anxious secret', energy: 3, isPrivate: true },
    },
    false
  );
  assert.equal(secretHidden.hoursLearned, 1);
  assert.equal(secretHidden.hoursBuilt, 2);
  assert.equal(secretHidden.moodEnergy.mood, null);
  assert.equal(secretHidden.moodEnergy.energy, null);
  assert.equal(secretHidden.moodEnergy.isPrivate, true);
});
