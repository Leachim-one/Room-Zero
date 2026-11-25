# Biomechanical Reference Notes — 20 Target Body Forge Exercises

All 20 exercises below were researched prior to kinematics fixes using multiple reputable fitness, physiotherapy, and biomechanics sources returned via web search in this project. Each entry records the sources consulted, key biomechanical form cues, target joint angle bands enforced by `tools/exercise-studio/acceptanceProfiles.js`, and the primary defect(s) resolved.

---

## 1. `supinated_inverted_row_elevated` — Feet-Elevated Underhand Table Row
- **Duration / Tempo**: `3.6s` (`1-1-1.6-0`)
- **Sources**:
  - [liftmanual.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFQROuh3-e_YUoJUGn2eS60HWdXbKHANbQpVMCkiUgrlrB1_bfXgwgOtjXnAukVN8T57NZSLmVKb8Q6GwUtFLtAWXaaaMahqbMgWVlNGv-rRfgOoLVeP9A9_BndeAR3HLtLAqFK5WFnZYU=)
  - [fitwill.app](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE-eQw6Yfdj7t4JUMhVbmq9VpeQJ32rsVnobxICt_dAQxKWGlA5uUpnuGqoIwCXLZIdepDjZUnyarNetDOD3Uitz5mUcLQSMvldqVp9PRCNw-ffQRKLehtAwiFEq1647kUD6sBNvNTB4btzUlx_h5vE6sO8Hg==)
  - [lifttrackapp.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF31eqn5fqe2D_Fo4Dnn2aAVban_dn235xYGwCIkM8f4xoCDLWHaCOXIceQ9skc43saoIJcSEOq1fnZgMpTgvt3gbaCDW1zF5xZVhymAY-YlL9xgqxzm712mL1Gj0flp6TqvnNGO7_X12O4KQZay3GfTZFZ4g==)
- **Key Cues**:
  - Closed-chain horizontal pull with palms supinated (facing toward face), wrists pinned beneath bar (`handGrip: 'supinated'`).
  - Heels elevated to bar/bench plane so torso starts near horizontal; maintain rigid plank line from ankles through hips to shoulders (anti-sag).
  - Pull chest smoothly toward the bar with elbows tracking close to the ribcage (`35..95°` flexion at peak) and scapulae retracted/depressed.
- **Target Angle Bands**: `start` (`elbowR: 165..180°`, `kneeR: 165..180°`, `hipR: 155..180°`); `peak` (`elbowR: 35..95°`, `kneeR: 165..180°`, `hipR: 155..180°`).
- **Fault Fixed**: Eliminated knee flexion (`162.9° -> >=165°`) and aligned underhand grip & circular arc motion around pinned feet and hands.

---

## 2. `chinup_negatives` — Eccentric Chin-Up Negatives
- **Duration / Tempo**: `7.5s` (`0-1-5.5-1`)
- **Sources**:
  - [physio-pedia.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHP3kOYdKrsHcqMOIlSJNoUqzC8KHUst0N_aLwpfzAUUByQ4UgOH3UKAqfA1_aI1_NQONF9pqzpX9pPQegPG_s97KByD5W2hPUbBVq3OBN9LiRSoRbBmRqDzV9fc2jxX3lk4-Y=)
  - [healthline.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFk1Jl3sjTIApGfaVvrM2Rj_KWPimdA-oCzWoIrRjLOialcDCxRg70QiwBTk6HZmoRuzrKKKDp7J_yzD9Efw4ERwSS_T_wMJ2aA2-pEJ5Q7CLnlpX_-bglRbNzHFKIP8uJbE-ElqEB4YJM=)
  - [masterclass.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE07f6pR-2ryQukSSBsT2eaNrKHXudh6pYsN6wtKPBu7HT-Hqw9A0xHOxA9fJ9haJxR-3NU3F8WuDIiozfqMdHiQfv84_K-t1pOdzxvgZbOrqLoKgEOF3m-JD8OUku5oOwAyqqSM1_8IVBDhx4=)
- **Key Cues**:
  - Supinated underhand shoulder-width grip; start braced at top (`chin cleared above bar`, elbows flexed `30..85°`).
  - Hold isometric top contraction (`~1s`), then execute a slow, controlled eccentric descent (`~5.5s`) to full dead-hang lockout without swinging.
  - Keep ankles plantarflexed/slightly aligned and core braced in a rigid hollow hang.
- **Target Angle Bands**: `start` (`elbowR: 30..85°`, `kneeR: 155..180°`); `peak` (`elbowR: 30..80°`); `end` (`elbowR: 30..180°`).
- **Fault Fixed**: Fixed `VEL_SEAM(1.069)` velocity discontinuity at `t=0/1` via flat quintic easing endpoints and enforced straight-knee hollow cylinder alignment.

---

## 3. `chin_up_strict` — Strict Bodyweight Supinated Pull-Up
- **Duration / Tempo**: `4.5s` (`1.5-1-2-0`)
- **Sources**:
  - [physio-pedia.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHxHDkrzjJPkYsKNZ2MzEgoNELaw4JV6Bbk8dHove83qHzs1o1P5q9vlOoYReOCjEnYsPwinPppYnVw8oXoshiHUM8b7AjBaEXCrbuuR6YreMlGzSztiSXhBWqF3kUqg0KShyo=)
  - [repfitness.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEEdQblP9LIDhW6iId-rPsg_9Gvx4akKqemKktZ9qcN_wtRtpidKm_GB_nbMrmrimoLl7zgVaUsz2bze_Nh0hl0PYMXl1pR2mZhQXiyBQflI2TpFgnKoxytxNi-f28_Tafu_8rMyoTmvAi2SLvURA==)
  - [acefitness.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF8a20RLCrDGVqqV85z0Glvn8L9OtPyweS9BQAjR_ytQgK6cS0tCuQaGteqY8y8kk9C0HM1chdf4WeHo8AttZt5C9BB4oHSzU-Q7Mal3nfoGUqVXB6e6OibDq6BcVAmZ3m8kKGi9926G9bh3TW1aCIAh034-wxHIklXI9Ab-aivR3GcdGPeGOkWxsz69O0Lyefh03gvJ451rTEA5pWEezu5Qw==)
