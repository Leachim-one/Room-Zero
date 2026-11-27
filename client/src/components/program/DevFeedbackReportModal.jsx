import React, { useState, useEffect } from 'react';
import { Terminal, Copy, Check, X, Bug, Sparkles, AlertTriangle } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export const DevFeedbackReportModal = ({ isOpen, onClose }) => {
  const toast = useToast();
  const [reportData, setReportData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchDevReport();
    }
  }, [isOpen]);

  const fetchDevReport = async () => {
    try {
      setIsLoading(true);
      const res = await api.get('/bodyweight/dev/report');
      setReportData(res.data.data);
    } catch (err) {
      toast.error('Failed to generate dev report.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!reportData?.markdown) return;
    try {
      await navigator.clipboard.writeText(reportData.markdown);
      setCopied(true);
      toast.success('Antigravity Dev Prompt copied to clipboard!');
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      toast.error('Failed to copy to clipboard.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="w-full max-w-3xl rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 shadow-[var(--shadow-lg)] space-y-5 max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
              <Terminal className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base text-[var(--text-primary)]">
                Improve Body Forge — Developer Feedback Report
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Aggregated trainee feedback patterns compiled into a prompt for Antigravity.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors shrink-0"
            aria-label="Close developer feedback modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {isLoading ? (
            <div className="p-12 text-center text-xs text-[var(--text-secondary)] font-mono">
              Synthesizing trainee session logs and difficulty skew...
            </div>
          ) : (
            <>
              {/* Quick Summary Pill Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center text-xs">
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)] block text-xs">Evaluated sessions</span>
                  <strong className="text-sm font-mono tabular-nums text-[var(--text-primary)] mt-0.5 block">
                    {reportData?.metrics?.sessionsCount || 0}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)] block text-xs">Too easy / hard</span>
                  <strong className="text-sm font-mono tabular-nums text-[var(--accent)] mt-0.5 block">
                    {reportData?.metrics?.difficultyCounts?.too_easy || 0} / {reportData?.metrics?.difficultyCounts?.too_hard || 0}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)] block text-xs">Discomfort reports</span>
                  <strong className="text-sm font-mono tabular-nums text-[var(--danger)] mt-0.5 block">
                    {Object.keys(reportData?.metrics?.discomfortCounts || {}).length}
                  </strong>
                </div>
              </div>

              {/* Formatted Markdown Box */}
              <div className="relative">
                <pre className="p-4 rounded-xl bg-[var(--bg-canvas)] text-[var(--text-primary)] font-mono text-xs whitespace-pre-wrap leading-relaxed overflow-x-auto border border-[var(--border-subtle)] max-h-[360px]">
                  {reportData?.markdown}
                </pre>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)] shrink-0">
          <span className="text-xs text-[var(--text-secondary)]">
            Click copy to paste this report directly into the Antigravity prompt box.
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              data-testid="copy-dev-report-btn"
              onClick={handleCopyMarkdown}
              disabled={isLoading || !reportData?.markdown}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied Prompt!' : 'Copy Markdown'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DevFeedbackReportModal;
