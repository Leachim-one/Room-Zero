import React, { useEffect, useState } from 'react';
import {
  Lock,
  Unlock,
  FolderGit2,
  Send,
  ShieldCheck,
  ExternalLink,
  MessageSquare,
  SearchCheck,
  CheckCircle2,
  XCircle,
  SlidersHorizontal,
  AlertTriangle,
  Info,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const FALLBACK_PROJECT_GATES = {
  'l0:p:0': {
    requiredStageId: 's3_js_cond',
    requiredOrder: 3,
    requiredTitle: 'Decisions in Code: Conditionals',
    requiredConcepts: [
      'js_variables',
      'js_types',
      'js_strings',
      'js_coercion',
      'js_operators',
      'js_conditionals',
    ],
    reason:
      'Calculators need if/else branching logic unlocked at Stage 3. Finish Stage 1 Variables and Stage 2 Operators first so every line makes sense.',
  },
  'l0:p:1': {
    requiredStageId: 's8_js_dom',
    requiredOrder: 8,
    requiredTitle: 'Interactive Pages: DOM & Chrome DevTools',
    requiredConcepts: ['js_functions', 'js_arrays', 'js_objects', 'js_dom'],
    reason:
      'Interactive to-do apps need Arrays, Objects, and Browser DOM unlocked at Stage 8. Finish earlier JS foundations first.',
  },
  'l0:p:2': {
    requiredStageId: 's8_js_dom',
    requiredOrder: 8,
    requiredTitle: 'Interactive Pages: DOM & Chrome DevTools',
    requiredConcepts: ['js_arrays', 'js_objects', 'js_errors', 'js_async', 'js_fetch', 'js_dom'],
    reason:
      'Interactive weather dashboards require Objects, Fetch, and DOM events unlocked at Stage 8.',
  },
};

export default function CsBuildView({
  stages = [],
  curriculumData = null,
  portfolioStandard = null,
  conceptMastery = [],
  onAskMentor,
}) {
  const toast = useToast();
  const [portfolioOverview, setPortfolioOverview] = useState(null);
  const [selectedReviewId, setSelectedReviewId] = useState(null);
  const [tuneOpen, setTuneOpen] = useState(false);
  const [editTargetMode, setEditTargetMode] = useState('core_plus_capstone');
  const [editThreshold, setEditThreshold] = useState(75);
  const [savingStandard, setSavingStandard] = useState(false);

  const [catalogData, setCatalogData] = useState(null);
  const [showAdvancedProjects, setShowAdvancedProjects] = useState(false);

  const [ideaQuery, setIdeaQuery] = useState('');
  const [checkingIdea, setCheckingIdea] = useState(false);
  const [gateResult, setGateResult] = useState(null);

  const [targetType, setTargetType] = useState('repo');
  const [archetypeKey, setArchetypeKey] = useState('general');
  const [projectTitle, setProjectTitle] = useState('');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [liveUrl, setLiveUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Phase A4: World-Standard Readiness Meter, Stage Checklists & Live Repo Inspector
  const [buildStandards, setBuildStandards] = useState(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [inspectRepoUrl, setInspectRepoUrl] = useState('');
  const [inspectingRepo, setInspectingRepo] = useState(false);
  const [repoInspection, setRepoInspection] = useState(null);

  const stagesSig = (stages || []).map((s) => `${s.stageId}:${s.status}`).join('|');
  const masterySig = (conceptMastery || [])
    .map((m) => `${m.conceptId}:${m.masteryScore}`)
    .join('|');

  useEffect(() => {
    let active = true;
    api
      .get('/cs-mentor/portfolio/overview')
      .then((res) => {
        if (!active) return;
        const data = res.data?.data || null;
        if (data) {
          setPortfolioOverview(data);
          setEditTargetMode(data.standard?.targetMode || 'core_plus_capstone');
          setEditThreshold(data.standard?.passingScoreThreshold ?? 75);
          if (data.reviews?.length > 0) {
            setSelectedReviewId((prev) => prev || data.reviews[0]._id);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get('/cs-mentor/build/standards')
      .then((res) => {
        if (active) setBuildStandards(res.data?.data?.standards || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [stagesSig]);

  useEffect(() => {
    let active = true;
    api
      .get('/cs-mentor/projects/catalog')
      .then((res) => {
        if (active) setCatalogData(res.data?.data || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [stagesSig, masterySig]);

  const handleCheckProjectIdea = async (e) => {
    e.preventDefault();
    if (!ideaQuery.trim()) {
      toast.info('Type a project idea like "build a calculator" or "weather dashboard".');
      return;
    }
    try {
      setCheckingIdea(true);
      const res = await api.post('/cs-mentor/projects/gate-check', {
        query: ideaQuery.trim(),
      });
      setGateResult(res.data?.data || null);
    } catch (err) {
      toast.error(err.message || 'Could not check project readiness right now');
    } finally {
      setCheckingIdea(false);
    }
  };

  const currentStage =
    catalogData?.currentStage ||
    stages.find((s) => s.status === 'active' || s.status === 'in_progress') ||
    stages[0] ||
    { order: 1 };
  const minMasteryPct = catalogData?.minMasteryPct ?? 70;
  const masteryMap = new Map(
    (catalogData?.conceptMastery || conceptMastery || []).map((m) => [
      m.conceptId,
      Number(m.masteryScore || 0),
    ])
  );

  const l0 = (curriculumData?.levelsOverview || []).find((l) => l.levelId === 'l0');
  const fallbackStarterProjects = (l0?.projects || []).map((project) => {
    const unlockingStage = stages.find(
      (s) => Array.isArray(s.allowedProjectIds) && s.allowedProjectIds.includes(project.id)
    );
    const fbGate = FALLBACK_PROJECT_GATES[project.id];
    const requiredOrder = unlockingStage?.order ?? fbGate?.requiredOrder ?? 3;
    const requiredTitle = unlockingStage?.title ?? fbGate?.requiredTitle ?? 'Required Stage';
    const requiredConcepts = fbGate?.requiredConcepts || [];
    const conceptProgress = requiredConcepts.map((conceptId) => {
      const score = masteryMap.get(conceptId) ?? 0;
      return { conceptId, score, required: minMasteryPct, met: score >= minMasteryPct };
    });
    const isLocked = unlockingStage
      ? !['completed', 'passed', 'tested_out', 'active', 'in_progress'].includes(unlockingStage.status) &&
        (currentStage.order || 1) < requiredOrder
      : (currentStage.order || 1) < requiredOrder ||
        conceptProgress.some((c) => !c.met);

    return {
      ...project,
      minStageOrder: requiredOrder,
      requiredStageTitle: requiredTitle,
      locked: isLocked,
      allowed: !isLocked,
      reason:
        fbGate?.reason ||
        `Locked until Stage ${requiredOrder} (${requiredTitle}) and ${minMasteryPct}%+ concept mastery.`,
      conceptProgress,
      category: 'beginner_milestone',
    };
  });

  const allCatalogProjects =
    Array.isArray(catalogData?.projects) && catalogData.projects.length > 0
      ? catalogData.projects
      : fallbackStarterProjects;
  const beginnerProjects = allCatalogProjects.filter(
    (p) => p.category !== 'curriculum_advanced'
  );
  const advancedProjects = allCatalogProjects.filter(
    (p) => p.category === 'curriculum_advanced'
  );

  const handleSaveStandard = async (e) => {
    e?.preventDefault?.();
    try {
      setSavingStandard(true);
      const clampedThreshold = Math.max(50, Math.min(95, Number(editThreshold) || 75));
      const res = await api.patch('/cs-mentor/portfolio/standard', {
        targetMode: editTargetMode,
        passingScoreThreshold: clampedThreshold,
      });
      const updated = res.data?.data || null;
      if (updated) {
        setPortfolioOverview((prev) => ({
          ...(prev || {}),
          standard: updated.standard,
          progress: updated.progress,
          reviews: prev?.reviews || [],
        }));
        setEditTargetMode(updated.standard?.targetMode || editTargetMode);
        setEditThreshold(updated.standard?.passingScoreThreshold ?? clampedThreshold);
        toast.success('Portfolio standard saved');
        setTuneOpen(false);
      }
    } catch (err) {
      toast.error(err.message || 'Could not update portfolio standard');
    } finally {
      setSavingStandard(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!githubRepoUrl.trim() && !liveUrl.trim() && !notes.trim()) {
      toast.info('Provide a GitHub repo or profile URL, live demo URL, or short notes.');
      return;
    }
    try {
      setSubmitting(true);
      const res = await api.post('/cs-mentor/portfolio/review', {
        targetType,
        archetypeKey,
        projectTitle: projectTitle.trim(),
        githubUrl: githubRepoUrl.trim(),
        liveUrl: liveUrl.trim(),
        notes: notes.trim(),
      });
      const payload = res.data?.data || {};
      const review = payload.review;
      if (review) {
        setPortfolioOverview((prev) => ({
          standard: payload.standard || prev?.standard,
          progress: payload.progress || prev?.progress,
          reviews: [review, ...(prev?.reviews || [])],
        }));
        setSelectedReviewId(review._id);
        if (review.isGoodYet) {
          toast.success(`Portfolio-ready! Scored ${review.deterministicScore}/100`);
        } else {
          toast.info(
            `Honest review complete: ${review.deterministicScore}/100 (${review.verdictLabel})`
          );
        }
        setProjectTitle('');
        setGithubRepoUrl('');
        setLiveUrl('');
        setNotes('');
      }
    } catch (err) {
      toast.error(err.message || 'Could not run portfolio review');
    } finally {
      setSubmitting(false);
    }
  };

  const activeStandard = portfolioOverview?.standard || portfolioStandard || {};
  const reviews = portfolioOverview?.reviews || [];
  const progress = portfolioOverview?.progress || {
    verifiedCount: reviews.filter((r) => r.isGoodYet).length,
    totalTargetCount: activeStandard?.totalTargetCount ?? 5,
    archetypeStatus: [],
  };
  const selectedReview =
    reviews.find((r) => r._id === selectedReviewId) || reviews[0] || null;

  const coreRequired = activeStandard?.coreRequiredCount ?? 4;
  const totalTarget = activeStandard?.totalTargetCount ?? 5;
  const thresholdScore = activeStandard?.passingScoreThreshold ?? 75;
  const introCopy =
    activeStandard?.primer?.whatItIs ||
    activeStandard?.whatIsPortfolioPlain ||
    'A portfolio is your verified collection of real working software — not certificates or tutorial copies. Clients and engineers open your live demo, inspect your GitHub repo, and verify tests and clean commits.';
  const beginnerRule =
    activeStandard?.primer?.beginnerRule ||
    'If you are in Stages 1–8 learning variables, loops, and functions, cross your beginner stages first before building portfolio pieces.';
  const archetypes = activeStandard?.archetypes || [
    {
      key: 'personal_site',
      tier: 'core',
      title: 'Clean Personal Site',
      plainWhy: 'Gives clients and founders one clear place to see who you are and test your work.',
    },
    {
      key: 'interactive_frontend',
      tier: 'core',
      title: 'Interactive Front-End App',
      plainWhy: 'Proves you can build responsive UI state, clean validation, and real user flows.',
    },
    {
      key: 'backend_api',
      tier: 'core',
      title: 'Backend API / Integration Project',
      plainWhy: 'Proves you can design endpoints, databases, webhooks/payments, and safe error handling.',
    },
    {
      key: 'fullstack_crud_auth',
      tier: 'core',
      title: 'Full-Stack CRUD App with Auth',
      plainWhy: 'Shows you can own database + API + login security + frontend together end-to-end.',
    },
    {
      key: 'problem_solving_capstone',
      tier: 'capstone',
      title: 'Real-Problem Capstone',
      plainWhy: 'Solves a real Nigerian/global workflow pain point with verified tests and deployment.',
    },
  ];
  const qualityBars = activeStandard?.qualityBars || [
    { key: 'repo_accessible', weight: 15, label: 'Inspectable public GitHub Repository or Profile' },
    { key: 'readme', weight: 20, label: 'Clear README explaining what it solves and how to run it' },
    { key: 'live_demo', weight: 20, label: 'Working public Live Demo URL' },
    { key: 'tests', weight: 15, label: 'Automated tests verifying core behavior' },
    { key: 'clean_commits', weight: 15, label: 'Readable git commit history (zero secrets committed)' },
    { key: 'case_study_ci', weight: 15, label: 'Short case study (problem, choices, trade-offs) or CI' },
  ];
  const archStatusMap = new Map(
    (progress?.archetypeStatus || []).map((a) => [a.key, a])
  );

  const handleInspectRepo = async (e) => {
    e.preventDefault();
    if (!inspectRepoUrl.trim()) {
      toast.info('Paste a public GitHub repo URL like https://github.com/owner/repo');
      return;
    }
    try {
      setInspectingRepo(true);
      const res = await api.post('/cs-mentor/build/inspect-repo', {
        repoUrl: inspectRepoUrl.trim(),
      });
      setRepoInspection(res.data?.data?.inspection || null);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not inspect GitHub repository');
    } finally {
      setInspectingRepo(false);
    }
  };

  return (
    <div data-testid="cs-build-view" className="space-y-5 overflow-x-hidden">
      {/* Phase A4: Portfolio Readiness Meter & Automated GitHub Rubric */}
      {buildStandards && (
        <section
          data-testid="cs-build-readiness-meter"
          className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Portfolio Readiness Meter
                </h2>
                <span className="px-2.5 py-0.5 rounded-[6px] text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
                  {buildStandards.readinessMeter?.readinessBand}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Stage {buildStandards.readinessMeter?.currentStageOrder} ({buildStandards.readinessMeter?.currentStageTitle}) ·{' '}
                {buildStandards.readinessMeter?.completedStages}/{buildStandards.readinessMeter?.totalStages} stages done ·{' '}
                {buildStandards.readinessMeter?.verifiedBuildsCount}/{buildStandards.readinessMeter?.targetBuildsCount} builds passed
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                data-testid="cs-readiness-pct"
                className="font-mono tabular-nums text-xl font-bold text-[var(--accent)]"
              >
                {buildStandards.readinessMeter?.readinessPct ?? 0}%
              </span>
              {onAskMentor && (
                <button
                  type="button"
                  data-testid="cs-build-ask-mentor-btn"
                  onClick={() =>
                    onAskMentor(
                      `Explain my current Build readiness (${buildStandards.readinessMeter?.readinessPct ?? 0}% on ${buildStandards.currentTier?.label}) and what I should focus on next before building a big project.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" /> Ask Mentor
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-2.5 rounded-full bg-[var(--bg-inset)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(4, buildStandards.readinessMeter?.readinessPct ?? 0))}%` }}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 text-xs sm:text-sm">
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2">
              <div className="font-semibold text-[var(--text-primary)]">
                Active Tier Standard: {buildStandards.currentTier?.label}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {buildStandards.currentTier?.focusNote}
              </p>
              <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm text-[var(--text-primary)]">
                {(buildStandards.currentTier?.items || []).map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2.5">
              <div className="font-semibold text-[var(--text-primary)]">
                World-Standard Repo Rubric Check (0–100)
              </div>
              <form onSubmit={handleInspectRepo} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  data-testid="cs-build-inspect-input"
                  placeholder="https://github.com/username/project"
                  value={inspectRepoUrl}
                  onChange={(e) => setInspectRepoUrl(e.target.value)}
                  className="flex-1 min-w-0 min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={inspectingRepo}
                  data-testid="cs-build-inspect-btn"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs sm:text-sm font-semibold shrink-0 transition-colors"
                >
                  <SearchCheck className="w-4 h-4 shrink-0" />
                  {inspectingRepo ? 'Checking...' : 'Audit Repo'}
                </button>
              </form>

              {repoInspection && (
                <div data-testid="cs-build-inspect-result" className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
                  {repoInspection.inspected ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate text-[var(--text-primary)]">{repoInspection.repoSummary?.fullName}</span>
                        <span className="font-mono tabular-nums font-bold text-[var(--accent)] shrink-0">
                          {repoInspection.rubric?.totalScore}/100 ({repoInspection.rubric?.band})
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {(repoInspection.rubric?.checks || []).map((c) => (
                          <span
                            key={c.key}
                            className={`px-2 py-0.5 rounded-[6px] ${
                              c.passed
                                ? 'bg-[var(--success-soft)] text-[var(--success)]'
                                : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                            }`}
                          >
                            {c.passed ? '✓' : '×'} {c.label} ({c.earnedPoints}/{c.weight})
                          </span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--warning)]">{repoInspection.reason}</p>
                  )}
                </div>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  data-testid="cs-build-guide-toggle"
                  onClick={() => setGuideOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded-[8px] text-xs font-semibold text-[var(--accent)] hover:underline text-left"
                >
                  {guideOpen ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                  Beginner Step-by-Step Build Guide ({buildStandards.standardsReferences?.length || 4} World Standards)
                </button>
                {guideOpen && (
                  <div className="mt-2 space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                    {(buildStandards.beginnerGuide || []).map((step) => (
                      <div key={step.step} className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        <strong className="text-[var(--text-primary)]">{step.step}. {step.title}:</strong> {step.detail}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Beginner Portfolio Primer & Config-Driven Standard */}
      <section
        data-testid="cs-portfolio-primer"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)]">
              What Is a Portfolio & What Makes It Good?
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
              {introCopy} Aim for <strong className="text-[var(--text-primary)]">{coreRequired} Core Builds</strong>
              {totalTarget > coreRequired ? (
                <>
                  {' '}
                  (plus <strong className="text-[var(--text-primary)]">1 Capstone = {totalTarget} total</strong>)
                </>
              ) : (
                <> ({totalTarget} total)</>
              )}
              {' '}at <strong className="text-[var(--text-primary)]">{thresholdScore}%+ evidence score</strong>:
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              data-testid="portfolio-progress-pill"
              className="px-2.5 py-1 rounded-[8px] text-xs font-mono tabular-nums bg-[var(--success-soft)] text-[var(--success)] font-medium"
            >
              {progress.verifiedCount} / {totalTarget} verified
            </span>
            <button
              type="button"
              data-testid="portfolio-tune-toggle"
              onClick={() => {
                if (!tuneOpen) {
                  setEditTargetMode(activeStandard?.targetMode || 'core_plus_capstone');
                  setEditThreshold(activeStandard?.passingScoreThreshold ?? 75);
                }
                setTuneOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" /> Tune Standard
            </button>
          </div>
        </div>

        {/* Beginner reassurance callout */}
        <div className="p-3.5 rounded-[12px] bg-[var(--info-soft)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)] flex items-start gap-2.5">
          <Info className="w-4 h-4 text-[var(--info)] shrink-0 mt-0.5" />
          <span className="leading-relaxed">{beginnerRule}</span>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1">
          <div className="h-2 w-full rounded-full bg-[var(--bg-inset)] overflow-hidden">
            <div
              className="h-full bg-[var(--success)] transition-all"
              style={{
                width: `${Math.min(
                  100,
                  Math.round(((progress.verifiedCount || 0) / Math.max(1, totalTarget)) * 100)
                )}%`,
              }}
            />
          </div>
        </div>

        {/* Collapsible Standard Configurator */}
        {tuneOpen && (
          <form
            onSubmit={handleSaveStandard}
            data-testid="portfolio-tune-panel"
            className="p-4 rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-inset)] space-y-3 text-xs sm:text-sm"
          >
            <div className="font-semibold text-[var(--text-primary)]">
              Customize Your Portfolio Target
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="portfolio-preset-core_plus_capstone"
                aria-pressed={editTargetMode === 'core_plus_capstone'}
                onClick={() => setEditTargetMode('core_plus_capstone')}
                className={`min-h-[56px] p-3 rounded-[10px] border text-left transition-colors ${
                  editTargetMode === 'core_plus_capstone'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="font-semibold text-[var(--text-primary)]">5 Builds (Job-Ready Standard)</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">4 Core Builds + 1 Problem-Solving Capstone</div>
              </button>
              <button
                type="button"
                data-testid="portfolio-preset-horizon1_lean"
                aria-pressed={editTargetMode === 'horizon1_lean'}
                onClick={() => setEditTargetMode('horizon1_lean')}
                className={`min-h-[56px] p-3 rounded-[10px] border text-left transition-colors ${
                  editTargetMode === 'horizon1_lean'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="font-semibold text-[var(--text-primary)]">3 Builds (Horizon-1 Lean)</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">Personal Site + FE App + Backend/API to win early work faster</div>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-[var(--text-primary)]">
                <span className="font-medium text-xs sm:text-sm">Passing Score Bar (%):</span>
                <input
                  type="number"
                  min={50}
                  max={95}
                  data-testid="portfolio-threshold-input"
                  value={editThreshold}
                  onChange={(e) => setEditThreshold(e.target.value)}
                  className="w-24 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] font-mono tabular-nums"
                />
              </label>
              <button
                type="submit"
                data-testid="portfolio-standard-save"
                disabled={savingStandard}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
              >
                {savingStandard ? 'Saving...' : 'Save Standard'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {archetypes.map((cat, idx) => {
            const stInfo = archStatusMap.get(cat.key);
            const stStatus = stInfo?.status || 'not_started';
            return (
              <div
                key={cat.key || idx}
                data-testid={`portfolio-archetype-${cat.key}`}
                className="p-3.5 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs sm:text-sm space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {idx + 1}. {cat.title || cat.label}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {stStatus === 'verified' ? (
                      <span className="px-2 py-0.5 rounded-[6px] text-xs font-semibold bg-[var(--success-soft)] text-[var(--success)]">
                        Verified
                      </span>
                    ) : stStatus === 'needs_fixes' ? (
                      <span className="px-2 py-0.5 rounded-[6px] text-xs font-semibold bg-[var(--warning-soft)] text-[var(--warning)]">
                        Needs Fixes
                      </span>
                    ) : null}
                    {cat.tier && (
                      <span
                        className={`px-2 py-0.5 rounded-[6px] text-xs font-medium capitalize ${
                          cat.tier === 'capstone'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--info-soft)] text-[var(--info)]'
                        }`}
                      >
                        {cat.tier}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {cat.plainWhy || cat.summary}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
          <span className="font-semibold text-[var(--text-secondary)] mr-1">
            Weighted Rubric:
          </span>
          {qualityBars.map((bar, idx) => {
            const label = typeof bar === 'string' ? bar : bar?.label || bar?.key || '';
            const w = typeof bar === 'object' && bar?.weight ? ` (${bar.weight}%)` : '';
            return (
              <span
                key={(typeof bar === 'object' && bar?.key) || idx}
                className="px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                {label}
                {w}
              </span>
            );
          })}
        </div>
      </section>

      {/* Prerequisite-Gated Starter Projects */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Concept-Gated Projects (Requires {minMasteryPct}%+ Mastery)
            </h3>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              Every project shows which concepts you need at {minMasteryPct}%+ before building so you never copy blind code.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
            Stage {currentStage.order || 1} · {catalogData?.unlockedCount ?? 0} unlocked
          </span>
        </div>

        {/* Interactive Project Idea Gate Checker */}
        <form
          onSubmit={handleCheckProjectIdea}
          data-testid="build-gate-check-form"
          className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
            <SearchCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Check If You Are Ready for a Project Idea</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              data-testid="build-gate-check-input"
              placeholder='Ask e.g. "build a calculator" or "weather dashboard"...'
              value={ideaQuery}
              onChange={(e) => setIdeaQuery(e.target.value)}
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              data-testid="build-gate-check-btn"
              disabled={checkingIdea}
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-sm font-semibold shrink-0 transition-colors"
            >
              {checkingIdea ? 'Checking...' : 'Check Readiness'}
            </button>
          </div>

          {gateResult && (
            <div
              data-testid="build-gate-result"
              className={`p-3.5 rounded-[12px] border text-xs sm:text-sm space-y-2.5 ${
                gateResult.allowed
                  ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--text-primary)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap font-semibold">
                <span>
                  {gateResult.matched
                    ? gateResult.allowed
                      ? `Unlocked: ${gateResult.project?.title}`
                      : `Locked right now: ${gateResult.project?.title}`
                    : 'No matching project gate found — check your current stage exercises first.'}
                </span>
                {gateResult.requiredStageTitle && (
                  <span className="text-xs font-mono text-[var(--text-secondary)]">
                    Requires {gateResult.requiredStageTitle}
                  </span>
                )}
              </div>

              {gateResult.matched && !gateResult.allowed && (
                <>
                  <p className="leading-relaxed text-[var(--text-secondary)]">{gateResult.refusalReason}</p>
                  {gateResult.conceptProgress?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {gateResult.conceptProgress.map((c) => (
                        <span
                          key={c.conceptId}
                          className={`px-2 py-0.5 rounded-[6px] text-xs font-mono tabular-nums ${
                            c.met
                              ? 'bg-[var(--success-soft)] text-[var(--success)]'
                              : 'bg-[var(--bg-surface)] text-[var(--warning)]'
                          }`}
                        >
                          {c.conceptId}: {c.score}%/{c.required}%
                        </span>
                      ))}
                    </div>
                  )}
                  {gateResult.safeAlternative && (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <span className="text-xs text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)]">Safe next step:</strong> {gateResult.safeAlternative}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onAskMentor?.(
                            `Help me do this safe Stage ${currentStage.order || 1} practice instead of "${gateResult.project?.title || ideaQuery}": ${gateResult.safeAlternative}`
                          )
                        }
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                      >
                        <MessageSquare className="w-4 h-4 shrink-0" /> Practice Current Stage
                      </button>
                    </div>
                  )}
                </>
              )}

              {gateResult.matched && gateResult.allowed && (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span>All required concepts are at {minMasteryPct}%+. You are cleared to build this!</span>
                  <button
                    type="button"
                    onClick={() =>
                      onAskMentor?.(
                        `Walk me through building "${gateResult.project?.title}" step by step now that I unlocked its prerequisites.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                  >
                    <Unlock className="w-4 h-4 shrink-0" /> Start with Mentor
                  </button>
                </div>
              )}
            </div>
          )}
        </form>

        <div className="space-y-3">
          {beginnerProjects.map((project) => {
            const requiredOrder = project.minStageOrder ?? 3;
            const requiredTitle = project.requiredStageTitle || `Stage ${requiredOrder}`;
            const isLocked = Boolean(project.locked);
            const reason =
              project.reason ||
              `Locked until Stage ${requiredOrder} (${requiredTitle}) and ${minMasteryPct}%+ concept mastery.`;

            return (
              <div
                key={project.id}
                data-testid={`build-project-${project.id}`}
                data-locked={isLocked ? 'true' : 'false'}
                className={`p-4 rounded-[12px] border text-xs sm:text-sm space-y-2.5 ${
                  isLocked
                    ? 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
                    : 'border-[var(--success-border)] bg-[var(--success-soft)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm sm:text-base text-[var(--text-primary)] flex items-center gap-1.5">
                      {isLocked ? (
                        <Lock className="w-4 h-4 text-[var(--warning)] shrink-0" />
                      ) : (
                        <Unlock className="w-4 h-4 text-[var(--success)] shrink-0" />
                      )}
                      <span>{project.title}</span>
                    </div>
                    {project.description && (
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">{project.description}</p>
                    )}
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-[6px] text-xs font-medium shrink-0 ${
                      isLocked
                        ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                        : 'bg-[var(--bg-surface)] text-[var(--success)]'
                    }`}
                  >
                    {isLocked ? `Unlocks Stage ${requiredOrder}` : 'Unlocked'}
                  </span>
                </div>

                {Array.isArray(project.conceptProgress) && project.conceptProgress.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {project.conceptProgress.map((cp) => (
                      <span
                        key={cp.conceptId}
                        data-testid={`project-concept-${project.id}-${cp.conceptId}`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-xs font-mono tabular-nums border ${
                          cp.met
                            ? 'border-[var(--success-border)] bg-[var(--bg-surface)] text-[var(--success)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--warning)]'
                        }`}
                      >
                        {cp.met && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        {cp.conceptId} {cp.score}%/{cp.required}%
                      </span>
                    ))}
                  </div>
                )}

                {isLocked ? (
                  <div className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <span className="text-xs leading-relaxed">
                      <strong className="text-[var(--text-primary)]">Requires Stage {requiredOrder} ({requiredTitle}):</strong> {reason}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onAskMentor?.(
                          `Give me tiny variable exercises for Stage ${currentStage.order || 1} instead of jumping into ${project.title}.`
                        )
                      }
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                    >
                      <MessageSquare className="w-4 h-4 shrink-0" /> Give Stage {currentStage.order || 1} Practice Instead
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <span className="text-xs sm:text-sm text-[var(--success)] font-medium">
                      All {project.conceptProgress?.length || 0} required concepts mastered ({minMasteryPct}%+). Ready to build!
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onAskMentor?.(
                          `Help me plan and build "${project.title}" step by step using only concepts I already passed.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                    >
                      <MessageSquare className="w-4 h-4 shrink-0" /> Build with Mentor
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {advancedProjects.length > 0 && (
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setShowAdvancedProjects((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {showAdvancedProjects ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {showAdvancedProjects ? 'Hide' : 'Show'} Stage 9+ Advanced Curriculum Projects ({advancedProjects.length})
            </button>

            {showAdvancedProjects && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {advancedProjects.slice(0, 18).map((project) => (
                  <div
                    key={project.id}
                    data-testid={`build-project-${project.id}`}
                    data-locked={project.locked ? 'true' : 'false'}
                    className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text-primary)] truncate">
                        {project.title}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        Unlocks Stage {project.minStageOrder} ({project.requiredStageTitle})
                      </div>
                    </div>
                    <Lock className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Honest Evidence-Based Portfolio & Repo Reviewer */}
      <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Evidence-Based Portfolio & Repo Review
            </h3>
          </div>
          <span className="text-xs text-[var(--text-secondary)]">
            Zero flattery · Checks GitHub API + SSRF-safe live URL
          </span>
        </div>

        <form
          onSubmit={handleSubmitReview}
          data-testid="portfolio-review-form"
          className="space-y-3 text-sm"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="portfolio-target-repo"
              onClick={() => setTargetType('repo')}
              className={`min-h-[44px] px-3.5 py-2 rounded-[10px] border text-xs sm:text-sm font-semibold transition-colors ${
                targetType === 'repo'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              Single Repository Review
            </button>
            <button
              type="button"
              data-testid="portfolio-target-profile"
              onClick={() => setTargetType('profile')}
              className={`min-h-[44px] px-3.5 py-2 rounded-[10px] border text-xs sm:text-sm font-semibold transition-colors ${
                targetType === 'profile'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              Full GitHub Profile Review
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              data-testid="portfolio-archetype-select"
              value={archetypeKey}
              onChange={(e) => setArchetypeKey(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="general">General / Unassigned Slot</option>
              {archetypes.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.title} ({a.tier})
                </option>
              ))}
            </select>
            <input
              type="text"
              data-testid="portfolio-title-input"
              placeholder="Project or portfolio title (optional)"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              data-testid="portfolio-github-input"
              placeholder={
                targetType === 'profile'
                  ? 'GitHub profile URL (https://github.com/username)'
                  : 'GitHub repo URL (https://github.com/owner/repo)'
              }
              value={githubRepoUrl}
              onChange={(e) => setGithubRepoUrl(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              data-testid="portfolio-live-input"
              placeholder="Live demo URL (public https://... Vercel, Render, Netlify)"
              value={liveUrl}
              onChange={(e) => setLiveUrl(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <textarea
            rows={2}
            data-testid="portfolio-notes-input"
            placeholder="Case study summary: what problem does this solve, what key engineering trade-off did you make?"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
          />

          <button
            type="submit"
            data-testid="portfolio-review-submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
          >
            <Send className="w-4 h-4 shrink-0" />
            {submitting ? 'Gathering GitHub & Live Evidence...' : 'Run Evidence-Based Review'}
          </button>
        </form>

        {/* Active Review Card */}
        {selectedReview && (
          <div
            data-testid="portfolio-review-card"
            className={`rounded-[12px] border p-4 space-y-3 text-xs sm:text-sm ${
              selectedReview.isGoodYet
                ? 'border-[var(--success-border)] bg-[var(--success-soft)]'
                : 'border-[var(--warning-border)] bg-[var(--warning-soft)]'
            }`}
          >
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="min-w-0">
                <div className="font-semibold text-base text-[var(--text-primary)] flex items-center gap-1.5">
                  {selectedReview.isGoodYet ? (
                    <ShieldCheck className="w-4 h-4 text-[var(--success)] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" />
                  )}
                  <span className="break-words">{selectedReview.projectTitle}</span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                  {selectedReview.rubricNarrative}
                </p>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <span
                  data-testid="portfolio-verdict-badge"
                  className={`px-2.5 py-0.5 rounded-[6px] font-semibold text-xs ${
                    selectedReview.isGoodYet
                      ? 'bg-[var(--bg-surface)] text-[var(--success)]'
                      : 'bg-[var(--bg-surface)] text-[var(--warning)]'
                  }`}
                >
                  {selectedReview.verdictLabel || (selectedReview.isGoodYet ? 'Ready for Portfolio' : 'Not Ready Yet')}
                </span>
                <span className="font-mono tabular-nums text-xs text-[var(--text-primary)]">
                  Score: {selectedReview.deterministicScore ?? 0}/100 (bar {selectedReview.passingThreshold ?? 75})
                </span>
              </div>
            </div>

            {/* Evidence Snapshot Pills */}
            <div className="flex flex-wrap gap-1.5 text-xs">
              {selectedReview.evidenceSnapshot?.github?.attempted && (
                <span className="px-2.5 py-1 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono">
                  GitHub:{' '}
                  {selectedReview.evidenceSnapshot.github.accessible
                    ? `${selectedReview.evidenceSnapshot.github.commitsChecked || 0} commits · ${selectedReview.evidenceSnapshot.github.readmeLength || 0}B README · ${selectedReview.evidenceSnapshot.github.testFilesCount || 0} tests`
                    : `Unreachable (${selectedReview.evidenceSnapshot.github.httpStatus || 'invalid'})`}
                </span>
              )}
              {selectedReview.evidenceSnapshot?.live?.blockedBySsrf && (
                <span className="px-2.5 py-1 rounded-[8px] bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger-border)] font-semibold">
                  SSRF Security Block: Private/Localhost URL Rejected
                </span>
              )}
              {selectedReview.evidenceSnapshot?.live?.attempted &&
                !selectedReview.evidenceSnapshot?.live?.blockedBySsrf && (
                  <span className="px-2.5 py-1 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono">
                    Live URL:{' '}
                    {selectedReview.evidenceSnapshot.live.reachable
                      ? `HTTP ${selectedReview.evidenceSnapshot.live.httpStatus}`
                      : `Failed (${selectedReview.evidenceSnapshot.live.error || 'unreachable'})`}
                  </span>
                )}
            </div>

            {/* Deterministic Checklist */}
            {Array.isArray(selectedReview.checklist) && selectedReview.checklist.length > 0 && (
              <div data-testid="portfolio-checklist" className="space-y-2 pt-1">
                <div className="font-semibold text-xs text-[var(--text-secondary)]">
                  Deterministic Quality Checklist
                </div>
                <div className="space-y-2">
                  {selectedReview.checklist.map((item) => (
                    <div
                      key={item.key}
                      className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {item.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {item.label}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] break-words">
                            {item.evidenceNote}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-xs shrink-0 text-[var(--text-primary)]">
                        {item.earnedPoints}/{item.weight}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Honest Breakdown + Next 3 Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {selectedReview.whatsGood?.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-[var(--success)]">
                    What Is Good
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                    {selectedReview.whatsGood.map((g, i) => (
                      <li key={i} className="break-words">{g}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedReview.whatsMissing?.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-[var(--warning)]">
                    What Is Missing / Blocked
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                    {selectedReview.whatsMissing.map((m, i) => (
                      <li key={i} className="break-words">{m}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {selectedReview.nextThreeActions?.length > 0 && (
              <div className="p-3.5 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold text-[var(--accent)]">
                    Next 3 Concrete Actions
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onAskMentor?.(
                        `Coach me step by step on action #1 for "${selectedReview.projectTitle}": ${selectedReview.nextThreeActions[0]}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" /> Ask Mentor to Fix #1
                  </button>
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-xs sm:text-sm text-[var(--text-primary)]">
                  {selectedReview.nextThreeActions.map((act, i) => (
                    <li key={i} className="break-words">{act}</li>
                  ))}
                </ol>
              </div>
            )}

            {selectedReview.liveUrl && !selectedReview.evidenceSnapshot?.live?.blockedBySsrf && (
              <a
                href={selectedReview.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[44px] text-xs sm:text-sm text-[var(--accent)] hover:underline break-all"
              >
                Live Demo <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            )}
          </div>
        )}

        {/* Saved Review History */}
        {reviews.length > 0 && (
          <div
            data-testid="portfolio-review-history"
            className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]"
          >
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Review History ({reviews.length})
            </div>
            <div className="space-y-2">
              {reviews.slice(0, 8).map((r) => {
                const isSelected = selectedReview?._id === r._id;
                return (
                  <button
                    key={r._id}
                    type="button"
                    onClick={() => setSelectedReviewId(r._id)}
                    className={`w-full min-h-[52px] text-left p-3 rounded-[10px] border text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text-primary)] truncate">
                        {r.projectTitle}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        {r.targetType === 'profile' ? 'GitHub Profile' : 'Repository'} · {r.verdictLabel}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-[var(--text-primary)] shrink-0">
                      {r.deterministicScore ?? 0}/100
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