- **Key Cues**:
  - Start in full dead hang with elbows locked (`165..180°`), palms supinated shoulder-width apart, glutes and abs braced to eliminate kipping.
  - Initiate with scapular depression, pulling vertically until chest/chin clears bar (`30..75°` elbow angle), pause (`1s`), then lower under control (`2s`).
- **Target Angle Bands**: `start` (`elbowR: 165..180°`); `peak` (`elbowR: 30..75°`).
- **Fault Fixed**: Enforced full-ROM dead-hang extension at bottom and symmetric vertical bar path without swing or bar slip.

---

## 4. `lying_leg_raise` — Lying Leg Raise with Hip Lift
- **Duration / Tempo**: `4.0s` (`1.5-0.5-2-0`)
- **Sources**:
  - [liftmanual.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHKM97bL4HYab7m4tY2S5m6QL6hB9ltFHFgv4whrFQLM4tImyxDRmi9zlbcY3Ka5O29jrfvTzyPMTZ8V3lTH7micOp-H4KyL2OXgXWfCPq5WBYUsAXz7HGMAXNMuKGwmadK)
  - [julielohre.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGOYrBhRmPP3ZEz6znENJd9s6dznPzI-Pi-7kjr9FdmAg5M2hTgjV5JKtcm3ED_mN_uYJF0lp0IbqeJwC7aDsQaBtYB0Z58QGhYO-48ayhHdhNKsmg5B901JhqciNM=)
  - [repcountapp.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEt-Cr6-IYeV6enzd4bkDCz1M6janOsODGaa-MQ08jVD2qOHJFAOkYaNQhdoMulXEDAXH8BaRGcn3b5ay0v5C1KqqCZXxkavEb3oUPwdzt4Tbq0XZy75TsZXEiANWjyoVOqLvFG2kEvHhuh0A==)
- **Key Cues**:
  - Supine with hands flat on floor beside hips for stabilization (`pinnedContacts: ['handR', 'handL']`).
  - Phase 1 raises straight legs (`kneeR: 160..180°`) via hip flexion (`~170° -> 90°`); Phase 2 contracts lower rectus abdominis into posterior pelvic tilt (reverse-crunch hip lift off floor).
- **Target Angle Bands**: `start` (`hipR: 150..180°`, `kneeR: 165..180°`); `peak` (`hipR: 65..110°`, `kneeR: 160..180°`).
- **Fault Fixed**: Resolved `-0.1136m` heel floor penetration at start and straightened knees from `163.3°` to `>=165°`.

---

## 5. `hollow_body_hold` — Gymnastic Hollow Body Hold
- **Duration / Tempo**: `6.0s` (`ISOMETRIC`)
- **Sources**:
  - [julielohre.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFngB3IUT7FHxvzsqFQzBba1on9xmGJfNedp2hWMed272KKkb7wrQexhJQF4-O51P9atOQ71HwIa2TpdSfpEJDb9BRCDY8_hTsKdON1tkUtY2_lMOHrFIcLetp3vVYT)
  - [calixpert.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFAwJq8FMKNx2Kt197p6c7ADs2UdIhYkCQhEdI49-LM-XuNsVf1M4UaHA0MxfP92ScvSFzH5UajtprnXSmMW8ax2SWz5GfCIy_6dxTKHuhYGvEwRgdIPCmVTrNt8jRleJ9mfkeJ75zPl_jL)
  - [antranik.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHqGk2csZDppfGj9OvxgftDkNIYrgF1gNWbiRL3lRlODOz_NYxCUmBMV6lFnVKccydxgWVJCHFD0obPHvbja8hRKim5xJFea-p_ehvWCeervA78QgkFvbRK_1ZTrNzI5V2LxEDBTRObviT1Qw==)
- **Key Cues**:
  - Supine posterior pelvic tilt pressing lumbar spine flush into floor (`no lower-back arch gap`).
  - Arms extended overhead with locked elbows (`165..180°`, shoulder flexion `145..180°`); legs extended together (`kneeR: 165..180°`) hovering low off floor in banana/dish curve.
- **Target Angle Bands**: `peak` (`shoulderR: 145..180°`, `elbowR: 165..180°`, `kneeR: 165..180°`, `hipR: 140..175°`).
- **Fault Fixed**: Fixed inverted/prone orientation from earlier pass, removed `-0.1201m` floor clip, and locked arms overhead (`elbow 125.2° -> >=165°`).

---

