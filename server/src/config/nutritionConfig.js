/**
 * Body Forge v2 - Deterministic Nutrition & Macro Configuration (BF-4)
 * Every formula, multiplier, calorie floor, macro ratio, water baseline,
 * supplement allow-list entry, and goal-fit rubric lives here.
 */

export const NUTRITION_CONFIG = {
  // Activity Multipliers for Total Daily Energy Expenditure (TDEE)
  ACTIVITY_MULTIPLIERS: {
    sedentary: 1.2, // Desk work, minimal daily locomotion
    light: 1.375, // Light daily movement, 1-2 workouts/week
    moderate: 1.55, // Moderate daily activity (internship + 3-4 bodyweight sessions)
    very_active: 1.725, // High daily movement, 5-6 hard calisthenic sessions
    athlete: 1.9, // Intense daily physical labor or two-a-day training
  },

  // Goal-based Caloric Adjustments
  GOAL_CALORIE_ADJUSTMENTS: {
    bulk: {
      kcalOffset: 350,
      minOffset: 300,
      maxOffset: 500,
      description: 'Controlled hypercaloric surplus favoring muscular hypertrophy and power output.',
    },
    lean_bulk: {
      kcalOffset: 200,
      minOffset: 150,
      maxOffset: 250,
      description: 'Tight surplus maximizing calisthenic density while minimizing adipose accrual.',
    },
    lose_weight: {
      kcalOffset: -400,
      minOffset: -300,
      maxOffset: -500,
      description: 'Conservative caloric deficit tuned to preserve lean contractile mass.',
    },
    improve_cardio: {
      kcalOffset: 50,
      minOffset: 0,
      maxOffset: 100,
      description: 'Iso-caloric fueling focused on glycogen replenishment and aerobic stamina.',
    },
    strength_calisthenics: {
      kcalOffset: 50,
      minOffset: 0,
      maxOffset: 100,
      description: 'Eucaloric fueling supporting motor unit recruitment and connective tissue recovery.',
    },
    superhuman: {
      kcalOffset: 100,
      minOffset: 50,
      maxOffset: 150,
      description: 'White Room high-performance balance fueling power, mobility, and recovery.',
    },
  },

  // Protein targets in grams per kg bodyweight
  PROTEIN_RANGES_G_PER_KG: {
    DEFAULT: 1.8,
    FLOOR: 1.4,
    CEILING: 2.2,
    BY_GOAL: {
      bulk: 1.8,
      lean_bulk: 2.0,
      lose_weight: 2.2, // Higher protein during caloric restriction to spare muscle
      improve_cardio: 1.6,
      strength_calisthenics: 1.8,
      superhuman: 2.0,
    },
  },

  // Dietary Fat targets in grams per kg bodyweight (Hormonal health safeguard)
  FAT_RANGES_G_PER_KG: {
    MIN_SAFE_FLOOR: 0.6, // Absolute physiological floor for endocrine integrity
    DEFAULT: 0.8,
    CEILING: 1.2,
    PERCENT_CALORIES_TARGET: 0.25, // ~25% of total energy
  },

  // Absolute safety boundaries
  SAFETY: {
    CALORIE_FLOORS: {
      male: 1500,
      female: 1200,
      prefer_not_to_say: 1350,
    },
    CALORIE_CEILING: 4500,
    MAX_WEEKLY_WEIGHT_LOSS_PERCENT: 0.01, // Max 1.0% body weight loss per week
    MIN_HEALTHY_BMI: 18.5,
    UNDERWEIGHT_PAUSE_MESSAGE:
      'Your target weight indicates a BMI below the healthy clinical threshold (< 18.5). In accordance with medical safety standards, numeric deficit targets are paused. We recommend consulting a healthcare provider or registered dietitian.',
    FOOD_DISTRESS_RESPONSE:
      'If you are feeling pressure or distress around food, numbers, or your body, know that your health and wellbeing come first. We encourage taking a rest from logging and reaching out to a qualified counselor or trusted professional.',
  },

  // Hydration formulas
  WATER: {
    ML_PER_KG_BODYWEIGHT: 35,
    WORKOUT_DAY_BONUS_ML: 500,
    MIN_DAILY_TARGET_ML: 2000,
    MAX_DAILY_TARGET_ML: 4500,
    QUICK_ADD_STEPS_ML: [250, 500],
  },

  // Adherence scoring parameters
  ADHERENCE: {
    CALORIE_TOLERANCE_PERCENT: 0.1, // +/- 10%
    PROTEIN_TOLERANCE_PERCENT: 0.1, // >= 90% of target
  },

  // Goal-Fit Grading Rubric (Strictly non-moral, zero shame)
  GOAL_FIT_GRADES: {
    A: {
      grade: 'A',
      label: 'Optimal Goal Alignment',
      description: 'Exceptional macronutrient alignment with your current bodyweight focus.',
    },
    B: {
      grade: 'B',
      label: 'Strong Goal Alignment',
      description: 'Solid nutritional fit supporting recovery and performance.',
    },
    C: {
      grade: 'C',
      label: 'Moderate Goal Alignment',
      description: 'Energy-dense with lower protein density; easily balanced across the day.',
    },
    D: {
      grade: 'D',
      label: 'Low Goal Alignment',
      description: 'Modest fit to your current target; pair with a high-protein whole food source.',
    },
  },

  // Goal-Fit 5-Tier Grading Rubric (Strictly non-moral, zero shame)
  GOAL_FIT_5_TIERS: {
    very_good: {
      key: 'very_good',
      label: 'Very Good',
      shortLabel: 'Optimal Fit',
      color: 'emerald',
      scoreRange: [80, 100],
      description: 'Superb alignment with your active metabolic goal; enhances recovery, body composition, and performance.',
    },
    good: {
      key: 'good',
      label: 'Good',
      shortLabel: 'Strong Fit',
      color: 'green',
      scoreRange: [65, 79],
      description: 'Solid nutritional fit supporting energy expenditure, tissue maintenance, and glycogen replenishment.',
    },
    okay: {
      key: 'okay',
      label: 'Okay',
      shortLabel: 'Moderate Fit',
      color: 'amber',
      scoreRange: [50, 64],
      description: 'Moderate nutritional alignment; best paired with a high-protein whole food or high-fiber side.',
    },
    bad: {
      key: 'bad',
      label: 'Bad',
      shortLabel: 'Suboptimal Fit',
      color: 'orange',
      scoreRange: [30, 49],
      description: 'Low fit for your active goal. Higher in empty calories, added sugars, or saturated fats relative to protein/fiber.',
    },
    very_bad: {
      key: 'very_bad',
      label: 'Very Bad',
      shortLabel: 'Goal Conflict',
      color: 'red',
      scoreRange: [0, 29],
      description: 'Strongly conflicts with your active athletic goal. Consider replacing with the recommended healthier whole-food swap.',
    },
  },

  // Allowed Supplements Whitelist (Evidence-based only; strictly no steroids, SARMs, fat burners, mass gainers)
  SUPPLEMENTS_WHITELIST: [
    {
      id: 'creatine_monohydrate',
      name: 'Creatine Monohydrate',
      category: 'Ergogenic Compound',
      form: 'Creapure / 100% Pure Micronized Powder',
      standardDosage: '3 - 5g daily',
      timing: 'Any time with water or a carbohydrate-containing meal (consistency matters over timing)',
      evidenceLevel: 'Grade A (Strongest Scientific Consensus - 700+ Clinical Trials)',
      whatItDoes:
        'Saturates intracellular phosphocreatine stores in skeletal muscle, accelerating adenosine triphosphate (ATP) resynthesis during explosive bodyweight efforts (pull-ups, dips, handstand push-ups). Enhances cellular hydration, neuromuscular motor unit recruitment, and intra-workout work capacity.',
      whoShouldSkip: [
        'Individuals with pre-existing renal insufficiency, chronic kidney disease, or single-kidney physiology.',
        'Individuals concurrently prescribed nephrotoxic pharmaceuticals (e.g. chronic NSAIDs, aminoglycosides) without physician clearance.',
        'Pregnant or breastfeeding individuals (limited controlled clinical safety data).',
        'Youth athletes under 18 years of age without explicit pediatric sports physician or pharmacist guidance.',
      ],
      howToBuySafely: [
        'Look for the official NAFDAC Registration Number on the tub or container packaging in Nigeria.',
        'Ensure the factory security foil seal is 100% intact beneath the lid; reject any unsealed or decanted powders.',
        'Verify third-party purity certification seals: Informed-Sport, NSF Certified for Sport, USP, or BSCG Certified.',
        'Purchase only from registered pharmacies, licensed healthcare dispensers, or authorized regional distributors.',
        'Strictly avoid unverified open-market bulk scoops, generic repackaged bags, or products with unlisted proprietary blends.',
      ],
      foodFirstAlternatives: [
        'Fresh catfish, mackerel, and wild tilapia (contain ~0.5g natural creatine per 100g portion).',
        'Lean beef suya and grass-fed red meat (contain ~0.45g natural creatine per 100g).',
        'Egg yolks and poultry (contain natural methyl donors and choline for endogenous creatine synthesis).',
      ],
      safetyNotes:
        'Creatine does not cause kidney damage in healthy individuals with normal renal clearance. Mild transient water retention is intracellular (within muscle fibers), not extracellular bloating. No high-dose loading phase is required; 3-5g daily achieves complete saturation in 21-28 days.',
    },
    {
      id: 'protein_powder',
      name: 'Protein Powder (Whey Isolate or Plant Blend)',
      category: 'Dietary Macronutrient Supplement',
      form: 'Whey Protein Isolate / Pea & Brown Rice Plant Blend',
      standardDosage: '20 - 30g protein per serving (1 scoop)',
      timing: 'Post-workout or between meals to hit daily protein target on tight internship days',
      evidenceLevel: 'Grade A (High Bioavailability & Amino Acid Completeness)',
      whatItDoes:
        'Provides all 9 essential amino acids with high branched-chain amino acid (BCAA) content, especially leucine (~2.5-3.0g/scoop), which triggers the mammalian target of rapamycin (mTOR) pathway to initiate muscle protein synthesis and connective tissue remodeling after calisthenic strain.',
      whoShouldSkip: [
        'Individuals with severe dairy / milk protein allergies (for whey; opt for pure pea or rice protein instead).',
        'Individuals with advanced end-stage renal disease (ESRD) or severe hepatic impairment requiring medical protein restriction.',
        'Youth athletes under 18 without parental and sports nutritionist supervision (whole food sources should always come first).',
        'Anyone taking medications that interact with high calcium or mineral absorption (take 2 hours apart).',
      ],
      howToBuySafely: [
        'Check for the verified NAFDAC registration mark and manufacturer batch lot numbers on the packaging.',
        'Reject tubs with broken tamper seals, missing lot codes, or fuzzy typographic printing indicating counterfeit product.',
        'Ensure the ingredient list explicitly states pure whey protein isolate/concentrate or pea protein, with NO "amino spiking" (cheap added glycine, taurine, or creatine used to artificially inflate nitrogen tests).',
        'Select brands certified by Informed-Choice or NSF to guarantee zero contamination with banned anabolic agents.',
        'Purchase through reputable pharmacy chains or verified direct importers in Lagos and nationwide.',
      ],
      foodFirstAlternatives: [
        'Ground crayfish (80% pure protein by dry weight, exceptionally rich in calcium, zinc, and iron).',
        'Boiled whole eggs or egg whites (biological value of 100 with complete essential amino acid profile).',
        'Steamed Moi Moi made from black-eyed beans and fortified with egg and fish (18g complete plant/animal protein).',
        'Grilled catfish, tilapia, or mackerel pepper soup (lean contractile protein and anti-inflammatory omega-3 fats).',
        'Honey beans (Ewa Oloyin) paired with roasted groundnuts for complete complementary amino acids.',
      ],
      safetyNotes:
        'Protein powder is simply a concentrated, dried food byproduct (from cheese whey or yellow peas). It is neither a steroid nor an artificial pharmaceutical. However, whole foods should provide at least 70-80% of daily protein for micronutrient, fiber, and gut microbiome health.',
    },
  ],

  // Prohibited substances statement
  PROHIBITED_SUBSTANCES_POLICY:
    'Body Forge strictly rejects anabolic steroids, SARMs, prohormones, fat burners, and proprietary mass gainers. They pose serious cardiovascular, hormonal, and psychological risks. Calisthenic excellence is built through progressive overload, restorative sleep, and nutrient-dense whole foods. We endorse zero commercial brands and provide zero affiliate links.',
};
