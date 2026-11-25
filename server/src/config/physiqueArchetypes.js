/**
 * Body Forge Goal Physique Archetypes, 3-Milestone Proportion Targets & Clinical Safety Floor (R8 / Phase Q6)
 *
 * Strictly deterministic configuration:
 * - Never estimates body-fat percentage (%) or rates/compares bodies against other people.
 * - Enforces a healthy leanness floor (BMI >= 18.5, Waist-to-Height >= 0.40) and <= 1% weekly weight-loss cap.
 * - Includes an explicit genetic clavicle/insertion disclaimer.
 */

export const PHYSIQUE_SAFETY_FLOOR = Object.freeze({
  MIN_HEALTHY_BMI: 18.5,
  MIN_WAIST_TO_HEIGHT_RATIO: 0.4,
  MAX_WEEKLY_WEIGHT_LOSS_PCT: 1.0,
  MAX_WEEKLY_VOLUME_GROWTH_PCT: 10.0,
  GENETIC_DISCLAIMER:
    'Every human frame has unique clavicle width, muscle belly insertions, and bone structure. These proportion ratios are directional athletic benchmarks for your own progress — never a body comparison or an invitation for extreme dieting.',
  NO_BF_ESTIMATE_RULE:
    'Room Zero never estimates body-fat percentages or assigns numeric attractiveness scores. Focus stays on functional strength, posture, symmetry, and sustainable recovery.',
  HEALTH_FLOOR_WARNING:
    'Your current weight or waist ratio is at or below the clinical healthy leanness floor (BMI < 18.5 or Waist-to-Height < 0.40). Caloric deficits and waist-reduction goals are paused; focus on nourishing maintenance/surplus calories and progressive strength.',
});

export const PHYSIQUE_ARCHETYPES = Object.freeze({
  lean_athletic: {
    key: 'lean_athletic',
    name: 'Lean Athletic V-Taper (Defined & Proportional)',
    tagline:
      'Low-bulk athletic definition: broad deltoids, V-taper lats, chiseled upper chest, defined arms, and visible core control.',
    description:
      'Modeled on an agile, defined athletic build (inspired by a lean, muscular V-taper frame): prioritizes lateral/anterior deltoid width, upper-chest shelf, lat taper, crisp arm definition (triceps + biceps), and core control without powerlifting bulk.',
    musclePriorityWeights: {
      shoulders: 1.3,
      chest: 1.25,
      back: 1.25,
      abs: 1.25,
      triceps: 1.2,
      biceps: 1.2,
      legs: 1.05,
      glutes: 1.05,
    },
    milestones: [
      {
        milestoneNumber: 1,
        key: 'milestone_1_foundation',
        title: 'Milestone 1: Structural Posture & Core Control',
        summary: 'Scapular stability, hollow-body core control, and balanced >=2x/week full-body baseline.',
        targetRatios: {
          shouldersToWaist: 1.35,
          chestToWaist: 1.18,
          armToWaist: 0.4,
          thighToWaist: 0.64,
        },
      },
      {
        milestoneNumber: 2,
        key: 'milestone_2_vtaper',
        title: 'Milestone 2: V-Taper Deltoid, Lat & Upper-Chest Expansion',
        summary: 'Widening shoulder-to-waist taper via overhead pike pressing, wide/archer pulling, and direct arm volume.',
        targetRatios: {
          shouldersToWaist: 1.44,
          chestToWaist: 1.25,
          armToWaist: 0.43,
          thighToWaist: 0.66,
        },
      },
      {
        milestoneNumber: 3,
        key: 'milestone_3_defined_athletic',
        title: 'Milestone 3: Lean Defined Athletic Symmetry',
        summary: 'Peak V-taper proportions, high-density calisthenic leverage, and balanced upper/lower athletic definition.',
        targetRatios: {
          shouldersToWaist: 1.52,
          chestToWaist: 1.32,
          armToWaist: 0.46,
          thighToWaist: 0.68,
        },
      },
    ],
  },

  balanced_calisthenics: {
    key: 'balanced_calisthenics',
    name: 'Balanced Street Calisthenics Mastery',
    tagline: 'Equal upper, lower, and core strength expression for advanced gymnastic skills.',
    description:
      'Distributes weekly volume evenly across all movement planes for handstands, front levers, and pistol squats.',
    musclePriorityWeights: {
      shoulders: 1.15,
      chest: 1.15,
      back: 1.2,
      abs: 1.2,
      triceps: 1.15,
      biceps: 1.15,
      legs: 1.15,
      glutes: 1.1,
    },
    milestones: [
      {
        milestoneNumber: 1,
        key: 'milestone_1_foundation',
        title: 'Milestone 1: Fundamental Control',
        summary: 'Full ROM push-ups, rows, squats, and hollow holds.',
        targetRatios: {
          shouldersToWaist: 1.34,
          chestToWaist: 1.18,
          armToWaist: 0.4,
          thighToWaist: 0.65,
        },
      },
      {
        milestoneNumber: 2,
        key: 'milestone_2_vtaper',
        title: 'Milestone 2: Intermediate Leverage',
        summary: 'Archer variations, elevated pike push-ups, and single-leg progressions.',
        targetRatios: {
          shouldersToWaist: 1.42,
          chestToWaist: 1.24,
          armToWaist: 0.43,
          thighToWaist: 0.67,
        },
      },
      {
        milestoneNumber: 3,
        key: 'milestone_3_defined_athletic',
        title: 'Milestone 3: Elite Skill Readiness',
        summary: 'High-tension straight-arm and unilateral mastery.',
        targetRatios: {
          shouldersToWaist: 1.48,
          chestToWaist: 1.28,
          armToWaist: 0.45,
          thighToWaist: 0.69,
        },
      },
    ],
  },

  mass_builder: {
    key: 'mass_builder',
    name: 'Athletic Mass & Density',
    tagline: 'Higher mechanical tension and hypertrophy volume across chest, back, arms, and legs.',
    description:
      'Maximizes weekly hard sets and slow eccentric time-under-tension for overall muscular thickness.',
    musclePriorityWeights: {
      chest: 1.25,
      back: 1.25,
      shoulders: 1.2,
      legs: 1.2,
      triceps: 1.2,
      biceps: 1.2,
      glutes: 1.15,
      abs: 1.1,
    },
    milestones: [
      {
        milestoneNumber: 1,
        key: 'milestone_1_foundation',
        title: 'Milestone 1: Hypertrophy Base',
        summary: 'High-quality volume accumulation across all major compounds.',
        targetRatios: {
          shouldersToWaist: 1.36,
          chestToWaist: 1.2,
          armToWaist: 0.41,
          thighToWaist: 0.66,
        },
      },
      {
        milestoneNumber: 2,
        key: 'milestone_2_vtaper',
        title: 'Milestone 2: Upper & Lower Mass Expansion',
        summary: 'Progressive 3-1-2-0 hypertrophy tempo and deep stretch loading.',
        targetRatios: {
          shouldersToWaist: 1.45,
          chestToWaist: 1.28,
          armToWaist: 0.45,
          thighToWaist: 0.7,
        },
      },
      {
        milestoneNumber: 3,
        key: 'milestone_3_defined_athletic',
        title: 'Milestone 3: Peak Calisthenic Muscularity',
        summary: 'Full-frame muscular density with preserved joint mobility.',
        targetRatios: {
          shouldersToWaist: 1.52,
          chestToWaist: 1.34,
          armToWaist: 0.47,
          thighToWaist: 0.72,
        },
      },
    ],
  },
});