## 6. `dragon_flag_negatives` — Dragon Flag Negatives
- **Duration / Tempo**: `7.0s` (`1.5-0.5-4.5-0.5`)
- **Sources**:
  - [liftmanual.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHbh0sZ0VvXibt1Jr5vXmFGiqu74FfNQhqBM2358v5-CTNHfxqUYCfwJmxYLeIW9vqKs0vEZ0fZ-1qU0fno7U5QOqadxI_ii-2iL7UikWP6NOJFTSir03uz-QVz3Y7wQ7dy6w==)
  - [calisthenics.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH98dUpq5qw5vYvHimvs0rWRtdO5nWkbq-pWcncblqSE1wHCN85j-6xEnruzbLY2kagaYAjFS5uVGDrIcxnujYUuNCvn3x9ZIyDUlSavnYRNMizv2hgqBlfELrXQeIWucgFRID-dvXzt-dfC4Iy)
  - [caliverse.app](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFOp4sO8PJBEBSpVTCkoqlc-A2z7lNQ9Dpah-p0YoCdU00GGZjCPmpoSsUeBCVZaRnpUbZwbuAqvFJm6zRtAAfDm4YrxZ0mf_r1_RDAzw4xGuuiOE72QJdq7mDQe510HWVWS4bl06YP06c0BdjUmk79zzb_EMH-HiI-U7-lm3g=)
- **Key Cues**:
  - Hands anchor firmly behind head to bench pad edges (`pinnedContacts: ['handR', 'handL']`); upper back/shoulders stay pinned on bench (`benchTopY = 0.44m`).
  - Entire lever from shoulders to toes maintains a rigid straight plank (`hipR: 155..180°`, `kneeR: 165..180°`) without hip piking as legs lower slowly under `~4.5s` eccentric control.
- **Target Angle Bands**: `start` (`kneeR: 165..180°`); `peak` & `mid-eccentric` (`hipR: 155..180°`, `kneeR: 165..180°`).
- **Fault Fixed**: Eliminated `VEL_SEAM(0.898)` jump, bench intersections (`VAL(29) -> 0`), and knee/hip bend (`162.3° -> >=165°`).

---

## 7. `glute_march` — Alternating Glute Bridge March
- **Duration / Tempo**: `4.4s` (`ALTERNATING`)
- **Sources**:
  - [complete-pilates.co.uk](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGZLxiGCuFxYPqgDqei-vmCp-NzQjfTGodrI4iQN-FRV2dnykRuLb4w6jrI6kFilhMDkE8G_oTg2hFEUdWBjmoo_5DatryY-o4tw2Bub_NxKfcr2tYEDlg_4l7US8aWsNjyafKiMw==)
  - [liftmanual.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHT3qi8f0nSDShq0xgG2G-oHk164Hatv5h7DCbh4JnabIvdCfe5OnyY23XVE-vCFkC7PdQI2msPoyGAP4-19sxfoOdFqkDIqUfYifjjdkOKfvxz4pkycaEVyaJJLVTCdNM=)
  - [bretcontreras.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEIbBesm_tLiWl-vWMpA_Xn6DVkNP7M45K-QnqImUiwFtv2MoO0F4SnTuqhkHUv-t6OLRLOF1SBoWcMrq50xzuLhFnqsDyu2S1XfYiOtK2AQpbc4UXoYJB-_W_UcNHvlbE=)
- **Key Cues**:
  - Supine bridge with shoulders flat on floor, knees flexed `~90°`, shins near vertical, hands flat at sides (`pinnedContacts: ['handR', 'handL']`).
  - Maintain full bridge hip extension (`155..180°`) and level pelvis (`zero drop/twist`) on the stance leg while alternating lifting each bent knee (`hip 75..115°`, `knee 75..110°`).
- **Target Angle Bands**: `start` (`hipR/L: 160..180°`, `kneeR/L: 80..110°`); `mid-concentric` (R march: `hipR: 75..115°`, `kneeR: 75..110°`, `hipL: 155..180°`); `mid-eccentric` (L march: mirrored).
- **Fault Fixed**: Fixed wrong supine `lean` sign causing `-0.0759m` floor clip and missing bridge extension (`hipR=122.7° -> >=160°`).

---

## 8. `side_lying_leg_raise` — Side-Lying Leg Raise, Toe Down
- **Duration / Tempo**: `3.2s` (`1-0.5-1.7-0`)
- **Sources**:
  - [nih.gov](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHS0-iXGSySvh7exDrrDFSdzYbNvHnhVHs5JkJqPC9JB7osaZCG2bEc48qR5MUxjH5KGuwbR4gm30KplhtHENKe3D_59gAchIm4WqzBZ2CEtykKEw4aIxOFUhbZ3caRKNVpO7p9ja4F)
  - [outsideonline.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGcbYF17ggvwz4yDw81DL5rpPHHMZ12mHtnWrUpQ0YDrmBLkZ6Zjfs81oG4ho92591lAy2t3QqhZ369qixORJDJCrKkfrSPIrrs2pys9ijYAfhXSaGrCzFGQwxq1uhlajlYVXFAg5pwpaM3SW6TqE1QsLU-skwpk3VPT-oSbSjy9qbVsFioR-MRU2uI-cbwffyV0LQ4yJr724iFaYj3smz2agtR3UmRTgKP_fCk5JgUMaUipQvcMnmk)
  - [healthline.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGrAQS_fpKNNOi8HXye0mH59Rw7w7E6pNxrBDYdtsSi-JOWe4WsRrB2sDS-K_zgaNlPPPVYVpU2nYjDTCaHoPl0eQssELhFESf5gHEABu8-xdrDTCWolW6nGAOL34oSVggwzSHSCmk0)
- **Key Cues**:
  - Side-lying lateral plank alignment (`pelvisRoll ~ -PI/2`) resting on bottom hip/rib with bottom hand supporting head and top hand stabilizing floor (`hip` neutral, no rolling backward).
  - Top leg remains straight (`knee: 165..180°`) and abducts upward cleanly in the frontal plane with internal hip rotation (toes angled slightly downward to emphasize posterior/middle gluteus medius over TFL).
