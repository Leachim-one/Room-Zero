/**
 * muscleTaxonomy.js
 * Room Zero Single Source of Truth for Muscle Anatomy & Visual Highlights.
 *
 * Each muscle definition provides:
 * - id: unique snake_case anatomical identifier
 * - anatomicalName: formal medical name (Latin / English)
 * - plainAlias: trainee-friendly common name used in UI chips
 * - region: core body region ('chest' | 'shoulders' | 'arms' | 'core' | 'back' | 'legs' | 'glutes')
 * - highlightMask: 3D bone-local ellipsoid for GLSL vertex distance deforming shader
 * - bodyMap2D: SVG path elements for the 2D anatomical body map
 */

export const MUSCLE_PALETTE = {
  primary: {
    hex: '#dc2626',        // Saturated red (Tailwind red-600 — matches Style Bible)
    glow: '#ef4444',       // Peak contraction red (Tailwind red-500)
    peak: '#b91c1c',       // Deep red shadow
    rgba: 'rgba(220, 38, 38, 0.90)',
  },
  secondary: {
    hex: '#f97316',        // Lighter red-orange / stabiliser (Tailwind orange-500)
    glow: '#fb923c',       // Soft orange highlight
    rgba: 'rgba(249, 115, 22, 0.58)',
  },
  neutral: {
    dark: '#475569',
    light: '#cbd5e1',      // Soft neutral anatomical grey
    strokeDark: '#334155',
    strokeLight: '#64748b',
  },
};

