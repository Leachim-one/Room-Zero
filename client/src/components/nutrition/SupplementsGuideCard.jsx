import React from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertOctagon,
  Sparkles,
  Info,
  Check,
  Zap,
  ShieldAlert,
  ShoppingBag,
  HeartPulse,
  Apple,
} from 'lucide-react';

export const SupplementsGuideCard = ({
  supplementsChecked = { creatine: false, protein: false },
  supplementsGuide = [],
  prohibitedPolicy = '',
  onToggleSupplement,
  isUpdating = false,
}) => {
  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6 shadow-[var(--shadow-sm)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-base flex items-center gap-2 text-[var(--text-primary)]">
              <ShieldCheck className="w-5 h-5 text-[var(--success)] shrink-0" />
              Allowed Supplements Guide &amp; Clinical Safety Protocol
            </h3>
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)] text-xs font-semibold">
              Evidence-Based Allow-List Only
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Strictly limited to Creatine Monohydrate and Protein Powder. No brand endorsements, no affiliate links, and comprehensive NAFDAC purchasing guidelines.
          </p>
        </div>
      </div>

      {/* Daily Supplement Check-In Pills */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--text-secondary)]">
          Daily intake checklist
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Creatine Checkbox */}
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onToggleSupplement('creatine', !supplementsChecked.creatine)}
            className={`min-h-[44px] p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-colors ${
              supplementsChecked.creatine
                ? 'border-[var(--success)] bg-[var(--success-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)]'
            }`}
          >
            <div className="space-y-1 min-w-0">
              <div className="font-semibold text-sm text-[var(--text-primary)] flex items-center gap-2">
                <Zap className="w-4 h-4 text-[var(--success)] shrink-0" />
                Creatine Monohydrate (3-5g)
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Daily cellular saturation for phosphocreatine (ATP) replenishment and calisthenic power.
              </p>
            </div>

            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                supplementsChecked.creatine
                  ? 'bg-[var(--success)] border-[var(--success)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
              }`}
            >
              {supplementsChecked.creatine && <Check className="w-4 h-4 stroke-[3]" />}
            </div>
          </button>

          {/* Protein Powder Checkbox */}
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onToggleSupplement('protein', !supplementsChecked.protein)}
            className={`min-h-[44px] p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-colors ${
              supplementsChecked.protein
                ? 'border-[var(--info)] bg-[var(--info-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)]'
            }`}
          >
            <div className="space-y-1 min-w-0">
              <div className="font-semibold text-sm text-[var(--text-primary)] flex items-center gap-2">
                <Zap className="w-4 h-4 text-[var(--info)] shrink-0" />
                Protein Powder Supplemented
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Convenient 20-30g whole-food supplement to hit daily target on tight internship days.
              </p>
            </div>

            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                supplementsChecked.protein
                  ? 'bg-[var(--info)] border-[var(--info)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
              }`}
            >
              {supplementsChecked.protein && <Check className="w-4 h-4 stroke-[3]" />}
            </div>
          </button>
        </div>
      </div>

      {/* Comprehensive Scientific Allow-List Cards */}
      <div className="space-y-6">
        {supplementsGuide.map((supp) => (
          <div
            key={supp.id}
            className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-4 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <div className="min-w-0">
                <strong className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                  {supp.name}
                </strong>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Standard Dose: <span className="font-mono text-[var(--text-primary)]">{supp.standardDosage}</span> • Timing: {supp.timing}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-[var(--success-soft)] text-[var(--success)] text-xs font-semibold shrink-0 self-start sm:self-auto">
                {supp.evidenceLevel}
              </span>
            </div>

            {/* 1. What It Does */}
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-[var(--accent)] shrink-0" />
                What It Does (Biomechanical Mechanism)
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {supp.whatItDoes || supp.benefits?.join('. ')}
              </p>
            </div>

            {/* 2. Who Should Skip It (Contraindications) */}
            {supp.whoShouldSkip && supp.whoShouldSkip.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--text-primary)] space-y-1.5">
                <div className="text-xs font-semibold flex items-center gap-1.5 text-[var(--warning)]">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Who Should Skip It (Clinical Contraindications)
                </div>
                <ul className="list-disc list-inside space-y-1 text-xs text-[var(--text-secondary)]">
                  {supp.whoShouldSkip.map((rule, rIdx) => (
                    <li key={rIdx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* 3. How to Buy Safely in Nigeria (NAFDAC Protocol) */}
            {supp.howToBuySafely && supp.howToBuySafely.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[var(--info-soft)] border border-[var(--info-border)] text-[var(--text-primary)] space-y-1.5">
                <div className="text-xs font-semibold flex items-center gap-1.5 text-[var(--info)]">
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  How to Buy Safely in Nigeria (Quality &amp; Verification)
                </div>
                <ul className="list-disc list-inside space-y-1 text-xs text-[var(--text-secondary)]">
                  {supp.howToBuySafely.map((rule, rIdx) => (
                    <li key={rIdx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* 4. Food-First Alternatives */}
            {supp.foodFirstAlternatives && supp.foodFirstAlternatives.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--text-primary)] space-y-1.5">
                <div className="text-xs font-semibold flex items-center gap-1.5 text-[var(--success)]">
                  <Apple className="w-4 h-4 shrink-0" />
                  Food-First Whole Alternatives (No Supplement Needed)
                </div>
                <ul className="list-disc list-inside space-y-1 text-xs text-[var(--text-secondary)]">
                  {supp.foodFirstAlternatives.map((alt, aIdx) => (
                    <li key={aIdx}>{alt}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-xs text-[var(--text-secondary)] italic pt-2 border-t border-[var(--border-subtle)]">
              Safety Verification Note: {supp.safetyNotes}
            </p>
          </div>
        ))}
      </div>

      {/* Strict Anti-Doping & Medical Safety Protocol */}
      <div className="p-4 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--text-primary)] text-xs flex items-start gap-3">
        <AlertOctagon className="w-5 h-5 text-[var(--danger)] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold text-xs text-[var(--danger)]">
            Strict Anti-Doping &amp; Zero Brand Endorsements Policy
          </div>
          <p className="leading-relaxed text-[var(--text-secondary)]">
            {prohibitedPolicy ||
              'Body Forge strictly rejects anabolic steroids, SARMs, prohormones, fat burners, and unverified mass gainers. Real calisthenic power is forged through progressive mechanical overload, sleep kinetics, and whole foods. We endorse zero commercial brands and maintain zero affiliate links.'}
          </p>
        </div>
      </div>
    </div>
  );
};

export default SupplementsGuideCard;
