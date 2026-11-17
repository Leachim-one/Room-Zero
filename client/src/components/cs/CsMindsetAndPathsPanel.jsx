import React, { useState, useEffect } from 'react';
import {
  Flame,
  Zap,
  AlertTriangle,
  Lightbulb,
  BookOpen,
  TrendingUp,
  Cloud,
  Cpu,
  CheckCircle2,
  Circle,
  ShieldAlert,
  Send,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import CsCommandDashboardSection from './CsCommandDashboardSection';

function MenaceSparkline({ history = [] }) {
  if (!history.length) return null;
  const pts = history.slice(-14);
  const maxVal = Math.max(100, ...pts.map((p) => p.score || 0));
  const width = 300;
  const height = 72;
  const coords = pts.map((p, i) => {
    const x = pts.length === 1 ? width / 2 : (i / (pts.length - 1)) * (width - 16) + 8;
    const y = height - 8 - ((p.score || 0) / maxVal) * (height - 16);
    return `${x},${y}`;
  });

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-18 overflow-visible">
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        className="text-amber-500"
        points={coords.join(' ')}
      />
      {pts.map((p, i) => {
        const [cx, cy] = coords[i].split(',');
        return <circle key={p.date || i} cx={cx} cy={cy} r="3.5" className="fill-sky-500" />;
      })}
    </svg>
  );
}

