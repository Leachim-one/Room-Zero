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
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
              Allowed Supplements Guide & Clinical Safety Protocol
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
              Evidence-Based Allow-List Only
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Strictly limited to Creatine Monohydrate and Protein Powder. No brand endorsements, no affiliate links, and comprehensive NAFDAC purchasing guidelines.
          </p>
        </div>
      </div>

      {/* Daily Supplement Check-In Pills */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Daily Intake Checklist
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Creatine Checkbox */}
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onToggleSupplement('creatine', !supplementsChecked.creatine)}
            className={`p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-all ${
              supplementsChecked.creatine
                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 shadow-sm'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="space-y-1">
              <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-emerald-500" />
                Creatine Monohydrate (3-5g)
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily cellular saturation for phosphocreatine (ATP) replenishment and calisthenic power.
              </p>
            </div>

            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-all ${
                supplementsChecked.creatine
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'border-slate-300 dark:border-slate-700'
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
            className={`p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-all ${
              supplementsChecked.protein
                ? 'border-blue-500 bg-blue-500/10 text-blue-950 dark:text-blue-200 shadow-sm'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="space-y-1">
              <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-blue-500" />
                Protein Powder Supplemented
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Convenient 20-30g whole-food supplement to hit daily target on tight internship days.
              </p>
            </div>

            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-all ${
                supplementsChecked.protein
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'border-slate-300 dark:border-slate-700'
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
            className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-4 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-slate-800">
              <div>
                <strong className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {supp.name}
                </strong>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Standard Dose: <span className="font-mono text-slate-700 dark:text-slate-300">{supp.standardDosage}</span> • Timing: {supp.timing}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold shrink-0">
                {supp.evidenceLevel}
              </span>
            </div>

            {/* 1. What It Does */}
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5 text-orange-500" />
                What It Does (Biomechanical Mechanism)
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {supp.whatItDoes || supp.benefits?.join('. ')}
              </p>
            </div>

            {/* 2. Who Should Skip It (Contraindications) */}
            {supp.whoShouldSkip && supp.whoShouldSkip.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-950 dark:text-amber-200 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4 text-amber-500" />
                  Who Should Skip It (Clinical Contraindications)
                </div>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-900 dark:text-amber-300">
                  {supp.whoShouldSkip.map((rule, rIdx) => (
                    <li key={rIdx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* 3. How to Buy Safely in Nigeria (NAFDAC Protocol) */}
            {supp.howToBuySafely && supp.howToBuySafely.length > 0 && (
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-950 dark:text-blue-200 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                  <ShoppingBag className="w-4 h-4 text-blue-500" />
                  How to Buy Safely in Nigeria (Quality & Verification)
                </div>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-blue-900 dark:text-blue-300">
                  {supp.howToBuySafely.map((rule, rIdx) => (
                    <li key={rIdx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* 4. Food-First Alternatives */}
            {supp.foodFirstAlternatives && supp.foodFirstAlternatives.length > 0 && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-950 dark:text-emerald-200 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                  <Apple className="w-4 h-4 text-emerald-500" />
                  Food-First Whole Alternatives (No Supplement Needed)
                </div>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-emerald-900 dark:text-emerald-300">
                  {supp.foodFirstAlternatives.map((alt, aIdx) => (
                    <li key={aIdx}>{alt}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-[10px] text-slate-400 italic pt-1 border-t border-slate-200/40 dark:border-slate-800">
              Safety Verification Note: {supp.safetyNotes}
            </p>
          </div>
        ))}
      </div>

      {/* Strict Anti-Doping & Medical Safety Protocol */}
      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-900 dark:text-red-300 text-xs flex items-start gap-3">
        <AlertOctagon className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold uppercase tracking-wider text-[11px]">
            Strict Anti-Doping & Zero Brand Endorsements Policy
          </div>
          <p className="leading-relaxed">
            {prohibitedPolicy ||
              'Body Forge strictly rejects anabolic steroids, SARMs, prohormones, fat burners, and unverified mass gainers. Real calisthenic power is forged through progressive mechanical overload, sleep kinetics, and whole foods. We endorse zero commercial brands and maintain zero affiliate links.'}
          </p>
        </div>
      </div>
    </div>
  );
};

export default SupplementsGuideCard;
