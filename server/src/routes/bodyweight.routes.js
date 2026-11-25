import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireFeature } from '../middleware/requireFeature.middleware.js';
import {
  getSchedule,
  generateSession,
  swapExercise,
  submitSession,
  listExercises,
  getStats,
  getProgression,
  postCalibrateProgression,
  getCoachPrescription,
  postSendTodayTelegram,
} from '../controllers/bodyweight.controller.js';
import {
  getProfile,
  updateProfile,
  addWeightLog,
  deleteWeightLog,
  uploadPhoto,
  listPhotos,
  streamPhoto,
  deletePhoto,
  addMeasurementLog,
  deleteMeasurementLog,
  patchPhotoConsent,
  postAnalyzePhoto,
} from '../controllers/bodyweightProfile.controller.js';
import {
  getDailyLog,
  getMacroTargets,
  searchFoods,
  addMeal,
  deleteMeal,
  logWater,
  toggleSupplement,
  gradeMeal,
  searchFoodsEnriched,
  getAvoidList,
  getSupplementsGuideInfo,
} from '../controllers/nutrition.controller.js';
import {
  getCurrentProgram,
  generateProgram,
  submitCombineResults,
  submitSessionFeedback,
  getDevReport,
  getTrainerAssessment,
  postTrainerCoachingBrief,
} from '../controllers/programGenerator.controller.js';
import {
  submitCheckIn,
  getTodayCheckInStatus,
  feelDown,
  getHistory,
  deleteEntry,
  clearHistory,
} from '../controllers/wellbeing.controller.js';
import { uploadPrivatePhoto } from '../middleware/privatePhotoUpload.middleware.js';

const router = Router();

// All bodyweight routes require authentication and Body Forge enabled
router.use(requireAuth);
router.use(requireFeature('bodyweight'));
router.use('/nutrition', requireFeature('bodyweight.fuel'));
router.use('/wellbeing', requireFeature('bodyweight.wellbeing'));

// Core Workout Chamber & Schedule
router.get('/schedule', getSchedule);
router.get('/session/generate', generateSession);
router.get('/coach-prescription', getCoachPrescription);
router.post('/session/swap', swapExercise);
router.post('/session/submit', submitSession);
router.get('/exercises', listExercises);
router.get('/stats', getStats);
router.get('/progression', getProgression);
router.post('/progression/calibrate', postCalibrateProgression);
router.post('/telegram/send-today', postSendTodayTelegram);

// BF-3: Profile, Goals, Weight Log, Monthly Measurements & Timeline
router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.post('/profile/weight', addWeightLog);
router.delete('/profile/weight/:logId', deleteWeightLog);
router.post('/profile/measurements', addMeasurementLog);
router.delete('/profile/measurements/:logId', deleteMeasurementLog);

// BF-3: Private Photos (Auth-Gated, EXIF-Stripped, Per-Photo Vision Opt-In)
router.post('/profile/photos', uploadPrivatePhoto, uploadPhoto);
router.get('/profile/photos', listPhotos);
router.get('/profile/photos/:photoId/file', streamPhoto);
router.patch('/profile/photos/:photoId/consent', patchPhotoConsent);
router.post('/profile/photos/:photoId/analyze', postAnalyzePhoto);
router.delete('/profile/photos/:photoId', deletePhoto);

// BF-4 & BF-6: Nutrition, Macros, Nigerian Food Guide, Meal Grader & Supps
router.get('/nutrition/day', getDailyLog);
router.get('/nutrition/targets', getMacroTargets);
router.get('/nutrition/foods', searchFoods);
router.get('/nutrition/foods/enriched', searchFoodsEnriched);
router.post('/nutrition/grade-meal', gradeMeal);
router.get('/nutrition/avoid-list', getAvoidList);
router.get('/nutrition/supplements-guide', getSupplementsGuideInfo);
router.post('/nutrition/meals', addMeal);
router.delete('/nutrition/meals/:mealId', deleteMeal);
router.post('/nutrition/water', logWater);
router.post('/nutrition/supplements', toggleSupplement);

// BF-5: Program Generator, Auto-Difficulty, Post-Workout Feedback & Dev Notes
router.get('/program/current', getCurrentProgram);
router.post('/program/generate', generateProgram);
router.post('/program/combine', submitCombineResults);
router.post('/session/feedback', submitSessionFeedback);
router.get('/dev/report', getDevReport);
router.get('/trainer/assessment', getTrainerAssessment);
router.post('/trainer/coaching-brief', postTrainerCoachingBrief);

// BF-7: Check-Ins, Wellbeing History & "I Feel Down" Motivation
router.post('/wellbeing/checkin', submitCheckIn);
router.get('/wellbeing/today', getTodayCheckInStatus);
router.post('/wellbeing/feel-down', feelDown);
router.get('/wellbeing/history', getHistory);
router.delete('/wellbeing/entry/:id', deleteEntry);
router.delete('/wellbeing/history', clearHistory);

export default router;
