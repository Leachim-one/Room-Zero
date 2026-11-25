import { z } from 'zod';
import { WellbeingLog } from '../models/WellbeingLog.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { WELLBEING_CONFIG } from '../config/wellbeingConfig.js';
import { getGroqClient } from './groqService.js';
import { env } from '../config/env.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Checks whether user input contains self-harm, suicidal, or crisis language.
 */
export function detectSelfHarmLanguage(text = '') {
  if (!text || typeof text !== 'string') return false;
  const clean = text.toLowerCase().replace(/[\u2018\u2019\u2032]/g, "'");
  return WELLBEING_CONFIG.CRISIS_KEYWORDS.some((kw) => clean.includes(kw));
}

// Zod schema to validate Groq "I Feel Down" JSON response
const feelDownResponseSchema = z.object({
  mentorMessage: z.string().min(10, 'Mentor message too short'),
  tinyAction: z.string().min(5, 'Tiny action too short'),
});

/**
 * Records or updates trainee's daily biometric & mood check-in.
 * Deterministically tunes the day's training volume and silences Drill Instructor on low check-ins.
 */
export async function recordDailyCheckIn(userId, checkInData = {}) {
  let dateStr = checkInData?.date;
  if (!dateStr || typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    dateStr = getTodayDateString('Africa/Lagos');
  }
  const mood = Number(checkInData?.mood ?? 3);
  const energy = Number(checkInData?.energy ?? 3);
  const sleepHours = Number(checkInData?.sleepHours !== undefined ? checkInData.sleepHours : 7);
  const sorenessAreas = Array.isArray(checkInData?.sorenessAreas) ? checkInData.sorenessAreas : [];
  const sorenessSeverity = checkInData?.sorenessSeverity || 'none';
  const painReported = Boolean(checkInData?.painReported);
  const painLocation = checkInData?.painLocation || 'none';
  const painSeverity = checkInData?.painSeverity || 'none';
  const stress = Number(checkInData?.stress ?? 3);
  const notes = (checkInData?.notes || '').trim();

  // 1. SAFETY ESCALATION: Scan notes for crisis / self-harm wording
  if (detectSelfHarmLanguage(notes)) {
    const safetyRes = WELLBEING_CONFIG.DETERMINISTIC_SAFETY_RESPONSE;

    const log = await WellbeingLog.findOneAndUpdate(
      { userId, date: dateStr },
      {
        userId,
        date: dateStr,
        mood,
        energy,
        sleepHours,
        sorenessAreas,
        sorenessSeverity,
        painReported,
        painLocation,
        painSeverity,
        stress,
        notes,
        intensityReduction: 1.0,
        sessionAdjustment: 'mandatory_rest',
        drillInstructorSilenced: true,
        mentorMessage: safetyRes.message,
        drillMessage: '',
        safetyEscalation: true,
        tinyAction: 'Step away from training. Connect with a trusted person or crisis support.',
      },
      { upsert: true, new: true }
    );

    return {
      log,
      safetyEscalated: true,
      safetyResponse: safetyRes,
      sessionAdjustment: 'mandatory_rest',
      intensityReduction: 1.0,
      drillInstructorSilenced: true,
    };
  }

  // 2. Deterministic Biomechanical & Fatigue Evaluation
  let intensityReduction = 0.0;
  let sessionAdjustment = 'normal';
  let drillInstructorSilenced = false;
  let mentorMessage = '';
  let drillMessage = '';
  let tinyAction = '';

  const isLowMood = mood <= WELLBEING_CONFIG.THRESHOLDS.LOW_MOOD_THRESHOLD;
  const isLowEnergy = energy <= WELLBEING_CONFIG.THRESHOLDS.LOW_ENERGY_THRESHOLD;
  const isLowSleep = sleepHours < WELLBEING_CONFIG.THRESHOLDS.LOW_SLEEP_HOURS_THRESHOLD;
  const isHighStress = stress >= WELLBEING_CONFIG.THRESHOLDS.HIGH_STRESS_THRESHOLD;
  const isSharpPain = painSeverity === 'sharp' || (Boolean(painReported) && painSeverity !== 'mild');
  const isMildPain = painSeverity === 'mild' || sorenessSeverity === 'severe';
  const isMildSoreness = sorenessSeverity === 'mild' || sorenessSeverity === 'moderate';

  // Count prior consecutive low-mood days before today's check-in to surface persistent low-mood deterministic care
  let consecutiveLowMoodDays = isLowMood ? 1 : 0;
  if (isLowMood) {
    const recentPriorLogs = await WellbeingLog.find({ userId, date: { $lt: dateStr } })
      .sort({ date: -1 })
      .limit(10)
      .lean();
    for (const prior of recentPriorLogs) {
      if (Number(prior?.mood ?? 3) <= WELLBEING_CONFIG.THRESHOLDS.LOW_MOOD_THRESHOLD) {
        consecutiveLowMoodDays += 1;
      } else {
        break;
      }
    }
  }
  const isPersistentLowMood = consecutiveLowMoodDays >= WELLBEING_CONFIG.THRESHOLDS.PERSISTENT_LOW_MOOD_DAYS;

  if (isSharpPain) {
    // Sharp pain stops loading completely
    intensityReduction = 1.0;
    sessionAdjustment = 'mandatory_rest';
    drillInstructorSilenced = true;
    mentorMessage =
      'Sharp joint discomfort or pain detected. The Crucible strictly enforces zero progression through pain. Heavy loading is paused today. Hydrate, rest, and seek medical evaluation if discomfort persists.';
    drillMessage = '';
    tinyAction = 'Rest the affected joint and apply gentle mobility/ice only if comfortable.';
  } else if (isMildPain) {
    // Mild pain / severe soreness reduces volume to mobility only
    intensityReduction = 0.40;
    sessionAdjustment = 'mobility_only';
    drillInstructorSilenced = true;
    mentorMessage =
      'Mild joint or tissue tenderness reported. High-tension calisthenics are dialed back today to protect your connective tissues. Focus on restorative blood flow and joint circles.';
    drillMessage = '';
    tinyAction = 'Do 5 minutes of restorative wrist and shoulder mobility circles.';
  } else if (isLowEnergy || isLowSleep) {
    // Low energy or short sleep eases volume by 20%
    intensityReduction = WELLBEING_CONFIG.ADJUSTMENTS.LOW_ENERGY_OR_SLEEP.volumeScaleMultiplier
      ? Math.round((1.0 - WELLBEING_CONFIG.ADJUSTMENTS.LOW_ENERGY_OR_SLEEP.volumeScaleMultiplier) * 100) / 100
      : 0.20;
    sessionAdjustment = 'lighter_volume';
    drillInstructorSilenced = true; // Drill instructor stays silent on low check-ins!
    mentorMessage = `Your nervous system metrics reflect fatigue (${sleepHours}h sleep, energy ${energy}/5). Today's calisthenic volume is eased by 20% so you stimulate recovery without accumulating central exhaustion.`;
    drillMessage = '';
    tinyAction = 'Drink a large glass of water and take 5 slow diaphragmatic breaths.';
  } else if (isLowMood) {
    // Low mood triggers compassion & lighter session (with deterministic support + trusted-person nudge if persistent)
    intensityReduction = 0.20;
    sessionAdjustment = 'lighter_volume';
    drillInstructorSilenced = true;
    mentorMessage = isPersistentLowMood
      ? 'Low mood reported for several days running. Your mental wellbeing always matters more than training numbers — please consider reaching out today to a trusted friend, loved one, or healthcare professional while taking complete restorative space with zero guilt.'
      : 'Low mood reported today. In the White Room, training serves your life, not the other way around. Today is dialed down; move gently for mental clarity, or choose complete rest with zero guilt.';
    drillMessage = '';
    tinyAction = isPersistentLowMood
      ? 'Reach out to a trusted person or professional today and take quiet rest away from pressure.'
      : 'Step outside for 2 minutes of natural daylight and gentle breathing.';
  } else if (isHighStress || isMildSoreness) {
    intensityReduction = 0.10;
    sessionAdjustment = 'lighter_volume';
    drillInstructorSilenced = isHighStress;
    mentorMessage = isHighStress
      ? 'Elevated daily stress noted. Today is trimmed by 10% to keep training restorative rather than adding nervous-system strain.'
      : 'Moderate/mild muscular soreness noted. Trimmed volume by 10% to support circulation and connective tissue recovery.';
    drillMessage = isHighStress ? '' : 'Stay smooth, control the eccentrics, and breathe cleanly through each rep.';
    tinyAction = 'Spend 3 minutes doing slow box breathing before starting.';
  } else {
    // High performance / steady baseline check-in
    intensityReduction = 0.0;
    sessionAdjustment = 'normal';
    drillInstructorSilenced = false;
    mentorMessage =
      'Solid physiological foundation confirmed. Disciplined sleep and steady energy build unbreakable calisthenic momentum. Execute today with calm precision.';
    drillMessage =
      'Cadence confirmed. Trainee is operational. Lock in on full range of motion and maintain the standard.';
    tinyAction = 'Execute today\'s calisthenic assignment with locked-in focus.';
  }

  // Ensure persistent low mood never keeps heavy load or loud Drill Instructor even if another non-pain branch wasn't hit
  if (isPersistentLowMood && !isSharpPain) {
    drillInstructorSilenced = true;
    drillMessage = '';
    if (!mentorMessage.includes('trusted')) {
      mentorMessage += ' You have carried heavy mood across multiple days — please connect with a trusted person or counselor/healthcare professional today.';
    }
  }

  // 3. Save WellbeingLog record
  const log = await WellbeingLog.findOneAndUpdate(
    { userId, date: dateStr },
    {
      userId,
      date: dateStr,
      mood,
      energy,
      sleepHours,
      sorenessAreas,
      sorenessSeverity,
      painReported,
      painLocation,
      painSeverity,
      stress,
      notes,
      intensityReduction,
      sessionAdjustment,
      drillInstructorSilenced,
      mentorMessage,
      drillMessage,
      safetyEscalation: false,
      tinyAction,
    },
    { upsert: true, new: true }
  );

  // 4. Update active program weeklyReview.changesApplied if volume ease was triggered
  if (intensityReduction > 0) {
    try {
      const activeProgram = await BodyweightProgram.findOne({ userId, isActive: true });
      if (activeProgram) {
        if (!activeProgram.weeklyReview) {
          activeProgram.weeklyReview = { changesApplied: [] };
        }
        if (!Array.isArray(activeProgram.weeklyReview.changesApplied)) {
          activeProgram.weeklyReview.changesApplied = [];
        }
        activeProgram.weeklyReview.changesApplied.unshift({
          exerciseKey: 'wellbeing_daily_checkin',
          exerciseName: `Check-In Adaptation (${dateStr})`,
          action: sessionAdjustment === 'mandatory_rest' ? 'held' : 'deload',
          reason: `[DAILY CHECK-IN] ${mentorMessage}`,
          timestamp: new Date(),
        });
        activeProgram.weeklyReview.changesApplied = activeProgram.weeklyReview.changesApplied.slice(0, 20);
        activeProgram.weeklyReview.drillInstructorSilent = Boolean(drillInstructorSilenced);
        if (drillInstructorSilenced) {
          activeProgram.weeklyReview.mentorComment = mentorMessage;
        }
        await activeProgram.save();
      }
    } catch (progErr) {
      console.warn('[Wellbeing] Program adaptation update warning:', progErr.message);
    }
  }

  return {
    log,
    safetyEscalated: false,
    persistentLowMoodTriggered: isPersistentLowMood,
    sessionAdjustment,
    intensityReduction,
    drillInstructorSilenced,
  };
}

