import React, { useState, useEffect } from 'react';
import {
  Shield,
  Lock,
  Unlock,
  Download,
  Trash2,
  CheckCircle2,
  Plus,
  Heart,
  Zap,
  AlertTriangle,
  UserCheck,
  Sparkles,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { useNowActions } from '../../context/NowContext';
import { DEFAULT_TIMEZONE, formatLocalDateKey } from '../../utils/liveClock';

const LIFE_CATEGORY_LABELS = {
  event: 'Life Event',
  commitment: 'Commitment',
  relationship: 'Relationship / Girlfriend Time',
  health: 'Health / Sleep',
  mood_energy: 'Mood / Energy',
  exam_travel: 'Exam / Travel',
  power_connectivity: 'Power / Connectivity',
  constraint: 'Financial / Time Constraint',
  win: 'Win / Breakthrough',
};

export default function CsProfileAndLifePanel() {
  const toast = useToast();
  const { getNowMs } = useNowActions();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [visionVerbatim, setVisionVerbatim] = useState('');
  const [lifeEntries, setLifeEntries] = useState([]);
  const [activeSubTab, setActiveSubTab] = useState('vision'); // 'vision' | 'checkin' | 'life'

  // Onboarding form state
  const [onboardingForm, setOnboardingForm] = useState({
    preferredName: '',
    goals: '',
    dailyAvailableHours: 3,
    extremeCapacityHours: 6,
    energyPeak: 'early_morning',
    learningStyle: 'build_first_with_clear_explanations',
    financialConstraints: '',
    monthlyLivingCostNgn: 150000,
    minComfortableIncomeNgn: 500000,
    annualIncomeTargetNgn: 6000000,
    commitments: '',
    fears: '',
    successDefinition: '',
    skillRatings: {
      fullstack: 3,
      frontend: 2,
      backend: 2,
      cloud: 1,
      ai: 1,
      investing: 1,
    },
  });

  // 30-sec Daily Check-in state
  const [checkInForm, setCheckInForm] = useState({
    freeToday: true,
    freeHours: 3,
    energy: 7,
    mood: 'focused',
    connectivity: 'good',
    sleepHours: 7,
    priorityNote: '',
    isPrivate: false,
  });

  // Weekly Reflection state
  const [reflectionForm, setReflectionForm] = useState({
    biggestWin: '',
    biggestBlocker: '',
    consistencyRating: 7,
    burnoutSignals: false,
    nextWeekAdjustment: '',
    monthlyLivingCostNgn: '',
    minComfortableIncomeNgn: '',
    annualIncomeTargetNgn: '',
    isPrivate: false,
  });

  // Personal Life Log form state
  const [lifeForm, setLifeForm] = useState(() => ({
    date: formatLocalDateKey(getNowMs(), DEFAULT_TIMEZONE),
    category: 'event',
    title: '',
    notes: '',
    mood: '',
    energyLevel: 7,
    impactOnStudy: 'none',
    isPrivate: false,
  }));

  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, lRes] = await Promise.all([
        api.get('/cs-mentor/profile'),
        api.get('/cs-mentor/life'),
      ]);
      const p = pRes.data?.data?.profile;
      setProfile(p);
      setVisionVerbatim(pRes.data?.data?.visionVerbatim || p?.ambitionStatement || '');
      setLifeEntries(lRes.data?.data?.entries || []);

      if (p) {
        setOnboardingForm({
          preferredName: p.preferredName || '',
          goals: p.onboarding?.goals || '',
          dailyAvailableHours: p.onboarding?.dailyAvailableHours ?? 3,
          extremeCapacityHours: p.onboarding?.extremeCapacityHours ?? 6,
          energyPeak: p.onboarding?.energyPeak || 'early_morning',
          learningStyle: p.onboarding?.learningStyle || 'build_first_with_clear_explanations',
          financialConstraints: p.onboarding?.financialConstraints || '',
          monthlyLivingCostNgn: p.onboarding?.monthlyLivingCostNgn ?? 150000,
          minComfortableIncomeNgn: p.onboarding?.minComfortableIncomeNgn ?? 500000,
          annualIncomeTargetNgn: p.onboarding?.annualIncomeTargetNgn ?? 6000000,
          commitments: p.onboarding?.commitments || '',
          fears: p.onboarding?.fears || '',
          successDefinition: p.onboarding?.successDefinition || '',
          skillRatings: {
            fullstack: p.onboarding?.skillRatings?.fullstack ?? 3,
            frontend: p.onboarding?.skillRatings?.frontend ?? 2,
            backend: p.onboarding?.skillRatings?.backend ?? 2,
            cloud: p.onboarding?.skillRatings?.cloud ?? 1,
            ai: p.onboarding?.skillRatings?.ai ?? 1,
            investing: p.onboarding?.skillRatings?.investing ?? 1,
          },
        });
      }
    } catch (err) {
      toast.error(err.message || 'Failed loading CS profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveOnboarding = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/cs-mentor/onboarding', onboardingForm);
      setProfile(res.data?.data?.profile);
      toast.success('Onboarding profile updated cleanly.');
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCheckIn = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/cs-mentor/checkin', checkInForm);
      setProfile(res.data?.data?.profile);
      toast.success('30-second daily check-in saved.');
      setCheckInForm((prev) => ({ ...prev, priorityNote: '' }));
    } catch (err) {
      toast.error(err.message || 'Check-in failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReflection = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/cs-mentor/reflection', reflectionForm);
      setProfile(res.data?.data?.profile);
      toast.success('Weekly reflection saved.');
    } catch (err) {
      toast.error(err.message || 'Reflection save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAddLifeEntry = async (e) => {
    e.preventDefault();
    if (!lifeForm.title.trim()) return;
    setSaving(true);
    try {
      const res = await api.post('/cs-mentor/life', lifeForm);
      setLifeEntries((prev) => [res.data.data.entry, ...prev]);
      setLifeForm((prev) => ({ ...prev, title: '', notes: '' }));
      toast.success(
        lifeForm.isPrivate
          ? 'Saved privately (never sent to AI).'
          : 'Saved to personal life record.'
      );
    } catch (err) {
      toast.error(err.message || 'Could not log entry');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEntryPrivacy = async (entry) => {
    try {
      const res = await api.patch(`/cs-mentor/life/${entry._id}`, {
        isPrivate: !entry.isPrivate,
      });
      const updated = res.data?.data?.entry;
      setLifeEntries((prev) => prev.map((item) => (item._id === entry._id ? updated : item)));
      toast.info(
        updated.isPrivate ? 'Marked PRIVATE (hidden from AI).' : 'Shared with Mentor planning.'
      );
    } catch (err) {
      toast.error(err.message || 'Update failed');
    }
  };

  const handleDeleteLifeEntry = async (entryId) => {
    try {
      await api.delete(`/cs-mentor/life/${entryId}`);
      setLifeEntries((prev) => prev.filter((item) => item._id !== entryId));
      toast.info('Life entry deleted.');
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    }
  };

  const handleExportJson = async () => {
    try {
      const res = await api.get('/cs-mentor/export');
      const blob = new Blob([JSON.stringify(res.data.data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `room-zero-cs-mentor-export-${formatLocalDateKey(getNowMs(), DEFAULT_TIMEZONE)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Full data export downloaded.');
    } catch (err) {
      toast.error(err.message || 'Export failed');
    }
  };

  const handleWipePrivateData = async (scope) => {
    try {
      await api.delete(`/cs-mentor/life-data?scope=${scope}`);
      await loadData();
      toast.info(
        scope === 'private_only'
          ? 'All private entries wiped.'
          : 'All personal life records wiped.'
      );
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    }
  };

  if (loading) {
    return (
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-xs font-mono text-slate-400">
        Loading Mentor Profile &amp; Personal Life Record...
      </div>
    );
  }

  return (
    <div data-testid="cs-profile-life-panel" className="space-y-6 animate-fadeIn">
      {/* Sub-navigation matching CSPage aesthetic */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {[
            { id: 'vision', label: 'Vision & Onboarding', icon: UserCheck },
            { id: 'checkin', label: 'Daily Check-In & Reflection', icon: Zap },
            { id: 'life', label: 'Personal Life & Privacy', icon: Shield },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`profile-subtab-${tab.id}`}
                onClick={() => setActiveSubTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeSubTab === tab.id
                    ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="export-cs-mentor-btn"
            onClick={handleExportJson}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] hover:border-sky-500 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* SECTION 2B: Verbatim Vision Statement + Onboarding Questionnaire */}
      {activeSubTab === 'vision' && (
        <div className="space-y-6">
          <div
            data-testid="vision-2b-card"
            className="p-5 sm:p-6 rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/5 via-transparent to-transparent shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                <Sparkles className="w-4 h-4" />
                <span>Your North Star (Section 2B — Loaded Into Mentor System Prompt)</span>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                {profile?.wealthLadder?.currentRungLabel || 'Rung 0 -> Next Rung'}
              </span>
            </div>
            <blockquote className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/70 font-sans text-xs sm:text-sm italic text-slate-700 dark:text-slate-200 leading-relaxed">
              &ldquo;{profile?.ambitionStatement || visionVerbatim}&rdquo;
            </blockquote>
            <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
              Mentor Rule: Aim at the very top, measure daily by the next rung, prioritize ownership and real proof of work, protect 7h+ sleep and relationship time, and never cut ethical corners.
            </p>
          </div>

          <form
            onSubmit={handleSaveOnboarding}
            className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Onboarding &amp; Self-Assessment Intake
                </h3>
                <p className="text-[11px] font-sans text-slate-500">
                  Calibrate the Mentor around your true schedule, constraints, fears, and baseline skills.
                </p>
              </div>
              {profile?.onboardingCompleted && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Completed
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">
                  Preferred Name
                </label>
                <input
                  type="text"
                  value={onboardingForm.preferredName}
                  onChange={(e) =>
                    setOnboardingForm((p) => ({ ...p, preferredName: e.target.value }))
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">
                    Normal Daily Hours
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="16"
                    value={onboardingForm.dailyAvailableHours}
                    onChange={(e) =>
                      setOnboardingForm((p) => ({
                        ...p,
                        dailyAvailableHours: Number(e.target.value),
                      }))
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">
                    Peak Energy Window
                  </label>
                  <select
                    value={onboardingForm.energyPeak}
                    onChange={(e) =>
                      setOnboardingForm((p) => ({ ...p, energyPeak: e.target.value }))
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="early_morning">Early Morning</option>
                    <option value="late_morning">Late Morning</option>
                    <option value="afternoon">Afternoon</option>
                    <option value="night">Night</option>
                    <option value="variable">Variable</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Skill Self-Ratings */}
            <div className="space-y-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold block">
                Current Skill Self-Ratings (1 = No idea, 10 = Production Ready)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {Object.entries(onboardingForm.skillRatings).map(([skill, val]) => (
                  <div
                    key={skill}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1 text-xs"
                  >
                    <div className="flex justify-between capitalize">
                      <span className="font-bold">{skill}</span>
                      <span className="text-sky-500 font-bold">{val}/10</span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="10"
                      value={val}
                      onChange={(e) =>
                        setOnboardingForm((p) => ({
                          ...p,
                          skillRatings: {
                            ...p.skillRatings,
                            [skill]: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
              <div>
                <label className="font-mono text-[10px] uppercase text-slate-400 font-bold block mb-1">
                  Near-Term Goals (Horizon 1 Earn)
                </label>
                <textarea
                  rows={2}
                  data-testid="onboarding-goals-input"
                  value={onboardingForm.goals}
                  onChange={(e) => setOnboardingForm((p) => ({ ...p, goals: e.target.value }))}
                  placeholder="e.g. Ship deployable full-stack/AI apps, earn first ₦1,500,000/mo remote income from Nigeria..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
                <div>
                  <label className="font-mono text-[10px] uppercase text-emerald-600 dark:text-emerald-400 font-bold block mb-1">
                    Monthly Living Cost (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    data-testid="onboarding-living-cost-ngn"
                    value={onboardingForm.monthlyLivingCostNgn}
                    onChange={(e) =>
                      setOnboardingForm((p) => ({ ...p, monthlyLivingCostNgn: Number(e.target.value) }))
                    }
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-emerald-600 dark:text-emerald-400 font-bold block mb-1">
                    Min Comfortable Income / Mo (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    data-testid="onboarding-comfortable-income-ngn"
                    value={onboardingForm.minComfortableIncomeNgn}
                    onChange={(e) =>
                      setOnboardingForm((p) => ({ ...p, minComfortableIncomeNgn: Number(e.target.value) }))
                    }
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-emerald-600 dark:text-emerald-400 font-bold block mb-1">
                    12-Month Income Target (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50000"
                    data-testid="onboarding-annual-target-ngn"
                    value={onboardingForm.annualIncomeTargetNgn}
                    onChange={(e) =>
                      setOnboardingForm((p) => ({ ...p, annualIncomeTargetNgn: Number(e.target.value) }))
                    }
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-mono text-[10px] uppercase text-slate-400 font-bold block mb-1">
                  Finances, Power &amp; Constraints
                </label>
                <textarea
                  rows={2}
                  value={onboardingForm.financialConstraints}
                  onChange={(e) =>
                    setOnboardingForm((p) => ({ ...p, financialConstraints: e.target.value }))
                  }
                  placeholder="e.g. Need zero/low-cost cloud stack, generator/inverter blocks, laptop specs..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="font-mono text-[10px] uppercase text-slate-400 font-bold block mb-1">
                  Daily Commitments (Relationship / Internship / Family)
                </label>
                <textarea
                  rows={2}
                  value={onboardingForm.commitments}
                  onChange={(e) =>
                    setOnboardingForm((p) => ({ ...p, commitments: e.target.value }))
                  }
                  placeholder="e.g. Staying in Nigeria near girlfriend, Sunday rest protected..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="font-mono text-[10px] uppercase text-slate-400 font-bold block mb-1">
                  Fears &amp; What Success Means to You
                </label>
                <textarea
                  rows={2}
                  value={onboardingForm.fears}
                  onChange={(e) => setOnboardingForm((p) => ({ ...p, fears: e.target.value }))}
                  placeholder="e.g. Feeling behind as AI accelerates; wanting clarity instead of jumping stacks..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="save-onboarding-btn"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Onboarding Intake'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION 3.2: 30s Daily Check-In + Weekly Reflection */}
      {activeSubTab === 'checkin' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveCheckIn}
            className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-sky-500" />
              <span>30-Second Daily Check-In</span>
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">
                  Free Hours Today
                </label>
                <input
                  type="number"
                  min="0"
                  max="18"
                  step="0.5"
                  value={checkInForm.freeHours}
                  onChange={(e) =>
                    setCheckInForm((p) => ({ ...p, freeHours: Number(e.target.value) }))
                  }
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">
                  Power / Connectivity
                </label>
                <select
                  value={checkInForm.connectivity}
                  onChange={(e) =>
                    setCheckInForm((p) => ({ ...p, connectivity: e.target.value }))
                  }
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="good">Good Power &amp; Data</option>
                  <option value="spotty">Spotty Connectivity</option>
                  <option value="offline_low_power">Low Power / Offline</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">
                  Energy ({checkInForm.energy}/10)
                </label>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={checkInForm.energy}
                  onChange={(e) =>
                    setCheckInForm((p) => ({ ...p, energy: Number(e.target.value) }))
                  }
                  className="w-full accent-sky-500"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">
                  Last Night Sleep (h)
                </label>
                <input
                  type="number"
                  min="0"
                  max="16"
                  step="0.5"
                  value={checkInForm.sleepHours}
                  onChange={(e) =>
                    setCheckInForm((p) => ({ ...p, sleepHours: Number(e.target.value) }))
                  }
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="text-xs font-sans space-y-1">
              <label className="font-mono text-[10px] uppercase text-slate-400 block">
                Priority / Mood Note
              </label>
              <input
                type="text"
                value={checkInForm.priorityNote}
                onChange={(e) =>
                  setCheckInForm((p) => ({ ...p, priorityNote: e.target.value }))
                }
                placeholder="e.g. Morning focus good; lighter evening for girlfriend dinner"
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="flex items-center gap-2 text-[11px] text-slate-500 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkInForm.isPrivate}
                  onChange={(e) =>
                    setCheckInForm((p) => ({ ...p, isPrivate: e.target.checked }))
                  }
                />
                <span>Keep Private (never send to AI)</span>
              </label>
              <button
                type="submit"
                data-testid="save-checkin-btn"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
              >
                Save Check-In
              </button>
            </div>
          </form>

          <form
            onSubmit={handleSaveReflection}
            className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Heart className="w-4 h-4 text-emerald-500" />
              <span>Weekly Reflection</span>
            </h3>

            <div className="space-y-3 text-xs font-sans">
              <div>
                <label className="font-mono text-[10px] uppercase text-slate-400 block mb-1">
                  Biggest Win This Week
                </label>
                <input
                  type="text"
                  value={reflectionForm.biggestWin}
                  onChange={(e) =>
                    setReflectionForm((p) => ({ ...p, biggestWin: e.target.value }))
                  }
                  placeholder="What did you ship or master?"
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="font-mono text-[10px] uppercase text-slate-400 block mb-1">
                  Biggest Blocker / Distraction
                </label>
                <input
                  type="text"
                  value={reflectionForm.biggestBlocker}
                  onChange={(e) =>
                    setReflectionForm((p) => ({ ...p, biggestBlocker: e.target.value }))
                  }
                  placeholder="Where did momentum break?"
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div className="flex items-center justify-between gap-4 font-mono">
                <span>Consistency ({reflectionForm.consistencyRating}/10)</span>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={reflectionForm.consistencyRating}
                  onChange={(e) =>
                    setReflectionForm((p) => ({
                      ...p,
                      consistencyRating: Number(e.target.value),
                    }))
                  }
                  className="flex-1 accent-emerald-500"
                />
              </div>

              <label className="flex items-center gap-2 text-[11px] font-mono text-amber-600 dark:text-amber-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reflectionForm.burnoutSignals}
                  onChange={(e) =>
                    setReflectionForm((p) => ({ ...p, burnoutSignals: e.target.checked }))
                  }
                />
                <span>Flag fatigue or burnout warning signs</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono">
                <input
                  type="number"
                  min="0"
                  placeholder="Living cost ₦/mo"
                  value={reflectionForm.monthlyLivingCostNgn}
                  onChange={(e) =>
                    setReflectionForm((p) => ({ ...p, monthlyLivingCostNgn: e.target.value }))
                  }
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px]"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Min comfortable ₦/mo"
                  value={reflectionForm.minComfortableIncomeNgn}
                  onChange={(e) =>
                    setReflectionForm((p) => ({ ...p, minComfortableIncomeNgn: e.target.value }))
                  }
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px]"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="12m target ₦"
                  value={reflectionForm.annualIncomeTargetNgn}
                  onChange={(e) =>
                    setReflectionForm((p) => ({ ...p, annualIncomeTargetNgn: e.target.value }))
                  }
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="save-reflection-btn"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                Save Reflection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION 3.2: Personal Life Record + Privacy Boundary + Delete */}
      {activeSubTab === 'life' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddLifeEntry}
            className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-sky-500" />
              <span>Log Personal Life Event</span>
            </h3>

            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Date</label>
              <input
                type="date"
                value={lifeForm.date}
                onChange={(e) => setLifeForm((p) => ({ ...p, date: e.target.value }))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Category</label>
              <select
                value={lifeForm.category}
                onChange={(e) => setLifeForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              >
                {Object.entries(LIFE_CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Title</label>
              <input
                type="text"
                required
                data-testid="life-entry-title-input"
                value={lifeForm.title}
                onChange={(e) => setLifeForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Low power day / Girlfriend anniversary / Travel"
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
            </div>

            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">
                Impact on Study Load
              </label>
              <select
                value={lifeForm.impactOnStudy}
                onChange={(e) => setLifeForm((p) => ({ ...p, impactOnStudy: e.target.value }))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              >
                <option value="none">Normal Load</option>
                <option value="lighter_load">Lighter Load Needed</option>
                <option value="no_study">Rest / Protected Day</option>
                <option value="deep_focus_window">Extra Deep Focus Window</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase text-slate-400 block mb-1">Notes</label>
              <textarea
                rows={2}
                data-testid="life-entry-notes-input"
                value={lifeForm.notes}
                onChange={(e) => setLifeForm((p) => ({ ...p, notes: e.target.value }))}
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-sans"
              />
            </div>

            <label className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-center justify-between cursor-pointer">
              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Private (NEVER send to AI)</span>
              </span>
              <input
                type="checkbox"
                data-testid="life-entry-private-checkbox"
                checked={lifeForm.isPrivate}
                onChange={(e) => setLifeForm((p) => ({ ...p, isPrivate: e.target.checked }))}
              />
            </label>

            <button
              type="submit"
              data-testid="save-life-entry-btn"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold uppercase tracking-wider"
            >
              Add Entry
            </button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Personal Life Timeline ({lifeEntries.length})
                </h3>
                <div className="flex items-center gap-2 text-[10px]">
                  <button
                    type="button"
                    data-testid="wipe-private-life-btn"
                    onClick={() => handleWipePrivateData('private_only')}
                    className="px-2.5 py-1 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 font-bold flex items-center gap-1"
                  >
                    <AlertTriangle className="w-3 h-3" />
                    <span>Delete Private Entries</span>
                  </button>
                  <button
                    type="button"
                    data-testid="wipe-all-life-btn"
                    onClick={() => handleWipePrivateData('all_life')}
                    className="px-2.5 py-1 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-500 font-bold"
                  >
                    Delete All Life Records
                  </button>
                </div>
              </div>

              {lifeEntries.length === 0 ? (
                <p className="text-xs font-sans text-slate-400 py-4">
                  No personal life events logged yet. Add events, power outages, relationship commitments, or exam periods so the Mentor adapts around your real life.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {lifeEntries.map((entry) => (
                    <div
                      key={entry._id}
                      data-testid={`life-entry-card-${entry._id}`}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-400">{entry.date}</span>
                          <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-500 text-[10px] font-bold uppercase">
                            {LIFE_CATEGORY_LABELS[entry.category] || entry.category}
                          </span>
                          {entry.isPrivate && (
                            <span
                              data-testid="private-badge"
                              className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold flex items-center gap-1"
                            >
                              <Lock className="w-2.5 h-2.5" />
                              Private (Excluded from AI)
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-slate-900 dark:text-white font-sans">
                          {entry.title}
                        </p>
                        {entry.notes && (
                          <p className="text-[11px] text-slate-500 font-sans">{entry.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleEntryPrivacy(entry)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-amber-500"
                          title={entry.isPrivate ? 'Make visible to Mentor' : 'Mark private (hide from AI)'}
                        >
                          {entry.isPrivate ? (
                            <Lock className="w-3.5 h-3.5 text-amber-500" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLifeEntry(entry._id)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-500"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
