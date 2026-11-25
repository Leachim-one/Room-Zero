import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  BookOpen,
  Brain,
  CheckCircle2,
  Lock,
  Sparkles,
  Award,
  AlertTriangle,
  Clock,
  Star,
  Wallet,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { useNowActions } from '../../context/NowContext';
import { formatNaira } from '../../utils/currencyFormat';
import { DEFAULT_TIMEZONE, formatLocalDateKey } from '../../utils/liveClock';

const STAGE_LABELS = {
  all: 'All Stages',
  foundation: 'Foundation',
  earn_validate: 'Earn & Validate',
  own_build: 'Own & Build',
  greats: 'Greats & Founders Pod',
  money: 'Money',
  africa_founders: 'Africa Founders',
};

export default function CsWealthLibraryMungerPanel({ onProgressUpdated }) {
  const toast = useToast();
  const { getNowMs } = useNowActions();
  const [subTab, setSubTab] = useState('ladder'); // 'ladder' | 'library' | 'munger'

  // Wealth Ladder state (3.17)
  const [ladderData, setLadderData] = useState(null);
  const [celebrateIdx, setCelebrateIdx] = useState(1);
  const [celebrateProof, setCelebrateProof] = useState('');
  const [confirmReceived, setConfirmReceived] = useState(true);
  const [celebrating, setCelebrating] = useState(false);

  // Money Log & Live FX state (Section 2C)
  const [moneyData, setMoneyData] = useState(null);
  const [moneyForm, setMoneyForm] = useState(() => ({
    type: 'income',
    originalAmount: '',
    originalCurrency: 'NGN',
    rateTier: '',
    customOverrideRate: '',
    settlementStatus: 'received',
    source: 'Client Contract',
    category: 'client_work',
    client: '',
    project: '',
    date: formatLocalDateKey(getNowMs(), DEFAULT_TIMEZONE),
  }));
  const [fxTierInput, setFxTierInput] = useState('parallel');
  const [fxCustomInput, setFxCustomInput] = useState('');
  const [fxRefreshing, setFxRefreshing] = useState(false);

  // Founder Library state (3.18)
  const [libraryData, setLibraryData] = useState(null);
  const [stageFilter, setStageFilter] = useState('all');
  const [selectedBookId, setSelectedBookId] = useState(null);
  const [capInput, setCapInput] = useState(25);
  const [readMinutes, setReadMinutes] = useState(15);
  const [bookNote, setBookNote] = useState('');
  const [quizAnswer, setQuizAnswer] = useState('');
  const [appliedProof, setAppliedProof] = useState('');

  // Mental Models & Decision Journal state (3.19)
  const [mungerData, setMungerData] = useState(null);
  const [decisionTitle, setDecisionTitle] = useState('');
  const [decisionInput, setDecisionInput] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [retroId, setRetroId] = useState(null);
  const [retroScore, setRetroScore] = useState(4);
  const [retroNote, setRetroNote] = useState('');

  const loadAll = async () => {
    try {
      const [wRes, lRes, mRes, moneyRes] = await Promise.all([
        api.get('/cs-mentor/wealth-ladder'),
        api.get('/cs-mentor/founder-library'),
        api.get('/cs-mentor/mental-models'),
        api.get('/cs-mentor/money/overview'),
      ]);
      const wd = wRes.data?.data;
      setLadderData(wd);
      if (wd?.ladder) {
        setCelebrateIdx(Math.min(10, (wd.ladder.currentRungIndex || 0) + 1));
      }
      const ld = lRes.data?.data;
      setLibraryData(ld);
      setCapInput(ld?.readingCap?.capPercent || 25);
      if (!selectedBookId && ld?.books?.length) {
        const reading = ld.books.find((b) => b.status === 'reading') || ld.books[0];
        setSelectedBookId(reading._id);
      }
      setMungerData(mRes.data?.data);
      const md = moneyRes.data?.data;
      setMoneyData(md);
      if (md?.fxPreference) {
        setFxTierInput(md.fxPreference.preferredRateTier || 'parallel');
        setFxCustomInput(md.fxPreference.customPlatformRate || '');
      }
    } catch (err) {
      toast.error(err.message || 'Failed loading Phase 7 panel');
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCelebrateRung = async (e) => {
    e.preventDefault();
    if (!celebrateProof.trim()) return;
    if (!confirmReceived) {
      toast.error('Confirm the money has actually been received (not just invoiced or promised).');
      return;
    }
    setCelebrating(true);
    try {
      const res = await api.post(`/cs-mentor/wealth-ladder/${celebrateIdx}/celebrate`, {
        celebrationProof: celebrateProof.trim(),
        confirmedActuallyReceived: confirmReceived,
      });
      setLadderData(res.data?.data);
      setCelebrateProof('');
      toast.success(res.data?.data?.celebrationMessage || 'Wealth Ladder rung unlocked!');
      if (onProgressUpdated) onProgressUpdated();
    } catch (err) {
      toast.error(err.message || 'Could not celebrate rung');
    } finally {
      setCelebrating(false);
    }
  };

  const handleCustomizeLadder = async () => {
    const res = await api.post('/cs-mentor/wealth-ladder/customize');
    setLadderData(res.data?.data);
    toast.success('Rungs calibrated cleanly in Naira (₦) to your direction & living baseline!');
  };

  const handleRefreshRates = async () => {
    setFxRefreshing(true);
    try {
      const res = await api.post('/cs-mentor/money/rates/refresh');
      setMoneyData((prev) => (prev ? { ...prev, rates: res.data?.data?.rates } : prev));
      toast.success('Live USD/NGN exchange rate refreshed.');
    } catch (err) {
      toast.error(err.message || 'Could not refresh live rate');
    } finally {
      setFxRefreshing(false);
    }
  };

  const handleSaveFxPreference = async (e) => {
    e.preventDefault();
    try {
      const res = await api.patch('/cs-mentor/money/preferences', {
        preferredRateTier: fxTierInput,
        customPlatformRate: Number(fxCustomInput || 0),
      });
      setMoneyData((prev) => (prev ? { ...prev, fxPreference: res.data?.data?.fxPreference } : prev));
      toast.success('FX conversion preference saved.');
    } catch (err) {
      toast.error(err.message || 'Failed saving FX preference');
    }
  };

  const handleAddMoneyEntry = async (e) => {
    e.preventDefault();
    if (!moneyForm.originalAmount) return;
    try {
      const res = await api.post('/cs-mentor/money/logs', {
        ...moneyForm,
        originalAmount: Number(moneyForm.originalAmount),
        customOverrideRate: moneyForm.customOverrideRate ? Number(moneyForm.customOverrideRate) : undefined,
        rateTier: moneyForm.rateTier || undefined,
      });
      setMoneyData(res.data?.data);
      setMoneyForm((p) => ({ ...p, originalAmount: '', customOverrideRate: '', client: '', project: '' }));
      toast.success('Money log saved in Naira (₦)!');
      if (onProgressUpdated) onProgressUpdated();
    } catch (err) {
      toast.error(err.message || 'Failed saving money entry');
    }
  };

  const handleDeleteMoneyEntry = async (entryId) => {
    try {
      const res = await api.delete(`/cs-mentor/money/logs/${entryId}`);
      setMoneyData(res.data?.data);
      toast.info('Money entry deleted.');
      if (onProgressUpdated) onProgressUpdated();
    } catch (err) {
      toast.error(err.message || 'Could not delete entry');
    }
  };

  const handleStartBook = async (bookId) => {
    try {
      const res = await api.post(`/cs-mentor/founder-library/${bookId}/start`);
      setLibraryData(res.data?.data);
      setSelectedBookId(bookId);
      toast.success('Book marked actively reading & synced!');
      if (onProgressUpdated) onProgressUpdated();
    } catch (err) {
      toast.error(err.message || 'Stage alignment guard blocked start');
    }
  };

  const handleLogBook = async (e) => {
    e.preventDefault();
    if (!selectedBookId) return;
    try {
      const res = await api.post(`/cs-mentor/founder-library/${selectedBookId}/log`, {
        minutesRead: Number(readMinutes || 0),
        note: bookNote,
        quizAnswer,
        appliedProof,
      });
      setLibraryData(res.data?.data);
      setBookNote('');
      setQuizAnswer('');
      setAppliedProof('');
      toast.success('Reading session, quiz, and applied chapter action synced!');
      if (onProgressUpdated) onProgressUpdated();
    } catch (err) {
      toast.error(err.message || 'Could not log reading progress');
    }
  };

  const handleSaveCap = async () => {
    const res = await api.patch('/cs-mentor/founder-library/cap', { capPercent: Number(capInput) });
    setLibraryData(res.data?.data);
    toast.success(`Reading distraction cap updated to ${capInput}%`);
  };

  const handleApplyModel = async (e) => {
    e.preventDefault();
    const model = mungerData?.weeklyHighlightModel;
    if (!model || !decisionInput.trim()) return;
    try {
      const res = await api.post(`/cs-mentor/mental-models/${model._id}/apply`, {
        decisionTitle: decisionTitle.trim() || `Applied ${model.title}`,
        userDecisionInput: decisionInput.trim(),
        expectedOutcome: expectedOutcome.trim(),
      });
      setMungerData(res.data?.data);
      setDecisionTitle('');
      setDecisionInput('');
      setExpectedOutcome('');
      toast.success('Mental model applied & recorded in Decision Journal!');
    } catch (err) {
      toast.error(err.message || 'Failed applying mental model');
    }
  };

  const handleSaveRetrospective = async (journalId) => {
    try {
      const res = await api.post(`/cs-mentor/decision-journal/${journalId}/retrospective`, {
        retrospectiveNote: retroNote.trim(),
        retrospectiveJudgmentScore: Number(retroScore),
      });
      setMungerData(res.data?.data);
      setRetroId(null);
      setRetroNote('');
      toast.success('Decision calibration score saved!');
    } catch (err) {
      toast.error(err.message || 'Could not save retrospective');
    }
  };

  const selectedBook =
    libraryData?.books?.find((b) => b._id === selectedBookId) || libraryData?.books?.[0] || null;
  const filteredBooks = (libraryData?.books || []).filter(
    (b) => stageFilter === 'all' || b.stageTag === stageFilter
  );

  return (
    <div data-testid="cs-wealth-library-panel" className="space-y-6 animate-fadeIn">
      {/* Subtabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'ladder', label: 'Wealth Ladder (3.17)', icon: TrendingUp },
          { id: 'money', label: 'Money Log & FX (₦)', icon: Wallet },
          { id: 'library', label: 'Founder Library & 25% Cap (3.18)', icon: BookOpen },
          { id: 'munger', label: 'Mental Models & Journal (3.19)', icon: Brain },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              data-testid={`wlm-subtab-${t.id}`}
              onClick={() => setSubTab(t.id)}
              className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
                subTab === t.id
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-500'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 3.17: Wealth Ladder */}
      {subTab === 'ladder' && ladderData?.ladder && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Current vs Next + What's Missing */}
            <div
              data-testid="wealth-ladder-summary"
              className="lg:col-span-2 p-5 sm:p-6 rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-emerald-500">
                    Current Position ({ladderData.ladder.customizedForPath})
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {ladderData.currentRung?.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleCustomizeLadder}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 text-[11px] font-bold"
                >
                  Sync Targets to Direction
                </button>
              </div>

              {ladderData.nextRung && (
                <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-2">
                  <div className="font-bold text-sky-600 dark:text-sky-400 uppercase text-[11px]">
                    Next Target: {ladderData.nextRung.title}
                  </div>
                  <div className="font-sans text-[11px] text-slate-600 dark:text-slate-300">
                    <strong>Exact Missing Steps to Reach It:</strong>
                    <ul className="list-disc list-inside mt-1 space-y-0.5">
                      {(ladderData.missingForNextRung || []).map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Celebrate Milestone Form */}
              <form onSubmit={handleCelebrateRung} className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="text-[10px] font-bold uppercase text-amber-500 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" />
                  <span>Unlock &amp; Celebrate Earned Rung (Feeds Menace Score, Dashboard &amp; Calendar)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <select
                    value={celebrateIdx}
                    onChange={(e) => setCelebrateIdx(Number(e.target.value))}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                  >
                    {ladderData.ladder.rungs.map((r) => (
                      <option key={r.index} value={r.index}>
                        Rung {r.index} ({r.title.split(':')[1]?.trim() || r.title})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    data-testid="celebrate-proof-input"
                    value={celebrateProof}
                    onChange={(e) => setCelebrateProof(e.target.value)}
                    placeholder="Specific proof (e.g. Shipped clinic Paystack integration for ₦75k)"
                    className="sm:col-span-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                  />
                  <button
                    type="submit"
                    data-testid="celebrate-rung-btn"
                    disabled={celebrating}
                    className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                  >
                    {celebrating ? 'Logging...' : 'Celebrate Rung'}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[11px] font-sans text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    data-testid="confirm-actually-received-checkbox"
                    checked={confirmReceived}
                    onChange={(e) => setConfirmReceived(e.target.checked)}
                  />
                  <span>
                    I confirm this money has <strong>actually been received</strong> (never invoiced or promised). Total logged received: <strong>{ladderData.receivedIncomeTotalFormatted || '₦0'}</strong>
                  </span>
                </label>
              </form>
            </div>

            {/* Celebration Feed */}
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3 text-xs">
              <div className="font-bold uppercase text-slate-500">Milestones Celebrated</div>
              {!ladderData.ladder.milestonesCelebrated?.length ? (
                <p className="font-sans text-slate-400">
                  Every earned rung logs specific proof of what you did to reach it. Clear Rung 1 cleanly next!
                </p>
              ) : (
                ladderData.ladder.milestonesCelebrated.slice(0, 5).map((mc, i) => (
                  <div
                    key={i}
                    data-testid="rung-celebration-entry"
                    className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 font-sans text-[11px] space-y-1"
                  >
                    <div className="font-mono font-bold text-emerald-500">{mc.title}</div>
                    <p className="text-slate-600 dark:text-slate-300">{mc.celebrationMessage}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* All 11 Rungs Ladder */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {ladderData.ladder.rungs.map((r) => {
              const isCurrent = r.index === ladderData.ladder.currentRungIndex;
              return (
                <div
                  key={r.index}
                  data-testid={`wealth-rung-${r.index}`}
                  className={`p-4 rounded-2xl border space-y-1.5 ${
                    r.achieved
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : isCurrent
                      ? 'border-sky-500 bg-sky-500/5'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                    <span className={r.achieved ? 'text-emerald-500' : 'text-slate-400'}>{r.horizon}</span>
                    {r.achieved && <span className="text-emerald-500 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Unlocked</span>}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">{r.title}</div>
                  <p className="font-sans text-[11px] text-slate-500">{r.customTargetForPath}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3.18: Founder Library + 25% Cap */}
      {subTab === 'library' && libraryData && (
        <div className="space-y-6">
          {/* 25% Distraction Cap Meter */}
          <div
            data-testid="reading-cap-banner"
            className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
          >
            <div className="space-y-0.5 font-sans">
              <div className="font-mono font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                <span>
                  25% Distraction Guardrail: {libraryData.readingCap.readingMin}m Read /{' '}
                  {libraryData.readingCap.maxAllowedReadingMin}m Max Allowed
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Current ratio: <strong>{libraryData.readingCap.currentRatioPct}%</strong> reading vs coding/building ({libraryData.readingCap.activePracticeMin}m build/learn). Books gated by Rung {libraryData.currentRungIndex}.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label className="text-[10px] uppercase text-slate-400">Cap %:</label>
              <input
                type="number"
                min={5}
                max={50}
                value={capInput}
                onChange={(e) => setCapInput(Number(e.target.value || 25))}
                className="w-16 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-center"
              />
              <button
                type="button"
                onClick={handleSaveCap}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-bold text-[11px]"
              >
                Update Cap
              </button>
            </div>
          </div>

          {/* Stage Filter */}
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(STAGE_LABELS).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStageFilter(k)}
                className={`px-3 py-1 rounded-xl border text-[11px] font-bold ${
                  stageFilter === k
                    ? 'border-sky-500 bg-sky-500/10 text-sky-500'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Book List */}
            <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1 text-xs">
              {filteredBooks.map((b) => {
                const locked = b.minRungRequired > libraryData.currentRungIndex;
                return (
                  <div
                    key={b._id}
                    data-testid={`library-book-${b.bookKey}`}
                    onClick={() => setSelectedBookId(b._id)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all space-y-1 ${
                      selectedBook?._id === b._id
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase">
                      <span className="text-sky-500">{STAGE_LABELS[b.stageTag] || b.stageTag}</span>
                      {locked ? (
                        <span className="text-amber-500 flex items-center gap-0.5"><Lock className="w-3 h-3" /> Rung {b.minRungRequired}+</span>
                      ) : (
                        <span className={b.status === 'reading' ? 'text-emerald-500' : 'text-slate-400'}>{b.status}</span>
                      )}
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white font-sans">{b.title}</div>
                    <div className="text-[11px] text-slate-500 font-sans">{b.authorOrHost}</div>
                  </div>
                );
              })}
            </div>

            {/* Active Book Details, Quiz & Chapter Action */}
            {selectedBook && (
              <div
                data-testid="selected-book-detail"
                className="lg:col-span-2 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-sky-500">
                      {selectedBook.mediaType.replace('_', ' ')} • Min Rung {selectedBook.minRungRequired}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">{selectedBook.title}</h4>
                    <div className="text-[11px] font-sans text-slate-500">{selectedBook.authorOrHost}</div>
                  </div>
                  <button
                    type="button"
                    data-testid="start-reading-book-btn"
                    onClick={() => handleStartBook(selectedBook._id)}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold"
                  >
                    {selectedBook.status === 'reading' ? 'Currently Reading' : 'Start This Book'}
                  </button>
                </div>

                <div className="space-y-2.5 font-sans">
                  <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20">
                    <strong className="font-mono text-[10px] uppercase text-sky-500 block">Why This Book, Why Now</strong>
                    <p className="text-slate-700 dark:text-slate-200">{selectedBook.whyThisBookWhyNow}</p>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                    <strong className="font-mono text-[10px] uppercase text-slate-400 block">Mentor Original-Word Summary</strong>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{selectedBook.summaryInMentorWords}</p>
                    {selectedBook.verifiedSourceNote && (
                      <div className="text-[10px] text-emerald-500 mt-1">{selectedBook.verifiedSourceNote}</div>
                    )}
                  </div>
                  <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5">
                    <strong className="font-mono text-[10px] uppercase text-emerald-500 block">&ldquo;Apply This Chapter&rdquo; Action</strong>
                    <p className="text-slate-700 dark:text-slate-200">{selectedBook.applyThisChapterAction}</p>
                  </div>
                </div>

                <form onSubmit={handleLogBook} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] uppercase text-slate-400 block mb-1">Reading Mins</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        data-testid="book-minutes-input"
                        value={readMinutes}
                        onChange={(e) => setReadMinutes(Number(e.target.value || 0))}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[10px] uppercase text-slate-400 block mb-1">Your Note</label>
                      <input
                        type="text"
                        data-testid="book-note-input"
                        value={bookNote}
                        onChange={(e) => setBookNote(e.target.value)}
                        placeholder="Key idea captured in your own words..."
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] uppercase text-slate-400 block mb-1">
                      Quick Mentor Quiz: {selectedBook.quizPrompt}
                    </label>
                    <input
                      type="text"
                      data-testid="book-quiz-input"
                      value={quizAnswer}
                      onChange={(e) => setQuizAnswer(e.target.value)}
                      placeholder="1–2 sentences answering cleanly"
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase text-slate-400 block mb-1">
                      Proof You Applied This Chapter (Boosts Menace Score!)
                    </label>
                    <input
                      type="text"
                      data-testid="book-apply-input"
                      value={appliedProof}
                      onChange={(e) => setAppliedProof(e.target.value)}
                      placeholder="Describe the real action you took..."
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                    />
                  </div>
                  <button
                    type="submit"
                    data-testid="log-book-progress-btn"
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                  >
                    Log Reading, Quiz &amp; Applied Action
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3.19: Munger Mental Models & Decision Journal Review */}
      {subTab === 'munger' && mungerData && (
        <div className="space-y-6">
          {mungerData.weeklyHighlightModel && (
            <form
              onSubmit={handleApplyModel}
              data-testid="weekly-mental-model-card"
              className="p-5 sm:p-6 rounded-2xl border border-sky-500/30 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-sky-500">
                    Munger Latticework Weekly Model ({mungerData.weeklyHighlightModel.weekKey})
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {mungerData.weeklyHighlightModel.title}
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded bg-sky-500/10 text-sky-500 text-[10px] font-bold uppercase">
                  {mungerData.weeklyHighlightModel.status}
                </span>
              </div>
              <p className="font-sans text-slate-700 dark:text-slate-200 leading-relaxed">
                {mungerData.weeklyHighlightModel.quickLesson}
              </p>
              <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/30 font-sans text-[11px] text-amber-700 dark:text-amber-300">
                <strong>Nigerian Builder Example:</strong> {mungerData.weeklyHighlightModel.nigeriaBuilderExample}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2">
                <input
                  type="text"
                  value={decisionTitle}
                  onChange={(e) => setDecisionTitle(e.target.value)}
                  placeholder="Decision title (optional)"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
                <input
                  type="text"
                  required
                  data-testid="mental-model-decision-input"
                  value={decisionInput}
                  onChange={(e) => setDecisionInput(e.target.value)}
                  placeholder="Apply this model to a real decision today..."
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
                <input
                  type="text"
                  value={expectedOutcome}
                  onChange={(e) => setExpectedOutcome(e.target.value)}
                  placeholder="Expected 30-day outcome..."
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
              </div>
              <button
                type="submit"
                data-testid="apply-mental-model-btn"
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold"
              >
                Apply Model &amp; Save to Decision Journal
              </button>
            </form>
          )}

          {/* Decision Journal Calibration History */}
          <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold uppercase text-slate-500">
                Full Decision Journal &amp; Retrospective Judgment Review ({mungerData.calibrationStats?.totalDecisions || 0})
              </span>
              {mungerData.calibrationStats?.averageCalibrationScore && (
                <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-bold">
                  Avg Calibration: {mungerData.calibrationStats.averageCalibrationScore}/5
                </span>
              )}
            </div>

            {mungerData.decisionJournal?.length === 0 ? (
              <p className="font-sans text-slate-400">
                Decisions from Opportunity Gatekeeper (3.5), Direction Finder (3.3), Curriculum Audit (3.4), and Mental Models appear here cleanly for later review.
              </p>
            ) : (
              <div className="space-y-3">
                {mungerData.decisionJournal.map((dj) => (
                  <div
                    key={dj._id}
                    data-testid="munger-journal-row"
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-2 font-sans"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] font-bold text-sky-500 mr-2">{dj.localDate}</span>
                        <strong className="text-slate-900 dark:text-white">{dj.decisionTitle}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRetroId(retroId === dj._id ? null : dj._id);
                          setRetroNote(dj.retrospectiveNote || '');
                          setRetroScore(dj.retrospectiveJudgmentScore || 4);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-sky-500/30 text-sky-500 font-mono text-[10px] font-bold"
                      >
                        {dj.retrospectiveJudgmentScore ? `Reviewed: ${dj.retrospectiveJudgmentScore}/5` : 'Review Outcome'}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      <strong>Reasoning:</strong> {dj.reasoning}
                    </p>
                    {dj.expectedOutcome && (
                      <p className="text-[11px] text-slate-500">
                        <strong>Expected:</strong> {dj.expectedOutcome}
                      </p>
                    )}
                    {dj.retrospectiveNote && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        <strong>Retrospective:</strong> {dj.retrospectiveNote} ({dj.retrospectiveJudgmentScore}/5)
                      </p>
                    )}

                    {retroId === dj._id && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <select
                          value={retroScore}
                          onChange={(e) => setRetroScore(Number(e.target.value))}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px]"
                        >
                          {[1, 2, 3, 4, 5].map((s) => (
                            <option key={s} value={s}>{s}/5 Judgment Score</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={retroNote}
                          onChange={(e) => setRetroNote(e.target.value)}
                          placeholder="What actually happened in reality?"
                          className="flex-1 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveRetrospective(dj._id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-mono text-[10px] font-bold"
                        >
                          Save Review
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2C: Money Log & Live FX Rates (Naira First) */}
      {subTab === 'money' && (
        <div data-testid="money-log-panel" className="space-y-6 text-xs">
          {/* Live USD/NGN Reference & Preference Bar */}
          <div className="p-4 rounded-2xl border border-sky-500/30 bg-white dark:bg-[#0c1220] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase text-sky-500">
                USD / NGN Exchange Reference {moneyData?.rates?.rateDate ? `(Date: ${moneyData.rates.rateDate})` : ''}
              </div>
              {moneyData?.rates?.available ? (
                <div className="font-sans text-slate-700 dark:text-slate-200 flex flex-wrap gap-3">
                  <span>Official: <strong>{formatNaira(moneyData.rates.officialRate)}</strong></span>
                  <span>Parallel est.: <strong>{formatNaira(moneyData.rates.parallelRate)}</strong></span>
                  <span className="text-[11px] text-slate-400">
                    ({moneyData.rates.isCachedFallback ? 'Cached fallback' : moneyData.rates.provider})
                  </span>
                </div>
              ) : (
                <div className="font-sans text-amber-500">
                  Live FX offline — enter manual rate per entry or custom platform rate below.
                </div>
              )}
            </div>

            <form onSubmit={handleSaveFxPreference} className="flex flex-wrap items-center gap-2">
              <select
                data-testid="fx-preferred-tier-select"
                value={fxTierInput}
                onChange={(e) => setFxTierInput(e.target.value)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
              >
                <option value="parallel">Use Parallel Rate</option>
                <option value="official">Use Official Rate</option>
                <option value="custom_platform">Use My Payout Platform Rate</option>
              </select>
              {fxTierInput === 'custom_platform' && (
                <input
                  type="number"
                  min="1"
                  placeholder="Platform ₦/$ rate"
                  value={fxCustomInput}
                  onChange={(e) => setFxCustomInput(e.target.value)}
                  className="w-32 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                />
              )}
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold text-[11px]"
              >
                Save Rate Rule
              </button>
              <button
                type="button"
                disabled={fxRefreshing}
                onClick={handleRefreshRates}
                className="px-3 py-2 rounded-xl border border-sky-500/30 text-sky-500 font-bold text-[11px] flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fxRefreshing ? 'animate-spin' : ''}`} />
                <span>Refresh FX</span>
              </button>
            </form>
          </div>

          {/* Monthly Cashflow & Runway KPI Strip */}
          {moneyData?.summary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#0c1220]">
                <div className="text-[10px] font-bold uppercase text-emerald-500">Received This Month</div>
                <div data-testid="money-monthly-income" className="text-lg font-bold font-mono mt-1 text-slate-900 dark:text-white">
                  {moneyData.summary.monthlyIncomeFormatted}
                </div>
                <div className="text-[10px] font-sans text-slate-400">
                  Invoiced/promised (not rung-counted): {moneyData.summary.monthlyPendingFormatted}
                </div>
              </div>
              <div className="p-4 rounded-2xl border border-rose-500/30 bg-white dark:bg-[#0c1220]">
                <div className="text-[10px] font-bold uppercase text-rose-500">Costs This Month</div>
                <div data-testid="money-monthly-costs" className="text-lg font-bold font-mono mt-1 text-slate-900 dark:text-white">
                  {moneyData.summary.monthlyCostsFormatted}
                </div>
                <div className="text-[10px] font-sans text-slate-400">Hosting, domain, APIs, data & power</div>
              </div>
              <div className="p-4 rounded-2xl border border-sky-500/30 bg-white dark:bg-[#0c1220]">
                <div className="text-[10px] font-bold uppercase text-sky-500">Monthly Net Cashflow</div>
                <div data-testid="money-monthly-net" className="text-lg font-bold font-mono mt-1 text-slate-900 dark:text-white">
                  {moneyData.summary.monthlyNetFormatted}
                </div>
                <div className="text-[10px] font-sans text-slate-400">
                  All-time received: {moneyData.summary.allTimeReceivedFormatted}
                </div>
              </div>
              <div className="p-4 rounded-2xl border border-amber-500/30 bg-white dark:bg-[#0c1220]">
                <div className="text-[10px] font-bold uppercase text-amber-500">Estimated Runway</div>
                <div data-testid="money-runway" className="text-lg font-bold font-mono mt-1 text-slate-900 dark:text-white">
                  {moneyData.summary.runwayMonths !== null ? `${moneyData.summary.runwayMonths} mo` : 'Set living cost'}
                </div>
                <div className="text-[10px] font-sans text-slate-400">
                  Monthly baseline burn: {formatNaira(moneyData.summary.monthlyBurnNaira || 0)}
                </div>
              </div>
            </div>
          )}

          {/* Form + History */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddMoneyEntry}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3"
            >
              <div className="font-bold uppercase text-emerald-500">Log Income or Cost (₦ / FX)</div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  data-testid="money-type-select"
                  value={moneyForm.type}
                  onChange={(e) =>
                    setMoneyForm((p) => ({
                      ...p,
                      type: e.target.value,
                      category: e.target.value === 'cost' ? 'hosting' : 'client_work',
                      source: e.target.value === 'cost' ? 'Hosting / Data' : 'Client Contract',
                    }))
                  }
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                >
                  <option value="income">Income (+)</option>
                  <option value="cost">Cost (-)</option>
                </select>
                <select
                  data-testid="money-currency-select"
                  value={moneyForm.originalCurrency}
                  onChange={(e) => setMoneyForm((p) => ({ ...p, originalCurrency: e.target.value }))}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                >
                  <option value="NGN">NGN (₦)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  data-testid="money-amount-input"
                  value={moneyForm.originalAmount}
                  onChange={(e) => setMoneyForm((p) => ({ ...p, originalAmount: e.target.value }))}
                  placeholder={`Amount (${moneyForm.originalCurrency})`}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
                <input
                  type="date"
                  value={moneyForm.date}
                  onChange={(e) => setMoneyForm((p) => ({ ...p, date: e.target.value }))}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>

              {moneyForm.originalCurrency !== 'NGN' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    data-testid="money-override-rate-input"
                    value={moneyForm.customOverrideRate}
                    onChange={(e) => setMoneyForm((p) => ({ ...p, customOverrideRate: e.target.value }))}
                    placeholder="Override ₦/unit rate (opt)"
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                  <select
                    value={moneyForm.rateTier}
                    onChange={(e) => setMoneyForm((p) => ({ ...p, rateTier: e.target.value }))}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                  >
                    <option value="">Default FX Tier</option>
                    <option value="parallel">Parallel</option>
                    <option value="official">Official</option>
                    <option value="custom_platform">Platform</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={moneyForm.category}
                  onChange={(e) => setMoneyForm((p) => ({ ...p, category: e.target.value }))}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                >
                  {moneyForm.type === 'income' ? (
                    <>
                      <option value="client_work">Client Work</option>
                      <option value="freelance">Freelance</option>
                      <option value="remote_contract">Remote Contract</option>
                      <option value="product_saas">Owned SaaS / Product</option>
                      <option value="other">Other Income</option>
                    </>
                  ) : (
                    <>
                      <option value="hosting">Hosting</option>
                      <option value="domain">Domain</option>
                      <option value="ai_api">AI / API Credits</option>
                      <option value="data_internet">Data / Internet</option>
                      <option value="power_generator">Power / Generator</option>
                      <option value="tools">Software Tools</option>
                      <option value="other">Other Cost</option>
                    </>
                  )}
                </select>

                {moneyForm.type === 'income' && (
                  <select
                    data-testid="money-settlement-select"
                    value={moneyForm.settlementStatus}
                    onChange={(e) => setMoneyForm((p) => ({ ...p, settlementStatus: e.target.value }))}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                  >
                    <option value="received">Actually Received</option>
                    <option value="invoiced">Invoiced Only (Pending)</option>
                    <option value="promised">Promised Only</option>
                  </select>
                )}
              </div>

              <input
                type="text"
                required
                data-testid="money-source-input"
                value={moneyForm.source}
                onChange={(e) => setMoneyForm((p) => ({ ...p, source: e.target.value }))}
                placeholder="Source (e.g. Paystack client integration)"
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={moneyForm.client}
                  onChange={(e) => setMoneyForm((p) => ({ ...p, client: e.target.value }))}
                  placeholder="Client (optional)"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
                <input
                  type="text"
                  value={moneyForm.project}
                  onChange={(e) => setMoneyForm((p) => ({ ...p, project: e.target.value }))}
                  placeholder="Project (optional)"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
              </div>

              <button
                type="submit"
                data-testid="save-money-entry-btn"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase"
              >
                Save Money Entry (₦)
              </button>
            </form>

            {/* Logged Entries List */}
            <div className="lg:col-span-2 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] space-y-3">
              <div className="font-bold uppercase text-slate-500">
                Money Ledger ({moneyData?.entries?.length || 0} entries)
              </div>
              {!moneyData?.entries?.length ? (
                <p className="font-sans text-slate-400">
                  No entries yet. Log client income (NGN or USD/EUR/GBP) or operating costs (data, power, hosting, AI APIs) to track net monthly cashflow &amp; runway.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {moneyData.entries.map((entry) => (
                    <div
                      key={entry._id}
                      data-testid="money-log-entry-row"
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 font-sans">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[9px] font-bold uppercase ${
                              entry.type === 'income'
                                ? entry.settlementStatus === 'received'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-amber-500/15 text-amber-500'
                                : 'bg-rose-500/15 text-rose-500'
                            }`}
                          >
                            {entry.type === 'cost' ? 'COST' : entry.settlementStatus.toUpperCase()}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">{entry.source}</span>
                          <span className="font-mono text-[10px] text-slate-400">{entry.date}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {entry.client ? `Client: ${entry.client} · ` : ''}
                          {entry.project ? `Project: ${entry.project} · ` : ''}
                          Rate date: {entry.rateDate} ({entry.rateTier})
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`font-mono font-bold ${
                            entry.type === 'cost' ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {entry.type === 'cost' ? '-' : '+'}
                          {entry.displayAmount}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteMoneyEntry(entry._id)}
                          className="text-slate-400 hover:text-rose-500"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
