import path from 'path';
import fs from 'fs';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { BodyForgePhoto } from '../models/BodyForgePhoto.js';
import { TIMELINE_CONFIG } from '../config/timelineConfig.js';
import { ApiError } from '../utils/ApiError.js';
import { getTodayDateString } from '../utils/dates.js';
import { computePhysiqueGapAnalysis } from './hypertrophyTrainer.service.js';

/**
 * Calculates 7-day rolling moving averages across a sorted array of weight logs.
 * @param {Array} logs
 * @returns {Array} Logs with movingAverage7Day populated
 */
export function calculate7DayMovingAverages(logs) {
  if (!logs || logs.length === 0) return [];

  // Sort logs chronologically
  const sorted = [...logs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return sorted.map((entry, idx) => {
    const entryDate = new Date(entry.date).getTime();
    const sevenDaysAgo = entryDate - 6 * 24 * 60 * 60 * 1000;

    // Filter logs that fall within [entryDate - 6 days, entryDate] (7-day window)
    const windowLogs = sorted.slice(0, idx + 1).filter((l) => {
      const d = new Date(l.date).getTime();
      return d >= sevenDaysAgo && d <= entryDate;
    });

    if (windowLogs.length === 0) {
      entry.movingAverage7Day = entry.weight;
    } else {
      const sum = windowLogs.reduce((acc, curr) => acc + curr.weight, 0);
      entry.movingAverage7Day = Math.round((sum / windowLogs.length) * 10) / 10;
    }

    return entry;
  });
}

/**
 * Pure deterministic timeline estimator for Body Forge v2 (BF-3).
 * Never lets Groq invent numbers. Shows assumptions, 4-week milestones,
 * and splits multi-year transformations into phased stages.
 */
export function calculateDeterministicTimeline({ profile }) {
  const currentWeight = profile.weight || 72;
  const heightM = (profile.height || 175) / 100;
  const currentBmi = Math.round((currentWeight / (heightM * heightM)) * 10) / 10;
  const targetWeight = profile.targetWeight || null;
  const primaryGoal = profile.primaryGoal || 'superhuman';
  const experience = profile.trainingExperience || 'beginner';
  const daysPerWeek = profile.daysPerWeek || 4;

  const assumptions = [
    `Consistent training schedule: ${daysPerWeek} sessions per week (~${profile.minutesPerSession || 35} min each)`,
    'Pure progressive calisthenic overload capped at ~10% weekly volume growth',
    'Automatic deload or volume modulation every 4th week or upon elevated fatigue',
    'Nutrition centered on whole foods with conservative protein targets (1.6 - 2.0g per kg bodyweight)',
  ];

  let safetyWarning = null;
  let pausedForSafety = false;
  let targetBmi = null;

  if (targetWeight) {
    targetBmi = Math.round((targetWeight / (heightM * heightM)) * 10) / 10;
    if (targetBmi < TIMELINE_CONFIG.SAFETY.MIN_HEALTHY_BMI) {
      safetyWarning = TIMELINE_CONFIG.SAFETY.UNDERWEIGHT_MESSAGE;
      pausedForSafety = true;
    }
  }

  // Derive weekly rate bounds based on goal
  let slowRate = 0.25;
  let likelyRate = 0.5;
  let fastRate = 0.75;
  let rateUnit = 'kg/week';
  let totalDelta = 0;
  let fastWeeks = 8;
  let likelyWeeks = 12;
  let slowWeeks = 16;

  if (primaryGoal === 'lose_weight') {
    const maxSafeFastRate = Math.min(
      TIMELINE_CONFIG.RATES.WEIGHT_LOSS.FAST_KG_PER_WEEK,
      currentWeight * TIMELINE_CONFIG.RATES.WEIGHT_LOSS.FAST_MAX_PERCENT_BODYWEIGHT
    );
    fastRate = Math.round(maxSafeFastRate * 100) / 100;
    likelyRate = Math.round(Math.min(fastRate * 0.75, TIMELINE_CONFIG.RATES.WEIGHT_LOSS.LIKELY_KG_PER_WEEK) * 100) / 100;
    slowRate = TIMELINE_CONFIG.RATES.WEIGHT_LOSS.SLOW_KG_PER_WEEK;

    totalDelta = targetWeight ? Math.max(0, currentWeight - targetWeight) : 5.0;

    if (totalDelta > 0) {
      fastWeeks = Math.max(4, Math.ceil(totalDelta / fastRate));
      likelyWeeks = Math.max(6, Math.ceil(totalDelta / likelyRate));
      slowWeeks = Math.max(8, Math.ceil(totalDelta / slowRate));
    }
    assumptions.push(
      `Caloric deficit calibrated conservatively to never exceed 1% body weight loss per week (Fast: ${fastRate} kg/wk, Likely: ${likelyRate} kg/wk)`
    );
  } else if (primaryGoal === 'bulk') {
    const rates = TIMELINE_CONFIG.RATES.MUSCLE_GAIN[experience.toUpperCase()] || TIMELINE_CONFIG.RATES.MUSCLE_GAIN.BEGINNER;
    slowRate = rates.SLOW_KG_PER_WEEK;
    likelyRate = rates.LIKELY_KG_PER_WEEK;
    fastRate = rates.FAST_KG_PER_WEEK;

    totalDelta = targetWeight ? Math.max(0, targetWeight - currentWeight) : 4.0;
    if (totalDelta > 0) {
      fastWeeks = Math.max(6, Math.ceil(totalDelta / fastRate));
      likelyWeeks = Math.max(10, Math.ceil(totalDelta / likelyRate));
      slowWeeks = Math.max(14, Math.ceil(totalDelta / slowRate));
    }
    assumptions.push(
      `Hypertrophic mass accrual modeled for ${experience} trainee (~${likelyRate} kg/wk lean growth with ~250-350 kcal surplus)`
    );
  } else if (primaryGoal === 'lean_bulk') {
    const rates = TIMELINE_CONFIG.RATES.LEAN_BULK;
    slowRate = rates.SLOW_KG_PER_WEEK;
    likelyRate = rates.LIKELY_KG_PER_WEEK;
    fastRate = rates.FAST_KG_PER_WEEK;

    totalDelta = targetWeight ? Math.max(0, targetWeight - currentWeight) : 3.0;
    if (totalDelta > 0) {
      fastWeeks = Math.max(8, Math.ceil(totalDelta / fastRate));
      likelyWeeks = Math.max(12, Math.ceil(totalDelta / likelyRate));
      slowWeeks = Math.max(18, Math.ceil(totalDelta / slowRate));
    }
    assumptions.push(
      'Lean body recomp prioritizing density and neuromuscular recruitment with minimal adipose gain'
    );
  } else if (primaryGoal === 'strength_calisthenics') {
    // Calisthenics skill tiers: Beginner -> Intermediate -> Advanced -> Elite
    const tierPacing =
      daysPerWeek >= 5
        ? TIMELINE_CONFIG.RATES.CALISTHENICS_TIER_WEEKS.DAYS_5_PLUS
        : daysPerWeek >= 3
        ? TIMELINE_CONFIG.RATES.CALISTHENICS_TIER_WEEKS.DAYS_3_TRAINING_DAYS || TIMELINE_CONFIG.RATES.CALISTHENICS_TIER_WEEKS.DAYS_3_TO_4
        : TIMELINE_CONFIG.RATES.CALISTHENICS_TIER_WEEKS.DAYS_1_TO_2;

    fastWeeks = tierPacing.fast * 2;
    likelyWeeks = tierPacing.likely * 2;
    slowWeeks = tierPacing.slow * 2;
    rateUnit = 'tier-progression';
    assumptions.push(
      `Calisthenic tendon and motor unit adaptation rate based on ${daysPerWeek} training days per week (~${tierPacing.likely} weeks per major skill tier)`
    );
  } else {
    // Superhuman / Improve Cardio
    fastWeeks = 10;
    likelyWeeks = 16;
    slowWeeks = 24;
    assumptions.push(
      'Holistic White Room macrocycle integrating maximum calisthenic power, aerobic conditioning, joint mobility, and posterior resilience'
    );
  }

  // Multi-year transformation check (> 52 weeks or > 104 weeks)
  const isMultiYear = likelyWeeks > TIMELINE_CONFIG.MULTI_YEAR_THRESHOLD_WEEKS;
  let multiYearNotice = null;
  let stages = [];

  if (isMultiYear) {
    multiYearNotice =
      'A transformation of this magnitude is a marathon, not a sprint. We divide your journey into structured, manageable chapters so you stay resilient, avoid plateaus, and lock in permanent athletic adaptations.';

    const stage1Weeks = Math.min(24, Math.round(likelyWeeks * 0.35));
    const stage2Weeks = Math.min(28, Math.round(likelyWeeks * 0.4));
    const stage3Weeks = Math.max(12, likelyWeeks - stage1Weeks - stage2Weeks);

    stages = [
      {
        stageNumber: 1,
        title: 'Stage 1: Structural Foundation & Movement Base',
        weeksDuration: stage1Weeks,
        focus: 'Connective tissue adaptation, hollow-body stability, and initial volume accumulation.',
      },
      {
        stageNumber: 2,
        title: 'Stage 2: Overload & Primary Morphological Shift',
        weeksDuration: stage2Weeks,
        focus: 'Deep calisthenic leverage mastery, metabolic density, and progressive volume scaling.',
      },
      {
        stageNumber: 3,
        title: 'Stage 3: Advanced Athleticism & Consolidation',
        weeksDuration: stage3Weeks,
        focus: 'High-tier skill endurance, peak neuromuscular power, and permanent habit stabilization.',
      },
    ];
  }

  // Generate 4-week milestones
  const milestoneWeeks = [];
  const maxMilestoneWeek = Math.min(likelyWeeks, isMultiYear ? 36 : likelyWeeks);
  for (let w = 4; w <= maxMilestoneWeek; w += TIMELINE_CONFIG.MILESTONE_INTERVAL_WEEKS) {
    milestoneWeeks.push(w);
  }
  if (!milestoneWeeks.includes(likelyWeeks) && likelyWeeks <= 36) {
    milestoneWeeks.push(likelyWeeks);
  }

  const milestones = milestoneWeeks.map((week) => {
    let projectedWeight = currentWeight;
    if (primaryGoal === 'lose_weight') {
      projectedWeight = Math.max(
        targetWeight || currentWeight - 10,
        Math.round((currentWeight - likelyRate * week) * 10) / 10
      );
    } else if (primaryGoal === 'bulk' || primaryGoal === 'lean_bulk') {
      projectedWeight = Math.min(
        targetWeight || currentWeight + 10,
        Math.round((currentWeight + likelyRate * week) * 10) / 10
      );
    }

    const volumeScaleEst = Math.round((1.0 + Math.min(0.5, (week / 20) * 0.3)) * 100) / 100;

    let benchmark = 'Tier 1 Standard Push-Ups & Bodyweight Squats';
    if (week >= 24) benchmark = 'Tier 3 Archer Push-Ups & Pistol Squat Progressions';
    else if (week >= 16) benchmark = 'Tier 2 Diamond Push-Ups & Cossack Squat Mastery';
    else if (week >= 8) benchmark = 'Full 3x15 Strict Push-Ups & Hollow Body 45s Hold';

    return {
      week,
      projectedWeight,
      projectedVolumeScale: volumeScaleEst,
      benchmark,
      milestoneFocus: `Week ${week} consolidation: volume scale ~${volumeScaleEst}x with scheduled deload review`,
    };
  });

  // When underweight target safety threshold triggers, genuinely pause numeric timeline deficit targets
  if (pausedForSafety) {
    return {
      primaryGoal,
      currentWeight,
      targetWeight,
      currentBmi,
      targetBmi,
      pausedForSafety: true,
      safetyWarning,
      rates: {
        slowRate: null,
        likelyRate: null,
        fastRate: null,
        unit: rateUnit,
      },
      estimates: {
        fastWeeks: null,
        likelyWeeks: null,
        slowWeeks: null,
      },
      assumptions,
      milestones: [],
      isMultiYear: false,
      multiYearNotice: null,
      stages: [],
    };
  }

  return {
    primaryGoal,
    currentWeight,
    targetWeight,
    currentBmi,
    targetBmi,
    pausedForSafety: false,
    safetyWarning,
    rates: {
      slowRate,
      likelyRate,
      fastRate,
      unit: rateUnit,
    },
    estimates: {
      fastWeeks,
      likelyWeeks,
      slowWeeks,
    },
    assumptions,
    milestones,
    isMultiYear,
    multiYearNotice,
    stages,
  };
}

/**
 * Retrieves or initializes the BodyForgeProfile for a user.
 * @param {string} userId
 */
export async function getOrCreateBodyForgeProfile(userId) {
  let profile = await BodyForgeProfile.findOne({ userId });

  if (!profile) {
    try {
      profile = await BodyForgeProfile.create({
        userId,
        onboardingCompleted: false,
        units: 'metric',
        age: 25,
        sex: 'prefer_not_to_say',
        height: 175,
        weight: 72,
        activityLevel: 'moderate',
        trainingExperience: 'beginner',
        daysPerWeek: 4,
        minutesPerSession: 35,
        injuries: [],
        injuryNotes: '',
        dietaryPreferences: ['omnivore'],
        allergies: [],
        primaryGoal: 'superhuman',
        focusAreas: ['chest', 'arms', 'abs', 'back', 'legs'],
        targetWeight: null,
        weightLog: [
          {
            date: getTodayDateString('Africa/Lagos'),
            weight: 72,
            note: 'Initial baseline weight',
            movingAverage7Day: 72,
            loggedAt: new Date(),
          },
        ],
      });
    } catch (err) {
      if (err?.code === 11000) {
        profile = await BodyForgeProfile.findOne({ userId });
      } else {
        throw err;
      }
    }
  }

  const timeline = calculateDeterministicTimeline({ profile });
  const physiqueAssessment = computePhysiqueGapAnalysis({ profile });

  return { profile, timeline, physiqueAssessment };
}

/**
 * Updates profile settings (bio, goals, schedule, limitations, archetype, measurements).
 */
export async function updateBodyForgeProfile(userId, updateData) {
  let profile = await BodyForgeProfile.findOne({ userId });
  if (!profile) {
    profile = new BodyForgeProfile({ userId });
  }

  const allowedFields = [
    'units',
    'age',
    'sex',
    'height',
    'weight',
    'activityLevel',
    'trainingExperience',
    'daysPerWeek',
    'minutesPerSession',
    'injuries',
    'injuryNotes',
    'dietaryPreferences',
    'allergies',
    'primaryGoal',
    'focusAreas',
    'targetWeight',
    'goalNotes',
    'onboardingCompleted',
    'rpeMode',
    'physiqueArchetype',
  ];

  allowedFields.forEach((field) => {
    if (updateData[field] !== undefined) {
      profile[field] = updateData[field];
    }
  });

  if (updateData.measurements && typeof updateData.measurements === 'object') {
    const isImp = (updateData.units || profile.units) === 'imperial';
    const toCm = (v) => {
      if (v === null || v === undefined || v === '') return null;
      const num = Number(v);
      if (!Number.isFinite(num) || num <= 0) return null;
      return Math.round((isImp ? num * 2.54 : num) * 10) / 10;
    };
    const prevM = profile.measurements?.toObject?.() || profile.measurements || {};
    profile.measurements = {
      waistCm: updateData.measurements.waistCm !== undefined ? toCm(updateData.measurements.waistCm) : prevM.waistCm ?? null,
      chestCm: updateData.measurements.chestCm !== undefined ? toCm(updateData.measurements.chestCm) : prevM.chestCm ?? null,
      shouldersCm: updateData.measurements.shouldersCm !== undefined ? toCm(updateData.measurements.shouldersCm) : prevM.shouldersCm ?? null,
      upperArmCm: updateData.measurements.upperArmCm !== undefined ? toCm(updateData.measurements.upperArmCm) : prevM.upperArmCm ?? null,
      thighCm: updateData.measurements.thighCm !== undefined ? toCm(updateData.measurements.thighCm) : prevM.thighCm ?? null,
      updatedAt: new Date(),
    };
  }

  // If baseline weight updated and only the synthetic initial log (or none) exists, sync baseline log
  if (
    updateData.weight &&
    (!profile.weightLog ||
      profile.weightLog.length === 0 ||
      (profile.weightLog.length === 1 && profile.weightLog[0].note === 'Initial baseline weight'))
  ) {
    profile.weightLog = [
      {
        date:
          profile.weightLog?.[0]?.date || getTodayDateString('Africa/Lagos'),
        weight: updateData.weight,
        note: 'Baseline weight entry',
        movingAverage7Day: updateData.weight,
        loggedAt: new Date(),
      },
    ];
  }

  await profile.save();

  const timeline = calculateDeterministicTimeline({ profile });
  const physiqueAssessment = computePhysiqueGapAnalysis({ profile });

  return { profile, timeline, physiqueAssessment };
}

/**
 * Adds a new entry to the user's weight log and recalculates 7-day moving averages.
 */
export async function recordWeightLog(userId, { date, weight, note = '', unit = 'metric' }) {
  if (!weight || weight <= 0) {
    throw ApiError.badRequest('Valid weight value is required');
  }

  let normalizedWeight = Number(weight);
  if (unit === 'imperial') {
    // Convert lbs to kg
    normalizedWeight = Math.round((normalizedWeight / 2.20462) * 10) / 10;
  }

  let profile = await BodyForgeProfile.findOne({ userId });
  if (!profile) {
    profile = new BodyForgeProfile({ userId, weight: normalizedWeight });
  }

  const entryDate = date || getTodayDateString('Africa/Lagos');

  // Check if an entry for this exact date already exists; update it or push new
  const existingIndex = profile.weightLog.findIndex((l) => l.date === entryDate);
  if (existingIndex >= 0) {
    profile.weightLog[existingIndex].weight = normalizedWeight;
    profile.weightLog[existingIndex].note = note;
    profile.weightLog[existingIndex].loggedAt = new Date();
  } else {
    profile.weightLog.push({
      date: entryDate,
      weight: normalizedWeight,
      note,
      loggedAt: new Date(),
    });
  }

  // Recalculate 7-day moving averages across all logs
  profile.weightLog = calculate7DayMovingAverages(profile.weightLog);

  // Update profile current weight to latest logged value
  const latestEntry = [...profile.weightLog].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )[0];
  if (latestEntry) {
    profile.weight = latestEntry.weight;
  }

  await profile.save();

  const timeline = calculateDeterministicTimeline({ profile });
  const physiqueAssessment = computePhysiqueGapAnalysis({ profile });

  return { profile, timeline, physiqueAssessment };
}

