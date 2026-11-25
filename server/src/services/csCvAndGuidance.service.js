import { callGroqJson } from './groqService.js';

export const BY_HAND_VS_AI_PLAYBOOK = Object.freeze({
  summary:
    'Learn every core concept BY HAND until you can read, trace, and debug it without help; then bring AI in as a pair programmer and reviewer — never as a substitute for understanding every line you ship.',
  rules: [
    'Phase 1 (Foundations / Stages 1–6): Write syntax, loops, functions, state flow, and small scripts by hand first. If you cannot explain what line 12 does in plain English, do not paste AI code into your repo.',
    'Phase 2 (Building Apps / Stage 7+): Draft architecture and data models yourself, use AI cleanly to brainstorm edge cases, scaffold repetitive boilerplate, or generate unit test templates, then read & refactor every line.',
    'Interview & Client Reality: Nigerian, Beninese, and international remote interviews ask you to trace bugs live without prompting tools. Honesty also builds trust — state cleanly in interviews or READMEs when AI assisted your workflow while owning every architectural decision.',
  ],
});

/**
 * Analyzes pasted CV/resume text deterministically + optionally enriches with Groq rewrites,
 * honoring the trainee's completed BSc in Computer Science & Benin/Nigeria/Remote market targets.
 */
export async function reviewUserCv({
  cvText = '',
  targetRoles = 'Junior Full-Stack Developer / Cloud Trainee (Benin, Nigeria & Remote)',
  profile = null,
} = {}) {
  const cleanCv = String(cvText || '').trim();
  const hasCvText = cleanCv.length >= 40;
  const degreeNote =
    profile?.education?.degree || 'BSc in Computer Science (University graduate)';

  if (!hasCvText) {
    return {
      hasCvText: false,
      degreeRecognized: degreeNote,
      atsReadinessScore: 0,
      encouragement:
        `You already earned your ${degreeNote} — that puts you past an important academic hurdle. Don't wait until you "feel ready" to put a clean 1-page ATS CV together. Build it now and upgrade project bullets as each Room Zero stage ships.`,
      recommendedSections: [
        '1. Header: Name, City/Country (Cotonou / Lagos — Open to Remote), Email, GitHub URL, LinkedIn URL.',
        '2. Crisp 2-line Summary: Computer Science BSc graduate building full-stack MERN web applications with tested REST APIs and clean deployment.',
        '3. Technical Skills (honest list only): JavaScript (ES6+), Node.js, Express, MongoDB, React, Git, REST APIs, Linux basics.',
        '4. Shipped Projects (2–3 strongest live apps with problem, stack, measurable test/feature proof, and live link).',
        '5. Education: BSc in Computer Science — highlight key capstone/coursework.',
      ],
      byHandVsAiPlaybook: BY_HAND_VS_AI_PLAYBOOK,
    };
  }

  const lower = cleanCv.toLowerCase();
  const hasBsc = /\b(b\.?sc|bachelor|computer\s+science|university|degree)\b/i.test(lower);
  const hasGithub = /github\.com/i.test(lower);
  const hasMetrics = /\b(\d+%|\d+\+|reduced|improved|built|deployed|tested|automated)\b/i.test(lower);
  const hasContact = /@/.test(lower);
  const hasBuzzwordFluff = /\b(synergy|guru|ninja|rockstar|10x|hardworking team player)\b/i.test(lower);
  const hasTooLongLines = cleanCv.length > 4500;

  let score = 40;
  if (hasBsc) score += 15;
  if (hasGithub) score += 15;
  if (hasMetrics) score += 15;
  if (hasContact) score += 10;
  if (!hasBuzzwordFluff) score += 5;
  if (hasTooLongLines) score -= 5;
  score = Math.min(100, Math.max(20, score));

  const gaps = [];
  if (!hasBsc) gaps.push('Highlight your completed BSc in Computer Science explicitly under Education and Summary.');
  if (!hasGithub) gaps.push('Add your clickable GitHub profile and live project demo links.');
  if (!hasMetrics) gaps.push('Replace vague duties with concrete engineering actions and measurable proof (e.g., endpoints built, test coverage, latency or workflow improvements).');
  if (hasBuzzwordFluff) gaps.push('Remove generic buzzwords ("guru", "rockstar", "team player") and let specific projects speak.');
  if (hasTooLongLines) gaps.push('Trim CV length cleanly to fit 1 tight scannable page for junior/graduate applications.');

  let suggestedSummaryRewrite =
    `Computer Science BSc graduate building reliable full-stack JavaScript applications (React, Node.js, Express, MongoDB). Focused on clean architecture, automated testing, and practical tools tailored for local businesses in West Africa and global remote teams.`;
  let suggestedBulletRewrites = [
    'Built and deployed a full-stack REST API with Express and MongoDB, adding Zod input validation and automated integration tests.',
    'Engineered responsive React UI flows with clear error states, offline-friendly caching, and accessible keyboard navigation.',
  ];

  try {
    const llmOut = await callGroqJson({
      feature: 'cs_grading',
      systemPrompt:
        `You are a candid senior software engineering hiring reviewer for Benin, Nigeria, and remote international roles. Return ONLY valid JSON: { "suggestedSummaryRewrite": string, "suggestedBulletRewrites": string[], "topFixes": string[] }`,
      userPrompt: `Target: ${targetRoles}\nDegree: ${degreeNote}\nCV Text:\n${cleanCv.slice(0, 3000)}`,
      maxTokens: 600,
    });
    if (llmOut?.suggestedSummaryRewrite) suggestedSummaryRewrite = llmOut.suggestedSummaryRewrite;
    if (Array.isArray(llmOut?.suggestedBulletRewrites) && llmOut.suggestedBulletRewrites.length > 0) {
      suggestedBulletRewrites = llmOut.suggestedBulletRewrites.slice(0, 4);
    }
    if (Array.isArray(llmOut?.topFixes)) {
      llmOut.topFixes.forEach((f) => {
        if (f && !gaps.includes(f)) gaps.push(String(f));
      });
    }
  } catch {
    // Deterministic review stands cleanly
  }

  return {
    hasCvText: true,
    degreeRecognized: degreeNote,
    atsReadinessScore: score,
    prioritizedFixes: gaps.length > 0 ? gaps : ['Your CV structure looks solid — keep swapping in stronger live deployed projects as you finish milestones.'],
    suggestedSummaryRewrite,
    suggestedBulletRewrites,
    byHandVsAiPlaybook: BY_HAND_VS_AI_PLAYBOOK,
  };
}
