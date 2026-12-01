import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Flame, RefreshCw, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { sanitizeMotivationTypography, splitIntoOrderlyBlocks } from './typographySanitizer';

export const MOTIVATION_CHANGED_EVENT = 'rz:motivation-updated';

const BUTTON_DEBOUNCE_MS = 8000;

export default function TodaysWhyWidget() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [whyIndex, setWhyIndex] = useState(0);
  const [sending, setSending] = useState(false);
  const [sentConfirm, setSentConfirm] = useState(false);
  const [sendError, setSendError] = useState('');
  const lastSendAtRef = useRef(0);
  const confirmTimerRef = useRef(null);

  const loadWhy = useCallback(async () => {
    try {
      const res = await api.get('/motivation/why');
      setData(res.data?.data || null);
    } catch {
      // Non-blocking widget if API temporarily unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWhy();
    const onUpdated = () => loadWhy();
    window.addEventListener(MOTIVATION_CHANGED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(MOTIVATION_CHANGED_EVENT, onUpdated);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, [loadWhy]);

  const handleMotivateMe = async () => {
    if (sending) return;
    const now = Date.now();
    const elapsed = now - lastSendAtRef.current;
    if (elapsed < BUTTON_DEBOUNCE_MS) {
      const waitSec = Math.ceil((BUTTON_DEBOUNCE_MS - elapsed) / 1000);
      const msg = `Please wait ${waitSec}s before requesting another Telegram motivation message.`;
      setSendError(msg);
      toast.info(msg);
      return;
    }

    setSending(true);
    setSendError('');
    setSentConfirm(false);
    lastSendAtRef.current = now;

    try {
      await api.post('/motivation/send', { trigger: 'button' });
      setSentConfirm(true);
      toast.success('Sent to Telegram ✓');
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setSentConfirm(false), 3000);
    } catch (err) {
      lastSendAtRef.current = 0; // Allow retry immediately on error
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'Could not deliver motivation to Telegram.';
      setSendError(errMsg);
      toast.error(errMsg);
    } finally {
      setSending(false);
    }
  };

  if (loading || !data || data.enabled === false) return null;

  const whys = Array.isArray(data.whys) ? data.whys : [];
  const activeWhy = whys.length > 0 ? whys[whyIndex % whys.length] : null;
  const showTextInApp = data.showTextInApp !== false;

  const displayText = sanitizeMotivationTypography(
    activeWhy?.text ||
      'Build real skill every day so your family rests well and your name carries strength.'
  );
  const blocks = splitIntoOrderlyBlocks(displayText);

  const handleNextWhy = () => {
    if (whys.length > 1) {
      setWhyIndex((idx) => (idx + 1) % whys.length);
    } else {
      loadWhy();
    }
  };

  return (
    <section
      data-testid="dashboard-todays-why"
      aria-label="Today's why"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]"
    >
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_172px] gap-4 md:gap-6 items-stretch">
        {/* Left: Personal Why Content Block */}
        <div className="flex flex-col justify-between gap-3 min-w-0">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Flame className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Today&apos;s Why
              </h2>
              {activeWhy?.title && showTextInApp && (
                <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  {sanitizeMotivationTypography(activeWhy.title)}
                </span>
              )}
            </div>

            {showTextInApp ? (
              <div
                lang="en"
                data-testid="todays-why-text"
                className="todays-why-copy space-y-2.5 text-[15px] sm:text-base font-medium text-[var(--text-primary)]"
              >
                {blocks.map((block, idx) => (
                  <p key={idx}>{block.text}</p>
                ))}
              </div>
            ) : (
              <p
                lang="en"
                data-testid="todays-why-text"
                className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-[65ch]"
              >
                Motivation messages deliver straight to your Telegram bot.
              </p>
            )}
          </div>

          {/* Inline Delivery Confirmation OR Specific Telegram Error (never displays generated message text) */}
          {sentConfirm && (
            <div
              data-testid="todays-why-sent-confirm"
              role="status"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-[10px] bg-[var(--success-soft)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--success)] w-fit"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Sent to Telegram ✓</span>
            </div>
          )}

          {sendError && (
            <div
              data-testid="todays-why-send-error"
              role="alert"
              className="inline-flex items-start gap-2 px-3 py-2 rounded-[10px] bg-[var(--danger-tint)] border border-[var(--danger-border)] text-xs font-medium text-[var(--danger-text)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sendError}</span>
            </div>
          )}
        </div>

        {/* Right (Desktop) / Bottom (Mobile): 3 Evenly Proportioned Action Buttons */}
        <div
          data-testid="todays-why-actions"
          className="grid grid-cols-3 md:grid-cols-1 md:grid-rows-3 gap-2.5 h-full"
        >
          <button
            type="button"
            data-testid="todays-why-motivate-me-btn"
            disabled={sending}
            onClick={handleMotivateMe}
            className="w-full h-full min-h-[44px] px-1.5 sm:px-3 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-[11px] sm:text-xs font-semibold disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>
              {sending ? 'Sending…' : sentConfirm ? 'Sent ✓' : 'Motivate me'}
            </span>
          </button>

          <button
            type="button"
            data-testid="todays-why-next-btn"
            onClick={handleNextWhy}
            className="w-full h-full min-h-[44px] px-1.5 sm:px-3 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer whitespace-nowrap"
            title="Show next personal why anchor"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Next why</span>
          </button>

          <Link
            to="/settings#telegram"
            data-testid="todays-why-telegram-link"
            className="w-full h-full min-h-[44px] px-1.5 sm:px-3 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors no-underline whitespace-nowrap"
          >
            <Flame className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
            <span>Telegram</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
