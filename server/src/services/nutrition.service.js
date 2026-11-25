import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DailyNutritionLog } from '../models/DailyNutritionLog.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { NUTRITION_CONFIG } from '../config/nutritionConfig.js';
import { ApiError } from '../utils/ApiError.js';
import { getTodayDateString } from '../utils/dates.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Cache food seed bank in memory
let cachedFoods = null;
export function getFoodSeedBank() {
  if (!cachedFoods) {
    try {
      const foodsPath = path.resolve(__dirname, '../seeds/foods.json');
      const rawData = fs.readFileSync(foodsPath, 'utf8');
      cachedFoods = JSON.parse(rawData);
    } catch (err) {
      console.warn('[Nutrition] Failed to read foods.json seed:', err.message);
      cachedFoods = [];
    }
  }
  return cachedFoods;
}

/**
 * Deterministically calculates BMR (Mifflin-St Jeor), TDEE, Calorie target,
 * protein, carbs, fats, and water requirements based on user profile.
 */
export function calculateMacroTargets(profile) {
  const weightKg = profile.weight || 72;
  const heightCm = profile.height || 175;
  const age = profile.age || 25;
  const sex = profile.sex || 'prefer_not_to_say';
  const activityLevel = profile.activityLevel || 'moderate';
  const primaryGoal = profile.primaryGoal || 'superhuman';
  const targetWeight = profile.targetWeight || null;

  // 1. Mifflin-St Jeor BMR calculation
  let sexOffset = -78; // average / prefer_not_to_say
  if (sex === 'male') sexOffset = 5;
  else if (sex === 'female') sexOffset = -161;

  const bmr = Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset);

  // 2. TDEE calculation
  const multiplier = NUTRITION_CONFIG.ACTIVITY_MULTIPLIERS[activityLevel] || NUTRITION_CONFIG.ACTIVITY_MULTIPLIERS.moderate;
  const tdee = Math.round(bmr * multiplier);

  // 3. Goal Caloric Adjustment
  const goalAdjustment = NUTRITION_CONFIG.GOAL_CALORIE_ADJUSTMENTS[primaryGoal] || NUTRITION_CONFIG.GOAL_CALORIE_ADJUSTMENTS.superhuman;
  let targetCalories = tdee + goalAdjustment.kcalOffset;

  // 4. Clinical Safety Floors & Ceilings
  const floor = NUTRITION_CONFIG.SAFETY.CALORIE_FLOORS[sex] || NUTRITION_CONFIG.SAFETY.CALORIE_FLOORS.prefer_not_to_say;
  targetCalories = Math.max(floor, Math.min(NUTRITION_CONFIG.SAFETY.CALORIE_CEILING, targetCalories));

  // 5. Weight loss cap safeguard (never exceed 1% body weight loss per week)
  if (primaryGoal === 'lose_weight') {
    // 1kg fat ~= 7700 kcal -> max safe daily deficit = (0.01 * weightKg * 7700) / 7
    const maxSafeDailyDeficit = Math.round((NUTRITION_CONFIG.SAFETY.MAX_WEEKLY_WEIGHT_LOSS_PERCENT * weightKg * 7700) / 7);
    const cappedDeficit = Math.min(Math.abs(goalAdjustment.kcalOffset), maxSafeDailyDeficit);
    targetCalories = Math.max(floor, tdee - cappedDeficit);
  }

  // 6. Underweight BMI clinical check: genuinely pause numeric caloric deficit when target/current BMI < 18.5
  let safetyWarning = null;
  let deficitPaused = false;
  const heightM = heightCm / 100;
  const currentBmi = Math.round((weightKg / (heightM * heightM)) * 10) / 10;
  const targetBmi = targetWeight ? Math.round((targetWeight / (heightM * heightM)) * 10) / 10 : null;

  if ((targetBmi && targetBmi < NUTRITION_CONFIG.SAFETY.MIN_HEALTHY_BMI) || (primaryGoal === 'lose_weight' && currentBmi < NUTRITION_CONFIG.SAFETY.MIN_HEALTHY_BMI)) {
    safetyWarning = NUTRITION_CONFIG.SAFETY.UNDERWEIGHT_PAUSE_MESSAGE;
    deficitPaused = true;
    targetCalories = Math.max(floor, Math.min(NUTRITION_CONFIG.SAFETY.CALORIE_CEILING, tdee));
  }

  // 7. Protein Target (g)
  const proteinGPerKg =
    NUTRITION_CONFIG.PROTEIN_RANGES_G_PER_KG.BY_GOAL[primaryGoal] ||
    NUTRITION_CONFIG.PROTEIN_RANGES_G_PER_KG.DEFAULT;
  const proteinTargetG = Math.round(weightKg * proteinGPerKg);

  // 8. Fat Target (g) (Hormonal Health minimums)
  const minFatG = Math.round(weightKg * NUTRITION_CONFIG.FAT_RANGES_G_PER_KG.MIN_SAFE_FLOOR);
  const targetFatCalories = targetCalories * NUTRITION_CONFIG.FAT_RANGES_G_PER_KG.PERCENT_CALORIES_TARGET;
  const fatTargetG = Math.max(minFatG, Math.round(targetFatCalories / 9));

  // 9. Carbs Target (g) (fills remaining energy balance)
  const remainingCalories = targetCalories - proteinTargetG * 4 - fatTargetG * 9;
  const carbTargetG = Math.max(50, Math.round(remainingCalories / 4));

  // 10. Water Target (ml)
  const waterTargetMl = Math.min(
    NUTRITION_CONFIG.WATER.MAX_DAILY_TARGET_ML,
    Math.max(
      NUTRITION_CONFIG.WATER.MIN_DAILY_TARGET_ML,
      Math.round(weightKg * NUTRITION_CONFIG.WATER.ML_PER_KG_BODYWEIGHT + NUTRITION_CONFIG.WATER.WORKOUT_DAY_BONUS_ML)
    )
  );

  return {
    bmr,
    tdee,
    activityLevel,
    primaryGoal,
    targetCalories,
    proteinTargetG,
    carbTargetG,
    fatTargetG,
    waterTargetMl,
    currentBmi,
    targetBmi,
    deficitPaused,
    safetyWarning,
    goalAdjustmentNotice: goalAdjustment.description,
    foodDistressSupport: NUTRITION_CONFIG.SAFETY.FOOD_DISTRESS_RESPONSE,
  };
}