export const MUSCLE_TAXONOMY = {
  rectus_abdominis: {
    id: 'rectus_abdominis',
    anatomicalName: 'Rectus abdominis',
    plainAlias: 'Abs',
    region: 'core',
    view: 'front',
    highlightMask: {
      boneName: 'spine001',
      localCenter: [0.0, 0.08, 0.08],
      radii: [0.08, 0.16, 0.06],
      feather: 0.03,
      striations: 8,
    },
    bodyMap2D: {
      front: 'M 43,82 L 57,82 L 58,118 L 42,118 Z',
      back: null,
    },
  },

  obliques: {
    id: 'obliques',
    anatomicalName: 'Internal & External obliques',
    plainAlias: 'Obliques (side abs)',
    region: 'core',
    view: 'front',
    highlightMask: {
      boneName: 'spine001',
      localCenter: [0.12, 0.06, 0.04],
      radii: [0.06, 0.14, 0.05],
      feather: 0.03,
    },
    bodyMap2D: {
      front: 'M 35,82 L 42,82 L 41,118 L 33,114 Z M 65,82 L 58,82 L 59,118 L 67,114 Z',
      back: 'M 35,82 L 42,82 L 41,118 L 33,114 Z M 65,82 L 58,82 L 59,118 L 67,114 Z',
    },
  },

  hip_flexors: {
    id: 'hip_flexors',
    anatomicalName: 'Iliopsoas & Rectus femoris',
    plainAlias: 'Hip flexors',
    region: 'legs',
    view: 'front',
    highlightMask: {
      boneNames: ['thighL', 'thighR'],
      localCenter: [0.0, 0.14, 0.05],
      radii: [0.05, 0.12, 0.05],
      feather: 0.03,
    },
    bodyMap2D: {
      front: 'M 36,118 L 44,118 L 42,142 L 36,138 Z M 56,118 L 64,118 L 64,138 L 58,142 Z',
      back: null,
    },
  },

  pectoralis_major: {
    id: 'pectoralis_major',
    anatomicalName: 'Pectoralis major',
    plainAlias: 'Chest',
    region: 'chest',
    view: 'front',
    highlightMask: {
      boneName: 'spine003',
      localCenter: [0.0, 0.04, 0.10],
      radii: [0.14, 0.07, 0.07],
      feather: 0.04,
      striations: 4,
    },
    bodyMap2D: {
      front: 'M 35,58 C 42,56 48,60 50,62 C 52,60 58,56 65,58 C 67,68 62,78 50,80 C 38,78 33,68 35,58 Z',
      back: null,
    },
  },

  anterior_deltoid: {
    id: 'anterior_deltoid',
    anatomicalName: 'Anterior deltoid',
    plainAlias: 'Front shoulders',
    region: 'shoulders',
    view: 'front',
    highlightMask: {
      boneNames: ['shoulderL', 'shoulderR'],
      localCenter: [0.06, 0.02, 0.05],
      radii: [0.06, 0.07, 0.06],
      feather: 0.025,
    },
    bodyMap2D: {
      front: 'M 28,54 C 33,52 36,55 36,62 C 34,70 26,68 26,60 Z M 72,54 C 74,60 66,70 64,62 C 64,55 67,52 72,54 Z',
      back: null,
    },
  },

  lateral_deltoid: {
    id: 'lateral_deltoid',
    anatomicalName: 'Lateral deltoid',
    plainAlias: 'Side shoulders',
    region: 'shoulders',
    view: 'front',
    highlightMask: {
      boneNames: ['shoulderL', 'shoulderR'],
      localCenter: [0.08, 0.0, 0.0],
      radii: [0.05, 0.07, 0.05],
      feather: 0.025,
    },
    bodyMap2D: {
      front: 'M 25,56 C 28,54 30,56 29,66 C 24,68 22,62 25,56 Z M 75,56 C 78,62 76,68 71,66 C 70,56 72,54 75,56 Z',
      back: 'M 25,56 C 28,54 30,56 29,66 C 24,68 22,62 25,56 Z M 75,56 C 78,62 76,68 71,66 C 70,56 72,54 75,56 Z',
    },
  },

  posterior_deltoid: {
    id: 'posterior_deltoid',
    anatomicalName: 'Posterior deltoid',
    plainAlias: 'Rear shoulders',
    region: 'shoulders',
    view: 'back',
    highlightMask: {
      boneNames: ['shoulderL', 'shoulderR'],
      localCenter: [0.06, 0.02, -0.05],
      radii: [0.055, 0.065, 0.055],
      feather: 0.025,
    },
    bodyMap2D: {
      front: null,
      back: 'M 27,54 C 32,54 33,62 31,68 C 25,66 25,58 27,54 Z M 73,54 C 75,58 75,66 69,68 C 67,62 68,54 73,54 Z',
    },
  },

  triceps_brachii: {
    id: 'triceps_brachii',
    anatomicalName: 'Triceps brachii',
    plainAlias: 'Triceps',
    region: 'arms',
    view: 'back',
    highlightMask: {
      boneNames: ['upper_armL', 'upper_armR'],
      localCenter: [0.0, -0.09, -0.04],
      radii: [0.05, 0.10, 0.04],
      feather: 0.03,
    },
    bodyMap2D: {
      front: 'M 23,62 L 27,62 L 25,82 L 22,80 Z M 73,62 L 77,62 L 78,80 L 75,82 Z',
      back: 'M 23,60 C 27,60 28,68 27,82 C 24,80 22,70 23,60 Z M 77,60 C 78,70 76,80 73,82 C 72,68 73,60 77,60 Z',
    },
  },

  biceps_brachii: {
    id: 'biceps_brachii',
    anatomicalName: 'Biceps brachii',
    plainAlias: 'Biceps',
    region: 'arms',
    view: 'front',
    highlightMask: {
      boneNames: ['upper_armL', 'upper_armR'],
      localCenter: [0.0, -0.08, 0.04],
      radii: [0.045, 0.09, 0.04],
      feather: 0.025,
    },
    bodyMap2D: {
      front: 'M 24,62 C 28,62 29,70 28,80 L 25,80 Z M 76,62 C 75,80 72,80 71,70 C 72,62 76,62 76,62 Z',
      back: null,
    },
  },

  forearms: {
    id: 'forearms',
    anatomicalName: 'Brachioradialis & Forearm flexors',
    plainAlias: 'Forearms & Grip',
    region: 'arms',
    view: 'front',
    highlightMask: {
      boneNames: ['lower_armL', 'lower_armR'],
      localCenter: [0.0, -0.08, 0.02],
      radii: [0.04, 0.10, 0.04],
      feather: 0.02,
    },
    bodyMap2D: {
      front: 'M 20,84 L 26,84 L 21,108 L 18,106 Z M 80,84 L 74,84 L 79,108 L 82,106 Z',
      back: 'M 20,84 L 26,84 L 21,108 L 18,106 Z M 80,84 L 74,84 L 79,108 L 82,106 Z',
    },
  },

  serratus_anterior: {
    id: 'serratus_anterior',
    anatomicalName: 'Serratus anterior',
    plainAlias: 'Ribcage stabilisers',
    region: 'core',
    view: 'front',
    highlightMask: {
      boneName: 'spine002',
      localCenter: [0.10, 0.02, 0.04],
      radii: [0.04, 0.08, 0.04],
      feather: 0.02,
    },
    bodyMap2D: {
      front: 'M 35,76 L 39,78 L 38,92 L 34,88 Z M 65,76 L 61,78 L 62,92 L 66,88 Z',
      back: null,
    },
  },

  latissimus_dorsi: {
    id: 'latissimus_dorsi',
    anatomicalName: 'Latissimus dorsi',
    plainAlias: 'Lats (upper back)',
    region: 'back',
    view: 'back',
    highlightMask: {
      boneName: 'spine002',
      localCenter: [0.0, 0.05, -0.07],
      radii: [0.14, 0.12, 0.05],
      feather: 0.035,
    },
    bodyMap2D: {
      front: null,
      back: 'M 34,65 C 44,68 48,78 50,92 C 52,78 56,68 66,65 C 68,80 62,98 50,102 C 38,98 32,80 34,65 Z',
    },
  },

  trapezius: {
    id: 'trapezius',
    anatomicalName: 'Trapezius & Rhomboids',
    plainAlias: 'Upper back & Traps',
    region: 'back',
    view: 'back',
    highlightMask: {
      boneName: 'spine003',
      localCenter: [0.0, 0.08, -0.06],
      radii: [0.12, 0.10, 0.05],
      feather: 0.03,
    },
    bodyMap2D: {
      front: 'M 42,42 L 58,42 L 64,52 L 36,52 Z',
      back: 'M 50,42 L 65,52 L 58,74 L 50,82 L 42,74 L 35,52 Z',
    },
  },

  erector_spinae: {
    id: 'erector_spinae',
    anatomicalName: 'Erector spinae',
    plainAlias: 'Lower back (spinal erectors)',
    region: 'back',
    view: 'back',
    highlightMask: {
      boneName: 'spine001',
      localCenter: [0.0, 0.04, -0.06],
      radii: [0.06, 0.12, 0.04],
      feather: 0.03,
    },
    bodyMap2D: {
      front: null,
      back: 'M 46,88 L 54,88 L 54,114 L 46,114 Z',
    },
  },

  gluteus_maximus: {
    id: 'gluteus_maximus',
    anatomicalName: 'Gluteus maximus',
    plainAlias: 'Glutes',
    region: 'glutes',
    view: 'back',
    highlightMask: {
      boneName: 'spine',
      localCenter: [0.0, -0.04, -0.08],
      radii: [0.12, 0.10, 0.07],
      feather: 0.035,
    },
    bodyMap2D: {
      front: null,
      back: 'M 37,112 C 43,108 50,112 50,118 C 50,112 57,108 63,112 C 67,126 58,138 50,136 C 42,138 33,126 37,112 Z',
    },
  },

  gluteus_medius: {
    id: 'gluteus_medius',
    anatomicalName: 'Gluteus medius & minimus',
    plainAlias: 'Side glutes (hip abductors)',
    region: 'glutes',
    view: 'back',
    highlightMask: {
      boneName: 'pelvis',
      localCenter: [0.14, 0.0, -0.04],
      radii: [0.06, 0.08, 0.05],
      feather: 0.025,
    },
    bodyMap2D: {
      front: 'M 33,114 L 38,114 L 37,126 L 32,122 Z M 67,114 L 62,114 L 63,126 L 68,122 Z',
      back: 'M 33,112 L 39,112 L 37,126 L 32,122 Z M 67,112 L 61,112 L 63,126 L 68,122 Z',
    },
  },

  quadriceps_femoris: {
    id: 'quadriceps_femoris',
    anatomicalName: 'Quadriceps femoris',
    plainAlias: 'Quads',
    region: 'legs',
    view: 'front',
    highlightMask: {
      boneNames: ['thighL', 'thighR'],
      localCenter: [0.0, -0.08, 0.04],
      radii: [0.07, 0.16, 0.06],
      feather: 0.03,
    },
    bodyMap2D: {
      front: 'M 35,128 C 44,128 44,155 42,168 L 34,164 Z M 65,128 C 56,128 56,155 58,168 L 66,164 Z',
      back: null,
    },
  },

  hamstrings: {
    id: 'hamstrings',
    anatomicalName: 'Biceps femoris & Semitendinosus',
    plainAlias: 'Hamstrings',
    region: 'legs',
    view: 'back',
    highlightMask: {
      boneNames: ['thighL', 'thighR'],
      localCenter: [0.0, -0.08, -0.04],
      radii: [0.065, 0.15, 0.055],
      feather: 0.03,
    },
    bodyMap2D: {
      front: null,
      back: 'M 35,138 L 45,138 L 43,168 L 35,166 Z M 55,138 L 65,138 L 65,166 L 57,168 Z',
    },
  },

  adductors: {
    id: 'adductors',
    anatomicalName: 'Adductor longus & magnus',
    plainAlias: 'Inner thighs (adductors)',
    region: 'legs',
    view: 'front',
    highlightMask: {
      boneNames: ['thighL', 'thighR'],
      localCenter: [0.04, -0.06, 0.0],
      radii: [0.045, 0.12, 0.045],
      feather: 0.025,
    },
    bodyMap2D: {
      front: 'M 42,126 L 47,126 L 43,156 L 40,154 Z M 58,126 L 53,126 L 57,156 L 60,154 Z',
      back: 'M 42,126 L 47,126 L 43,156 L 40,154 Z M 58,126 L 53,126 L 57,156 L 60,154 Z',
    },
  },

  calves: {
    id: 'calves',
    anatomicalName: 'Gastrocnemius & Soleus',
    plainAlias: 'Calves',
    region: 'legs',
    view: 'back',
    highlightMask: {
      boneNames: ['shinL', 'shinR'],
      localCenter: [0.0, 0.06, -0.03],
      radii: [0.05, 0.11, 0.04],
      feather: 0.025,
    },
    bodyMap2D: {
      front: 'M 35,174 L 41,174 L 40,192 L 36,192 Z M 59,174 L 65,174 L 64,192 L 60,192 Z',
      back: 'M 34,172 C 42,172 42,185 39,194 L 35,192 Z M 66,172 C 58,172 58,185 61,194 L 65,192 Z',
    },
  },

  tibialis_anterior: {
    id: 'tibialis_anterior',
    anatomicalName: 'Tibialis anterior',
    plainAlias: 'Shins',
    region: 'legs',
    view: 'front',
    bodyMap2D: {
      front: 'M 37,172 L 41,172 L 40,190 L 36,190 Z M 59,172 L 63,172 L 64,190 L 60,190 Z',
      back: null,
    },
  },

  rhomboids_mid_back: {
    id: 'rhomboids_mid_back',
    anatomicalName: 'Rhomboids & Middle Trapezius',
    plainAlias: 'Mid-back',
    region: 'back',
    view: 'back',
    bodyMap2D: {
      front: null,
      back: 'M 42,56 L 58,56 L 56,74 L 44,74 Z',
    },
  },
};

