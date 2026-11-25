import React, { useState } from 'react';
import {
  Compass,
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  Target,
  ShieldAlert,
  Scale,
  Calendar,
  Zap,
  Flame,
  Activity,
  Heart,
  Sparkles,
} from 'lucide-react';
import BodyAreaPicker from './BodyAreaPicker.jsx';

const GOAL_OPTIONS = [
  {
    id: 'superhuman',
    title: 'Superhuman (White Room)',
    subtitle: 'The complete athletic protocol: strength, endurance, power, mobility & balance',
    icon: Flame,
    color: 'from-orange-500 to-amber-600',
  },
  {
    id: 'strength_calisthenics',
    title: 'Strength & Calisthenics Skills',
    subtitle: 'Master bodyweight levers, hollow-body holds, strict pushups & pull mastery',
    icon: Zap,
    color: 'from-blue-500 to-indigo-600',
  },
  {
    id: 'lose_weight',
    title: 'Lose Weight & Fat Reduction',
    subtitle: 'Preserve dense functional muscle while systematically reducing adipose tissue',
    icon: Scale,
    color: 'from-emerald-500 to-teal-600',
  },
  {
    id: 'lean_bulk',
    title: 'Lean Bulk',
    subtitle: 'Controlled surplus prioritizing calisthenic muscle density with minimal fat gain',
    icon: Target,
    color: 'from-amber-500 to-yellow-600',
  },
  {
    id: 'bulk',
    title: 'Bulk & Maximum Mass',
    subtitle: 'High-density calisthenic power and structural hypertrophy',
    icon: Activity,
    color: 'from-red-500 to-rose-600',
  },
  {
    id: 'improve_cardio',
    title: 'Improve Cardio & Endurance',
    subtitle: 'Elevate work capacity, conditioning resilience, and aerobic threshold',
    icon: Heart,
    color: 'from-pink-500 to-rose-500',
  },
];

