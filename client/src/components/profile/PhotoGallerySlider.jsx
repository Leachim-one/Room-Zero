import React, { useState } from 'react';
import {
  Camera,
  Upload,
  Eye,
  EyeOff,
  Trash2,
  Lock,
  ShieldCheck,
  Sparkles,
  Layers,
  ArrowRight,
  Info,
  Calendar,
} from 'lucide-react';
import { DEFAULT_TIMEZONE, formatLocalDateKey } from '../../utils/liveClock';
import SecurePhotoImage from './SecurePhotoImage.jsx';

export const PhotoGallerySlider = ({
  photos = [],
  onUploadPhoto,
  onDeletePhoto,
  onTogglePhotoConsent,
  onAnalyzePhoto,
  analyzingPhotoId = null,
  isUploading = false,
}) => {
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [revealedPhotos, setRevealedPhotos] = useState({});
  const [compareRevealed, setCompareRevealed] = useState(false);
  const [selectedPhotoType, setSelectedPhotoType] = useState('progress');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoDate, setPhotoDate] = useState(() => formatLocalDateKey(Date.now(), DEFAULT_TIMEZONE));
  const [allowGroq, setAllowGroq] = useState(false);

  // Before/After comparison state
  const [compareCurrentId, setCompareCurrentId] = useState(null);
  const [compareProgressId, setCompareProgressId] = useState(null);
  const [sliderPos, setSliderPos] = useState(50); // 0 to 100%

  const toggleReveal = (id) => {
    setRevealedPhotos((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const currentPhotos = photos.filter((p) => p.photoType === 'current');
  const goalPhotos = photos.filter((p) => p.photoType === 'goal');
  const progressPhotos = photos.filter((p) => p.photoType === 'progress');

  // Baseline photo & compare photo for comparison
  const baselinePhoto =
    photos.find((p) => p._id === compareCurrentId) ||
    currentPhotos[0] ||
    photos[photos.length - 1];
  const activeComparePhoto =
    photos.find((p) => p._id === compareProgressId) ||
    progressPhotos[0] ||
    (photos.length > 1 ? photos.find((p) => p._id !== baselinePhoto?._id) || photos[0] : null);

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!photoFile) return;

    const formData = new FormData();
    formData.append('photo', photoFile);
    formData.append('photoType', selectedPhotoType);
    formData.append('caption', photoCaption);
    formData.append('date', photoDate);
    formData.append('allowGroqAnalysis', String(allowGroq));

    await onUploadPhoto(formData);

    setPhotoFile(null);
    setPhotoCaption('');
    setAllowGroq(false);
    setShowUploadModal(false);
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6">
      {/* Header & Privacy Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <h3 className="font-bold text-lg flex items-center gap-2 text-[var(--text-primary)] font-display">
            <Camera className="w-5 h-5 text-[var(--accent)] shrink-0" />
            Private Visual Check-In Vault
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Auth-gated storage • EXIF stripped automatically • Blurred by default with tap-to-reveal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowUploadModal(true)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm flex items-center gap-2 transition-colors self-start sm:self-auto shrink-0"
        >
          <Upload className="w-4 h-4" />
          Add Photo
        </button>
      </div>

      {/* Privacy Guarantee Pill */}
      <div className="p-3.5 rounded-xl bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)] text-xs flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        <span className="leading-relaxed">
          <strong>Privacy Safeguard Active:</strong> Your photos are never stored in public web folders. All GPS & EXIF metadata is deleted before saving. No photo is analyzed by Groq without your explicit per-photo opt-in.
        </span>
      </div>

      {/* Before / After Interactive Comparison Slider */}
      {baselinePhoto && activeComparePhoto && baselinePhoto._id !== activeComparePhoto._id && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-sm text-[var(--text-primary)] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--accent)] shrink-0" />
              Before & After Visual Progress Comparison
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                data-testid="compare-reveal-btn"
                onClick={() => setCompareRevealed((prev) => !prev)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 hover:border-[var(--accent)] transition-colors"
              >
                {compareRevealed ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Blur Comparison
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[var(--accent)]" /> Reveal Comparison
                  </>
                )}
              </button>
              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                {sliderPos}% split
              </span>
            </div>
          </div>

          {photos.length >= 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span className="font-semibold shrink-0">Baseline:</span>
                <select
                  value={baselinePhoto._id}
                  onChange={(e) => setCompareCurrentId(e.target.value)}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  {photos.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.photoType} — {p.date} {p.caption ? `(${p.caption})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span className="font-semibold shrink-0">Compare:</span>
                <select
                  value={activeComparePhoto._id}
                  onChange={(e) => setCompareProgressId(e.target.value)}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  {photos.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.photoType} — {p.date} {p.caption ? `(${p.caption})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div className="relative w-full h-80 sm:h-96 rounded-xl overflow-hidden bg-black select-none">
            {/* After (Right / Base Image) */}
            <SecurePhotoImage
              src={activeComparePhoto.streamUrl}
              alt="After Check-in"
              className={`absolute inset-0 w-full h-full object-cover transition-all duration-300 ${
                compareRevealed ? '' : 'blur-xl scale-105 opacity-75'
              }`}
            />
            <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-black/75 text-white text-xs font-mono font-medium backdrop-blur-sm z-10">
              {activeComparePhoto.photoType === 'goal'
                ? 'Goal (Inspiration Only)'
                : `Progress (${activeComparePhoto.date})`}
            </div>

            {/* Before (Left / Clipped full-bleed layer via clipPath to avoid squishing) */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            >
              <SecurePhotoImage
                src={baselinePhoto.streamUrl}
                alt="Baseline Check-in"
                className={`absolute inset-0 w-full h-full object-cover transition-all duration-300 ${
                  compareRevealed ? '' : 'blur-xl scale-105 opacity-75'
                }`}
              />
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/75 text-white text-xs font-mono font-medium backdrop-blur-sm z-10">
                Baseline ({baselinePhoto.date})
              </div>
            </div>

            {/* Draggable Divider Handle */}
            <div
              className="absolute inset-y-0 w-1 bg-white shadow-2xl z-20 cursor-ew-resize flex items-center justify-center"
              style={{ left: `${sliderPos}%` }}
            >
              <div className="w-8 h-8 rounded-full bg-white text-neutral-900 shadow-lg flex items-center justify-center text-xs font-bold border border-neutral-300">
                ↔
              </div>
            </div>

            {/* Range Input Overlay */}
            <input
              type="range"
              min="0"
              max="100"
              value={sliderPos}
              onChange={(e) => setSliderPos(Number(e.target.value))}
              className="absolute inset-0 opacity-0 cursor-ew-resize w-full h-full z-30"
            />
          </div>
        </div>
      )}

      {/* Photo Categories Grid */}
      <div className="space-y-4">
        {photos.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-muted)] space-y-2">
            <Camera className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
            <p>No photos uploaded yet. Tap "Add Photo" above to upload your baseline or progress photos.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {photos.map((photo) => {
              const isRevealed = Boolean(revealedPhotos[photo._id]);

              return (
                <div
                  key={photo._id}
                  className="rounded-2xl border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-surface)] flex flex-col"
                >
                  {/* Photo Display with Blur by Default */}
                  <div className="relative aspect-[4/5] bg-black overflow-hidden group">
                    <SecurePhotoImage
                      src={photo.streamUrl}
                      alt={photo.caption || 'Physique Check-in'}
                      className={`w-full h-full object-cover transition-all duration-300 ${
                        isRevealed ? 'filter-none' : 'blur-xl scale-110 opacity-70'
                      }`}
                    />

                    {/* Reveal / Blur Overlay Button */}
                    <button
                      type="button"
                      onClick={() => toggleReveal(photo._id)}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-white bg-black/30 hover:bg-black/40 transition-colors z-10"
                    >
                      {isRevealed ? (
                        <span className="px-3 py-1.5 rounded-xl bg-black/70 text-xs font-semibold backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
                          <EyeOff className="w-3.5 h-3.5" /> Blur Photo
                        </span>
                      ) : (
                        <span className="px-3 py-2 rounded-xl bg-black/75 text-xs font-semibold backdrop-blur-md shadow-lg flex items-center gap-2">
                          <Eye className="w-4 h-4 text-[var(--accent)]" /> Tap to Reveal
                        </span>
                      )}
                    </button>

                    {/* Tag badge */}
                    <div className="absolute top-2.5 left-2.5 z-20">
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-semibold capitalize ${
                          photo.photoType === 'current'
                            ? 'bg-black/80 text-white border border-white/20'
                            : photo.photoType === 'goal'
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'bg-[var(--success)] text-[var(--accent-fg)]'
                        }`}
                      >
                        {photo.photoType === 'goal' ? 'Goal (Inspiration Only)' : photo.photoType}
                      </span>
                    </div>

                    {/* Date badge */}
                    <div className="absolute top-2.5 right-2.5 z-20">
                      <span className="px-2 py-0.5 rounded-md bg-black/75 text-white text-xs font-mono tabular-nums backdrop-blur-sm">
                        {photo.date}
                      </span>
                    </div>
                  </div>

                  {/* Photo Card Details & Actions */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3 bg-[var(--bg-surface)]">
                    <div>
                      {photo.caption ? (
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {photo.caption}
                        </p>
                      ) : (
                        <p className="text-xs text-[var(--text-muted)] italic">No notes attached</p>
                      )}
                    </div>

                    {photo.visualObservation?.postureAndSymmetryNotes?.length > 0 && (
                      <div
                        data-testid="photo-observation-box"
                        className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-[var(--accent)]">
                            Trainer Visual Check
                          </span>
                          <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)]">
                            {String(photo.visualObservation.provider || '').startsWith('gemini') ? 'Gemini Vision' : 'Posture Engine'}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                          {Array.isArray(photo.visualObservation.postureAndSymmetryNotes)
                            ? photo.visualObservation.postureAndSymmetryNotes.join(' • ')
                            : photo.visualObservation.postureAndSymmetryNotes}
                        </p>
                        {Array.isArray(photo.visualObservation.suggestedFocusMuscles) &&
                          photo.visualObservation.suggestedFocusMuscles.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {photo.visualObservation.suggestedFocusMuscles.map((muscle) => (
                                <span
                                  key={muscle}
                                  className="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)] capitalize"
                                >
                                  Focus: {muscle}
                                </span>
                              ))}
                            </div>
                          )}
                        {photo.visualObservation.coachingTip && (
                          <p className="text-xs font-medium text-[var(--text-primary)]">
                            Cue: {photo.visualObservation.coachingTip}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
                      {onTogglePhotoConsent ? (
                        <button
                          type="button"
                          data-testid={`photo-consent-toggle-${photo._id}`}
                          onClick={() => onTogglePhotoConsent(photo._id, !photo.allowGroqAnalysis)}
                          className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                            photo.allowGroqAnalysis
                              ? 'bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)]'
                              : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
                          }`}
                          title="Toggle per-photo opt-in for Gemini Free-Tier visual posture check"
                        >
                          {photo.allowGroqAnalysis ? 'Visual Check Opt-In' : 'Private (No AI)'}
                        </button>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">
                          {photo.allowGroqAnalysis ? 'AI Opt-in Active' : 'Private (No AI)'}
                        </span>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        {photo.allowGroqAnalysis && onAnalyzePhoto && (
                          <button
                            type="button"
                            data-testid={`photo-analyze-btn-${photo._id}`}
                            disabled={analyzingPhotoId === photo._id}
                            onClick={() => onAnalyzePhoto(photo._id)}
                            className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] disabled:opacity-50 transition-colors"
                          >
                            {analyzingPhotoId === photo._id ? 'Checking...' : 'Trainer Check'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setCompareProgressId(photo._id)}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
                        >
                          Compare
                        </button>
                        {onDeletePhoto && (
                          <button
                            type="button"
                            onClick={() => onDeletePhoto(photo._id)}
                            aria-label="Delete photo"
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors"
                            title="Delete photo"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Photo Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-4">
            <h4 className="font-bold text-base text-[var(--text-primary)] flex items-center gap-2 font-display">
              <Upload className="w-4 h-4 text-[var(--accent)]" /> Upload Private Photo
            </h4>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-[var(--text-secondary)]">
                  Photo Type
                </label>
                <div className="grid grid-cols-3 gap-2 mt-1.5">
                  {[
                    { id: 'current', label: 'Current' },
                    { id: 'progress', label: 'Progress' },
                    { id: 'goal', label: 'Goal (Inspo)' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedPhotoType(t.id)}
                      className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        selectedPhotoType === t.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {selectedPhotoType === 'goal' && (
                  <p className="text-xs text-[var(--text-secondary)] mt-1.5">
                    The goal photo is saved purely as your personal inspiration reference.
                  </p>
                )}
              </div>

              <div>
                <label className="text-sm font-medium text-[var(--text-secondary)]">
                  Select Image File (Max 5MB • JPEG, PNG, WebP)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files[0] || null)}
                  className="w-full min-h-[44px] mt-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-base"
                  required
                />
              </div>

              <div>
                <label className="text-sm font-medium text-[var(--text-secondary)]">
                  Date
                </label>
                <input
                  type="date"
                  value={photoDate}
                  onChange={(e) => setPhotoDate(e.target.value)}
                  className="w-full min-h-[44px] mt-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-base font-mono tabular-nums"
                  required
                />
              </div>

              <div>
                <label className="text-sm font-medium text-[var(--text-secondary)]">
                  Caption / Notes (optional)
                </label>
                <input
                  type="text"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="e.g. Month 1 front check-in, neutral lighting"
                  maxLength={100}
                  className="w-full min-h-[44px] mt-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-base"
                />
              </div>

              {/* Per-Photo Opt-In Safeguard */}
              <label className="min-h-[44px] flex items-start gap-2.5 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowGroq}
                  onChange={(e) => setAllowGroq(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[var(--border-default)] accent-[var(--accent)]"
                />
                <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  <strong className="text-[var(--text-primary)]">Opt-in:</strong> Allow Mentor to reference this photo for posture coaching. (We never estimate body fat or rate your physique).
                </span>
              </label>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-sm font-semibold hover:bg-[var(--bg-surface)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!photoFile || isUploading}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold disabled:opacity-50 transition-colors"
                >
                  {isUploading ? 'Stripping EXIF & Uploading...' : 'Upload Securely'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PhotoGallerySlider;