/**
 * Formulates a goal-fit grade (A, B, C, D) describing macronutrient alignment.
 * Strictly non-judgmental and shame-free.
 */
export function evaluateFoodGoalFitGrade(food, primaryGoal = 'superhuman') {
  const calories = Math.max(1, food.calories);
  const protein = food.protein || 0;
  const carbs = food.carbs || 0;
  const fat = food.fat || 0;
  const fiber = food.fiber || 0;

  // Protein density: grams of protein per 100 kcal
  const proteinPer100Kcal = (protein / calories) * 100;

  if (primaryGoal === 'lose_weight' || primaryGoal === 'lean_bulk') {
    if (proteinPer100Kcal >= 12.0) {
      return {
        grade: 'A',
        explanation: 'High protein-to-calorie density; directly preserves lean muscle mass during your caloric deficit.',
      };
    } else if (proteinPer100Kcal >= 6.5 || fiber >= 4.0) {
      return {
        grade: 'B',
        explanation: 'Balanced nutritional profile providing sustained satiety and micronutrient density.',
      };
    } else if (proteinPer100Kcal >= 3.0) {
      return {
        grade: 'C',
        explanation: 'Moderately energy-dense; easily accommodated when paired with a lean protein source.',
      };
    } else {
      return {
        grade: 'D',
        explanation: 'Calorically dense with modest protein ratio; best portioned alongside a protein-rich whole food.',
      };
    }
  } else if (primaryGoal === 'bulk') {
    if (proteinPer100Kcal >= 8.0 && calories >= 120) {
      return {
        grade: 'A',
        explanation: 'Optimal hypercaloric fuel providing high protein and clean energy for calisthenic power.',
      };
    } else if (proteinPer100Kcal >= 5.0) {
      return {
        grade: 'B',
        explanation: 'Solid mass-building staple supporting glycogen recovery and tissue remodeling.',
      };
    } else if (fiber >= 3.0 || protein >= 4.0) {
      return {
        grade: 'C',
        explanation: 'Energy-dense carbohydrate or fat source supporting daily caloric surplus.',
      };
    } else {
      return {
        grade: 'D',
        explanation: 'Concentrated energy source; pair with whole food proteins to balance daily macros.',
      };
    }
  } else {
    // Superhuman / Strength Calisthenics / Cardio
    if (proteinPer100Kcal >= 9.0 || (protein >= 15 && fiber >= 3)) {
      return {
        grade: 'A',
        explanation: 'Exceptional athletic profile fueling explosive motor unit power, recovery, and cellular hydration.',
      };
    } else if (proteinPer100Kcal >= 5.0 || fiber >= 3.5) {
      return {
        grade: 'B',
        explanation: 'Strong functional alignment providing steady energy, electrolyte balance, and tissue repair.',
      };
    } else if (proteinPer100Kcal >= 2.5) {
      return {
        grade: 'C',
        explanation: 'Energy source for aerobic stamina; combine with lean protein to reach daily targets.',
      };
    } else {
      return {
        grade: 'D',
        explanation: 'Simple energy source with low protein ratio; balance across the remainder of your daily fuel.',
      };
    }
  }
}