/**
 * Deletes a weight log entry by ID and recalculates 7-day moving averages + current weight.
 */
export async function deleteWeightLog(userId, logId) {
  const profile = await BodyForgeProfile.findOne({ userId });
  if (!profile) throw ApiError.notFound('Profile not found');

  const initialLength = profile.weightLog.length;
  profile.weightLog = profile.weightLog.filter((l) => String(l._id) !== String(logId));

  if (profile.weightLog.length === initialLength) {
    throw ApiError.notFound('Weight log entry not found');
  }

  profile.weightLog = calculate7DayMovingAverages(profile.weightLog);
  const latestRemaining = [...profile.weightLog].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )[0];
  if (latestRemaining) {
    profile.weight = latestRemaining.weight;
  }
  await profile.save();

  const timeline = calculateDeterministicTimeline({ profile });
  const physiqueAssessment = computePhysiqueGapAnalysis({ profile });

  return { profile, timeline, physiqueAssessment };
}

/**
 * Registers an uploaded, EXIF-sanitized private photo.
 */
export async function savePrivatePhotoRecord(userId, { photoType, filename, filepath, mimetype, size, caption = '', date, allowGroqAnalysis = false }) {
  const photo = await BodyForgePhoto.create({
    userId,
    photoType: photoType || 'progress',
    filename,
    filepath,
    mimetype,
    size,
    caption,
    date: date || getTodayDateString('Africa/Lagos'),
    allowGroqAnalysis: Boolean(allowGroqAnalysis),
  });

  return photo;
}