/**
 * Handles "I Feel Down" requests.
 * Evaluates safety keywords first, then returns a warm, practical 3-sentence Mentor message with 1 tiny action.
 */
export async function handleFeelDownRequest(userId, { userNote = '' } = {}) {
  // 1. SAFETY FIRST: Immediate deterministic crisis intervention if self-harm wording present
  if (detectSelfHarmLanguage(userNote)) {
    return {
      safetyEscalated: true,
      safetyResponse: WELLBEING_CONFIG.DETERMINISTIC_SAFETY_RESPONSE,
      drillSilenced: true,
      tinyAction: 'Pause training. Please connect right now with a crisis professional or trusted person.',
    };
  }

  // 2. Select a deterministic fallback message upfront
  const fallbackIndex = Math.floor(Math.random() * WELLBEING_CONFIG.FEEL_DOWN_MENTOR_FALLBACKS.length);
  const fallback = WELLBEING_CONFIG.FEEL_DOWN_MENTOR_FALLBACKS[fallbackIndex];

  let mentorMessage = fallback.message;
  let tinyAction = fallback.tinyAction;

  // 3. Attempt Groq generation if available and online
  const groq = getGroqClient();
  if (groq) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);

      const response = await groq.chat.completions.create(
        {
          messages: [
            { role: 'system', content: WELLBEING_CONFIG.FEEL_DOWN_GROQ_SYSTEM_PROMPT },
            {
              role: 'user',
              content: userNote
                ? `Trainee feeling down. Trainee note: "${userNote}"`
                : 'Trainee pressed the I feel down button.',
            },
          ],
          model: env.GROQ_MODEL || 'llama-3.1-8b-instant',
          temperature: 0.6,
          response_format: { type: 'json_object' },
        },
        { signal: controller.signal }
      );

      clearTimeout(timeoutId);
      const rawJson = JSON.parse(response.choices[0]?.message?.content || '{}');
      const validated = feelDownResponseSchema.parse(rawJson);

      mentorMessage = validated.mentorMessage;
      tinyAction = validated.tinyAction;
    } catch (err) {
      // Gracefully fall back to deterministic message on timeout, offline, or parse error
      console.warn('[Wellbeing] Groq Mentor feel-down generation fallback:', err.message);
      mentorMessage = fallback.message;
      tinyAction = fallback.tinyAction;
    }
  }

  return {
    safetyEscalated: false,
    mentorMessage,
    tinyAction,
    drillSilenced: true, // The Drill Instructor is always silent on "I feel down"
    framing: 'White Room 1% Better Discipline',
  };
}

