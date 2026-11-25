# Crucible Pressure Index — Formula & Transparency Specification (`CRUCIBLE_INDEX.md`)

> **Version:** 1.0 (Phase A7 / M14)  
> **Endpoint:** `GET /api/v1/state/crucible-index`  
> **What It Measures:** How hard the entire Room Zero system is currently pushing you relative to your sustainable daily capacity (`0–100`), across every enabled module.

---

## 1. Per-Module Inputs & Config Weights (`crucibleIndexConfig.js`)

| Module Key | Base Weight | Toggleable? | Signals Combined (`0–100` normalized module load) |
|---|---|---|---|
| `cs` | `28%` | Core (always on) | Stage pace/progress ratio, overdue stage pressure, pending revision / failed test pressure, recent 7d CS study hours |
| `drills` | `16%` | Yes (`drills`) | Average `timeScale` clock tightness (`1.0` -> 50, capped `<= 2.0`), current drill levels & recent drill accuracy/volume |
| `languages` | `16%` | Yes (`languages`) | Average French/English/Igbo `timeScale` pressure, overdue/missed SRS word count, recent writing & drill sessions |
| `bodyweight` | `16%` | Yes (`bodyweight`) | Weekly completed sessions vs split target, bodyweight tier/level, progressive intensity vs rest day compliance |
| `chess` | `12%` | Yes (`chess`) | Recent match/puzzle frequency (7d), Glicko rating progression tension |
| `calendar` | `12%` | Core (always on) | Upcoming 72-hour commitments, active pending reminders & overdue items |

---

## 2. Dynamic Weight Renormalization When Features Are Toggled Off

Disabled modules (`disabledFeatureIds` / `effectiveDisabledFeatureIds` from `featureRegistry.js`) are **excluded completely** from the score, and the remaining active weights are divided by their active sum so normalized weights always total `100%`:

$$
w'_i = \frac{w_i}{\sum_{j \in \text{Enabled}} w_j}, \qquad \text{Score} = \operatorname{round}\!\left(\sum_{i \in \text{Enabled}} w'_i \cdot s_i\right)
$$

Turning modules off never hides CS Track or Calendar and never distorts the `0–100` scale.

---

## 3. Pressure Bands & Action Advice

- **`0–34` — Underloaded:** *Calm baseline.* Build momentum with one clean focused timer or drill session today.
- **`35–64` — Balanced:** *Sustainable climb.* Effort and recovery are well matched — maintain your current pace.
- **`65–82` — High:** *Strong push.* High demand across modules — protect breaks and sleep; avoid stacking extra tasks.
- **`83–100` — Overload:** *Recovery priority.* Cognitive and physical load are elevated — consolidate basics, finish only #1 task, and step away on time.

---

## 4. Recovery-Aware Guardrail (`Wellbeing` & Sleep Override)

Before recommending any increase in pressure, Room Zero inspects recent `WellbeingLog` check-ins and sleep schedule adherence:
- Triggered if **sleep `< 7` hours**, **high soreness / physical fatigue (`>= 7/10`)**, or **persistent low mood / distress**.
- When active: `recoveryGuardrailActive = true`, the UI switches to a calm recovery notice, and advisory messaging **never** suggests raising quotas or intensity (`recoveryMessage`: *"Recovery signal active — protect >=7h sleep and stick to gentle minimum maintenance today; do not add extra pressure."*).