/**
 * Lists user photos without exposing server local filepaths.
 */
export async function listUserPhotos(userId) {
  const photos = await BodyForgePhoto.find({ userId }).sort({ createdAt: -1 });

  return photos.map((p) => ({
    _id: p._id,
    photoType: p.photoType,
    filename: p.filename,
    mimetype: p.mimetype,
    size: p.size,
    caption: p.caption,
    date: p.date,
    allowGroqAnalysis: p.allowGroqAnalysis,
    visualObservation: p.visualObservation || null,
    createdAt: p.createdAt,
    streamUrl: `/api/v1/bodyweight/profile/photos/${p._id}/file`,
  }));
}

/**
 * Logs monthly circumference measurements (canonical metric cm in DB; converts inches if unit === 'imperial').
 */
export async function recordMeasurementLog(
  userId,
  { date, waist, chest, shoulders, upperArm, thigh, note = '', unit = 'metric' } = {}
) {
  let profile = await BodyForgeProfile.findOne({ userId });
  if (!profile) {
    profile = new BodyForgeProfile({ userId });
  }

  const isImperial = unit === 'imperial';
  const norm = (val, minCm, maxCm, label) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return null;
    const cm = Math.round((isImperial ? n * 2.54 : n) * 10) / 10;
    if (cm < minCm || cm > maxCm) {
      throw ApiError.badRequest(`${label} must be between ${minCm} cm and ${maxCm} cm`);
    }
    return cm;
  };

  const prev = profile.measurements?.toObject?.() || profile.measurements || {};
  const waistCm = norm(waist, 40, 200, 'Waist') ?? prev.waistCm ?? null;
  const chestCm = norm(chest, 50, 220, 'Chest') ?? prev.chestCm ?? null;
  const shouldersCm = norm(shoulders, 60, 240, 'Shoulders') ?? prev.shouldersCm ?? null;
  const upperArmCm = norm(upperArm, 15, 90, 'Upper Arm') ?? prev.upperArmCm ?? null;
  const thighCm = norm(thigh, 25, 130, 'Thigh') ?? prev.thighCm ?? null;

  if (!waistCm && !chestCm && !shouldersCm && !upperArmCm && !thighCm) {
    throw ApiError.badRequest('Enter at least one valid body circumference measurement.');
  }

  const entryDate = date || getTodayDateString('Africa/Lagos');
  const existingIdx = (profile.measurementLog || []).findIndex((m) => m.date === entryDate);
  const entryObj = {
    date: entryDate,
    waistCm,
    chestCm,
    shouldersCm,
    upperArmCm,
    thighCm,
    note: String(note || '').trim().slice(0, 300),
    loggedAt: new Date(),
  };

  if (existingIdx >= 0) {
    profile.measurementLog[existingIdx] = entryObj;
  } else {
    profile.measurementLog.push(entryObj);
  }

  profile.measurements = {
    waistCm,
    chestCm,
    shouldersCm,
    upperArmCm,
    thighCm,
    updatedAt: new Date(),
  };

  await profile.save();
  const timeline = calculateDeterministicTimeline({ profile });
  const physiqueAssessment = computePhysiqueGapAnalysis({ profile });
  return { profile, timeline, physiqueAssessment };
}

