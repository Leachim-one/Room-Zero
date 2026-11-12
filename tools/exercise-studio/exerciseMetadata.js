/**
 * exerciseMetadata.js
 * Comprehensive authored metadata for all 69 calisthenic exercises in Room Zero.
 * Generated for Phase 2 Full Catalogue Migration.
 */

export const EXERCISE_METADATA = {
  "wall_pushup": {
    "exerciseId": "wall_pushup",
    "name": "Wall Push-Up",
    "summary": "Entry-level vertical pushing progression building foundational pectoral activation and wrist reconditioning.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "LOWERING (ECCENTRIC)",
        "t0": 0.5,
        "t1": 1.1
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.1,
        "t1": 1.5
      },
      {
        "name": "PRESSING (CONCENTRIC)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "pectoralis_major"
      ],
      "secondary": [
        "anterior_deltoid",
        "triceps_brachii"
      ]
    },
    "steps": [
      "Stand an arm length away facing wall with feet planted.",
      "Place palms flat against wall at shoulder height and width.",
      "Lower chest smoothly toward wall bending elbows to 45 degrees.",
      "Pause briefly when nose or chest approaches wall.",
      "Press through palms returning smoothly to locked arm starting position."
    ],
    "breathing": "Inhale smoothly while leaning in; exhale through pursed lips when pushing away.",
    "mistakes": [
      "Flaring elbows out horizontally at 90 degrees",
      "Allowing hips to sag toward wall or arching lower back",
      "Lifting heels prematurely off the floor"
    ],
    "safetyNote": "Ideal for wrist reconditioning; maintain a rigid plank line with zero spinal shear.",
    "variations": {
      "easier": null,
      "harder": "incline_pushup"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "incline_pushup": {
    "exerciseId": "incline_pushup",
    "name": "Incline Push-Up (Counter / Bench)",
    "summary": "Angle-reduced push-up regression emphasizing pectoralis major and triceps recruitment with minimal spinal shear.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "LOWERING (ECCENTRIC)",
        "t0": 0.5,
        "t1": 1.1
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.1,
        "t1": 1.5
      },
      {
        "name": "PRESSING (CONCENTRIC)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "pectoralis_major"
      ],
      "secondary": [
        "triceps_brachii",
        "anterior_deltoid"
      ]
    },
    "steps": [
      "Place hands shoulder-width on bench edge with straight body.",
      "Lower chest toward bench by bending elbows back at 45 degrees.",
      "Touch chest lightly to bench without resting weight.",
      "Press forcefully through palms returning to full elbow lockout."
    ],
    "breathing": "Inhale on the descent; exhale forcefully while pressing up to lockout.",
    "mistakes": [
      "Flaring elbows outward at 90 degrees stressing shoulders",
      "Sagging hips or arching lower back during the press",
      "Bouncing chest off the bench surface"
    ],
    "safetyNote": "Ensure the bench or elevated surface is completely stable and cannot slide during pressing.",
    "variations": {
      "easier": "wall_pushup",
      "harder": "knee_pushup"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "knee_pushup": {
    "exerciseId": "knee_pushup",
    "name": "Knee Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the chest through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "chest"
      ],
      "secondary": [
        "triceps",
        "shoulders"
      ]
    },
    "steps": [
      "Pivot from knees on soft mat",
      "Maintain straight line from knees through shoulders",
      "Elbows track back like an arrow"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Butt sticking up in the air",
      "Short-changing depth"
    ],
    "safetyNote": "Cushion knees to avoid direct patellar compression.",
    "variations": {
      "easier": null,
      "harder": "pushup_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "standard_pushup": {
    "exerciseId": "standard_pushup",
    "name": "Standard Military Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the chest through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "chest"
      ],
      "secondary": [
        "triceps",
        "shoulders"
      ]
    },
    "steps": [
      "Hands slightly wider than shoulder width",
      "Squeeze glutes and brace core hard",
      "Chest touches floor, full lockout at top"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Anterior pelvic tilt / sagging hips",
      "Head drooping forward"
    ],
    "safetyNote": "Rotate hands out 10-15 degrees if wrist comfort requires it.",
    "variations": {
      "easier": null,
      "harder": "pushup_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "diamond_pushup": {
    "exerciseId": "diamond_pushup",
    "name": "Diamond Close-Grip Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the chest through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "chest"
      ],
      "secondary": [
        "triceps",
        "shoulders"
      ]
    },
    "steps": [
      "Index fingers and thumbs forming diamond shape",
      "Keep elbows tucked tightly to ribs",
      "Press through palms to scorch triceps and inner chest"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Elbow flare putting torque on joints",
      "Incomplete lockout"
    ],
    "safetyNote": "Step hands 2 inches apart if inner wrist feels pinched.",
    "variations": {
      "easier": null,
      "harder": "pushup_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "archer_pushup": {
    "exerciseId": "archer_pushup",
    "name": "Archer Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the chest through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "chest"
      ],
      "secondary": [
        "triceps",
        "shoulders"
      ]
    },
    "steps": [
      "Wide hand placement",
      "Lower body toward one arm while opposite arm straightens fully like a bow",
      "Alternate sides each rep"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Bending the straight support arm",
      "Twisting hips sideways"
    ],
    "safetyNote": "High lateral shoulder shear: keep shoulder blades retracted.",
    "variations": {
      "easier": null,
      "harder": "pushup_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "pseudo_planche_pushup": {
    "exerciseId": "pseudo_planche_pushup",
    "name": "Pseudo-Planche Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the chest through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "chest"
      ],
      "secondary": [
        "shoulders",
        "abs"
      ]
    },
    "steps": [
      "Hands at waist level fingers pointing backward or sideways",
      "Lean forward aggressively over hands",
      "Maintain protracted scapula at top"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Losing the forward lean at the bottom",
      "Spinal extension"
    ],
    "safetyNote": "Warm up wrists thoroughly before attempting planche lean angles.",
    "variations": {
      "easier": null,
      "harder": "pushup_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "one_arm_pushup": {
    "exerciseId": "one_arm_pushup",
    "name": "One-Arm Push-Up Progression",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the chest through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "chest"
      ],
      "secondary": [
        "triceps",
        "abs"
      ]
    },
    "steps": [
      "Feet set wide for tripod stability",
      "Single working arm placed directly under chest center",
      "Resist rotational torque with intense core anti-rotation brace"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Twisting torso toward floor",
      "Short depth"
    ],
    "safetyNote": "Maximum calisthenic chest loading: discontinue if shoulder impingement triggers.",
    "variations": {
      "easier": null,
      "harder": "pushup_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "bench_dips": {
    "exerciseId": "bench_dips",
    "name": "Chair / Edge Dips",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the triceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "triceps"
      ],
      "secondary": [
        "shoulders"
      ]
    },
    "steps": [
      "Hands on sturdy edge behind hips",
      "Legs bent at 90 degrees or straight for more load",
      "Lower until upper arms are parallel to floor"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Shrugging shoulders into neck",
      "Dipping too deep past 90 degrees"
    ],
    "safetyNote": "Keep back skimming close to the chair edge to protect anterior shoulder capsule.",
    "variations": {
      "easier": null,
      "harder": "triceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "bodyweight_triceps_extension": {
    "exerciseId": "bodyweight_triceps_extension",
    "name": "Floor / Table Triceps Extension",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the triceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "triceps"
      ],
      "secondary": []
    },
    "steps": [
      "Kneeling or plank position with hands forward",
      "Lower forearms to floor by bending only elbows",
      "Extend elbows forcefully to press back up"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Pushing from shoulders instead of triceps",
      "Dropping hips"
    ],
    "safetyNote": "Focus on pure elbow extension without joint snapping.",
    "variations": {
      "easier": null,
      "harder": "triceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "tiger_bend_pushup": {
    "exerciseId": "tiger_bend_pushup",
    "name": "Tiger Bend Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the triceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "triceps"
      ],
      "secondary": [
        "shoulders"
      ]
    },
    "steps": [
      "Lower into bottom pushup",
      "Rock back onto forearms",
      "Shift forward and explode upward through triceps lockout"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Losing body plank tension",
      "Momentum jerking"
    ],
    "safetyNote": "Elite joint stress: only for conditioned calisthenic athletes.",
    "variations": {
      "easier": null,
      "harder": "triceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "pike_pushup": {
    "exerciseId": "pike_pushup",
    "name": "Floor Pike Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "triceps"
      ]
    },
    "steps": [
      "Hips high in air forming an inverted V",
      "Head moves forward of hands in a tripod trajectory",
      "Press back and upward through ears"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Dropping hips into standard pushup",
      "Flaring elbows outward"
    ],
    "safetyNote": "Look toward your toes, not at the floor, to maintain neutral cervical spine.",
    "variations": {
      "easier": "elevated_pike_pushup",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "elevated_pike_pushup": {
    "exerciseId": "elevated_pike_pushup",
    "name": "Feet-Elevated Pike Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "triceps"
      ]
    },
    "steps": [
      "Toes elevated on chair or bed",
      "Torso as vertical over hands as mobility allows",
      "Lower crown of head gently toward floor"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Rushing bottom reversal",
      "Loose core"
    ],
    "safetyNote": "Ensure foot elevation point is sturdy and does not slide.",
    "variations": {
      "easier": "wall_walks",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "wall_handstand_hold": {
    "exerciseId": "wall_handstand_hold",
    "name": "Wall Handstand Hold",
    "summary": "Isometric calisthenic hold strengthening shoulders and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "abs"
      ]
    },
    "steps": [
      "Kick or walk up wall facing wall or away",
      "Push floor away actively to elevate shoulder girdle",
      "Squeeze hollow body shape"
    ],
    "breathing": "Maintain continuous shallow diaphragmatic breathing while keeping abdominal wall braced.",
    "mistakes": [
      "Banana back arching",
      "Collapsing into shoulders"
    ],
    "safetyNote": "Learn the pirouette bail-out technique before holding to muscular fatigue.",
    "variations": {
      "easier": "wall_handstand_pushup",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "wall_handstand_pushup": {
    "exerciseId": "wall_handstand_pushup",
    "name": "Wall Handstand Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "triceps",
        "chest"
      ]
    },
    "steps": [
      "Inverted against wall",
      "Tripod lowering path with elbows tucked 45 degrees",
      "Drive through palms to full overhead lockout"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Head slamming on floor",
      "Flared elbows"
    ],
    "safetyNote": "Place a folded towel under head as safety depth marker.",
    "variations": {
      "easier": "handstand_shoulder_taps",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "doorframe_row": {
    "exerciseId": "doorframe_row",
    "name": "Doorframe Calisthenic Row",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the back through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "back"
      ],
      "secondary": [
        "biceps"
      ]
    },
    "steps": [
      "Grip sturdy doorframe with both hands at chest height",
      "Lean back at 45 degrees with straight arms",
      "Pull chest smoothly to doorframe squeezing shoulder blades"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Leading with hips rather than chest",
      "Loose grip"
    ],
    "safetyNote": "Check doorframe integrity before leaning full weight.",
    "variations": {
      "easier": null,
      "harder": "pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "prone_cobra": {
    "exerciseId": "prone_cobra",
    "name": "Prone Cobra & Scapular Squeeze",
    "summary": "Isometric calisthenic hold strengthening back and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "back"
      ],
      "secondary": []
    },
    "steps": [
      "Lie flat on stomach",
      "Lift chest and hands off floor, rotating thumbs toward ceiling",
      "Pinch shoulder blades hard together and down"
    ],
    "breathing": "Maintain continuous shallow diaphragmatic breathing while keeping abdominal wall braced.",
    "mistakes": [
      "Craning neck backward",
      "Holding breath"
    ],
    "safetyNote": "Strengthens rhomboids and lower traps with zero spinal compression.",
    "variations": {
      "easier": null,
      "harder": "pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "floor_lat_pulldown": {
    "exerciseId": "floor_lat_pulldown",
    "name": "Floor Prone Lat Slide",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the back through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "back"
      ],
      "secondary": [
        "biceps"
      ]
    },
    "steps": [
      "Lie face down on smooth floor with socks or towel under palms",
      "Press palms into floor and pull body forward using pure lats",
      "Slide backward under control"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Using feet to push body",
      "Not pressing into floor"
    ],
    "safetyNote": "Keep spine neutral.",
    "variations": {
      "easier": null,
      "harder": "pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "table_inverted_row": {
    "exerciseId": "table_inverted_row",
    "name": "Table Inverted Row (Under Sturdy Table)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the back through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "back"
      ],
      "secondary": [
        "biceps"
      ]
    },
    "steps": [
      "Lie under strong table gripping outer edge",
      "Keep body in rigid plank with heels on floor",
      "Pull sternum up to touch bottom of table"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Sagging hips",
      "Using lightweight unanchored table"
    ],
    "safetyNote": "MANDATORY: Ensure table is heavy and cannot tip. If unsure, use doorframe rows.",
    "variations": {
      "easier": null,
      "harder": "pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "towel_door_row": {
    "exerciseId": "towel_door_row",
    "name": "Towel-in-Door Horizontal Row",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the back through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "back"
      ],
      "secondary": [
        "biceps"
      ]
    },
    "steps": [
      "Knot two bath towels through opposite side of closed door",
      "Lean back deeply with straight arms",
      "Row chest to door edge pulling elbows back"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Door opening toward you (must close AWAY from you)",
      "Loose knot"
    ],
    "safetyNote": "Only perform on doors that close AWAY from your pull vector.",
    "variations": {
      "easier": null,
      "harder": "pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "doorframe_biceps_curl": {
    "exerciseId": "doorframe_biceps_curl",
    "name": "Bodyweight Doorframe Biceps Curl",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Hold doorframe with underhand grip close to face",
      "Lean back slightly and curl forehead to hand using isolated biceps flex",
      "Pause at peak contraction without losing body tension.",
      "Return under strict control to starting position and reset."
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Using shoulder momentum",
      "Moving elbow position"
    ],
    "safetyNote": "Low impact, high mind-muscle isolation.",
    "variations": {
      "easier": "seated_towel_hammer_curl",
      "harder": "biceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "towel_isometric_curl": {
    "exerciseId": "towel_isometric_curl",
    "name": "Towel Maximal Biceps Isometric",
    "summary": "Isometric calisthenic hold strengthening biceps and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Stand on middle of sturdy bath towel with elbows pinned at 90 degrees",
      "Pull upward against towel with 100% maximal effort",
      "Squeeze biceps with violent contraction"
    ],
    "breathing": "Maintain continuous shallow diaphragmatic breathing while keeping abdominal wall braced.",
    "mistakes": [
      "Leaning backward to cheat angle",
      "Relaxing before timer ends"
    ],
    "safetyNote": "Build up force gradually over first 3 seconds to protect elbow tendon.",
    "variations": {
      "easier": "backpack_biceps_curl",
      "harder": "biceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "deadbug": {
    "exerciseId": "deadbug",
    "name": "Deadbug Spinal Neutral",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the abs through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "abs"
      ],
      "secondary": []
    },
    "steps": [
      "Lie on back pressing lumbar spine into floor with zero gap",
      "Extend opposite arm and leg slowly",
      "Return and switch sides"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Lower back arching off floor",
      "Rushing tempo"
    ],
    "safetyNote": "Gold standard rehab core exercise for deep transverse abdominis activation.",
    "variations": {
      "easier": null,
      "harder": "core_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "bench_seated_knee_tuck": {
    "exerciseId": "bench_seated_knee_tuck",
    "name": "Seated Bench Knee Tuck (In-and-Outs)",
    "summary": "Seated core compression exercise targeting the rectus abdominis through synchronized hip and knee flexion.",
    "duration": 2,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.4
      },
      {
        "name": "TUCKING (RAISING)",
        "t0": 0.4,
        "t1": 0.9
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 0.9,
        "t1": 1.3
      },
      {
        "name": "RETURN (EXTENDING)",
        "t0": 1.3,
        "t1": 2
      }
    ],
    "muscles": {
      "primary": [
        "rectus_abdominis"
      ],
      "secondary": [
        "hip_flexors"
      ]
    },
    "steps": [
      "Sit on bench edge gripping sides behind hips with chest up.",
      "Lean torso back ~40 degrees while extending legs outward.",
      "Pull knees smoothly toward chest while crunching abs.",
      "Pause at peak contraction without letting feet touch ground.",
      "Extend legs under strict control back to starting position."
    ],
    "breathing": "Inhale on extension; exhale forcefully as knees compress into chest.",
    "mistakes": [
      "Swinging legs using hip momentum instead of abdominal flexion",
      "Rounding the lower back excessively or losing grip support",
      "Letting heels drop and rest on floor between reps"
    ],
    "safetyNote": "Maintain constant spinal tension and grip support to protect lumbar vertebrae during full extension.",
    "variations": {
      "easier": "lying_leg_raise",
      "harder": "lsit_floor"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "plank_hold": {
    "exerciseId": "plank_hold",
    "name": "Rigid Forearm Plank Hold",
    "summary": "Isometric calisthenic hold strengthening abs and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "abs"
      ],
      "secondary": [
        "shoulders"
      ]
    },
    "steps": [
      "Forearms parallel on floor",
      "Posterior pelvic tilt: tuck pelvis under and squeeze glutes hard",
      "Pull elbows toward toes isometrically"
    ],
    "breathing": "Maintain continuous shallow diaphragmatic breathing while keeping abdominal wall braced.",
    "mistakes": [
      "Sagging lumbar spine",
      "Piking hips upward"
    ],
    "safetyNote": "Stop immediately if lower back takes the load instead of abs.",
    "variations": {
      "easier": null,
      "harder": "core_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "lying_leg_raise": {
    "exerciseId": "lying_leg_raise",
    "name": "Lying Leg Raise with Hip Lift",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the abs through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "abs"
      ],
      "secondary": []
    },
    "steps": [
      "Lie flat with hands beside hips",
      "Raise straight legs to 90 degrees then lift hips 2 inches off floor",
      "Lower under strict 3-second negative without arching back"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Using swing momentum",
      "Arching back on descent"
    ],
    "safetyNote": "Bend knees slightly if hip flexors pop or lower back arches.",
    "variations": {
      "easier": null,
      "harder": "core_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "hollow_body_hold": {
    "exerciseId": "hollow_body_hold",
    "name": "Gymnastic Hollow Body Hold",
    "summary": "Isometric calisthenic hold strengthening abs and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "abs"
      ],
      "secondary": []
    },
    "steps": [
      "Lower back glued to floor",
      "Arms overhead pointing back and legs extended 6 inches off ground",
      "Form an unbroken banana-shaped arc"
    ],
    "breathing": "Maintain continuous shallow diaphragmatic breathing while keeping abdominal wall braced.",
    "mistakes": [
      "Gap under lower back",
      "Chin buried in chest"
    ],
    "safetyNote": "If lower back leaves floor, bring arms forward or bend knees to maintain contact.",
    "variations": {
      "easier": null,
      "harder": "core_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "lsit_floor": {
    "exerciseId": "lsit_floor",
    "name": "Floor L-Sit Progression",
    "summary": "Isometric calisthenic hold strengthening abs and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "abs"
      ],
      "secondary": [
        "triceps",
        "legs"
      ]
    },
    "steps": [
      "Hands on floor beside hips with locked elbows",
      "Depress shoulders downward hard to lift hips and legs",
      "Tuck knees or extend straight legs parallel to floor"
    ],
    "breathing": "Maintain continuous shallow diaphragmatic breathing while keeping abdominal wall braced.",
    "mistakes": [
      "Bent elbows",
      "Hips resting on floor"
    ],
    "safetyNote": "Use push-up bars or book blocks if wrist mobility is limited.",
    "variations": {
      "easier": null,
      "harder": "core_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "dragon_flag_negatives": {
    "exerciseId": "dragon_flag_negatives",
    "name": "Dragon Flag Negatives",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the abs through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "abs"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Anchor hands behind head to sturdy couch or post",
      "Lift entire body in straight rod onto upper shoulder blades",
      "Lower rigid body as slow as humanly possible"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Bending at hips during descent",
      "Dropping fast"
    ],
    "safetyNote": "Elite core load: only perform after mastering hollow body hold.",
    "variations": {
      "easier": null,
      "harder": "core_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "bodyweight_squat": {
    "exerciseId": "bodyweight_squat",
    "name": "Deep Bodyweight Squat",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the legs through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "legs"
      ],
      "secondary": [
        "glutes"
      ]
    },
    "steps": [
      "Feet shoulder-width apart slightly turned out",
      "Break at hips and knees simultaneously",
      "Full depth below parallel with chest upright"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Knees caving inward (valgus collapse)",
      "Heels rising off floor"
    ],
    "safetyNote": "Keep weight distributed across mid-foot and heel.",
    "variations": {
      "easier": null,
      "harder": "squat_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "bulgarian_split_squat": {
    "exerciseId": "bulgarian_split_squat",
    "name": "Bulgarian Split Squat (Rear Foot Elevated)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the legs through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "legs"
      ],
      "secondary": [
        "glutes"
      ]
    },
    "steps": [
      "Rear foot on chair or bed ledge",
      "Lower front thigh until parallel to floor",
      "Drive through front heel"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Front heel lifting",
      "Torso collapsing forward"
    ],
    "safetyNote": "Ensure comfortable lunge stride length to prevent patellar strain.",
    "variations": {
      "easier": null,
      "harder": "squat_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "cossack_squat": {
    "exerciseId": "cossack_squat",
    "name": "Cossack Squat (Frontal Plane)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the legs through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "legs"
      ],
      "secondary": [
        "glutes"
      ]
    },
    "steps": [
      "Very wide stance",
      "Squat deeply to one side while opposite leg stays straight with toes pointing up",
      "Chest tall"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Squatting heel peeling off floor",
      "Rounding back"
    ],
    "safetyNote": "Develops deep groin mobility and unilateral leg stability.",
    "variations": {
      "easier": null,
      "harder": "squat_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "glute_bridge": {
    "exerciseId": "glute_bridge",
    "name": "Glute Bridge with 2-Second Squeeze",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs"
      ]
    },
    "steps": [
      "Lie on back feet flat on floor near hips",
      "Drive through heels lifting hips into full hip extension",
      "Squeeze glutes maximally at top for 2 seconds"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Hyperextending lower back",
      "Pushing with toes"
    ],
    "safetyNote": "Isolates gluteus maximus without spinal loading.",
    "variations": {
      "easier": "glute_march",
      "harder": "glutes_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "single_leg_glute_bridge": {
    "exerciseId": "single_leg_glute_bridge",
    "name": "Single-Leg Elevated Glute Bridge",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs"
      ]
    },
    "steps": [
      "One foot flat, other leg extended straight in line with thigh",
      "Drive single heel to lift pelvis level",
      "Control descent"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Pelvis tilting toward unweighted side",
      "Rushing tempo"
    ],
    "safetyNote": "Exceptional stabilizer for sprint speed and knee protection.",
    "variations": {
      "easier": "elevated_hip_thrust",
      "harder": "glutes_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "pistol_squat_progression": {
    "exerciseId": "pistol_squat_progression",
    "name": "Pistol Squat (Single-Leg Full Squat)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the legs through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "legs"
      ],
      "secondary": [
        "glutes",
        "abs"
      ]
    },
    "steps": [
      "Balance on one leg extending opposite leg straight ahead",
      "Squat all the way down until hamstring touches calf",
      "Drive upward through heel to stand"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Falling backward on heel",
      "Knee collapsing inward"
    ],
    "safetyNote": "Use doorframe finger touch for balance if ankle mobility limits depth.",
    "variations": {
      "easier": null,
      "harder": "squat_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "mountain_climbers": {
    "exerciseId": "mountain_climbers",
    "name": "Pacing Mountain Climbers",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the conditioning through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "conditioning"
      ],
      "secondary": [
        "abs",
        "shoulders"
      ]
    },
    "steps": [
      "Pushup position",
      "Drive knees alternately toward chest with rhythmic cadence",
      "Keep hips level with shoulders"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Hips bouncing high in air",
      "Short strides"
    ],
    "safetyNote": "Low impact on joints while driving cardiovascular output.",
    "variations": {
      "easier": null,
      "harder": "conditioning_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "burpee_no_pushup": {
    "exerciseId": "burpee_no_pushup",
    "name": "Calisthenic Burpee (Chest to Floor)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the conditioning through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "conditioning"
      ],
      "secondary": [
        "full_body"
      ]
    },
    "steps": [
      "Drop hands to floor and kick feet back into plank",
      "Drop chest to floor, snap back to feet",
      "Jump straight up clapping hands overhead"
    ],
    "breathing": "Inhale smoothly during eccentric lowering; exhale forcefully on concentric press or pull.",
    "mistakes": [
      "Landing stiff-legged",
      "Flapping hips"
    ],
    "safetyNote": "Land softly on balls of feet with knees bent.",
    "variations": {
      "easier": null,
      "harder": "conditioning_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "scapular_pushup": {
    "exerciseId": "scapular_pushup",
    "name": "Scapular Push-Up (Protraction / Retraction)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "chest",
        "abs"
      ]
    },
    "steps": [
      "Keep elbows locked completely straight throughout entire movement",
      "Pinch shoulder blades together allowing chest to sink 2-3 inches",
      "Push floor away forcefully, doming upper back into maximal protraction"
    ],
    "breathing": "Inhale as shoulder blades retract, exhale forcefully as you push floor away.",
    "mistakes": [
      "Bending elbows to mimic standard push-up",
      "Sagging hips into lumbar lordosis"
    ],
    "safetyNote": "Strictly elbow-locked movement; strengthens serratus anterior and protects rotator cuffs.",
    "variations": {
      "easier": "scapular_wall_slides",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "scapular_wall_slides": {
    "exerciseId": "scapular_wall_slides",
    "name": "Scapular Wall Slides (Goalpost to Overhead Y)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Maintain full contact between wrists, elbows, and wall at all times",
      "Start in goalpost 90-degree W position at shoulder height",
      "Slide forearms vertically upward into Y without arching lower back"
    ],
    "breathing": "Inhale at bottom goalpost, exhale as you slide upward to full extension.",
    "mistakes": [
      "Wrists pulling away from wall",
      "Arching lower back away from wall surface"
    ],
    "safetyNote": "Zero joint strain; excellent therapeutic warm-up for thoracic spine and scapular upward rotation.",
    "variations": {
      "easier": "pike_pushup",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "arm_circles_warmup": {
    "exerciseId": "arm_circles_warmup",
    "name": "Calisthenic Dynamic Arm Circles",
    "summary": "Isometric calisthenic hold strengthening shoulders and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "chest",
        "back"
      ]
    },
    "steps": [
      "Keep arms rigidly straight parallel to floor",
      "Perform small 6-inch circles accelerating gradually into larger arcs",
      "Complete full forward cadence, then reverse into backward circumduction"
    ],
    "breathing": "Maintain steady, rhythmic diaphragmatic breathing throughout the duration.",
    "mistakes": [
      "Dropping arms below shoulder horizontal",
      "Shrugging shoulders toward ears"
    ],
    "safetyNote": "Activates rotator cuff synovial fluid; zero risk of impingement.",
    "variations": {
      "easier": "plank_shoulder_taps",
      "harder": "shoulders_stability_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "plank_shoulder_taps": {
    "exerciseId": "plank_shoulder_taps",
    "name": "Alternating Plank Shoulder Taps",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "abs",
        "triceps"
      ]
    },
    "steps": [
      "Brace core hard as if preparing for impact; zero hip sway",
      "Lift right palm smoothly to tap left shoulder with control",
      "Plant hand softly, shift center of gravity, and repeat opposite side"
    ],
    "breathing": "Exhale as hand leaves floor to tap shoulder, inhale as palm reconnects with floor.",
    "mistakes": [
      "Twisting hips side to side",
      "Allowing hands to drift ahead of shoulder line"
    ],
    "safetyNote": "Requires intense unilateral shoulder stabilization while training anti-rotational core.",
    "variations": {
      "easier": "prone_ytw_raises",
      "harder": "shoulders_stability_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "prone_ytw_raises": {
    "exerciseId": "prone_ytw_raises",
    "name": "Prone Floor Y-T-W Scapular Raises",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Thumbs pointed toward ceiling throughout all three letters",
      "Y-position: Arms 45 degrees overhead, lift thumbs 3 inches off floor",
      "T-position: Arms lateral 90 degrees, squeeze shoulder blades together",
      "W-position: Elbows tucked to ribs, lift forearms squeezing rear deltoids"
    ],
    "breathing": "Inhale on floor rest, exhale on every contraction at peak height.",
    "mistakes": [
      "Hyperextending cervical spine (craning neck)",
      "Using momentum instead of muscular hold"
    ],
    "safetyNote": "Directly targets neglected posterior deltoids and middle/lower trapezius.",
    "variations": {
      "easier": "dive_bomber_pushup",
      "harder": "shoulders_stability_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "dive_bomber_pushup": {
    "exerciseId": "dive_bomber_pushup",
    "name": "Dive-Bomber Dynamic Arc Push-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "chest",
        "triceps"
      ]
    },
    "steps": [
      "Bend elbows and swoop forehead and chest 1 inch above floor between hands",
      "Glide through into upward dog with chest proud and hips low",
      "Reverse the exact swoop arc backward returning to inverted V"
    ],
    "breathing": "Inhale deeply as you swoop downward and through, exhale as you push back to V.",
    "mistakes": [
      "Skipping the reverse return path",
      "Flaring elbows outward"
    ],
    "safetyNote": "Demands high shoulder mobility; keep descent controlled to safeguard AC joints.",
    "variations": {
      "easier": "pseudo_planche_lean_hold",
      "harder": "shoulders_stability_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "wall_walks": {
    "exerciseId": "wall_walks",
    "name": "Chest-to-Wall Handstand Walk",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "abs",
        "triceps"
      ]
    },
    "steps": [
      "Take controlled steps up the wall with feet while walking hands backward toward wall",
      "Maintain hollow body posture; do not arch lumbar spine (banana back)",
      "Reach closest vertical distance comfortable, hold 2 seconds, and walk hands back down"
    ],
    "breathing": "Breathe steadily in short controlled cycles while inverted; never hold breath.",
    "mistakes": [
      "Collapsing or jumping down carelessly",
      "Losing core tension and peeling belly against wall"
    ],
    "safetyNote": "Always step down with hands under control. Never dismount by falling backwards.",
    "variations": {
      "easier": "decline_pike_pushup",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "decline_pike_pushup": {
    "exerciseId": "decline_pike_pushup",
    "name": "Chair Decline Pike Push-Up (Steep Angle)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "triceps",
        "abs"
      ]
    },
    "steps": [
      "Create 90-degree bend at hips with torso near vertical",
      "Lower crown of head diagonally forward creating tripod triangle with hands",
      "Press upward and backward to push head through arms at lockout"
    ],
    "breathing": "Inhale on the steep downward plunge, exhale forcefully pressing to ceiling.",
    "mistakes": [
      "Dropping forehead between hands instead of forward",
      "Elbows flaring wider than 45 degrees"
    ],
    "safetyNote": "Heavy overhead deltoid loading; ensure chair cannot slide away.",
    "variations": {
      "easier": "wall_handstand_hold",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "handstand_shoulder_taps": {
    "exerciseId": "handstand_shoulder_taps",
    "name": "Wall Handstand Alternating Shoulder Taps",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the shoulders through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "abs",
        "triceps"
      ]
    },
    "steps": [
      "Shift bodyweight slightly onto left hand while pushing floor away aggressively",
      "Briefly tap right shoulder with right fingertips without collapsing",
      "Return palm to floor and shift weight to opposite side"
    ],
    "breathing": "Controlled shallow breaths; exhale as tap occurs.",
    "mistakes": [
      "Bending support arm during transfer",
      "Violent hip banging against wall"
    ],
    "safetyNote": "Elite unilateral overhead loading; abort immediately if wrist or shoulder fatigues.",
    "variations": {
      "easier": "freestanding_handstand_hold",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "pseudo_planche_lean_hold": {
    "exerciseId": "pseudo_planche_lean_hold",
    "name": "Pseudo-Planche Isometric Lean",
    "summary": "Isometric calisthenic hold strengthening shoulders and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "chest",
        "abs"
      ]
    },
    "steps": [
      "Lock arms rigidly straight with elbows rotated forward (biceps facing forward)",
      "Lean body forward until shoulders are 4-6 inches ahead of wrists",
      "Protracted upper back, depressed scapulae, and maximal anterior deltoid tension"
    ],
    "breathing": "Inhale deep into diaphragm, maintain continuous tense intra-abdominal pressure.",
    "mistakes": [
      "Bending elbows to relieve tension",
      "Piking hips or sagging lower back"
    ],
    "safetyNote": "Enormous torque on distal biceps tendon and anterior deltoids; build lean angle progressively.",
    "variations": {
      "easier": "dive_bomber_pushup",
      "harder": "shoulders_stability_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "freestanding_handstand_hold": {
    "exerciseId": "freestanding_handstand_hold",
    "name": "Freestanding Handstand Balance Hold",
    "summary": "Isometric calisthenic hold strengthening shoulders and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "shoulders"
      ],
      "secondary": [
        "abs",
        "back"
      ]
    },
    "steps": [
      "Finger pads grip floor actively (cambré) to make fine balance micro-adjustments",
      "Push shoulders tall into ears (elevated scapulae)",
      "Stack wrists, shoulders, hips, and pointed toes in single vertical kinetic line"
    ],
    "breathing": "Slow, steady nasal breathing while maintaining rigid postural stack.",
    "mistakes": [
      "Relaxing finger pressure",
      "Arching back instead of holding hollow body"
    ],
    "safetyNote": "Master pirouette / roll-out bail before attempting max holds in open space.",
    "variations": {
      "easier": "handstand_shoulder_taps",
      "harder": "shoulders_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "frog_pumps": {
    "exerciseId": "frog_pumps",
    "name": "Supine High-Rep Frog Pumps",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs"
      ]
    },
    "steps": [
      "Keep soles of feet pressed firmly together throughout entire set",
      "Bridge hips toward ceiling by driving through outer edges of feet",
      "Squeeze gluteus maximus hard at top lockout for 1 full second"
    ],
    "breathing": "Inhale at bottom tap, exhale forcefully at peak hip extension.",
    "mistakes": [
      "Lifting head or shoulders off floor",
      "Separating soles of feet at peak bridge"
    ],
    "safetyNote": "Zero spinal compression; excellent for awakening dormant glutes.",
    "variations": {
      "easier": "glute_bridge",
      "harder": "glutes_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "glute_march": {
    "exerciseId": "glute_march",
    "name": "Alternating Glute Bridge March",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs",
        "abs"
      ]
    },
    "steps": [
      "Maintain hips at full extension; pelvis must not tilt or drop",
      "Lift right foot, driving right knee toward chest at 90 degrees",
      "Plant right foot and immediately mirror march with left leg"
    ],
    "breathing": "Exhale with each knee lift, inhale during controlled foot placement.",
    "mistakes": [
      "Hips dropping toward floor on single-leg transfer",
      "Overarching lumbar spine"
    ],
    "safetyNote": "Trains rotational pelvic stability and unilateral glute contraction.",
    "variations": {
      "easier": "single_leg_glute_bridge",
      "harder": "glutes_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "donkey_kicks": {
    "exerciseId": "donkey_kicks",
    "name": "Quadruped Donkey Kicks",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs"
      ]
    },
    "steps": [
      "Maintain 90-degree angle at knee with foot flexed (toes to shin)",
      "Drive heel straight upward toward ceiling using pure glute extension",
      "Do not rotate hips or arch lower back to gain false range of motion"
    ],
    "breathing": "Exhale as heel drives upward, inhale as knee returns under hip.",
    "mistakes": [
      "Kicking leg backward instead of upward",
      "Excessive lumbar arching"
    ],
    "safetyNote": "Isolates hip extension with zero knee shear.",
    "variations": {
      "easier": "fire_hydrants",
      "harder": "glutes_unilateral_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "fire_hydrants": {
    "exerciseId": "fire_hydrants",
    "name": "Quadruped Lateral Fire Hydrants",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "abs"
      ]
    },
    "steps": [
      "Maintain 90-degree bend in working knee",
      "Abduct leg directly out to the side until thigh is parallel to floor",
      "Keep torso and shoulders level; resist leaning into support side"
    ],
    "breathing": "Exhale as knee lifts laterally, inhale on controlled descent.",
    "mistakes": [
      "Leaning body sideways to heave leg up",
      "Rushing reps without 1-sec peak hold"
    ],
    "safetyNote": "Fortifies gluteus medius to eliminate knee valgus and stabilize pelvis.",
    "variations": {
      "easier": "side_lying_leg_raise",
      "harder": "glutes_unilateral_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "side_lying_leg_raise": {
    "exerciseId": "side_lying_leg_raise",
    "name": "Side-Lying Leg Raise with Toe-Down",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs"
      ]
    },
    "steps": [
      "Rotate top toes slightly downward toward floor (internal rotation)",
      "Lift top leg 45 degrees backward and upward along hip line",
      "Hold 1 second at top contraction before lowering with control"
    ],
    "breathing": "Exhale on lateral raise, inhale as heel lowers.",
    "mistakes": [
      "Pointing toes upward (shifts work to hip flexors)",
      "Rolling hips backward"
    ],
    "safetyNote": "Pure abductor and glute medius activation with zero spinal strain.",
    "variations": {
      "easier": "reverse_lunge",
      "harder": "glutes_unilateral_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "reverse_lunge": {
    "exerciseId": "reverse_lunge",
    "name": "Strict Bodyweight Reverse Lunge",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs"
      ]
    },
    "steps": [
      "Step smoothly backward with right leg landing on ball of foot",
      "Lower hips until front thigh is parallel to floor and rear knee hovers 1 inch above ground",
      "Drive through front heel to return to tall standing posture"
    ],
    "breathing": "Inhale as you step back into lunge, exhale forcefully driving up through front heel.",
    "mistakes": [
      "Banging rear knee against hard floor",
      "Front knee caving inward (valgus)"
    ],
    "safetyNote": "Far superior knee shear profile compared to forward lunges.",
    "variations": {
      "easier": "curtsy_lunge",
      "harder": "glutes_unilateral_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "curtsy_lunge": {
    "exerciseId": "curtsy_lunge",
    "name": "Dynamic Curtsy Lunge (Rotational Hip Stability)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs"
      ]
    },
    "steps": [
      "Step rear leg back and across behind lead leg as if performing a deep royal curtsy",
      "Bend both knees smoothly, tracking lead knee strictly over second toe",
      "Drive powerfully through lead heel and outer glute to return to starting position"
    ],
    "breathing": "Inhale on the cross-back descent, exhale as you drive back to center.",
    "mistakes": [
      "Twisting hips excessively instead of stepping across",
      "Letting lead heel leave floor"
    ],
    "safetyNote": "High glute medius and outer hip loading; keep motion smooth and controlled.",
    "variations": {
      "easier": "step_ups_explosive",
      "harder": "glutes_unilateral_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "elevated_hip_thrust": {
    "exerciseId": "elevated_hip_thrust",
    "name": "Sofa / Bench Elevated Hip Thrust",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs"
      ]
    },
    "steps": [
      "Sinks hips down toward floor to achieve deep pre-stretch across glutes",
      "Drive through heels, locking hips out horizontally with knees at 90 degrees",
      "Keep chin tucked toward chest (do not hyperextend neck or gaze up)"
    ],
    "breathing": "Inhale as hips sink into deficit, exhale powerfully at top lockout.",
    "mistakes": [
      "Hyperextending lumbar spine at top",
      "Pushing through toes instead of heels"
    ],
    "safetyNote": "Extended range of motion maximizes glute hypertrophy with zero spinal compressive load.",
    "variations": {
      "easier": "single_leg_rdl",
      "harder": "glutes_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "single_leg_rdl": {
    "exerciseId": "single_leg_rdl",
    "name": "Bodyweight Single-Leg Romanian Deadlift",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs",
        "back"
      ]
    },
    "steps": [
      "Hinge at hip by reaching rear heel straight back toward rear wall",
      "Keep back flat in straight line from head through heel of rear leg",
      "Drive hips forward through support heel to return to tall posture"
    ],
    "breathing": "Inhale as you hinge forward into stretch, exhale as glutes pull torso upright.",
    "mistakes": [
      "Rounding lumbar spine",
      "Opening hips up toward the side instead of facing floor"
    ],
    "safetyNote": "Challenging balance movement; touch wall with one finger if balance is impaired.",
    "variations": {
      "easier": "elevated_hip_thrust",
      "harder": "glutes_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "step_ups_explosive": {
    "exerciseId": "step_ups_explosive",
    "name": "Explosive Single-Leg Step-Up Drive",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs",
        "conditioning"
      ]
    },
    "steps": [
      "Do not push off bottom foot; all drive must originate from lead heel",
      "Explode upward driving opposite knee high into air",
      "Control the 3-second descent softly back to floor"
    ],
    "breathing": "Exhale aggressively on upward explosion, inhale on soft controlled descent.",
    "mistakes": [
      "Vaulting off back toe",
      "Letting lead knee cave inward"
    ],
    "safetyNote": "Confirm surface stability before beginning high-velocity concentric drive.",
    "variations": {
      "easier": "skater_jumps",
      "harder": "glutes_unilateral_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "skater_jumps": {
    "exerciseId": "skater_jumps",
    "name": "Lateral Plyometric Skater Jumps",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the glutes through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "glutes"
      ],
      "secondary": [
        "legs",
        "conditioning"
      ]
    },
    "steps": [
      "Bound powerfully sideways off right foot landing on left foot 4-5 feet away",
      "Absorb impact instantly on bent left knee and deep glute hip hinge",
      "Sweep free leg behind without touching floor, hold 1 second, then bound back"
    ],
    "breathing": "Exhale on each explosive bound, inhale as you stick the deceleration landing.",
    "mistakes": [
      "Landing stiff-legged (high knee joint shock)",
      "Uncontrolled tumbling lateral bounds"
    ],
    "safetyNote": "Elite deceleration exercise; absorbs 3-4x bodyweight force through posterior chain.",
    "variations": {
      "easier": "step_ups_explosive",
      "harder": "glutes_unilateral_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "seated_towel_hammer_curl": {
    "exerciseId": "seated_towel_hammer_curl",
    "name": "Seated Foot-Looped Towel Hammer Curl",
    "summary": "Isometric calisthenic hold strengthening biceps and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Lock elbows tightly against your ribcage",
      "Pull towel upward with maximum muscular effort while using leg to provide calibrated resistance",
      "Hold peak 90-degree bicep contraction for 5 strict seconds each rep"
    ],
    "breathing": "Breathe steadily through pursed lips during high-tension isometric resistance.",
    "mistakes": [
      "Allowing elbows to flare forward away from ribs",
      "Using back extension instead of arm pull"
    ],
    "safetyNote": "Bodyweight biceps are constrained; self-regulated leg tension prevents joint overload.",
    "variations": {
      "easier": "doorframe_row_curl",
      "harder": "biceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "doorframe_row_curl": {
    "exerciseId": "doorframe_row_curl",
    "name": "Doorframe Isometric Arm Flexion",
    "summary": "Isometric calisthenic hold strengthening biceps and core joint stability through sustained static tension.",
    "duration": 3,
    "tempo": "ISOMETRIC",
    "phases": [
      {
        "name": "SETUP & BRACE",
        "t0": 0,
        "t1": 0.25
      },
      {
        "name": "ISOMETRIC HOLD",
        "t0": 0.25,
        "t1": 0.75
      },
      {
        "name": "PEAK TENSION",
        "t0": 0.75,
        "t1": 1
      },
      {
        "name": "CONTROLLED RESET",
        "t0": 1,
        "t1": 3
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Lean back 20 degrees with straight arm",
      "Pull torso forward into the frame using pure bicep elbow flexion",
      "Hold peak contraction against immovable frame for 8 seconds"
    ],
    "breathing": "Exhale into peak contraction, sustain measured breathing during hold.",
    "mistakes": [
      "Pulling with latissimus instead of flexing at elbow joint",
      "Jerking on doorframe"
    ],
    "safetyNote": "Zero joint strain; excellent introductory stimulus for arm flexors.",
    "variations": {
      "easier": "towel_isometric_curl",
      "harder": "biceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "table_underhand_curl": {
    "exerciseId": "table_underhand_curl",
    "name": "Sturdy Table Underhand Biceps Curl",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back",
        "abs"
      ]
    },
    "steps": [
      "Grip table edge firmly with palms supinated toward your face",
      "Lean backward until arms are extended, keeping feet or knees planted",
      "Curl your forehead and chest up toward table underside by flexing at elbows"
    ],
    "breathing": "Exhale forcefully as you curl upward, inhale on the controlled descent.",
    "mistakes": [
      "Table not heavy enough (check table stability first!)",
      "Turning movement into broad row"
    ],
    "safetyNote": "Ensure table is heavy, anchored, and cannot tip. Test with partial weight first.",
    "variations": {
      "easier": "slow_eccentric_table_curl",
      "harder": "biceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "close_grip_table_row": {
    "exerciseId": "close_grip_table_row",
    "name": "Close-Grip Inverted Table Row",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Place hands close together (inside shoulder width) with supinated grip",
      "Keep body in straight rigid plank from heels to shoulders",
      "Pull chest up until it touches underside of table, driving elbows straight down"
    ],
    "breathing": "Exhale on concentric pull to table, inhale as you lower smoothly.",
    "mistakes": [
      "Sagging at waist",
      "Flaring elbows outward"
    ],
    "safetyNote": "Narrow grip shifts emphasis directly from back to biceps brachii and brachialis.",
    "variations": {
      "easier": "towel_door_hammer_row",
      "harder": "biceps_pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "backpack_biceps_curl": {
    "exerciseId": "backpack_biceps_curl",
    "name": "Loaded Backpack Concentric Biceps Curl",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "shoulders"
      ]
    },
    "steps": [
      "Pin elbows firmly against side of torso",
      "Curl backpack upward in smooth arc toward chin level",
      "Squeeze biceps hard at top contraction for 1 full second"
    ],
    "breathing": "Exhale on the upward curl, inhale as you lower the load under control.",
    "mistakes": [
      "Swinging torso or using momentum",
      "Allowing elbows to drift behind body"
    ],
    "safetyNote": "Confirm backpack straps and seams are securely rated for the inserted weight.",
    "variations": {
      "easier": "table_underhand_curl",
      "harder": "biceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "slow_eccentric_table_curl": {
    "exerciseId": "slow_eccentric_table_curl",
    "name": "5-Second Slow Eccentric Inverted Curl",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back",
        "abs"
      ]
    },
    "steps": [
      "Reach peak contraction under table",
      "Lower your torso backward over 5 full, agonizing, disciplined seconds",
      "Resist gravity with biceps until arms reach dead lockout at the bottom"
    ],
    "breathing": "Continuous controlled exhalation throughout the 5-second descent.",
    "mistakes": [
      "Rushing the eccentric descent (dropping quickly)",
      "Losing elbow supination"
    ],
    "safetyNote": "High mechanical tension during eccentric phase generates rapid microtrauma for growth.",
    "variations": {
      "easier": "table_underhand_curl",
      "harder": "biceps_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "towel_door_hammer_row": {
    "exerciseId": "towel_door_hammer_row",
    "name": "Towel-in-Door Neutral Grip Arm Curl",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back"
      ]
    },
    "steps": [
      "Walk feet forward towards door so body leans back at a steep 45-degree angle",
      "Keep body in straight rigid plank with elbows pinned forward",
      "Flex arms pulling your chest directly into the towel knot at the door"
    ],
    "breathing": "Exhale as you pull your chest into the door, inhale as arms straighten.",
    "mistakes": [
      "Door opening toward you (always pull against door frame closure)",
      "Slack towel knot"
    ],
    "safetyNote": "Ensure door is locked or closes in direction of pull to prevent accidental opening.",
    "variations": {
      "easier": "supinated_inverted_row_elevated",
      "harder": "biceps_pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "supinated_inverted_row_elevated": {
    "exerciseId": "supinated_inverted_row_elevated",
    "name": "Feet-Elevated Underhand Table Row",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back",
        "abs"
      ]
    },
    "steps": [
      "Grip table edge with shoulder-width underhand grip",
      "Keep body completely parallel to floor from heels to head",
      "Pull sternum smoothly to table edge, squeezing biceps and upper back"
    ],
    "breathing": "Exhale aggressively as chest touches table, inhale on descent.",
    "mistakes": [
      "Hips sagging below horizontal line",
      "Incomplete range of motion"
    ],
    "safetyNote": "Increases percentage of bodyweight pulled to ~75%; test chair stability.",
    "variations": {
      "easier": "chinup_negatives",
      "harder": "biceps_pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "chinup_negatives": {
    "exerciseId": "chinup_negatives",
    "name": "Eccentric Chin-Up Negatives (5-8s Descent)",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back",
        "abs"
      ]
    },
    "steps": [
      "Lock in top position with chin cleared and biceps fully compressed",
      "Lower body over 6-8 strict seconds, fighting gravity every inch of the descent",
      "Reach full dead hang at bottom before dropping feet to floor"
    ],
    "breathing": "Slow, measured exhalation throughout the entire 6-8 second negative descent.",
    "mistakes": [
      "Dropping quickly through bottom half of range",
      "Kicking legs or swinging"
    ],
    "safetyNote": "Maximum eccentric overload for biceps and lats; stop if elbow tendon feels strained.",
    "variations": {
      "easier": "chin_up_strict",
      "harder": "biceps_pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  },
  "chin_up_strict": {
    "exerciseId": "chin_up_strict",
    "name": "Strict Bodyweight Supinated Chin-Up",
    "summary": "Targeted bodyweight exercise developing functional strength and control in the biceps through controlled movement.",
    "duration": 2.4,
    "tempo": "2-1-2-0",
    "phases": [
      {
        "name": "START",
        "t0": 0,
        "t1": 0.5
      },
      {
        "name": "ECCENTRIC (LOWERING)",
        "t0": 0.5,
        "t1": 1.2
      },
      {
        "name": "PEAK CONTRACTION",
        "t0": 1.2,
        "t1": 1.5
      },
      {
        "name": "CONCENTRIC (RETURN)",
        "t0": 1.5,
        "t1": 2.4
      }
    ],
    "muscles": {
      "primary": [
        "biceps"
      ],
      "secondary": [
        "back",
        "abs"
      ]
    },
    "steps": [
      "Start from dead hang with elbows fully extended and scapulae engaged",
      "Pull elbows down and back, driving chest toward bar until chin clears cleanly",
      "Pause for a fraction of a second at peak, then lower under full control"
    ],
    "breathing": "Inhale at dead hang, exhale powerfully as you hoist body over bar.",
    "mistakes": [
      "Kicking legs (kipping)",
      "Short-changing the bottom lockout"
    ],
    "safetyNote": "Peak calisthenic compound pulling movement for massive bicep recruitment.",
    "variations": {
      "easier": "chinup_negatives",
      "harder": "biceps_pull_chain next step"
    },
    "reviewed": false,
    "license": "Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render"
  }
};
