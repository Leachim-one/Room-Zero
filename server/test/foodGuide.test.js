import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  getFoodSeedBank,
  gradeFoodItemForGoal,
  gradeCompositeMeal,
  searchFoodBankEnriched,
  getGoalAvoidList,
  getSupplementsGuide,
} from '../src/services/nutrition.service.js';
import { NUTRITION_CONFIG } from '../src/config/nutritionConfig.js';

describe('BF-6: Food Guide, Goal-Aware Grader, Nigerian Staples & Supplements', () => {
  test('1. Nigerian Food Database Integrity: Contains all required curated Nigerian staples with portions, sources & estimated flags', () => {
    const foods = getFoodSeedBank();
    assert.ok(foods.length >= 50, `Expected at least 50 foods, got ${foods.length}`);

    const requiredKeys = [
      'jollof_rice_nigerian',
      'eba_garri',
      'amala_yam_flour',
      'pounded_yam',
      'egusi_soup',
      'efo_riro_vegetable_soup',
      'moi_moi_steamed',
      'akara_bean_cakes',
      'beans_porridge_honey_beans',
      'fried_plantain_dodo',
      'boiled_plantain',
      'boiled_yam',
      'fried_yam_dundu',
      'suya_beef_skewer',
      'catfish_pepper_soup',
      'ogi_pap_fermented',
      'garri_soaking_groundnuts',
      'agege_bread',
      'indomie_instant_noodles',
      'zobo_unsweetened',
      'zobo_sweetened',
      'carbonated_soft_drink_coke',
      'chin_chin',
      'puff_puff',
      'nigerian_meat_pie',
    ];

    for (const key of requiredKeys) {
      const food = foods.find((f) => f.id === key);
      assert.ok(food, `Missing required Nigerian staple: ${key}`);
      assert.ok(food.servingSize, `Food ${key} must have a human-readable servingSize`);
      assert.ok(food.servingWeightGrams > 0, `Food ${key} must have servingWeightGrams`);
      assert.ok(typeof food.isEstimated === 'boolean', `Food ${key} must have boolean isEstimated`);
      assert.ok(food.source, `Food ${key} must cite its composition source or estimate origin`);
      assert.ok(food.processingLevel, `Food ${key} must specify NOVA processingLevel`);
    }

    // Verify estimated flags
    const jollof = foods.find((f) => f.id === 'jollof_rice_nigerian');
    assert.equal(jollof.isEstimated, true);
    assert.equal(jollof.region, 'nigerian');

    const pureWater = foods.find((f) => f.id === 'water_pure');
    assert.equal(pureWater.isEstimated, false);
  });

  test('2. Deterministic Grader: High-protein whole foods receive Very Good or Good for athletic recovery', () => {
    const foods = getFoodSeedBank();
    const catfish = foods.find((f) => f.id === 'catfish_pepper_soup');
    const moiMoi = foods.find((f) => f.id === 'moi_moi_steamed');
    const suya = foods.find((f) => f.id === 'suya_beef_skewer');

    const catfishGrade = gradeFoodItemForGoal(catfish, 'superhuman');
    assert.equal(catfishGrade.grade, 'very_good');
    assert.ok(catfishGrade.score >= 80);
    assert.ok(catfishGrade.reasons.some((r) => r.includes('+PROTEIN')));

    const moiMoiGrade = gradeFoodItemForGoal(moiMoi, 'strength_calisthenics');
    assert.ok(['very_good', 'good'].includes(moiMoiGrade.grade));
    assert.ok(moiMoiGrade.reasons.some((r) => r.includes('+FIBER')));

    const suyaGrade = gradeFoodItemForGoal(suya, 'lean_bulk');
    assert.equal(suyaGrade.grade, 'very_good');
    assert.ok(suyaGrade.metrics.proteinDensity >= 10);
  });

  test('3. Deterministic Grader: Ultra-processed high-sugar/fat items receive Bad or Very Bad with healthier swaps', () => {
    const foods = getFoodSeedBank();
    const puffPuff = foods.find((f) => f.id === 'puff_puff');
    const coke = foods.find((f) => f.id === 'carbonated_soft_drink_coke');
    const chinChin = foods.find((f) => f.id === 'chin_chin');

    const puffGrade = gradeFoodItemForGoal(puffPuff, 'lose_weight');
    assert.equal(puffGrade.grade, 'very_bad');
    assert.ok(puffGrade.score < 30);
    assert.ok(puffGrade.reasons.some((r) => r.includes('-SUGAR')));
    assert.ok(puffGrade.reasons.some((r) => r.includes('-NOVA')));
    assert.ok(puffGrade.swaps.length > 0, 'Puff puff must provide healthier swaps');

    const cokeGrade = gradeFoodItemForGoal(coke, 'superhuman');
    assert.equal(cokeGrade.grade, 'very_bad');
    assert.ok(cokeGrade.reasons.some((r) => r.includes('-SUGAR')));
    assert.ok(cokeGrade.swaps.some((s) => s.targetId === 'zobo_unsweetened'));

    const chinGrade = gradeFoodItemForGoal(chinChin, 'lose_weight');
    assert.equal(chinGrade.grade, 'very_bad');
    assert.ok(chinGrade.reasons.some((r) => r.includes('-DENSITY')));
  });

  test('4. ACCEPTANCE CRITERIA: Search Nigerian meal & observe goal-aware grade changing when trainee changes goal', () => {
    const foods = getFoodSeedBank();
    const poundedYam = foods.find((f) => f.id === 'pounded_yam');
    const egusi = foods.find((f) => f.id === 'egusi_soup');

    // Scenario A: Goal = Bulk (Hypercaloric surplus, high energy density favored)
    const yamBulk = gradeFoodItemForGoal(poundedYam, 'bulk');
    const egusiBulk = gradeFoodItemForGoal(egusi, 'bulk');

    assert.ok(
      ['very_good', 'good'].includes(yamBulk.grade),
      `Expected pounded yam to be good/very_good for bulk, got ${yamBulk.grade} (score ${yamBulk.score})`
    );
    assert.ok(
      ['very_good', 'good'].includes(egusiBulk.grade),
      `Expected egusi soup to be good/very_good for bulk, got ${egusiBulk.grade} (score ${egusiBulk.score})`
    );
    assert.ok(yamBulk.reasons.some((r) => r.includes('+ENERGY')));

    // Scenario B: Goal = Lose Weight (Hypocaloric restriction, high energy density & high saturated fat penalized)
    const yamCut = gradeFoodItemForGoal(poundedYam, 'lose_weight');
    const egusiCut = gradeFoodItemForGoal(egusi, 'lose_weight');

    // In weight loss, pounded yam and egusi score lower due to high caloric density and low protein density
    assert.ok(
      yamBulk.score > yamCut.score,
      `Expected bulk score (${yamBulk.score}) to be higher than cut score (${yamCut.score}) for pounded yam`
    );
    assert.ok(
      egusiBulk.score > egusiCut.score,
      `Expected bulk score (${egusiBulk.score}) to be higher than cut score (${egusiCut.score}) for egusi soup`
    );

    // Composite Nigerian plate: Pounded Yam + Egusi Soup
    const plateItems = [
      { foodId: 'pounded_yam', servings: 1.0 },
      { foodId: 'egusi_soup', servings: 1.0 },
    ];

    const bulkPlate = gradeCompositeMeal({ items: plateItems, primaryGoal: 'bulk' });
    const cutPlate = gradeCompositeMeal({ items: plateItems, primaryGoal: 'lose_weight' });

    assert.ok(
      bulkPlate.overallScore > cutPlate.overallScore,
      `Composite plate score must adapt to goal! Bulk (${bulkPlate.overallScore}) vs Cut (${cutPlate.overallScore})`
    );
    assert.ok(bulkPlate.overallScore >= 70, `Bulk plate should score high, got ${bulkPlate.overallScore}`);
    assert.ok(cutPlate.swaps.length > 0, 'Cut plate must recommend lighter swaps like Efo Riro');
  });

  test('5. Composite Meal Grader: Correctly computes plate macro totals, item breakdown, and aggregated reasons', () => {
    const meal = gradeCompositeMeal({
      items: [
        { foodId: 'jollof_rice_nigerian', servings: 1 }, // 450 kcal, 8.5p, 72c, 14.5f
        { foodId: 'suya_beef_skewer', servings: 2 }, // 2 * 320 = 640 kcal, 78p, 9c, 33f
        { foodId: 'zobo_unsweetened', servings: 1 }, // 15 kcal, 0.5p, 3.5c, 0.1f
      ],
      primaryGoal: 'superhuman',
    });

    assert.equal(meal.totals.calories, 450 + 640 + 15);
    assert.equal(meal.totals.protein, 8.5 + 78 + 0.5);
    assert.equal(meal.items.length, 3);
    assert.equal(meal.items[1].foodName, 'Beef Suya (Spiced Skewered Grilled Beef with Yaji)');
    assert.equal(meal.items[1].grade, 'very_good');
    assert.ok(meal.overallScore >= 75);
    assert.ok(['very_good', 'good'].includes(meal.overallGrade));
  });

  test('6. Goal Avoid List: Correctly isolates Bad and Very Bad items for the active goal', () => {
    const avoidListCut = getGoalAvoidList('lose_weight');
    assert.ok(avoidListCut.length > 0);

    // Highly processed snacks and sodas must be on the avoid list for weight loss
    assert.ok(avoidListCut.some((item) => item.id === 'puff_puff'));
    assert.ok(avoidListCut.some((item) => item.id === 'chin_chin'));
    assert.ok(avoidListCut.some((item) => item.id === 'carbonated_soft_drink_coke'));

    // Each avoid item must include reasons and swaps
    const puffItem = avoidListCut.find((i) => i.id === 'puff_puff');
    assert.ok(puffItem.reasons.length > 0);
    assert.ok(puffItem.swaps.length > 0);
  });

  test('7. Supplements Guide & Clinical Contraindications: Allow-list strictly limits to Creatine & Protein with NAFDAC info', () => {
    const guide = getSupplementsGuide();
    assert.ok(guide.allowList);
    assert.equal(guide.allowList.length, 2);

    const creatine = guide.allowList.find((s) => s.id === 'creatine_monohydrate');
    assert.ok(creatine);
    assert.ok(creatine.whatItDoes.includes('phosphocreatine'));
    assert.ok(creatine.whoShouldSkip.some((rule) => rule.includes('kidney') || rule.includes('renal')));
    assert.ok(creatine.whoShouldSkip.some((rule) => rule.includes('18')));
    assert.ok(creatine.howToBuySafely.some((rule) => rule.includes('NAFDAC')));
    assert.ok(creatine.foodFirstAlternatives.some((alt) => alt.includes('catfish') || alt.includes('beef')));

    const protein = guide.allowList.find((s) => s.id === 'protein_powder');
    assert.ok(protein);
    assert.ok(protein.whoShouldSkip.some((rule) => rule.includes('renal') || rule.includes('18')));
    assert.ok(protein.howToBuySafely.some((rule) => rule.includes('NAFDAC')));
    assert.ok(protein.foodFirstAlternatives.some((alt) => alt.includes('crayfish')));

    // Strictly anti-doping policy
    assert.ok(guide.prohibitedPolicy.includes('steroids'));
    assert.ok(guide.prohibitedPolicy.includes('SARMs'));
    assert.ok(guide.prohibitedPolicy.includes('zero affiliate links'));
  });

  test('8. Enriched Food Search: Returns Nigerian foods with real-time goal grades and category filtering', () => {
    const results = searchFoodBankEnriched({
      query: 'plantain',
      category: 'all',
      region: 'all',
      primaryGoal: 'lose_weight',
    });

    assert.ok(results.length >= 2);
    const boiled = results.find((r) => r.id === 'boiled_plantain');
    const fried = results.find((r) => r.id === 'fried_plantain_dodo');

    assert.ok(boiled);
    assert.ok(fried);
    // Boiled plantain has less fat and lower energy density than fried dodo
    assert.ok(
      boiled.goalScore > fried.goalScore,
      `Boiled plantain score (${boiled.goalScore}) must exceed fried plantain score (${fried.goalScore}) for weight loss`
    );
  });
});