/**
 * Deletes a measurement log entry and updates latest measurements snapshot.
 */
export async function deleteMeasurementLog(userId, logId) {
  const profile = await BodyForgeProfile.findOne({ userId });
  if (!profile) throw ApiError.notFound('Profile not found');

  const beforeLen = (profile.measurementLog || []).length;
  profile.measurementLog = (profile.measurementLog || []).filter(
    (entry) => String(entry._id) !== String(logId)
  );
  if (profile.measurementLog.length === beforeLen) {
    throw ApiError.notFound('Measurement log entry not found');
  }

  const latest = [...profile.measurementLog].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )[0];
  profile.measurements = latest
    ? {
        waistCm: latest.waistCm,
        chestCm: latest.chestCm,
        shouldersCm: latest.shouldersCm,
        upperArmCm: latest.upperArmCm,
        thighCm: latest.thighCm,
        updatedAt: new Date(),
      }
    : {
        waistCm: null,
        chestCm: null,
        shouldersCm: null,
        upperArmCm: null,
        thighCm: null,
        updatedAt: null,
      };

  await profile.save();
  const timeline = calculateDeterministicTimeline({ profile });
  const physiqueAssessment = computePhysiqueGapAnalysis({ profile });
  return { profile, timeline, physiqueAssessment };
}

