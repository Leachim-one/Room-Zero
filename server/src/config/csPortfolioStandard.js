/**
 * Config-driven Portfolio Standard for Room Zero CS Track (F4, F5).
 * Single source of truth used by Build View, Portfolio Advisor, and Mentor prompts.
 */

export const DEFAULT_PORTFOLIO_STANDARD = {
  primer: {
    headline: 'What Is a Developer Portfolio & Why Does It Matter?',
    whatItIs:
      'A portfolio is your verified collection of real, working software projects — not certificates, watched playlists, or half-copied tutorials. Clients and hiring engineers open your live demo, inspect your GitHub code and tests, and judge whether you can finish real features cleanly.',
    whyItMatters:
      'In an era where anyone can paste AI code in seconds, proof that you can build, test, deploy, and explain real trade-offs sets you apart and justifies real freelance or engineering pay.',
    beginnerRule:
      'If you are in Stages 1–8 learning variables, loops, and functions, DO NOT worry about building full portfolio apps yet. Cross your beginner JS stages first so every project makes total sense when it unlocks.',
  },
  whatIsPortfolioPlain:
    'A portfolio is your verified showcase of real working software — not certificates or tutorial copies. When clients or hiring engineers check your work, they click your live links, read how you solved a real problem, and glance at your GitHub repos to see clean code and tests.',
  targetMode: 'core_plus_capstone',
  coreRequiredCount: 4,
  capstoneRequiredCount: 1,
  totalTargetCount: 5,
  passingScoreThreshold: 75,
  presets: {
    core_plus_capstone: {
      label: 'Full Job-Ready Standard (4 Core + 1 Capstone)',
      totalTargetCount: 5,
      coreRequiredCount: 4,
      capstoneRequiredCount: 1,
      enabledArchetypeKeys: [
        'personal_site',
        'interactive_frontend',
        'backend_api',
        'fullstack_crud_auth',
        'problem_solving_capstone',
      ],
    },
    horizon1_lean: {
      label: 'Lean Freelance Standard (3 Core Builds)',
      totalTargetCount: 3,
      coreRequiredCount: 3,
      capstoneRequiredCount: 0,
      enabledArchetypeKeys: [
        'personal_site',
        'interactive_frontend',
        'backend_api',
      ],
    },
  },
  archetypes: [
    {
      key: 'personal_site',
      tier: 'core',
      title: 'Clean Personal Site',
      plainWhy:
        'Gives clients and founders one clear place to see who you are and test your work.',
      minStageOrder: 8,
    },
    {
      key: 'interactive_frontend',
      tier: 'core',
      title: 'Interactive Front-End App',
      plainWhy:
        'Proves you can build responsive UI state, clean validation, and real user flows.',
      minStageOrder: 10,
    },
    {
      key: 'backend_api',
      tier: 'core',
      title: 'Backend API / Integration Project',
      plainWhy:
        'Proves you can design endpoints, databases, webhooks/payments, and safe error handling.',
      minStageOrder: 16,
    },
    {
      key: 'fullstack_crud_auth',
      tier: 'core',
      title: 'Full-Stack CRUD App with Auth',
      plainWhy:
        'Shows you can own database + API + login security + frontend together end-to-end.',
      minStageOrder: 22,
    },
    {
      key: 'problem_solving_capstone',
      tier: 'capstone',
      title: 'Real-Problem Capstone',
      plainWhy:
        'Solves a real Nigerian/global workflow pain point with verified tests and deployment.',
      minStageOrder: 28,
    },
  ],
  qualityBars: [
    {
      key: 'repo_accessible',
      weight: 15,
      label: 'Inspectable public GitHub Repository or Profile',
    },
    {
      key: 'readme',
      weight: 20,
      label: 'Clear README explaining what it solves and how to run it',
    },
    {
      key: 'live_demo',
      weight: 20,
      label: 'Working public Live Demo URL (or clear local/CLI run proof)',
    },
    {
      key: 'tests',
      weight: 15,
      label: 'Automated tests verifying core behavior',
    },
    {
      key: 'clean_commits',
      weight: 15,
      label: 'Readable git commit history (zero secrets or .env committed)',
    },
    {
      key: 'case_study_ci',
      weight: 15,
      label: 'Short case study (problem, choices, trade-offs) or CI workflow',
    },
  ],
};

