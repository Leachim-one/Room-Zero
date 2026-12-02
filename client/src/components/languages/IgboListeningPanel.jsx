import React, { useState, useEffect, useRef } from 'react';
import { Headphones, Eye, HelpCircle, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import IgboSpeakButton from './IgboSpeakButton';
import { speak } from '../../services/igboSpeechService';

const IGBO_DIACRITICS = ['ị', 'ọ', 'ụ', 'ṅ', 'á', 'à', 'é', 'è', 'í', 'ì', 'ó', 'ò', 'ú', 'ù'];

export default function IgboListeningPanel({ level = 1, onCompleted }) {
  const toast = useToast();
  const [prompt, setPrompt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [typedText, setTypedText] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [showEnglishHint, setShowEnglishHint] = useState(false);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [seenIds, setSeenIds] = useState([]);
  const inputRef = useRef(null);
  const startedAtRef = useRef(Date.now());

  const loadPrompt = async (lvl = level) => {
    setLoading(true);
    setResult(null);
    setTypedText('');
    setUsedHint(false);
    setShowEnglishHint(false);
    try {
      const exclude = seenIds.slice(-8).join(',');
      const res = await api.get(`/languages/igbo/listening/prompt?level=${lvl}&exclude=${encodeURIComponent(exclude)}`);
      const next = res.data?.data || null;
      setPrompt(next);
      if (next?.itemId) {
        setSeenIds((prev) => [...prev.slice(-15), next.itemId]);
      }
      startedAtRef.current = Date.now();
    } catch (err) {
      toast.error(err.message || 'Could not load listening prompt.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPrompt(level);
  }, [level]);

  const insertDiacritic = (char) => {
    const el = inputRef.current;
    if (!el) {
      setTypedText((prev) => `${prev}${char}`);
      return;
    }
    const start = el.selectionStart ?? typedText.length;
    const end = el.selectionEnd ?? typedText.length;
    const next = `${typedText.slice(0, start)}${char}${typedText.slice(end)}`;
    setTypedText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + char.length, start + char.length);
    });
  };

  const handleSubmit = async (revealedAnswer = false) => {
    if (!prompt || submitting) return;
    setSubmitting(true);
    try {
      const durationSec = Math.max(3, Math.round((Date.now() - startedAtRef.current) / 1000));
      const res = await api.post('/languages/igbo/listening/check', {
        itemId: prompt.itemId,
        expectedIgbo: prompt.igbo,
        english: prompt.english,
        submittedText: typedText,
        usedHint,
        revealedAnswer,
        level,
        durationSec,
      });
      setResult(res.data?.data || null);
      onCompleted?.();
    } catch (err) {
      toast.error(err.message || 'Failed to check answer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="igbo-listening-panel"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h3 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[var(--accent)]" />
            <span>Igbo Listening Dictation · Level {level}</span>
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Listen to the Igbo audio, type what you heard (missing tones are accepted with helpful notes), then check or reveal meaning.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadPrompt(level)}
          disabled={loading}
          className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>New Audio</span>
        </button>
      </div>

      {loading || !prompt ? (
        <div className="py-8 text-center text-sm text-[var(--text-secondary)]">
          Loading Igbo listening exercise...
        </div>
      ) : (
        <div className="max-w-xl mx-auto space-y-4">
          <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-xs font-mono text-[var(--text-muted)] uppercase">
                L{prompt.level} · {prompt.type} ({prompt.wordCount} word{prompt.wordCount === 1 ? '' : 's'})
              </span>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Play or slow down (0.75x) and type what you hear.
              </p>
            </div>
            <IgboSpeakButton text={prompt.igbo} itemId={prompt.itemId} label="Play Phrase" />
          </div>

          {/* English meaning hint toggle (before or after answer) */}
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] overflow-hidden">
            <button
              type="button"
              data-testid="ig-listening-hint-toggle"
              onClick={() => {
                if (!result && !showEnglishHint) {
                  setUsedHint(true);
                }
                setShowEnglishHint((v) => !v);
              }}
              className="w-full min-h-[44px] px-4 py-2 flex items-center justify-between text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[var(--accent)]" />
                {result
                  ? 'English Meaning (Reveal)'
                  : showEnglishHint
                  ? 'Hide English Hint'
                  : 'Need a hint? Reveal English meaning (counts as hint)'}
              </span>
              <span className="text-[var(--accent)] font-semibold">
                {showEnglishHint ? 'Hide' : 'Show'}
              </span>
            </button>
            {showEnglishHint && (
              <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] text-sm text-[var(--text-primary)]">
                &ldquo;{prompt.english}&rdquo;
                {usedHint && !result && (
                  <span className="ml-2 text-xs text-[var(--warning)] font-medium">(Hint active)</span>
                )}
              </div>
            )}
          </div>

          <input
            ref={inputRef}
            type="text"
            data-testid="ig-listening-input"
            value={typedText}
            disabled={Boolean(result)}
            onChange={(e) => setTypedText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !result) handleSubmit(false);
            }}
            placeholder="Type the Igbo word or sentence you heard..."
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] font-mono text-base focus:border-[var(--accent)] outline-none"
          />

          <div className="grid grid-cols-7 gap-1.5 max-w-sm mx-auto">
            {IGBO_DIACRITICS.map((ch) => (
              <button
                key={ch}
                type="button"
                disabled={Boolean(result)}
                onClick={() => insertDiacritic(ch)}
                className="min-h-[40px] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-semibold text-sm"
              >
                {ch}
              </button>
            ))}
          </div>

          {!result && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                data-testid="ig-listening-show-answer"
                disabled={submitting}
                onClick={() => handleSubmit(true)}
                className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5"
              >
                <Eye className="w-4 h-4" />
                <span>Show Answer</span>
              </button>

              <button
                type="button"
                data-testid="ig-listening-check-btn"
                disabled={submitting || !typedText.trim()}
                onClick={() => handleSubmit(false)}
                className="min-h-[44px] px-5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-sm font-semibold"
              >
                {submitting ? 'Checking...' : 'Check What I Heard'}
              </button>
            </div>
          )}

          {result && (
            <div
              data-testid="ig-listening-result"
              className={`p-4 rounded-[12px] border space-y-3 text-xs sm:text-sm ${
                result.isCorrect
                  ? 'border-[var(--success-border)] bg-[var(--success-soft)]'
                  : 'border-[var(--danger-border)] bg-[var(--danger-soft)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  {result.isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[var(--danger)]" />
                  )}
                  {result.exactDiacritics
                    ? 'Exact Match'
                    : result.tonesOrDotsMissing
                    ? 'Correct Words (Notice Diacritics/Tones)'
                    : result.revealedAnswer
                    ? 'Answer Shown'
                    : 'Keep Practicing'}
                </span>
                <span className="font-mono text-xs text-[var(--text-secondary)]">
                  Score: {result.score}%
                </span>
              </div>

              <p className="text-[var(--text-primary)]">{result.feedback}</p>

              <div className="p-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-lg font-bold text-[var(--text-primary)]">
                      {result.expectedIgbo}
                    </div>
                    <div className="text-xs font-medium text-[var(--success)]">
                      Meaning: &ldquo;{result.english}&rdquo;
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => speak(result.expectedIgbo, 'ig', { speed: 1.0 })}
                      className="min-h-[38px] px-3 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--accent)]"
                    >
                      Replay
                    </button>
                    <button
                      type="button"
                      onClick={() => speak(result.expectedIgbo, 'ig', { speed: 0.75 })}
                      className="min-h-[38px] px-3 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Slow 0.75x
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => loadPrompt(level)}
                  className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--text-on-accent)] text-xs sm:text-sm font-semibold"
                >
                  Next Listening Item →
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
