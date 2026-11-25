/**
 * newT3Animations.js
 * 31 Auto-generated 2D Stick Figure Animation Rigs for T3 Exercises.
 * Contains keyframes, poses, and joint angles (head, torso, upperArm, forearm, thigh, calf).
 */

export const NEW_T3_ANIMATIONS = {
  "scapular_pushup": {
    "key": "scapular_pushup",
    "exerciseId": "scapular_pushup",
    "name": "Scapular Push-Up (Protraction / Retraction)",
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
      "label": "Shoulders & Serratus",
      "cx": 150,
      "cy": 90,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Keep elbows locked straight",
      "Retract scapulae to sink chest",
      "Protract forcefully to dome back"
    ],
    "startPose": {
      "head": [
        180,
        80
      ],
      "neck": [
        165,
        85
      ],
      "shoulder": [
        150,
        90
      ],
      "elbow": [
        150,
        118
      ],
      "wrist": [
        150,
        148
      ],
      "hip": [
        105,
        95
      ],
      "knee": [
        65,
        118
      ],
      "ankle": [
        25,
        148
      ]
    },
    "endPose": {
      "head": [
        180,
        74
      ],
      "neck": [
        165,
        79
      ],
      "shoulder": [
        150,
        84
      ],
      "elbow": [
        148,
        116
      ],
      "wrist": [
        150,
        148
      ],
      "hip": [
        105,
        90
      ],
      "knee": [
        65,
        116
      ],
      "ankle": [
        25,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -18,
        "torso": -9,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 150,
        "calf": 143
      },
      "inflection": {
        "head": -18,
        "torso": -9,
        "upperArm": 85,
        "forearm": 94,
        "thigh": 153,
        "calf": 147
      },
      "end": {
        "head": -18,
        "torso": -10,
        "upperArm": 94,
        "forearm": 86,
        "thigh": 147,
        "calf": 141
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            180,
            80
          ],
          "neck": [
            165,
            85
          ],
          "shoulder": [
            150,
            90
          ],
          "elbow": [
            150,
            118
          ],
          "wrist": [
            150,
            148
          ],
          "hip": [
            105,
            95
          ],
          "knee": [
            65,
            118
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -9,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 150,
          "calf": 143
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            180,
            88
          ],
          "neck": [
            165,
            93
          ],
          "shoulder": [
            150,
            98
          ],
          "elbow": [
            152,
            122
          ],
          "wrist": [
            150,
            148
          ],
          "hip": [
            105,
            102
          ],
          "knee": [
            65,
            122
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -9,
          "upperArm": 85,
          "forearm": 94,
          "thigh": 153,
          "calf": 147
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            180,
            74
          ],
          "neck": [
            165,
            79
          ],
          "shoulder": [
            150,
            84
          ],
          "elbow": [
            148,
            116
          ],
          "wrist": [
            150,
            148
          ],
          "hip": [
            105,
            90
          ],
          "knee": [
            65,
            116
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -10,
          "upperArm": 94,
          "forearm": 86,
          "thigh": 147,
          "calf": 141
        }
      }
    ]
  },
  "scapular_wall_slides": {
    "key": "scapular_wall_slides",
    "exerciseId": "scapular_wall_slides",
    "name": "Scapular Wall Slides",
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
      "label": "Lower Traps & Delts",
      "cx": 55,
      "cy": 65,
      "rx": 12,
      "ry": 8
    },
    "cues": [
      "Keep forearms and back on wall",
      "Start in W goalpost",
      "Slide vertically into overhead Y"
    ],
    "startPose": {
      "head": [
        55,
        35
      ],
      "neck": [
        55,
        48
      ],
      "shoulder": [
        55,
        62
      ],
      "elbow": [
        70,
        85
      ],
      "wrist": [
        80,
        62
      ],
      "hip": [
        55,
        95
      ],
      "knee": [
        55,
        120
      ],
      "ankle": [
        55,
        148
      ]
    },
    "endPose": {
      "head": [
        55,
        35
      ],
      "neck": [
        55,
        48
      ],
      "shoulder": [
        55,
        62
      ],
      "elbow": [
        60,
        45
      ],
      "wrist": [
        65,
        20
      ],
      "hip": [
        55,
        95
      ],
      "knee": [
        55,
        120
      ],
      "ankle": [
        55,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 57,
        "forearm": -67,
        "thigh": 90,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": 17,
        "forearm": -72,
        "thigh": 90,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": -74,
        "forearm": -79,
        "thigh": 90,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            55,
            35
          ],
          "neck": [
            55,
            48
          ],
          "shoulder": [
            55,
            62
          ],
          "elbow": [
            70,
            85
          ],
          "wrist": [
            80,
            62
          ],
          "hip": [
            55,
            95
          ],
          "knee": [
            55,
            120
          ],
          "ankle": [
            55,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 57,
          "forearm": -67,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            55,
            35
          ],
          "neck": [
            55,
            48
          ],
          "shoulder": [
            55,
            62
          ],
          "elbow": [
            65,
            65
          ],
          "wrist": [
            75,
            35
          ],
          "hip": [
            55,
            95
          ],
          "knee": [
            55,
            120
          ],
          "ankle": [
            55,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 17,
          "forearm": -72,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            55,
            35
          ],
          "neck": [
            55,
            48
          ],
          "shoulder": [
            55,
            62
          ],
          "elbow": [
            60,
            45
          ],
          "wrist": [
            65,
            20
          ],
          "hip": [
            55,
            95
          ],
          "knee": [
            55,
            120
          ],
          "ankle": [
            55,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": -74,
          "forearm": -79,
          "thigh": 90,
          "calf": 90
        }
      }
    ]
  },
  "arm_circles_warmup": {
    "key": "arm_circles_warmup",
    "exerciseId": "arm_circles_warmup",
    "name": "Calisthenic Dynamic Arm Circles",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": true,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "shoulders",
    "muscleRegion": {
      "label": "Rotator Cuff & Deltoids",
      "cx": 130,
      "cy": 62,
      "rx": 14,
      "ry": 9
    },
    "cues": [
      "Arms horizontal at shoulder height",
      "Controlled circular orbits",
      "Reverse direction after cadence"
    ],
    "startPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        62
      ],
      "elbow": [
        155,
        62
      ],
      "wrist": [
        180,
        62
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "endPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        62
      ],
      "elbow": [
        150,
        74
      ],
      "wrist": [
        170,
        84
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 0,
        "forearm": 0,
        "thigh": 90,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": -31,
        "forearm": -27,
        "thigh": 90,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": 31,
        "forearm": 27,
        "thigh": 90,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            62
          ],
          "elbow": [
            155,
            62
          ],
          "wrist": [
            180,
            62
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 0,
          "forearm": 0,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            62
          ],
          "elbow": [
            150,
            50
          ],
          "wrist": [
            170,
            40
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": -31,
          "forearm": -27,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            62
          ],
          "elbow": [
            150,
            74
          ],
          "wrist": [
            170,
            84
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 31,
          "forearm": 27,
          "thigh": 90,
          "calf": 90
        }
      }
    ]
  },
  "plank_shoulder_taps": {
    "key": "plank_shoulder_taps",
    "exerciseId": "plank_shoulder_taps",
    "name": "Alternating Plank Shoulder Taps",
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
      "label": "Shoulder Stabilizers",
      "cx": 150,
      "cy": 90,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Brace core with zero hip sway",
      "Tap opposite shoulder with control",
      "Soft silent hand replacement"
    ],
    "startPose": {
      "head": [
        180,
        80
      ],
      "neck": [
        165,
        85
      ],
      "shoulder": [
        150,
        90
      ],
      "elbow": [
        150,
        118
      ],
      "wrist": [
        150,
        148
      ],
      "hip": [
        105,
        95
      ],
      "knee": [
        65,
        118
      ],
      "ankle": [
        25,
        148
      ]
    },
    "endPose": {
      "head": [
        180,
        80
      ],
      "neck": [
        165,
        85
      ],
      "shoulder": [
        150,
        90
      ],
      "elbow": [
        150,
        118
      ],
      "wrist": [
        150,
        148
      ],
      "hip": [
        105,
        95
      ],
      "knee": [
        65,
        118
      ],
      "ankle": [
        25,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -18,
        "torso": -9,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 150,
        "calf": 143
      },
      "inflection": {
        "head": -18,
        "torso": -9,
        "upperArm": 117,
        "forearm": -66,
        "thigh": 150,
        "calf": 143
      },
      "end": {
        "head": -18,
        "torso": -9,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 150,
        "calf": 143
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            180,
            80
          ],
          "neck": [
            165,
            85
          ],
          "shoulder": [
            150,
            90
          ],
          "elbow": [
            150,
            118
          ],
          "wrist": [
            150,
            148
          ],
          "hip": [
            105,
            95
          ],
          "knee": [
            65,
            118
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -9,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 150,
          "calf": 143
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            180,
            80
          ],
          "neck": [
            165,
            85
          ],
          "shoulder": [
            150,
            90
          ],
          "elbow": [
            140,
            110
          ],
          "wrist": [
            148,
            92
          ],
          "hip": [
            105,
            95
          ],
          "knee": [
            65,
            118
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -9,
          "upperArm": 117,
          "forearm": -66,
          "thigh": 150,
          "calf": 143
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            180,
            80
          ],
          "neck": [
            165,
            85
          ],
          "shoulder": [
            150,
            90
          ],
          "elbow": [
            150,
            118
          ],
          "wrist": [
            150,
            148
          ],
          "hip": [
            105,
            95
          ],
          "knee": [
            65,
            118
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -9,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 150,
          "calf": 143
        }
      }
    ]
  },
  "prone_ytw_raises": {
    "key": "prone_ytw_raises",
    "exerciseId": "prone_ytw_raises",
    "name": "Prone Floor Y-T-W Raises",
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
      "label": "Rear Delts & Trapezius",
      "cx": 150,
      "cy": 135,
      "rx": 14,
      "ry": 8
    },
    "cues": [
      "Chest down with thumbs toward ceiling",
      "Pinch shoulder blades in Y, T, and W",
      "Hold peak contraction 1 sec"
    ],
    "startPose": {
      "head": [
        180,
        138
      ],
      "neck": [
        165,
        140
      ],
      "shoulder": [
        150,
        142
      ],
      "elbow": [
        160,
        142
      ],
      "wrist": [
        175,
        142
      ],
      "hip": [
        105,
        144
      ],
      "knee": [
        65,
        144
      ],
      "ankle": [
        25,
        144
      ]
    },
    "endPose": {
      "head": [
        180,
        138
      ],
      "neck": [
        165,
        140
      ],
      "shoulder": [
        150,
        142
      ],
      "elbow": [
        160,
        142
      ],
      "wrist": [
        175,
        142
      ],
      "hip": [
        105,
        144
      ],
      "knee": [
        65,
        144
      ],
      "ankle": [
        25,
        144
      ]
    },
    "jointAngles": {
      "start": {
        "head": -8,
        "torso": -4,
        "upperArm": 0,
        "forearm": 0,
        "thigh": 180,
        "calf": 180
      },
      "inflection": {
        "head": -16,
        "torso": -8,
        "upperArm": -54,
        "forearm": -49,
        "thigh": 180,
        "calf": 180
      },
      "end": {
        "head": -8,
        "torso": -4,
        "upperArm": 0,
        "forearm": 0,
        "thigh": 180,
        "calf": 180
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            180,
            138
          ],
          "neck": [
            165,
            140
          ],
          "shoulder": [
            150,
            142
          ],
          "elbow": [
            160,
            142
          ],
          "wrist": [
            175,
            142
          ],
          "hip": [
            105,
            144
          ],
          "knee": [
            65,
            144
          ],
          "ankle": [
            25,
            144
          ]
        },
        "jointAngles": {
          "head": -8,
          "torso": -4,
          "upperArm": 0,
          "forearm": 0,
          "thigh": 180,
          "calf": 180
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            185,
            130
          ],
          "neck": [
            168,
            135
          ],
          "shoulder": [
            150,
            136
          ],
          "elbow": [
            165,
            115
          ],
          "wrist": [
            180,
            98
          ],
          "hip": [
            105,
            144
          ],
          "knee": [
            65,
            144
          ],
          "ankle": [
            25,
            144
          ]
        },
        "jointAngles": {
          "head": -16,
          "torso": -8,
          "upperArm": -54,
          "forearm": -49,
          "thigh": 180,
          "calf": 180
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            180,
            138
          ],
          "neck": [
            165,
            140
          ],
          "shoulder": [
            150,
            142
          ],
          "elbow": [
            160,
            142
          ],
          "wrist": [
            175,
            142
          ],
          "hip": [
            105,
            144
          ],
          "knee": [
            65,
            144
          ],
          "ankle": [
            25,
            144
          ]
        },
        "jointAngles": {
          "head": -8,
          "torso": -4,
          "upperArm": 0,
          "forearm": 0,
          "thigh": 180,
          "calf": 180
        }
      }
    ]
  },
  "dive_bomber_pushup": {
    "key": "dive_bomber_pushup",
    "exerciseId": "dive_bomber_pushup",
    "name": "Dive-Bomber Push-Up",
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
      "label": "Deltoids & Chest",
      "cx": 110,
      "cy": 80,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Start in inverted V pike",
      "Swoop chest 1 inch above floor",
      "Press into proud upward dog and reverse"
    ],
    "startPose": {
      "head": [
        110,
        85
      ],
      "neck": [
        105,
        78
      ],
      "shoulder": [
        100,
        72
      ],
      "elbow": [
        120,
        110
      ],
      "wrist": [
        140,
        148
      ],
      "hip": [
        75,
        50
      ],
      "knee": [
        55,
        95
      ],
      "ankle": [
        40,
        148
      ]
    },
    "endPose": {
      "head": [
        150,
        65
      ],
      "neck": [
        140,
        75
      ],
      "shoulder": [
        130,
        85
      ],
      "elbow": [
        130,
        115
      ],
      "wrist": [
        130,
        148
      ],
      "hip": [
        90,
        135
      ],
      "knee": [
        65,
        140
      ],
      "ankle": [
        40,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": 54,
        "torso": 43,
        "upperArm": 62,
        "forearm": 62,
        "thigh": 114,
        "calf": 106
      },
      "inflection": {
        "head": -27,
        "torso": 27,
        "upperArm": -147,
        "forearm": 49,
        "thigh": 138,
        "calf": 135
      },
      "end": {
        "head": -45,
        "torso": -50,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 169,
        "calf": 162
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            110,
            85
          ],
          "neck": [
            105,
            78
          ],
          "shoulder": [
            100,
            72
          ],
          "elbow": [
            120,
            110
          ],
          "wrist": [
            140,
            148
          ],
          "hip": [
            75,
            50
          ],
          "knee": [
            55,
            95
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": 54,
          "torso": 43,
          "upperArm": 62,
          "forearm": 62,
          "thigh": 114,
          "calf": 106
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            140,
            130
          ],
          "neck": [
            130,
            135
          ],
          "shoulder": [
            120,
            138
          ],
          "elbow": [
            100,
            125
          ],
          "wrist": [
            120,
            148
          ],
          "hip": [
            80,
            110
          ],
          "knee": [
            60,
            128
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": -27,
          "torso": 27,
          "upperArm": -147,
          "forearm": 49,
          "thigh": 138,
          "calf": 135
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            150,
            65
          ],
          "neck": [
            140,
            75
          ],
          "shoulder": [
            130,
            85
          ],
          "elbow": [
            130,
            115
          ],
          "wrist": [
            130,
            148
          ],
          "hip": [
            90,
            135
          ],
          "knee": [
            65,
            140
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": -45,
          "torso": -50,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 169,
          "calf": 162
        }
      }
    ]
  },
  "wall_walks": {
    "key": "wall_walks",
    "exerciseId": "wall_walks",
    "name": "Chest-to-Wall Handstand Walk",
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
      "label": "Deltoid Girdle",
      "cx": 65,
      "cy": 85,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Walk feet up wall while hands walk back",
      "Hold rigid hollow body",
      "Step hands back out under control"
    ],
    "startPose": {
      "head": [
        140,
        85
      ],
      "neck": [
        125,
        90
      ],
      "shoulder": [
        110,
        95
      ],
      "elbow": [
        110,
        120
      ],
      "wrist": [
        110,
        148
      ],
      "hip": [
        75,
        100
      ],
      "knee": [
        50,
        120
      ],
      "ankle": [
        38,
        144
      ]
    },
    "endPose": {
      "head": [
        58,
        65
      ],
      "neck": [
        56,
        75
      ],
      "shoulder": [
        55,
        90
      ],
      "elbow": [
        55,
        118
      ],
      "wrist": [
        55,
        148
      ],
      "hip": [
        45,
        45
      ],
      "knee": [
        40,
        30
      ],
      "ankle": [
        38,
        15
      ]
    },
    "jointAngles": {
      "start": {
        "head": -18,
        "torso": -11,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 141,
        "calf": 117
      },
      "inflection": {
        "head": -58,
        "torso": 37,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 146,
        "calf": -144
      },
      "end": {
        "head": -79,
        "torso": 70,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -108,
        "calf": -98
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            140,
            85
          ],
          "neck": [
            125,
            90
          ],
          "shoulder": [
            110,
            95
          ],
          "elbow": [
            110,
            120
          ],
          "wrist": [
            110,
            148
          ],
          "hip": [
            75,
            100
          ],
          "knee": [
            50,
            120
          ],
          "ankle": [
            38,
            144
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -11,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 141,
          "calf": 117
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            95,
            80
          ],
          "neck": [
            90,
            88
          ],
          "shoulder": [
            85,
            95
          ],
          "elbow": [
            85,
            120
          ],
          "wrist": [
            85,
            148
          ],
          "hip": [
            60,
            65
          ],
          "knee": [
            45,
            75
          ],
          "ankle": [
            38,
            70
          ]
        },
        "jointAngles": {
          "head": -58,
          "torso": 37,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 146,
          "calf": -144
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            58,
            65
          ],
          "neck": [
            56,
            75
          ],
          "shoulder": [
            55,
            90
          ],
          "elbow": [
            55,
            118
          ],
          "wrist": [
            55,
            148
          ],
          "hip": [
            45,
            45
          ],
          "knee": [
            40,
            30
          ],
          "ankle": [
            38,
            15
          ]
        },
        "jointAngles": {
          "head": -79,
          "torso": 70,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -108,
          "calf": -98
        }
      }
    ]
  },
  "decline_pike_pushup": {
    "key": "decline_pike_pushup",
    "exerciseId": "decline_pike_pushup",
    "name": "Chair Decline Pike Push-Up",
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
      "label": "Anterior & Medial Delts",
      "cx": 125,
      "cy": 88,
      "rx": 13,
      "ry": 10
    },
    "cues": [
      "Feet elevated on chair, hips stacked over hands",
      "Lower head diagonally forward forming tripod",
      "Push back and through at lockout"
    ],
    "startPose": {
      "head": [
        135,
        105
      ],
      "neck": [
        130,
        95
      ],
      "shoulder": [
        125,
        88
      ],
      "elbow": [
        135,
        118
      ],
      "wrist": [
        145,
        148
      ],
      "hip": [
        95,
        45
      ],
      "knee": [
        70,
        68
      ],
      "ankle": [
        45,
        90
      ]
    },
    "endPose": {
      "head": [
        135,
        105
      ],
      "neck": [
        130,
        95
      ],
      "shoulder": [
        125,
        88
      ],
      "elbow": [
        135,
        118
      ],
      "wrist": [
        145,
        148
      ],
      "hip": [
        95,
        45
      ],
      "knee": [
        70,
        68
      ],
      "ankle": [
        45,
        90
      ]
    },
    "jointAngles": {
      "start": {
        "head": 63,
        "torso": 55,
        "upperArm": 72,
        "forearm": 72,
        "thigh": 137,
        "calf": 139
      },
      "inflection": {
        "head": 60,
        "torso": 62,
        "upperArm": -167,
        "forearm": 48,
        "thigh": 141,
        "calf": 139
      },
      "end": {
        "head": 63,
        "torso": 55,
        "upperArm": 72,
        "forearm": 72,
        "thigh": 137,
        "calf": 139
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            135,
            105
          ],
          "neck": [
            130,
            95
          ],
          "shoulder": [
            125,
            88
          ],
          "elbow": [
            135,
            118
          ],
          "wrist": [
            145,
            148
          ],
          "hip": [
            95,
            45
          ],
          "knee": [
            70,
            68
          ],
          "ankle": [
            45,
            90
          ]
        },
        "jointAngles": {
          "head": 63,
          "torso": 55,
          "upperArm": 72,
          "forearm": 72,
          "thigh": 137,
          "calf": 139
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            145,
            142
          ],
          "neck": [
            138,
            130
          ],
          "shoulder": [
            128,
            118
          ],
          "elbow": [
            115,
            115
          ],
          "wrist": [
            145,
            148
          ],
          "hip": [
            95,
            48
          ],
          "knee": [
            70,
            68
          ],
          "ankle": [
            45,
            90
          ]
        },
        "jointAngles": {
          "head": 60,
          "torso": 62,
          "upperArm": -167,
          "forearm": 48,
          "thigh": 141,
          "calf": 139
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            135,
            105
          ],
          "neck": [
            130,
            95
          ],
          "shoulder": [
            125,
            88
          ],
          "elbow": [
            135,
            118
          ],
          "wrist": [
            145,
            148
          ],
          "hip": [
            95,
            45
          ],
          "knee": [
            70,
            68
          ],
          "ankle": [
            45,
            90
          ]
        },
        "jointAngles": {
          "head": 63,
          "torso": 55,
          "upperArm": 72,
          "forearm": 72,
          "thigh": 137,
          "calf": 139
        }
      }
    ]
  },
  "handstand_shoulder_taps": {
    "key": "handstand_shoulder_taps",
    "exerciseId": "handstand_shoulder_taps",
    "name": "Wall Handstand Shoulder Taps",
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
      "label": "Unilateral Deltoids",
      "cx": 55,
      "cy": 65,
      "rx": 13,
      "ry": 10
    },
    "cues": [
      "Push floor away aggressively",
      "Shift weight cleanly to support hand",
      "Tap opposite shoulder without sway"
    ],
    "startPose": {
      "head": [
        55,
        75
      ],
      "neck": [
        55,
        65
      ],
      "shoulder": [
        55,
        55
      ],
      "elbow": [
        55,
        100
      ],
      "wrist": [
        55,
        148
      ],
      "hip": [
        50,
        30
      ],
      "knee": [
        45,
        15
      ],
      "ankle": [
        40,
        5
      ]
    },
    "endPose": {
      "head": [
        55,
        75
      ],
      "neck": [
        55,
        65
      ],
      "shoulder": [
        55,
        55
      ],
      "elbow": [
        55,
        100
      ],
      "wrist": [
        55,
        148
      ],
      "hip": [
        50,
        30
      ],
      "knee": [
        45,
        15
      ],
      "ankle": [
        40,
        5
      ]
    },
    "jointAngles": {
      "start": {
        "head": 90,
        "torso": 82,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -108,
        "calf": -117
      },
      "inflection": {
        "head": 90,
        "torso": 82,
        "upperArm": 68,
        "forearm": -117,
        "thigh": -108,
        "calf": -117
      },
      "end": {
        "head": 90,
        "torso": 82,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -108,
        "calf": -117
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            55,
            75
          ],
          "neck": [
            55,
            65
          ],
          "shoulder": [
            55,
            55
          ],
          "elbow": [
            55,
            100
          ],
          "wrist": [
            55,
            148
          ],
          "hip": [
            50,
            30
          ],
          "knee": [
            45,
            15
          ],
          "ankle": [
            40,
            5
          ]
        },
        "jointAngles": {
          "head": 90,
          "torso": 82,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -108,
          "calf": -117
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            55,
            75
          ],
          "neck": [
            55,
            65
          ],
          "shoulder": [
            55,
            55
          ],
          "elbow": [
            65,
            80
          ],
          "wrist": [
            55,
            60
          ],
          "hip": [
            50,
            30
          ],
          "knee": [
            45,
            15
          ],
          "ankle": [
            40,
            5
          ]
        },
        "jointAngles": {
          "head": 90,
          "torso": 82,
          "upperArm": 68,
          "forearm": -117,
          "thigh": -108,
          "calf": -117
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            55,
            75
          ],
          "neck": [
            55,
            65
          ],
          "shoulder": [
            55,
            55
          ],
          "elbow": [
            55,
            100
          ],
          "wrist": [
            55,
            148
          ],
          "hip": [
            50,
            30
          ],
          "knee": [
            45,
            15
          ],
          "ankle": [
            40,
            5
          ]
        },
        "jointAngles": {
          "head": 90,
          "torso": 82,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -108,
          "calf": -117
        }
      }
    ]
  },
  "pseudo_planche_lean_hold": {
    "key": "pseudo_planche_lean_hold",
    "exerciseId": "pseudo_planche_lean_hold",
    "name": "Pseudo-Planche Isometric Lean",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": true,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "shoulders",
    "muscleRegion": {
      "label": "Anterior Deltoids Max Torque",
      "cx": 168,
      "cy": 85,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Elbows locked straight and rotated forward",
      "Lean shoulders 4-6 inches ahead of wrists",
      "Dome upper back with maximal protraction"
    ],
    "startPose": {
      "head": [
        190,
        75
      ],
      "neck": [
        175,
        80
      ],
      "shoulder": [
        160,
        85
      ],
      "elbow": [
        155,
        115
      ],
      "wrist": [
        145,
        148
      ],
      "hip": [
        110,
        95
      ],
      "knee": [
        68,
        118
      ],
      "ankle": [
        25,
        148
      ]
    },
    "endPose": {
      "head": [
        205,
        75
      ],
      "neck": [
        190,
        80
      ],
      "shoulder": [
        175,
        85
      ],
      "elbow": [
        162,
        115
      ],
      "wrist": [
        145,
        148
      ],
      "hip": [
        110,
        95
      ],
      "knee": [
        68,
        118
      ],
      "ankle": [
        25,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -18,
        "torso": -13,
        "upperArm": 99,
        "forearm": 107,
        "thigh": 151,
        "calf": 145
      },
      "inflection": {
        "head": -18,
        "torso": -11,
        "upperArm": 113,
        "forearm": 117,
        "thigh": 151,
        "calf": 145
      },
      "end": {
        "head": -18,
        "torso": -11,
        "upperArm": 113,
        "forearm": 117,
        "thigh": 151,
        "calf": 145
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            190,
            75
          ],
          "neck": [
            175,
            80
          ],
          "shoulder": [
            160,
            85
          ],
          "elbow": [
            155,
            115
          ],
          "wrist": [
            145,
            148
          ],
          "hip": [
            110,
            95
          ],
          "knee": [
            68,
            118
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -13,
          "upperArm": 99,
          "forearm": 107,
          "thigh": 151,
          "calf": 145
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            205,
            75
          ],
          "neck": [
            190,
            80
          ],
          "shoulder": [
            175,
            85
          ],
          "elbow": [
            162,
            115
          ],
          "wrist": [
            145,
            148
          ],
          "hip": [
            110,
            95
          ],
          "knee": [
            68,
            118
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -11,
          "upperArm": 113,
          "forearm": 117,
          "thigh": 151,
          "calf": 145
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            205,
            75
          ],
          "neck": [
            190,
            80
          ],
          "shoulder": [
            175,
            85
          ],
          "elbow": [
            162,
            115
          ],
          "wrist": [
            145,
            148
          ],
          "hip": [
            110,
            95
          ],
          "knee": [
            68,
            118
          ],
          "ankle": [
            25,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -11,
          "upperArm": 113,
          "forearm": 117,
          "thigh": 151,
          "calf": 145
        }
      }
    ]
  },
  "freestanding_handstand_hold": {
    "key": "freestanding_handstand_hold",
    "exerciseId": "freestanding_handstand_hold",
    "name": "Freestanding Handstand Balance Hold",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": true,
    "environment": "floor",
    "props": [
      "floor"
    ],
    "primaryMuscle": "shoulders",
    "muscleRegion": {
      "label": "Overhead Kinetic Stack",
      "cx": 130,
      "cy": 55,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Active finger pad pressure to balance",
      "Shrug shoulders up toward ears",
      "Stack wrists, shoulders, hips, and toes"
    ],
    "startPose": {
      "head": [
        130,
        75
      ],
      "neck": [
        130,
        65
      ],
      "shoulder": [
        130,
        55
      ],
      "elbow": [
        130,
        100
      ],
      "wrist": [
        130,
        148
      ],
      "hip": [
        130,
        30
      ],
      "knee": [
        130,
        15
      ],
      "ankle": [
        130,
        2
      ]
    },
    "endPose": {
      "head": [
        130,
        75
      ],
      "neck": [
        130,
        65
      ],
      "shoulder": [
        130,
        55
      ],
      "elbow": [
        130,
        100
      ],
      "wrist": [
        130,
        148
      ],
      "hip": [
        130,
        30
      ],
      "knee": [
        130,
        15
      ],
      "ankle": [
        130,
        2
      ]
    },
    "jointAngles": {
      "start": {
        "head": 90,
        "torso": 90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -90,
        "calf": -90
      },
      "inflection": {
        "head": 90,
        "torso": 90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -90,
        "calf": -90
      },
      "end": {
        "head": 90,
        "torso": 90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -90,
        "calf": -90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            130,
            75
          ],
          "neck": [
            130,
            65
          ],
          "shoulder": [
            130,
            55
          ],
          "elbow": [
            130,
            100
          ],
          "wrist": [
            130,
            148
          ],
          "hip": [
            130,
            30
          ],
          "knee": [
            130,
            15
          ],
          "ankle": [
            130,
            2
          ]
        },
        "jointAngles": {
          "head": 90,
          "torso": 90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -90,
          "calf": -90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            130,
            75
          ],
          "neck": [
            130,
            65
          ],
          "shoulder": [
            130,
            55
          ],
          "elbow": [
            130,
            100
          ],
          "wrist": [
            130,
            148
          ],
          "hip": [
            130,
            30
          ],
          "knee": [
            130,
            15
          ],
          "ankle": [
            130,
            2
          ]
        },
        "jointAngles": {
          "head": 90,
          "torso": 90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -90,
          "calf": -90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            130,
            75
          ],
          "neck": [
            130,
            65
          ],
          "shoulder": [
            130,
            55
          ],
          "elbow": [
            130,
            100
          ],
          "wrist": [
            130,
            148
          ],
          "hip": [
            130,
            30
          ],
          "knee": [
            130,
            15
          ],
          "ankle": [
            130,
            2
          ]
        },
        "jointAngles": {
          "head": 90,
          "torso": 90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -90,
          "calf": -90
        }
      }
    ]
  },
  "frog_pumps": {
    "key": "frog_pumps",
    "exerciseId": "frog_pumps",
    "name": "Supine High-Rep Frog Pumps",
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
      "cx": 130,
      "cy": 130,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Press soles of feet firmly together",
      "Bridge hips toward ceiling driving outer edges",
      "1-sec maximal glute squeeze at top"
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
        138
      ],
      "ankle": [
        175,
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
        135,
        144
      ],
      "knee": [
        160,
        138
      ],
      "ankle": [
        175,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": 180,
        "torso": 180,
        "upperArm": 8,
        "forearm": 8,
        "thigh": -13,
        "calf": 34
      },
      "inflection": {
        "head": 180,
        "torso": 154,
        "upperArm": 8,
        "forearm": 8,
        "thigh": 15,
        "calf": 49
      },
      "end": {
        "head": 180,
        "torso": 180,
        "upperArm": 8,
        "forearm": 8,
        "thigh": -13,
        "calf": 34
      }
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
            138
          ],
          "ankle": [
            175,
            148
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 180,
          "upperArm": 8,
          "forearm": 8,
          "thigh": -13,
          "calf": 34
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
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
            128,
            118
          ],
          "knee": [
            155,
            125
          ],
          "ankle": [
            175,
            148
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 154,
          "upperArm": 8,
          "forearm": 8,
          "thigh": 15,
          "calf": 49
        }
      },
      {
        "t": 1,
        "label": "End",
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
            138
          ],
          "ankle": [
            175,
            148
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 180,
          "upperArm": 8,
          "forearm": 8,
          "thigh": -13,
          "calf": 34
        }
      }
    ]
  },
  "glute_march": {
    "key": "glute_march",
    "exerciseId": "glute_march",
    "name": "Alternating Glute Bridge March",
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
      "label": "Gluteus Maximus & Pelvic Core",
      "cx": 125,
      "cy": 112,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Hold bridge height with zero pelvic sag",
      "March knee to 90 degrees with control",
      "Alternate marching steps smoothly"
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
    "jointAngles": {
      "start": {
        "head": 180,
        "torso": 147,
        "upperArm": 8,
        "forearm": 8,
        "thigh": 10,
        "calf": 56
      },
      "inflection": {
        "head": 180,
        "torso": 147,
        "upperArm": 8,
        "forearm": 8,
        "thigh": -53,
        "calf": 90
      },
      "end": {
        "head": 180,
        "torso": 147,
        "upperArm": 8,
        "forearm": 8,
        "thigh": 10,
        "calf": 56
      }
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
        "jointAngles": {
          "head": 180,
          "torso": 147,
          "upperArm": 8,
          "forearm": 8,
          "thigh": 10,
          "calf": 56
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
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
            145,
            85
          ],
          "ankle": [
            145,
            115
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 147,
          "upperArm": 8,
          "forearm": 8,
          "thigh": -53,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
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
        },
        "jointAngles": {
          "head": 180,
          "torso": 147,
          "upperArm": 8,
          "forearm": 8,
          "thigh": 10,
          "calf": 56
        }
      }
    ]
  },
  "donkey_kicks": {
    "key": "donkey_kicks",
    "exerciseId": "donkey_kicks",
    "name": "Quadruped Donkey Kicks",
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
      "label": "Glute Hip Extensor",
      "cx": 90,
      "cy": 95,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Hands under shoulders, knees under hips",
      "90-degree knee bend driving heel upward",
      "Squeeze glute without arching spine"
    ],
    "startPose": {
      "head": [
        165,
        85
      ],
      "neck": [
        150,
        90
      ],
      "shoulder": [
        140,
        95
      ],
      "elbow": [
        140,
        120
      ],
      "wrist": [
        140,
        148
      ],
      "hip": [
        90,
        95
      ],
      "knee": [
        90,
        148
      ],
      "ankle": [
        65,
        148
      ]
    },
    "endPose": {
      "head": [
        165,
        85
      ],
      "neck": [
        150,
        90
      ],
      "shoulder": [
        140,
        95
      ],
      "elbow": [
        140,
        120
      ],
      "wrist": [
        140,
        148
      ],
      "hip": [
        90,
        95
      ],
      "knee": [
        90,
        148
      ],
      "ankle": [
        65,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -18,
        "torso": -5,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 180
      },
      "inflection": {
        "head": -18,
        "torso": -5,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -104,
        "calf": -90
      },
      "end": {
        "head": -18,
        "torso": -5,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 180
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            165,
            85
          ],
          "neck": [
            150,
            90
          ],
          "shoulder": [
            140,
            95
          ],
          "elbow": [
            140,
            120
          ],
          "wrist": [
            140,
            148
          ],
          "hip": [
            90,
            95
          ],
          "knee": [
            90,
            148
          ],
          "ankle": [
            65,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -5,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 180
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            165,
            85
          ],
          "neck": [
            150,
            90
          ],
          "shoulder": [
            140,
            95
          ],
          "elbow": [
            140,
            120
          ],
          "wrist": [
            140,
            148
          ],
          "hip": [
            90,
            95
          ],
          "knee": [
            85,
            75
          ],
          "ankle": [
            85,
            45
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -5,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -104,
          "calf": -90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            165,
            85
          ],
          "neck": [
            150,
            90
          ],
          "shoulder": [
            140,
            95
          ],
          "elbow": [
            140,
            120
          ],
          "wrist": [
            140,
            148
          ],
          "hip": [
            90,
            95
          ],
          "knee": [
            90,
            148
          ],
          "ankle": [
            65,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -5,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 180
        }
      }
    ]
  },
  "fire_hydrants": {
    "key": "fire_hydrants",
    "exerciseId": "fire_hydrants",
    "name": "Quadruped Lateral Fire Hydrants",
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
      "label": "Gluteus Medius",
      "cx": 90,
      "cy": 95,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Tabletop position, spine neutral",
      "Abduct knee laterally to hip level",
      "Resist torso tilt toward opposite side"
    ],
    "startPose": {
      "head": [
        165,
        85
      ],
      "neck": [
        150,
        90
      ],
      "shoulder": [
        140,
        95
      ],
      "elbow": [
        140,
        120
      ],
      "wrist": [
        140,
        148
      ],
      "hip": [
        90,
        95
      ],
      "knee": [
        90,
        148
      ],
      "ankle": [
        65,
        148
      ]
    },
    "endPose": {
      "head": [
        165,
        85
      ],
      "neck": [
        150,
        90
      ],
      "shoulder": [
        140,
        95
      ],
      "elbow": [
        140,
        120
      ],
      "wrist": [
        140,
        148
      ],
      "hip": [
        90,
        95
      ],
      "knee": [
        90,
        148
      ],
      "ankle": [
        65,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -18,
        "torso": -5,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 180
      },
      "inflection": {
        "head": -18,
        "torso": -5,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 45,
        "calf": 166
      },
      "end": {
        "head": -18,
        "torso": -5,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 180
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            165,
            85
          ],
          "neck": [
            150,
            90
          ],
          "shoulder": [
            140,
            95
          ],
          "elbow": [
            140,
            120
          ],
          "wrist": [
            140,
            148
          ],
          "hip": [
            90,
            95
          ],
          "knee": [
            90,
            148
          ],
          "ankle": [
            65,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -5,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 180
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            165,
            85
          ],
          "neck": [
            150,
            90
          ],
          "shoulder": [
            140,
            95
          ],
          "elbow": [
            140,
            120
          ],
          "wrist": [
            140,
            148
          ],
          "hip": [
            90,
            95
          ],
          "knee": [
            105,
            110
          ],
          "ankle": [
            85,
            115
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -5,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 45,
          "calf": 166
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            165,
            85
          ],
          "neck": [
            150,
            90
          ],
          "shoulder": [
            140,
            95
          ],
          "elbow": [
            140,
            120
          ],
          "wrist": [
            140,
            148
          ],
          "hip": [
            90,
            95
          ],
          "knee": [
            90,
            148
          ],
          "ankle": [
            65,
            148
          ]
        },
        "jointAngles": {
          "head": -18,
          "torso": -5,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 180
        }
      }
    ]
  },
  "side_lying_leg_raise": {
    "key": "side_lying_leg_raise",
    "exerciseId": "side_lying_leg_raise",
    "name": "Side-Lying Leg Raise with Toe-Down",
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
      "label": "Gluteus Medius & Minimus",
      "cx": 120,
      "cy": 140,
      "rx": 14,
      "ry": 9
    },
    "cues": [
      "Toes angled down toward floor",
      "Lift leg 45 degrees backward-upward",
      "Controlled descent with no rest at bottom"
    ],
    "startPose": {
      "head": [
        40,
        140
      ],
      "neck": [
        55,
        141
      ],
      "shoulder": [
        70,
        142
      ],
      "elbow": [
        70,
        148
      ],
      "wrist": [
        90,
        148
      ],
      "hip": [
        120,
        144
      ],
      "knee": [
        165,
        146
      ],
      "ankle": [
        210,
        148
      ]
    },
    "endPose": {
      "head": [
        40,
        140
      ],
      "neck": [
        55,
        141
      ],
      "shoulder": [
        70,
        142
      ],
      "elbow": [
        70,
        148
      ],
      "wrist": [
        90,
        148
      ],
      "hip": [
        120,
        144
      ],
      "knee": [
        165,
        146
      ],
      "ankle": [
        210,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -176,
        "torso": -177,
        "upperArm": 90,
        "forearm": 0,
        "thigh": 3,
        "calf": 3
      },
      "inflection": {
        "head": -176,
        "torso": -177,
        "upperArm": 90,
        "forearm": 0,
        "thigh": -37,
        "calf": -34
      },
      "end": {
        "head": -176,
        "torso": -177,
        "upperArm": 90,
        "forearm": 0,
        "thigh": 3,
        "calf": 3
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            40,
            140
          ],
          "neck": [
            55,
            141
          ],
          "shoulder": [
            70,
            142
          ],
          "elbow": [
            70,
            148
          ],
          "wrist": [
            90,
            148
          ],
          "hip": [
            120,
            144
          ],
          "knee": [
            165,
            146
          ],
          "ankle": [
            210,
            148
          ]
        },
        "jointAngles": {
          "head": -176,
          "torso": -177,
          "upperArm": 90,
          "forearm": 0,
          "thigh": 3,
          "calf": 3
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            40,
            140
          ],
          "neck": [
            55,
            141
          ],
          "shoulder": [
            70,
            142
          ],
          "elbow": [
            70,
            148
          ],
          "wrist": [
            90,
            148
          ],
          "hip": [
            120,
            144
          ],
          "knee": [
            165,
            110
          ],
          "ankle": [
            210,
            80
          ]
        },
        "jointAngles": {
          "head": -176,
          "torso": -177,
          "upperArm": 90,
          "forearm": 0,
          "thigh": -37,
          "calf": -34
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            40,
            140
          ],
          "neck": [
            55,
            141
          ],
          "shoulder": [
            70,
            142
          ],
          "elbow": [
            70,
            148
          ],
          "wrist": [
            90,
            148
          ],
          "hip": [
            120,
            144
          ],
          "knee": [
            165,
            146
          ],
          "ankle": [
            210,
            148
          ]
        },
        "jointAngles": {
          "head": -176,
          "torso": -177,
          "upperArm": 90,
          "forearm": 0,
          "thigh": 3,
          "calf": 3
        }
      }
    ]
  },
  "reverse_lunge": {
    "key": "reverse_lunge",
    "exerciseId": "reverse_lunge",
    "name": "Strict Bodyweight Reverse Lunge",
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
      "label": "Unilateral Glutes & Hamstrings",
      "cx": 120,
      "cy": 110,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Step backward landing soft on ball of foot",
      "Lower until back knee hovers 1 inch off floor",
      "Drive powerfully through lead heel"
    ],
    "startPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        60
      ],
      "elbow": [
        130,
        80
      ],
      "wrist": [
        130,
        95
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "endPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        60
      ],
      "elbow": [
        130,
        80
      ],
      "wrist": [
        130,
        95
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 11,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            80
          ],
          "wrist": [
            130,
            95
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            120,
            55
          ],
          "neck": [
            120,
            68
          ],
          "shoulder": [
            120,
            80
          ],
          "elbow": [
            120,
            95
          ],
          "wrist": [
            120,
            105
          ],
          "hip": [
            120,
            110
          ],
          "knee": [
            145,
            115
          ],
          "ankle": [
            145,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 11,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            80
          ],
          "wrist": [
            130,
            95
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      }
    ]
  },
  "curtsy_lunge": {
    "key": "curtsy_lunge",
    "exerciseId": "curtsy_lunge",
    "name": "Dynamic Curtsy Lunge",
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
      "label": "Glute Medius Rotational Torque",
      "cx": 125,
      "cy": 112,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Step rear leg back and across",
      "Keep front knee tracking over second toe",
      "Drive out of outer hip returning to start"
    ],
    "startPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        60
      ],
      "elbow": [
        130,
        80
      ],
      "wrist": [
        130,
        95
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "endPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        60
      ],
      "elbow": [
        130,
        80
      ],
      "wrist": [
        130,
        95
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 22,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            80
          ],
          "wrist": [
            130,
            95
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            125,
            55
          ],
          "neck": [
            125,
            68
          ],
          "shoulder": [
            125,
            80
          ],
          "elbow": [
            125,
            95
          ],
          "wrist": [
            125,
            105
          ],
          "hip": [
            125,
            112
          ],
          "knee": [
            140,
            118
          ],
          "ankle": [
            140,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 22,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            80
          ],
          "wrist": [
            130,
            95
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      }
    ]
  },
  "elevated_hip_thrust": {
    "key": "elevated_hip_thrust",
    "exerciseId": "elevated_hip_thrust",
    "name": "Sofa / Bench Elevated Hip Thrust",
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
    "primaryMuscle": "glutes",
    "muscleRegion": {
      "label": "Gluteus Maximus Deficit",
      "cx": 115,
      "cy": 115,
      "rx": 15,
      "ry": 10
    },
    "cues": [
      "Upper back anchored on sofa edge",
      "Drop hips deep into pre-stretch deficit",
      "Drive to horizontal lockout with chin tucked"
    ],
    "startPose": {
      "head": [
        60,
        105
      ],
      "neck": [
        70,
        110
      ],
      "shoulder": [
        80,
        115
      ],
      "elbow": [
        80,
        130
      ],
      "wrist": [
        80,
        140
      ],
      "hip": [
        110,
        140
      ],
      "knee": [
        150,
        128
      ],
      "ankle": [
        165,
        148
      ]
    },
    "endPose": {
      "head": [
        60,
        105
      ],
      "neck": [
        70,
        110
      ],
      "shoulder": [
        80,
        115
      ],
      "elbow": [
        80,
        130
      ],
      "wrist": [
        80,
        140
      ],
      "hip": [
        110,
        140
      ],
      "knee": [
        150,
        128
      ],
      "ankle": [
        165,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -153,
        "torso": -143,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -17,
        "calf": 53
      },
      "inflection": {
        "head": -153,
        "torso": -174,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 0,
        "calf": 90
      },
      "end": {
        "head": -153,
        "torso": -143,
        "upperArm": 90,
        "forearm": 90,
        "thigh": -17,
        "calf": 53
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            60,
            105
          ],
          "neck": [
            70,
            110
          ],
          "shoulder": [
            80,
            115
          ],
          "elbow": [
            80,
            130
          ],
          "wrist": [
            80,
            140
          ],
          "hip": [
            110,
            140
          ],
          "knee": [
            150,
            128
          ],
          "ankle": [
            165,
            148
          ]
        },
        "jointAngles": {
          "head": -153,
          "torso": -143,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -17,
          "calf": 53
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            60,
            105
          ],
          "neck": [
            70,
            110
          ],
          "shoulder": [
            80,
            115
          ],
          "elbow": [
            80,
            130
          ],
          "wrist": [
            80,
            140
          ],
          "hip": [
            115,
            115
          ],
          "knee": [
            150,
            115
          ],
          "ankle": [
            150,
            148
          ]
        },
        "jointAngles": {
          "head": -153,
          "torso": -174,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 0,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            60,
            105
          ],
          "neck": [
            70,
            110
          ],
          "shoulder": [
            80,
            115
          ],
          "elbow": [
            80,
            130
          ],
          "wrist": [
            80,
            140
          ],
          "hip": [
            110,
            140
          ],
          "knee": [
            150,
            128
          ],
          "ankle": [
            165,
            148
          ]
        },
        "jointAngles": {
          "head": -153,
          "torso": -143,
          "upperArm": 90,
          "forearm": 90,
          "thigh": -17,
          "calf": 53
        }
      }
    ]
  },
  "single_leg_rdl": {
    "key": "single_leg_rdl",
    "exerciseId": "single_leg_rdl",
    "name": "Single-Leg Romanian Deadlift",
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
      "label": "Glute-Hamstring Hinge",
      "cx": 130,
      "cy": 95,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Hinge at hip extending rear leg straight back",
      "Keep back flat like a tabletop",
      "Pull through support heel to stand"
    ],
    "startPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        60
      ],
      "elbow": [
        130,
        80
      ],
      "wrist": [
        130,
        95
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "endPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        60
      ],
      "elbow": [
        130,
        80
      ],
      "wrist": [
        130,
        95
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      },
      "inflection": {
        "head": -11,
        "torso": -11,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            80
          ],
          "wrist": [
            130,
            95
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            180,
            85
          ],
          "neck": [
            165,
            88
          ],
          "shoulder": [
            150,
            90
          ],
          "elbow": [
            150,
            115
          ],
          "wrist": [
            150,
            135
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            122
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -11,
          "torso": -11,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            80
          ],
          "wrist": [
            130,
            95
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      }
    ]
  },
  "step_ups_explosive": {
    "key": "step_ups_explosive",
    "exerciseId": "step_ups_explosive",
    "name": "Explosive Single-Leg Step-Up Drive",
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
    "primaryMuscle": "glutes",
    "muscleRegion": {
      "label": "Glute Power Drive",
      "cx": 145,
      "cy": 80,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "All drive from lead heel on chair",
      "Explode upward driving opposite knee high",
      "Control 3-second descent softly"
    ],
    "startPose": {
      "head": [
        115,
        55
      ],
      "neck": [
        115,
        68
      ],
      "shoulder": [
        115,
        80
      ],
      "elbow": [
        115,
        95
      ],
      "wrist": [
        115,
        105
      ],
      "hip": [
        115,
        105
      ],
      "knee": [
        145,
        105
      ],
      "ankle": [
        145,
        125
      ]
    },
    "endPose": {
      "head": [
        115,
        55
      ],
      "neck": [
        115,
        68
      ],
      "shoulder": [
        115,
        80
      ],
      "elbow": [
        115,
        95
      ],
      "wrist": [
        115,
        105
      ],
      "hip": [
        115,
        105
      ],
      "knee": [
        145,
        105
      ],
      "ankle": [
        145,
        125
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 0,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 0,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            115,
            55
          ],
          "neck": [
            115,
            68
          ],
          "shoulder": [
            115,
            80
          ],
          "elbow": [
            115,
            95
          ],
          "wrist": [
            115,
            105
          ],
          "hip": [
            115,
            105
          ],
          "knee": [
            145,
            105
          ],
          "ankle": [
            145,
            125
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 0,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            145,
            20
          ],
          "neck": [
            145,
            32
          ],
          "shoulder": [
            145,
            45
          ],
          "elbow": [
            145,
            60
          ],
          "wrist": [
            145,
            70
          ],
          "hip": [
            145,
            65
          ],
          "knee": [
            145,
            95
          ],
          "ankle": [
            145,
            125
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            115,
            55
          ],
          "neck": [
            115,
            68
          ],
          "shoulder": [
            115,
            80
          ],
          "elbow": [
            115,
            95
          ],
          "wrist": [
            115,
            105
          ],
          "hip": [
            115,
            105
          ],
          "knee": [
            145,
            105
          ],
          "ankle": [
            145,
            125
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 0,
          "calf": 90
        }
      }
    ]
  },
  "skater_jumps": {
    "key": "skater_jumps",
    "exerciseId": "skater_jumps",
    "name": "Lateral Plyometric Skater Jumps",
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
      "label": "Lateral Glute Deceleration",
      "cx": 130,
      "cy": 90,
      "rx": 15,
      "ry": 10
    },
    "cues": [
      "Bound laterally across floor",
      "Stick landing softly on bent knee and hinged hip",
      "Sweep free leg behind and explode back"
    ],
    "startPose": {
      "head": [
        90,
        75
      ],
      "neck": [
        90,
        88
      ],
      "shoulder": [
        90,
        95
      ],
      "elbow": [
        80,
        110
      ],
      "wrist": [
        70,
        105
      ],
      "hip": [
        90,
        110
      ],
      "knee": [
        95,
        128
      ],
      "ankle": [
        95,
        148
      ]
    },
    "endPose": {
      "head": [
        170,
        75
      ],
      "neck": [
        170,
        88
      ],
      "shoulder": [
        170,
        95
      ],
      "elbow": [
        180,
        110
      ],
      "wrist": [
        190,
        105
      ],
      "hip": [
        170,
        110
      ],
      "knee": [
        165,
        128
      ],
      "ankle": [
        165,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 124,
        "forearm": -153,
        "thigh": 74,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": 45,
        "forearm": -27,
        "thigh": 90,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": 56,
        "forearm": -27,
        "thigh": 106,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            90,
            75
          ],
          "neck": [
            90,
            88
          ],
          "shoulder": [
            90,
            95
          ],
          "elbow": [
            80,
            110
          ],
          "wrist": [
            70,
            105
          ],
          "hip": [
            90,
            110
          ],
          "knee": [
            95,
            128
          ],
          "ankle": [
            95,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 124,
          "forearm": -153,
          "thigh": 74,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            130,
            45
          ],
          "neck": [
            130,
            58
          ],
          "shoulder": [
            130,
            65
          ],
          "elbow": [
            145,
            80
          ],
          "wrist": [
            155,
            75
          ],
          "hip": [
            130,
            85
          ],
          "knee": [
            130,
            110
          ],
          "ankle": [
            130,
            125
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 45,
          "forearm": -27,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            170,
            75
          ],
          "neck": [
            170,
            88
          ],
          "shoulder": [
            170,
            95
          ],
          "elbow": [
            180,
            110
          ],
          "wrist": [
            190,
            105
          ],
          "hip": [
            170,
            110
          ],
          "knee": [
            165,
            128
          ],
          "ankle": [
            165,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 56,
          "forearm": -27,
          "thigh": 106,
          "calf": 90
        }
      }
    ]
  },
  "seated_towel_hammer_curl": {
    "key": "seated_towel_hammer_curl",
    "exerciseId": "seated_towel_hammer_curl",
    "name": "Seated Foot-Looped Towel Hammer Curl",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": true,
    "environment": "floor",
    "props": [
      "floor",
      "towel"
    ],
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps & Brachioradialis",
      "cx": 105,
      "cy": 110,
      "rx": 12,
      "ry": 8
    },
    "cues": [
      "Towel looped under foot with neutral grip",
      "Elbows pinned to ribs",
      "Pull upward with max tension against leg resistance"
    ],
    "startPose": {
      "head": [
        90,
        65
      ],
      "neck": [
        90,
        78
      ],
      "shoulder": [
        90,
        85
      ],
      "elbow": [
        105,
        115
      ],
      "wrist": [
        125,
        135
      ],
      "hip": [
        90,
        140
      ],
      "knee": [
        140,
        130
      ],
      "ankle": [
        180,
        148
      ]
    },
    "endPose": {
      "head": [
        90,
        65
      ],
      "neck": [
        90,
        78
      ],
      "shoulder": [
        90,
        85
      ],
      "elbow": [
        100,
        115
      ],
      "wrist": [
        95,
        95
      ],
      "hip": [
        90,
        140
      ],
      "knee": [
        140,
        130
      ],
      "ankle": [
        180,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 63,
        "forearm": 45,
        "thigh": -11,
        "calf": 24
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": 72,
        "forearm": -104,
        "thigh": -11,
        "calf": 24
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": 72,
        "forearm": -104,
        "thigh": -11,
        "calf": 24
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            90,
            65
          ],
          "neck": [
            90,
            78
          ],
          "shoulder": [
            90,
            85
          ],
          "elbow": [
            105,
            115
          ],
          "wrist": [
            125,
            135
          ],
          "hip": [
            90,
            140
          ],
          "knee": [
            140,
            130
          ],
          "ankle": [
            180,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 63,
          "forearm": 45,
          "thigh": -11,
          "calf": 24
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            90,
            65
          ],
          "neck": [
            90,
            78
          ],
          "shoulder": [
            90,
            85
          ],
          "elbow": [
            100,
            115
          ],
          "wrist": [
            95,
            95
          ],
          "hip": [
            90,
            140
          ],
          "knee": [
            140,
            130
          ],
          "ankle": [
            180,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 72,
          "forearm": -104,
          "thigh": -11,
          "calf": 24
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            90,
            65
          ],
          "neck": [
            90,
            78
          ],
          "shoulder": [
            90,
            85
          ],
          "elbow": [
            100,
            115
          ],
          "wrist": [
            95,
            95
          ],
          "hip": [
            90,
            140
          ],
          "knee": [
            140,
            130
          ],
          "ankle": [
            180,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 72,
          "forearm": -104,
          "thigh": -11,
          "calf": 24
        }
      }
    ]
  },
  "doorframe_row_curl": {
    "key": "doorframe_row_curl",
    "exerciseId": "doorframe_row_curl",
    "name": "Doorframe Isometric Arm Flexion",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": true,
    "environment": "door",
    "props": [
      "floor",
      "door"
    ],
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps Brachii",
      "cx": 105,
      "cy": 75,
      "rx": 12,
      "ry": 8
    },
    "cues": [
      "Grasp doorframe with underhand or neutral grip",
      "Lean back and pull chest to frame",
      "Hold 8 seconds of pure arm flexion"
    ],
    "startPose": {
      "head": [
        85,
        55
      ],
      "neck": [
        88,
        65
      ],
      "shoulder": [
        90,
        70
      ],
      "elbow": [
        115,
        75
      ],
      "wrist": [
        140,
        75
      ],
      "hip": [
        75,
        105
      ],
      "knee": [
        65,
        125
      ],
      "ankle": [
        55,
        148
      ]
    },
    "endPose": {
      "head": [
        115,
        55
      ],
      "neck": [
        118,
        65
      ],
      "shoulder": [
        122,
        70
      ],
      "elbow": [
        95,
        85
      ],
      "wrist": [
        138,
        75
      ],
      "hip": [
        105,
        105
      ],
      "knee": [
        90,
        125
      ],
      "ankle": [
        75,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -107,
        "torso": -72,
        "upperArm": 11,
        "forearm": 0,
        "thigh": 117,
        "calf": 113
      },
      "inflection": {
        "head": -107,
        "torso": -72,
        "upperArm": 151,
        "forearm": -13,
        "thigh": 127,
        "calf": 123
      },
      "end": {
        "head": -107,
        "torso": -72,
        "upperArm": 151,
        "forearm": -13,
        "thigh": 127,
        "calf": 123
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            85,
            55
          ],
          "neck": [
            88,
            65
          ],
          "shoulder": [
            90,
            70
          ],
          "elbow": [
            115,
            75
          ],
          "wrist": [
            140,
            75
          ],
          "hip": [
            75,
            105
          ],
          "knee": [
            65,
            125
          ],
          "ankle": [
            55,
            148
          ]
        },
        "jointAngles": {
          "head": -107,
          "torso": -72,
          "upperArm": 11,
          "forearm": 0,
          "thigh": 117,
          "calf": 113
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            115,
            55
          ],
          "neck": [
            118,
            65
          ],
          "shoulder": [
            122,
            70
          ],
          "elbow": [
            95,
            85
          ],
          "wrist": [
            138,
            75
          ],
          "hip": [
            105,
            105
          ],
          "knee": [
            90,
            125
          ],
          "ankle": [
            75,
            148
          ]
        },
        "jointAngles": {
          "head": -107,
          "torso": -72,
          "upperArm": 151,
          "forearm": -13,
          "thigh": 127,
          "calf": 123
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            115,
            55
          ],
          "neck": [
            118,
            65
          ],
          "shoulder": [
            122,
            70
          ],
          "elbow": [
            95,
            85
          ],
          "wrist": [
            138,
            75
          ],
          "hip": [
            105,
            105
          ],
          "knee": [
            90,
            125
          ],
          "ankle": [
            75,
            148
          ]
        },
        "jointAngles": {
          "head": -107,
          "torso": -72,
          "upperArm": 151,
          "forearm": -13,
          "thigh": 127,
          "calf": 123
        }
      }
    ]
  },
  "table_underhand_curl": {
    "key": "table_underhand_curl",
    "exerciseId": "table_underhand_curl",
    "name": "Sturdy Table Underhand Biceps Curl",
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
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps Peak",
      "cx": 100,
      "cy": 95,
      "rx": 12,
      "ry": 8
    },
    "cues": [
      "Supinated grip on sturdy table edge",
      "Lean back with straight arms",
      "Flex elbows curling chest to tabletop underside"
    ],
    "startPose": {
      "head": [
        75,
        95
      ],
      "neck": [
        80,
        100
      ],
      "shoulder": [
        85,
        105
      ],
      "elbow": [
        105,
        95
      ],
      "wrist": [
        130,
        80
      ],
      "hip": [
        60,
        125
      ],
      "knee": [
        60,
        148
      ],
      "ankle": [
        40,
        148
      ]
    },
    "endPose": {
      "head": [
        75,
        95
      ],
      "neck": [
        80,
        100
      ],
      "shoulder": [
        85,
        105
      ],
      "elbow": [
        105,
        95
      ],
      "wrist": [
        130,
        80
      ],
      "hip": [
        60,
        125
      ],
      "knee": [
        60,
        148
      ],
      "ankle": [
        40,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -135,
        "torso": -51,
        "upperArm": -27,
        "forearm": -31,
        "thigh": 90,
        "calf": 180
      },
      "inflection": {
        "head": -135,
        "torso": -60,
        "upperArm": 56,
        "forearm": -63,
        "thigh": 113,
        "calf": 180
      },
      "end": {
        "head": -135,
        "torso": -51,
        "upperArm": -27,
        "forearm": -31,
        "thigh": 90,
        "calf": 180
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            75,
            95
          ],
          "neck": [
            80,
            100
          ],
          "shoulder": [
            85,
            105
          ],
          "elbow": [
            105,
            95
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            60,
            125
          ],
          "knee": [
            60,
            148
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": -135,
          "torso": -51,
          "upperArm": -27,
          "forearm": -31,
          "thigh": 90,
          "calf": 180
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            95,
            85
          ],
          "neck": [
            100,
            90
          ],
          "shoulder": [
            105,
            95
          ],
          "elbow": [
            115,
            110
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            80,
            125
          ],
          "knee": [
            70,
            148
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": -135,
          "torso": -60,
          "upperArm": 56,
          "forearm": -63,
          "thigh": 113,
          "calf": 180
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            75,
            95
          ],
          "neck": [
            80,
            100
          ],
          "shoulder": [
            85,
            105
          ],
          "elbow": [
            105,
            95
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            60,
            125
          ],
          "knee": [
            60,
            148
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": -135,
          "torso": -51,
          "upperArm": -27,
          "forearm": -31,
          "thigh": 90,
          "calf": 180
        }
      }
    ]
  },
  "close_grip_table_row": {
    "key": "close_grip_table_row",
    "exerciseId": "close_grip_table_row",
    "name": "Close-Grip Inverted Table Row",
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
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps & Brachialis",
      "cx": 80,
      "cy": 115,
      "rx": 13,
      "ry": 8
    },
    "cues": [
      "Hands 6 inches apart on table edge",
      "Supinated grip with rigid horizontal plank",
      "Pull chest smoothly to tabletop underside"
    ],
    "startPose": {
      "head": [
        50,
        142
      ],
      "neck": [
        60,
        142
      ],
      "shoulder": [
        70,
        142
      ],
      "elbow": [
        95,
        110
      ],
      "wrist": [
        120,
        80
      ],
      "hip": [
        110,
        142
      ],
      "knee": [
        150,
        145
      ],
      "ankle": [
        180,
        148
      ]
    },
    "endPose": {
      "head": [
        50,
        142
      ],
      "neck": [
        60,
        142
      ],
      "shoulder": [
        70,
        142
      ],
      "elbow": [
        95,
        110
      ],
      "wrist": [
        120,
        80
      ],
      "hip": [
        110,
        142
      ],
      "knee": [
        150,
        145
      ],
      "ankle": [
        180,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": 180,
        "torso": 180,
        "upperArm": -52,
        "forearm": -50,
        "thigh": 4,
        "calf": 6
      },
      "inflection": {
        "head": 180,
        "torso": -167,
        "upperArm": 146,
        "forearm": -35,
        "thigh": 20,
        "calf": 39
      },
      "end": {
        "head": 180,
        "torso": 180,
        "upperArm": -52,
        "forearm": -50,
        "thigh": 4,
        "calf": 6
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            50,
            142
          ],
          "neck": [
            60,
            142
          ],
          "shoulder": [
            70,
            142
          ],
          "elbow": [
            95,
            110
          ],
          "wrist": [
            120,
            80
          ],
          "hip": [
            110,
            142
          ],
          "knee": [
            150,
            145
          ],
          "ankle": [
            180,
            148
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 180,
          "upperArm": -52,
          "forearm": -50,
          "thigh": 4,
          "calf": 6
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            65,
            105
          ],
          "neck": [
            75,
            105
          ],
          "shoulder": [
            85,
            105
          ],
          "elbow": [
            70,
            115
          ],
          "wrist": [
            120,
            80
          ],
          "hip": [
            120,
            115
          ],
          "knee": [
            155,
            128
          ],
          "ankle": [
            180,
            148
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": -167,
          "upperArm": 146,
          "forearm": -35,
          "thigh": 20,
          "calf": 39
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            50,
            142
          ],
          "neck": [
            60,
            142
          ],
          "shoulder": [
            70,
            142
          ],
          "elbow": [
            95,
            110
          ],
          "wrist": [
            120,
            80
          ],
          "hip": [
            110,
            142
          ],
          "knee": [
            150,
            145
          ],
          "ankle": [
            180,
            148
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 180,
          "upperArm": -52,
          "forearm": -50,
          "thigh": 4,
          "calf": 6
        }
      }
    ]
  },
  "backpack_biceps_curl": {
    "key": "backpack_biceps_curl",
    "exerciseId": "backpack_biceps_curl",
    "name": "Loaded Backpack Biceps Curl",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "floor",
    "props": [
      "floor",
      "backpack"
    ],
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps Brachii",
      "cx": 130,
      "cy": 95,
      "rx": 13,
      "ry": 9
    },
    "cues": [
      "Grip backpack handle with elbows pinned to ribs",
      "Curl upward through full range",
      "2-second controlled descent"
    ],
    "startPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        60
      ],
      "elbow": [
        130,
        95
      ],
      "wrist": [
        130,
        125
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "endPose": {
      "head": [
        130,
        35
      ],
      "neck": [
        130,
        48
      ],
      "shoulder": [
        130,
        60
      ],
      "elbow": [
        130,
        95
      ],
      "wrist": [
        130,
        125
      ],
      "hip": [
        130,
        95
      ],
      "knee": [
        130,
        120
      ],
      "ankle": [
        130,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": -90,
        "thigh": 90,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": 90,
        "forearm": 90,
        "thigh": 90,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            95
          ],
          "wrist": [
            130,
            125
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            95
          ],
          "wrist": [
            130,
            68
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": -90,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            130,
            35
          ],
          "neck": [
            130,
            48
          ],
          "shoulder": [
            130,
            60
          ],
          "elbow": [
            130,
            95
          ],
          "wrist": [
            130,
            125
          ],
          "hip": [
            130,
            95
          ],
          "knee": [
            130,
            120
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 90,
          "forearm": 90,
          "thigh": 90,
          "calf": 90
        }
      }
    ]
  },
  "slow_eccentric_table_curl": {
    "key": "slow_eccentric_table_curl",
    "exerciseId": "slow_eccentric_table_curl",
    "name": "5-Second Slow Eccentric Inverted Curl",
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
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Eccentric Muscle Tension",
      "cx": 105,
      "cy": 95,
      "rx": 13,
      "ry": 9
    },
    "cues": [
      "Start at top peak contraction under table",
      "Lower body over 5 strict seconds",
      "Fight gravity down to full lockout"
    ],
    "startPose": {
      "head": [
        95,
        85
      ],
      "neck": [
        100,
        90
      ],
      "shoulder": [
        105,
        95
      ],
      "elbow": [
        115,
        110
      ],
      "wrist": [
        130,
        80
      ],
      "hip": [
        75,
        115
      ],
      "knee": [
        65,
        148
      ],
      "ankle": [
        40,
        148
      ]
    },
    "endPose": {
      "head": [
        75,
        95
      ],
      "neck": [
        80,
        100
      ],
      "shoulder": [
        85,
        105
      ],
      "elbow": [
        105,
        95
      ],
      "wrist": [
        130,
        80
      ],
      "hip": [
        60,
        125
      ],
      "knee": [
        60,
        148
      ],
      "ankle": [
        40,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -135,
        "torso": -45,
        "upperArm": 56,
        "forearm": -63,
        "thigh": 107,
        "calf": 180
      },
      "inflection": {
        "head": -135,
        "torso": -51,
        "upperArm": 8,
        "forearm": -48,
        "thigh": 100,
        "calf": 180
      },
      "end": {
        "head": -135,
        "torso": -51,
        "upperArm": -27,
        "forearm": -31,
        "thigh": 90,
        "calf": 180
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            95,
            85
          ],
          "neck": [
            100,
            90
          ],
          "shoulder": [
            105,
            95
          ],
          "elbow": [
            115,
            110
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            75,
            115
          ],
          "knee": [
            65,
            148
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": -135,
          "torso": -45,
          "upperArm": 56,
          "forearm": -63,
          "thigh": 107,
          "calf": 180
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            85,
            90
          ],
          "neck": [
            90,
            95
          ],
          "shoulder": [
            95,
            100
          ],
          "elbow": [
            110,
            102
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            70,
            120
          ],
          "knee": [
            65,
            148
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": -135,
          "torso": -51,
          "upperArm": 8,
          "forearm": -48,
          "thigh": 100,
          "calf": 180
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            75,
            95
          ],
          "neck": [
            80,
            100
          ],
          "shoulder": [
            85,
            105
          ],
          "elbow": [
            105,
            95
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            60,
            125
          ],
          "knee": [
            60,
            148
          ],
          "ankle": [
            40,
            148
          ]
        },
        "jointAngles": {
          "head": -135,
          "torso": -51,
          "upperArm": -27,
          "forearm": -31,
          "thigh": 90,
          "calf": 180
        }
      }
    ]
  },
  "towel_door_hammer_row": {
    "key": "towel_door_hammer_row",
    "exerciseId": "towel_door_hammer_row",
    "name": "Towel-in-Door Neutral Grip Arm Curl",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "door",
    "props": [
      "floor",
      "towel",
      "door"
    ],
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Brachialis & Forearm Flexors",
      "cx": 95,
      "cy": 85,
      "rx": 13,
      "ry": 8
    },
    "cues": [
      "Lean back holding secure towel ends",
      "Pull chest directly to door using arm flexion",
      "Sustain hammer grip throughout set"
    ],
    "startPose": {
      "head": [
        60,
        70
      ],
      "neck": [
        68,
        75
      ],
      "shoulder": [
        75,
        80
      ],
      "elbow": [
        100,
        80
      ],
      "wrist": [
        130,
        80
      ],
      "hip": [
        80,
        115
      ],
      "knee": [
        95,
        130
      ],
      "ankle": [
        110,
        148
      ]
    },
    "endPose": {
      "head": [
        60,
        70
      ],
      "neck": [
        68,
        75
      ],
      "shoulder": [
        75,
        80
      ],
      "elbow": [
        100,
        80
      ],
      "wrist": [
        130,
        80
      ],
      "hip": [
        80,
        115
      ],
      "knee": [
        95,
        130
      ],
      "ankle": [
        110,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -148,
        "torso": -107,
        "upperArm": 0,
        "forearm": 0,
        "thigh": 45,
        "calf": 50
      },
      "inflection": {
        "head": -135,
        "torso": -97,
        "upperArm": 135,
        "forearm": -21,
        "thigh": 90,
        "calf": 74
      },
      "end": {
        "head": -148,
        "torso": -107,
        "upperArm": 0,
        "forearm": 0,
        "thigh": 45,
        "calf": 50
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            60,
            70
          ],
          "neck": [
            68,
            75
          ],
          "shoulder": [
            75,
            80
          ],
          "elbow": [
            100,
            80
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            80,
            115
          ],
          "knee": [
            95,
            130
          ],
          "ankle": [
            110,
            148
          ]
        },
        "jointAngles": {
          "head": -148,
          "torso": -107,
          "upperArm": 0,
          "forearm": 0,
          "thigh": 45,
          "calf": 50
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            95,
            70
          ],
          "neck": [
            100,
            75
          ],
          "shoulder": [
            105,
            80
          ],
          "elbow": [
            90,
            95
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            105,
            115
          ],
          "knee": [
            105,
            130
          ],
          "ankle": [
            110,
            148
          ]
        },
        "jointAngles": {
          "head": -135,
          "torso": -97,
          "upperArm": 135,
          "forearm": -21,
          "thigh": 90,
          "calf": 74
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            60,
            70
          ],
          "neck": [
            68,
            75
          ],
          "shoulder": [
            75,
            80
          ],
          "elbow": [
            100,
            80
          ],
          "wrist": [
            130,
            80
          ],
          "hip": [
            80,
            115
          ],
          "knee": [
            95,
            130
          ],
          "ankle": [
            110,
            148
          ]
        },
        "jointAngles": {
          "head": -148,
          "torso": -107,
          "upperArm": 0,
          "forearm": 0,
          "thigh": 45,
          "calf": 50
        }
      }
    ]
  },
  "supinated_inverted_row_elevated": {
    "key": "supinated_inverted_row_elevated",
    "exerciseId": "supinated_inverted_row_elevated",
    "name": "Feet-Elevated Underhand Table Row",
    "version": "2.0",
    "view": "side",
    "mode": "repeat",
    "tempo": "2-1-2-0",
    "isIsometric": false,
    "environment": "table",
    "props": [
      "floor",
      "table",
      "bench"
    ],
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Peak Biceps Pulling Force",
      "cx": 75,
      "cy": 95,
      "rx": 14,
      "ry": 9
    },
    "cues": [
      "Heels elevated on chair, underhand grip on table",
      "Body horizontal from heels to crown",
      "Pull sternum to table underside"
    ],
    "startPose": {
      "head": [
        40,
        115
      ],
      "neck": [
        50,
        115
      ],
      "shoulder": [
        60,
        115
      ],
      "elbow": [
        80,
        95
      ],
      "wrist": [
        100,
        80
      ],
      "hip": [
        110,
        115
      ],
      "knee": [
        150,
        115
      ],
      "ankle": [
        190,
        115
      ]
    },
    "endPose": {
      "head": [
        40,
        115
      ],
      "neck": [
        50,
        115
      ],
      "shoulder": [
        60,
        115
      ],
      "elbow": [
        80,
        95
      ],
      "wrist": [
        100,
        80
      ],
      "hip": [
        110,
        115
      ],
      "knee": [
        150,
        115
      ],
      "ankle": [
        190,
        115
      ]
    },
    "jointAngles": {
      "start": {
        "head": 180,
        "torso": 180,
        "upperArm": -45,
        "forearm": -37,
        "thigh": 0,
        "calf": 0
      },
      "inflection": {
        "head": 180,
        "torso": 180,
        "upperArm": 135,
        "forearm": -30,
        "thigh": 21,
        "calf": 14
      },
      "end": {
        "head": 180,
        "torso": 180,
        "upperArm": -45,
        "forearm": -37,
        "thigh": 0,
        "calf": 0
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            40,
            115
          ],
          "neck": [
            50,
            115
          ],
          "shoulder": [
            60,
            115
          ],
          "elbow": [
            80,
            95
          ],
          "wrist": [
            100,
            80
          ],
          "hip": [
            110,
            115
          ],
          "knee": [
            150,
            115
          ],
          "ankle": [
            190,
            115
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 180,
          "upperArm": -45,
          "forearm": -37,
          "thigh": 0,
          "calf": 0
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            55,
            90
          ],
          "neck": [
            65,
            90
          ],
          "shoulder": [
            75,
            90
          ],
          "elbow": [
            65,
            100
          ],
          "wrist": [
            100,
            80
          ],
          "hip": [
            110,
            90
          ],
          "knee": [
            150,
            105
          ],
          "ankle": [
            190,
            115
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 180,
          "upperArm": 135,
          "forearm": -30,
          "thigh": 21,
          "calf": 14
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            40,
            115
          ],
          "neck": [
            50,
            115
          ],
          "shoulder": [
            60,
            115
          ],
          "elbow": [
            80,
            95
          ],
          "wrist": [
            100,
            80
          ],
          "hip": [
            110,
            115
          ],
          "knee": [
            150,
            115
          ],
          "ankle": [
            190,
            115
          ]
        },
        "jointAngles": {
          "head": 180,
          "torso": 180,
          "upperArm": -45,
          "forearm": -37,
          "thigh": 0,
          "calf": 0
        }
      }
    ]
  },
  "chinup_negatives": {
    "key": "chinup_negatives",
    "exerciseId": "chinup_negatives",
    "name": "Eccentric Chin-Up Negatives",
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
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps Eccentric Hypertrophy",
      "cx": 130,
      "cy": 50,
      "rx": 14,
      "ry": 10
    },
    "cues": [
      "Jump or step to chin over bar with supinated grip",
      "Lower body over 6-8 strict seconds",
      "Reach dead hang before releasing feet"
    ],
    "startPose": {
      "head": [
        130,
        25
      ],
      "neck": [
        130,
        35
      ],
      "shoulder": [
        130,
        45
      ],
      "elbow": [
        115,
        55
      ],
      "wrist": [
        130,
        35
      ],
      "hip": [
        130,
        80
      ],
      "knee": [
        130,
        110
      ],
      "ankle": [
        130,
        140
      ]
    },
    "endPose": {
      "head": [
        130,
        60
      ],
      "neck": [
        130,
        70
      ],
      "shoulder": [
        130,
        75
      ],
      "elbow": [
        130,
        55
      ],
      "wrist": [
        130,
        35
      ],
      "hip": [
        130,
        110
      ],
      "knee": [
        130,
        135
      ],
      "ankle": [
        130,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": 146,
        "forearm": -53,
        "thigh": 90,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": -124,
        "forearm": -56,
        "thigh": 90,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": -90,
        "forearm": -90,
        "thigh": 90,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            130,
            25
          ],
          "neck": [
            130,
            35
          ],
          "shoulder": [
            130,
            45
          ],
          "elbow": [
            115,
            55
          ],
          "wrist": [
            130,
            35
          ],
          "hip": [
            130,
            80
          ],
          "knee": [
            130,
            110
          ],
          "ankle": [
            130,
            140
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 146,
          "forearm": -53,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            130,
            45
          ],
          "neck": [
            130,
            55
          ],
          "shoulder": [
            130,
            65
          ],
          "elbow": [
            120,
            50
          ],
          "wrist": [
            130,
            35
          ],
          "hip": [
            130,
            100
          ],
          "knee": [
            130,
            125
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": -124,
          "forearm": -56,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            130,
            60
          ],
          "neck": [
            130,
            70
          ],
          "shoulder": [
            130,
            75
          ],
          "elbow": [
            130,
            55
          ],
          "wrist": [
            130,
            35
          ],
          "hip": [
            130,
            110
          ],
          "knee": [
            130,
            135
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": -90,
          "forearm": -90,
          "thigh": 90,
          "calf": 90
        }
      }
    ]
  },
  "chin_up_strict": {
    "key": "chin_up_strict",
    "exerciseId": "chin_up_strict",
    "name": "Strict Bodyweight Supinated Chin-Up",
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
    "primaryMuscle": "biceps",
    "muscleRegion": {
      "label": "Biceps & Latissimus Dorsi",
      "cx": 130,
      "cy": 45,
      "rx": 15,
      "ry": 10
    },
    "cues": [
      "Dead hang with supinated grip (palms facing you)",
      "Pull smoothly without kipping until chin clears bar",
      "Pause fraction of second before lowering"
    ],
    "startPose": {
      "head": [
        130,
        60
      ],
      "neck": [
        130,
        70
      ],
      "shoulder": [
        130,
        75
      ],
      "elbow": [
        130,
        55
      ],
      "wrist": [
        130,
        35
      ],
      "hip": [
        130,
        110
      ],
      "knee": [
        130,
        135
      ],
      "ankle": [
        130,
        148
      ]
    },
    "endPose": {
      "head": [
        130,
        60
      ],
      "neck": [
        130,
        70
      ],
      "shoulder": [
        130,
        75
      ],
      "elbow": [
        130,
        55
      ],
      "wrist": [
        130,
        35
      ],
      "hip": [
        130,
        110
      ],
      "knee": [
        130,
        135
      ],
      "ankle": [
        130,
        148
      ]
    },
    "jointAngles": {
      "start": {
        "head": -90,
        "torso": -90,
        "upperArm": -90,
        "forearm": -90,
        "thigh": 90,
        "calf": 90
      },
      "inflection": {
        "head": -90,
        "torso": -90,
        "upperArm": 146,
        "forearm": -53,
        "thigh": 90,
        "calf": 90
      },
      "end": {
        "head": -90,
        "torso": -90,
        "upperArm": -90,
        "forearm": -90,
        "thigh": 90,
        "calf": 90
      }
    },
    "keyframes": [
      {
        "t": 0,
        "label": "Start",
        "pose": {
          "head": [
            130,
            60
          ],
          "neck": [
            130,
            70
          ],
          "shoulder": [
            130,
            75
          ],
          "elbow": [
            130,
            55
          ],
          "wrist": [
            130,
            35
          ],
          "hip": [
            130,
            110
          ],
          "knee": [
            130,
            135
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": -90,
          "forearm": -90,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 0.5,
        "label": "Inflection",
        "pose": {
          "head": [
            130,
            25
          ],
          "neck": [
            130,
            35
          ],
          "shoulder": [
            130,
            45
          ],
          "elbow": [
            115,
            55
          ],
          "wrist": [
            130,
            35
          ],
          "hip": [
            130,
            80
          ],
          "knee": [
            130,
            110
          ],
          "ankle": [
            130,
            140
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": 146,
          "forearm": -53,
          "thigh": 90,
          "calf": 90
        }
      },
      {
        "t": 1,
        "label": "End",
        "pose": {
          "head": [
            130,
            60
          ],
          "neck": [
            130,
            70
          ],
          "shoulder": [
            130,
            75
          ],
          "elbow": [
            130,
            55
          ],
          "wrist": [
            130,
            35
          ],
          "hip": [
            130,
            110
          ],
          "knee": [
            130,
            135
          ],
          "ankle": [
            130,
            148
          ]
        },
        "jointAngles": {
          "head": -90,
          "torso": -90,
          "upperArm": -90,
          "forearm": -90,
          "thigh": 90,
          "calf": 90
        }
      }
    ]
  }
};