export const OnboardingWizardModal = ({
  initialProfile = {},
  onSaveProfile,
  onClose,
  isSaving = false,
}) => {
  const [step, setStep] = useState(1);

  const initialUnits = initialProfile.units || 'metric';
  const cmToInches = (cm) => (cm ? Math.round((Number(cm) / 2.54) * 10) / 10 : '');
  const inchesToCm = (inch) => (inch ? Math.round(Number(inch) * 2.54 * 10) / 10 : '');
  const kgToLbs = (kg) => (kg ? Math.round(Number(kg) * 2.20462 * 10) / 10 : '');
  const lbsToKg = (lbs) => (lbs ? Math.round((Number(lbs) / 2.20462) * 10) / 10 : '');

  // Form State (inputs are displayed in active unit, saved normalized to metric kg/cm)
  const [units, setUnits] = useState(initialUnits);
  const [age, setAge] = useState(initialProfile.age || 25);
  const [sex, setSex] = useState(initialProfile.sex || 'prefer_not_to_say');
  const [height, setHeight] = useState(
    initialProfile.height
      ? initialUnits === 'imperial'
        ? cmToInches(initialProfile.height)
        : initialProfile.height
      : 175
  );
  const [weight, setWeight] = useState(
    initialProfile.weight
      ? initialUnits === 'imperial'
        ? kgToLbs(initialProfile.weight)
        : initialProfile.weight
      : 72
  );

  const [activityLevel, setActivityLevel] = useState(initialProfile.activityLevel || 'moderate');
  const [trainingExperience, setTrainingExperience] = useState(initialProfile.trainingExperience || 'beginner');
  const [daysPerWeek, setDaysPerWeek] = useState(initialProfile.daysPerWeek || 4);
  const [minutesPerSession, setMinutesPerSession] = useState(initialProfile.minutesPerSession || 35);

  const [injuries, setInjuries] = useState(initialProfile.injuries || []);
  const [injuryNotes, setInjuryNotes] = useState(initialProfile.injuryNotes || '');
  const [dietaryPreferences, setDietaryPreferences] = useState(
    initialProfile.dietaryPreferences?.join(', ') || 'Omnivore, High Protein'
  );
  const [allergies, setAllergies] = useState(initialProfile.allergies?.join(', ') || '');

  const [primaryGoal, setPrimaryGoal] = useState(initialProfile.primaryGoal || 'superhuman');
  const [targetWeight, setTargetWeight] = useState(
    initialProfile.targetWeight
      ? initialUnits === 'imperial'
        ? kgToLbs(initialProfile.targetWeight)
        : initialProfile.targetWeight
      : ''
  );
  const [focusAreas, setFocusAreas] = useState(
    initialProfile.focusAreas || ['chest', 'arms', 'abs', 'back', 'legs']
  );

  const isImperial = units === 'imperial';
  const weightUnit = isImperial ? 'lbs' : 'kg';
  const heightUnit = isImperial ? 'inches' : 'cm';

  const switchUnits = (nextUnit) => {
    if (nextUnit === units) return;
    if (nextUnit === 'imperial') {
      setHeight((prev) => (prev ? cmToInches(prev) : prev));
      setWeight((prev) => (prev ? kgToLbs(prev) : prev));
      setTargetWeight((prev) => (prev ? kgToLbs(prev) : prev));
    } else {
      setHeight((prev) => (prev ? inchesToCm(prev) : prev));
      setWeight((prev) => (prev ? lbsToKg(prev) : prev));
      setTargetWeight((prev) => (prev ? lbsToKg(prev) : prev));
    }
    setUnits(nextUnit);
  };

  const handleNext = () => {
    if (step < 4) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleFinish = async () => {
    const payload = {
      units,
      age: Number(age),
      sex,
      height: isImperial ? inchesToCm(height) : Number(height),
      weight: isImperial ? lbsToKg(weight) : Number(weight),
      activityLevel,
      trainingExperience,
      daysPerWeek: Number(daysPerWeek),
      minutesPerSession: Number(minutesPerSession),
      injuries,
      injuryNotes,
      dietaryPreferences: dietaryPreferences
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      allergies: allergies
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      primaryGoal,
      targetWeight: targetWeight ? (isImperial ? lbsToKg(targetWeight) : Number(targetWeight)) : null,
      focusAreas,
      onboardingCompleted: true,
    };

    await onSaveProfile(payload);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fadeIn">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Wizard Header & Progress Steps */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-orange-600 text-white text-[11px] font-bold">
                Step {step} of 4
              </span>
              <span className="text-xs text-slate-400 font-medium">Everything is editable later</span>
            </div>
            <h3 className="font-black text-xl text-slate-900 dark:text-white mt-1">
              {step === 1 && 'Biometrics & Units'}
              {step === 2 && 'Training Cadence & Experience'}
              {step === 3 && 'Limitations & Dietary Context'}
              {step === 4 && 'Goals & Focus Areas'}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wizard Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* STEP 1: Biometrics & Units */}
          {step === 1 && (
            <div className="space-y-5 animate-fadeIn">
              {/* Unit Toggle */}
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Preferred Units (Default: Metric kg/cm)
                </label>
                <div className="grid grid-cols-2 gap-3 mt-1.5">
                  <button
                    type="button"
                    onClick={() => switchUnits('metric')}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                      units === 'metric'
                        ? 'border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    Metric (kg / cm)
                  </button>
                  <button
                    type="button"
                    onClick={() => switchUnits('imperial')}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                      units === 'imperial'
                        ? 'border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    Imperial (lbs / inches)
                  </button>
                </div>
              </div>

              {/* Age & Sex */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Age
                  </label>
                  <input
                    type="number"
                    min="13"
                    max="120"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full mt-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Sex (Optional: used only for formulas)
                  </label>
                  <select
                    value={sex}
                    onChange={(e) => setSex(e.target.value)}
                    className="w-full mt-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
                  >
                    <option value="prefer_not_to_say">Prefer not to say</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
              </div>

              {/* Height & Weight */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Height ({heightUnit})
                  </label>
                  <input
                    type="number"
                    value={height}
                    onChange={(e) => setHeight(e.target.value)}
                    className="w-full mt-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Baseline Weight ({weightUnit})
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    className="w-full mt-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Training Cadence & Experience */}
          {step === 2 && (
            <div className="space-y-5 animate-fadeIn">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Calisthenics Training Experience
                </label>
                <div className="grid grid-cols-3 gap-3 mt-1.5">
                  {[
                    { id: 'beginner', label: 'Beginner', desc: 'Starting out or < 6 months bodyweight' },
                    { id: 'intermediate', label: 'Intermediate', desc: 'Can perform 10+ pushups & clean squats' },
                    { id: 'advanced', label: 'Advanced', desc: 'Experienced in pistol squats, levers, dips' },
                  ].map((exp) => (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => setTrainingExperience(exp.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        trainingExperience === exp.id
                          ? 'border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="font-bold text-xs capitalize">{exp.label}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">{exp.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Daily Activity Level
                </label>
                <select
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value)}
                  className="w-full mt-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
                >
                  <option value="sedentary">Sedentary (desk work, minimal daily steps)</option>
                  <option value="light">Lightly Active (moderate walking, light movement)</option>
                  <option value="moderate">Moderately Active (standard daily internship / active work)</option>
                  <option value="very_active">Very Active (heavy physical movement, physical labor)</option>
                  <option value="athlete">High Athlete (double-session training)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Days Available Per Week (1 - 7)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="7"
                    value={daysPerWeek}
                    onChange={(e) => setDaysPerWeek(e.target.value)}
                    className="w-full mt-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Recommended: 4-5 days with at least 1 mandatory rest day.</p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Target Minutes Per Session
                  </label>
                  <input
                    type="number"
                    min="15"
                    max="120"
                    value={minutesPerSession}
                    onChange={(e) => setMinutesPerSession(e.target.value)}
                    className="w-full mt-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Typical Room Zero chamber: 30-35 min condensed, 45 min deep.</p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Limitations & Dietary Context */}
          {step === 3 && (
            <div className="space-y-5 animate-fadeIn">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Joint Limitations & Injuries (Used strictly to filter out stressing exercises)
                </label>
                <div className="mt-2">
                  <BodyAreaPicker
                    mode="limitations"
                    selected={injuries}
                    onChange={setInjuries}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Injury Details / Context (Free text)
                </label>
                <input
                  type="text"
                  value={injuryNotes}
                  onChange={(e) => setInjuryNotes(e.target.value)}
                  placeholder="e.g. Mild right wrist strain under deep extension, prefer pushup bars or fist placement"
                  className="w-full mt-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Dietary Preferences
                  </label>
                  <input
                    type="text"
                    value={dietaryPreferences}
                    onChange={(e) => setDietaryPreferences(e.target.value)}
                    placeholder="e.g. Omnivore, High Protein, Mediterranean"
                    className="w-full mt-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Food Allergies & Sensitivities
                  </label>
                  <input
                    type="text"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="e.g. Peanuts, lactose, shellfish (or none)"
                    className="w-full mt-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Goals & Focus Areas */}
          {step === 4 && (
            <div className="space-y-5 animate-fadeIn">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Select Primary Transformation Goal
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2">
                  {GOAL_OPTIONS.map((g) => {
                    const isSelected = primaryGoal === g.id;
                    const Icon = g.icon;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setPrimaryGoal(g.id)}
                        className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                          isSelected
                            ? 'border-orange-500 bg-orange-500/10 text-orange-900 dark:text-orange-200 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl bg-gradient-to-br ${g.color} text-white flex items-center justify-center shrink-0 shadow-sm`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="space-y-0.5">
                          <div className="font-bold text-sm">{g.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                            {g.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Target Weight ({weightUnit}) (Optional)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={targetWeight}
                  onChange={(e) => setTargetWeight(e.target.value)}
                  placeholder={`e.g. ${isImperial ? '165' : '75'}`}
                  className="w-full mt-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Body-Map Focus Areas (Select muscle groups to emphasize)
                </label>
                <div className="mt-2">
                  <BodyAreaPicker
                    mode="focus"
                    selected={focusAreas}
                    onChange={setFocusAreas}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer Navigation */}
        <div className="p-4 sm:p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
          >
            Skip for Now
          </button>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={handleBack}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow-sm flex items-center gap-1.5"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleFinish}
                className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow-sm flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" /> {isSaving ? 'Saving...' : 'Save & Finish'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingWizardModal;
