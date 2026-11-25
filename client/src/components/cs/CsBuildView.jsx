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
      {/* Phase A4: World-Standard Portfolio Readiness Meter & Automated GitHub Rubric */}
      {buildStandards && (
        <section
          data-testid="cs-build-readiness-meter"
          className="rounded-2xl border border-sky-500/30 bg-white dark:bg-[#0c1220] p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Portfolio Readiness Meter
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                  {buildStandards.readinessMeter?.readinessBand}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Stage {buildStandards.readinessMeter?.currentStageOrder} ({buildStandards.readinessMeter?.currentStageTitle}) ·{' '}
                {buildStandards.readinessMeter?.completedStages}/{buildStandards.readinessMeter?.totalStages} stages done ·{' '}
                {buildStandards.readinessMeter?.verifiedBuildsCount}/{buildStandards.readinessMeter?.targetBuildsCount} builds passed
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                data-testid="cs-readiness-pct"
                className="font-mono text-xl font-extrabold text-sky-600 dark:text-sky-400"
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
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Ask Mentor
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(4, buildStandards.readinessMeter?.readinessPct ?? 0))}%` }}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-1.5">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                Active Tier Standard: {buildStandards.currentTier?.label}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {buildStandards.currentTier?.focusNote}
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-200">
                {(buildStandards.currentTier?.items || []).map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                World-Standard Repo Rubric Check (0–100)
              </div>
              <form onSubmit={handleInspectRepo} className="flex gap-2">
                <input
                  type="url"
                  data-testid="cs-build-inspect-input"
                  placeholder="https://github.com/username/project"
                  value={inspectRepoUrl}
                  onChange={(e) => setInspectRepoUrl(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={inspectingRepo}
                  data-testid="cs-build-inspect-btn"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 text-white font-medium shrink-0"
                >
                  <SearchCheck className="w-3.5 h-3.5" />
                  {inspectingRepo ? 'Checking...' : 'Audit Repo'}
                </button>
              </form>

              {repoInspection && (
                <div data-testid="cs-build-inspect-result" className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5 space-y-1.5">
                  {repoInspection.inspected ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">{repoInspection.repoSummary?.fullName}</span>
                        <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                          {repoInspection.rubric?.totalScore}/100 ({repoInspection.rubric?.band})
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        {(repoInspection.rubric?.checks || []).map((c) => (
                          <span
                            key={c.key}
                            className={`px-1.5 py-0.5 rounded ${
                              c.passed
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {c.passed ? '✓' : '×'} {c.label} ({c.earnedPoints}/{c.weight})
                          </span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-amber-700 dark:text-amber-300">{repoInspection.reason}</p>
                  )}
                </div>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  data-testid="cs-build-guide-toggle"
                  onClick={() => setGuideOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  {guideOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  Beginner Step-by-Step Build Guide ({buildStandards.standardsReferences?.length || 4} World Standards)
                </button>
                {guideOpen && (
                  <div className="mt-2 space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-2">
                    {(buildStandards.beginnerGuide || []).map((step) => (
                      <div key={step.step} className="text-[11px]">
                        <strong>{step.step}. {step.title}:</strong> {step.detail}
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
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 sm:p-5 space-y-4 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              What Is a Portfolio & What Makes It Good?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {introCopy} Aim for <strong>{coreRequired} Core Builds</strong>
              {totalTarget > coreRequired ? (
                <>
                  {' '}
                  (plus <strong>1 Capstone = {totalTarget} total</strong>)
                </>
              ) : (
                <> ({totalTarget} total)</>
              )}
              {' '}at <strong>{thresholdScore}%+ evidence score</strong>:
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="portfolio-progress-pill"
              className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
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
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900"
            >
              <SlidersHorizontal className="w-3 h-3" /> Tune Standard
            </button>
          </div>
        </div>

        {/* Beginner reassurance callout */}
        <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-950 dark:text-sky-100 flex items-start gap-2">
          <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{beginnerRule}</span>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1">
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all"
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
            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 space-y-3 text-xs"
          >
            <div className="font-semibold text-slate-900 dark:text-white">
              Customize Your Portfolio Target
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="portfolio-preset-core_plus_capstone"
                aria-pressed={editTargetMode === 'core_plus_capstone'}
                onClick={() => setEditTargetMode('core_plus_capstone')}
                className={`p-2.5 rounded-lg border text-left ${
                  editTargetMode === 'core_plus_capstone'
                    ? 'border-sky-500 bg-sky-500/10 text-sky-950 dark:text-sky-100'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="font-bold">5 Builds (Job-Ready Standard)</div>
                <div className="text-[11px] opacity-80">4 Core Builds + 1 Problem-Solving Capstone</div>
              </button>
              <button
                type="button"
                data-testid="portfolio-preset-horizon1_lean"
                aria-pressed={editTargetMode === 'horizon1_lean'}
                onClick={() => setEditTargetMode('horizon1_lean')}
                className={`p-2.5 rounded-lg border text-left ${
                  editTargetMode === 'horizon1_lean'
                    ? 'border-sky-500 bg-sky-500/10 text-sky-950 dark:text-sky-100'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="font-bold">3 Builds (Horizon-1 Lean)</div>
                <div className="text-[11px] opacity-80">Personal Site + FE App + Backend/API to win early work faster</div>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <span className="font-medium">Passing Score Bar (%):</span>
                <input
                  type="number"
                  min={50}
                  max={95}
                  data-testid="portfolio-threshold-input"
                  value={editThreshold}
                  onChange={(e) => setEditThreshold(e.target.value)}
                  className="w-20 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                />
              </label>
              <button
                type="submit"
                data-testid="portfolio-standard-save"
                disabled={savingStandard}
                className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold"
              >
                {savingStandard ? 'Saving...' : 'Save Standard'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {archetypes.map((cat, idx) => {
            const stInfo = archStatusMap.get(cat.key);
            const stStatus = stInfo?.status || 'not_started';
            return (
              <div
                key={cat.key || idx}
                data-testid={`portfolio-archetype-${cat.key}`}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {idx + 1}. {cat.title || cat.label}
                  </div>
                  <div className="flex items-center gap-1">
                    {stStatus === 'verified' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        Verified
                      </span>
                    ) : stStatus === 'needs_fixes' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        Needs Fixes
                      </span>
                    ) : null}
                    {cat.tier && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium uppercase ${
                          cat.tier === 'capstone'
                            ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                            : 'bg-sky-500/10 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {cat.tier}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  {cat.plainWhy || cat.summary}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
          <span className="font-semibold text-slate-600 dark:text-slate-300 mr-1">
            Weighted Rubric:
          </span>
          {qualityBars.map((bar, idx) => {
            const label = typeof bar === 'string' ? bar : bar?.label || bar?.key || '';
            const w = typeof bar === 'object' && bar?.weight ? ` (${bar.weight}%)` : '';
            return (
              <span
                key={(typeof bar === 'object' && bar?.key) || idx}
                className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300"
              >
                {label}
                {w}
              </span>
            );
          })}
        </div>
      </section>

      {/* Prerequisite-Gated Starter Projects */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Concept-Gated Projects (Requires {minMasteryPct}%+ Mastery)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Every project shows which concepts you need at {minMasteryPct}%+ before building so you never copy blind code.
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Stage {currentStage.order || 1} · {catalogData?.unlockedCount ?? 0} unlocked
          </span>
        </div>

        {/* Interactive Project Idea Gate Checker */}
        <form
          onSubmit={handleCheckProjectIdea}
          data-testid="build-gate-check-form"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-3 space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <SearchCheck className="w-4 h-4 text-sky-500 shrink-0" />
            <span>Check If You Are Ready for a Project Idea</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              data-testid="build-gate-check-input"
              placeholder='Ask e.g. "build a calculator" or "weather dashboard"...'
              value={ideaQuery}
              onChange={(e) => setIdeaQuery(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              data-testid="build-gate-check-btn"
              disabled={checkingIdea}
              className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
            >
              {checkingIdea ? 'Checking...' : 'Check Readiness'}
            </button>
          </div>

          {gateResult && (
            <div
              data-testid="build-gate-result"
              className={`p-3 rounded-lg border text-xs space-y-2 ${
                gateResult.allowed
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-100'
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
                  <span className="text-[11px] font-mono opacity-80">
                    Requires {gateResult.requiredStageTitle}
                  </span>
                )}
              </div>

              {gateResult.matched && !gateResult.allowed && (
                <>
                  <p className="leading-relaxed">{gateResult.refusalReason}</p>
                  {gateResult.conceptProgress?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {gateResult.conceptProgress.map((c) => (
                        <span
                          key={c.conceptId}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                            c.met
                              ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                              : 'bg-amber-500/20 text-amber-900 dark:text-amber-200'
                          }`}
                        >
                          {c.conceptId}: {c.score}%/{c.required}%
                        </span>
                      ))}
                    </div>
                  )}
                  {gateResult.safeAlternative && (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1 border-t border-amber-500/20">
                      <span className="text-[11px]">
                        <strong>Safe next step:</strong> {gateResult.safeAlternative}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onAskMentor?.(
                            `Help me do this safe Stage ${currentStage.order || 1} practice instead of "${gateResult.project?.title || ideaQuery}": ${gateResult.safeAlternative}`
                          )
                        }
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
                      >
                        <MessageSquare className="w-3 h-3" /> Practice Current Stage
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium"
                  >
                    <Unlock className="w-3 h-3" /> Start with Mentor
                  </button>
                </div>
              )}
            </div>
          )}
        </form>

        <div className="space-y-2.5">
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
                className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                  isLocked
                    ? 'border-amber-500/30 bg-amber-500/5'
                    : 'border-emerald-500/30 bg-emerald-500/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      {isLocked ? (
                        <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                      <span>{project.title}</span>
                    </div>
                    {project.description && (
                      <p className="text-slate-600 dark:text-slate-300 mt-1">{project.description}</p>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                      isLocked
                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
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
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                          cp.met
                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                            : 'border-amber-500/30 bg-white/80 dark:bg-slate-900 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        {cp.met && <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />}
                        {cp.conceptId} {cp.score}%/{cp.required}%
                      </span>
                    ))}
                  </div>
                )}

                {isLocked ? (
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-950/60 border border-amber-500/20 text-slate-700 dark:text-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <span>
                      <strong>Requires Stage {requiredOrder} ({requiredTitle}):</strong> {reason}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onAskMentor?.(
                          `Give me tiny variable exercises for Stage ${currentStage.order || 1} instead of jumping into ${project.title}.`
                        )
                      }
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
                    >
                      <MessageSquare className="w-3 h-3" /> Give Stage {currentStage.order || 1} Practice Instead
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <span className="text-emerald-800 dark:text-emerald-300 font-medium">
                      All {project.conceptProgress?.length || 0} required concepts mastered ({minMasteryPct}%+). Ready to build!
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onAskMentor?.(
                          `Help me plan and build "${project.title}" step by step using only concepts I already passed.`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                    >
                      <MessageSquare className="w-3 h-3" /> Build with Mentor
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {advancedProjects.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowAdvancedProjects((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              {showAdvancedProjects ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {showAdvancedProjects ? 'Hide' : 'Show'} Stage 9+ Advanced Curriculum Projects ({advancedProjects.length})
            </button>

            {showAdvancedProjects && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {advancedProjects.slice(0, 18).map((project) => (
                  <div
                    key={project.id}
                    data-testid={`build-project-${project.id}`}
                    data-locked={project.locked ? 'true' : 'false'}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {project.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Unlocks Stage {project.minStageOrder} ({project.requiredStageTitle})
                      </div>
                    </div>
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Honest Evidence-Based Portfolio & Repo Reviewer */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-sky-500 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Evidence-Based Portfolio & Repo Review
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Zero flattery · Checks GitHub API + SSRF-safe live URL
          </span>
        </div>

        <form
          onSubmit={handleSubmitReview}
          data-testid="portfolio-review-form"
          className="space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="portfolio-target-repo"
              onClick={() => setTargetType('repo')}
              className={`px-3 py-1.5 rounded-lg border font-semibold ${
                targetType === 'repo'
                  ? 'border-sky-500 bg-sky-500/15 text-sky-900 dark:text-sky-100'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              Single Repository Review
            </button>
            <button
              type="button"
              data-testid="portfolio-target-profile"
              onClick={() => setTargetType('profile')}
              className={`px-3 py-1.5 rounded-lg border font-semibold ${
                targetType === 'profile'
                  ? 'border-sky-500 bg-sky-500/15 text-sky-900 dark:text-sky-100'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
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
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              data-testid="portfolio-live-input"
              placeholder="Live demo URL (public https://... Vercel, Render, Netlify)"
              value={liveUrl}
              onChange={(e) => setLiveUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <textarea
            rows={2}
            data-testid="portfolio-notes-input"
            placeholder="Case study summary: what problem does this solve, what key engineering trade-off did you make?"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />

          <button
            type="submit"
            data-testid="portfolio-review-submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? 'Gathering GitHub & Live Evidence...' : 'Run Evidence-Based Review'}
          </button>
        </form>

        {/* Active Review Card */}
        {selectedReview && (
          <div
            data-testid="portfolio-review-card"
            className={`rounded-xl border p-4 space-y-3 text-xs ${
              selectedReview.isGoodYet
                ? 'border-emerald-500/35 bg-emerald-500/5'
                : 'border-amber-500/35 bg-amber-500/5'
            }`}
          >
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="min-w-0">
                <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  {selectedReview.isGoodYet ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span className="break-words">{selectedReview.projectTitle}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {selectedReview.rubricNarrative}
                </p>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <span
                  data-testid="portfolio-verdict-badge"
                  className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                    selectedReview.isGoodYet
                      ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                      : 'bg-amber-500/20 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {selectedReview.verdictLabel || (selectedReview.isGoodYet ? 'Ready for Portfolio' : 'Not Ready Yet')}
                </span>
                <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  Score: {selectedReview.deterministicScore ?? 0}/100 (bar {selectedReview.passingThreshold ?? 75})
                </span>
              </div>
            </div>

            {/* Evidence Snapshot Pills */}
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {selectedReview.evidenceSnapshot?.github?.attempted && (
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono">
                  GitHub:{' '}
                  {selectedReview.evidenceSnapshot.github.accessible
                    ? `${selectedReview.evidenceSnapshot.github.commitsChecked || 0} commits · ${selectedReview.evidenceSnapshot.github.readmeLength || 0}B README · ${selectedReview.evidenceSnapshot.github.testFilesCount || 0} tests`
                    : `Unreachable (${selectedReview.evidenceSnapshot.github.httpStatus || 'invalid'})`}
                </span>
              )}
              {selectedReview.evidenceSnapshot?.live?.blockedBySsrf && (
                <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-800 dark:text-rose-200 border border-rose-500/30 font-semibold">
                  SSRF Security Block: Private/Localhost URL Rejected
                </span>
              )}
              {selectedReview.evidenceSnapshot?.live?.attempted &&
                !selectedReview.evidenceSnapshot?.live?.blockedBySsrf && (
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono">
                    Live URL:{' '}
                    {selectedReview.evidenceSnapshot.live.reachable
                      ? `HTTP ${selectedReview.evidenceSnapshot.live.httpStatus}`
                      : `Failed (${selectedReview.evidenceSnapshot.live.error || 'unreachable'})`}
                  </span>
                )}
            </div>

            {/* Deterministic Checklist */}
            {Array.isArray(selectedReview.checklist) && selectedReview.checklist.length > 0 && (
              <div data-testid="portfolio-checklist" className="space-y-1.5 pt-1">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Deterministic Quality Checklist
                </div>
                <div className="space-y-1.5">
                  {selectedReview.checklist.map((item) => (
                    <div
                      key={item.key}
                      className="p-2.5 rounded-lg bg-white/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {item.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 break-words">
                            {item.evidenceNote}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] shrink-0 text-slate-600 dark:text-slate-300">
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
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                    What Is Good
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                    {selectedReview.whatsGood.map((g, i) => (
                      <li key={i} className="break-words">{g}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedReview.whatsMissing?.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-amber-800 dark:text-amber-300">
                    What Is Missing / Blocked
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                    {selectedReview.whatsMissing.map((m, i) => (
                      <li key={i} className="break-words">{m}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {selectedReview.nextThreeActions?.length > 0 && (
              <div className="p-3 rounded-lg bg-white/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-sky-700 dark:text-sky-300">
                    Next 3 Concrete Actions
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onAskMentor?.(
                        `Coach me step by step on action #1 for "${selectedReview.projectTitle}": ${selectedReview.nextThreeActions[0]}`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium text-[11px]"
                  >
                    <MessageSquare className="w-3 h-3" /> Ask Mentor to Fix #1
                  </button>
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-slate-700 dark:text-slate-200">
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
                className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline break-all"
              >
                Live Demo <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
          </div>
        )}

        {/* Saved Review History */}
        {reviews.length > 0 && (
          <div
            data-testid="portfolio-review-history"
            className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800"
          >
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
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
                    className={`w-full text-left p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {r.projectTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {r.targetType === 'profile' ? 'GitHub Profile' : 'Repository'} · {r.verdictLabel}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0">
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
