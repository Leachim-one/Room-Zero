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
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5 shadow-2xl my-auto text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger-border)] flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text-primary)] flex flex-wrap items-center gap-2 font-display">
                I Feel Down <span className="text-xs text-[var(--danger)] font-semibold">Mental Reset</span>
              </h2>
              <p className="text-[var(--text-muted)] text-xs mt-0.5">
                Zero shame. Unvarnished reality. The Mentor is here to listen.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-elevated)] transition-colors flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drill Instructor Silent Banner */}
        <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
          <VolumeX className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed">
            <strong className="font-semibold text-[var(--text-primary)]">The Drill Instructor is muted.</strong> In the White Room, discipline means meeting your biological reality with clarity, not hollow barking.
          </p>
        </div>

        {/* Case 1: Safety Escalation Triggered */}
        {guidance?.safetyEscalated ? (
          <div className="space-y-4 animate-fadeIn">
            <div className="p-4 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] space-y-3">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-[var(--danger)] shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <h3 className="font-bold text-sm text-[var(--danger)]">
                    {guidance.safetyResponse?.headline || 'Immediate Support & Safety Protocol Active'}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                    {guidance.safetyResponse?.message}
                  </p>
                </div>
              </div>

              {/* Helplines Container (Dynamically rendered from backend safetyResponse.localHelplines) */}
              <div className="bg-[var(--bg-surface)] rounded-xl p-3.5 border border-[var(--danger-border)] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--danger)]">
                  <PhoneCall className="w-4 h-4" />
                  <span>Free &amp; Confidential Crisis Support Contacts</span>
                </div>

                <div className="space-y-2 text-xs text-[var(--text-secondary)]">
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
                      className={`p-3 rounded-xl border ${
                        String(hl.country || '').toLowerCase().includes('nigeria')
                          ? 'bg-[var(--danger-soft)] border-[var(--danger-border)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="font-semibold text-[var(--text-primary)]">
                        {hl.country ? `${hl.country}: ` : ''}
                        {hl.name}
                      </div>
                      <div className="font-bold text-[var(--danger)] tabular-nums mt-0.5">{hl.contact}</div>
                      {hl.description && (
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">
                          {hl.description}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-xs text-[var(--text-muted)] italic">
                {guidance.safetyResponse?.disclaimer ||
                  'Support helplines are confidential and free. Please pause heavy training whenever needed.'}
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold hover:bg-[var(--bg-surface)] transition-colors"
              >
                Write Another Note
              </button>
              <button
                type="button"
                data-testid="crisis-close-btn"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--danger)] text-[var(--accent-fg)] font-semibold hover:opacity-90 transition-opacity"
              >
                I Understand / Close
              </button>
            </div>
          </div>
        ) : guidance ? (
          /* Case 2: Guidance Received */
          <div className="space-y-4 animate-fadeIn">
            <div className="p-5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-4">
              <div className="flex items-center gap-2.5 text-[var(--accent)] font-semibold">
                <Compass className="w-5 h-5 shrink-0" />
                <span className="text-sm text-[var(--text-primary)]">The Mentor's Perspective</span>
                <span className="ml-auto text-xs px-2.5 py-0.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] font-medium">
                  1% Better Daily
                </span>
              </div>

              <div className="text-sm text-[var(--text-primary)] font-normal leading-relaxed italic border-l-2 border-[var(--accent)] pl-3.5 py-1">
                "{guidance.mentorMessage}"
              </div>

              {/* Tiny Action Callout */}
              <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--success)]">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Your One Tiny Action Right Now</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] font-medium pl-6">
                  {guidance.tinyAction}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                data-testid="ask-again-btn"
                onClick={handleReset}
                className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] underline underline-offset-4"
              >
                Ask Again / Share More
              </button>
              <button
                type="button"
                data-testid="tiny-step-close-btn"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold transition-colors flex items-center gap-2"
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
              <label className="block text-sm font-medium text-[var(--text-secondary)]">
                What feels heavy right now? <span className="text-[var(--text-muted)] font-normal">(Optional)</span>
              </label>
              <textarea
                value={userNote}
                data-testid="feel-down-textarea"
                onChange={(e) => setUserNote(e.target.value)}
                rows={4}
                placeholder="Exhausted from work, feeling stuck on pull-ups, zero drive to move today, or just overwhelmed..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] text-base transition-colors resize-none"
              />
              <p className="text-xs text-[var(--text-muted)] leading-normal">
                You do not need to explain yourself or justify feeling drained. Tap below to get a quiet, compassionate grounding step.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="receive-guidance-btn"
                disabled={isSubmitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold transition-colors flex items-center gap-2 disabled:opacity-50 text-sm"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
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