- **Target Angle Bands**: `start` (`kneeR/L: 165..180°`); `peak` (`kneeR/L: 165..180°`).
- **Fault Fixed**: Eliminated `-0.0972m` side-lying floor penetration and `VAL(25)` contact/ik issues; enforced straight legs (`163.9° -> >=165°`).

---

## 9. `step_ups_explosive` — Explosive Single-Leg Step-Up Drive
- **Duration / Tempo**: `3.6s` (`1-0.4-1.8-0.4`)
- **Sources**:
  - [rb100.fitness](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGY6OlwkUAu6g50LWwf7-UOtDlVE2dj_A_iPjD6kU5MkZWJ0vtgM5HH2_2-ou8aL91JhVOOD90St3TDUihJGKfWoHlC_QeDHn_PJyLWypWrwYknjPsc1Geu1PlKbjw0FwgLcMsDPHahqfCx6Pt-ArWeftY=)
  - [runna.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGE6hyqhkYk5uCJkgIv4bLfJ_9IXYPGIgdwBhoBpNGdt7QLAdNi_cwxSSloU4NeJlUBUcOxsupA-3r7VJIm5i_lPIAS5zWbOHKDE3q4i5ikMXbL_gaPT6Gp7iQy3JNKjgPg1qYOVTJnH6hItBg2PnM8USAq-iQzSCnLHHUH744pnrT1HaRNvntTJ6iQ)
  - [riseabovestrength.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF08S67o0bglCJKz4mErVJm_VtaxFwhDDHGv1hYQ8J-Rsn5BaLNYXMK5PqkPU98IxaZVZyi4bkEhp3uShs-Kt12AsKjZ3CnRgtMI8bFgJoyF0OHUoWfESfzJTtvITpd38ySKBQSimi4GSBddxnRC19UqMEmE_0uYE1koo6Gz9Y=)
- **Key Cues**:
  - Left stance foot planted squarely atop plyo box (`topY = 0.45m`, thigh near parallel `kneeL: 75..115°` at start); right trail foot planted on floor behind box (`kneeR: 160..180°`).
  - Drive vertically through left stance heel into full triple extension (`kneeL: 160..180°` at peak) while driving opposite right knee explosively upward (`hipR: 70..115°`, `kneeR: 75..115°`) with contralateral arm swing.
- **Target Angle Bands**: `start` (`kneeL: 75..115°`, `kneeR: 160..180°`); `peak` (`kneeL: 160..180°`, `hipR: 70..115°`, `kneeR: 75..115°`).
- **Fault Fixed**: Added real `box` prop recognition in `validators.js` and corrected box contact, floor clearance (`-0.0472m -> 0`), and split-stance start angles.

---

## 10. `doorframe_row` — Doorframe Calisthenic Row
- **Duration / Tempo**: `3.4s` (`1.2-0.5-1.7-0`)
- **Sources**:
  - [calisthenics.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFfeULCDS-wgp4e_lLYPcIlmPwiTxjC6up2VuFtkdjErSrkcngJueUf3x-zU-xnASUlVLa5Ye2RL_MExbMyKhBXSbqM4Y3a0ez09QSO_cwrxn76X7uGeHlGbUdsDBQa_sD14gNgFyc=)
  - [liftmanual.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEgAHikBz2_2fGIcQNecVMRn1AaV2dRjJPu_g3hKDVt8wF8_Jg81U_gZ0Nb2u1jr9rS08TJDJi7fJ5EzblRF21Sxu8jm4x6E0Fc4Je2ZpHy1LtfhUoSPC2Hmsk-jxp3qtP8r8PjMg==)
  - [fitloop.app](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHefZdcQxT2ClppNJPCAwarMK772-64bH69cVfEny3gA8u_ZCCxqRGvQsKsVOii6jeoNlaL5jqCvTxJTPgV1ENnsLcvHmVXHWdQ7iLKtwAYHl4Gbgbu3nMoadVcklTAm2A5)
- **Key Cues**:
  - Stand facing doorway with feet planted tightly against doorway base (`pinnedContacts: ['handR', 'handL', 'footR', 'footL']`), hands gripping opposing vertical jambs at chest height.
  - Lean back into straight-arm stretch (`elbowR: 165..180°`) as a rigid plank (`hipR/kneeR: 160..180°`), then row chest upright into the doorway (`elbowR: 35..95°`) via scapular retraction.
- **Target Angle Bands**: `start` (`elbowR: 165..180°`, `hipR: 160..180°`, `kneeR: 160..180°`); `peak` (`elbowR: 35..95°`, `hipR: 160..180°`, `kneeR: 160..180°`).
- **Fault Fixed**: Built `doorframe` prop in `extraProps.js`, oriented `pelvisYaw: Math.PI`, pinned feet/hands (`slide 0.0718m -> <=0.035m`), and achieved full elbow lockout at start (`106.5° -> >=165°`).

---

## 11. `wall_pushup` — Wall Push-Up
- **Duration / Tempo**: `3.0s` (`1.5-0.3-1.2-0`)
- **Sources**:
  - [hingehealth.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH66P61PTUSO48H0MQ-eNSAsugazxoDiTB2VBwxMyBVwyyXv6JwjEfdwa8rooCcMunIV1qEJmXybW7dkPhkXSo-2z0u7E0cVhI9YW2KYqx_2ouYBcVwiyNDyOJgTr9aVOvzJrMPz4mFw8RiE4qXTYTxWKze)
  - [healthline.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGXtIfX75xbvktaqVZEHkIZgTmkgG7J6x1bkzxsBmFArq127O2-gvMQs1k8A6nW0Aygw3o0IzmsNjexWAyyFtcjUpFRA76WOSphmlpkD9VsC14jjcIAldiN9u_6fYyS01Uxc7Bd2rk_DiRUkB6hBEurlC7vrxE=)
  - [inspireusafoundation.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHzVZvMPxL5JFeK9FdrTU2FPMS20XrQe_NVHHZaI_v2TM0TyGgJL2vRRG84_bL4ajKy_YzEVd-03qfMpOJ8m89Os0Sb5fHDP3HYmRFn7xiruGcXksS3MVHOSFLl3xVMFeQJSmYB7PvcLA==)
