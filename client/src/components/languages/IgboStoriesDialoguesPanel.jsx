import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, CheckCircle2, XCircle, ChevronDown } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import IgboSpeakButton from './IgboSpeakButton';

export default function IgboStoriesDialoguesPanel({ level = 4, maxUnlockedLevel = 1, onCompleted }) {
  const toast = useToast();
  const [selectedPassageLevel, setSelectedPassageLevel] = useState(Number(level) >= 5 ? 5 : 4);
  const [items, setItems] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showEnglish, setShowEnglish] = useState(false);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const startedAtRef = useRef(Date.now());

  useEffect(() => {
    if (Number(level) >= 4) {
      setSelectedPassageLevel(Number(level) >= 5 ? 5 : 4);
    }
  }, [level]);

  const targetLevel = selectedPassageLevel;
  const targetType = targetLevel === 5 ? 'story' : 'dialogue';
  const isPreviewMode = Number(maxUnlockedLevel || 1) < targetLevel;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setResult(null);
    setAnswers({});
    setSelectedIdx(0);
    setShowEnglish(false);
    startedAtRef.current = Date.now();

    api
      .get(`/languages/igbo/items?level=${targetLevel}&type=${targetType}&limit=20`)
      .then((res) => {
        if (active) setItems(res.data?.data?.items || []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [targetLevel, targetType]);

  const activeItem = items[selectedIdx] || items[0] || null;
  const fullPassageText = activeItem?.dialogueTurns?.length
    ? activeItem.dialogueTurns.map((t) => t.igbo).join(' ')
    : activeItem?.exampleIgbo || activeItem?.igbo || '';

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (!activeItem) return;
    setSubmitting(true);
    try {
      const durationSec = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
      const res = await api.post(`/languages/igbo/stories/${activeItem._id}/submit`, {
        answers,
        durationSec,
      });
      const data = res.data?.data;
      setResult(data);
      toast.success(
        data?.passed
          ? `Passed with ${data.accuracyPct}%!`
          : `Scored ${data?.accuracyPct}% — review the explanations and retry!`
      );
      onCompleted?.();
    } catch (err) {
      toast.error(err.message || 'Could not grade comprehension quiz.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="igbo-stories-panel"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h3 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--accent)]" />
            <span>
              {targetLevel === 5 ? 'Level 5 · Graded Igbo Stories' : 'Level 4 · Short Igbo Dialogues'}
            </span>
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Listen to each line or the whole passage, toggle the English gloss when needed, then answer comprehension questions to advance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs">
            {[
              { lvl: 4, label: 'L4 · Dialogues' },
              { lvl: 5, label: 'L5 · Stories' },
            ].map((opt) => (
              <button
                key={opt.lvl}
                type="button"
                onClick={() => setSelectedPassageLevel(opt.lvl)}
                className={`min-h-[36px] px-3 py-1 rounded-lg font-semibold transition-colors ${
                  selectedPassageLevel === opt.lvl
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {items.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {items.map((it, idx) => (
                <button
                  key={it._id}
                  type="button"
                  onClick={() => {
                    setSelectedIdx(idx);
                    setAnswers({});
                    setResult(null);
                    setShowEnglish(false);
                    startedAtRef.current = Date.now();
                  }}
                  className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold border ${
                    idx === selectedIdx
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                      : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  #{idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {isPreviewMode && (
        <div className="px-3.5 py-2 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)] text-xs font-medium">
          Preview Mode — complete previous levels on the Mastery Ladder above to officially unlock Level {targetLevel}.
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-sm text-[var(--text-secondary)]">Loading passage...</div>
      ) : !activeItem ? (
        <div className="py-8 text-center text-sm text-[var(--text-secondary)]">
          No L{targetLevel} {targetType} items loaded yet.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {activeItem.igbo}
                </h4>
                <p className="text-xs text-[var(--text-muted)]">{activeItem.notes}</p>
              </div>
              <IgboSpeakButton text={fullPassageText} label="Play Full Passage" />
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
              {(activeItem.dialogueTurns || []).map((turn, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                      {turn.speaker}
                    </span>
                    <p className="font-display text-base font-semibold text-[var(--text-primary)]">
                      {turn.igbo}
                    </p>
                    {showEnglish && (
                      <p className="text-xs text-[var(--text-secondary)] italic">{turn.english}</p>
                    )}
                  </div>
                  <IgboSpeakButton text={turn.igbo} compact />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowEnglish((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              <ChevronDown className={`w-4 h-4 transition-transform ${showEnglish ? 'rotate-180' : ''}`} />
              <span>{showEnglish ? 'Hide English Translation' : 'Reveal English Translation'}</span>
            </button>
          </div>

          {activeItem.comprehensionQuestions?.length > 0 && (
            <form onSubmit={handleSubmitQuiz} className="space-y-3">
              <h4 className="text-sm font-bold text-[var(--text-primary)]">
                Comprehension Check ({activeItem.comprehensionQuestions.length} questions)
              </h4>
              {activeItem.comprehensionQuestions.map((q, qIdx) => {
                const graded = result?.gradedQuestions?.find((g) => g.id === q.id);
                return (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2"
                  >
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        const chosen = Number(answers[q.id]) === oIdx;
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                            className={`min-h-[42px] px-3 py-2 rounded-lg border text-left text-xs font-medium transition-colors ${
                              chosen
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {graded && (
                      <div
                        className={`p-2.5 rounded-lg text-xs flex items-start gap-1.5 ${
                          graded.isCorrect
                            ? 'bg-[var(--success-soft)] text-[var(--success)]'
                            : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        }`}
                      >
                        {graded.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span className="text-[var(--text-primary)]">{graded.explanation}</span>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex justify-end">
                <button
                  type="submit"
                  data-testid="ig-story-submit-btn"
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold"
                >
                  {submitting ? 'Checking...' : 'Check Comprehension'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