/**
 * Retrieves private wellbeing history for the user.
 */
export async function getWellbeingHistory(userId, days = 30) {
  const safeDays = Math.max(1, Math.min(365, parseInt(days, 10) || 30));
  const rawLogs = await WellbeingLog.find({ userId })
    .sort({ date: -1 }) // Fetch newest N logs first, then return chronological oldest -> newest
    .limit(safeDays)
    .lean();

  const safeLogs = Array.isArray(rawLogs) ? [...rawLogs].reverse() : [];

  // Compute 7-day average mood and energy if data exists
  let avgMood = null;
  let avgEnergy = null;
  let avgSleep = null;

  if (safeLogs.length > 0) {
    const sumMood = safeLogs.reduce((acc, l) => acc + (Number(l?.mood) || 0), 0);
    const sumEnergy = safeLogs.reduce((acc, l) => acc + (Number(l?.energy) || 0), 0);
    const sumSleep = safeLogs.reduce((acc, l) => acc + (Number(l?.sleepHours) || 0), 0);
    avgMood = Math.round((sumMood / safeLogs.length) * 10) / 10;
    avgEnergy = Math.round((sumEnergy / safeLogs.length) * 10) / 10;
    avgSleep = Math.round((sumSleep / safeLogs.length) * 10) / 10;
  }

  return {
    history: safeLogs,
    count: safeLogs.length,
    averages: {
      avgMood,
      avgEnergy,
      avgSleep,
    },
  };
}

/**
 * Deletes a single wellbeing check-in entry.
 */
export async function deleteWellbeingEntry(userId, entryId) {
  const result = await WellbeingLog.findOneAndDelete({ _id: entryId, userId });
  if (!result) {
    throw ApiError.notFound('Wellbeing check-in entry not found');
  }
  return { deletedId: entryId, success: true };
}

/**
 * Completely clears private wellbeing history for the user.
 */
export async function clearWellbeingHistory(userId) {
  const res = await WellbeingLog.deleteMany({ userId });
  return { deletedCount: res.deletedCount, success: true };
}

/**
 * Retrieves today's check-in if one was already completed.
 */
export async function getTodayCheckIn(userId, dateStr = null) {
  let date = dateStr;
  if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    date = getTodayDateString('Africa/Lagos');
  }
  const log = await WellbeingLog.findOne({ userId, date }).lean();
  return log || null;
}
