/**
 * exerciseAnimations.js
 * Auto-generated comprehensive animation rig data for all 36 calisthenic exercises.
 * Implements ExerciseAnimation { exerciseId, view, keyframes, tempo, props, version }.
 */

import { NEW_T3_ANIMATIONS } from './newT3Animations.js';

const BASE_EXERCISE_ANIMATIONS = {
  "wall_pushup": {
    "key": "wall_pushup",
    "exerciseId": "wall_pushup",
    "name": "Wall Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "wall",
    "props": [
      "floor",
      "wall"
    ],
    "primaryMuscle": "chest",
    "muscleRegion": {
      "label": "Chest & Triceps",
      "cx": 80,
      "cy": 75,
      "rx": 12,
      "ry": 8
    },
    "cues": [
      "Stand an arm’s length from the wall",
      "Lower chest smoothly by bending elbows to 45 degrees",
      "Press through palms to lockout"
    ],
    "startPose": {
      "head": [
        92,
        45
      ],
      "neck": [
        86,
        55
      ],
      "shoulder": [
        80,
        68
      ],
      "elbow": [
        60,
        72
      ],
      "wrist": [
        40,
        75
      ],
      "hip": [
        118,
        98
      ],
      "knee": [
        136,
        122
      ],
      "ankle": [
        154,
        148
      ]
    },
    "endPose": {
      "head": [
        56,
        45
      ],
      "neck": [
        50,
        55
      ],
      "shoulder": [
        46,
        68
      ],
      "elbow": [
        66,
        85
      ],
      "wrist": [
        40,
        75
      ],
      "hip": [
        90,
        98
      ],
      "knee": [
        120,
        122
      ],
      "ankle": [
        154,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            92,
            45
          ],
          "neck": [
            86,
            55
          ],
          "shoulder": [
            80,
            68
          ],
          "elbow": [
            60,
            72
          ],
          "wrist": [
            40,
            75
          ],
          "hip": [
            118,
            98
          ],
          "knee": [
            136,
            122
          ],
          "ankle": [
            154,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            56,
            45
          ],
          "neck": [
            50,
            55
          ],
          "shoulder": [
            46,
            68
          ],
          "elbow": [
            66,
            85
          ],
          "wrist": [
            40,
            75
          ],
          "hip": [
            90,
            98
          ],
          "knee": [
            120,
            122
          ],
          "ankle": [
            154,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            56,
            45
          ],
          "neck": [
            50,
            55
          ],
          "shoulder": [
            46,
            68
          ],
          "elbow": [
            66,
            85
          ],
          "wrist": [
            40,
            75
          ],
          "hip": [
            90,
            98
          ],
          "knee": [
            120,
            122
          ],
          "ankle": [
            154,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            92,
            45
          ],
          "neck": [
            86,
            55
          ],
          "shoulder": [
            80,
            68
          ],
          "elbow": [
            60,
            72
          ],
          "wrist": [
            40,
            75
          ],
          "hip": [
            118,
            98
          ],
          "knee": [
            136,
            122
          ],
          "ankle": [
            154,
            148
          ]
        }
      }
    ]
  },
  "incline_pushup": {
    "key": "incline_pushup",
    "exerciseId": "incline_pushup",
    "name": "Incline Push-Up (Counter / Bench)",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "bench",
    "props": [
      "floor",
      "bench"
    ],
    "primaryMuscle": "chest",
    "muscleRegion": {
      "label": "Lower Chest",
      "cx": 95,
      "cy": 90,
      "rx": 14,
      "ry": 9
    },
    "cues": [
      "Hands on sturdy chair or table",
      "Body in rigid straight plank from head to heel",
      "Lower until lower chest brushes edge"
    ],
    "startPose": {
      "head": [
        78,
        62
      ],
      "neck": [
        88,
        70
      ],
      "shoulder": [
        96,
        78
      ],
      "elbow": [
        88,
        98
      ],
      "wrist": [
        80,
        118
      ],
      "hip": [
        142,
        104
      ],
      "knee": [
        178,
        126
      ],
      "ankle": [
        214,
        148
      ]
    },
    "endPose": {
      "head": [
        66,
        84
      ],
      "neck": [
        76,
        92
      ],
      "shoulder": [
        84,
        100
      ],
      "elbow": [
        102,
        108
      ],
      "wrist": [
        80,
        118
      ],
      "hip": [
        134,
        118
      ],
      "knee": [
        174,
        133
      ],
      "ankle": [
        214,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            78,
            62
          ],
          "neck": [
            88,
            70
          ],
          "shoulder": [
            96,
            78
          ],
          "elbow": [
            88,
            98
          ],
          "wrist": [
            80,
            118
          ],
          "hip": [
            142,
            104
          ],
          "knee": [
            178,
            126
          ],
          "ankle": [
            214,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            66,
            84
          ],
          "neck": [
            76,
            92
          ],
          "shoulder": [
            84,
            100
          ],
          "elbow": [
            102,
            108
          ],
          "wrist": [
            80,
            118
          ],
          "hip": [
            134,
            118
          ],
          "knee": [
            174,
            133
          ],
          "ankle": [
            214,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            66,
            84
          ],
          "neck": [
            76,
            92
          ],
          "shoulder": [
            84,
            100
          ],
          "elbow": [
            102,
            108
          ],
          "wrist": [
            80,
            118
          ],
          "hip": [
            134,
            118
          ],
          "knee": [
            174,
            133
          ],
          "ankle": [
            214,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            78,
            62
          ],
          "neck": [
            88,
            70
          ],
          "shoulder": [
            96,
            78
          ],
          "elbow": [
            88,
            98
          ],
          "wrist": [
            80,
            118
          ],
          "hip": [
            142,
            104
          ],
          "knee": [
            178,
            126
          ],
          "ankle": [
            214,
            148
          ]
        }
      }
    ]
  },
  "knee_pushup": {
    "key": "knee_pushup",
    "exerciseId": "knee_pushup",
    "name": "Knee Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "chest",
    "muscleRegion": {
      "label": "Mid Chest",
      "cx": 100,
      "cy": 98,
      "rx": 13,
      "ry": 8
    },
    "cues": [
      "Pivot from knees on soft mat",
      "Maintain straight line from knees through shoulders",
      "Elbows track back like an arrow"
    ],
    "startPose": {
      "head": [
        75,
        78
      ],
      "neck": [
        86,
        85
      ],
      "shoulder": [
        98,
        92
      ],
      "elbow": [
        98,
        120
      ],
      "wrist": [
        98,
        148
      ],
      "hip": [
        148,
        110
      ],
      "knee": [
        188,
        148
      ],
      "ankle": [
        210,
        125
      ]
    },
    "endPose": {
      "head": [
        75,
        118
      ],
      "neck": [
        86,
        125
      ],
      "shoulder": [
        98,
        130
      ],
      "elbow": [
        122,
        134
      ],
      "wrist": [
        98,
        148
      ],
      "hip": [
        148,
        136
      ],
      "knee": [
        188,
        148
      ],
      "ankle": [
        210,
        125
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            75,
            78
          ],
          "neck": [
            86,
            85
          ],
          "shoulder": [
            98,
            92
          ],
          "elbow": [
            98,
            120
          ],
          "wrist": [
            98,
            148
          ],
          "hip": [
            148,
            110
          ],
          "knee": [
            188,
            148
          ],
          "ankle": [
            210,
            125
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            75,
            118
          ],
          "neck": [
            86,
            125
          ],
          "shoulder": [
            98,
            130
          ],
          "elbow": [
            122,
            134
          ],
          "wrist": [
            98,
            148
          ],
          "hip": [
            148,
            136
          ],
          "knee": [
            188,
            148
          ],
          "ankle": [
            210,
            125
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            75,
            118
          ],
          "neck": [
            86,
            125
          ],
          "shoulder": [
            98,
            130
          ],
          "elbow": [
            122,
            134
          ],
          "wrist": [
            98,
            148
          ],
          "hip": [
            148,
            136
          ],
          "knee": [
            188,
            148
          ],
          "ankle": [
            210,
            125
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            75,
            78
          ],
          "neck": [
            86,
            85
          ],
          "shoulder": [
            98,
            92
          ],
          "elbow": [
            98,
            120
          ],
          "wrist": [
            98,
            148
          ],
          "hip": [
            148,
            110
          ],
          "knee": [
            188,
            148
          ],
          "ankle": [
            210,
            125
          ]
        }
      }
    ]
  },
  "standard_pushup": {
    "key": "standard_pushup",
    "exerciseId": "standard_pushup",
    "name": "Standard Military Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "chest",
    "muscleRegion": {
      "label": "Pectoralis Major",
      "cx": 98,
      "cy": 96,
      "rx": 14,
      "ry": 9
    },
    "cues": [
      "Hands slightly wider than shoulder width",
      "Squeeze glutes and brace core hard",
      "Chest touches floor, full lockout at top"
    ],
    "startPose": {
      "head": [
        68,
        76
      ],
      "neck": [
        80,
        83
      ],
      "shoulder": [
        92,
        90
      ],
      "elbow": [
        92,
        118
      ],
      "wrist": [
        92,
        148
      ],
      "hip": [
        150,
        106
      ],
      "knee": [
        186,
        127
      ],
      "ankle": [
        222,
        148
      ]
    },
    "endPose": {
      "head": [
        68,
        118
      ],
      "neck": [
        80,
        125
      ],
      "shoulder": [
        92,
        130
      ],
      "elbow": [
        116,
        136
      ],
      "wrist": [
        92,
        148
      ],
      "hip": [
        150,
        134
      ],
      "knee": [
        186,
        141
      ],
      "ankle": [
        222,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            68,
            76
          ],
          "neck": [
            80,
            83
          ],
          "shoulder": [
            92,
            90
          ],
          "elbow": [
            92,
            118
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            68,
            118
          ],
          "neck": [
            80,
            125
          ],
          "shoulder": [
            92,
            130
          ],
          "elbow": [
            116,
            136
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            134
          ],
          "knee": [
            186,
            141
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            68,
            118
          ],
          "neck": [
            80,
            125
          ],
          "shoulder": [
            92,
            130
          ],
          "elbow": [
            116,
            136
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            134
          ],
          "knee": [
            186,
            141
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            68,
            76
          ],
          "neck": [
            80,
            83
          ],
          "shoulder": [
            92,
            90
          ],
          "elbow": [
            92,
            118
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      }
    ]
  },
  "diamond_pushup": {
    "key": "diamond_pushup",
    "exerciseId": "diamond_pushup",
    "name": "Diamond Close-Grip Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "triceps",
    "muscleRegion": {
      "label": "Triceps Lateral Head",
      "cx": 96,
      "cy": 110,
      "rx": 10,
      "ry": 14
    },
    "cues": [
      "Index fingers and thumbs forming diamond shape",
      "Keep elbows tucked tightly to ribs",
      "Press through palms to scorch triceps and inner chest"
    ],
    "startPose": {
      "head": [
        70,
        76
      ],
      "neck": [
        82,
        83
      ],
      "shoulder": [
        94,
        90
      ],
      "elbow": [
        88,
        118
      ],
      "wrist": [
        88,
        148
      ],
      "hip": [
        152,
        106
      ],
      "knee": [
        188,
        127
      ],
      "ankle": [
        224,
        148
      ]
    },
    "endPose": {
      "head": [
        70,
        118
      ],
      "neck": [
        82,
        125
      ],
      "shoulder": [
        94,
        130
      ],
      "elbow": [
        124,
        130
      ],
      "wrist": [
        88,
        148
      ],
      "hip": [
        152,
        134
      ],
      "knee": [
        188,
        141
      ],
      "ankle": [
        224,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            70,
            76
          ],
          "neck": [
            82,
            83
          ],
          "shoulder": [
            94,
            90
          ],
          "elbow": [
            88,
            118
          ],
          "wrist": [
            88,
            148
          ],
          "hip": [
            152,
            106
          ],
          "knee": [
            188,
            127
          ],
          "ankle": [
            224,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            70,
            118
          ],
          "neck": [
            82,
            125
          ],
          "shoulder": [
            94,
            130
          ],
          "elbow": [
            124,
            130
          ],
          "wrist": [
            88,
            148
          ],
          "hip": [
            152,
            134
          ],
          "knee": [
            188,
            141
          ],
          "ankle": [
            224,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            70,
            118
          ],
          "neck": [
            82,
            125
          ],
          "shoulder": [
            94,
            130
          ],
          "elbow": [
            124,
            130
          ],
          "wrist": [
            88,
            148
          ],
          "hip": [
            152,
            134
          ],
          "knee": [
            188,
            141
          ],
          "ankle": [
            224,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            70,
            76
          ],
          "neck": [
            82,
            83
          ],
          "shoulder": [
            94,
            90
          ],
          "elbow": [
            88,
            118
          ],
          "wrist": [
            88,
            148
          ],
          "hip": [
            152,
            106
          ],
          "knee": [
            188,
            127
          ],
          "ankle": [
            224,
            148
          ]
        }
      }
    ]
  },
  "archer_pushup": {
    "key": "archer_pushup",
    "exerciseId": "archer_pushup",
    "name": "Archer Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "chest",
    "muscleRegion": {
      "label": "Unilateral Chest",
      "cx": 88,
      "cy": 115,
      "rx": 14,
      "ry": 9
    },
    "cues": [
      "Wide hand placement",
      "Lower body toward one arm while opposite arm straightens fully like a bow",
      "Alternate sides each rep"
    ],
    "startPose": {
      "head": [
        70,
        76
      ],
      "neck": [
        82,
        83
      ],
      "shoulder": [
        94,
        90
      ],
      "elbow": [
        94,
        118
      ],
      "wrist": [
        94,
        148
      ],
      "hip": [
        152,
        106
      ],
      "knee": [
        188,
        127
      ],
      "ankle": [
        224,
        148
      ]
    },
    "endPose": {
      "head": [
        60,
        118
      ],
      "neck": [
        72,
        125
      ],
      "shoulder": [
        82,
        130
      ],
      "elbow": [
        106,
        136
      ],
      "wrist": [
        82,
        148
      ],
      "hip": [
        146,
        132
      ],
      "knee": [
        185,
        140
      ],
      "ankle": [
        224,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            70,
            76
          ],
          "neck": [
            82,
            83
          ],
          "shoulder": [
            94,
            90
          ],
          "elbow": [
            94,
            118
          ],
          "wrist": [
            94,
            148
          ],
          "hip": [
            152,
            106
          ],
          "knee": [
            188,
            127
          ],
          "ankle": [
            224,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            60,
            118
          ],
          "neck": [
            72,
            125
          ],
          "shoulder": [
            82,
            130
          ],
          "elbow": [
            106,
            136
          ],
          "wrist": [
            82,
            148
          ],
          "hip": [
            146,
            132
          ],
          "knee": [
            185,
            140
          ],
          "ankle": [
            224,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            60,
            118
          ],
          "neck": [
            72,
            125
          ],
          "shoulder": [
            82,
            130
          ],
          "elbow": [
            106,
            136
          ],
          "wrist": [
            82,
            148
          ],
          "hip": [
            146,
            132
          ],
          "knee": [
            185,
            140
          ],
          "ankle": [
            224,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            70,
            76
          ],
          "neck": [
            82,
            83
          ],
          "shoulder": [
            94,
            90
          ],
          "elbow": [
            94,
            118
          ],
          "wrist": [
            94,
            148
          ],
          "hip": [
            152,
            106
          ],
          "knee": [
            188,
            127
          ],
          "ankle": [
            224,
            148
          ]
        }
      }
    ]
  },
  "pseudo_planche_pushup": {
    "key": "pseudo_planche_pushup",
    "exerciseId": "pseudo_planche_pushup",
    "name": "Pseudo-Planche Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "shoulders",
    "muscleRegion": {
      "label": "Anterior Deltoid & Core",
      "cx": 102,
      "cy": 98,
      "rx": 15,
      "ry": 9
    },
    "cues": [
      "Hands at waist level fingers pointing backward or sideways",
      "Lean forward aggressively over hands",
      "Maintain protracted scapula at top"
    ],
    "startPose": {
      "head": [
        56,
        78
      ],
      "neck": [
        70,
        85
      ],
      "shoulder": [
        85,
        92
      ],
      "elbow": [
        105,
        120
      ],
      "wrist": [
        120,
        148
      ],
      "hip": [
        150,
        102
      ],
      "knee": [
        186,
        125
      ],
      "ankle": [
        222,
        148
      ]
    },
    "endPose": {
      "head": [
        50,
        115
      ],
      "neck": [
        64,
        122
      ],
      "shoulder": [
        80,
        128
      ],
      "elbow": [
        118,
        138
      ],
      "wrist": [
        120,
        148
      ],
      "hip": [
        150,
        130
      ],
      "knee": [
        186,
        139
      ],
      "ankle": [
        222,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            56,
            78
          ],
          "neck": [
            70,
            85
          ],
          "shoulder": [
            85,
            92
          ],
          "elbow": [
            105,
            120
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            150,
            102
          ],
          "knee": [
            186,
            125
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            50,
            115
          ],
          "neck": [
            64,
            122
          ],
          "shoulder": [
            80,
            128
          ],
          "elbow": [
            118,
            138
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            150,
            130
          ],
          "knee": [
            186,
            139
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            50,
            115
          ],
          "neck": [
            64,
            122
          ],
          "shoulder": [
            80,
            128
          ],
          "elbow": [
            118,
            138
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            150,
            130
          ],
          "knee": [
            186,
            139
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            56,
            78
          ],
          "neck": [
            70,
            85
          ],
          "shoulder": [
            85,
            92
          ],
          "elbow": [
            105,
            120
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            150,
            102
          ],
          "knee": [
            186,
            125
          ],
          "ankle": [
            222,
            148
          ]
        }
      }
    ]
  },
  "one_arm_pushup": {
    "key": "one_arm_pushup",
    "exerciseId": "one_arm_pushup",
    "name": "One-Arm Push-Up Progression",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "chest",
    "muscleRegion": {
      "label": "Maximal Pec & Core Anti-Rotation",
      "cx": 90,
      "cy": 110,
      "rx": 16,
      "ry": 10
    },
    "cues": [
      "Feet set wide for tripod stability",
      "Single working arm placed directly under chest center",
      "Resist rotational torque with intense core anti-rotation brace"
    ],
    "startPose": {
      "head": [
        68,
        76
      ],
      "neck": [
        80,
        83
      ],
      "shoulder": [
        92,
        90
      ],
      "elbow": [
        92,
        118
      ],
      "wrist": [
        92,
        148
      ],
      "hip": [
        150,
        106
      ],
      "knee": [
        186,
        127
      ],
      "ankle": [
        222,
        148
      ]
    },
    "endPose": {
      "head": [
        68,
        120
      ],
      "neck": [
        80,
        127
      ],
      "shoulder": [
        92,
        132
      ],
      "elbow": [
        120,
        138
      ],
      "wrist": [
        92,
        148
      ],
      "hip": [
        150,
        134
      ],
      "knee": [
        186,
        141
      ],
      "ankle": [
        222,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            68,
            76
          ],
          "neck": [
            80,
            83
          ],
          "shoulder": [
            92,
            90
          ],
          "elbow": [
            92,
            118
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            68,
            120
          ],
          "neck": [
            80,
            127
          ],
          "shoulder": [
            92,
            132
          ],
          "elbow": [
            120,
            138
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            134
          ],
          "knee": [
            186,
            141
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            68,
            120
          ],
          "neck": [
            80,
            127
          ],
          "shoulder": [
            92,
            132
          ],
          "elbow": [
            120,
            138
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            134
          ],
          "knee": [
            186,
            141
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            68,
            76
          ],
          "neck": [
            80,
            83
          ],
          "shoulder": [
            92,
            90
          ],
          "elbow": [
            92,
            118
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      }
    ]
  },
  "bench_dips": {
    "key": "bench_dips",
    "exerciseId": "bench_dips",
    "name": "Chair / Edge Dips",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "bench",
    "props": [
      "floor",
      "bench"
    ],
    "primaryMuscle": "triceps",
    "muscleRegion": {
      "label": "Triceps Brachii",
      "cx": 75,
      "cy": 96,
      "rx": 10,
      "ry": 16
    },
    "cues": [
      "Hands on sturdy edge behind hips",
      "Legs bent at 90 degrees or straight for more load",
      "Lower until upper arms are parallel to floor"
    ],
    "startPose": {
      "head": [
        90,
        52
      ],
      "neck": [
        90,
        64
      ],
      "shoulder": [
        88,
        75
      ],
      "elbow": [
        72,
        95
      ],
      "wrist": [
        72,
        118
      ],
      "hip": [
        95,
        116
      ],
      "knee": [
        145,
        125
      ],
      "ankle": [
        185,
        148
      ]
    },
    "endPose": {
      "head": [
        90,
        78
      ],
      "neck": [
        90,
        90
      ],
      "shoulder": [
        88,
        102
      ],
      "elbow": [
        65,
        105
      ],
      "wrist": [
        72,
        118
      ],
      "hip": [
        95,
        138
      ],
      "knee": [
        145,
        138
      ],
      "ankle": [
        185,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            90,
            52
          ],
          "neck": [
            90,
            64
          ],
          "shoulder": [
            88,
            75
          ],
          "elbow": [
            72,
            95
          ],
          "wrist": [
            72,
            118
          ],
          "hip": [
            95,
            116
          ],
          "knee": [
            145,
            125
          ],
          "ankle": [
            185,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            90,
            78
          ],
          "neck": [
            90,
            90
          ],
          "shoulder": [
            88,
            102
          ],
          "elbow": [
            65,
            105
          ],
          "wrist": [
            72,
            118
          ],
          "hip": [
            95,
            138
          ],
          "knee": [
            145,
            138
          ],
          "ankle": [
            185,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            90,
            78
          ],
          "neck": [
            90,
            90
          ],
          "shoulder": [
            88,
            102
          ],
          "elbow": [
            65,
            105
          ],
          "wrist": [
            72,
            118
          ],
          "hip": [
            95,
            138
          ],
          "knee": [
            145,
            138
          ],
          "ankle": [
            185,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            90,
            52
          ],
          "neck": [
            90,
            64
          ],
          "shoulder": [
            88,
            75
          ],
          "elbow": [
            72,
            95
          ],
          "wrist": [
            72,
            118
          ],
          "hip": [
            95,
            116
          ],
          "knee": [
            145,
            125
          ],
          "ankle": [
            185,
            148
          ]
        }
      }
    ]
  },
  "bodyweight_triceps_extension": {
    "key": "bodyweight_triceps_extension",
    "exerciseId": "bodyweight_triceps_extension",
    "name": "Floor / Table Triceps Extension",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "triceps",
    "muscleRegion": {
      "label": "Long Head Triceps",
      "cx": 100,
      "cy": 114,
      "rx": 9,
      "ry": 15
    },
    "cues": [
      "Kneeling or plank position with hands forward",
      "Lower forearms to floor by bending only elbows",
      "Extend elbows forcefully to press back up"
    ],
    "startPose": {
      "head": [
        68,
        78
      ],
      "neck": [
        80,
        85
      ],
      "shoulder": [
        94,
        92
      ],
      "elbow": [
        94,
        120
      ],
      "wrist": [
        94,
        148
      ],
      "hip": [
        150,
        106
      ],
      "knee": [
        186,
        127
      ],
      "ankle": [
        222,
        148
      ]
    },
    "endPose": {
      "head": [
        62,
        106
      ],
      "neck": [
        74,
        113
      ],
      "shoulder": [
        88,
        120
      ],
      "elbow": [
        88,
        148
      ],
      "wrist": [
        94,
        148
      ],
      "hip": [
        148,
        126
      ],
      "knee": [
        185,
        137
      ],
      "ankle": [
        222,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            68,
            78
          ],
          "neck": [
            80,
            85
          ],
          "shoulder": [
            94,
            92
          ],
          "elbow": [
            94,
            120
          ],
          "wrist": [
            94,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            62,
            106
          ],
          "neck": [
            74,
            113
          ],
          "shoulder": [
            88,
            120
          ],
          "elbow": [
            88,
            148
          ],
          "wrist": [
            94,
            148
          ],
          "hip": [
            148,
            126
          ],
          "knee": [
            185,
            137
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            62,
            106
          ],
          "neck": [
            74,
            113
          ],
          "shoulder": [
            88,
            120
          ],
          "elbow": [
            88,
            148
          ],
          "wrist": [
            94,
            148
          ],
          "hip": [
            148,
            126
          ],
          "knee": [
            185,
            137
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            68,
            78
          ],
          "neck": [
            80,
            85
          ],
          "shoulder": [
            94,
            92
          ],
          "elbow": [
            94,
            120
          ],
          "wrist": [
            94,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      }
    ]
  },
  "tiger_bend_pushup": {
    "key": "tiger_bend_pushup",
    "exerciseId": "tiger_bend_pushup",
    "name": "Tiger Bend Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "triceps",
    "muscleRegion": {
      "label": "Triceps & Front Delts",
      "cx": 95,
      "cy": 120,
      "rx": 11,
      "ry": 13
    },
    "cues": [
      "Lower into bottom pushup",
      "Rock back onto forearms",
      "Shift forward and explode upward through triceps lockout"
    ],
    "startPose": {
      "head": [
        68,
        80
      ],
      "neck": [
        80,
        87
      ],
      "shoulder": [
        92,
        94
      ],
      "elbow": [
        92,
        121
      ],
      "wrist": [
        92,
        148
      ],
      "hip": [
        150,
        106
      ],
      "knee": [
        186,
        127
      ],
      "ankle": [
        222,
        148
      ]
    },
    "endPose": {
      "head": [
        58,
        116
      ],
      "neck": [
        70,
        123
      ],
      "shoulder": [
        82,
        130
      ],
      "elbow": [
        82,
        148
      ],
      "wrist": [
        94,
        148
      ],
      "hip": [
        146,
        132
      ],
      "knee": [
        184,
        140
      ],
      "ankle": [
        222,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            68,
            80
          ],
          "neck": [
            80,
            87
          ],
          "shoulder": [
            92,
            94
          ],
          "elbow": [
            92,
            121
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            58,
            116
          ],
          "neck": [
            70,
            123
          ],
          "shoulder": [
            82,
            130
          ],
          "elbow": [
            82,
            148
          ],
          "wrist": [
            94,
            148
          ],
          "hip": [
            146,
            132
          ],
          "knee": [
            184,
            140
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            58,
            116
          ],
          "neck": [
            70,
            123
          ],
          "shoulder": [
            82,
            130
          ],
          "elbow": [
            82,
            148
          ],
          "wrist": [
            94,
            148
          ],
          "hip": [
            146,
            132
          ],
          "knee": [
            184,
            140
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            68,
            80
          ],
          "neck": [
            80,
            87
          ],
          "shoulder": [
            92,
            94
          ],
          "elbow": [
            92,
            121
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      }
    ]
  },
  "pike_pushup": {
    "key": "pike_pushup",
    "exerciseId": "pike_pushup",
    "name": "Floor Pike Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "shoulders",
    "muscleRegion": {
      "label": "Anterior & Medial Deltoid",
      "cx": 104,
      "cy": 88,
      "rx": 14,
      "ry": 9
    },
    "cues": [
      "Hips high in air forming an inverted V",
      "Head moves forward of hands in a tripod trajectory",
      "Press back and upward through ears"
    ],
    "startPose": {
      "head": [
        85,
        96
      ],
      "neck": [
        95,
        88
      ],
      "shoulder": [
        105,
        80
      ],
      "elbow": [
        95,
        114
      ],
      "wrist": [
        85,
        148
      ],
      "hip": [
        145,
        62
      ],
      "knee": [
        168,
        105
      ],
      "ankle": [
        190,
        148
      ]
    },
    "endPose": {
      "head": [
        65,
        130
      ],
      "neck": [
        78,
        120
      ],
      "shoulder": [
        92,
        110
      ],
      "elbow": [
        102,
        130
      ],
      "wrist": [
        85,
        148
      ],
      "hip": [
        136,
        68
      ],
      "knee": [
        163,
        108
      ],
      "ankle": [
        190,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            85,
            96
          ],
          "neck": [
            95,
            88
          ],
          "shoulder": [
            105,
            80
          ],
          "elbow": [
            95,
            114
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            145,
            62
          ],
          "knee": [
            168,
            105
          ],
          "ankle": [
            190,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            65,
            130
          ],
          "neck": [
            78,
            120
          ],
          "shoulder": [
            92,
            110
          ],
          "elbow": [
            102,
            130
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            136,
            68
          ],
          "knee": [
            163,
            108
          ],
          "ankle": [
            190,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            65,
            130
          ],
          "neck": [
            78,
            120
          ],
          "shoulder": [
            92,
            110
          ],
          "elbow": [
            102,
            130
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            136,
            68
          ],
          "knee": [
            163,
            108
          ],
          "ankle": [
            190,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            85,
            96
          ],
          "neck": [
            95,
            88
          ],
          "shoulder": [
            105,
            80
          ],
          "elbow": [
            95,
            114
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            145,
            62
          ],
          "knee": [
            168,
            105
          ],
          "ankle": [
            190,
            148
          ]
        }
      }
    ]
  },
  "elevated_pike_pushup": {
    "key": "elevated_pike_pushup",
    "exerciseId": "elevated_pike_pushup",
    "name": "Feet-Elevated Pike Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "bench",
    "props": [
      "floor",
      "bench"
    ],
    "primaryMuscle": "shoulders",
    "muscleRegion": {
      "label": "Overhead Shoulder Press",
      "cx": 100,
      "cy": 80,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Toes elevated on chair or bed",
      "Torso as vertical over hands as mobility allows",
      "Lower crown of head gently toward floor"
    ],
    "startPose": {
      "head": [
        85,
        88
      ],
      "neck": [
        92,
        78
      ],
      "shoulder": [
        100,
        68
      ],
      "elbow": [
        92,
        108
      ],
      "wrist": [
        85,
        148
      ],
      "hip": [
        130,
        48
      ],
      "knee": [
        165,
        78
      ],
      "ankle": [
        200,
        108
      ]
    },
    "endPose": {
      "head": [
        68,
        128
      ],
      "neck": [
        78,
        118
      ],
      "shoulder": [
        90,
        108
      ],
      "elbow": [
        102,
        130
      ],
      "wrist": [
        85,
        148
      ],
      "hip": [
        126,
        56
      ],
      "knee": [
        163,
        82
      ],
      "ankle": [
        200,
        108
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            85,
            88
          ],
          "neck": [
            92,
            78
          ],
          "shoulder": [
            100,
            68
          ],
          "elbow": [
            92,
            108
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            130,
            48
          ],
          "knee": [
            165,
            78
          ],
          "ankle": [
            200,
            108
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            68,
            128
          ],
          "neck": [
            78,
            118
          ],
          "shoulder": [
            90,
            108
          ],
          "elbow": [
            102,
            130
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            126,
            56
          ],
          "knee": [
            163,
            82
          ],
          "ankle": [
            200,
            108
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            68,
            128
          ],
          "neck": [
            78,
            118
          ],
          "shoulder": [
            90,
            108
          ],
          "elbow": [
            102,
            130
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            126,
            56
          ],
          "knee": [
            163,
            82
          ],
          "ankle": [
            200,
            108
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            85,
            88
          ],
          "neck": [
            92,
            78
          ],
          "shoulder": [
            100,
            68
          ],
          "elbow": [
            92,
            108
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            130,
            48
          ],
          "knee": [
            165,
            78
          ],
          "ankle": [
            200,
            108
          ]
        }
      }
    ]
  },
  "wall_handstand_hold": {
    "key": "wall_handstand_hold",
    "exerciseId": "wall_handstand_hold",
    "name": "Wall Handstand Hold",
    "version": "2.0",
    "view": "side",
    "mode": "hold",
    "tempo": "HOLD",
    "isIsometric": true,
    "environment": "wall",
    "props": [
      "floor",
      "wall"
    ],
    "primaryMuscle": "shoulders",
    "muscleRegion": {
      "label": "Scapular Elevation & Delts",
      "cx": 85,
      "cy": 110,
      "rx": 12,
      "ry": 15
    },
    "cues": [
      "Kick or walk up wall facing wall or away",
      "Push floor away actively to elevate shoulder girdle",
      "Squeeze hollow body shape"
    ],
    "startPose": {
      "head": [
        85,
        118
      ],
      "neck": [
        85,
        106
      ],
      "shoulder": [
        85,
        95
      ],
      "elbow": [
        85,
        121
      ],
      "wrist": [
        85,
        148
      ],
      "hip": [
        85,
        58
      ],
      "knee": [
        85,
        36
      ],
      "ankle": [
        85,
        16
      ]
    },
    "endPose": {
      "head": [
        85,
        120
      ],
      "neck": [
        85,
        108
      ],
      "shoulder": [
        85,
        96
      ],
      "elbow": [
        85,
        122
      ],
      "wrist": [
        85,
        148
      ],
      "hip": [
        84,
        58
      ],
      "knee": [
        84,
        36
      ],
      "ankle": [
        84,
        16
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Hold",
        "pose": {
          "head": [
            85,
            118
          ],
          "neck": [
            85,
            106
          ],
          "shoulder": [
            85,
            95
          ],
          "elbow": [
            85,
            121
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            85,
            58
          ],
          "knee": [
            85,
            36
          ],
          "ankle": [
            85,
            16
          ]
        }
      },
      {
        "t": 0.5,
        "label": "Hold",
        "pose": {
          "head": [
            85,
            120
          ],
          "neck": [
            85,
            108
          ],
          "shoulder": [
            85,
            96
          ],
          "elbow": [
            85,
            122
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            84,
            58
          ],
          "knee": [
            84,
            36
          ],
          "ankle": [
            84,
            16
          ]
        }
      },
      {
        "t": 1,
        "label": "Hold",
        "pose": {
          "head": [
            85,
            118
          ],
          "neck": [
            85,
            106
          ],
          "shoulder": [
            85,
            95
          ],
          "elbow": [
            85,
            121
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            85,
            58
          ],
          "knee": [
            85,
            36
          ],
          "ankle": [
            85,
            16
          ]
        }
      }
    ]
  },
  "wall_handstand_pushup": {
    "key": "wall_handstand_pushup",
    "exerciseId": "wall_handstand_pushup",
    "name": "Wall Handstand Push-Up",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "wall",
    "props": [
      "floor",
      "wall"
    ],
    "primaryMuscle": "shoulders",
    "muscleRegion": {
      "label": "Full Overhead Press",
      "cx": 85,
      "cy": 100,
      "rx": 14,
      "ry": 12
    },
    "cues": [
      "Inverted against wall",
      "Tripod lowering path with elbows tucked 45 degrees",
      "Drive through palms to full overhead lockout"
    ],
    "startPose": {
      "head": [
        85,
        118
      ],
      "neck": [
        85,
        106
      ],
      "shoulder": [
        85,
        95
      ],
      "elbow": [
        85,
        121
      ],
      "wrist": [
        85,
        148
      ],
      "hip": [
        85,
        58
      ],
      "knee": [
        85,
        36
      ],
      "ankle": [
        85,
        16
      ]
    },
    "endPose": {
      "head": [
        85,
        140
      ],
      "neck": [
        85,
        130
      ],
      "shoulder": [
        85,
        120
      ],
      "elbow": [
        65,
        134
      ],
      "wrist": [
        85,
        148
      ],
      "hip": [
        85,
        78
      ],
      "knee": [
        85,
        56
      ],
      "ankle": [
        85,
        36
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            85,
            118
          ],
          "neck": [
            85,
            106
          ],
          "shoulder": [
            85,
            95
          ],
          "elbow": [
            85,
            121
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            85,
            58
          ],
          "knee": [
            85,
            36
          ],
          "ankle": [
            85,
            16
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            85,
            140
          ],
          "neck": [
            85,
            130
          ],
          "shoulder": [
            85,
            120
          ],
          "elbow": [
            65,
            134
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            85,
            78
          ],
          "knee": [
            85,
            56
          ],
          "ankle": [
            85,
            36
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            85,
            140
          ],
          "neck": [
            85,
            130
          ],
          "shoulder": [
            85,
            120
          ],
          "elbow": [
            65,
            134
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            85,
            78
          ],
          "knee": [
            85,
            56
          ],
          "ankle": [
            85,
            36
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            85,
            118
          ],
          "neck": [
            85,
            106
          ],
          "shoulder": [
            85,
            95
          ],
          "elbow": [
            85,
            121
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            85,
            58
          ],
          "knee": [
            85,
            36
          ],
          "ankle": [
            85,
            16
          ]
        }
      }
    ]
  },
  "doorframe_row": {
    "key": "doorframe_row",
    "exerciseId": "doorframe_row",
    "name": "Doorframe Calisthenic Row",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "door",
    "props": [
      "floor",
      "door"
    ],
    "primaryMuscle": "back",
    "muscleRegion": {
      "label": "Rhomboids & Mid-Back",
      "cx": 120,
      "cy": 75,
      "rx": 13,
      "ry": 10
    },
    "cues": [
      "Grip sturdy doorframe with both hands at chest height",
      "Lean back at 45 degrees with straight arms",
      "Pull chest smoothly to doorframe squeezing shoulder blades"
    ],
    "startPose": {
      "head": [
        136,
        45
      ],
      "neck": [
        128,
        55
      ],
      "shoulder": [
        120,
        68
      ],
      "elbow": [
        85,
        74
      ],
      "wrist": [
        50,
        78
      ],
      "hip": [
        142,
        98
      ],
      "knee": [
        148,
        124
      ],
      "ankle": [
        154,
        148
      ]
    },
    "endPose": {
      "head": [
        76,
        45
      ],
      "neck": [
        68,
        55
      ],
      "shoulder": [
        60,
        68
      ],
      "elbow": [
        72,
        85
      ],
      "wrist": [
        50,
        78
      ],
      "hip": [
        82,
        98
      ],
      "knee": [
        118,
        124
      ],
      "ankle": [
        154,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            136,
            45
          ],
          "neck": [
            128,
            55
          ],
          "shoulder": [
            120,
            68
          ],
          "elbow": [
            85,
            74
          ],
          "wrist": [
            50,
            78
          ],
          "hip": [
            142,
            98
          ],
          "knee": [
            148,
            124
          ],
          "ankle": [
            154,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Pull",
        "pose": {
          "head": [
            76,
            45
          ],
          "neck": [
            68,
            55
          ],
          "shoulder": [
            60,
            68
          ],
          "elbow": [
            72,
            85
          ],
          "wrist": [
            50,
            78
          ],
          "hip": [
            82,
            98
          ],
          "knee": [
            118,
            124
          ],
          "ankle": [
            154,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            76,
            45
          ],
          "neck": [
            68,
            55
          ],
          "shoulder": [
            60,
            68
          ],
          "elbow": [
            72,
            85
          ],
          "wrist": [
            50,
            78
          ],
          "hip": [
            82,
            98
          ],
          "knee": [
            118,
            124
          ],
          "ankle": [
            154,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Reset",
        "pose": {
          "head": [
            136,
            45
          ],
          "neck": [
            128,
            55
          ],
          "shoulder": [
            120,
            68
          ],
          "elbow": [
            85,
            74
          ],
          "wrist": [
            50,
            78
          ],
          "hip": [
            142,
            98
          ],
          "knee": [
            148,
            124
          ],
          "ankle": [
            154,
            148
          ]
        }
      }
    ]
  },
  "prone_cobra": {
    "key": "prone_cobra",
    "exerciseId": "prone_cobra",
    "name": "Prone Cobra & Scapular Squeeze",
    "version": "2.0",
    "view": "side",
    "mode": "hold",
    "tempo": "HOLD",
    "isIsometric": true,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "back",
    "muscleRegion": {
      "label": "Lower Trapezius & Erector Spinae",
      "cx": 110,
      "cy": 128,
      "rx": 18,
      "ry": 7
    },
    "cues": [
      "Lie flat on stomach",
      "Lift chest and hands off floor, rotating thumbs toward ceiling",
      "Pinch shoulder blades hard together and down"
    ],
    "startPose": {
      "head": [
        55,
        142
      ],
      "neck": [
        70,
        144
      ],
      "shoulder": [
        85,
        145
      ],
      "elbow": [
        105,
        145
      ],
      "wrist": [
        125,
        145
      ],
      "hip": [
        150,
        146
      ],
      "knee": [
        185,
        147
      ],
      "ankle": [
        220,
        148
      ]
    },
    "endPose": {
      "head": [
        50,
        108
      ],
      "neck": [
        65,
        114
      ],
      "shoulder": [
        85,
        122
      ],
      "elbow": [
        100,
        110
      ],
      "wrist": [
        118,
        102
      ],
      "hip": [
        150,
        144
      ],
      "knee": [
        185,
        146
      ],
      "ankle": [
        220,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Hold",
        "pose": {
          "head": [
            55,
            142
          ],
          "neck": [
            70,
            144
          ],
          "shoulder": [
            85,
            145
          ],
          "elbow": [
            105,
            145
          ],
          "wrist": [
            125,
            145
          ],
          "hip": [
            150,
            146
          ],
          "knee": [
            185,
            147
          ],
          "ankle": [
            220,
            148
          ]
        }
      },
      {
        "t": 0.5,
        "label": "Hold",
        "pose": {
          "head": [
            50,
            108
          ],
          "neck": [
            65,
            114
          ],
          "shoulder": [
            85,
            122
          ],
          "elbow": [
            100,
            110
          ],
          "wrist": [
            118,
            102
          ],
          "hip": [
            150,
            144
          ],
          "knee": [
            185,
            146
          ],
          "ankle": [
            220,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Hold",
        "pose": {
          "head": [
            55,
            142
          ],
          "neck": [
            70,
            144
          ],
          "shoulder": [
            85,
            145
          ],
          "elbow": [
            105,
            145
          ],
          "wrist": [
            125,
            145
          ],
          "hip": [
            150,
            146
          ],
          "knee": [
            185,
            147
          ],
          "ankle": [
            220,
            148
          ]
        }
      }
    ]
  },
  "floor_lat_pulldown": {
    "key": "floor_lat_pulldown",
    "exerciseId": "floor_lat_pulldown",
    "name": "Floor Prone Lat Slide",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "back",
    "muscleRegion": {
      "label": "Latissimus Dorsi",
      "cx": 110,
      "cy": 132,
      "rx": 16,
      "ry": 8
    },
    "cues": [
      "Lie face down on smooth floor with socks or towel under palms",
      "Press palms into floor and pull body forward using pure lats",
      "Slide backward under control"
    ],
    "startPose": {
      "head": [
        55,
        130
      ],
      "neck": [
        70,
        134
      ],
      "shoulder": [
        88,
        138
      ],
      "elbow": [
        65,
        118
      ],
      "wrist": [
        42,
        100
      ],
      "hip": [
        148,
        142
      ],
      "knee": [
        184,
        145
      ],
      "ankle": [
        220,
        148
      ]
    },
    "endPose": {
      "head": [
        55,
        126
      ],
      "neck": [
        70,
        130
      ],
      "shoulder": [
        88,
        136
      ],
      "elbow": [
        115,
        142
      ],
      "wrist": [
        102,
        128
      ],
      "hip": [
        148,
        142
      ],
      "knee": [
        184,
        145
      ],
      "ankle": [
        220,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            55,
            130
          ],
          "neck": [
            70,
            134
          ],
          "shoulder": [
            88,
            138
          ],
          "elbow": [
            65,
            118
          ],
          "wrist": [
            42,
            100
          ],
          "hip": [
            148,
            142
          ],
          "knee": [
            184,
            145
          ],
          "ankle": [
            220,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Pull",
        "pose": {
          "head": [
            55,
            126
          ],
          "neck": [
            70,
            130
          ],
          "shoulder": [
            88,
            136
          ],
          "elbow": [
            115,
            142
          ],
          "wrist": [
            102,
            128
          ],
          "hip": [
            148,
            142
          ],
          "knee": [
            184,
            145
          ],
          "ankle": [
            220,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            55,
            126
          ],
          "neck": [
            70,
            130
          ],
          "shoulder": [
            88,
            136
          ],
          "elbow": [
            115,
            142
          ],
          "wrist": [
            102,
            128
          ],
          "hip": [
            148,
            142
          ],
          "knee": [
            184,
            145
          ],
          "ankle": [
            220,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Reset",
        "pose": {
          "head": [
            55,
            130
          ],
          "neck": [
            70,
            134
          ],
          "shoulder": [
            88,
            138
          ],
          "elbow": [
            65,
            118
          ],
          "wrist": [
            42,
            100
          ],
          "hip": [
            148,
            142
          ],
          "knee": [
            184,
            145
          ],
          "ankle": [
            220,
            148
          ]
        }
      }
    ]
  },
  "table_inverted_row": {
    "key": "table_inverted_row",
    "exerciseId": "table_inverted_row",
    "name": "Table Inverted Row (Under Sturdy Table)",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "table",
    "props": [
      "floor",
      "table"
    ],
    "primaryMuscle": "back",
    "muscleRegion": {
      "label": "Latissimus & Rhomboids",
      "cx": 110,
      "cy": 120,
      "rx": 15,
      "ry": 9
    },
    "cues": [
      "Lie under strong table gripping outer edge",
      "Keep body in rigid plank with heels on floor",
      "Pull sternum up to touch bottom of table"
    ],
    "startPose": {
      "head": [
        65,
        136
      ],
      "neck": [
        78,
        132
      ],
      "shoulder": [
        92,
        128
      ],
      "elbow": [
        92,
        105
      ],
      "wrist": [
        92,
        85
      ],
      "hip": [
        148,
        134
      ],
      "knee": [
        184,
        141
      ],
      "ankle": [
        220,
        148
      ]
    },
    "endPose": {
      "head": [
        65,
        100
      ],
      "neck": [
        78,
        96
      ],
      "shoulder": [
        92,
        92
      ],
      "elbow": [
        112,
        108
      ],
      "wrist": [
        92,
        85
      ],
      "hip": [
        148,
        105
      ],
      "knee": [
        184,
        126
      ],
      "ankle": [
        220,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            65,
            136
          ],
          "neck": [
            78,
            132
          ],
          "shoulder": [
            92,
            128
          ],
          "elbow": [
            92,
            105
          ],
          "wrist": [
            92,
            85
          ],
          "hip": [
            148,
            134
          ],
          "knee": [
            184,
            141
          ],
          "ankle": [
            220,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Pull",
        "pose": {
          "head": [
            65,
            100
          ],
          "neck": [
            78,
            96
          ],
          "shoulder": [
            92,
            92
          ],
          "elbow": [
            112,
            108
          ],
          "wrist": [
            92,
            85
          ],
          "hip": [
            148,
            105
          ],
          "knee": [
            184,
            126
          ],
          "ankle": [
            220,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            65,
            100
          ],
          "neck": [
            78,
            96
          ],
          "shoulder": [
            92,
            92
          ],
          "elbow": [
            112,
            108
          ],
          "wrist": [
            92,
            85
          ],
          "hip": [
            148,
            105
          ],
          "knee": [
            184,
            126
          ],
          "ankle": [
            220,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Reset",
        "pose": {
          "head": [
            65,
            136
          ],
          "neck": [
            78,
            132
          ],
          "shoulder": [
            92,
            128
          ],
          "elbow": [
            92,
            105
          ],
          "wrist": [
            92,
            85
          ],
          "hip": [
            148,
            134
          ],
          "knee": [
            184,
            141
          ],
          "ankle": [
            220,
            148
          ]
        }
      }
    ]
  },
  "towel_door_row": {
    "key": "towel_door_row",
    "exerciseId": "towel_door_row",
    "name": "Towel-in-Door Horizontal Row",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "door",
    "props": [
      "floor",
      "door",
      "towel"
    ],
    "primaryMuscle": "back",
    "muscleRegion": {
      "label": "Mid-Back Thickness",
      "cx": 115,
      "cy": 80,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Knot two bath towels through opposite side of closed door",
      "Lean back deeply with straight arms",
      "Row chest to door edge pulling elbows back"
    ],
    "startPose": {
      "head": [
        140,
        50
      ],
      "neck": [
        132,
        60
      ],
      "shoulder": [
        122,
        72
      ],
      "elbow": [
        90,
        80
      ],
      "wrist": [
        55,
        85
      ],
      "hip": [
        146,
        104
      ],
      "knee": [
        152,
        126
      ],
      "ankle": [
        158,
        148
      ]
    },
    "endPose": {
      "head": [
        85,
        52
      ],
      "neck": [
        77,
        62
      ],
      "shoulder": [
        67,
        74
      ],
      "elbow": [
        82,
        92
      ],
      "wrist": [
        55,
        85
      ],
      "hip": [
        95,
        104
      ],
      "knee": [
        126,
        126
      ],
      "ankle": [
        158,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            140,
            50
          ],
          "neck": [
            132,
            60
          ],
          "shoulder": [
            122,
            72
          ],
          "elbow": [
            90,
            80
          ],
          "wrist": [
            55,
            85
          ],
          "hip": [
            146,
            104
          ],
          "knee": [
            152,
            126
          ],
          "ankle": [
            158,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Pull",
        "pose": {
          "head": [
            85,
            52
          ],
          "neck": [
            77,
            62
          ],
          "shoulder": [
            67,
            74
          ],
          "elbow": [
            82,
            92
          ],
          "wrist": [
            55,
            85
          ],
          "hip": [
            95,
            104
          ],
          "knee": [
            126,
            126
          ],
          "ankle": [
            158,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            85,
            52
          ],
          "neck": [
            77,
            62
          ],
          "shoulder": [
            67,
            74
          ],
          "elbow": [
            82,
            92
          ],
          "wrist": [
            55,
            85
          ],
          "hip": [
            95,
            104
          ],
          "knee": [
            126,
            126
          ],
          "ankle": [
            158,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Reset",
        "pose": {
          "head": [
            140,
            50
          ],
          "neck": [
            132,
            60
          ],
          "shoulder": [
            122,
            72
          ],
          "elbow": [
            90,
            80
          ],
          "wrist": [
            55,
            85
          ],
          "hip": [
            146,
            104
          ],
          "knee": [
            152,
            126
          ],
          "ankle": [
            158,
            148
          ]
        }
      }
    ]
  },
  "towel_isometric_curl": {
    "key": "towel_isometric_curl",
    "exerciseId": "towel_isometric_curl",
    "name": "Towel Maximal Biceps Isometric",
    "version": "2.0",
    "view": "side",
    "mode": "hold",
    "tempo": "HOLD",
    "isIsometric": true,
    "environment": "towel",
    "props": [
      "floor",
      "towel"
    ],
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps Brachii Peak",
      "cx": 120,
      "cy": 92,
      "rx": 9,
      "ry": 13
    },
    "cues": [
      "Stand on middle of sturdy bath towel with elbows pinned at 90 degrees",
      "Pull upward against towel with 100% maximal effort",
      "Squeeze biceps with violent contraction"
    ],
    "startPose": {
      "head": [
        128,
        42
      ],
      "neck": [
        128,
        54
      ],
      "shoulder": [
        128,
        68
      ],
      "elbow": [
        128,
        96
      ],
      "wrist": [
        112,
        85
      ],
      "hip": [
        128,
        108
      ],
      "knee": [
        128,
        128
      ],
      "ankle": [
        128,
        148
      ]
    },
    "endPose": {
      "head": [
        128,
        42
      ],
      "neck": [
        128,
        54
      ],
      "shoulder": [
        128,
        68
      ],
      "elbow": [
        126,
        96
      ],
      "wrist": [
        110,
        83
      ],
      "hip": [
        128,
        108
      ],
      "knee": [
        128,
        128
      ],
      "ankle": [
        128,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Hold",
        "pose": {
          "head": [
            128,
            42
          ],
          "neck": [
            128,
            54
          ],
          "shoulder": [
            128,
            68
          ],
          "elbow": [
            128,
            96
          ],
          "wrist": [
            112,
            85
          ],
          "hip": [
            128,
            108
          ],
          "knee": [
            128,
            128
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 0.5,
        "label": "Hold",
        "pose": {
          "head": [
            128,
            42
          ],
          "neck": [
            128,
            54
          ],
          "shoulder": [
            128,
            68
          ],
          "elbow": [
            126,
            96
          ],
          "wrist": [
            110,
            83
          ],
          "hip": [
            128,
            108
          ],
          "knee": [
            128,
            128
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Hold",
        "pose": {
          "head": [
            128,
            42
          ],
          "neck": [
            128,
            54
          ],
          "shoulder": [
            128,
            68
          ],
          "elbow": [
            128,
            96
          ],
          "wrist": [
            112,
            85
          ],
          "hip": [
            128,
            108
          ],
          "knee": [
            128,
            128
          ],
          "ankle": [
            128,
            148
          ]
        }
      }
    ]
  },
  "doorframe_biceps_curl": {
    "key": "doorframe_biceps_curl",
    "exerciseId": "doorframe_biceps_curl",
    "name": "Bodyweight Doorframe Biceps Curl",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "door",
    "props": [
      "floor",
      "door"
    ],
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps Hypertrophy",
      "cx": 105,
      "cy": 78,
      "rx": 9,
      "ry": 12
    },
    "cues": [
      "Hold doorframe with underhand grip close to face",
      "Lean back slightly and curl forehead to hand using isolated biceps flex"
    ],
    "startPose": {
      "head": [
        136,
        46
      ],
      "neck": [
        128,
        56
      ],
      "shoulder": [
        118,
        68
      ],
      "elbow": [
        92,
        80
      ],
      "wrist": [
        55,
        85
      ],
      "hip": [
        140,
        104
      ],
      "knee": [
        148,
        126
      ],
      "ankle": [
        156,
        148
      ]
    },
    "endPose": {
      "head": [
        85,
        48
      ],
      "neck": [
        77,
        58
      ],
      "shoulder": [
        68,
        70
      ],
      "elbow": [
        78,
        90
      ],
      "wrist": [
        55,
        85
      ],
      "hip": [
        95,
        104
      ],
      "knee": [
        125,
        126
      ],
      "ankle": [
        156,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            136,
            46
          ],
          "neck": [
            128,
            56
          ],
          "shoulder": [
            118,
            68
          ],
          "elbow": [
            92,
            80
          ],
          "wrist": [
            55,
            85
          ],
          "hip": [
            140,
            104
          ],
          "knee": [
            148,
            126
          ],
          "ankle": [
            156,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Pull",
        "pose": {
          "head": [
            85,
            48
          ],
          "neck": [
            77,
            58
          ],
          "shoulder": [
            68,
            70
          ],
          "elbow": [
            78,
            90
          ],
          "wrist": [
            55,
            85
          ],
          "hip": [
            95,
            104
          ],
          "knee": [
            125,
            126
          ],
          "ankle": [
            156,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            85,
            48
          ],
          "neck": [
            77,
            58
          ],
          "shoulder": [
            68,
            70
          ],
          "elbow": [
            78,
            90
          ],
          "wrist": [
            55,
            85
          ],
          "hip": [
            95,
            104
          ],
          "knee": [
            125,
            126
          ],
          "ankle": [
            156,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Reset",
        "pose": {
          "head": [
            136,
            46
          ],
          "neck": [
            128,
            56
          ],
          "shoulder": [
            118,
            68
          ],
          "elbow": [
            92,
            80
          ],
          "wrist": [
            55,
            85
          ],
          "hip": [
            140,
            104
          ],
          "knee": [
            148,
            126
          ],
          "ankle": [
            156,
            148
          ]
        }
      }
    ]
  },
  "deadbug": {
    "key": "deadbug",
    "exerciseId": "deadbug",
    "name": "Deadbug Spinal Neutral",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "abs",
    "muscleRegion": {
      "label": "Transverse Abdominis",
      "cx": 120,
      "cy": 135,
      "rx": 15,
      "ry": 8
    },
    "cues": [
      "Lie on back pressing lumbar spine into floor with zero gap",
      "Extend opposite arm and leg slowly",
      "Return and switch sides"
    ],
    "startPose": {
      "head": [
        60,
        140
      ],
      "neck": [
        75,
        142
      ],
      "shoulder": [
        90,
        144
      ],
      "elbow": [
        90,
        115
      ],
      "wrist": [
        90,
        85
      ],
      "hip": [
        140,
        144
      ],
      "knee": [
        140,
        108
      ],
      "ankle": [
        170,
        108
      ]
    },
    "endPose": {
      "head": [
        60,
        140
      ],
      "neck": [
        75,
        142
      ],
      "shoulder": [
        90,
        144
      ],
      "elbow": [
        70,
        130
      ],
      "wrist": [
        50,
        120
      ],
      "hip": [
        140,
        144
      ],
      "knee": [
        175,
        138
      ],
      "ankle": [
        215,
        138
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            60,
            140
          ],
          "neck": [
            75,
            142
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            90,
            115
          ],
          "wrist": [
            90,
            85
          ],
          "hip": [
            140,
            144
          ],
          "knee": [
            140,
            108
          ],
          "ankle": [
            170,
            108
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            60,
            140
          ],
          "neck": [
            75,
            142
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            70,
            130
          ],
          "wrist": [
            50,
            120
          ],
          "hip": [
            140,
            144
          ],
          "knee": [
            175,
            138
          ],
          "ankle": [
            215,
            138
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            60,
            140
          ],
          "neck": [
            75,
            142
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            70,
            130
          ],
          "wrist": [
            50,
            120
          ],
          "hip": [
            140,
            144
          ],
          "knee": [
            175,
            138
          ],
          "ankle": [
            215,
            138
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            60,
            140
          ],
          "neck": [
            75,
            142
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            90,
            115
          ],
          "wrist": [
            90,
            85
          ],
          "hip": [
            140,
            144
          ],
          "knee": [
            140,
            108
          ],
          "ankle": [
            170,
            108
          ]
        }
      }
    ]
  },
  "plank_hold": {
    "key": "plank_hold",
    "exerciseId": "plank_hold",
    "name": "Rigid Forearm Plank Hold",
    "version": "2.0",
    "view": "side",
    "mode": "hold",
    "tempo": "HOLD",
    "isIsometric": true,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "abs",
    "muscleRegion": {
      "label": "Core Anterior Shield",
      "cx": 130,
      "cy": 120,
      "rx": 20,
      "ry": 8
    },
    "cues": [
      "Forearms parallel on floor",
      "Posterior pelvic tilt: tuck pelvis under and squeeze glutes hard",
      "Pull elbows toward toes isometrically"
    ],
    "startPose": {
      "head": [
        65,
        108
      ],
      "neck": [
        78,
        114
      ],
      "shoulder": [
        92,
        120
      ],
      "elbow": [
        92,
        148
      ],
      "wrist": [
        108,
        148
      ],
      "hip": [
        150,
        118
      ],
      "knee": [
        186,
        133
      ],
      "ankle": [
        222,
        148
      ]
    },
    "endPose": {
      "head": [
        65,
        107
      ],
      "neck": [
        78,
        113
      ],
      "shoulder": [
        92,
        119
      ],
      "elbow": [
        92,
        148
      ],
      "wrist": [
        108,
        148
      ],
      "hip": [
        150,
        117
      ],
      "knee": [
        186,
        132
      ],
      "ankle": [
        222,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Hold",
        "pose": {
          "head": [
            65,
            108
          ],
          "neck": [
            78,
            114
          ],
          "shoulder": [
            92,
            120
          ],
          "elbow": [
            92,
            148
          ],
          "wrist": [
            108,
            148
          ],
          "hip": [
            150,
            118
          ],
          "knee": [
            186,
            133
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.5,
        "label": "Hold",
        "pose": {
          "head": [
            65,
            107
          ],
          "neck": [
            78,
            113
          ],
          "shoulder": [
            92,
            119
          ],
          "elbow": [
            92,
            148
          ],
          "wrist": [
            108,
            148
          ],
          "hip": [
            150,
            117
          ],
          "knee": [
            186,
            132
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Hold",
        "pose": {
          "head": [
            65,
            108
          ],
          "neck": [
            78,
            114
          ],
          "shoulder": [
            92,
            120
          ],
          "elbow": [
            92,
            148
          ],
          "wrist": [
            108,
            148
          ],
          "hip": [
            150,
            118
          ],
          "knee": [
            186,
            133
          ],
          "ankle": [
            222,
            148
          ]
        }
      }
    ]
  },
  "lying_leg_raise": {
    "key": "lying_leg_raise",
    "exerciseId": "lying_leg_raise",
    "name": "Lying Leg Raise with Hip Lift",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "abs",
    "muscleRegion": {
      "label": "Lower Rectus Abdominis",
      "cx": 130,
      "cy": 136,
      "rx": 16,
      "ry": 9
    },
    "cues": [
      "Lie flat with hands beside hips",
      "Raise straight legs to 90 degrees then lift hips 2 inches off floor",
      "Lower under strict 3-second negative without arching back"
    ],
    "startPose": {
      "head": [
        60,
        140
      ],
      "neck": [
        75,
        142
      ],
      "shoulder": [
        90,
        144
      ],
      "elbow": [
        105,
        146
      ],
      "wrist": [
        120,
        148
      ],
      "hip": [
        140,
        144
      ],
      "knee": [
        175,
        144
      ],
      "ankle": [
        215,
        144
      ]
    },
    "endPose": {
      "head": [
        60,
        140
      ],
      "neck": [
        75,
        142
      ],
      "shoulder": [
        90,
        144
      ],
      "elbow": [
        105,
        146
      ],
      "wrist": [
        120,
        148
      ],
      "hip": [
        136,
        138
      ],
      "knee": [
        136,
        100
      ],
      "ankle": [
        136,
        62
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            60,
            140
          ],
          "neck": [
            75,
            142
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            140,
            144
          ],
          "knee": [
            175,
            144
          ],
          "ankle": [
            215,
            144
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            60,
            140
          ],
          "neck": [
            75,
            142
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            136,
            138
          ],
          "knee": [
            136,
            100
          ],
          "ankle": [
            136,
            62
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            60,
            140
          ],
          "neck": [
            75,
            142
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            136,
            138
          ],
          "knee": [
            136,
            100
          ],
          "ankle": [
            136,
            62
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            60,
            140
          ],
          "neck": [
            75,
            142
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            140,
            144
          ],
          "knee": [
            175,
            144
          ],
          "ankle": [
            215,
            144
          ]
        }
      }
    ]
  },
  "hollow_body_hold": {
    "key": "hollow_body_hold",
    "exerciseId": "hollow_body_hold",
    "name": "Gymnastic Hollow Body Hold",
    "version": "2.0",
    "view": "side",
    "mode": "hold",
    "tempo": "HOLD",
    "isIsometric": true,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "abs",
    "muscleRegion": {
      "label": "Full Core Compression",
      "cx": 125,
      "cy": 130,
      "rx": 18,
      "ry": 8
    },
    "cues": [
      "Lower back glued to floor",
      "Arms overhead pointing back and legs extended 6 inches off ground",
      "Form an unbroken banana-shaped arc"
    ],
    "startPose": {
      "head": [
        50,
        118
      ],
      "neck": [
        65,
        125
      ],
      "shoulder": [
        80,
        132
      ],
      "elbow": [
        65,
        120
      ],
      "wrist": [
        45,
        110
      ],
      "hip": [
        135,
        144
      ],
      "knee": [
        175,
        134
      ],
      "ankle": [
        215,
        124
      ]
    },
    "endPose": {
      "head": [
        50,
        119
      ],
      "neck": [
        65,
        126
      ],
      "shoulder": [
        80,
        133
      ],
      "elbow": [
        65,
        121
      ],
      "wrist": [
        45,
        111
      ],
      "hip": [
        135,
        144
      ],
      "knee": [
        175,
        135
      ],
      "ankle": [
        215,
        125
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Hold",
        "pose": {
          "head": [
            50,
            118
          ],
          "neck": [
            65,
            125
          ],
          "shoulder": [
            80,
            132
          ],
          "elbow": [
            65,
            120
          ],
          "wrist": [
            45,
            110
          ],
          "hip": [
            135,
            144
          ],
          "knee": [
            175,
            134
          ],
          "ankle": [
            215,
            124
          ]
        }
      },
      {
        "t": 0.5,
        "label": "Hold",
        "pose": {
          "head": [
            50,
            119
          ],
          "neck": [
            65,
            126
          ],
          "shoulder": [
            80,
            133
          ],
          "elbow": [
            65,
            121
          ],
          "wrist": [
            45,
            111
          ],
          "hip": [
            135,
            144
          ],
          "knee": [
            175,
            135
          ],
          "ankle": [
            215,
            125
          ]
        }
      },
      {
        "t": 1,
        "label": "Hold",
        "pose": {
          "head": [
            50,
            118
          ],
          "neck": [
            65,
            125
          ],
          "shoulder": [
            80,
            132
          ],
          "elbow": [
            65,
            120
          ],
          "wrist": [
            45,
            110
          ],
          "hip": [
            135,
            144
          ],
          "knee": [
            175,
            134
          ],
          "ankle": [
            215,
            124
          ]
        }
      }
    ]
  },
  "lsit_floor": {
    "key": "lsit_floor",
    "exerciseId": "lsit_floor",
    "name": "Floor L-Sit Progression",
    "version": "2.0",
    "view": "side",
    "mode": "hold",
    "tempo": "HOLD",
    "isIsometric": true,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "abs",
    "muscleRegion": {
      "label": "Core & Hip Flexors",
      "cx": 105,
      "cy": 110,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Hands on floor beside hips with locked elbows",
      "Depress shoulders downward hard to lift hips and legs",
      "Tuck knees or extend straight legs parallel to floor"
    ],
    "startPose": {
      "head": [
        105,
        55
      ],
      "neck": [
        105,
        68
      ],
      "shoulder": [
        105,
        82
      ],
      "elbow": [
        105,
        115
      ],
      "wrist": [
        105,
        148
      ],
      "hip": [
        110,
        135
      ],
      "knee": [
        155,
        130
      ],
      "ankle": [
        205,
        125
      ]
    },
    "endPose": {
      "head": [
        105,
        56
      ],
      "neck": [
        105,
        69
      ],
      "shoulder": [
        105,
        83
      ],
      "elbow": [
        105,
        115
      ],
      "wrist": [
        105,
        148
      ],
      "hip": [
        110,
        135
      ],
      "knee": [
        155,
        130
      ],
      "ankle": [
        205,
        125
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Hold",
        "pose": {
          "head": [
            105,
            55
          ],
          "neck": [
            105,
            68
          ],
          "shoulder": [
            105,
            82
          ],
          "elbow": [
            105,
            115
          ],
          "wrist": [
            105,
            148
          ],
          "hip": [
            110,
            135
          ],
          "knee": [
            155,
            130
          ],
          "ankle": [
            205,
            125
          ]
        }
      },
      {
        "t": 0.5,
        "label": "Hold",
        "pose": {
          "head": [
            105,
            56
          ],
          "neck": [
            105,
            69
          ],
          "shoulder": [
            105,
            83
          ],
          "elbow": [
            105,
            115
          ],
          "wrist": [
            105,
            148
          ],
          "hip": [
            110,
            135
          ],
          "knee": [
            155,
            130
          ],
          "ankle": [
            205,
            125
          ]
        }
      },
      {
        "t": 1,
        "label": "Hold",
        "pose": {
          "head": [
            105,
            55
          ],
          "neck": [
            105,
            68
          ],
          "shoulder": [
            105,
            82
          ],
          "elbow": [
            105,
            115
          ],
          "wrist": [
            105,
            148
          ],
          "hip": [
            110,
            135
          ],
          "knee": [
            155,
            130
          ],
          "ankle": [
            205,
            125
          ]
        }
      }
    ]
  },
  "dragon_flag_negatives": {
    "key": "dragon_flag_negatives",
    "exerciseId": "dragon_flag_negatives",
    "name": "Dragon Flag Negatives",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "4-0-1-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "abs",
    "muscleRegion": {
      "label": "Maximal Core Anti-Extension",
      "cx": 110,
      "cy": 110,
      "rx": 18,
      "ry": 9
    },
    "cues": [
      "Anchor hands behind head to sturdy couch or post",
      "Lift entire body in straight rod onto upper shoulder blades",
      "Lower rigid body as slow as humanly possible"
    ],
    "startPose": {
      "head": [
        60,
        144
      ],
      "neck": [
        70,
        142
      ],
      "shoulder": [
        80,
        140
      ],
      "elbow": [
        65,
        125
      ],
      "wrist": [
        50,
        120
      ],
      "hip": [
        115,
        95
      ],
      "knee": [
        145,
        65
      ],
      "ankle": [
        175,
        35
      ]
    },
    "endPose": {
      "head": [
        60,
        144
      ],
      "neck": [
        70,
        142
      ],
      "shoulder": [
        80,
        140
      ],
      "elbow": [
        65,
        125
      ],
      "wrist": [
        50,
        120
      ],
      "hip": [
        125,
        130
      ],
      "knee": [
        165,
        124
      ],
      "ankle": [
        205,
        118
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            70,
            142
          ],
          "shoulder": [
            80,
            140
          ],
          "elbow": [
            65,
            125
          ],
          "wrist": [
            50,
            120
          ],
          "hip": [
            115,
            95
          ],
          "knee": [
            145,
            65
          ],
          "ankle": [
            175,
            35
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            70,
            142
          ],
          "shoulder": [
            80,
            140
          ],
          "elbow": [
            65,
            125
          ],
          "wrist": [
            50,
            120
          ],
          "hip": [
            125,
            130
          ],
          "knee": [
            165,
            124
          ],
          "ankle": [
            205,
            118
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            70,
            142
          ],
          "shoulder": [
            80,
            140
          ],
          "elbow": [
            65,
            125
          ],
          "wrist": [
            50,
            120
          ],
          "hip": [
            125,
            130
          ],
          "knee": [
            165,
            124
          ],
          "ankle": [
            205,
            118
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            70,
            142
          ],
          "shoulder": [
            80,
            140
          ],
          "elbow": [
            65,
            125
          ],
          "wrist": [
            50,
            120
          ],
          "hip": [
            115,
            95
          ],
          "knee": [
            145,
            65
          ],
          "ankle": [
            175,
            35
          ]
        }
      }
    ]
  },
  "bodyweight_squat": {
    "key": "bodyweight_squat",
    "exerciseId": "bodyweight_squat",
    "name": "Deep Bodyweight Squat",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "legs",
    "muscleRegion": {
      "label": "Quadriceps Femoris",
      "cx": 130,
      "cy": 115,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Feet shoulder-width apart slightly turned out",
      "Break at hips and knees simultaneously",
      "Full depth below parallel with chest upright"
    ],
    "startPose": {
      "head": [
        128,
        38
      ],
      "neck": [
        128,
        50
      ],
      "shoulder": [
        128,
        64
      ],
      "elbow": [
        110,
        72
      ],
      "wrist": [
        95,
        75
      ],
      "hip": [
        128,
        98
      ],
      "knee": [
        128,
        124
      ],
      "ankle": [
        128,
        148
      ]
    },
    "endPose": {
      "head": [
        115,
        80
      ],
      "neck": [
        115,
        92
      ],
      "shoulder": [
        115,
        104
      ],
      "elbow": [
        92,
        102
      ],
      "wrist": [
        72,
        102
      ],
      "hip": [
        95,
        126
      ],
      "knee": [
        136,
        124
      ],
      "ankle": [
        128,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            128,
            38
          ],
          "neck": [
            128,
            50
          ],
          "shoulder": [
            128,
            64
          ],
          "elbow": [
            110,
            72
          ],
          "wrist": [
            95,
            75
          ],
          "hip": [
            128,
            98
          ],
          "knee": [
            128,
            124
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            115,
            80
          ],
          "neck": [
            115,
            92
          ],
          "shoulder": [
            115,
            104
          ],
          "elbow": [
            92,
            102
          ],
          "wrist": [
            72,
            102
          ],
          "hip": [
            95,
            126
          ],
          "knee": [
            136,
            124
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            115,
            80
          ],
          "neck": [
            115,
            92
          ],
          "shoulder": [
            115,
            104
          ],
          "elbow": [
            92,
            102
          ],
          "wrist": [
            72,
            102
          ],
          "hip": [
            95,
            126
          ],
          "knee": [
            136,
            124
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Drive",
        "pose": {
          "head": [
            128,
            38
          ],
          "neck": [
            128,
            50
          ],
          "shoulder": [
            128,
            64
          ],
          "elbow": [
            110,
            72
          ],
          "wrist": [
            95,
            75
          ],
          "hip": [
            128,
            98
          ],
          "knee": [
            128,
            124
          ],
          "ankle": [
            128,
            148
          ]
        }
      }
    ]
  },
  "bulgarian_split_squat": {
    "key": "bulgarian_split_squat",
    "exerciseId": "bulgarian_split_squat",
    "name": "Bulgarian Split Squat (Rear Foot Elevated)",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "legs",
    "muscleRegion": {
      "label": "Front Quad & Glute",
      "cx": 105,
      "cy": 110,
      "rx": 12,
      "ry": 14
    },
    "cues": [
      "Rear foot on chair or bed ledge",
      "Lower front thigh until parallel to floor",
      "Drive through front heel"
    ],
    "startPose": {
      "head": [
        110,
        42
      ],
      "neck": [
        110,
        54
      ],
      "shoulder": [
        110,
        68
      ],
      "elbow": [
        110,
        88
      ],
      "wrist": [
        110,
        105
      ],
      "hip": [
        110,
        102
      ],
      "knee": [
        108,
        125
      ],
      "ankle": [
        108,
        148
      ]
    },
    "endPose": {
      "head": [
        105,
        72
      ],
      "neck": [
        105,
        84
      ],
      "shoulder": [
        105,
        96
      ],
      "elbow": [
        105,
        114
      ],
      "wrist": [
        105,
        130
      ],
      "hip": [
        105,
        122
      ],
      "knee": [
        112,
        138
      ],
      "ankle": [
        108,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            110,
            42
          ],
          "neck": [
            110,
            54
          ],
          "shoulder": [
            110,
            68
          ],
          "elbow": [
            110,
            88
          ],
          "wrist": [
            110,
            105
          ],
          "hip": [
            110,
            102
          ],
          "knee": [
            108,
            125
          ],
          "ankle": [
            108,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            105,
            72
          ],
          "neck": [
            105,
            84
          ],
          "shoulder": [
            105,
            96
          ],
          "elbow": [
            105,
            114
          ],
          "wrist": [
            105,
            130
          ],
          "hip": [
            105,
            122
          ],
          "knee": [
            112,
            138
          ],
          "ankle": [
            108,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            105,
            72
          ],
          "neck": [
            105,
            84
          ],
          "shoulder": [
            105,
            96
          ],
          "elbow": [
            105,
            114
          ],
          "wrist": [
            105,
            130
          ],
          "hip": [
            105,
            122
          ],
          "knee": [
            112,
            138
          ],
          "ankle": [
            108,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Drive",
        "pose": {
          "head": [
            110,
            42
          ],
          "neck": [
            110,
            54
          ],
          "shoulder": [
            110,
            68
          ],
          "elbow": [
            110,
            88
          ],
          "wrist": [
            110,
            105
          ],
          "hip": [
            110,
            102
          ],
          "knee": [
            108,
            125
          ],
          "ankle": [
            108,
            148
          ]
        }
      }
    ]
  },
  "cossack_squat": {
    "key": "cossack_squat",
    "exerciseId": "cossack_squat",
    "name": "Cossack Squat (Frontal Plane)",
    "version": "2.0",
    "view": "front",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "legs",
    "muscleRegion": {
      "label": "Adductor & Quad Mobility",
      "cx": 100,
      "cy": 115,
      "rx": 14,
      "ry": 9
    },
    "cues": [
      "Very wide stance",
      "Squat deeply to one side while opposite leg stays straight with toes pointing up",
      "Chest tall"
    ],
    "startPose": {
      "head": [
        128,
        42
      ],
      "neck": [
        128,
        54
      ],
      "shoulder": [
        128,
        68
      ],
      "elbow": [
        112,
        75
      ],
      "wrist": [
        96,
        75
      ],
      "hip": [
        128,
        100
      ],
      "knee": [
        128,
        124
      ],
      "ankle": [
        128,
        148
      ]
    },
    "endPose": {
      "head": [
        92,
        85
      ],
      "neck": [
        92,
        96
      ],
      "shoulder": [
        92,
        108
      ],
      "elbow": [
        80,
        110
      ],
      "wrist": [
        65,
        110
      ],
      "hip": [
        85,
        130
      ],
      "knee": [
        98,
        138
      ],
      "ankle": [
        98,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            128,
            42
          ],
          "neck": [
            128,
            54
          ],
          "shoulder": [
            128,
            68
          ],
          "elbow": [
            112,
            75
          ],
          "wrist": [
            96,
            75
          ],
          "hip": [
            128,
            100
          ],
          "knee": [
            128,
            124
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            92,
            85
          ],
          "neck": [
            92,
            96
          ],
          "shoulder": [
            92,
            108
          ],
          "elbow": [
            80,
            110
          ],
          "wrist": [
            65,
            110
          ],
          "hip": [
            85,
            130
          ],
          "knee": [
            98,
            138
          ],
          "ankle": [
            98,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            92,
            85
          ],
          "neck": [
            92,
            96
          ],
          "shoulder": [
            92,
            108
          ],
          "elbow": [
            80,
            110
          ],
          "wrist": [
            65,
            110
          ],
          "hip": [
            85,
            130
          ],
          "knee": [
            98,
            138
          ],
          "ankle": [
            98,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Drive",
        "pose": {
          "head": [
            128,
            42
          ],
          "neck": [
            128,
            54
          ],
          "shoulder": [
            128,
            68
          ],
          "elbow": [
            112,
            75
          ],
          "wrist": [
            96,
            75
          ],
          "hip": [
            128,
            100
          ],
          "knee": [
            128,
            124
          ],
          "ankle": [
            128,
            148
          ]
        }
      }
    ]
  },
  "glute_bridge": {
    "key": "glute_bridge",
    "exerciseId": "glute_bridge",
    "name": "Glute Bridge with 2-Second Squeeze",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "glutes",
    "muscleRegion": {
      "label": "Gluteus Maximus",
      "cx": 125,
      "cy": 116,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Lie on back feet flat on floor near hips",
      "Drive through heels lifting hips into full hip extension",
      "Squeeze glutes maximally at top for 2 seconds"
    ],
    "startPose": {
      "head": [
        60,
        144
      ],
      "neck": [
        75,
        144
      ],
      "shoulder": [
        90,
        144
      ],
      "elbow": [
        105,
        146
      ],
      "wrist": [
        120,
        148
      ],
      "hip": [
        135,
        144
      ],
      "knee": [
        160,
        120
      ],
      "ankle": [
        180,
        148
      ]
    },
    "endPose": {
      "head": [
        60,
        144
      ],
      "neck": [
        75,
        144
      ],
      "shoulder": [
        90,
        144
      ],
      "elbow": [
        105,
        146
      ],
      "wrist": [
        120,
        148
      ],
      "hip": [
        125,
        112
      ],
      "knee": [
        160,
        118
      ],
      "ankle": [
        180,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            75,
            144
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            135,
            144
          ],
          "knee": [
            160,
            120
          ],
          "ankle": [
            180,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            75,
            144
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            125,
            112
          ],
          "knee": [
            160,
            118
          ],
          "ankle": [
            180,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            75,
            144
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            125,
            112
          ],
          "knee": [
            160,
            118
          ],
          "ankle": [
            180,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Drive",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            75,
            144
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            135,
            144
          ],
          "knee": [
            160,
            120
          ],
          "ankle": [
            180,
            148
          ]
        }
      }
    ]
  },
  "single_leg_glute_bridge": {
    "key": "single_leg_glute_bridge",
    "exerciseId": "single_leg_glute_bridge",
    "name": "Single-Leg Elevated Glute Bridge",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "glutes",
    "muscleRegion": {
      "label": "Unilateral Glute Peak",
      "cx": 122,
      "cy": 112,
      "rx": 13,
      "ry": 9
    },
    "cues": [
      "One foot flat, other leg extended straight in line with thigh",
      "Drive single heel to lift pelvis level",
      "Control descent"
    ],
    "startPose": {
      "head": [
        60,
        144
      ],
      "neck": [
        75,
        144
      ],
      "shoulder": [
        90,
        144
      ],
      "elbow": [
        105,
        146
      ],
      "wrist": [
        120,
        148
      ],
      "hip": [
        135,
        144
      ],
      "knee": [
        160,
        120
      ],
      "ankle": [
        180,
        148
      ]
    },
    "endPose": {
      "head": [
        60,
        144
      ],
      "neck": [
        75,
        144
      ],
      "shoulder": [
        90,
        144
      ],
      "elbow": [
        105,
        146
      ],
      "wrist": [
        120,
        148
      ],
      "hip": [
        125,
        110
      ],
      "knee": [
        160,
        118
      ],
      "ankle": [
        180,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            75,
            144
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            135,
            144
          ],
          "knee": [
            160,
            120
          ],
          "ankle": [
            180,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            75,
            144
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            125,
            110
          ],
          "knee": [
            160,
            118
          ],
          "ankle": [
            180,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            75,
            144
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            125,
            110
          ],
          "knee": [
            160,
            118
          ],
          "ankle": [
            180,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Drive",
        "pose": {
          "head": [
            60,
            144
          ],
          "neck": [
            75,
            144
          ],
          "shoulder": [
            90,
            144
          ],
          "elbow": [
            105,
            146
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            135,
            144
          ],
          "knee": [
            160,
            120
          ],
          "ankle": [
            180,
            148
          ]
        }
      }
    ]
  },
  "pistol_squat_progression": {
    "key": "pistol_squat_progression",
    "exerciseId": "pistol_squat_progression",
    "name": "Pistol Squat (Single-Leg Full Squat)",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "legs",
    "muscleRegion": {
      "label": "Unilateral Quad & Stabilizers",
      "cx": 108,
      "cy": 118,
      "rx": 13,
      "ry": 11
    },
    "cues": [
      "Balance on one leg extending opposite leg straight ahead",
      "Squat all the way down until hamstring touches calf",
      "Drive upward through heel to stand"
    ],
    "startPose": {
      "head": [
        128,
        38
      ],
      "neck": [
        128,
        50
      ],
      "shoulder": [
        128,
        64
      ],
      "elbow": [
        110,
        70
      ],
      "wrist": [
        92,
        70
      ],
      "hip": [
        128,
        98
      ],
      "knee": [
        128,
        124
      ],
      "ankle": [
        128,
        148
      ]
    },
    "endPose": {
      "head": [
        112,
        92
      ],
      "neck": [
        112,
        102
      ],
      "shoulder": [
        112,
        112
      ],
      "elbow": [
        90,
        106
      ],
      "wrist": [
        70,
        106
      ],
      "hip": [
        95,
        134
      ],
      "knee": [
        128,
        134
      ],
      "ankle": [
        128,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            128,
            38
          ],
          "neck": [
            128,
            50
          ],
          "shoulder": [
            128,
            64
          ],
          "elbow": [
            110,
            70
          ],
          "wrist": [
            92,
            70
          ],
          "hip": [
            128,
            98
          ],
          "knee": [
            128,
            124
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            112,
            92
          ],
          "neck": [
            112,
            102
          ],
          "shoulder": [
            112,
            112
          ],
          "elbow": [
            90,
            106
          ],
          "wrist": [
            70,
            106
          ],
          "hip": [
            95,
            134
          ],
          "knee": [
            128,
            134
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            112,
            92
          ],
          "neck": [
            112,
            102
          ],
          "shoulder": [
            112,
            112
          ],
          "elbow": [
            90,
            106
          ],
          "wrist": [
            70,
            106
          ],
          "hip": [
            95,
            134
          ],
          "knee": [
            128,
            134
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Drive",
        "pose": {
          "head": [
            128,
            38
          ],
          "neck": [
            128,
            50
          ],
          "shoulder": [
            128,
            64
          ],
          "elbow": [
            110,
            70
          ],
          "wrist": [
            92,
            70
          ],
          "hip": [
            128,
            98
          ],
          "knee": [
            128,
            124
          ],
          "ankle": [
            128,
            148
          ]
        }
      }
    ]
  },
  "mountain_climbers": {
    "key": "mountain_climbers",
    "exerciseId": "mountain_climbers",
    "name": "Pacing Mountain Climbers",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "1-0-1-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "conditioning",
    "muscleRegion": {
      "label": "Cardiovascular & Core",
      "cx": 135,
      "cy": 114,
      "rx": 18,
      "ry": 9
    },
    "cues": [
      "Pushup position",
      "Drive knees alternately toward chest with rhythmic cadence",
      "Keep hips level with shoulders"
    ],
    "startPose": {
      "head": [
        68,
        76
      ],
      "neck": [
        80,
        83
      ],
      "shoulder": [
        92,
        90
      ],
      "elbow": [
        92,
        118
      ],
      "wrist": [
        92,
        148
      ],
      "hip": [
        150,
        106
      ],
      "knee": [
        186,
        127
      ],
      "ankle": [
        222,
        148
      ]
    },
    "endPose": {
      "head": [
        68,
        76
      ],
      "neck": [
        80,
        83
      ],
      "shoulder": [
        92,
        90
      ],
      "elbow": [
        92,
        118
      ],
      "wrist": [
        92,
        148
      ],
      "hip": [
        146,
        108
      ],
      "knee": [
        125,
        115
      ],
      "ankle": [
        150,
        140
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            68,
            76
          ],
          "neck": [
            80,
            83
          ],
          "shoulder": [
            92,
            90
          ],
          "elbow": [
            92,
            118
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            68,
            76
          ],
          "neck": [
            80,
            83
          ],
          "shoulder": [
            92,
            90
          ],
          "elbow": [
            92,
            118
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            146,
            108
          ],
          "knee": [
            125,
            115
          ],
          "ankle": [
            150,
            140
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            68,
            76
          ],
          "neck": [
            80,
            83
          ],
          "shoulder": [
            92,
            90
          ],
          "elbow": [
            92,
            118
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            146,
            108
          ],
          "knee": [
            125,
            115
          ],
          "ankle": [
            150,
            140
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            68,
            76
          ],
          "neck": [
            80,
            83
          ],
          "shoulder": [
            92,
            90
          ],
          "elbow": [
            92,
            118
          ],
          "wrist": [
            92,
            148
          ],
          "hip": [
            150,
            106
          ],
          "knee": [
            186,
            127
          ],
          "ankle": [
            222,
            148
          ]
        }
      }
    ]
  },
  "burpee_no_pushup": {
    "key": "burpee_no_pushup",
    "exerciseId": "burpee_no_pushup",
    "name": "Calisthenic Burpee (Chest to Floor)",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "1-0-1-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "conditioning",
    "muscleRegion": {
      "label": "Full Body Explosive Output",
      "cx": 110,
      "cy": 90,
      "rx": 22,
      "ry": 15
    },
    "cues": [
      "Drop hands to floor and kick feet back into plank",
      "Drop chest to floor, snap back to feet",
      "Jump straight up clapping hands overhead"
    ],
    "startPose": {
      "head": [
        128,
        20
      ],
      "neck": [
        128,
        32
      ],
      "shoulder": [
        128,
        46
      ],
      "elbow": [
        128,
        24
      ],
      "wrist": [
        128,
        8
      ],
      "hip": [
        128,
        80
      ],
      "knee": [
        128,
        114
      ],
      "ankle": [
        128,
        148
      ]
    },
    "endPose": {
      "head": [
        65,
        122
      ],
      "neck": [
        78,
        126
      ],
      "shoulder": [
        90,
        130
      ],
      "elbow": [
        112,
        138
      ],
      "wrist": [
        90,
        148
      ],
      "hip": [
        150,
        134
      ],
      "knee": [
        186,
        141
      ],
      "ankle": [
        222,
        148
      ]
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            128,
            20
          ],
          "neck": [
            128,
            32
          ],
          "shoulder": [
            128,
            46
          ],
          "elbow": [
            128,
            24
          ],
          "wrist": [
            128,
            8
          ],
          "hip": [
            128,
            80
          ],
          "knee": [
            128,
            114
          ],
          "ankle": [
            128,
            148
          ]
        }
      },
      {
        "t": 0.45,
        "label": "Lower",
        "pose": {
          "head": [
            65,
            122
          ],
          "neck": [
            78,
            126
          ],
          "shoulder": [
            90,
            130
          ],
          "elbow": [
            112,
            138
          ],
          "wrist": [
            90,
            148
          ],
          "hip": [
            150,
            134
          ],
          "knee": [
            186,
            141
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 0.55,
        "label": "Hold",
        "pose": {
          "head": [
            65,
            122
          ],
          "neck": [
            78,
            126
          ],
          "shoulder": [
            90,
            130
          ],
          "elbow": [
            112,
            138
          ],
          "wrist": [
            90,
            148
          ],
          "hip": [
            150,
            134
          ],
          "knee": [
            186,
            141
          ],
          "ankle": [
            222,
            148
          ]
        }
      },
      {
        "t": 1,
        "label": "Push",
        "pose": {
          "head": [
            128,
            20
          ],
          "neck": [
            128,
            32
          ],
          "shoulder": [
            128,
            46
          ],
          "elbow": [
            128,
            24
          ],
          "wrist": [
            128,
            8
          ],
          "hip": [
            128,
            80
          ],
          "knee": [
            128,
            114
          ],
          "ankle": [
            128,
            148
          ]
        }
      }
    ]
  }
};

export const EXERCISE_ANIMATIONS = {
  ...BASE_EXERCISE_ANIMATIONS,
  ...NEW_T3_ANIMATIONS,
};

export function getAnimation(key) {
  return EXERCISE_ANIMATIONS[key] || null;
}

export default EXERCISE_ANIMATIONS;
