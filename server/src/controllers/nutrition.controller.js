import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getOrCreateDailyNutritionLog,
  calculateMacroTargets,
  logFoodItem,
  deleteFoodItem,
  recordWaterIntake,
  toggleSupplementCheck,
  searchFoodBank,
  searchFoodBankEnriched,
  gradeFoodItemForGoal,
  gradeCompositeMeal,
  getGoalAvoidList,
  getSupplementsGuide,
} from '../services/nutrition.service.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';

/**
 * GET /api/v1/bodyweight/nutrition/day
 * Retrieves daily nutrition log, totals, macro targets, and water status.
 */
export const getDailyLog = asyncHandler(async (req, res) => {
  const { date } = req.query;

  const result = await getOrCreateDailyNutritionLog(req.user._id, date);

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * GET /api/v1/bodyweight/nutrition/targets
 * Returns deterministic macro target calculation for user profile.
 */
export const getMacroTargets = asyncHandler(async (req, res) => {
  let profile = await BodyForgeProfile.findOne({ userId: req.user._id });
  if (!profile) {
    profile = new BodyForgeProfile({ userId: req.user._id });
  }

  const targets = calculateMacroTargets(profile);

  res.status(200).json({
    success: true,
    data: targets,
  });
});

/**
 * GET /api/v1/bodyweight/nutrition/foods
 * Searches the local verified food seed bank.
 */
export const searchFoods = asyncHandler(async (req, res) => {
  const { query = '', category = 'all' } = req.query;

  const foods = searchFoodBank({ query, category });

  res.status(200).json({
    success: true,
    data: foods,
  });
});

/**
 * POST /api/v1/bodyweight/nutrition/meals
 * Logs a food item (from seed bank or quick add) with shame-free goal-fit grade.
 */
export const addMeal = asyncHandler(async (req, res) => {
  const result = await logFoodItem(req.user._id, req.body);

  res.status(201).json({
    success: true,
    message: 'Food item logged with goal-fit alignment grade.',
    data: result,
  });
});

/**
 * DELETE /api/v1/bodyweight/nutrition/meals/:mealId
 * Removes a logged food item.
 */
export const deleteMeal = asyncHandler(async (req, res) => {
  const { mealId } = req.params;
  const { date } = req.query;

  const result = await deleteFoodItem(req.user._id, date, mealId);

  res.status(200).json({
    success: true,
    message: 'Meal removed.',
    data: result,
  });
});

/**
 * POST /api/v1/bodyweight/nutrition/water
 * Increments or updates daily water hydration intake.
 */
export const logWater = asyncHandler(async (req, res) => {
  const { date, amountMl, mode } = req.body;

  const result = await recordWaterIntake(req.user._id, {
    date,
    amountMl,
    mode: mode || 'increment',
  });

  res.status(200).json({
    success: true,
    message: 'Hydration logged.',
    data: result,
  });
});

/**
 * POST /api/v1/bodyweight/nutrition/supplements
 * Toggles creatine or protein supplement daily checkbox.
 */
export const toggleSupplement = asyncHandler(async (req, res) => {
  const { date, supplementKey, checked } = req.body;

  const result = await toggleSupplementCheck(req.user._id, {
    date,
    supplementKey,
    checked,
  });

  res.status(200).json({
    success: true,
    message: `${supplementKey} checklist updated.`,
    data: result,
  });
});

/**
 * POST /api/v1/bodyweight/nutrition/grade-meal
 * BF-6: Grades a composite multi-item meal plate deterministically.
 */
export const gradeMeal = asyncHandler(async (req, res) => {
  const { items = [], goal } = req.body;

  let activeGoal = goal;
  if (!activeGoal) {
    const profile = await BodyForgeProfile.findOne({ userId: req.user._id });
    activeGoal = profile?.primaryGoal || 'superhuman';
  }

  const result = gradeCompositeMeal({
    items,
    primaryGoal: activeGoal,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * GET /api/v1/bodyweight/nutrition/foods/enriched
 * BF-6: Searches food bank with attached goal grades and filtering.
 */
export const searchFoodsEnriched = asyncHandler(async (req, res) => {
  const { query = '', category = 'all', region = 'all', goal, limit = 50 } = req.query;

  let activeGoal = goal;
  if (!activeGoal) {
    const profile = await BodyForgeProfile.findOne({ userId: req.user._id });
    activeGoal = profile?.primaryGoal || 'superhuman';
  }

  const results = searchFoodBankEnriched({
    query,
    category,
    region,
    primaryGoal: activeGoal,
    limit: Number(limit),
  });

  res.status(200).json({
    success: true,
    data: results,
  });
});

/**
 * GET /api/v1/bodyweight/nutrition/avoid-list
 * BF-6: Returns foods categorized as Bad or Very Bad for the active goal, with recommended swaps.
 */
export const getAvoidList = asyncHandler(async (req, res) => {
  const { goal } = req.query;

  let activeGoal = goal;
  if (!activeGoal) {
    const profile = await BodyForgeProfile.findOne({ userId: req.user._id });
    activeGoal = profile?.primaryGoal || 'superhuman';
  }

  const avoidList = getGoalAvoidList(activeGoal);

  res.status(200).json({
    success: true,
    data: {
      goal: activeGoal,
      avoidList,
    },
  });
});

/**
 * GET /api/v1/bodyweight/nutrition/supplements-guide
 * BF-6: Returns the allow-list supplements guide, safety contraindications, and NAFDAC purchasing protocol.
 */
export const getSupplementsGuideInfo = asyncHandler(async (req, res) => {
  const guide = getSupplementsGuide();

  res.status(200).json({
    success: true,
    data: guide,
  });
});