/**
 * Merges optional user portfolio standard overrides and normalizes quality bar weights to sum to 100.
 */
export function resolveUserPortfolioStandard(override = {}) {
  const safeOverride = override && typeof override === 'object' ? override : {};
  const rawMode = String(safeOverride.targetMode || DEFAULT_PORTFOLIO_STANDARD.targetMode);
  const preset = DEFAULT_PORTFOLIO_STANDARD.presets[rawMode] || null;
  const targetMode = ['core_plus_capstone', 'horizon1_lean', 'custom'].includes(rawMode)
    ? rawMode
    : DEFAULT_PORTFOLIO_STANDARD.targetMode;

  const hasCustomArchetypes =
    Array.isArray(safeOverride.enabledArchetypeKeys) &&
    safeOverride.enabledArchetypeKeys.length > 0;

  const selectedArchetypeKeys = hasCustomArchetypes
    ? safeOverride.enabledArchetypeKeys
    : preset
    ? preset.enabledArchetypeKeys
    : DEFAULT_PORTFOLIO_STANDARD.archetypes.map((a) => a.key);

  const keySet = new Set(selectedArchetypeKeys);
  const activeArchetypes = DEFAULT_PORTFOLIO_STANDARD.archetypes.filter((a) =>
    keySet.has(a.key)
  );
  const resolvedArchetypes =
    activeArchetypes.length > 0
      ? activeArchetypes
      : DEFAULT_PORTFOLIO_STANDARD.archetypes;

  const coreRequiredCount = resolvedArchetypes.filter((a) => a.tier === 'core').length;
  const capstoneRequiredCount = resolvedArchetypes.filter((a) => a.tier === 'capstone').length;
  const rawTotal =
    safeOverride.totalTargetCount !== null &&
    safeOverride.totalTargetCount !== undefined &&
    safeOverride.totalTargetCount !== ''
      ? Number(safeOverride.totalTargetCount)
      : NaN;
  const totalTargetCount =
    Number.isFinite(rawTotal) && rawTotal >= 1 && rawTotal <= 8
      ? Math.round(rawTotal)
      : preset
      ? preset.totalTargetCount
      : resolvedArchetypes.length;

  const rawThreshold =
    safeOverride.passingScoreThreshold !== null &&
    safeOverride.passingScoreThreshold !== undefined &&
    safeOverride.passingScoreThreshold !== ''
      ? Number(safeOverride.passingScoreThreshold)
      : NaN;
  const passingScoreThreshold = Number.isFinite(rawThreshold)
    ? Math.max(50, Math.min(95, Math.round(rawThreshold)))
    : DEFAULT_PORTFOLIO_STANDARD.passingScoreThreshold;

  const hasCustomBars =
    Array.isArray(safeOverride.enabledQualityBarKeys) &&
    safeOverride.enabledQualityBarKeys.length > 0;
  const barKeySet = hasCustomBars ? new Set(safeOverride.enabledQualityBarKeys) : null;
  const filteredBars = barKeySet
    ? DEFAULT_PORTFOLIO_STANDARD.qualityBars.filter((b) => barKeySet.has(b.key))
    : DEFAULT_PORTFOLIO_STANDARD.qualityBars;
  const activeBars =
    filteredBars.length > 0 ? filteredBars : DEFAULT_PORTFOLIO_STANDARD.qualityBars;

  const totalRawWeight = activeBars.reduce((acc, b) => acc + b.weight, 0) || 100;
  let runningSum = 0;
  const normalizedQualityBars = activeBars.map((bar, idx) => {
    if (idx === activeBars.length - 1) {
      return { ...bar, weight: Math.max(1, 100 - runningSum) };
    }
    const scaled = Math.max(1, Math.round((bar.weight / totalRawWeight) * 100));
    runningSum += scaled;
    return { ...bar, weight: scaled };
  });

  return {
    ...DEFAULT_PORTFOLIO_STANDARD,
    targetMode,
    coreRequiredCount,
    capstoneRequiredCount,
    totalTargetCount,
    passingScoreThreshold,
    archetypes: resolvedArchetypes,
    qualityBars: normalizedQualityBars,
    updatedAt: safeOverride.updatedAt || null,
  };
}