export default function CsMindsetAndPathsPanel({ onNavigateTab }) {
  const toast = useToast();
  const [subTab, setSubTab] = useState('menace'); // 'menace' | 'entrepreneur' | 'learning_paths'
  const [mindset, setMindset] = useState(null);
  const [hypeMode, setHypeMode] = useState(false);
  const [loadingMindset, setLoadingMindset] = useState(true);

  const [ideas, setIdeas] = useState([]);
  const [rawDump, setRawDump] = useState('');
  const [incubating, setIncubating] = useState(false);

  const [pathsState, setPathsState] = useState({ catalog: {}, completedLessonIds: [] });
  const [activeTrackKey, setActiveTrackKey] = useState('investing_stocks');

  const loadMindset = async (useHype = hypeMode, regen = false) => {
    setLoadingMindset(true);
    try {
      const res = await api.get(`/cs-mentor/mindset?hype=${useHype}&regenerate=${regen}`);
      setMindset(res.data?.data || null);
    } catch (err) {
      toast.error(err.message || 'Could not load Mindset Engine');
    } finally {
      setLoadingMindset(false);
    }
  };

  const loadEntrepreneurAndPaths = async () => {
    try {
      const [iRes, fRes] = await Promise.all([
        api.get('/cs-mentor/entrepreneur-ideas'),
        api.get('/cs-mentor/focused-paths'),
      ]);
      setIdeas(iRes.data?.data?.ideas || []);
      setPathsState(fRes.data?.data || { catalog: {}, completedLessonIds: [] });
    } catch (err) {
      toast.error(err.message || 'Could not load focused tracks');
    }
  };

  useEffect(() => {
    loadMindset(false, false);
    loadEntrepreneurAndPaths();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleHype = async () => {
    const next = !hypeMode;
    setHypeMode(next);
    await loadMindset(next, true);
  };

  const handleIncubate = async (e) => {
    e.preventDefault();
    if (!rawDump.trim()) return;
    setIncubating(true);
    try {
      const res = await api.post('/cs-mentor/entrepreneur-ideas/incubate', { rawDump });
      setIdeas(res.data?.data?.ideas || []);
      setRawDump('');
      toast.success('Mentor ranked your ideas & selected the strongest starting wedge!');
    } catch (err) {
      toast.error(err.message || 'Failed evaluating ideas');
    } finally {
      setIncubating(false);
    }
  };

  const handleToggleLesson = async (lessonId) => {
    const currentlyDone = pathsState.completedLessonIds.includes(lessonId);
    try {
      const res = await api.post('/cs-mentor/focused-paths/toggle', {
        lessonId,
        completed: !currentlyDone,
      });
      setPathsState((prev) => ({
        ...prev,
        completedLessonIds: res.data?.data?.completedLessonIds || [],
      }));
      loadMindset(hypeMode, false);
    } catch (err) {
      toast.error(err.message || 'Could not update lesson');
    }
  };

  const menace = mindset?.menace;
  const briefing = mindset?.dailyBriefing;
  const activeTrack = pathsState.catalog?.[activeTrackKey];

  return (
    <div data-testid="cs-mindset-paths-panel" className="space-y-6 animate-fadeIn">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'menace', label: 'Command Hub & Menace Mode (3.14 / 3.16)', icon: Flame },
          { id: 'entrepreneur', label: `Entrepreneurship Incubator (${ideas.length})`, icon: Lightbulb },
          { id: 'learning_paths', label: 'Investing, Cloud & AI Paths (3.15)', icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              data-testid={`mp-subtab-${t.id}`}
              onClick={() => setSubTab(t.id)}
              className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
                subTab === t.id
                  ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-500'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 3.14 & 3.16: Command Hub + Mindset & Menace Mode */}
      {subTab === 'menace' && (
        <div className="space-y-6">
          <CsCommandDashboardSection expandedDefault onNavigateTab={onNavigateTab} />

          {/* Burnout Guardrail Warning */}
          {mindset?.burnout?.burnoutFlagged && (
            <div
              data-testid="mindset-burnout-banner"
              className="p-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 text-xs space-y-1"
            >
              <div className="font-bold text-rose-500 flex items-center gap-1.5 uppercase">
                <AlertTriangle className="w-4 h-4" />
                <span>Burnout &amp; Recovery Guard Triggered</span>
              </div>
              <p className="font-sans text-slate-700 dark:text-slate-200">{mindset.burnout.advice}</p>
            </div>
          )}

          {/* Menace Score + Elon/Kobe Briefing Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Menace Score & Compounding Chart */}
            <div
              data-testid="menace-score-card"
              className="p-5 sm:p-6 rounded-2xl border border-amber-500/30 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase text-amber-500 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" />
                  <span>Menace Score &amp; Rank</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold uppercase text-[10px]">
                  {menace?.rank || 'Initiate Builder'}
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span data-testid="menace-score-value" className="text-4xl font-bold text-slate-900 dark:text-white">
                  {menace?.score ?? 0}
                </span>
                <span className="text-slate-400">/ next bar {menace?.nextRankThreshold ?? 100}</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] uppercase text-slate-400 font-bold mb-1">
                  Score Progression (Compounding Over Time)
                </div>
                <MenaceSparkline history={mindset?.scoreHistory || []} />
              </div>

              {menace?.nextChallenge && (
                <div className="p-3 rounded-xl border border-sky-500/30 bg-sky-500/5 font-sans text-[11px] text-slate-700 dark:text-slate-200">
                  <strong className="font-mono text-[10px] uppercase text-sky-500 block mb-0.5">
                    Next Harder Challenge
                  </strong>
                  {menace.nextChallenge}
                </div>
              )}

              {menace?.breakdown && (
                <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500">
                  <div>Consistency: +{menace.breakdown.consistencyPoints}</div>
                  <div>Hours Weighted: +{menace.breakdown.hoursPoints}</div>
                  <div>Verified Builds: +{menace.breakdown.verifiedBuildsPoints}</div>
                  <div>Quests Done: +{menace.breakdown.questsPoints}</div>
                  <div>Income Actions: +{menace.breakdown.incomeActionsPoints}</div>
                  <div>Wealth Ladder: +{menace.breakdown.wealthLadderPoints}</div>
                  <div>Books Applied: +{menace.breakdown.booksPoints}</div>
                  <div>Skills &amp; Paths: +{menace.breakdown.skillLevelsPoints}</div>
                </div>
              )}
            </div>

            {/* Daily Lock-In Briefing (Elon & Kobe Mindset + Hype Toggle) */}
            <div
              data-testid="mindset-briefing-card"
              className="lg:col-span-2 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-sky-500">
                    Elon First-Principles + Kobe Mamba Mindset Engine
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {briefing?.headline || 'Daily Lock-In Briefing'}
                  </h3>
                </div>

                <button
                  type="button"
                  data-testid="toggle-hype-mode-btn"
                  disabled={loadingMindset}
                  onClick={handleToggleHype}
                  className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 border transition-all ${
                    hypeMode
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-500'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{hypeMode ? 'Tough-Love Hype: ON' : 'Switch to Tough-Love Hype'}</span>
                </button>
              </div>

              {briefing?.principleApplied && (
                <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/30 font-sans text-[11px] text-amber-700 dark:text-amber-300">
                  <strong>Principle Applied Today:</strong> {briefing.principleApplied}
                </div>
              )}

              <p className="font-sans text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {briefing?.message}
              </p>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Core Conviction Philosophy
                </div>
                <ul className="space-y-1 font-sans text-[11px] text-slate-500 list-disc list-inside">
                  {(mindset?.coreBeliefs || []).map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3.15a: Entrepreneurship Incubator */}
      {subTab === 'entrepreneur' && (
        <div className="space-y-6">
          <form
            onSubmit={handleIncubate}
            className="p-5 sm:p-6 rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-emerald-500" />
                <span>Entrepreneurship Idea Incubator (Pick #1 + Zero-Capital Launch)</span>
              </h3>
              <p className="text-[11px] font-sans text-slate-500 mt-0.5">
                Dump your messy startup ideas below (one per line). I will pick the single sharpest wedge for Horizon 2 OWN, map zero-capital funding, and give 48h cheap customer validation steps.
              </p>
            </div>
            <textarea
              rows={4}
              required
              data-testid="idea-dump-textarea"
              value={rawDump}
              onChange={(e) => setRawDump(e.target.value)}
              placeholder={'1. Paystack invoice & automated receipt SaaS for Nigerian clinics\n2. Automated WhatsApp booking helper for salons\n3. Global developer resume roast tool'}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="incubate-ideas-btn"
                disabled={incubating}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wider disabled:opacity-50"
              >
                {incubating ? 'Ranking & Structuring...' : 'Pick Best Idea & Launch Plan'}
              </button>
            </div>
          </form>

          <div className="space-y-4">
            {ideas.map((idea) => (
              <div
                key={idea._id}
                data-testid={idea.isSelectedTopPick ? 'entrepreneur-top-pick' : 'entrepreneur-idea-card'}
                className={`p-5 rounded-2xl border space-y-3 text-xs ${
                  idea.isSelectedTopPick
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded font-bold uppercase text-[10px] ${
                      idea.isSelectedTopPick
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {idea.isSelectedTopPick ? 'TOP RECOMMENDED PICK TO START' : `Rank #${idea.mentorPickRank} (Park Until #1)`}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold">
                    Capital: {idea.upfrontCapitalNeeded}
                  </span>
                </div>

                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{idea.title}</h4>
                <p className="font-sans text-slate-600 dark:text-slate-300">{idea.mentorVerdict}</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-sans text-[11px]">
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 space-y-1">
                    <div className="font-mono text-[10px] font-bold uppercase text-sky-500">Zero-Capital Funding Strategy</div>
                    <p>{idea.zeroCapitalLaunchStrategy}</p>
                    <div className="font-mono text-[10px] font-bold uppercase text-emerald-500 pt-1">Cheap Validation Steps</div>
                    <ul className="list-disc list-inside text-slate-500">
                      {(idea.cheapValidationSteps || []).map((v, i) => <li key={i}>{v}</li>)}
                    </ul>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 space-y-1">
                    <div className="font-mono text-[10px] font-bold uppercase text-amber-500">First Execution Steps</div>
                    <ul className="list-disc list-inside text-slate-600 dark:text-slate-300">
                      {(idea.firstExecutionSteps || []).map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.('gatekeeper')}
                      className="mt-2 px-3 py-1 rounded-lg bg-sky-600 text-white font-mono font-bold text-[10px]"
                    >
                      Vet in Opportunity Gatekeeper (3.5) -&gt;
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3.15b: Investing (Stocks — Educational Only), Cloud & AI Paths */}
      {subTab === 'learning_paths' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'investing_stocks', label: 'Investing (Stocks — Education Only)', icon: TrendingUp },
              { id: 'cloud_zero_to_one', label: 'Cloud Zero-to-One (3.3)', icon: Cloud },
              { id: 'ai_zero_to_one', label: 'AI & Agents Zero-to-One (3.3)', icon: Cpu },
            ].map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`focused-track-btn-${p.id}`}
                  onClick={() => setActiveTrackKey(p.id)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    activeTrackKey === p.id
                      ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-500'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>

          {activeTrack && (
            <div
              data-testid="focused-track-view"
              className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{activeTrack.title}</h3>
                <p className="font-sans text-[11px] text-slate-500 mt-0.5">{activeTrack.connectionToDirection}</p>
              </div>

              <div
                data-testid="focused-track-disclaimer"
                className={`p-3.5 rounded-xl border font-sans text-[11px] flex items-start gap-2 ${
                  activeTrackKey === 'investing_stocks'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                    : 'border-sky-500/30 bg-sky-500/5 text-sky-700 dark:text-sky-300'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{activeTrack.disclaimer}</span>
              </div>

              <div className="space-y-3">
                {(activeTrack.lessons || []).map((les) => {
                  const done = pathsState.completedLessonIds.includes(les.id);
                  return (
                    <div
                      key={les.id}
                      data-testid={`focused-lesson-${les.id}`}
                      onClick={() => handleToggleLesson(les.id)}
                      className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                        done
                          ? 'border-emerald-500/40 bg-emerald-500/5'
                          : 'border-slate-200 dark:border-slate-800 hover:border-sky-400'
                      }`}
                    >
                      <button type="button" className="mt-0.5 shrink-0">
                        {done ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400" />
                        )}
                      </button>
                      <div className="space-y-1 font-sans">
                        <div className="font-bold text-sm text-slate-900 dark:text-white">{les.title}</div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{les.summary}</p>
                        <div className="text-[11px] text-sky-600 dark:text-sky-400">
                          <strong>Core Principle:</strong> {les.keyConcept} • <strong>Drill:</strong> {les.practiceTask}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
