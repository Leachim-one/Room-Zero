import React, { useState, useEffect, useRef } from 'react';
import {
  Hammer,
  ShieldCheck,
  Award,
  CheckCircle2,
  Circle,
  AlertTriangle,
  ExternalLink,
  Upload,
  Github,
  Sparkles,
  BookOpen,
  Clock,
  SkipForward,
  MessageSquare,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function CsBuildsAndQuestsPanel({
  initialTopicSeed = '',
  initialSubTab = 'projects',
  onOpenBreakdown,
}) {
  const toast = useToast();
  const [subTab, setSubTab] = useState(initialSubTab); // 'projects' | 'verify' | 'quests'

  // Projects state (3.8)
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [projTopicInput, setProjTopicInput] = useState(initialTopicSeed);
  const [combineTopicsInput, setCombineTopicsInput] = useState('');
  const [generatingProj, setGeneratingProj] = useState(false);
  const [timelineNote, setTimelineNote] = useState('');
  const [timelineHours, setTimelineHours] = useState(1.5);

  // Build Verifier state (3.9)
  const [githubStatus, setGithubStatus] = useState({ connected: false, username: '' });
  const [patInput, setPatInput] = useState('');
  const [reviews, setReviews] = useState([]);
  const [verifyForm, setVerifyForm] = useState({
    richProjectId: '',
    projectTitle: '',
    githubRepoUrl: '',
    liveUrl: '',
    videoUrl: '',
    videoWrittenSummary: '',
    notes: '',
  });
  const [screenshotFiles, setScreenshotFiles] = useState([]);
  const [videoFile, setVideoFile] = useState(null);
  const [verifying, setVerifying] = useState(false);

  // Quests state (3.10)
  const [questData, setQuestData] = useState({
    activeQuests: [],
    completedQuests: [],
    skippedQuests: [],
  });
  const [generatingQuest, setGeneratingQuest] = useState(false);
  const [helpOpenId, setHelpOpenId] = useState(null);
  const [helpQuestion, setHelpQuestion] = useState('');
  const [askingHelp, setAskingHelp] = useState(false);
  const projectLoadSeqRef = useRef(0);

  useEffect(() => {
    if (initialTopicSeed) setProjTopicInput(initialTopicSeed);
  }, [initialTopicSeed]);

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadAll = async () => {
    const reqSeq = ++projectLoadSeqRef.current;
    try {
      const [pRes, gRes, rRes, qRes] = await Promise.all([
        api.get('/cs-mentor/projects'),
        api.get('/cs-mentor/github/status'),
        api.get('/cs-mentor/build-reviews'),
        api.get('/cs-mentor/quests'),
      ]);
      const pList = pRes.data?.data?.projects || [];
      // Do not allow an older initial fetch to overwrite projects just created concurrently
      if (reqSeq === projectLoadSeqRef.current) {
        setProjects((prev) => (pList.length === 0 && prev.length > 0 ? prev : pList));
        setActiveProjectId((curr) => curr || pList[0]?._id || null);
      }
      setGithubStatus(gRes.data?.data || { connected: false, username: '' });
      setReviews(rRes.data?.data?.reviews || []);
      setQuestData(qRes.data?.data || { activeQuests: [], completedQuests: [], skippedQuests: [] });
    } catch (err) {
      toast.error(err.message || 'Failed loading Builds & Quests workspace');
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeProject = projects.find((p) => p._id === activeProjectId) || projects[0] || null;

  const handleGenerateProject = async (e) => {
    e.preventDefault();
    if (!projTopicInput.trim()) return;
    setGeneratingProj(true);
    try {
      const combineArr = combineTopicsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.post('/cs-mentor/projects/generate', {
        topicTitle: projTopicInput.trim(),
        combineWithTopics: combineArr,
      });
      const created = res.data?.data?.project;
      if (created) {
        projectLoadSeqRef.current += 1;
        setProjects((prev) => [created, ...prev.filter((p) => p._id !== created._id)]);
        setActiveProjectId(created._id);
        setProjTopicInput('');
        setCombineTopicsInput('');
        toast.success('Full detailed project blueprint generated!');
      }
    } catch (err) {
      toast.error(err.message || 'Could not generate project specification');
    } finally {
      setGeneratingProj(false);
    }
  };

  const handleUpdateProject = async (projectId, body) => {
    try {
      const res = await api.patch(`/cs-mentor/projects/${projectId}`, body);
      const updated = res.data?.data?.project;
      if (updated) {
        setProjects((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
      }
    } catch (err) {
      toast.error(err.message || 'Could not update project');
    }
  };

  const handleConnectGithub = async (e) => {
    e.preventDefault();
    if (!patInput.trim()) return;
    try {
      const res = await api.post('/cs-mentor/github/connect', { token: patInput.trim() });
      setGithubStatus({ connected: true, username: res.data?.data?.username || 'connected' });
      setPatInput('');
      toast.success('Read-only GitHub token stored encrypted server-side!');
    } catch (err) {
      toast.error(err.message || 'Failed connecting GitHub');
    }
  };

  const handleDisconnectGithub = async () => {
    await api.delete('/cs-mentor/github/connect');
    setGithubStatus({ connected: false, username: '' });
    toast.info('GitHub token removed.');
  };

  const handleSubmitVerification = async (e) => {
    e.preventDefault();
    setVerifying(true);
    try {
      const fd = new FormData();
      if (verifyForm.richProjectId) fd.append('richProjectId', verifyForm.richProjectId);
      if (verifyForm.projectTitle) fd.append('projectTitle', verifyForm.projectTitle);
      if (verifyForm.githubRepoUrl) fd.append('githubRepoUrl', verifyForm.githubRepoUrl);
      if (verifyForm.liveUrl) fd.append('liveUrl', verifyForm.liveUrl);
      if (verifyForm.videoUrl) fd.append('videoUrl', verifyForm.videoUrl);
      if (verifyForm.videoWrittenSummary) fd.append('videoWrittenSummary', verifyForm.videoWrittenSummary);
      if (verifyForm.notes) fd.append('notes', verifyForm.notes);

      for (const file of screenshotFiles) {
        fd.append('screenshots', file);
      }
      if (videoFile) {
        fd.append('video', videoFile);
      }

      const res = await api.post('/cs-mentor/build-reviews/verify', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const review = res.data?.data?.review;
      if (review) {
        setReviews((prev) => [review, ...prev]);
        toast.info(`Build Review complete: ${review.verdict.status.toUpperCase()} (${review.verdict.score}/100)`);
        setScreenshotFiles([]);
        setVideoFile(null);
        await loadAll();
      }
    } catch (err) {
      toast.error(err.message || 'Build verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const handleDecideQuest = async (questId, action) => {
    try {
      await api.post(`/cs-mentor/quests/${questId}/decide`, { action });
      await loadAll();
      toast.success(action === 'complete' ? 'Quest completed & XP awarded!' : 'Quest skipped.');
    } catch (err) {
      toast.error(err.message || 'Could not update quest');
    }
  };

  const handleGenerateQuest = async (cadence, category) => {
    setGeneratingQuest(true);
    try {
      await api.post('/cs-mentor/quests/generate', { cadence, category });
      await loadAll();
      toast.success(`New ${cadence} ${category} quest created!`);
    } catch (err) {
      toast.error(err.message || 'Could not generate quest');
    } finally {
      setGeneratingQuest(false);
    }
  };

  const handleAskQuestHelp = async (questId) => {
    setAskingHelp(true);
    try {
      await api.post(`/cs-mentor/quests/${questId}/help`, { question: helpQuestion });
      setHelpQuestion('');
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Could not get quest guidance');
    } finally {
      setAskingHelp(false);
    }
  };

  return (
    <div data-testid="cs-builds-quests-panel" className="space-y-6 animate-fadeIn">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'projects', label: `Detailed Projects (${projects.length})`, icon: Hammer },
            { id: 'verify', label: `Build Verifier (${reviews.length})`, icon: ShieldCheck },
            { id: 'quests', label: `Quests & Career (${questData.activeQuests?.length || 0})`, icon: Award },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`bq-subtab-${t.id}`}
                onClick={() => setSubTab(t.id)}
                className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
                  subTab === t.id
                    ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-500'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {onOpenBreakdown && (
          <button
            type="button"
            data-testid="open-topic-breakdown-btn"
            onClick={() => onOpenBreakdown({ topicTitle: projTopicInput || 'var vs let vs const' })}
            className="px-3.5 py-2 rounded-xl border border-sky-500/30 bg-sky-500/5 hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 text-xs font-bold flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Explain Any Topic (3.7)</span>
          </button>
        )}
      </div>

      {/* SECTION 3.8: Detailed Projects & Timeline */}
      {subTab === 'projects' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateProject}
            className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Hammer className="w-4 h-4 text-emerald-500" />
                <span>Generate Full Detailed Project Specification (Section 3.8)</span>
              </h3>
              <p className="text-[11px] font-sans text-slate-500 mt-0.5">
                Every project includes purpose, features, user stories, stack, data model, folder tree, milestones, acceptance criteria, stretch goals, estimated hours &amp; Wealth Ladder mapping.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                data-testid="project-topic-input"
                value={projTopicInput}
                onChange={(e) => setProjTopicInput(e.target.value)}
                placeholder="Topic or idea (e.g. Paystack Webhook SaaS, var/let + DOM)"
                className="md:col-span-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
              <input
                type="text"
                value={combineTopicsInput}
                onChange={(e) => setCombineTopicsInput(e.target.value)}
                placeholder="Combine with (comma-separated, optional)"
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="submit"
                data-testid="generate-project-btn"
                disabled={generatingProj}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wider disabled:opacity-50 flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generatingProj ? 'Architecting...' : 'Generate Detailed Project'}</span>
              </button>
            </div>
          </form>

          {projects.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs font-sans text-slate-500">
              No custom detailed projects yet. Generate one above (or click &ldquo;Explain&rdquo; on any curriculum topic -&gt; &ldquo;Generate Project&rdquo;).
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Project selector sidebar */}
              <div className="space-y-2">
                {projects.map((p) => (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => setActiveProjectId(p._id)}
                    className={`w-full text-left p-3.5 rounded-xl border text-xs transition-all ${
                      activeProject?._id === p._id
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase mb-1">
                      <span className="text-sky-500">{p.status.replace('_', ' ')}</span>
                      <span className="text-slate-400">{p.estimatedHours}h est</span>
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white line-clamp-2 font-sans">
                      {p.title}
                    </div>
                  </button>
                ))}
              </div>

              {/* Full Spec Detail */}
              {activeProject && (
                <div
                  data-testid="rich-project-detail"
                  className="lg:col-span-3 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                          {activeProject.wealthLadderRung}
                        </span>
                        {activeProject.isCombinedMultiTopic && (
                          <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-500">
                            Combined Multi-Topic Build
                          </span>
                        )}
                        <span className="text-slate-400">Est: {activeProject.estimatedHours}h</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        {activeProject.title}
                      </h4>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        data-testid="project-status-select"
                        value={activeProject.status}
                        onChange={(e) => handleUpdateProject(activeProject._id, { status: e.target.value })}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="in_review">In Review</option>
                        <option value="done">Done</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          setVerifyForm((prev) => ({
                            ...prev,
                            richProjectId: activeProject._id,
                            projectTitle: activeProject.title,
                            githubRepoUrl: activeProject.githubRepoUrl || prev.githubRepoUrl,
                            liveUrl: activeProject.liveUrl || prev.liveUrl,
                          }));
                          setSubTab('verify');
                        }}
                        className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold"
                      >
                        Verify Build -&gt;
                      </button>
                    </div>
                  </div>

                  <div className="font-sans space-y-3">
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{activeProject.description}</p>
                    <p className="text-slate-500"><strong>Purpose &amp; Value:</strong> {activeProject.purpose} {activeProject.incomeValueEstimate}</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-sans">
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div className="font-mono text-[10px] font-bold uppercase text-sky-500">Features &amp; User Stories</div>
                      <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
                        {(activeProject.features || []).map((f, i) => <li key={i}>{f}</li>)}
                        {(activeProject.userStories || []).map((s, i) => <li key={`us_${i}`} className="italic">{s}</li>)}
                      </ul>
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="font-mono text-[10px] font-bold uppercase text-emerald-500">Stack, Data Model &amp; Stretch Goals</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(activeProject.techStack || []).map((t, i) => (
                          <span key={i} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">
                            {t}
                          </span>
                        ))}
                      </div>
                      <ul className="list-disc list-inside text-[11px] text-slate-500 space-y-0.5">
                        {(activeProject.dataModel || []).map((d, i) => <li key={i}>{d}</li>)}
                        {(activeProject.stretchGoals || []).map((g, i) => <li key={`st_${i}`}>Stretch: {g}</li>)}
                      </ul>
                    </div>
                  </div>

                  {activeProject.folderStructure && (
                    <div className="p-3.5 rounded-xl bg-slate-950 text-slate-200 font-mono text-[11px] whitespace-pre-wrap overflow-x-auto leading-relaxed">
                      {activeProject.folderStructure.includes('\n')
                        ? activeProject.folderStructure
                        : activeProject.folderStructure.replace(/\s*\|\s*/g, '\n  ')}
                    </div>
                  )}

                  {/* Step-by-step interactive Milestones + Acceptance Criteria */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Step-by-Step Milestones
                      </div>
                      {(activeProject.milestones || []).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            handleUpdateProject(activeProject._id, {
                              milestoneId: m.id,
                              done: !m.done,
                            })
                          }
                          className={`w-full text-left p-2.5 rounded-xl border flex items-start gap-2.5 font-sans ${
                            m.done
                              ? 'border-emerald-500/40 bg-emerald-500/5 text-slate-500 line-through'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {m.done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <span>{m.title}</span>
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Acceptance Criteria (Target for Verification)
                      </div>
                      <ul className="space-y-1.5 font-sans text-slate-600 dark:text-slate-300">
                        {(activeProject.acceptanceCriteria || []).map((ac) => (
                          <li key={ac.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                            • {ac.text}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Per-project Daily Timeline */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Daily Project Work Timeline (Syncs to Calendar Ledger)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={timelineNote}
                        onChange={(e) => setTimelineNote(e.target.value)}
                        placeholder="What did you build on this project today?"
                        className="flex-1 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                      />
                      <input
                        type="number"
                        step={0.5}
                        min={0.5}
                        max={12}
                        value={timelineHours}
                        onChange={(e) => setTimelineHours(Number(e.target.value || 1))}
                        className="w-20 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!timelineNote.trim()) return;
                          await handleUpdateProject(activeProject._id, {
                            timelineEntry: { summary: timelineNote.trim(), hoursSpent: timelineHours },
                          });
                          setTimelineNote('');
                          toast.success('Added daily timeline log & synced Calendar Ledger.');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-bold"
                      >
                        Log Day Work
                      </button>
                    </div>
                    {(activeProject.dailyTimeline || []).map((t) => (
                      <div key={t._id} className="text-[11px] font-sans text-slate-500 flex items-start gap-2">
                        <span className="font-mono text-sky-500 font-bold shrink-0">{t.date}</span>
                        <span>{t.summary}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3.9: Multi-Modal Build Verification */}
      {subTab === 'verify' && (
        <div className="space-y-6">
          {/* GitHub Token Connector Bar */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Github className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              <span className="font-bold">
                GitHub Access:{' '}
                {githubStatus.connected
                  ? `Connected (@${githubStatus.username}) — Token Encrypted`
                  : 'Public repos work immediately; connect optional read-only PAT for private repos'}
              </span>
            </div>
            {githubStatus.connected ? (
              <button
                type="button"
                onClick={handleDisconnectGithub}
                className="px-3 py-1.5 rounded-xl border border-rose-500/40 text-rose-500 font-bold"
              >
                Disconnect Token
              </button>
            ) : (
              <form onSubmit={handleConnectGithub} className="flex items-center gap-2">
                <input
                  type="password"
                  value={patInput}
                  onChange={(e) => setPatInput(e.target.value)}
                  placeholder="Optional read-only PAT (github_pat_...)"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] w-60"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-bold"
                >
                  Save Encrypted
                </button>
              </form>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Verification Submission Form */}
            <form
              onSubmit={handleSubmitVerification}
              className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-500" />
                  <span>Submit Build for Honest Verification</span>
                </h3>
                <p className="text-[11px] font-sans text-slate-500 mt-0.5">
                  Submit any combination: GitHub repo URL, live URL, UI screenshots, and/or demo video. The verifier reports strictly what it could verify vs what it could not access.
                </p>
              </div>

              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">Project Title</label>
                <input
                  type="text"
                  data-testid="verify-title-input"
                  value={verifyForm.projectTitle}
                  onChange={(e) => setVerifyForm((p) => ({ ...p, projectTitle: e.target.value }))}
                  placeholder="e.g. Paystack Invoice SaaS"
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">GitHub Repo URL</label>
                  <input
                    type="url"
                    data-testid="verify-github-input"
                    value={verifyForm.githubRepoUrl}
                    onChange={(e) => setVerifyForm((p) => ({ ...p, githubRepoUrl: e.target.value }))}
                    placeholder="https://github.com/user/repo"
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">Deployed Live URL</label>
                  <input
                    type="url"
                    data-testid="verify-liveurl-input"
                    value={verifyForm.liveUrl}
                    onChange={(e) => setVerifyForm((p) => ({ ...p, liveUrl: e.target.value }))}
                    placeholder="https://myapp.vercel.app"
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">
                    UI Screenshots (PNG/JPG/WebP)
                  </label>
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    data-testid="verify-screenshots-input"
                    onChange={(e) => setScreenshotFiles(Array.from(e.target.files || []))}
                    className="w-full text-[11px]"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">
                    Demo Video (MP4/WebM)
                  </label>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">
                  Video Summary / Notes / Changes Shipped
                </label>
                <textarea
                  rows={2}
                  data-testid="verify-notes-input"
                  value={verifyForm.notes}
                  onChange={(e) => setVerifyForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Describe what works or paste your walkthrough transcript summary..."
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
              </div>

              <button
                type="submit"
                data-testid="verify-build-btn"
                disabled={verifying}
                className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold uppercase tracking-wider disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{verifying ? 'Inspecting Submitted Evidence...' : 'Run Build Verification'}</span>
              </button>
            </form>

            {/* Build Review Cards Feed */}
            <div className="space-y-4">
              {reviews.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs font-sans text-slate-500">
                  No Build Reviews recorded yet. Submit a repo, live link, screenshot, or demo on the left.
                </div>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev._id}
                    data-testid="build-review-card"
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        data-testid="build-review-status"
                        className={`px-2.5 py-1 rounded-lg font-bold uppercase ${
                          rev.verdict?.status === 'verified'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {rev.verdict?.status?.replace('_', ' ')} • {rev.verdict?.score}/100
                      </span>
                      <span className="text-[10px] text-slate-400">{rev.localDate}</span>
                    </div>

                    <h4 className="font-bold text-sm text-slate-900 dark:text-white font-sans">
                      {rev.projectTitle}
                    </h4>

                    {rev.verdict?.verifiedCapabilities?.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-[11px] font-sans text-slate-600 dark:text-slate-300 space-y-0.5">
                        <div className="font-mono text-[10px] font-bold uppercase text-emerald-500">
                          Actually Verified
                        </div>
                        {rev.verdict.verifiedCapabilities.map((c, i) => <div key={i}>• {c}</div>)}
                      </div>
                    )}

                    {rev.verdict?.unverifiableLimitations?.length > 0 && (
                      <div
                        data-testid="build-review-limitations"
                        className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/30 text-[11px] font-sans text-slate-600 dark:text-slate-300 space-y-0.5"
                      >
                        <div className="font-mono text-[10px] font-bold uppercase text-amber-500 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Not Accessible / Limitations (No Guessing)</span>
                        </div>
                        {rev.verdict.unverifiableLimitations.map((l, i) => <div key={i}>• {l}</div>)}
                      </div>
                    )}

                    <div className="space-y-1 font-sans text-[11px]">
                      {rev.verdict?.whatsGood?.length > 0 && (
                        <div>
                          <strong className="text-emerald-500">Good:</strong> {rev.verdict.whatsGood.join(' • ')}
                        </div>
                      )}
                      {rev.verdict?.whatsBroken?.length > 0 && (
                        <div>
                          <strong className="text-rose-500">Gaps/Broken:</strong> {rev.verdict.whatsBroken.join(' • ')}
                        </div>
                      )}
                      {rev.verdict?.whatToImproveNext?.length > 0 && (
                        <div>
                          <strong className="text-sky-500">Improve Next:</strong> {rev.verdict.whatToImproveNext.join(' • ')}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3.10: Daily & Weekly Quests + Non-Code Career Missions */}
      {subTab === 'quests' && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>Career, Portfolio, Outreach &amp; Coding Quests</span>
              </h3>
              <p className="text-[11px] font-sans text-slate-500">
                Shipping skills require proof of work + visibility (Portfolio, CV, LinkedIn, X/Twitter, Early Selling, and Adopted Opportunities from 3.5).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="generate-daily-quest-btn"
                disabled={generatingQuest}
                onClick={() => handleGenerateQuest('daily', 'coding')}
                className="px-3 py-1.5 rounded-xl bg-sky-600 text-white font-bold text-[11px]"
              >
                + Daily Quest
              </button>
              <button
                type="button"
                disabled={generatingQuest}
                onClick={() => handleGenerateQuest('weekly', 'selling')}
                className="px-3 py-1.5 rounded-xl border border-emerald-500/40 text-emerald-500 font-bold text-[11px]"
              >
                + Weekly Outreach Quest
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(questData.activeQuests || []).map((q) => (
              <div
                key={q._id}
                data-testid="quest-card-active"
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-500">{q.cadence}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {q.category.replace('_', ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-500">{q.difficulty}</span>
                  </div>
                  <span className="text-emerald-500">+{q.xpReward} XP</span>
                </div>

                <h4 className="font-bold text-sm text-slate-900 dark:text-white font-sans">{q.title}</h4>
                <p className="font-sans text-slate-600 dark:text-slate-300 leading-relaxed">{q.fullDetails}</p>

                {q.stepByStepGuide?.length > 0 && (
                  <ul className="list-disc list-inside text-[11px] font-sans text-slate-500 space-y-0.5">
                    {q.stepByStepGuide.map((step, i) => <li key={i}>{step}</li>)}
                  </ul>
                )}

                <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Due: {q.dueDate}</span>
                  <span>{q.wealthLadderRung}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    data-testid={`complete-quest-${q._id}`}
                    onClick={() => handleDecideQuest(q._id, 'complete')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Complete</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`skip-quest-${q._id}`}
                    onClick={() => handleDecideQuest(q._id, 'skip')}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 font-bold flex items-center gap-1"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Skip</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`help-quest-${q._id}`}
                    onClick={() => setHelpOpenId(helpOpenId === q._id ? null : q._id)}
                    className="px-3 py-1.5 rounded-xl border border-sky-500/30 text-sky-500 font-bold flex items-center gap-1 ml-auto"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Ask Mentor Help</span>
                  </button>
                </div>

                {helpOpenId === q._id && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                    {(q.mentorHelpThread || []).map((msg, i) => (
                      <div key={i} className={`text-[11px] font-sans ${msg.role === 'mentor' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-700 dark:text-slate-200 font-bold'}`}>
                        {msg.role === 'mentor' ? 'Mentor: ' : 'You: '}
                        <span className="whitespace-pre-line">{msg.text}</span>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={helpQuestion}
                        onChange={(e) => setHelpQuestion(e.target.value)}
                        placeholder="Ask for a template, pitch script, or next step..."
                        className="flex-1 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-sans text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={askingHelp}
                        onClick={() => handleAskQuestHelp(q._id)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold"
                      >
                        {askingHelp ? '...' : 'Ask'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {questData.completedQuests?.length > 0 && (
            <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 text-xs space-y-2">
              <div className="font-bold uppercase text-emerald-500">
                Completed Quests ({questData.completedQuests.length})
              </div>
              {questData.completedQuests.slice(0, 5).map((q) => (
                <div key={q._id} data-testid="quest-card-completed" className="font-sans text-slate-600 dark:text-slate-300">
                  ✓ {q.title} (+{q.xpReward} XP)
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
