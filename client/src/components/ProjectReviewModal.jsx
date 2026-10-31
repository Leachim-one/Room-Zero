import React, { useState } from 'react';
import api from '../api/axios';
import {
  X,
  Sparkles,
  CheckCircle2,
  XCircle,
  ExternalLink,
  MessageSquare,
  ShieldAlert,
  Send,
  Code,
  Flame,
  HelpCircle,
} from 'lucide-react';

export const ProjectReviewModal = ({
  project,
  levelId,
  isOpen,
  onClose,
  onRequirementsUpdated,
}) => {
  const [repoUrl, setRepoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reviewResult, setReviewResult] = useState(null);

  if (!isOpen || !project) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!codeSnippet.trim() && !notes.trim()) {
      setError('Please paste your code snippet or notes for the AI to review.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await api.post('/curriculum/review', {
        projectId: project.id,
        levelId,
        repoUrl: repoUrl.trim(),
        notes: notes.trim(),
        codeSnippet: codeSnippet.trim(),
      });

      setReviewResult(res.data.data);
    } catch (err) {
      setError(err.message || 'Failed to submit project review.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyCompleted = async () => {
    if (!reviewResult?.requirements) return;
    const metReqs = reviewResult.requirements.filter((r) => r.met);
    if (metReqs.length > 0 && onRequirementsUpdated) {
      for (const req of metReqs) {
        await onRequirementsUpdated(req.id, 'requirement', levelId, true);
      }
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-2xl p-6 font-mono text-xs space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-amber-500/10 text-amber-500">
                {project.tier}
              </span>
              <span className="text-slate-400 font-mono">• AI Architectural Review</span>
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {project.name}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Project Brief */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
          <span className="text-[10px] uppercase text-slate-400 block font-bold mb-1">
            Project Brief
          </span>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {project.brief}
          </p>
        </div>

        {/* Honesty Notice */}
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-relaxed">
            <strong>Honest Evaluation Notice:</strong> Groq evaluates only what you paste directly into this box. It cannot clone or fetch external GitHub repositories.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        {/* Review Form */}
        {!reviewResult ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                GitHub Repository URL (Optional Reference)
              </label>
              <input
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/your-username/your-repo"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Engineering Notes & Architectural Trade-offs
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Describe your design decisions, edge case handling, and what trade-offs you made..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                <span>Code Snippet (Paste the core functions or controller)</span>
                <span className="text-[10px] text-slate-400">Up to 4,000 characters</span>
              </label>
              <textarea
                value={codeSnippet}
                onChange={(e) => setCodeSnippet(e.target.value)}
                rows={8}
                placeholder="// Paste key implementation files (e.g., server.js, model, or component)..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 font-mono text-[11px] focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Analyzing Code with Groq...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Run AI Review</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* Results View */
          <div className="space-y-4">
            {/* Requirements Check Results */}
            <div className="space-y-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold block">
                Requirement Breakdown
              </span>
              <div className="space-y-2">
                {reviewResult.requirements.map((req) => (
                  <div
                    key={req.id}
                    className={`p-3 rounded-lg border flex items-start gap-3 ${
                      req.met
                        ? 'border-emerald-500/40 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/5 text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    {req.met ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <span className="font-bold block uppercase text-[10px] mb-0.5">
                        {req.id} • {req.met ? 'Verified Met' : 'Unmet / Unverified'}
                      </span>
                      <p className="text-[11px] leading-relaxed">{req.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Technical Feedback */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Technical Feedback
              </span>
              <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                {reviewResult.feedback}
              </p>
              <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-sky-600 dark:text-sky-400 text-[11px]">
                <strong>Next Step:</strong> {reviewResult.nextStep}
              </div>
            </div>

            {/* Dual Instructors Feedback */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-1">
                <div className="flex items-center gap-1.5 text-sky-500 font-bold uppercase text-[10px]">
                  <MessageSquare className="w-3 h-3" />
                  <span>The Mentor</span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
                  "{reviewResult.mentorComment}"
                </p>
              </div>

              <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/5 space-y-1">
                <div className="flex items-center gap-1.5 text-rose-500 font-bold uppercase text-[10px]">
                  <Flame className="w-3 h-3" />
                  <span>The Drill Instructor</span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
                  "{reviewResult.drillComment}"
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setReviewResult(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Submit New Revision
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleApplyCompleted}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Check Off Met Requirements</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectReviewModal;