/**
 * Updates per-photo AI opt-in consent flag.
 */
export async function updatePhotoConsent(userId, photoId, allowGroqAnalysis) {
  const photo = await BodyForgePhoto.findOne({ _id: photoId, userId });
  if (!photo) {
    throw ApiError.notFound('Photo not found');
  }
  photo.allowGroqAnalysis = Boolean(allowGroqAnalysis);
  if (!photo.allowGroqAnalysis) {
    photo.visualObservation = undefined;
  }
  await photo.save();
  return photo;
}

/**
 * Deletes a private photo document and unlinks its physical file on disk.
 */
export async function deleteUserPhoto(userId, photoId) {
  const photo = await BodyForgePhoto.findOne({ _id: photoId, userId });
  if (!photo) {
    throw ApiError.notFound('Photo not found or unauthorized');
  }

  // Remove physical file from disk
  if (photo.filepath && fs.existsSync(photo.filepath)) {
    try {
      await fs.promises.unlink(photo.filepath);
    } catch (err) {
      console.warn(`[Photo Delete] Failed to unlink file at ${photo.filepath}:`, err.message);
    }
  }

  await BodyForgePhoto.deleteOne({ _id: photoId });
  return { deleted: true, photoId };
}

/**
 * Retrieves the verified physical filepath for streaming an auth-gated photo.
 */
export async function getAuthGatedPhotoPath(userId, photoId) {
  const photo = await BodyForgePhoto.findOne({ _id: photoId, userId });
  if (!photo) {
    throw ApiError.notFound('Photo not found');
  }

  if (!fs.existsSync(photo.filepath)) {
    throw ApiError.notFound('Photo file missing on disk');
  }

  return {
    filepath: photo.filepath,
    mimetype: photo.mimetype,
    filename: photo.filename,
  };
}