/**
 * Calculates deterministic daily adherence score (0-100).
 */
export function calculateDailyAdherenceScore({ totalCalories, targetCalories, totalProtein, targetProtein }) {
  if (!targetCalories || !targetProtein || totalCalories === 0) return 0;

  // Calorie Score: within +/- 10% is 100%, scaling down linearly
  const calRatio = totalCalories / targetCalories;
  const calDeltaPercent = Math.abs(1.0 - calRatio);
  let calScore = 100;
  if (calDeltaPercent > NUTRITION_CONFIG.ADHERENCE.CALORIE_TOLERANCE_PERCENT) {
    const excess = calDeltaPercent - NUTRITION_CONFIG.ADHERENCE.CALORIE_TOLERANCE_PERCENT;
    calScore = Math.max(0, Math.round(100 - excess * 200));
  }

  // Protein Score: >= 90% is 100%, scaling down if under
  const proteinRatio = totalProtein / targetProtein;
  let proteinScore = 100;
  if (proteinRatio < 0.9) {
    proteinScore = Math.max(0, Math.round((proteinRatio / 0.9) * 100));
  }

  return Math.round(0.5 * calScore + 0.5 * proteinScore);
}

/**
 * Retrieves or initializes the DailyNutritionLog for a user and date.
 */
export async function getOrCreateDailyNutritionLog(userId, dateString = null) {
  const date = dateString || getTodayDateString('Africa/Lagos');

  let profile = await BodyForgeProfile.findOne({ userId });
  if (!profile) {
    profile = new BodyForgeProfile({ userId });
  }

  const targets = calculateMacroTargets(profile);

  let log = await DailyNutritionLog.findOne({ userId, date });
  if (!log) {
    log = await DailyNutritionLog.create({
      userId,
      date,
      calorieTarget: targets.targetCalories,
      proteinTarget: targets.proteinTargetG,
      carbTarget: targets.carbTargetG,
      fatTarget: targets.fatTargetG,
      waterTargetMl: targets.waterTargetMl,
      waterIntakeMl: 0,
      supplementsChecked: { creatine: false, protein: false },
      meals: [],
      adherenceScore: 0,
    });
  }

  // Compute daily totals
  const totals = log.meals.reduce(
    (acc, m) => {
      acc.calories += m.calories || 0;
      acc.protein += m.protein || 0;
      acc.carbs += m.carbs || 0;
      acc.fat += m.fat || 0;
      acc.fiber += m.fiber || 0;
      return acc;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );

  totals.calories = Math.round(totals.calories);
  totals.protein = Math.round(totals.protein * 10) / 10;
  totals.carbs = Math.round(totals.carbs * 10) / 10;
  totals.fat = Math.round(totals.fat * 10) / 10;
  totals.fiber = Math.round(totals.fiber * 10) / 10;

  // Keep log targets & persisted adherence score synchronized with latest profile metrics
  const nextAdherence = calculateDailyAdherenceScore({
    totalCalories: totals.calories,
    targetCalories: targets.targetCalories,
    totalProtein: totals.protein,
    targetProtein: targets.proteinTargetG,
  });

  const needsSync =
    log.calorieTarget !== targets.targetCalories ||
    log.proteinTarget !== targets.proteinTargetG ||
    log.carbTarget !== targets.carbTargetG ||
    log.fatTarget !== targets.fatTargetG ||
    log.waterTargetMl !== targets.waterTargetMl ||
    log.adherenceScore !== nextAdherence;

  log.calorieTarget = targets.targetCalories;
  log.proteinTarget = targets.proteinTargetG;
  log.carbTarget = targets.carbTargetG;
  log.fatTarget = targets.fatTargetG;
  log.waterTargetMl = targets.waterTargetMl;
  log.adherenceScore = nextAdherence;

  if (needsSync && typeof log.save === 'function') {
    await log.save();
  }

  return {
    log,
    totals,
    targets,
    supplementsGuide: NUTRITION_CONFIG.SUPPLEMENTS_WHITELIST,
    prohibitedPolicy: NUTRITION_CONFIG.PROHIBITED_SUBSTANCES_POLICY,
    foodDistressSupport: NUTRITION_CONFIG.SAFETY.FOOD_DISTRESS_RESPONSE,
  };
}

/**
 * Logs a food item (from the verified seed bank or custom quick entry).
 */
export async function logFoodItem(userId, { date, foodId, name, servingSize, servings = 1, calories, protein, carbs = 0, fat = 0, fiber = 0 }) {
  const dateStr = date || getTodayDateString('Africa/Lagos');
  const numServings = Math.max(0.1, Number(servings) || 1.0);

  let profile = await BodyForgeProfile.findOne({ userId });
  const primaryGoal = profile?.primaryGoal || 'superhuman';

  let itemCal = Number(calories);
  let itemProtein = Number(protein);
  let itemCarbs = Number(carbs);
  let itemFat = Number(fat);
  let itemFiber = Number(fiber);
  let itemName = name;
  let itemServingSize = servingSize;

  // Check seed bank if foodId is provided
  if (foodId && foodId !== 'custom_entry') {
    const bank = getFoodSeedBank();
    const seed = bank.find((f) => f.id === foodId);
    if (seed) {
      itemName = seed.name;
      itemServingSize = seed.servingSize;
      itemCal = seed.calories * numServings;
      itemProtein = seed.protein * numServings;
      itemCarbs = seed.carbs * numServings;
      itemFat = seed.fat * numServings;
      itemFiber = seed.fiber * numServings;
    }
  } else {
    itemCal = itemCal * numServings;
    itemProtein = itemProtein * numServings;
    itemCarbs = itemCarbs * numServings;
    itemFat = itemFat * numServings;
    itemFiber = itemFiber * numServings;
  }

  const { grade, explanation } = evaluateFoodGoalFitGrade(
    {
      calories: itemCal,
      protein: itemProtein,
      carbs: itemCarbs,
      fat: itemFat,
      fiber: itemFiber,
    },
    primaryGoal
  );

  let log = await DailyNutritionLog.findOne({ userId, date: dateStr });
  if (!log) {
    const init = await getOrCreateDailyNutritionLog(userId, dateStr);
    log = init.log;
  }

  log.meals.push({
    foodId: foodId || 'custom_entry',
    name: itemName,
    servingSize: itemServingSize || `${numServings} serving`,
    servings: numServings,
    calories: Math.round(itemCal),
    protein: Math.round(itemProtein * 10) / 10,
    carbs: Math.round(itemCarbs * 10) / 10,
    fat: Math.round(itemFat * 10) / 10,
    fiber: Math.round(itemFiber * 10) / 10,
    goalFitGrade: grade,
    goalFitExplanation: explanation,
    loggedAt: new Date(),
  });

  await log.save();
  return getOrCreateDailyNutritionLog(userId, dateStr);
}

/**
 * Removes a meal item by subdocument ID.
 */
export async function deleteFoodItem(userId, date, mealId) {
  const dateStr = date || getTodayDateString('Africa/Lagos');
  const log = await DailyNutritionLog.findOne({ userId, date: dateStr });
  if (!log) throw ApiError.notFound('Daily nutrition log not found');

  const prevLen = log.meals.length;
  log.meals = log.meals.filter((m) => String(m._id) !== String(mealId));

  if (log.meals.length === prevLen) {
    throw ApiError.notFound('Meal item not found');
  }

  await log.save();
  return getOrCreateDailyNutritionLog(userId, dateStr);
}

/**
 * Updates water intake (incremental or absolute).
 */
export async function recordWaterIntake(userId, { date, amountMl, mode = 'increment' }) {
  const dateStr = date || getTodayDateString('Africa/Lagos');
  let log = await DailyNutritionLog.findOne({ userId, date: dateStr });
  if (!log) {
    const init = await getOrCreateDailyNutritionLog(userId, dateStr);
    log = init.log;
  }

  if (mode === 'increment') {
    log.waterIntakeMl = Math.max(0, Math.min(15000, (log.waterIntakeMl || 0) + Number(amountMl)));
  } else {
    log.waterIntakeMl = Math.max(0, Math.min(15000, Number(amountMl)));
  }

  await log.save();
  return getOrCreateDailyNutritionLog(userId, dateStr);
}

/**
 * Toggles a daily supplement checkbox (creatine or protein).
 */
export async function toggleSupplementCheck(userId, { date, supplementKey, checked }) {
  if (!['creatine', 'protein'].includes(supplementKey)) {
    throw ApiError.badRequest('Supplement must be either creatine or protein');
  }

  const dateStr = date || getTodayDateString('Africa/Lagos');
  let log = await DailyNutritionLog.findOne({ userId, date: dateStr });
  if (!log) {
    const init = await getOrCreateDailyNutritionLog(userId, dateStr);
    log = init.log;
  }

  if (!log.supplementsChecked) {
    log.supplementsChecked = { creatine: false, protein: false };
  }

  log.supplementsChecked[supplementKey] = Boolean(checked);
  await log.save();

  return getOrCreateDailyNutritionLog(userId, dateStr);
}

/**
 * Searches the local verified food seed bank.
 */
export function searchFoodBank({ query = '', category = 'all' }) {
  const foods = getFoodSeedBank();
  const cleanQ = query.trim().toLowerCase();

  return foods.filter((f) => {
    const matchesCategory = category === 'all' || f.category === category;
    const matchesQuery =
      !cleanQ ||
      f.name.toLowerCase().includes(cleanQ) ||
      (f.fitTags && f.fitTags.some((t) => t.toLowerCase().includes(cleanQ)));
    return matchesCategory && matchesQuery;
  });
}

/**
 * BF-6: Evaluates a single food item against the user's active goal using a deterministic 5-tier grader.
 * Maps to: very_good / good / okay / bad / very_bad.
 * Strictly objective macronutrient metrics, zero moral judgment.
 */
export function gradeFoodItemForGoal(food, primaryGoal = 'superhuman') {
  const calories = Math.max(1, food.calories || 0);
  const protein = food.protein || 0;
  const carbs = food.carbs || 0;
  const fat = food.fat || 0;
  const fiber = food.fiber || 0;
  const addedSugar = food.addedSugar || 0;
  const saturatedFat = food.saturatedFat || 0;
  const servingWeight = food.servingWeightGrams || 100;
  const energyDensity =
    food.energyDensityKcalPer100g !== undefined
      ? food.energyDensityKcalPer100g
      : Math.round((calories / servingWeight) * 100);
  const processingLevel = food.processingLevel || 'minimally_processed';

  // Protein density: grams protein per 100 kcal
  const proteinDensity = (protein / calories) * 100;

  let score = 70;
  const reasons = [];

  // Goal-aware scoring
  if (primaryGoal === 'lose_weight' || primaryGoal === 'lean_bulk') {
    // Protein density is primary driver
    if (proteinDensity >= 12.0) {
      score += 25;
      reasons.push(
        `[+PROTEIN] High protein density (${proteinDensity.toFixed(1)}g / 100 kcal) spares lean contractile tissue during caloric deficit.`
      );
    } else if (proteinDensity >= 7.5) {
      score += 15;
      reasons.push(
        `[+PROTEIN] Solid protein density (${proteinDensity.toFixed(1)}g / 100 kcal) supports muscular recovery.`
      );
    } else if (proteinDensity >= 4.0) {
      score += 5;
    } else if (proteinDensity < 2.5) {
      score -= 15;
      reasons.push(
        `[-PROTEIN] Low protein density (${proteinDensity.toFixed(1)}g / 100 kcal) provides little muscle-sparing benefit for fat loss.`
      );
    }

    // Fiber promotes satiety
    if (fiber >= 5.0) {
      score += 12;
      reasons.push(`[+FIBER] High dietary fiber (${fiber}g) enhances gastric fullness and blunts glycemic spikes.`);
    } else if (fiber >= 3.0) {
      score += 6;
    }

    // Caloric / Energy Density penalty for weight loss
    if (energyDensity >= 250) {
      score -= 20;
      reasons.push(
        `[-DENSITY] High energy density (${energyDensity} kcal/100g) concentrates calories in small portions.`
      );
    } else if (energyDensity >= 180) {
      score -= 10;
      reasons.push(
        `[-DENSITY] Moderately dense (${energyDensity} kcal/100g); best enjoyed in measured portions.`
      );
    } else if (energyDensity <= 90) {
      score += 10;
      reasons.push(
        `[+VOLUME] Low energy density (${energyDensity} kcal/100g) allows high visual plate volume with few calories.`
      );
    }

    // Saturated fat penalty
    if (saturatedFat >= 7.0) {
      score -= 15;
      reasons.push(
        `[-SAT_FAT] Elevated saturated fat (${saturatedFat}g) adds dense calories with lower nutrient yield.`
      );
    } else if (saturatedFat >= 4.0) {
      score -= 6;
    }
  } else if (primaryGoal === 'bulk') {
    // Bulking prioritizes clean caloric density and moderate protein
    if (energyDensity >= 180) {
      score += 15;
      reasons.push(
        `[+ENERGY] Calorie-dense staple (${energyDensity} kcal/100g) makes reaching your hypercaloric surplus comfortable.`
      );
    } else if (energyDensity >= 120) {
      score += 8;
      reasons.push(`[+ENERGY] Solid carbohydrate and energy substrate supporting daily surplus.`);
    }

    if (proteinDensity >= 8.0) {
      score += 15;
      reasons.push(
        `[+PROTEIN] Excellent protein-to-calorie ratio (${proteinDensity.toFixed(1)}g / 100 kcal) for lean tissue hypertrophy.`
      );
    } else if (protein >= 12.0) {
      score += 10;
      reasons.push(`[+PROTEIN] Provides substantial absolute protein (${protein}g) per standard serving.`);
    }

    if (fiber >= 4.0) {
      score += 8;
      reasons.push(`[+DIGESTION] Dietary fiber (${fiber}g) supports nutrient absorption during hypercaloric intake.`);
    }

    if (saturatedFat >= 9.0) {
      score -= 8;
      reasons.push(
        `[-SAT_FAT] Higher saturated fat (${saturatedFat}g); balance with polyunsaturated / omega-3 sources.`
      );
    }
  } else {
    // Superhuman / Strength Calisthenics / Cardio
    if (proteinDensity >= 9.0) {
      score += 20;
      reasons.push(
        `[+PROTEIN] Optimal athletic protein ratio (${proteinDensity.toFixed(1)}g / 100 kcal) accelerating tendon and muscle repair.`
      );
    } else if (protein >= 14.0) {
      score += 10;
      reasons.push(`[+PROTEIN] High absolute protein (${protein}g) fueling calisthenic work capacity.`);
    }

    if (fiber >= 4.0) {
      score += 10;
      reasons.push(`[+FIBER] Natural whole-food fiber (${fiber}g) providing stable glycemic release for workouts.`);
    }

    if (energyDensity <= 140 && energyDensity >= 60) {
      score += 8;
      reasons.push(
        `[+BALANCE] Balanced energy density (${energyDensity} kcal/100g) ideal for athletic power-to-weight ratio.`
      );
    }

    if (saturatedFat >= 8.0) {
      score -= 10;
      reasons.push(`[-SAT_FAT] Elevated saturated fat (${saturatedFat}g); pair with clean anti-inflammatory fats.`);
    }
  }

  // Universal rules across all goals:
  // Added sugar penalty
  if (addedSugar >= 25.0) {
    score -= 30;
    reasons.push(
      `[-SUGAR] Concentrated added sugars (${addedSugar}g) trigger rapid insulin surges and energy instability.`
    );
  } else if (addedSugar >= 12.0) {
    score -= 18;
    reasons.push(
      `[-SUGAR] Notable added sugars (${addedSugar}g); consider unsweetened or naturally sweetened alternatives.`
    );
  } else if (addedSugar >= 4.0) {
    score -= 8;
  } else if (addedSugar === 0 && carbs > 0) {
    score += 5;
    reasons.push(`[+CLEAN] Zero added industrial sugars; all carbohydrates are from whole-food sources.`);
  }

  // Processing Level penalty / reward (NOVA)
  if (processingLevel === 'ultra_processed') {
    score -= 16;
    reasons.push(`[-NOVA] Ultra-processed item with refined oils, industrial flour, or high additives.`);
  } else if (processingLevel === 'unprocessed' || processingLevel === 'minimally_processed') {
    score += 10;
    reasons.push(
      `[+NOVA] Unprocessed / minimally processed whole food preserving native micronutrients and minerals.`
    );
  }

  // Bound score between 0 and 100
  score = Math.max(0, Math.min(100, Math.round(score)));

  // Map to 5-tier grade
  let gradeKey = 'okay';
  if (score >= 80) gradeKey = 'very_good';
  else if (score >= 65) gradeKey = 'good';
  else if (score >= 50) gradeKey = 'okay';
  else if (score >= 30) gradeKey = 'bad';
  else gradeKey = 'very_bad';

  const tier = NUTRITION_CONFIG.GOAL_FIT_5_TIERS[gradeKey] || {
    label: gradeKey.replace('_', ' ').toUpperCase(),
    shortLabel: gradeKey.toUpperCase(),
    color: 'slate',
    description: '',
  };

  // Retrieve healthy swaps
  const swaps = food.healthySwaps && food.healthySwaps.length > 0 ? food.healthySwaps : [];

  return {
    foodId: food.id,
    foodName: food.name,
    score,
    grade: gradeKey,
    label: tier.label,
    shortLabel: tier.shortLabel,
    color: tier.color,
    description: tier.description,
    reasons,
    swaps,
    metrics: {
      calories,
      protein,
      carbs,
      fat,
      fiber,
      addedSugar,
      saturatedFat,
      proteinDensity: Math.round(proteinDensity * 10) / 10,
      energyDensity,
      processingLevel,
    },
  };
}

/**
 * BF-6: Grades a composite multi-item meal plate deterministically.
 */
export function gradeCompositeMeal({ items = [], primaryGoal = 'superhuman' }) {
  if (!items || items.length === 0) {
    return {
      totals: {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        fiber: 0,
        addedSugar: 0,
        saturatedFat: 0,
        weightGrams: 0,
      },
      overallGrade: 'okay',
      overallScore: 50,
      label: 'No Items',
      shortLabel: 'EMPTY',
      color: 'slate',
      primaryGoal,
      items: [],
      reasons: ['No food items currently placed on the meal plate.'],
      swaps: [],
      explanation: 'Assemble items from the Nigerian and global food catalogues to receive an instant goal-fit evaluation.',
    };
  }

  const allFoods = getFoodSeedBank();
  let totalCalories = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  let totalFiber = 0;
  let totalAddedSugar = 0;
  let totalSaturatedFat = 0;
  let totalWeightGrams = 0;

  const gradedItems = items.map((item) => {
    let foodDef = allFoods.find((f) => f.id === item.foodId);
    const servings = Math.max(0.1, Number(item.servings || 1));

    if (!foodDef) {
      // Custom plate item
      foodDef = {
        id: item.foodId || `custom_${Date.now()}`,
        name: item.name || 'Custom Plate Item',
        calories: Number(item.calories || 0),
        protein: Number(item.protein || 0),
        carbs: Number(item.carbs || 0),
        fat: Number(item.fat || 0),
        fiber: Number(item.fiber || 0),
        addedSugar: Number(item.addedSugar || 0),
        saturatedFat: Number(item.saturatedFat || 0),
        servingWeightGrams: Number(item.servingWeightGrams || 100),
        processingLevel: item.processingLevel || 'minimally_processed',
        healthySwaps: [],
      };
    }

    const scaledItem = {
      ...foodDef,
      calories: Math.round(foodDef.calories * servings),
      protein: Math.round((foodDef.protein || 0) * servings * 10) / 10,
      carbs: Math.round((foodDef.carbs || 0) * servings * 10) / 10,
      fat: Math.round((foodDef.fat || 0) * servings * 10) / 10,
      fiber: Math.round((foodDef.fiber || 0) * servings * 10) / 10,
      addedSugar: Math.round((foodDef.addedSugar || 0) * servings * 10) / 10,
      saturatedFat: Math.round((foodDef.saturatedFat || 0) * servings * 10) / 10,
      servingWeightGrams: Math.round((foodDef.servingWeightGrams || 100) * servings),
      energyDensityKcalPer100g: foodDef.energyDensityKcalPer100g,
    };

    totalCalories += scaledItem.calories;
    totalProtein += scaledItem.protein;
    totalCarbs += scaledItem.carbs;
    totalFat += scaledItem.fat;
    totalFiber += scaledItem.fiber;
    totalAddedSugar += scaledItem.addedSugar;
    totalSaturatedFat += scaledItem.saturatedFat;
    totalWeightGrams += scaledItem.servingWeightGrams;

    const itemGrade = gradeFoodItemForGoal(scaledItem, primaryGoal);
    return {
      ...itemGrade,
      servings,
      servingSize: foodDef.servingSize,
      isEstimated: foodDef.isEstimated || false,
      source: foodDef.source || 'Curated Seed Bank',
    };
  });

  totalCalories = Math.round(totalCalories);
  totalProtein = Math.round(totalProtein * 10) / 10;
  totalCarbs = Math.round(totalCarbs * 10) / 10;
  totalFat = Math.round(totalFat * 10) / 10;
  totalFiber = Math.round(totalFiber * 10) / 10;
  totalAddedSugar = Math.round(totalAddedSugar * 10) / 10;
  totalSaturatedFat = Math.round(totalSaturatedFat * 10) / 10;

  // Grade composite meal plate as unified nutritional substrate
  const compositePlate = {
    id: 'composite_meal_plate',
    name: 'Composite Meal Plate',
    calories: totalCalories,
    protein: totalProtein,
    carbs: totalCarbs,
    fat: totalFat,
    fiber: totalFiber,
    addedSugar: totalAddedSugar,
    saturatedFat: totalSaturatedFat,
    servingWeightGrams: totalWeightGrams,
    energyDensityKcalPer100g:
      totalWeightGrams > 0 ? Math.round((totalCalories / totalWeightGrams) * 100) : 100,
    processingLevel: gradedItems.some((i) => i.metrics.processingLevel === 'ultra_processed')
      ? 'processed'
      : 'minimally_processed',
  };

  const plateGrade = gradeFoodItemForGoal(compositePlate, primaryGoal);

  // Collect actionable swaps from lower-scoring items
  const aggregatedSwaps = [];
  gradedItems.forEach((gi) => {
    if (['bad', 'very_bad', 'okay'].includes(gi.grade) && gi.swaps && gi.swaps.length > 0) {
      gi.swaps.forEach((s) => {
        if (!aggregatedSwaps.some((existing) => existing.targetId === s.targetId)) {
          aggregatedSwaps.push({ ...s, fromFood: gi.foodName });
        }
      });
    }
  });

  return {
    totals: {
      calories: totalCalories,
      protein: totalProtein,
      carbs: totalCarbs,
      fat: totalFat,
      fiber: totalFiber,
      addedSugar: totalAddedSugar,
      saturatedFat: totalSaturatedFat,
      weightGrams: totalWeightGrams,
    },
    overallGrade: plateGrade.grade,
    overallScore: plateGrade.score,
    label: plateGrade.label,
    shortLabel: plateGrade.shortLabel,
    color: plateGrade.color,
    primaryGoal,
    items: gradedItems,
    reasons: plateGrade.reasons,
    swaps: aggregatedSwaps,
    explanation: plateGrade.description,
  };
}

/**
 * BF-6: Searches food bank with attached goal grades and filtering.
 */
export function searchFoodBankEnriched({
  query = '',
  category = 'all',
  region = 'all',
  primaryGoal = 'superhuman',
  limit = 50,
}) {
  const foods = getFoodSeedBank();
  const cleanQ = query.trim().toLowerCase();

  const results = [];
  for (const f of foods) {
    const matchesCategory = category === 'all' || f.category === category;
    const matchesRegion = region === 'all' || f.region === region;
    const matchesQuery =
      !cleanQ ||
      f.name.toLowerCase().includes(cleanQ) ||
      (f.fitTags && f.fitTags.some((t) => t.toLowerCase().includes(cleanQ)));

    if (matchesCategory && matchesRegion && matchesQuery) {
      const gradeResult = gradeFoodItemForGoal(f, primaryGoal);
      results.push({
        ...f,
        goalGrade: gradeResult.grade,
        goalLabel: gradeResult.label,
        goalShortLabel: gradeResult.shortLabel,
        goalColor: gradeResult.color,
        goalScore: gradeResult.score,
        goalReasons: gradeResult.reasons,
        swaps: gradeResult.swaps,
      });
      if (results.length >= limit) break;
    }
  }

  return results;
}

/**
 * BF-6: Returns foods categorized as Bad or Very Bad for the active goal, with recommended swaps.
 */
export function getGoalAvoidList(primaryGoal = 'superhuman') {
  const foods = getFoodSeedBank();
  const avoidList = [];

  for (const food of foods) {
    const gradeResult = gradeFoodItemForGoal(food, primaryGoal);
    if (gradeResult.grade === 'bad' || gradeResult.grade === 'very_bad') {
      avoidList.push({
        id: food.id,
        name: food.name,
        category: food.category,
        region: food.region,
        grade: gradeResult.grade,
        label: gradeResult.label,
        color: gradeResult.color,
        score: gradeResult.score,
        calories: food.calories,
        servingSize: food.servingSize,
        reasons: gradeResult.reasons,
        swaps: gradeResult.swaps,
      });
    }
  }

  return avoidList.sort((a, b) => a.score - b.score);
}

/**
 * BF-6: Returns the allow-list supplements guide, safety contraindications, and NAFDAC purchasing protocol.
 */
export function getSupplementsGuide() {
  return {
    allowList: NUTRITION_CONFIG.SUPPLEMENTS_WHITELIST,
    prohibitedPolicy: NUTRITION_CONFIG.PROHIBITED_SUBSTANCES_POLICY,
  };
}