// Aliases mapping both Style Bible 21 names and catalogue legacy keys
const ALIAS_MAP = {
  abs: 'rectus_abdominis',
  core: 'rectus_abdominis',
  lower_abs: 'rectus_abdominis',
  chest: 'pectoralis_major',
  pectorals: 'pectoralis_major',
  pectoralis: 'pectoralis_major',
  shoulders: 'anterior_deltoid',
  deltoids: 'anterior_deltoid',
  front_delts: 'anterior_deltoid',
  side_delts: 'lateral_deltoid',
  rear_delts: 'posterior_deltoid',
  triceps: 'triceps_brachii',
  biceps: 'biceps_brachii',
  back: 'latissimus_dorsi',
  lats: 'latissimus_dorsi',
  rhomboids_mid_back: 'rhomboids_mid_back',
  upper_back: 'trapezius',
  traps: 'trapezius',
  lower_back: 'erector_spinae',
  glutes: 'gluteus_maximus',
  quadriceps: 'quadriceps_femoris',
  quads: 'quadriceps_femoris',
  legs: 'quadriceps_femoris',
  hams: 'hamstrings',
  hamstring: 'hamstrings',
  forearms: 'forearms',
  grip: 'forearms',
  calves: 'calves',
  calf: 'calves',
  hip_flexor: 'hip_flexors',
  hip_flexors: 'hip_flexors',
  hip_abductors: 'gluteus_medius',
  abductors: 'gluteus_medius',
  adductors: 'adductors',
  tibialis_anterior: 'tibialis_anterior',
};

/**
 * Helper to retrieve muscle metadata safely with alias resolution
 */
export const getMuscle = (muscleKey) => {
  if (!muscleKey) {
    return {
      id: 'core',
      anatomicalName: 'Core',
      plainAlias: 'Core',
      region: 'core',
      view: 'front',
      bodyMap2D: { front: null, back: null },
    };
  }

  const normalized = String(muscleKey).toLowerCase().trim().replace(/-/g, '_');
  const targetId = ALIAS_MAP[normalized] || normalized;

  return (
    MUSCLE_TAXONOMY[targetId] || {
      id: targetId,
      anatomicalName: targetId.replace(/_/g, ' '),
      plainAlias: targetId.replace(/_/g, ' '),
      region: 'core',
      view: 'front',
      bodyMap2D: { front: null, back: null },
    }
  );
};
