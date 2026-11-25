import path from 'path';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getOrCreateBodyForgeProfile,
  updateBodyForgeProfile,
  recordWeightLog,
  deleteWeightLog as removeWeightLog,
  savePrivatePhotoRecord,
  listUserPhotos,
  deleteUserPhoto,
  getAuthGatedPhotoPath,
  recordMeasurementLog,
  deleteMeasurementLog as removeMeasurementLog,
  updatePhotoConsent,
} from '../services/bodyweightProfile.service.js';
import { analyzeOptedInPhoto } from '../services/geminiVision.service.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * GET /api/v1/bodyweight/profile
 * Retrieves trainee profile, weight log history, and realistic deterministic timeline.
 */
export const getProfile = asyncHandler(async (req, res) => {
  const result = await getOrCreateBodyForgeProfile(req.user._id);

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * PUT /api/v1/bodyweight/profile
 * Updates profile details (units, bio, limitations, goals, focus areas).
 */
export const updateProfile = asyncHandler(async (req, res) => {
  const result = await updateBodyForgeProfile(req.user._id, req.body);

  res.status(200).json({
    success: true,
    message: 'Profile and timeline updated successfully.',
    data: result,
  });
});

/**
 * POST /api/v1/bodyweight/profile/weight
 * Logs daily bodyweight and recalculates 7-day moving averages.
 */
export const addWeightLog = asyncHandler(async (req, res) => {
  const { date, weight, note, unit } = req.body;

  const result = await recordWeightLog(req.user._id, {
    date,
    weight,
    note,
    unit: unit || 'metric',
  });

  res.status(200).json({
    success: true,
    message: 'Weight log recorded.',
    data: result,
  });
});

/**
 * DELETE /api/v1/bodyweight/profile/weight/:logId
 * Removes a weight log entry and recalculates moving averages.
 */
export const deleteWeightLog = asyncHandler(async (req, res) => {
  const { logId } = req.params;

  const result = await removeWeightLog(req.user._id, logId);

  res.status(200).json({
    success: true,
    message: 'Weight log entry removed.',
    data: result,
  });
});

/**
 * POST /api/v1/bodyweight/profile/photos
 * Securely uploads a progress or goal photo. EXIF stripped in memory, stored in auth-gated folder.
 */
export const uploadPhoto = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest('No image file uploaded');
  }

  const { photoType = 'progress', caption = '', date, allowGroqAnalysis } = req.body;

  const photo = await savePrivatePhotoRecord(req.user._id, {
    photoType,
    filename: req.file.sanitizedFilename,
    filepath: req.file.sanitizedPath,
    mimetype: req.file.mimetype,
    size: req.file.sanitizedSize,
    caption,
    date,
    allowGroqAnalysis: allowGroqAnalysis === 'true' || allowGroqAnalysis === true,
  });

  res.status(201).json({
    success: true,
    message: 'Photo uploaded securely with EXIF metadata stripped.',
    data: {
      _id: photo._id,
      photoType: photo.photoType,
      filename: photo.filename,
      mimetype: photo.mimetype,
      size: photo.size,
      caption: photo.caption,
      date: photo.date,
      allowGroqAnalysis: photo.allowGroqAnalysis,
      streamUrl: `/api/v1/bodyweight/profile/photos/${photo._id}/file`,
    },
  });
});

/**
 * GET /api/v1/bodyweight/profile/photos
 * Lists user's private photos with stream URLs.
 */
export const listPhotos = asyncHandler(async (req, res) => {
  const photos = await listUserPhotos(req.user._id);

  res.status(200).json({
    success: true,
    data: photos,
  });
});

/**
 * GET /api/v1/bodyweight/profile/photos/:photoId/file
 * Auth-gated binary image file stream. Strictly accessible only to the owner.
 */
export const streamPhoto = asyncHandler(async (req, res) => {
  const { photoId } = req.params;

  const { filepath, mimetype, filename } = await getAuthGatedPhotoPath(req.user._id, photoId);

  res.setHeader('Content-Type', mimetype);
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

  res.sendFile(path.resolve(filepath));
});

/**
 * DELETE /api/v1/bodyweight/profile/photos/:photoId
 * Permanently removes photo document and deletes file from disk.
 */
export const deletePhoto = asyncHandler(async (req, res) => {
  const { photoId } = req.params;

  const result = await deleteUserPhoto(req.user._id, photoId);

  res.status(200).json({
    success: true,
    message: 'Photo removed from private storage.',
    data: result,
  });
});

/**
 * POST /api/v1/bodyweight/profile/measurements
 * Logs monthly circumference measurements (canonical cm in DB; converts inches if unit === 'imperial').
 */
export const addMeasurementLog = asyncHandler(async (req, res) => {
  const result = await recordMeasurementLog(req.user._id, req.body || {});
  res.status(200).json({
    success: true,
    message: 'Body circumference measurements logged and proportion targets updated.',
    data: result,
  });
});

/**
 * DELETE /api/v1/bodyweight/profile/measurements/:logId
 */
export const deleteMeasurementLog = asyncHandler(async (req, res) => {
  const result = await removeMeasurementLog(req.user._id, req.params.logId);
  res.status(200).json({
    success: true,
    message: 'Measurement log entry removed.',
    data: result,
  });
});

/**
 * PATCH /api/v1/bodyweight/profile/photos/:photoId/consent
 * Toggles per-photo AI opt-in flag.
 */
export const patchPhotoConsent = asyncHandler(async (req, res) => {
  const allow = Boolean(req.body?.allowGroqAnalysis ?? req.body?.allowAiVision);
  const photo = await updatePhotoConsent(req.user._id, req.params.photoId, allow);
  res.status(200).json({
    success: true,
    message: allow ? 'Per-photo Trainer Visual Check opt-in enabled.' : 'Per-photo AI opt-in revoked.',
    data: {
      photoId: photo._id,
      allowGroqAnalysis: photo.allowGroqAnalysis,
      visualObservation: photo.visualObservation || null,
    },
  });
});

/**
 * POST /api/v1/bodyweight/profile/photos/:photoId/analyze
 * Runs optional Gemini Free-Tier Vision (or deterministic fallback) ONLY when allowGroqAnalysis === true.
 */
export const postAnalyzePhoto = asyncHandler(async (req, res) => {
  const result = await analyzeOptedInPhoto({
    userId: req.user._id,
    photoId: req.params.photoId,
  });
  res.status(200).json({
    success: true,
    message: 'Trainer posture & proportion visual check completed.',
    data: result,
  });
});
