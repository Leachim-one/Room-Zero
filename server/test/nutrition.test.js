import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { BodyForgeProfile } from '../src/models/BodyForgeProfile.js';
import { DailyNutritionLog } from '../src/models/DailyNutritionLog.js';
import {
  calculateMacroTargets,
  evaluateFoodGoalFitGrade,
  calculateDailyAdherenceScore,
  getOrCreateDailyNutritionLog,
  logFoodItem,
  deleteFoodItem,
  recordWaterIntake,
  toggleSupplementCheck,
  searchFoodBank,
} from '../src/services/nutrition.service.js';
import { NUTRITION_CONFIG } from '../src/config/nutritionConfig.js';
import { resetUserAccountScope } from '../src/config/modules.js';

describe('BF-4: Nutrition, Macros, Food Log and Allowed Supplements', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    testUser = await User.findOne({ email: 'trainee_bf4_suite@roomzero.local' });

    if (!testUser) {
      testUser = await User.create({
        name: 'BF4 Nutrition Trainee',
        email: 'trainee_bf4_suite@roomzero.local',
        password: 'Password123!',
        timezone: 'Africa/Lagos',
      });
    }

    await DailyNutritionLog.deleteMany({ userId: testUser._id });
  });

  after(async () => {
    if (testUser) {
      await DailyNutritionLog.deleteMany({ userId: testUser._id });
    }
    await mongoose.disconnect();
  });

  test('Deterministic BMR & TDEE (Mifflin-St Jeor): Calculates exact caloric expenditure', () => {
    // Male: 80kg, 180cm, 25yrs -> BMR = (10*80) + (6.25*180) - (5*25) + 5 = 800 + 1125 - 125 + 5 = 1805
    // Moderate activity (1.55) -> TDEE = 1805 * 1.55 = 2797.75 -> 2798
    const maleProfile = {
      weight: 80,
      height: 180,
      age: 25,
      sex: 'male',
      activityLevel: 'moderate',
      primaryGoal: 'superhuman',
    };

    const targets = calculateMacroTargets(maleProfile);
    assert.equal(targets.bmr, 1805);
    assert.equal(targets.tdee, 2798);
    // Superhuman goal offset = +100
    assert.equal(targets.targetCalories, 2898);
  });

  test('Caloric Adjustment & Deficit Safety: Never exceeds 1% body weight loss per week and respects floors', () => {
    // 70kg male -> 1% of body weight is 0.7kg/wk (~770 kcal/day max safe deficit)
    const cutProfile = {
      weight: 70,
      height: 175,
      age: 25,
      sex: 'male',
      activityLevel: 'light', // BMR = 700 + 1093.75 - 125 + 5 = 1674, TDEE = 1674 * 1.375 = 2302
      primaryGoal: 'lose_weight',
    };

    const targets = calculateMacroTargets(cutProfile);
    assert.ok(targets.targetCalories >= NUTRITION_CONFIG.SAFETY.CALORIE_FLOORS.male);
    assert.equal(targets.targetCalories, targets.tdee - 400); // 400 < 770, so standard -400 applies

    // Low weight female near floor: 45kg, 155cm, 30yrs, sedentary
    const nearFloorFemale = {
      weight: 45,
      height: 155,
      age: 30,
      sex: 'female',
      activityLevel: 'sedentary',
      primaryGoal: 'lose_weight',
    };
    const femaleTargets = calculateMacroTargets(nearFloorFemale);
    // Must never fall below 1200 kcal floor
    assert.ok(femaleTargets.targetCalories >= 1200);
  });

  test('Clinical Underweight Guardrail: Flags warning if target weight gives BMI < 18.5', () => {
    const underweightTargetProfile = {
      weight: 55,
      height: 175, // current BMI = 17.96
      targetWeight: 50, // target BMI = 16.33 (< 18.5)
      age: 22,
      sex: 'female',
      primaryGoal: 'lose_weight',
    };

    const targets = calculateMacroTargets(underweightTargetProfile);
    assert.ok(targets.safetyWarning !== null);
    assert.match(targets.safetyWarning, /clinical threshold/i);
  });

  test('Macronutrient Allocation & Minimums: Protein 1.6-2.2 g/kg, Fat >= 0.6 g/kg floor for hormones', () => {
    const profile = {
      weight: 75,
      height: 178,
      age: 26,
      sex: 'male',
      activityLevel: 'moderate',
      primaryGoal: 'lean_bulk',
    };

    const targets = calculateMacroTargets(profile);
    // Lean bulk protein = 2.0 g/kg -> 150g
    assert.equal(targets.proteinTargetG, 150);
    // Fat must be >= 0.6 g/kg (45g)
    assert.ok(targets.fatTargetG >= 45);
    // Carbs must be >= 50g
    assert.ok(targets.carbTargetG >= 50);
    // Water target: 75 * 35 + 500 = 2625 + 500 = 3125 ml
    assert.equal(targets.waterTargetMl, 3125);
  });

  test('Goal-Fit Food Grades: Evaluates macronutrient alignment with ZERO moral judgment language', () => {
    const highProteinFood = {
      name: 'Chicken Breast',
      calories: 165,
      protein: 31,
      carbs: 0,
      fat: 3.6,
      fiber: 0,
    };

    const gradeCut = evaluateFoodGoalFitGrade(highProteinFood, 'lose_weight');
    assert.equal(gradeCut.grade, 'A');
    assert.match(gradeCut.explanation, /protein-to-calorie density/i);

    // Verify non-moral language across all evaluations
    const forbiddenWords = ['bad', 'junk', 'cheat', 'guilt', 'dirty', 'sinful', 'shame'];
    forbiddenWords.forEach((word) => {
      assert.equal(
        gradeCut.explanation.toLowerCase().includes(word),
        false,
        `Explanation must not contain moral word: "${word}"`
      );
    });

    const energyDenseFood = {
      name: 'Peanut Butter',
      calories: 190,
      protein: 8,
      carbs: 7,
      fat: 16,
      fiber: 2,
    };
    const gradeDense = evaluateFoodGoalFitGrade(energyDenseFood, 'lose_weight');
    assert.ok(['C', 'D'].includes(gradeDense.grade));
    forbiddenWords.forEach((word) => {
      assert.equal(
        gradeDense.explanation.toLowerCase().includes(word),
        false,
        `Explanation must not contain moral word: "${word}"`
      );
    });
  });

  test('Local Food Seed Bank: Contains verified staples with instant local search', () => {
    const allFoods = searchFoodBank({});
    assert.ok(allFoods.length >= 25, 'Seed bank must contain at least 25 staples');

    // Search for chicken
    const chickenResults = searchFoodBank({ query: 'chicken' });
    assert.ok(chickenResults.length >= 1);
    assert.equal(chickenResults[0].id, 'chicken_breast_cooked');

    // Category filter for supplements
    const supps = searchFoodBank({ category: 'supplements' });
    assert.ok(supps.length >= 2);
    assert.ok(supps.some((s) => s.id === 'creatine_monohydrate_powder'));
  });

  test('Daily Adherence Score: Evaluates calorie within +-10% and protein >= 90%', () => {
    // Perfect hit
    const score100 = calculateDailyAdherenceScore({
      totalCalories: 2200,
      targetCalories: 2200,
      totalProtein: 150,
      targetProtein: 150,
    });
    assert.equal(score100, 100);

    // Calories within 8% (tolerance is 10%), protein 92%
    const scoreClose = calculateDailyAdherenceScore({
      totalCalories: 2350,
      targetCalories: 2200,
      totalProtein: 140,
      targetProtein: 150,
    });
    assert.equal(scoreClose, 100);

    // Drastic deficit (only 1200 cal vs 2200 target, low protein)
    const scoreLow = calculateDailyAdherenceScore({
      totalCalories: 1200,
      targetCalories: 2200,
      totalProtein: 50,
      targetProtein: 150,
    });
    assert.ok(scoreLow < 60);
  });

  test('Daily Nutrition Log Lifecycle: Food item logging, water tracking, supplement check-offs, and meal deletion', async () => {
    const testDate = '2026-11-08';

    // 1. Initialize day log
    const { log, targets } = await getOrCreateDailyNutritionLog(testUser._id, testDate);
    assert.ok(log);
    assert.equal(log.date, testDate);
    assert.ok(targets.targetCalories > 1000);

    // 2. Log food from seed bank
    const afterMeal1 = await logFoodItem(testUser._id, {
      date: testDate,
      foodId: 'chicken_breast_cooked',
      servings: 2.0, // 200g = 330 kcal, 62g protein
    });
    assert.equal(afterMeal1.log.meals.length, 1);
    assert.equal(afterMeal1.totals.protein, 62);
    assert.equal(afterMeal1.log.meals[0].goalFitGrade, 'A');

    // 3. Quick-add custom food
    const afterMeal2 = await logFoodItem(testUser._id, {
      date: testDate,
      name: 'Custom Avocado Toast',
      calories: 300,
      protein: 8,
      carbs: 30,
      fat: 16,
    });
    assert.equal(afterMeal2.log.meals.length, 2);

    // 4. Track Water
    const afterWater = await recordWaterIntake(testUser._id, {
      date: testDate,
      amountMl: 500,
      mode: 'increment',
    });
    assert.equal(afterWater.log.waterIntakeMl, 500);

    // 5. Toggle Supplements
    const afterSupp = await toggleSupplementCheck(testUser._id, {
      date: testDate,
      supplementKey: 'creatine',
      checked: true,
    });
    assert.equal(afterSupp.log.supplementsChecked.creatine, true);

    // 4. Verify timeline/target calculation returns paused deficit for underweight goal & food distress support
    const pausedTargets = calculateMacroTargets({
      weight: 56,
      height: 178,
      age: 24,
      sex: 'male',
      activityLevel: 'moderate',
      primaryGoal: 'lose_weight',
      targetWeight: 54,
    });
    assert.equal(pausedTargets.deficitPaused, true);
    assert.equal(pausedTargets.targetCalories, pausedTargets.tdee);
    assert.ok(typeof pausedTargets.foodDistressSupport === 'string' && pausedTargets.foodDistressSupport.length > 0);

    // 5. Verify log re-syncs targets and persists daily adherence score on GET
    const { log: resyncedLog } = await getOrCreateDailyNutritionLog(testUser._id, testDate);
    assert.ok(typeof resyncedLog.adherenceScore === 'number');
    assert.ok(resyncedLog.calorieTarget >= 1200);

    // 6. Delete a meal
    const mealToDelete = afterSupp.log.meals[0];
    const afterDelete = await deleteFoodItem(testUser._id, testDate, mealToDelete._id);
    assert.equal(afterDelete.log.meals.length, 1);
    assert.equal(afterDelete.log.meals.some((m) => m._id.toString() === mealToDelete._id.toString()), false);
  });

  test('Danger Zone Reset: Scoped bodyweight reset wipes all DailyNutritionLog records', async () => {
    const testDate = '2026-11-08';
    await getOrCreateDailyNutritionLog(testUser._id, testDate);

    const logCountBefore = await DailyNutritionLog.countDocuments({ userId: testUser._id });
    assert.ok(logCountBefore >= 1);

    const resetResult = await resetUserAccountScope({
      userId: testUser._id,
      scope: 'bodyweight',
    });

    assert.ok(resetResult.deletedCounts['Nutrition Logs'] >= 1);

    const logCountAfter = await DailyNutritionLog.countDocuments({ userId: testUser._id });
    assert.equal(logCountAfter, 0);
  });
});
