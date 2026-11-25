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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                Improve Body Forge // Dev Feedback Report
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aggregated trainee feedback patterns compiled into a prompt for Antigravity.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-400 font-mono animate-pulse">
              Synthesizing trainee session logs and difficulty skew...
            </div>
          ) : (
            <>
              {/* Quick Summary Pill Bar */}
              <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase">Evaluated Sessions</span>
                  <strong className="text-sm text-slate-900 dark:text-white">
                    {reportData?.metrics?.sessionsCount || 0}
                  </strong>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase">Too Easy / Hard</span>
                  <strong className="text-sm text-orange-500">
                    {reportData?.metrics?.difficultyCounts?.too_easy || 0} / {reportData?.metrics?.difficultyCounts?.too_hard || 0}
                  </strong>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase">Discomfort Reports</span>
                  <strong className="text-sm text-rose-500">
                    {Object.keys(reportData?.metrics?.discomfortCounts || {}).length}
                  </strong>
                </div>
              </div>

              {/* Formatted Markdown Box */}
              <div className="relative">
                <pre className="p-4 rounded-2xl bg-slate-950 text-slate-300 font-mono text-xs whitespace-pre-wrap leading-relaxed overflow-x-auto border border-slate-800 max-h-[360px]">
                  {reportData?.markdown}
                </pre>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <span className="text-[11px] text-slate-400 font-mono">
            Click copy to paste this report directly into the Antigravity prompt box.
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              data-testid="copy-dev-report-btn"
              onClick={handleCopyMarkdown}
              disabled={isLoading || !reportData?.markdown}
              className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-orange-600/20 transition-all disabled:opacity-50"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied Prompt!' : 'Copy Markdown'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DevFeedbackReportModal;
