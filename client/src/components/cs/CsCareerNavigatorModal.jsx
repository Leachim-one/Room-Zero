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

export default function CsCareerNavigatorModal({ isOpen, onClose, initialTab = 'focus' }) {
  const toast = useToast();
  const [tab, setTab] = useState(initialTab === 'hustles' ? 'focus' : initialTab);
  const [nav, setNav] = useState(null);
  const [loading, setLoading] = useState(false);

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
    setTab(initialTab === 'hustles' ? 'focus' : initialTab);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88dvh] flex flex-col rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] overflow-hidden text-sm">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 font-display font-semibold text-base text-[var(--text-primary)]">
            <Compass className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Career Navigator & LinkedIn Review</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors shrink-0"
            aria-label="Close Career Navigator"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center gap-2 px-4 sm:px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)]">
          {[
            { id: 'focus', label: 'Focus / Skip / 5-Year' },
            { id: 'linkedin', label: 'LinkedIn Review' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`career-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                tab === item.id
                  ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {loading && <p className="text-sm text-[var(--text-secondary)]">Loading Career Navigator...</p>}

          {!loading && tab === 'focus' && nav && (
            <div className="space-y-4">
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--success-soft)] p-3.5 space-y-2">
                <div className="font-semibold text-[var(--success)] flex items-center gap-1.5 text-sm">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>What to Focus on Now (Stage {nav.currentStage?.order}: {nav.currentStage?.title})</span>
                </div>
                <div className="space-y-2">
                  {(nav.whatToFocusNow || []).map((f, i) => (
                    <div key={i} className="rounded-[10px] bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                      <div className="font-semibold text-[var(--text-primary)] text-sm">{f.title}</div>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">{f.reason}</p>
                      <div className="text-xs text-[var(--success)] font-medium mt-1">Next: {f.action}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2">
                <div className="font-semibold text-[var(--text-primary)] text-sm">Next Weeks & Months</div>
                <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {(nav.nextWeeksPlan || []).map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--danger-soft)] p-3.5 space-y-2">
                <div className="font-semibold text-[var(--danger)] flex items-center gap-1.5 text-sm">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>What to Skip (Protects Your Engineering Momentum)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(nav.whatToSkip || []).slice(0, 6).map((s, i) => (
                    <div key={i} className="rounded-[10px] bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                      <div className="font-semibold text-[var(--text-primary)] text-sm">{s.title}</div>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{s.reason}</p>
                    </div>
                  ))}
                </div>
              </div>

              {nav.fiveYearView && (
                <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--info-soft)] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-1.5">
                    <span className="font-semibold text-[var(--info)] text-sm">Honest 5-Year Career Outlook</span>
                    <span className="text-xs text-[var(--text-tertiary)]">{nav.fiveYearView.knowledgeLabel}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">{nav.fiveYearView.summary}</p>
                  <div className="space-y-2">
                    {nav.fiveYearView.scenarios.map((sc, i) => (
                      <div key={i} className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                        <div className="font-semibold text-[var(--text-primary)] text-sm">{sc.name}</div>
                        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5 leading-relaxed">{sc.outlook}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                Looking for the 11 scored M8 Side-Hustles &amp; Custom Opportunity Evaluator? Open <strong className="text-[var(--text-primary)]">CS Track → Online Opportunities → Side-Hustle Library</strong>.
              </div>
            </div>
          )}

          {!loading && tab === 'linkedin' && (
            <div className="space-y-4">
              <div
                data-testid="linkedin-disclosure-banner"
                className="rounded-[12px] border border-[var(--border-default)] bg-[var(--warning-soft)] p-3.5 flex items-start gap-2.5 text-[var(--text-primary)]"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--warning)]" />
                <div>
                  <div className="font-semibold text-sm">Automatic LinkedIn Reading Is Blocked by Login Wall & ToS</div>
                  <p className="mt-1 leading-relaxed text-xs text-[var(--text-secondary)]">
                    Room Zero stores your LinkedIn URL as a convenient reference link only. Because automated scraping of logged-in LinkedIn profiles is blocked and violates Terms of Service, upload your LinkedIn PDF export (&quot;More → Save to PDF&quot;) or paste your profile text below for an instant prioritized review and tailored rewrites.
                  </p>
                </div>
              </div>

              <form onSubmit={handleLinkedInSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    LinkedIn Profile URL (saved as link only)
                  </label>
                  <input
                    type="url"
                    data-testid="linkedin-url-input"
                    placeholder="https://www.linkedin.com/in/your-handle"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    className="w-full min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Current Headline</label>
                    <input
                      type="text"
                      data-testid="linkedin-headline-input"
                      placeholder="e.g. Computer Science Graduate | Web Developer"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      className="w-full min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Skills</label>
                    <input
                      type="text"
                      placeholder="JavaScript, Node.js, React, MongoDB, Git..."
                      value={skills}
                      onChange={(e) => setSkills(e.target.value)}
                      className="w-full min-h-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">About / Summary</label>
                  <textarea
                    rows={3}
                    data-testid="linkedin-about-input"
                    placeholder="Paste your LinkedIn About section..."
                    value={about}
                    onChange={(e) => setAbout(e.target.value)}
                    className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Experience & Projects</label>
                  <textarea
                    rows={3}
                    placeholder="Paste Experience roles, university projects, or responsibilities..."
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <label className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs sm:text-sm text-[var(--text-primary)] cursor-pointer hover:border-[var(--border-strong)] transition-colors">
                    <Upload className="w-4 h-4 text-[var(--accent)] shrink-0" />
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
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
                  >
                    <Linkedin className="w-4 h-4 shrink-0" />
                    <span>{reviewingLinkedIn ? 'Reviewing...' : 'Save Link & Review'}</span>
                  </button>
                </div>
              </form>

              {linkedinReview && (
                <div data-testid="linkedin-review-output" className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                  <div className="text-[var(--text-primary)] font-medium">{linkedinReview.summary}</div>

                  {linkedinReview.prioritizedFixes?.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-semibold text-[var(--text-primary)]">Prioritized Fixes</div>
                      {linkedinReview.prioritizedFixes.map((fx, i) => (
                        <div key={i} className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-xs sm:text-sm">
                          <span className="capitalize text-xs font-semibold px-2 py-0.5 rounded-[6px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] mr-2">
                            {fx.priority}
                          </span>
                          <strong>{fx.section}:</strong> {fx.issue} — <span className="text-[var(--success)]">{fx.fix}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {linkedinReview.rewrites && (
                    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--success-soft)] p-3.5 space-y-3">
                      <div className="font-semibold text-[var(--success)] flex items-center gap-1.5 text-sm">
                        <Sparkles className="w-4 h-4 shrink-0" /> Tailored Rewrites (Ready to Copy)
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-xs sm:text-sm text-[var(--text-primary)]">Headline</span>
                          <button
                            type="button"
                            onClick={() => copyText(linkedinReview.rewrites.headline)}
                            className="min-h-[44px] px-2.5 text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 hover:underline"
                          >
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </button>
                        </div>
                        <p className="p-3 mt-1 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)]">{linkedinReview.rewrites.headline}</p>
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-xs sm:text-sm text-[var(--text-primary)]">About Summary</span>
                          <button
                            type="button"
                            onClick={() => copyText(linkedinReview.rewrites.about)}
                            className="min-h-[44px] px-2.5 text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 hover:underline"
                          >
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </button>
                        </div>
                        <p className="p-3 mt-1 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)]">{linkedinReview.rewrites.about}</p>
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
