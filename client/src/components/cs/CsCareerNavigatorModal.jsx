import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Compass,
  Linkedin,
  AlertTriangle,
  CheckCircle2,
  X,
  Upload,
  Sparkles,
  Copy,
  ShieldAlert,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const VERDICT_BADGE = {
  'Learn now': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  Park: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  'Do not do': 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

export default function CsCareerNavigatorModal({ isOpen, onClose, initialTab = 'focus' }) {
  const toast = useToast();
  const [tab, setTab] = useState(initialTab);
  const [nav, setNav] = useState(null);
  const [loading, setLoading] = useState(false);

  // Custom rubric check
  const [evalTitle, setEvalTitle] = useState('');
  const [evalDesc, setEvalDesc] = useState('');
  const [evalResult, setEvalResult] = useState(null);
  const [evaluating, setEvaluating] = useState(false);

  // LinkedIn Review (M12)
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [headline, setHeadline] = useState('');
  const [about, setAbout] = useState('');
  const [experience, setExperience] = useState('');
  const [skills, setSkills] = useState('');
  const [pdfFile, setPdfFile] = useState(null);
  const [linkedinReview, setLinkedinReview] = useState(null);
  const [reviewingLinkedIn, setReviewingLinkedIn] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    (async () => {
      try {
        setLoading(true);
        const res = await api.get('/cs-mentor/career-navigator');
        const payload = res.data?.data?.navigator || null;
        setNav(payload);
        if (payload?.profileContext?.linkedinUrl) {
          setLinkedinUrl(payload.profileContext.linkedinUrl);
        }
      } catch {
        toast.error('Could not load Career Navigator.');
      } finally {
        setLoading(false);
      }
    })();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleEvaluateIdea = async (e) => {
    e.preventDefault();
    if (!evalTitle.trim()) return;
    try {
      setEvaluating(true);
      const res = await api.post('/cs-mentor/career-navigator/evaluate', {
        title: evalTitle.trim(),
        description: evalDesc.trim(),
      });
      setEvalResult(res.data?.data?.evaluation || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not evaluate opportunity.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleLinkedInSubmit = async (e) => {
    e.preventDefault();
    try {
      setReviewingLinkedIn(true);
      let res;
      if (pdfFile) {
        const fd = new FormData();
        fd.append('pdf', pdfFile);
        if (linkedinUrl.trim()) fd.append('linkedinUrl', linkedinUrl.trim());
        if (headline.trim()) fd.append('headline', headline.trim());
        if (about.trim()) fd.append('about', about.trim());
        if (experience.trim()) fd.append('experience', experience.trim());
        if (skills.trim()) fd.append('skills', skills.trim());
        res = await api.post('/cs-mentor/linkedin-review', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        res = await api.post('/cs-mentor/linkedin-review', {
          linkedinUrl: linkedinUrl.trim(),
          headline: headline.trim(),
          about: about.trim(),
          experience: experience.trim(),
          skills: skills.trim(),
        });
      }
      setLinkedinReview(res.data?.data?.review || null);
      toast.success('LinkedIn review complete');
    } catch (err) {
      toast.error(err.response?.data?.message || 'LinkedIn review failed.');
    } finally {
      setReviewingLinkedIn(false);
    }
  };

  const copyText = async (txt) => {
    try {
      await navigator.clipboard.writeText(txt);
      toast.success('Copied to clipboard');
    } catch {
      toast.info('Select text manually to copy');
    }
  };

  const modal = (
    <div
      data-testid="cs-career-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-2xl overflow-hidden text-xs">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
            <Compass className="w-4 h-4 text-sky-500" />
            <span>Career Navigator & LinkedIn Review</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close Career Navigator"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          {[
            { id: 'focus', label: 'Focus / Skip / 5-Year' },
            { id: 'hustles', label: 'M8 Side-Hustles (11 Rated)' },
            { id: 'linkedin', label: 'LinkedIn Review' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`career-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                tab === item.id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading && <p className="text-slate-500">Loading Career Navigator...</p>}

          {!loading && tab === 'focus' && nav && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1.5">
                <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>What to Focus on Now (Stage {nav.currentStage?.order}: {nav.currentStage?.title})</span>
                </div>
                <div className="space-y-1.5">
                  {(nav.whatToFocusNow || []).map((f, i) => (
                    <div key={i} className="rounded-lg bg-white/80 dark:bg-slate-900/70 p-2 border border-slate-200/70 dark:border-slate-800">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{f.title}</div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">{f.reason}</p>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">Next: {f.action}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-slate-100">Next Weeks & Months</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                  {(nav.nextWeeksPlan || []).map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-1.5">
                <div className="font-semibold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>What to Skip (Protects Your Engineering Momentum)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(nav.whatToSkip || []).slice(0, 6).map((s, i) => (
                    <div key={i} className="rounded-lg bg-white/80 dark:bg-slate-900/70 p-2 border border-rose-500/20">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">{s.title}</div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{s.reason}</p>
                    </div>
                  ))}
                </div>
              </div>

              {nav.fiveYearView && (
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <span className="font-semibold text-sky-800 dark:text-sky-300">Honest 5-Year Career Outlook</span>
                    <span className="text-[10px] text-slate-500">{nav.fiveYearView.knowledgeLabel}</span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">{nav.fiveYearView.summary}</p>
                  <div className="space-y-1.5">
                    {nav.fiveYearView.scenarios.map((sc, i) => (
                      <div key={i} className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">{sc.name}</div>
                        <p className="text-slate-600 dark:text-slate-300">{sc.outlook}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!loading && tab === 'hustles' && nav && (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                Provenance: <strong>{nav.unverifiedM8Tag}</strong>. Scored honestly against your 6 deterministic rubric dimensions (compounding dev skill, AI resilience, Benin/Nigeria + remote demand, ethical income timeline, risk, zero-budget fit).
              </div>

              <form onSubmit={handleEvaluateIdea} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  data-testid="career-eval-title"
                  placeholder="Test any opportunity or hustle idea..."
                  value={evalTitle}
                  onChange={(e) => setEvalTitle(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Optional details..."
                  value={evalDesc}
                  onChange={(e) => setEvalDesc(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={evaluating}
                  data-testid="career-eval-submit"
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium shrink-0"
                >
                  {evaluating ? 'Scoring...' : 'Evaluate Idea'}
                </button>
              </form>

              {evalResult && (
                <div data-testid="career-eval-result" className="rounded-xl border border-sky-500/35 bg-sky-500/5 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{evalResult.title}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{evalResult.totalScore}/100</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${VERDICT_BADGE[evalResult.verdict] || ''}`}>
                        {evalResult.verdict}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px]">
                        Certainty: {evalResult.certainty}
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{evalResult.reason}</p>
                  <p className="text-[11px] text-slate-500">{evalResult.sourceTag}</p>
                </div>
              )}

              <div className="space-y-2">
                {(nav.m8Evaluations || []).map((h) => (
                  <div
                    key={h.id}
                    data-testid={`m8-hustle-${h.id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 capitalize">{h.title}</span>
                        <span className="ml-2 text-[10px] text-slate-500">({h.sourceTag})</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{h.totalScore}/100</span>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${VERDICT_BADGE[h.verdict] || ''}`}>
                          {h.verdict}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px]">
                          Certainty: {h.certainty}
                        </span>
                      </div>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{h.reason}</p>
                    <div className="text-[11px] text-slate-500">Dev impact: {h.devCareerImpact}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && tab === 'linkedin' && (
            <div className="space-y-3">
              <div
                data-testid="linkedin-disclosure-banner"
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div>
                  <div className="font-semibold">Automatic LinkedIn Reading Is Blocked by Login Wall & ToS</div>
                  <p className="mt-0.5 leading-relaxed text-[11px]">
                    Room Zero stores your LinkedIn URL as a convenient reference link only. Because automated scraping of logged-in LinkedIn profiles is blocked and violates Terms of Service, upload your LinkedIn PDF export (&quot;More → Save to PDF&quot;) or paste your profile text below for an instant prioritized review and tailored rewrites.
                  </p>
                </div>
              </div>

              <form onSubmit={handleLinkedInSubmit} className="space-y-2.5">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    LinkedIn Profile URL (saved as link only)
                  </label>
                  <input
                    type="url"
                    data-testid="linkedin-url-input"
                    placeholder="https://www.linkedin.com/in/your-handle"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Current Headline</label>
                    <input
                      type="text"
                      data-testid="linkedin-headline-input"
                      placeholder="e.g. Computer Science Graduate | Web Developer"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Skills</label>
                    <input
                      type="text"
                      placeholder="JavaScript, Node.js, React, MongoDB, Git..."
                      value={skills}
                      onChange={(e) => setSkills(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">About / Summary</label>
                  <textarea
                    rows={3}
                    data-testid="linkedin-about-input"
                    placeholder="Paste your LinkedIn About section..."
                    value={about}
                    onChange={(e) => setAbout(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Experience & Projects</label>
                  <textarea
                    rows={3}
                    placeholder="Paste Experience roles, university projects, or responsibilities..."
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Upload className="w-3.5 h-3.5 text-sky-500" />
                    <span>{pdfFile ? pdfFile.name : 'Upload LinkedIn PDF export (optional)'}</span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={reviewingLinkedIn}
                    data-testid="linkedin-review-submit"
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
                  >
                    <Linkedin className="w-3.5 h-3.5" />
                    <span>{reviewingLinkedIn ? 'Reviewing...' : 'Save Link & Review'}</span>
                  </button>
                </div>
              </form>

              {linkedinReview && (
                <div data-testid="linkedin-review-output" className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="text-slate-700 dark:text-slate-200 font-medium">{linkedinReview.summary}</div>

                  {linkedinReview.prioritizedFixes?.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">Prioritized Fixes</div>
                      {linkedinReview.prioritizedFixes.map((fx, i) => (
                        <div key={i} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2">
                          <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 mr-2">
                            {fx.priority}
                          </span>
                          <strong>{fx.section}:</strong> {fx.issue} — <span className="text-emerald-700 dark:text-emerald-300">{fx.fix}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {linkedinReview.rewrites && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
                      <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> Tailored Rewrites (Ready to Copy)
                      </div>
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Headline</span>
                          <button type="button" onClick={() => copyText(linkedinReview.rewrites.headline)} className="text-sky-600 inline-flex items-center gap-1">
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                        </div>
                        <p className="p-2 mt-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">{linkedinReview.rewrites.headline}</p>
                      </div>
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-medium">About Summary</span>
                          <button type="button" onClick={() => copyText(linkedinReview.rewrites.about)} className="text-sky-600 inline-flex items-center gap-1">
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                        </div>
                        <p className="p-2 mt-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">{linkedinReview.rewrites.about}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
