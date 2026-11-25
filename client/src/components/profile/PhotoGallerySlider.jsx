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
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
      {/* Header & Privacy Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-bold text-lg flex items-center gap-2 text-slate-900 dark:text-white">
            <Camera className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            Private Visual Check-In Vault
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Auth-gated storage • EXIF stripped automatically • Blurred by default with tap-to-reveal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowUploadModal(true)}
          className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all self-start sm:self-auto"
        >
          <Upload className="w-4 h-4" />
          Add Photo
        </button>
      </div>

      {/* Privacy Guarantee Pill */}
      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>
          <strong>Privacy Safeguard Active:</strong> Your photos are never stored in public web folders. All GPS & EXIF metadata is deleted before saving. No photo is analyzed by Groq without your explicit per-photo opt-in.
        </span>
      </div>

      {/* Before / After Interactive Comparison Slider */}
      {baselinePhoto && activeComparePhoto && baselinePhoto._id !== activeComparePhoto._id && (
        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-orange-600" />
              Before & After Visual Progress Comparison
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="compare-reveal-btn"
                onClick={() => setCompareRevealed((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:border-orange-500 transition-colors"
              >
                {compareRevealed ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-slate-500" /> Blur Comparison
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-orange-500" /> Reveal Comparison
                  </>
                )}
              </button>
              <span className="text-xs font-mono text-slate-400">
                {sliderPos}% split
              </span>
            </div>
          </div>

          {photos.length >= 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <span className="font-semibold shrink-0">Baseline:</span>
                <select
                  value={baselinePhoto._id}
                  onChange={(e) => setCompareCurrentId(e.target.value)}
                  className="flex-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs"
                >
                  {photos.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.photoType} — {p.date} {p.caption ? `(${p.caption})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <span className="font-semibold shrink-0">Compare:</span>
                <select
                  value={activeComparePhoto._id}
                  onChange={(e) => setCompareProgressId(e.target.value)}
                  className="flex-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs"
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

          <div className="relative w-full h-80 sm:h-96 rounded-xl overflow-hidden bg-slate-900 select-none">
            {/* After (Right / Base Image) */}
            <SecurePhotoImage
              src={activeComparePhoto.streamUrl}
              alt="After Check-in"
              className={`absolute inset-0 w-full h-full object-cover transition-all duration-300 ${
                compareRevealed ? '' : 'blur-xl scale-105 opacity-75'
              }`}
            />
            <div className="absolute top-3 right-3 px-2 py-1 rounded-md bg-black/70 text-white text-[11px] font-mono font-bold backdrop-blur-sm z-10">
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
              <div className="absolute top-3 left-3 px-2 py-1 rounded-md bg-black/70 text-white text-[11px] font-mono font-bold backdrop-blur-sm z-10">
                Baseline ({baselinePhoto.date})
              </div>
            </div>

            {/* Draggable Divider Handle */}
            <div
              className="absolute inset-y-0 w-1 bg-white shadow-2xl z-20 cursor-ew-resize flex items-center justify-center"
              style={{ left: `${sliderPos}%` }}
            >
              <div className="w-7 h-7 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center text-xs font-bold border border-slate-200">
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
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400 space-y-2">
            <Camera className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
            <p>No photos uploaded yet. Tap "Add Photo" above to upload your baseline or progress photos.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {photos.map((photo) => {
              const isRevealed = Boolean(revealedPhotos[photo._id]);
              const isGoal = photo.photoType === 'goal';

              return (
                <div
                  key={photo._id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-900/60 flex flex-col"
                >
                  {/* Photo Display with Blur by Default */}
                  <div className="relative aspect-[4/5] bg-slate-950 overflow-hidden group">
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
                        <span className="px-2.5 py-1 rounded-lg bg-black/60 text-xs font-semibold backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
                          <EyeOff className="w-3.5 h-3.5" /> Blur Photo
                        </span>
                      ) : (
                        <span className="px-3 py-1.5 rounded-xl bg-black/75 text-xs font-bold backdrop-blur-md shadow-lg flex items-center gap-2">
                          <Eye className="w-4 h-4 text-orange-400" /> Tap to Reveal
                        </span>
                      )}
                    </button>

                    {/* Tag badge */}
                    <div className="absolute top-2.5 left-2.5 z-20">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                          photo.photoType === 'current'
                            ? 'bg-blue-600 text-white'
                            : photo.photoType === 'goal'
                            ? 'bg-purple-600 text-white'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {photo.photoType === 'goal' ? 'Goal (Inspiration Only)' : photo.photoType}
                      </span>
                    </div>

                    {/* Date badge */}
                    <div className="absolute top-2.5 right-2.5 z-20">
                      <span className="px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-mono backdrop-blur-sm">
                        {photo.date}
                      </span>
                    </div>
                  </div>

                  {/* Photo Card Details & Actions */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5 bg-white dark:bg-slate-900">
                    <div>
                      {photo.caption ? (
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {photo.caption}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-400 italic">No notes attached</p>
                      )}
                    </div>

                    {photo.visualObservation?.postureAndSymmetryNotes?.length > 0 && (
                      <div
                        data-testid="photo-observation-box"
                        className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/40 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                            Trainer Visual Check
                          </span>
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                            {String(photo.visualObservation.provider || '').startsWith('gemini') ? 'Gemini Vision' : 'Posture Engine'}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                          {Array.isArray(photo.visualObservation.postureAndSymmetryNotes)
                            ? photo.visualObservation.postureAndSymmetryNotes.join(' • ')
                            : photo.visualObservation.postureAndSymmetryNotes}
                        </p>
                        {Array.isArray(photo.visualObservation.suggestedFocusMuscles) &&
                          photo.visualObservation.suggestedFocusMuscles.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {photo.visualObservation.suggestedFocusMuscles.map((muscle) => (
                                <span
                                  key={muscle}
                                  className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                                >
                                  Focus: {muscle}
                                </span>
                              ))}
                            </div>
                          )}
                        {photo.visualObservation.coachingTip && (
                          <p className="text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                            Cue: {photo.visualObservation.coachingTip}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1.5 text-xs">
                      {onTogglePhotoConsent ? (
                        <button
                          type="button"
                          data-testid={`photo-consent-toggle-${photo._id}`}
                          onClick={() => onTogglePhotoConsent(photo._id, !photo.allowGroqAnalysis)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                            photo.allowGroqAnalysis
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                          title="Toggle per-photo opt-in for Gemini Free-Tier visual posture check"
                        >
                          {photo.allowGroqAnalysis ? 'Visual Check Opt-In ✓' : 'Private (No AI)'}
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          {photo.allowGroqAnalysis ? 'AI Opt-in Active' : 'Private (No AI)'}
                        </span>
                      )}

                      <div className="flex items-center gap-1.5">
                        {photo.allowGroqAnalysis && onAnalyzePhoto && (
                          <button
                            type="button"
                            data-testid={`photo-analyze-btn-${photo._id}`}
                            disabled={analyzingPhotoId === photo._id}
                            onClick={() => onAnalyzePhoto(photo._id)}
                            className="px-2 py-1 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50 transition-colors"
                          >
                            {analyzingPhotoId === photo._id ? 'Checking...' : 'Trainer Check'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setCompareProgressId(photo._id)}
                          className="px-2 py-1 rounded-md text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 transition-colors"
                        >
                          Compare ↔
                        </button>
                        {onDeletePhoto && (
                          <button
                            type="button"
                            onClick={() => onDeletePhoto(photo._id)}
                            className="p-1 rounded-md text-slate-400 hover:text-red-500 transition-colors"
                            title="Delete photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h4 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Upload className="w-4 h-4 text-orange-600" /> Upload Private Photo
            </h4>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Photo Type
                </label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  {[
                    { id: 'current', label: 'Current' },
                    { id: 'progress', label: 'Progress' },
                    { id: 'goal', label: 'Goal (Inspo)' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedPhotoType(t.id)}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                        selectedPhotoType === t.id
                          ? 'border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {selectedPhotoType === 'goal' && (
                  <p className="text-[11px] text-purple-600 dark:text-purple-400 mt-1">
                    * The goal photo is saved purely as your personal inspiration reference.
                  </p>
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Select Image File (Max 5MB • JPEG, PNG, WebP)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files[0] || null)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Date
                </label>
                <input
                  type="date"
                  value={photoDate}
                  onChange={(e) => setPhotoDate(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Caption / Notes (optional)
                </label>
                <input
                  type="text"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="e.g. Month 1 front check-in, neutral lighting"
                  maxLength={100}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>

              {/* Per-Photo Opt-In Safeguard */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowGroq}
                  onChange={(e) => setAllowGroq(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                />
                <span className="text-[11px] text-slate-600 dark:text-slate-400">
                  <strong>Opt-in:</strong> Allow Mentor to reference this photo for posture coaching. (We never estimate body fat or rate your physique).
                </span>
              </label>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!photoFile || isUploading}
                  className="flex-1 px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow-sm"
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
