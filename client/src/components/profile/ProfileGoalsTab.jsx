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
import { privacyScreen } from '../../platform';

export const ProfileGoalsTab = ({ onProfileUpdated }) => {
  useEffect(() => {
    privacyScreen.enable().catch(() => {});
    return () => {
      privacyScreen.disable().catch(() => {});
    };
  }, []);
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
      <div className="p-10 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center text-sm text-[var(--text-muted)] animate-pulse">
        Loading trainee profile and timeline engine...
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
      <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-[var(--text-primary)] font-display">
                  Trainee Profile & Blueprint
                </h2>
                {profile.onboardingCompleted ? (
                  <span className="px-2.5 py-0.5 rounded-lg bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)] text-xs font-semibold">
                    Profile Active
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-lg bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning)] text-xs font-semibold">
                    Onboarding Pending
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Primary Goal:{' '}
                <strong className="text-[var(--text-secondary)] capitalize">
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
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm flex items-center gap-2 transition-colors self-start sm:self-auto shrink-0"
          >
            <Edit3 className="w-4 h-4" />
            Edit Profile / Wizard
          </button>
        </div>

        {/* Quick Stat Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div className="text-xs font-medium text-[var(--text-muted)]">
              Current Weight
            </div>
            <div className="text-lg font-bold tabular-nums text-[var(--text-primary)] mt-1">
              {toDisplayWeight(profile.weight)} {weightUnit}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div className="text-xs font-medium text-[var(--text-muted)]">
              Height & Age
            </div>
            <div className="text-lg font-bold tabular-nums text-[var(--text-primary)] mt-1">
              {toDisplayHeight(profile.height)} {heightUnit} • {profile.age} yrs
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div className="text-xs font-medium text-[var(--text-muted)]">
              Target Weight
            </div>
            <div className="text-lg font-bold tabular-nums text-[var(--text-primary)] mt-1">
              {profile.targetWeight
                ? `${toDisplayWeight(profile.targetWeight)} ${weightUnit}`
                : 'Not Set'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div className="text-xs font-medium text-[var(--text-muted)]">
              Preferred Units
            </div>
            <div className="text-lg font-bold text-[var(--text-primary)] mt-1 capitalize">
              {profile.units || 'metric'}
            </div>
          </div>
        </div>

        {/* Focus Areas & Limitations Chips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          {/* Focus Areas */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[var(--accent)]" />
              Focus Areas
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profile.focusAreas?.map((fa) => (
                <span
                  key={fa}
                  className="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-medium capitalize"
                >
                  {fa}
                </span>
              ))}
            </div>
          </div>

          {/* Joint Limitations / Injuries */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[var(--warning)]" />
              Filtered Joint Limitations
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profile.injuries && profile.injuries.length > 0 ? (
                profile.injuries.map((inj) => (
                  <span
                    key={inj}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning)] text-xs font-medium capitalize"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>{inj} Filtered</span>
                  </span>
                ))
              ) : (
                <span className="text-xs text-[var(--text-muted)] italic">No movement limitations logged</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* R8 Lean Athletic Physique Blueprint & Monthly Circumference Measurements */}
      <div
        data-testid="physique-measurements-card"
        className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="w-5 h-5 text-[var(--accent)] shrink-0" />
              <h3 className="text-lg font-bold text-[var(--text-primary)] font-display">
                {physiqueAssessment?.archetypeName || 'Lean Athletic V-Taper Blueprint'}
              </h3>
              <span
                data-testid="physique-active-milestone"
                className="px-2.5 py-0.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-semibold"
              >
                {physiqueAssessment?.activeMilestone?.title || 'Milestone 1: Structural Posture & Core Control'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
              {physiqueAssessment?.tagline ||
                'Low-bulk athletic definition: broad deltoids, V-taper lats, defined upper chest & arms, and visible core control.'}
            </p>
          </div>
        </div>

        {physiqueAssessment?.safetyWarning && (
          <div
            data-testid="physique-health-floor-warning"
            className="p-3.5 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning)] text-xs flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{physiqueAssessment.safetyWarning}</span>
          </div>
        )}

        {/* Current vs Target Proportion Ratios */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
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
              className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
            >
              <div className="text-xs font-medium text-[var(--text-muted)]">{r.label}</div>
              <div className="text-base font-bold tabular-nums text-[var(--text-primary)] mt-1">
                {r.cur ?? '—'}{' '}
                <span className="text-xs font-normal text-[var(--text-muted)]">/ {r.target}</span>
              </div>
            </div>
          ))}
        </div>

        {/* System Priority Muscle Groups */}
        {physiqueAssessment?.priorityMuscles?.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Priority Muscle Allocation (2+ sessions per week)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {physiqueAssessment.priorityMuscles.slice(0, 6).map((pm, idx) => (
                <span
                  key={pm.muscle}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium tabular-nums capitalize ${
                    idx < 3
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  #{idx + 1} {pm.muscle} ({pm.recommendedSetsRange})
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Monthly Circumference Logger Form */}
        <form onSubmit={handleLogMeasurements} className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              Log Monthly Circumference Measurements ({heightUnit})
            </span>
            <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
              Latest: Waist {toDisplayMeasure(profile.measurements?.waistCm)} • Shoulders{' '}
              {toDisplayMeasure(profile.measurements?.shouldersCm)} • Chest{' '}
              {toDisplayMeasure(profile.measurements?.chestCm)} • Arm{' '}
              {toDisplayMeasure(profile.measurements?.upperArmCm)} {heightUnit}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            {[
              { key: 'waist', label: `Waist (${heightUnit})`, placeholder: isImperial ? '30' : '76' },
              { key: 'shoulders', label: `Shoulders (${heightUnit})`, placeholder: isImperial ? '45' : '114' },
              { key: 'chest', label: `Chest (${heightUnit})`, placeholder: isImperial ? '39' : '99' },
              { key: 'upperArm', label: `Upper Arm (${heightUnit})`, placeholder: isImperial ? '14' : '35' },
              { key: 'thigh', label: `Thigh (${heightUnit})`, placeholder: isImperial ? '21' : '54' },
            ].map((f) => (
              <label key={f.key} className="space-y-1">
                <span className="text-xs text-[var(--text-muted)] block">{f.label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  data-testid={`measurement-input-${f.key}`}
                  value={measurementInputs[f.key]}
                  onChange={(e) =>
                    setMeasurementInputs((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                  placeholder={f.placeholder}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-base tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {physiqueAssessment?.geneticDisclaimer ||
                'Every frame has unique clavicle width and muscle insertions. Ratios guide your personal training allocation — never body comparisons.'}
            </p>
            <button
              type="submit"
              data-testid="save-measurements-btn"
              disabled={isSaving}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold shrink-0 disabled:opacity-50 transition-colors"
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
