import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import {
  User,
  Settings,
  Scale,
  Calendar,
  Compass,
  Camera,
  ShieldAlert,
  Flame,
  Target,
  Edit3,
  CheckCircle2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import WeightLogChart from './WeightLogChart.jsx';
import PhotoGallerySlider from './PhotoGallerySlider.jsx';
import TimelineEstimatorView from './TimelineEstimatorView.jsx';
import OnboardingWizardModal from './OnboardingWizardModal.jsx';

export const ProfileGoalsTab = ({ onProfileUpdated }) => {
  const toast = useToast();
  const [profileData, setProfileData] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [analyzingPhotoId, setAnalyzingPhotoId] = useState(null);
  const [showWizard, setShowWizard] = useState(false);
  const [measurementInputs, setMeasurementInputs] = useState({
    waist: '',
    shoulders: '',
    chest: '',
    upperArm: '',
    thigh: '',
    note: '',
  });

  // Fetch full profile and photos
  const fetchProfileAndPhotos = async () => {
    try {
      setIsLoading(true);
      const [profileRes, photosRes] = await Promise.all([
        api.get('/bodyweight/profile'),
        api.get('/bodyweight/profile/photos'),
      ]);

      setProfileData(profileRes.data.data);
      setPhotos(photosRes.data.data || []);
      if (onProfileUpdated) onProfileUpdated(profileRes.data.data?.profile);
    } catch (err) {
      console.error('[ProfileGoalsTab] Fetch error:', err);
      toast.error('Failed to load profile details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfileAndPhotos();
  }, []);

  // Save profile updates from wizard or settings
  const handleSaveProfile = async (updatedFields) => {
    try {
      setIsSaving(true);
      const res = await api.put('/bodyweight/profile', updatedFields);
      setProfileData(res.data.data);
      toast.success('Profile and timeline updated.');
      if (onProfileUpdated) onProfileUpdated(res.data.data.profile);
    } catch (err) {
      toast.error(err.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  // Log weight
  const handleLogWeight = async (logData) => {
    try {
      setIsSaving(true);
      const res = await api.post('/bodyweight/profile/weight', logData);
      setProfileData(res.data.data);
      if (onProfileUpdated) onProfileUpdated(res.data.data?.profile);
      toast.success('Weight logged! 7-Day moving average updated.');
    } catch (err) {
      toast.error(err.message || 'Failed to log weight.');
    } finally {
      setIsSaving(false);
    }
  };

  // Delete weight log
  const handleDeleteWeightLog = async (logId) => {
    try {
      const res = await api.delete(`/bodyweight/profile/weight/${logId}`);
      setProfileData(res.data.data);
      if (onProfileUpdated) onProfileUpdated(res.data.data?.profile);
      toast.success('Weight log removed.');
    } catch (err) {
      toast.error(err.message || 'Failed to delete weight log.');
    }
  };

  // Upload private photo
  const handleUploadPhoto = async (formData) => {
    try {
      setIsUploadingPhoto(true);
      const res = await api.post('/bodyweight/profile/photos', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Photo uploaded securely (EXIF metadata stripped).');
      fetchProfileAndPhotos();
    } catch (err) {
      toast.error(err.message || 'Failed to upload photo.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Delete private photo
  const handleDeletePhoto = async (photoId) => {
    if (!window.confirm('Delete this photo permanently from private storage?')) return;
    try {
      await api.delete(`/bodyweight/profile/photos/${photoId}`);
      toast.success('Photo removed.');
      setPhotos((prev) => prev.filter((p) => p._id !== photoId));
    } catch (err) {
      toast.error(err.message || 'Failed to delete photo.');
    }
  };

  // Log monthly body circumference measurements
  const handleLogMeasurements = async (e) => {
    e.preventDefault();
    try {
      setIsSaving(true);
      const unit = profileData?.profile?.units || 'metric';
      const res = await api.post('/bodyweight/profile/measurements', {
        ...measurementInputs,
        unit,
      });
      setProfileData(res.data.data);
      if (onProfileUpdated) onProfileUpdated(res.data.data?.profile);
      toast.success('Measurements logged! Proportion gap targets updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to log measurements.');
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle per-photo AI opt-in consent
  const handleTogglePhotoConsent = async (photoId, nextAllow) => {
    try {
      const res = await api.patch(`/bodyweight/profile/photos/${photoId}/consent`, {
        allowGroqAnalysis: nextAllow,
      });
      const d = res.data?.data;
      setPhotos((prev) =>
        prev.map((p) =>
          p._id === photoId
            ? {
                ...p,
                allowGroqAnalysis: Boolean(d?.allowGroqAnalysis),
                visualObservation: d?.visualObservation || null,
              }
            : p
        )
      );
      toast.success(nextAllow ? 'Per-photo Trainer Visual Check enabled.' : 'Per-photo AI consent revoked.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update photo consent.');
    }
  };

  // Run optional Gemini Free-Tier / deterministic trainer visual check on opted-in photo
  const handleAnalyzePhoto = async (photoId) => {
    try {
      setAnalyzingPhotoId(photoId);
      const res = await api.post(`/bodyweight/profile/photos/${photoId}/analyze`);
      const d = res.data?.data;
      setPhotos((prev) =>
        prev.map((p) =>
          p._id === photoId
            ? { ...p, visualObservation: d?.visualObservation || p.visualObservation }
            : p
        )
      );
      toast.success('Trainer posture & focus check ready.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to analyze photo.');
    } finally {
      setAnalyzingPhotoId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="p-12 text-center text-xs text-slate-400 animate-pulse">
        Loading Trainee Profile & Timeline Engine...
      </div>
    );
  }

  const profile = profileData?.profile || {};
  const timeline = profileData?.timeline || null;
  const physiqueAssessment = profileData?.physiqueAssessment || null;
  const isImperial = profile.units === 'imperial';
  const weightUnit = isImperial ? 'lbs' : 'kg';
  const heightUnit = isImperial ? 'in' : 'cm';

  const toDisplayWeight = (kg) => (kg ? (isImperial ? Math.round(kg * 2.20462 * 10) / 10 : kg) : 0);
  const toDisplayHeight = (cm) => (cm ? (isImperial ? Math.round((cm / 2.54) * 10) / 10 : cm) : 0);
  const toDisplayMeasure = (cm) =>
    cm ? (isImperial ? Math.round((cm / 2.54) * 10) / 10 : Math.round(cm * 10) / 10) : '—';

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Overview Profile Bio Header */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 text-white flex items-center justify-center font-black text-xl shadow-md">
              <User className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  Trainee Profile & Blueprint
                </h2>
                {profile.onboardingCompleted ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                    Profile Active
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                    Onboarding Pending
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Primary Goal:{' '}
                <strong className="text-slate-700 dark:text-slate-300 capitalize">
                  {profile.primaryGoal?.replace('_', ' ')}
                </strong>{' '}
                • {profile.daysPerWeek || 4} days/week • {profile.trainingExperience || 'beginner'}{' '}
                experience
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowWizard(true)}
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all self-start sm:self-auto"
          >
            <Edit3 className="w-4 h-4" />
            Edit Profile / Wizard
          </button>
        </div>

        {/* Quick Stat Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Current Weight
            </div>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
              {toDisplayWeight(profile.weight)} {weightUnit}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Height / Age
            </div>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
              {toDisplayHeight(profile.height)} {heightUnit} • {profile.age} yrs
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Target Weight
            </div>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
              {profile.targetWeight
                ? `${toDisplayWeight(profile.targetWeight)} ${weightUnit}`
                : 'Not Set'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Preferred Units
            </div>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5 capitalize">
              {profile.units || 'metric'}
            </div>
          </div>
        </div>

        {/* Focus Areas & Limitations Chips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          {/* Focus Areas */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-orange-500" />
              Focus Areas
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profile.focusAreas?.map((fa) => (
                <span
                  key={fa}
                  className="px-2.5 py-1 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-700 dark:text-orange-300 text-xs font-semibold capitalize"
                >
                  {fa}
                </span>
              ))}
            </div>
          </div>

          {/* Joint Limitations / Injuries */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
              Filtered Joint Limitations
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profile.injuries && profile.injuries.length > 0 ? (
                profile.injuries.map((inj) => (
                  <span
                    key={inj}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-semibold capitalize"
                  >
                    ⚠️ {inj} Filtered
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400 italic">No movement limitations logged</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* R8 Lean Athletic Physique Blueprint & Monthly Circumference Measurements */}
      <div
        data-testid="physique-measurements-card"
        className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="w-5 h-5 text-orange-500" />
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {physiqueAssessment?.archetypeName || 'Lean Athletic V-Taper Blueprint'}
              </h3>
              <span
                data-testid="physique-active-milestone"
                className="px-2.5 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 text-[11px] font-mono font-bold"
              >
                {physiqueAssessment?.activeMilestone?.title || 'Milestone 1: Structural Posture & Core Control'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {physiqueAssessment?.tagline ||
                'Low-bulk athletic definition: broad deltoids, V-taper lats, defined upper chest & arms, and visible core control.'}
            </p>
          </div>
        </div>

        {physiqueAssessment?.safetyWarning && (
          <div
            data-testid="physique-health-floor-warning"
            className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>{physiqueAssessment.safetyWarning}</span>
          </div>
        )}

        {/* Current vs Target Proportion Ratios */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          {[
            {
              key: 'shouldersToWaist',
              label: 'Shoulders : Waist',
              cur: physiqueAssessment?.ratios?.current?.shouldersToWaist,
              target: physiqueAssessment?.ratios?.target?.shouldersToWaist || 1.35,
            },
            {
              key: 'chestToWaist',
              label: 'Chest : Waist',
              cur: physiqueAssessment?.ratios?.current?.chestToWaist,
              target: physiqueAssessment?.ratios?.target?.chestToWaist || 1.18,
            },
            {
              key: 'armToWaist',
              label: 'Upper Arm : Waist',
              cur: physiqueAssessment?.ratios?.current?.armToWaist,
              target: physiqueAssessment?.ratios?.target?.armToWaist || 0.4,
            },
            {
              key: 'thighToWaist',
              label: 'Thigh : Waist',
              cur: physiqueAssessment?.ratios?.current?.thighToWaist,
              target: physiqueAssessment?.ratios?.target?.thighToWaist || 0.64,
            },
          ].map((r) => (
            <div
              key={r.key}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800"
            >
              <div className="text-[10px] font-bold text-slate-400 uppercase">{r.label}</div>
              <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                {r.cur ?? '—'}{' '}
                <span className="text-[11px] font-normal text-slate-400">/ {r.target}</span>
              </div>
            </div>
          ))}
        </div>

        {/* System Priority Muscle Groups */}
        {physiqueAssessment?.priorityMuscles?.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono font-bold uppercase text-slate-500">
              Trainer Brain Priority Muscle Ranking (Auto-Programmed ≥2x/Week)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {physiqueAssessment.priorityMuscles.slice(0, 6).map((pm, idx) => (
                <span
                  key={pm.muscle}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-bold capitalize ${
                    idx < 3
                      ? 'bg-orange-500/15 border-orange-500/30 text-orange-700 dark:text-orange-300'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  #{idx + 1} {pm.muscle} ({pm.recommendedSetsRange})
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Monthly Circumference Logger Form */}
        <form onSubmit={handleLogMeasurements} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300">
              Log Monthly Circumference Measurements ({heightUnit})
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              Latest: Waist {toDisplayMeasure(profile.measurements?.waistCm)} • Shoulders{' '}
              {toDisplayMeasure(profile.measurements?.shouldersCm)} • Chest{' '}
              {toDisplayMeasure(profile.measurements?.chestCm)} • Arm{' '}
              {toDisplayMeasure(profile.measurements?.upperArmCm)} {heightUnit}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs font-mono">
            {[
              { key: 'waist', label: `Waist (${heightUnit})`, placeholder: isImperial ? '30' : '76' },
              { key: 'shoulders', label: `Shoulders (${heightUnit})`, placeholder: isImperial ? '45' : '114' },
              { key: 'chest', label: `Chest (${heightUnit})`, placeholder: isImperial ? '39' : '99' },
              { key: 'upperArm', label: `Upper Arm (${heightUnit})`, placeholder: isImperial ? '14' : '35' },
              { key: 'thigh', label: `Thigh (${heightUnit})`, placeholder: isImperial ? '21' : '54' },
            ].map((f) => (
              <label key={f.key} className="space-y-1">
                <span className="text-[10px] uppercase text-slate-500 block">{f.label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  data-testid={`measurement-input-${f.key}`}
                  value={measurementInputs[f.key]}
                  onChange={(e) =>
                    setMeasurementInputs((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                  placeholder={f.placeholder}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {physiqueAssessment?.geneticDisclaimer ||
                'Every frame has unique clavicle width and muscle insertions. Ratios guide your personal training allocation — never body comparisons.'}
            </p>
            <button
              type="submit"
              data-testid="save-measurements-btn"
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-mono text-xs font-bold shrink-0 disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Measurements'}
            </button>
          </div>
        </form>
      </div>

      {/* Realistic Timeline Estimator & 4-Week Milestones */}
      <TimelineEstimatorView timeline={timeline} units={profile.units} />

      {/* Weight Trend Chart & 7-Day Moving Average */}
      <WeightLogChart
        weightLogs={profile.weightLog || []}
        currentWeight={profile.weight || 72}
        units={profile.units}
        onLogWeight={handleLogWeight}
        onDeleteWeightLog={handleDeleteWeightLog}
        isSubmitting={isSaving}
      />

      {/* Private Visual Progress Photo Vault */}
      <PhotoGallerySlider
        photos={photos}
        onUploadPhoto={handleUploadPhoto}
        onDeletePhoto={handleDeletePhoto}
        onTogglePhotoConsent={handleTogglePhotoConsent}
        onAnalyzePhoto={handleAnalyzePhoto}
        analyzingPhotoId={analyzingPhotoId}
        isUploading={isUploadingPhoto}
      />

      {/* Onboarding Wizard Modal */}
      {showWizard && (
        <OnboardingWizardModal
          initialProfile={profile}
          onSaveProfile={handleSaveProfile}
          onClose={() => setShowWizard(false)}
          isSaving={isSaving}
        />
      )}
    </div>
  );
};

export default ProfileGoalsTab;
