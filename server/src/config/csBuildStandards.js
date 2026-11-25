/**
 * Config-driven World Engineering Build Standards & Stage-Tier Checklists (Phase A4 / M9).
 * Grounded in Twelve-Factor App, OWASP ASVS/Top 10, WCAG 2.1 AA, Conventional Commits, and Testing Pyramid.
 */

export const WORLD_STANDARDS_REFERENCES = Object.freeze([
  {
    id: 'twelve_factor',
    name: 'Twelve-Factor App',
    url: 'https://12factor.net',
    summary: 'Store secrets strictly in env vars, document dependencies explicitly, keep dev/prod parity.',
  },
  {
    id: 'owasp_top10',
    name: 'OWASP Top 10 / ASVS',
    url: 'https://owasp.org/www-project-top-ten/',
    summary: 'Validate all inputs cleanly, guard against SSRF/injection, enforce authz, zero committed secrets.',
  },
  {
    id: 'wcag_21_aa',
    name: 'W3C WCAG 2.1 Level AA',
    url: 'https://www.w3.org/TR/WCAG21/',
    summary: 'Semantic landmarks, accessible form labels, keyboard focus visibility, contrast & 390px responsiveness.',
  },
  {
    id: 'conventional_commits',
    name: 'Conventional Commits & Clean Git',
    url: 'https://www.conventionalcommits.org',
    summary: 'Atomic commits explaining why, clean .gitignore, zero node_modules or .env commits.',
  },
]);

export const BUILD_RUBRIC_CRITERIA = Object.freeze([
  {
    key: 'readme_docs',
    label: 'README & Setup Reproducibility',
    weight: 20,
    standardRef: 'Twelve-Factor / Case Study',
  },
  {
    key: 'automated_tests',
    label: 'Automated Tests & Verification Script',
    weight: 20,
    standardRef: 'Testing Pyramid',
  },
  {
    key: 'ci_pipeline',
    label: 'Continuous Integration (.github/workflows)',
    weight: 15,
    standardRef: 'GitHub Actions / CI',
  },
  {
    key: 'git_hygiene_secrets',
    label: 'Clean Commits, .gitignore & Zero Secrets',
    weight: 15,
    standardRef: 'Conventional Commits + OWASP',
  },
  {
    key: 'live_demo_proof',
    label: 'Working Live Deployment / Homepage URL',
    weight: 15,
    standardRef: 'Shipped Evidence',
  },
  {
    key: 'security_accessibility',
    label: 'Input Validation, Security & A11y Discipline',
    weight: 15,
    standardRef: 'OWASP + WCAG 2.1 AA',
  },
]);

export const STAGE_TIER_BUILD_CHECKLISTS = Object.freeze([
  {
    tierId: 'tier_1_foundations',
    minStageOrder: 1,
    maxStageOrder: 4,
    label: 'Tier 1: Foundations (Stages 1–4)',
    focusNote: 'Stay small: hand-written single-file scripts and tiny exercises until core variables, operators & loops click cleanly.',
    items: [
      'Every variable uses meaningful camelCase names and const by default.',
      'Code is written by hand without pasting multi-file templates you cannot trace.',
      'Repository includes a short plain-English README stating what problem the script solves.',
      'At least 3 small test inputs verifying edge cases (empty string, 0, negative).',
    ],
  },
  {
    tierId: 'tier_2_frontend_dom',
    minStageOrder: 5,
    maxStageOrder: 8,
    label: 'Tier 2: Interactive Frontend & DOM (Stages 5–8)',
    focusNote: 'Build small accessible web utilities with real keyboard interaction, responsive CSS (390px + 1920px), and clean error states.',
    items: [
      'Semantic HTML (<main>, <button>, <label>) with visible focus rings and 390px mobile fit.',
      'Handles invalid/empty input cleanly without console errors or unhandled rejections.',
      'Clear README with screenshots, tech choices, and how to run locally.',
      'Clean commit history + deployed live URL (GitHub Pages / Vercel / Netlify).',
    ],
  },
  {
    tierId: 'tier_3_fullstack_cloud',
    minStageOrder: 9,
    maxStageOrder: 99,
    label: 'Tier 3: Full-Stack & Cloud Portfolio Standard (Stages 9+)',
    focusNote: 'World-class junior portfolio proof: schema validation, auth/env hygiene, automated test suite, CI workflow, and live demo.',
    items: [
      'README with architecture summary, .env.example keys, and 1-command test/start instructions.',
      'Automated API & unit tests passing without skipping error paths or exposing secrets.',
      'GitHub Actions CI workflow running build/tests cleanly on push.',
      'Strict .gitignore excluding .env & secrets + OWASP input validation (Zod/Joi).',
      'Live deployed app URL + short engineering trade-offs case study.',
    ],
  },
]);

export const BEGINNER_STEP_BY_STEP_GUIDE = Object.freeze([
  {
    step: 1,
    title: 'Pick ONE narrow problem matched to your unlocked stage',
    detail: 'Do not start full-stack e-commerce while in Stages 1–4. Solve one clear single-purpose user job first.',
  },
  {
    step: 2,
    title: 'Define Acceptance Criteria & Definition of Done before coding',
    detail: 'Write 3 bullet behaviors on paper ("Given valid input X -> output Y; empty input -> safe error message").',
  },
  {
    step: 3,
    title: 'Build the minimal MVP by hand first',
    detail: 'Write core logic line-by-line so you can explain every branch and error case cleanly; use AI afterward to review.',
  },
  {
    step: 4,
    title: 'Add automated verification & security hygiene',
    detail: 'Write automated tests for happy + edge cases, inspect .gitignore/.env.example, check semantic labels & mobile layout.',
  },
  {
    step: 5,
    title: 'Write an honest README + Case Study & deploy live',
    detail: 'Include problem, tech stack, setup steps, trade-offs, and a real live link plus meaningful Git commits.',
  },
]);