- **Key Cues**:
  - Stand slightly farther than arm's length from wall (`footZ ~ 1.21m`), palms flat against vertical wall at shoulder height (`pinnedContacts: all 4`).
  - Lower chest smoothly toward wall as a rigid standing plank (`spineInclinationDeg: 55..76° -> 45..72°`, `hipR >= 162°`, `kneeR >= 165°`) with elbows tucked `~45°` (not flared into T) to `60..100°` peak flexion, then press smoothly back to lockout.
- **Target Angle Bands**: `start` (`elbowR: 165..180°`, `hipR: 162..180°`, `kneeR: 165..180°`, `spineInclinationDeg: 55..76°`); `peak` (`elbowR: 60..100°`, `hipR: 162..180°`, `kneeR: 165..180°`, `spineInclinationDeg: 45..72°`).
- **Fault Fixed**: Fixed `pelvisYaw` facing wall, full elbow extension at start (`77.1° -> >=165°`), straight hips/knees, and proper vertical inclination.

---

## 12. `knee_pushup` — Knee Push-Up
- **Duration / Tempo**: `3.2s` (`1.8-0.3-1.1-0`)
- **Sources**:
  - [calixpert.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFZlbQ3pSkCazHmKrrAQDDUlNfa3FDTdPJ1RCdDANJAb3pOXqTq3PIkn7q6R6PwS_7g6eyQO5ldbeKtQ8k7qhoRSG5j8IJ-NSXF5dgkrHR9aRwkugIQE9zMHoQb6xgonv-GMPPFbT98)
  - [getfitcraft.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE7ACaPXzmLs-vC4NeBfmJt8pbBYjYVgsV4ixy7xhFZOs-HAZV_GjiMxMvozqOU9JllyVWuxpMuwv_PUuzsWBKqjpbiHCgJoncolkAgt3y_KXsBGT4aqTgrpBJbxFww3eNFGtxrktDrBBY=)
  - [fysiofitaal.nl](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE1Ok2N6ZcX9BYlxVTmve5m9zPyA5F5u5Msju8N8z2MpcRjtgLkqTrZbynVS9fLz7mGbSmqOfmri1nmOYYBKe35uQKIZKXqnRog1aNXqAH5XP5eDApjBBXX2hKjUcSfKqOR9MpOH_ZEYjQ=)
- **Key Cues**:
  - Pivot around grounded knees/shins on mat (`hands pinned` slightly narrower than shoulder/chest line, fingers forward).
  - Keep rigid straight thigh-to-torso line (`hipR: 160..180°`, avoiding tabletop hip-hinge) as elbows track back `~45°` to `55..98°` at chest hover, then press to `165..180°` lockout.
- **Target Angle Bands**: `start` (`elbowR: 165..180°`, `hipR: 160..180°`); `peak` (`elbowR: 55..98°`, `hipR: 160..180°`).
- **Fault Fixed**: Fixed `-0.1983m` knee floor penetration, `0.1953m` hand slide, and static/locked peak elbows (`173.1° -> ~70°`).

---

## 13. `archer_pushup` — Archer Push-Up
- **Duration / Tempo**: `4.8s` (`ALTERNATING`)
- **Sources**:
  - [bodi.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGbfYS2S2GSHXtQkPj9P6WxiELDPhzSpPFybNfk10OSyGz_T3nCEoXF-3416Q7y1LipRTnVtV4N5CNMpowoW9mCP0lfoiMvSej9QWg3xbc9UICVBGoHdnzkOZptswY=)
  - [calixpert.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHC4S-Z-1rMfmBQ3C7_Wpytd7FEIg-5W7APlGpIcJwL9BKYCJ5RDDhB_kz3ktgdtMF0BVSMXRYa9GRvv7pCWt7n6izBKgdbAdM5dEqwHRQPPn0EULotV1gCdzLLM3EMMYg52ijGdWwrdg==)
  - [workedoutfitness.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG20wrEh6GPS1CTMBRTU_bSzy7NsFtHKOGpXJA7J2XsBa9-qsRMSMhEqHPzDzDiWbUDipMHmQ29ibrb_3RMNsUUteAfvrVDVqP4k2YdGhNlmvLVQFsBdoEEMZfrx2HmWkCXOAioiXqU2CXfzd-keA==)
- **Key Cues**:
  - Wide hand placement (`X = ±0.455m`), hands & feet pinned (`pinnedContacts: all 4`), rigid full-body plank (`hipR: 160..180°` center, `>=155°` during shift).
  - Torso shifts laterally smoothly over the working arm (`elbow 55..105°`) while the non-working assisting arm stays completely straight (`155..180°`) as a lateral outrigger, alternating left and right cleanly across the loop.
- **Target Angle Bands**: `start` (`elbowR/L: 162..180°`, `hipR: 160..180°`); `mid-concentric` (`elbowR: 55..105°`, `elbowL: 155..180°`, `hipR: 155..180°`); `mid-eccentric` (mirrored).
- **Fault Fixed**: Fixed missing lateral weight shift, straight-arm assist violations, floor clips, and hand slide (`0.1957m -> <=0.035m`).

