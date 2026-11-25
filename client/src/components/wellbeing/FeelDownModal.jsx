import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Heart,
  Sparkles,
  ShieldAlert,
  AlertTriangle,
  PhoneCall,
  X,
  CheckCircle2,
  VolumeX,
  Compass,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export const FeelDownModal = ({ isOpen, onClose, onSupportReceived }) => {
  const toast = useToast();
  const [userNote, setUserNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [guidance, setGuidance] = useState(null);

  if (!isOpen) return null;

  const handleRequestGuidance = async (e) => {
    if (e) e.preventDefault();
    try {
      setIsSubmitting(true);
      const res = await api.post('/bodyweight/wellbeing/feel-down', { userNote });
      const data = res.data.data;
      setGuidance(data);

      if (data.safetyEscalated) {
        toast.error('Emergency mental health guardrail activated. Life and wellbeing come first.');
      } else {
        toast.success('The Mentor has prepared guidance for you.');
      }
      if (onSupportReceived) onSupportReceived(data);
    } catch (err) {
      toast.error(err.message || 'Could not retrieve guidance. Remember: you are not alone.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setGuidance(null);
    setUserNote('');
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6 shadow-2xl my-8 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
              <Heart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                I Feel Down <span className="text-[10px] uppercase tracking-wider text-rose-500 font-semibold">Mental Reset</span>
              </h2>
              <p className="text-slate-500 text-[11px]">
                Zero shame. Unvarnished reality. The Mentor is here to listen.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drill Instructor Silent Banner */}
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 text-slate-600 dark:text-slate-300">
          <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
          <p className="text-[11px] leading-tight">
            <strong className="font-semibold text-slate-700 dark:text-slate-200">The Drill Instructor is muted.</strong> In the White Room, discipline means meeting your biological reality with clarity, not hollow barking.
          </p>
        </div>

        {/* Case 1: Safety Escalation Triggered */}
        {guidance?.safetyEscalated ? (
          <div className="space-y-4 animate-fadeIn">
            <div className="p-4 rounded-xl bg-red-500/10 border-2 border-red-500/40 text-red-700 dark:text-red-300 space-y-3">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <h3 className="font-bold text-sm text-red-600 dark:text-red-400">
                    {guidance.safetyResponse?.headline || 'Immediate Support & Safety Protocol Active'}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                    {guidance.safetyResponse?.message}
                  </p>
                </div>
              </div>

              {/* Helplines Container (Dynamically rendered from backend safetyResponse.localHelplines) */}
              <div className="bg-white/80 dark:bg-slate-900/90 rounded-xl p-3.5 border border-red-500/20 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400">
                  <PhoneCall className="w-4 h-4" />
                  <span>Free &amp; Confidential Crisis Support Contacts</span>
                </div>

                <div className="space-y-2 text-[11px] text-slate-700 dark:text-slate-300">
                  {(Array.isArray(guidance.safetyResponse?.localHelplines) &&
                  guidance.safetyResponse.localHelplines.length > 0
                    ? guidance.safetyResponse.localHelplines
                    : [
                        {
                          country: 'Nigeria (Lagos & Nationwide)',
                          name: 'Nigeria Suicide Prevention & Crisis Helpline',
                          contact: '0806 210 6493 / 0809 210 6493',
                          description: '24/7 confidential crisis intervention and mental health support.',
                        },
                        {
                          country: 'Nigeria (Lagos)',
                          name: 'She Writes Woman Mental Health Helpline',
                          contact: '0800 800 2000 (Toll Free)',
                          description: 'Toll-free compassionate listening and counseling referral.',
                        },
                        {
                          country: 'Nigeria (Lagos State Emergency)',
                          name: 'Lagos State Emergency Service',
                          contact: '112 / 767',
                          description: 'Immediate emergency medical and crisis response.',
                        },
                        {
                          country: 'United States & Canada',
                          name: 'Suicide & Crisis Lifeline',
                          contact: 'Call or Text 988',
                          description: '24/7 free, confidential crisis counseling.',
                        },
                      ]
                  ).map((hl, idx) => (
                    <div
                      key={`${hl.country || 'hl'}-${idx}`}
                      className={`p-2 rounded-lg border ${
                        String(hl.country || '').toLowerCase().includes('nigeria')
                          ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/40'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {hl.country ? `${hl.country}: ` : ''}
                        {hl.name}
                      </div>
                      <div className="font-bold text-red-600 dark:text-red-400">{hl.contact}</div>
                      {hl.description && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {hl.description}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[10px] text-slate-500 italic">
                {guidance.safetyResponse?.disclaimer ||
                  'Support helplines are confidential and free. Please pause heavy training whenever needed.'}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-300 transition-colors"
              >
                Write Another Note
              </button>
              <button
                type="button"
                data-testid="crisis-close-btn"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-medium transition-colors"
              >
                I Understand / Close
              </button>
            </div>
          </div>
        ) : guidance ? (
          /* Case 2: Guidance Received */
          <div className="space-y-4 animate-fadeIn">
            <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-purple-500/5 to-slate-500/5 border border-indigo-500/20 space-y-4">
              <div className="flex items-center gap-2.5 text-indigo-500 font-semibold">
                <Compass className="w-5 h-5" />
                <span className="text-sm">The Mentor's Perspective</span>
                <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-medium">
                  1% Better Daily
                </span>
              </div>

              <div className="text-sm text-slate-800 dark:text-slate-100 font-normal leading-relaxed italic border-l-2 border-indigo-400/40 pl-3.5 py-1">
                "{guidance.mentorMessage}"
              </div>

              {/* Tiny Action Callout */}
              <div className="p-3.5 rounded-xl bg-white/70 dark:bg-slate-900/80 border border-indigo-500/30 space-y-1.5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <Sparkles className="w-4 h-4" />
                  <span>Your One Tiny Action Right Now</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 font-medium pl-6">
                  {guidance.tinyAction}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                data-testid="ask-again-btn"
                onClick={handleReset}
                className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 underline underline-offset-4"
              >
                Ask Again / Share More
              </button>
              <button
                type="button"
                data-testid="tiny-step-close-btn"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>I'll Take This Tiny Step</span>
              </button>
            </div>
          </div>
        ) : (
          /* Case 3: Initial Input State */
          <form onSubmit={handleRequestGuidance} className="space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                What feels heavy right now? <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <textarea
                value={userNote}
                data-testid="feel-down-textarea"
                onChange={(e) => setUserNote(e.target.value)}
                rows={4}
                placeholder="Exhausted from work, feeling stuck on pull-ups, zero drive to move today, or just overwhelmed..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/30 text-xs transition-all resize-none"
              />
              <p className="text-[11px] text-slate-500 leading-normal">
                You do not need to explain yourself or justify feeling drained. Tap below to get a quiet, compassionate grounding step.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="receive-guidance-btn"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-medium shadow-lg shadow-rose-600/20 transition-all flex items-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Connecting with Mentor...</span>
                  </>
                ) : (
                  <>
                    <Heart className="w-4 h-4" />
                    <span>Receive Mentor Guidance</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
export default FeelDownModal;
