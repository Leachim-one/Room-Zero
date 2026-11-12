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
    hex: '#ea580c',        // Saturated red-orange (Tailwind orange-600)
    glow: '#f97316',       // Brighter highlight core (Tailwind orange-500)
    peak: '#ef4444',       // Saturated red peak contraction (Tailwind red-500)
    rgba: 'rgba(234, 88, 12, 0.88)',
  },
  secondary: {
    hex: '#f59e0b',        // Amber (Tailwind amber-500)
    glow: '#fbbf24',       // Light amber
    rgba: 'rgba(245, 158, 11, 0.55)',
  },
  neutral: {
    dark: '#1e293b',       // Slate 800 (unworked muscle in dark mode)
    light: '#e2e8f0',      // Slate 200 (unworked muscle in light mode)
    strokeDark: '#334155',
    strokeLight: '#cbd5e1',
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
      striations: 8, // Segmented 6/8-pack transverse bands
    },
    // 2D SVG path coordinates for the front body silhouette (viewBox 0 0 100 200)
    bodyMap2D: {
      front: 'M 43,82 L 57,82 L 58,118 L 42,118 Z',
      back: null,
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
      back: 'M 28,54 C 33,52 36,55 36,62 C 34,70 26,68 26,60 Z M 72,54 C 74,60 66,70 64,62 C 64,55 67,52 72,54 Z',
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
};

/**
 * Helper to retrieve muscle metadata safely
 */
export const getMuscle = (muscleId) => {
  return (
    MUSCLE_TAXONOMY[muscleId] || {
      id: muscleId,
      anatomicalName: muscleId.replace(/_/g, ' '),
      plainAlias: muscleId.replace(/_/g, ' '),
      region: 'core',
      view: 'front',
      bodyMap2D: { front: null, back: null },
    }
  );
};