---

## 14. `pseudo_planche_pushup` — Pseudo Planche Push-Up
- **Duration / Tempo**: `3.5s` (`2-0.3-1.2-0`)
- **Sources**:
  - [fitnesshaeven.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEbmwSQlGhfQLsdNf_HrpkT-WPDzYLZZdh2Ad9ntirk3yOoNeB7eM26HwYj-v9-ominIHmfabDm3h36Ma-LGeCHdqTqYqeL4k7278-TD8PPPNxoOAStlDyUh-wmv6syuBfbn37paq9jHx2wcGal8KJfrnUSTK-326QC4P6YOOVgnW7HnS2hKWFb6DW-2sQPWu3z3mdN0A00P4WqZQE_RE_Vg-iSKiMxqE5lRuwiiboRTbWPd9rHg7s_rUo=)
  - [gymnasticbodies.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH0PlZGXXRfS-YUXsi6g9FTtziwAI1BA_kG2eSmCNOUWJ8gt6bnDEz2EQ1PcGEnBfO7dni_dMP6fdGoQaaCG8d9t-0VyC_wySm3Fhb_zSl3UBN-53csxjvWPvLgqLdb7LhARvT4oK9PifiS7H1jkbDFonrnFzBG)
- **Key Cues**:
  - Hands placed far back near lower ribcage/waist with fingers rotated ~45° outward (`flatDirections: [[-0.707, 0, 0.707], [0.707, 0, 0.707]]`), pinned on mat alongside pinned toes.
  - Maintain strong forward shoulder lean over wrists throughout descent (`elbow 50..95°`, elbows tucked closely alongside ribs) and lockout (`165..180°`) inside a straight plank (`hipR >= 160°`, `kneeR >= 162°`).
- **Target Angle Bands**: `start` (`elbowR: 165..180°`, `hipR: 160..180°`, `kneeR: 162..180°`); `peak` (`elbowR: 50..95°`, `hipR: 160..180°`, `kneeR: 162..180°`).
- **Fault Fixed**: Resolved `-0.0913m` floor clip, `0.2857m` hand slide, buckled knees (`106.1° -> >=162°`), and missing forward lean.

---

## 15. `elevated_pike_pushup` — Feet-Elevated Pike Push-Up
- **Duration / Tempo**: `3.5s` (`2-0.3-1.2-0`)
- **Sources**:
  - [dieringe.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEIDf_JISZSm7HKr1Ck-VB5jOAZc6azcfcL-dlUTUYMWuUeo82Rwdwf5lO-fR2jgJ8lGHq9El_HGJkVUR7JHAXWqiLLeYH0QuDH_wbMT4mMTnAJmxG0J767k7BX_sgkIuQqCpCxsIZm0voK)
  - [liftmanual.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFnfnxmGzMPiUCe_z01tX4Ue0Obs9DD-1bfeJK8YZBaq-5-gxsKP_P_AhSa8_A6XlsI2-eOv-rwvg--DroH7RdaFTQdZkuUTSBwHC_eG-UW4tcH4yZI0rGmSgU=)
  - [nasm.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGva9z3njHjO7PT4jucmtcOlPayC09uaad4yUjg4Ju8slPFnlAidtR8iRStkBXlrugBYE85kVtG-ZU0RG-FgYVdV_KL0HACsqZ8AlK_dtHYXE-QxudXrLMSX3obJiOthzEdN-wS4QcAdQoCAAyLL3dmriNf8aTEw24=)
- **Key Cues**:
  - Feet elevated securely atop bench (`topY = 0.44m`, pinned), hands planted on floor ahead of bench (`pinnedContacts: all 4`), hips piked high (`hipR: 65..105°`) with legs straight (`kneeR >= 155°`).
  - Track head forward and downward in a tripod triangle ahead of hands (`elbowR: 55..98°` at peak, elbows tucked ~45° rather than splayed), then press vertically back to locked pike (`165..180°`).
- **Target Angle Bands**: `start` (`elbowR: 165..180°`, `hipR: 70..105°`, `kneeR: 155..180°`); `peak` (`elbowR: 55..98°`, `hipR: 65..105°`, `kneeR: 155..180°`).
- **Fault Fixed**: Fixed static locked peak (`elbow 173.1° -> ~75°`), buckled knees (`121.8° -> >=155°`), and `0.1995m` hand slide/bench collisions.

---

## 16. `bench_dips` — Chair / Edge Dips
- **Duration / Tempo**: `3.4s` (`1.8-0.3-1.3-0`)
- **Sources**:
  - [combatfitness.co](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFCsmrvQ5u_HwqFBV0c3f3J236L68pxdaoJLTdBpnCFxBCZKI9scEAynamRKbTMI-OEDepI282DMG-Xkh7t8tZl18Jlq8L78_EIM0wyirO5TYtU89-SMer56dwDuFQkmDhenwWQKEXJBZct9Kg9vGEJh3QC7CDAYyG3)
  - [healthline.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGeBzh0DNvDCi7MnwPGAZjYBO4l7Rd5MSULmIqKmq76MRq1qiBfMXv5RNCLU33bcuploYeXevdd2t4K4e3rGu1aIQL-qBRkSnVHkXVn2geLMTIr06AUMoSGnX7GkCv3iyGZOx7wVLj4QmJLks2WjMA2R391)
  - [athleanx.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFENC8_lX6JIeknFnBmRrSEXQzSSsJMdk2quZUsl_4s3yrx9D_5dOh1AXRHEdlPSJJP3HedafMT_-bvkupcIlzGSJwzH4raQw_tTLmxr1R3wLL1iVhiVJsypw71HQd-qNVXhSserX1FRAKYgA4G4Q==)
  - [inspireusafoundation.org](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGg4M61GPkNrx1xRIW7gjpfowplvi5kxWBOJ7UZfE1M3Zos5cROF57Pz_G-0cBqxzuSvLHQkKA4mGPcKmTbo2ZEu0f2rAoBHiWof3nH-qOg4Adx2qRRPEuWOWXAeYuyc_kRoaZE8g==)
