import React, { useState, useEffect } from 'react';
import {
  Clock,
  BookOpen,
  Code,
  Search,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { useNowActions } from '../../context/NowContext';
import { DEFAULT_TIMEZONE, formatLocalDateKey } from '../../utils/liveClock';

export default function CsProgressLedgerPanel({ levelsOverview = [] }) {
  const toast = useToast();
  const { getNowMs } = useNowActions();
  const [selectedDate, setSelectedDate] = useState(() =>
    formatLocalDateKey(getNowMs(), DEFAULT_TIMEZONE)
  );
  const [dayLedger, setDayLedger] = useState(null);
  const [summaries, setSummaries] = useState([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [wrapForm, setWrapForm] = useState({
    type: 'learning',
    durationMin: 60,
    status: 'completed',
    abandonReason: '',
    topicName: '',
    projectName: '',
    milestone: '',
    whatLearned: '',
    confidence: 4,
    blockers: '',
  });

  const topicChoices = levelsOverview.flatMap((lvl) =>
    (lvl.topics || []).map((t) => ({ id: t.id, name: t.text, levelId: lvl.levelId }))
  );
  const projectChoices = levelsOverview.flatMap((lvl) =>
    (lvl.projects || []).map((p) => ({ id: p.id, name: p.name, levelId: lvl.levelId }))
  );

  const loadLedgerAndSummaries = async (targetDate = selectedDate) => {
    setLoading(true);
    try {
      const [dayRes, sumRes] = await Promise.all([
        api.get(`/cs-mentor/ledger/day/${targetDate}`),
        api.get('/cs-mentor/ledger/summaries'),
      ]);
      setDayLedger(dayRes.data?.data?.ledger || null);
      setSummaries(sumRes.data?.data?.summaries || []);
    } catch (err) {
      toast.error(err.message || 'Failed loading progress ledger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLedgerAndSummaries(selectedDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  const handleLogSession = async (skipNotes = false) => {
    setSaving(true);
    try {
      const durationSec = Math.max(0, Math.round(Number(wrapForm.durationMin || 0) * 60));
      const matchedTopic = topicChoices.find((t) => t.name === wrapForm.topicName);
      const matchedProject = projectChoices.find((p) => p.name === wrapForm.projectName);

      await api.post('/cs-mentor/ledger/sessions', {
        localDate: selectedDate,
        type: wrapForm.type,
        durationSec,
        status: wrapForm.status,
        abandonReason: wrapForm.status === 'abandoned' ? wrapForm.abandonReason || 'interrupted' : null,
        topicId: matchedTopic?.id || null,
        topicName: wrapForm.topicName,
        levelId: matchedTopic?.levelId || matchedProject?.levelId || null,
        projectId: matchedProject?.id || null,
        projectName: wrapForm.projectName,
        milestone: wrapForm.milestone,
        whatLearned: skipNotes ? '' : wrapForm.whatLearned,
        confidence: wrapForm.confidence,
        blockers: wrapForm.blockers,
        wrapUpSkipped: skipNotes || !wrapForm.whatLearned.trim(),
      });

      toast.success(
        skipNotes
          ? 'Session logged with Mentor fallback summary.'
          : 'Session & takeaway saved to Progress Ledger & Calendar!'
      );
      setWrapForm((p) => ({ ...p, whatLearned: '', milestone: '', blockers: '' }));
      await loadLedgerAndSummaries(selectedDate);
    } catch (err) {
      toast.error(err.message || 'Failed saving session');
    } finally {
      setSaving(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    try {
      const res = await api.get(`/cs-mentor/ledger/search?q=${encodeURIComponent(searchQ)}`);
      setSearchResults(res.data?.data || null);
    } catch (err) {
      toast.error(err.message || 'Search failed');
    }
  };

  const handleRequestVerdict = async () => {
    setSaving(true);
    try {
      await api.post(`/cs-mentor/ledger/day/${selectedDate}/verdict`);
      await loadLedgerAndSummaries(selectedDate);
      toast.success('Mentor verdict updated for day.');
    } catch (err) {
      toast.error(err.message || 'Could not generate day verdict');
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePeriodSummary = async (periodType) => {
    setSaving(true);
    try {
      await api.post('/cs-mentor/ledger/summaries', { periodType, targetDate: selectedDate });
      await loadLedgerAndSummaries(selectedDate);
      toast.success(`${periodType === 'monthly' ? 'Monthly' : 'Weekly'} summary generated!`);
    } catch (err) {
      toast.error(err.message || 'Summary generation failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="cs-progress-ledger-panel" className="space-y-6 animate-fadeIn">
      {/* Top Search ("When did I learn X?") & Date Picker */}
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <form onSubmit={handleSearch} className="flex-1 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              data-testid="ledger-search-input"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="When did I learn X? Search topics, projects, or notes..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-sans focus:outline-none focus:border-sky-500"
            />
          </div>
          <button
            type="submit"
            data-testid="ledger-search-btn"
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
          >
            Search
          </button>
          {searchResults && (
            <button
              type="button"
              onClick={() => {
                setSearchQ('');
                setSearchResults(null);
              }}
              className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500"
            >
              Clear
            </button>
          )}
        </form>

        <div className="flex items-center gap-2 text-xs">
          <Calendar className="w-4 h-4 text-sky-500" />
          <input
            type="date"
            data-testid="ledger-date-picker"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
          />
        </div>
      </div>

      {/* Search Results Card */}
      {searchResults && (
        <div
          data-testid="ledger-search-results"
          className="p-5 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-3"
        >
          <div className="flex items-center justify-between text-xs font-bold text-sky-600 dark:text-sky-400">
            <span>
              Matches for &ldquo;{searchResults.query}&rdquo; ({searchResults.matchingDates?.length || 0} day(s))
            </span>
          </div>
          {searchResults.matchingDates?.length === 0 ? (
            <p className="text-xs font-sans text-slate-500">
              No matching logged study/build entries found yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {(searchResults.sessions || []).map((s) => (
                <button
                  key={s._id}
                  type="button"
                  onClick={() => setSelectedDate(s.localDate)}
                  className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="font-sans space-y-0.5">
                    <div className="font-mono font-bold text-slate-900 dark:text-white">
                      {s.localDate} · {s.type.toUpperCase()} · {s.topicName || s.projectName || 'CS Session'}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {s.whatLearned || s.mentorSummary}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-sky-500 shrink-0">
                    {Math.round((s.durationSec || 0) / 60)}m
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Grid: Session Wrap-Up Logger + Day Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Session Logger / Wrap-Up */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-500" />
            <span>Log Study / Build Session</span>
          </h3>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Type</label>
              <select
                data-testid="ledger-session-type"
                value={wrapForm.type}
                onChange={(e) => setWrapForm((p) => ({ ...p, type: e.target.value }))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              >
                <option value="learning">Learning</option>
                <option value="building">Building</option>
                <option value="reading">Reading</option>
                <option value="review">Review</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Minutes</label>
              <input
                type="number"
                min="1"
                max="720"
                data-testid="ledger-session-minutes"
                value={wrapForm.durationMin}
                onChange={(e) =>
                  setWrapForm((p) => ({ ...p, durationMin: Number(e.target.value) }))
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Status</label>
              <select
                value={wrapForm.status}
                onChange={(e) => setWrapForm((p) => ({ ...p, status: e.target.value }))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              >
                <option value="completed">Completed</option>
                <option value="abandoned">Left Early</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">
                Confidence ({wrapForm.confidence}/5)
              </label>
              <input
                type="range"
                min="1"
                max="5"
                value={wrapForm.confidence}
                onChange={(e) =>
                  setWrapForm((p) => ({ ...p, confidence: Number(e.target.value) }))
                }
                className="w-full accent-sky-500 mt-2"
              />
            </div>
          </div>

          {wrapForm.status === 'abandoned' && (
            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">
                Why did you stop early?
              </label>
              <select
                value={wrapForm.abandonReason}
                onChange={(e) => setWrapForm((p) => ({ ...p, abandonReason: e.target.value }))}
                className="w-full p-2 rounded-xl border border-amber-500/40 bg-amber-500/5"
              >
                <option value="distracted">Distracted</option>
                <option value="tired">Tired</option>
                <option value="interrupted">Interrupted / Power / Emergency</option>
                <option value="stuck">Stuck / Confused</option>
                <option value="bored">Bored</option>
                <option value="finished_early">Finished Early</option>
              </select>
            </div>
          )}

          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">
              Topic (or type custom)
            </label>
            <input
              list="cs-topic-options"
              data-testid="ledger-topic-input"
              value={wrapForm.topicName}
              onChange={(e) => setWrapForm((p) => ({ ...p, topicName: e.target.value }))}
              placeholder="e.g. Closures & Scope, JWT Auth..."
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
            />
            <datalist id="cs-topic-options">
              {topicChoices.slice(0, 120).map((t) => (
                <option key={t.id} value={t.name} />
              ))}
            </datalist>
          </div>

          {wrapForm.type === 'building' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">Project</label>
                <input
                  list="cs-project-options"
                  value={wrapForm.projectName}
                  onChange={(e) => setWrapForm((p) => ({ ...p, projectName: e.target.value }))}
                  placeholder="Project built"
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
                <datalist id="cs-project-options">
                  {projectChoices.slice(0, 60).map((p) => (
                    <option key={p.id} value={p.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">Milestone</label>
                <input
                  type="text"
                  value={wrapForm.milestone}
                  onChange={(e) => setWrapForm((p) => ({ ...p, milestone: e.target.value }))}
                  placeholder="Milestone hit"
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-[10px] uppercase text-slate-400 block mb-1">
              What did you learn or do? (1-3 lines)
            </label>
            <textarea
              rows={2}
              data-testid="ledger-what-learned-input"
              value={wrapForm.whatLearned}
              onChange={(e) => setWrapForm((p) => ({ ...p, whatLearned: e.target.value }))}
              placeholder="Write 1-3 lines, or click Skip Wrap-Up for Mentor summary..."
              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="save-session-wrapup-btn"
              disabled={saving}
              onClick={() => handleLogSession(false)}
              className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wider"
            >
              Save Wrap-Up
            </button>
            <button
              type="button"
              data-testid="skip-session-wrapup-btn"
              disabled={saving}
              onClick={() => handleLogSession(true)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold"
              title="Skip writing note and let Mentor log summary"
            >
              Skip
            </button>
          </div>
        </div>

        {/* Selected Day Ledger */}
        <div className="lg:col-span-2 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Progress Ledger — {selectedDate}
              </h3>
              <p className="text-[11px] font-sans text-slate-500">
                Includes live sessions, legacy migrated curriculum history, proof of work &amp; Mentor verdict.
              </p>
            </div>

            <button
              type="button"
              data-testid="generate-day-verdict-btn"
              disabled={saving}
              onClick={handleRequestVerdict}
              className="px-3 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-600 dark:text-sky-400 text-[11px] font-bold flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Mentor Verdict</span>
            </button>
          </div>

          {loading || !dayLedger ? (
            <p className="text-xs text-slate-400">Loading day ledger...</p>
          ) : (
            <div className="space-y-4">
              {/* Hours Learned vs Hours Built vs Hours Read */}
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-sky-500/20 bg-sky-500/5">
                  <span className="text-[10px] uppercase text-slate-400 block">Hours Learned</span>
                  <span className="text-base font-bold text-sky-500">{dayLedger.hoursLearned}h</span>
                </div>
                <div className="p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
                  <span className="text-[10px] uppercase text-slate-400 block">Hours Built</span>
                  <span className="text-base font-bold text-emerald-500">{dayLedger.hoursBuilt}h</span>
                </div>
                <div className="p-3 rounded-xl border border-violet-500/20 bg-violet-500/5">
                  <span className="text-[10px] uppercase text-slate-400 block">Sessions</span>
                  <span className="text-base font-bold text-violet-500">
                    {dayLedger.sessions?.length || 0}
                  </span>
                </div>
              </div>

              {/* Mentor Day Verdict */}
              {dayLedger.mentorDayVerdict?.summary && (
                <div
                  data-testid="ledger-day-verdict"
                  className="p-3.5 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-1 text-xs font-sans"
                >
                  <div className="font-mono text-[10px] uppercase font-bold text-sky-500">
                    Mentor Day Verdict ({dayLedger.mentorDayVerdict.verdict})
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">
                    {dayLedger.mentorDayVerdict.summary}
                  </p>
                  {dayLedger.mentorDayVerdict.nextStep && (
                    <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      Next Step: {dayLedger.mentorDayVerdict.nextStep}
                    </p>
                  )}
                </div>
              )}

              {/* Sessions & Topics List */}
              {dayLedger.sessions?.length === 0 && dayLedger.topicsStudied?.length === 0 ? (
                <p className="text-xs font-sans text-slate-400 py-2">
                  No CS sessions recorded for {selectedDate}. Log a session on the left or check another calendar date.
                </p>
              ) : (
                <div className="space-y-2">
                  {dayLedger.sessions?.map((s) => (
                    <div
                      key={s.id}
                      data-testid="ledger-session-item"
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              s.type === 'building'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : s.type === 'reading'
                                ? 'bg-violet-500/15 text-violet-500'
                                : 'bg-sky-500/15 text-sky-500'
                            }`}
                          >
                            {s.type}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {s.projectName || s.topicName || 'Focused Block'}
                          </span>
                          {s.status === 'abandoned' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold flex items-center gap-1">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Left early ({s.abandonReason || 'noted'})
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {Math.round((s.durationSec || 0) / 60)}m
                        </span>
                      </div>
                      <p className="text-[11px] font-sans text-slate-600 dark:text-slate-300">
                        {s.whatLearned || s.mentorSummary}
                      </p>
                    </div>
                  ))}

                  {dayLedger.sessions?.length === 0 &&
                    dayLedger.topicsStudied?.map((t, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 text-xs font-sans flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>
                          <strong>{t.topicName}</strong>
                          {t.userNote || t.mentorSummary ? ` — ${t.userNote || t.mentorSummary}` : ''}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Weekly & Monthly Summaries */}
      <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Weekly &amp; Monthly Mentor Summaries
            </h3>
            <p className="text-[11px] font-sans text-slate-500">
              Synthesizes hours learned vs built, shipped work, patterns, wins, and gaps.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              data-testid="generate-weekly-summary-btn"
              disabled={saving}
              onClick={() => handleGeneratePeriodSummary('weekly')}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold"
            >
              Generate Weekly Summary
            </button>
            <button
              type="button"
              data-testid="generate-monthly-summary-btn"
              disabled={saving}
              onClick={() => handleGeneratePeriodSummary('monthly')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-500 font-bold"
            >
              Monthly Summary
            </button>
          </div>
        </div>

        {summaries.length === 0 ? (
          <p className="text-xs font-sans text-slate-400">
            Click Generate Weekly Summary to create your first automated synthesis.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {summaries.slice(0, 4).map((sum) => (
              <div
                key={sum._id}
                data-testid={`periodic-summary-${sum.periodType}`}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-500 text-[10px] font-bold uppercase">
                    {sum.periodType} · {sum.periodKey}
                  </span>
                  <span className="text-[10px] text-slate-400">
                {sum.metrics?.hoursLearned || 0}h learn / {sum.metrics?.hoursBuilt || 0}h build
              </span>
            </div>
            {sum.moneyMetrics && (
              <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                Income: ₦{Math.round(sum.moneyMetrics.incomeNaira || 0).toLocaleString('en-US')} • Costs: ₦{Math.round(sum.moneyMetrics.costsNaira || 0).toLocaleString('en-US')} • Net: ₦{Math.round(sum.moneyMetrics.netNaira || 0).toLocaleString('en-US')}
              </div>
            )}
            <p className="font-sans text-slate-700 dark:text-slate-200 leading-relaxed">
              {sum.narrativeSummary}
            </p>
                {sum.nextFocus && (
                  <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 font-sans">
                    Next Focus: {sum.nextFocus}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
