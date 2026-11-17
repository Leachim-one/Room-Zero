import React, { useState, useEffect } from 'react';
import {
  X,
  BookOpen,
  CheckCircle2,
  XCircle,
  Sparkles,
  Code,
  Layers,
  Hammer,
  RefreshCw,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function CsTopicBreakdownDrawer({
  isOpen,
  onClose,
  topicTarget,
  onGenerateProjectFromTopic,
}) {
  const toast = useToast();
  const [customQuery, setCustomQuery] = useState('');
  const [breakdown, setBreakdown] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadBreakdown = async ({ topicId = null, topicTitle = '', levelId = null, forceRegenerate = false }) => {
    if (!topicTitle && !topicId) return;
    setLoading(true);
    try {
      const res = await api.post('/cs-mentor/breakdown', {
        topicId,
        topicTitle,
        levelId,
        forceRegenerate,
      });
      setBreakdown(res.data?.data?.breakdown || null);
    } catch (err) {
      toast.error(err.message || 'Could not generate topic breakdown');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && topicTarget?.topicTitle) {
      setCustomQuery(topicTarget.topicTitle);
      loadBreakdown({
        topicId: topicTarget.topicId || null,
        topicTitle: topicTarget.topicTitle,
        levelId: topicTarget.levelId || null,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, topicTarget?.topicId, topicTarget?.topicTitle]);

  if (!isOpen) return null;

  const handleAskCustom = (e) => {
    e.preventDefault();
    if (!customQuery.trim()) return;
    loadBreakdown({ topicId: null, topicTitle: customQuery.trim() });
  };

  return (
    <div
      data-testid="cs-topic-breakdown-drawer"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex justify-end"
    >
      <div className="w-full max-w-2xl h-full bg-white dark:bg-[#0c1220] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col text-xs animate-fadeIn">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-sky-500 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-sky-500 block">
                Section 3.7 • Deep Topic Breakdown
              </span>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {breakdown?.topicTitle || topicTarget?.topicTitle || 'Ask About Any CS / Coding Topic'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search / Ask Custom Topic Bar */}
        <form
          onSubmit={handleAskCustom}
          className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-slate-50/70 dark:bg-slate-950/50"
        >
          <input
            type="text"
            data-testid="breakdown-custom-input"
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder="Break down any topic (e.g. var vs let vs const, closures, JWT auth, webhooks...)"
            className="flex-1 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-sans"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold shrink-0 disabled:opacity-50"
          >
            {loading ? 'Explaining...' : 'Explain'}
          </button>
          {breakdown && (
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                loadBreakdown({
                  topicId: breakdown.topicId,
                  topicTitle: breakdown.topicTitle,
                  levelId: breakdown.levelId,
                  forceRegenerate: true,
                })
              }
              title="Refresh explanation"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-sky-500"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 font-sans">
          {loading && !breakdown ? (
            <div className="p-8 text-center text-slate-400 font-mono">
              Breaking down how it works, why it exists, best practices &amp; drills...
            </div>
          ) : !breakdown ? (
            <div className="p-8 text-center text-slate-400">
              Select any topic or type a concept above to break it down cleanly.
            </div>
          ) : (
            <>
              <div className="p-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-2">
                <div className="font-mono text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400">
                  How It Works
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {breakdown.howItWorks}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-mono text-[10px] font-bold uppercase text-slate-400">
                    Why It Exists
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {breakdown.whyItExists}
                  </p>
                </div>
                <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-1.5">
                  <div className="font-mono text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">
                    Still Useful Today? (Honest Reality)
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                    {breakdown.modernRelevanceToday}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>When To Use</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300">
                    {(breakdown.whenToUse || []).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/5 space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-rose-500 flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>When NOT To Use</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300">
                    {(breakdown.whenNotToUse || []).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {breakdown.exampleCode && (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-sky-400 flex items-center gap-1">
                    <Code className="w-3.5 h-3.5" />
                    <span>Runnable Example</span>
                  </div>
                  <pre className="font-mono text-[11px] overflow-x-auto leading-relaxed whitespace-pre-wrap">
                    {breakdown.exampleCode}
                  </pre>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-sky-500">
                    Best Practices
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
                    {(breakdown.bestPractices || []).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-amber-500">
                    Common Mistakes
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
                    {(breakdown.commonMistakes || []).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {breakdown.connectionsToOtherTopics?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    <span>Connects Directly To</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {breakdown.connectionsToOtherTopics.map((c, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-[11px]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {breakdown.practiceExercises?.length > 0 && (
                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-emerald-500 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    <span>Practice Drills</span>
                  </div>
                  {breakdown.practiceExercises.map((ex, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1"
                    >
                      <div className="font-bold text-slate-900 dark:text-white">{ex.title}</div>
                      <p className="text-slate-600 dark:text-slate-300">{ex.prompt}</p>
                      {ex.starterHint && (
                        <p className="text-[11px] text-sky-500">
                          <strong>Hint:</strong> {ex.starterHint}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Action */}
        {breakdown && onGenerateProjectFromTopic && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              data-testid="breakdown-to-project-btn"
              onClick={() => onGenerateProjectFromTopic(breakdown)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
            >
              <Hammer className="w-3.5 h-3.5" />
              <span>Generate Detailed Project Around This Topic</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