- **Key Cues**:
  - Hands grip front bench edge (`Z = 0.58, Y = 0.44m`, pinned), heels planted on floor (`pinnedContacts: all 4`).
  - Back and hips travel vertically tight to the front bench face (`Z = 0.72`, `spineInclinationDeg: 65..90°`) with zero bench-pad intersection; elbows point straight back (narrow `X = ±0.20m`, no internal shoulder flare), stopping cleanly at `75..105°` elbow flexion for anterior capsule safety.
- **Target Angle Bands**: `start` (`elbowR: 165..180°`, `spineInclinationDeg: 65..90°`); `peak` (`elbowR: 75..105°`, `spineInclinationDeg: 65..90°`).
- **Fault Fixed**: Eliminated torso/bench collision (`VAL(6) -> 0`), `0.0477m` hand slide, and controlled bottom depth cleanly (`~75°` safe triceps peak).

---

## 17. `tiger_bend_pushup` — Tiger Bend Push-Up
- **Duration / Tempo**: `3.6s` (`1.8-0.4-1.4-0`)
- **Sources (6 consulted; minimum 3 required)**:
  - [calixpert.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGDddJxK1xnDTNDkoMnk9T6DDJZ89hZAoGSJym2taDB4bU5iSrQijY91S7mCNkRLJ-xxslLJbaHL0o9magHJ82g623De47kxzyNUc5DcCY4uJwN3ZL2ENE7PKoBAgBe9yNkA_0y73m7tw==)
  - [t3.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHQjVkgOeM03DnN8FTaBRb80U2qlFN_t-CZZ1uT52UnKpGWIFyfeSTsSfQCOfbL9kBJIZ3CUWiDmhng9meAKfY4KAyyuIVe807dacFQDX5-arsAbUvBaIyl6aus_KLFbWvR4nx9NRWyK85JfaqbN8GJwtCWtto=)
  - [essential4health.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHCExXERpu9O2TrVGhnkuETGdJWfe4parlnfCiXL29c_hugBjDLeMD7_HVPvc5mxhQWvkfJDmzN5olXCsPD3YlUTg-LsIAp1aJy8j1laiKvBnQv9Px70z_e-Vm872EpXM9eccx5z_iQKVlUtiy_C5YzVNbE)
  - [theelitetrainer.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGks9CW17DodwZQoMz3eo0qJWlppl94V1AuGLUEXKqQ6cRn9yPsaKgUYybTDuPUyB4fD8QRHZl_NBxDj8ERrjxPVdcoHPu3eYSOjQ-woJqwToB2T_tmAf05Xq0CasHj7ovyCvs-RLjv1A==)
  - [youtube.com (Tutorial 1)](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH27uzlVa5cz_M4LdjmeauKs6GWp3Zq4TzfZ4w5YjSGENKVDDHCNt5lFnYZ9UVVYnJhx0qxR2Ugvggd0unlRTHt3DwVQ1ZXHJHdHCR65nI-20gwzXV4dRx6pzaK5iQ9Guw=)
  - [youtube.com (Tutorial 2)](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG4syuczZhrUP_d_ultnjps6Z_Aq6RUxEryD3vxSG2EtWWTfZB7GKbATbl1Is2J0ROlDYi4DNLxvdAOgTTeZCh8E68ew5SqhoC0k2OcSxOSgBo14OvhbHrd6TK3-ey0yS4h)
- **Key Cues**:
  - Bodyweight triceps-extension plank: start in high plank (`elbowR: 160..180°`) with pinned toes (`footR/footL`) and rigid plank alignment (`kneeR: 160..180°`).
  - Lower symmetrically straight back onto forearms and elbows resting flush on the mat (`elbowR: 70..110°` at peak `t=0.52`), pause (`0.4s`), then drive through palms via strong triceps extension back to high plank.
- **Target Angle Bands**: `start` (`elbowR: 160..180°`, `hipR: 80..180°`, `kneeR: 160..180°`); `peak` (`elbowR: 70..110°`, `kneeR: 160..180°`).
- **Fault Fixed**: Fixed inverted start/peak phase (`start=forearms, peak=straight -> start=lockout, peak=forearms`), eliminated `-0.0883m` floor clip, and straightened buckled knees (`79° -> >=160°`).

---

## 18. `plank_shoulder_taps` — Plank Shoulder Taps
- **Duration / Tempo**: `4.4s` (`ALTERNATING`)
- **Sources**:
  - [habuild.in](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH9OOTQpODcb__YmWaWnbN1RiQWHaeBtCC6YlE-lB7YZ3NHEUhFy5tqAWXsm9HeMQ7TxBaQ6BYTZloksHHfUJjQaaI8obIKyjPnSm8d3mHbJDCAT9knZe7prrKtPFoCoQkl8uRFCOMrL2mkljOmaQ==)
  - [redefiningstrength.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG_geZen88FfPdV2qtDmJxk259jNfo-78qjfEgKd0GAgg2ULWXnEriVU9WIx5oPQrKwX44AW3I1nqaPFnBBLUvb_pEsAqTzpFZ_771ZbP__-mT4QmFDUiwBO5vUCsXU8Mcat_KfZJhu5iQiRbuR5w==)
  - [spotebi.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHmZhn4G042_Z7rZplzCBfKQz_ENgS6YWGaLVxlQvFotClL8qh2ob6zm2sJsHYCaYB1X2UK1KEicNB5zo99EVp6vX2wL4peV5X3RI90vNqbxvntcndzgsejx_8z-b8haZbf9H57xl8WT3Kms-yz)
- **Key Cues**:
  - High plank with slightly wider-than-hip foot stance (`X = ±0.21m`, `pinnedContacts: ['footR', 'footL']`) to establish an anti-rotation base of support.
  - Alternately tap opposite anterior shoulder (`R -> L @ 0.25`, `L -> R @ 0.75`) with minimal weight shift (`pelvisRollDeg: -8..8°`), keeping supporting arm locked (`165..180°`) and hips level (`hipR: 160..180°`).
- **Target Angle Bands**: `start` (`elbowR/L: 165..180°`, `hipR: 160..180°`, `pelvisRollDeg: -5..5°`); `mid-concentric` (`elbowL: 165..180°`, `pelvisRollDeg: -8..8°`, `hipR: 160..180°`); `mid-eccentric` (mirrored `elbowR: 165..180°`).
- **Fault Fixed**: Fixed `POSE_SEAM(0.2206m)` hand-array L/R index swap bug, `-0.0883m` floor clip, and bent plank hips (`127.1° -> >=160°`).

---

## 19. `dive_bomber_pushup` — Dive Bomber (Arc) Push-Up
- **Duration / Tempo**: `4.5s` (`2-0.5-2-0`)
- **Sources**:
  - [hercules-gym.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH5FdeGwSAV9iJPiOUrdPy3gUANlgbFerVN0vwucVHQrmJCTRTN5IL7DDLAJOoQeMuBLwjHzaQuLmRGszSgjyyAv0FYagR8AafR_0v6YPcToUfxnkaNqhPwoDrJ1jTx0PraTKhzrdWdJo1mjw==)
  - [fitnessprogramer.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHdKjUD3nGcITPgUF4aeDXPN9t7zA3OFgQ2PQAUPZccCe1L0LMuiOCt4ADboVuIUkeo5ZrnLHWoMaQT1hNpfhahUHJF2u7ppbO80XpkXw06A6yl9HfkRqh3RvWAc5I5JCWMMvVWpKYy4neApA==)
  - [calistree.app](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHEIazLnEcitrVfIA8I4aUMqZMKm4GwmRgstfn32PfU68RORJFJZU-QNyolCUL07KTtTL9H9EFCnpuP68lqSSwmKaRIKiTusrbULLIxTNMVdkwIrME_p-ZVD9zsryhnXx3jjoPl5savNeQ6smzK)
- **Key Cues**:
  - Start in Downward-Facing Dog / inverted-V pike (`elbowR: 160..180°`, `hipR: 70..115°`, `kneeR: 160..180°`) with both hands and toes pinned (`pinnedContacts: all 4`).
  - Swoop head and chest forward along a low floor-skimming arc (`mid-concentric @ 0.24`, `elbowR: 45..110°`), press smoothly up into Upward-Dog / Cobra (`peak @ 0.50`, `elbowR: 160..180°`, chest proud, legs extended), then reverse along the exact same arc back into Downward Dog (`mid-eccentric @ 0.76 -> end`).
- **Target Angle Bands**: `start` (`elbowR: 160..180°`, `hipR: 70..115°`, `kneeR: 160..180°`); `mid-concentric` (`elbowR: 45..110°`, `kneeR: 160..180°`); `peak` (`elbowR: 160..180°`, `kneeR: 160..180°`).
- **Fault Fixed**: Fixed `0.2497m` hand slide, `-0.0883m` floor clip, buckled knees (`87° -> >=160°`), and enforced true pike -> low trough -> cobra -> reverse arc path.

---

## 20. `pseudo_planche_lean_hold` — Planche Lean Hold
- **Duration / Tempo**: `6.0s` (`ISOMETRIC`)
- **Sources**:
  - [dieringe.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHjkWvF5JywKxHOuE705A1BmkG5GaAsTREUYjSIglk9wL2xMyN7tZBBpJ6XiK_7YPatCZDRfh99O2PEHpqHiU_5SOzU14N4wjEb8uPA7hxp8FO8rsFlQYkDj6koKbYIi8Z_ceKRvLESPQ==)
  - [calisthenics.com](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGP6pGuaPmXaCCIG6WTxrIp1HTSXKObNnOx5vTwB7_THO_IUeZ-sEqLLQbEn9xNpzCItzVxYcwtkOZPvv80RiLBBeUDsojp3xuSYWw89OsYh-EKbZ2ZmFGnIuaTe4fnh83bikD1jjw=)
- **Key Cues**:
  - Straight-arm protraction hold with hands planted near lower-rib/waist level rotated ~45° outward (`pinnedContacts: all 4`), pushing shoulders noticeably forward of wrists.
  - Lock elbows completely (`168..180°`) and hold a braced hollow plank (`hipR: 160..180°`, `kneeR: 162..180°`) with subtle C2 breathing micro-motion so endpoints loop seamlessly.
- **Target Angle Bands**: `peak` (`elbowR/L: 168..180°`, `hipR: 160..180°`, `kneeR: 162..180°`).
- **Fault Fixed**: Fixed `-0.0913m` floor clip, bent hips/knees (`125.5° / 117.4° -> >=160° / >=162°`), and missing forward shoulder lean.
