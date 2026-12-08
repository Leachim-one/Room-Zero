import { CardioRun } from '../models/CardioRun.js';
import { User } from '../models/User.js';
import { DayLog } from '../models/DayLog.js';
import { InstructorMessage } from '../models/InstructorMessage.js';
import { ApiError } from '../utils/ApiError.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';
import { recordSyncTombstone } from '../models/SyncTombstone.js';

// Earth radius for Haversine
const R = 6371000;

const haversineMeters = (p1, p2) => {
  if (!p1 || !p2) return 0;
  const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
  const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
  const φ1 = (p1.lat * Math.PI) / 180;
  const φ2 = (p2.lat * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

/**
 * Downsample track to preserve database efficiency and privacy
 */
export const downsampleTrack = (track, maxPoints = 200) => {
  if (!Array.isArray(track) || track.length <= maxPoints) return track || [];
  const step = Math.ceil(track.length / maxPoints);
  const result = [];
  for (let i = 0; i < track.length; i += step) {
    result.push(track[i]);
  }
  if (track.length > 0 && result[result.length - 1] !== track[track.length - 1]) {
    result.push(track[track.length - 1]);
  }
  return result;
};

/**
 * Rolling sliding window to find fastest consecutive segment for target distance
 */
export const findBestRollingWindowSec = (track, targetDistanceMeters) => {
  if (!Array.isArray(track) || track.length < 2) return null;

  let minTimeSec = Infinity;
  let currentWindowDist = 0;
  let startIdx = 0;

  for (let endIdx = 1; endIdx < track.length; endIdx++) {
    const segDist = haversineMeters(track[endIdx - 1], track[endIdx]);
    currentWindowDist += segDist;

    while (currentWindowDist >= targetDistanceMeters && startIdx < endIdx) {
      const timeDeltaSec = (track[endIdx].timestamp - track[startIdx].timestamp) / 1000;
      if (timeDeltaSec > 0 && currentWindowDist > 0) {
        // Interpolate exactly to target distance
        const adjustedTimeSec = timeDeltaSec * (targetDistanceMeters / currentWindowDist);
        if (adjustedTimeSec < minTimeSec) {
          minTimeSec = adjustedTimeSec;
        }
      }

      const dropDist = haversineMeters(track[startIdx], track[startIdx + 1]);
      currentWindowDist -= dropDist;
      startIdx++;
    }
  }

  return minTimeSec === Infinity ? null : Math.round(minTimeSec);
};

/**
 * Derive all personal bests on the fly from user's stored runs
 */
export const derivePersonalBests = async (userId) => {
  const runs = await CardioRun.find({ user: userId }).lean();
  if (!runs || runs.length === 0) {
    return {
      fastest1k: null,
      fastest2k: null,
      fastest3k: null,
      fastest5k: null,
      fastest10k: null,
      bestAveragePace: null,
      longestRunMeters: 0,
      fastestPlannedByBucket: {},
      totalDistanceMeters: 0,
      totalRunsCount: 0,
    };
  }

  let fastest1k = null;
  let fastest2k = null;
  let fastest3k = null;
  let fastest5k = null;
  let fastest10k = null;
  let bestAveragePace = null;
  let longestRunMeters = 0;
  const fastestPlannedByBucket = {};
  let totalDistanceMeters = 0;

  for (const run of runs) {
    totalDistanceMeters += run.distanceMeters || 0;
    if (run.distanceMeters > longestRunMeters) {
      longestRunMeters = run.distanceMeters;
    }

    // Fastest completed planned route per distance bucket (e.g. 1k, 3k, 5k, 10k)
    if (run.completed && run.plannedDistanceMeters >= 500 && run.movingTimeSec > 0) {
      const bucketKey = `${Math.round(run.plannedDistanceMeters / 1000)}k`;
      if (
        !fastestPlannedByBucket[bucketKey] ||
        run.movingTimeSec < fastestPlannedByBucket[bucketKey].movingTimeSec
      ) {
        fastestPlannedByBucket[bucketKey] = {
          runId: run._id,
          movingTimeSec: run.movingTimeSec,
          date: run.startedAt,
          plannedDistanceMeters: run.plannedDistanceMeters,
          bucket: bucketKey,
        };
      }
    }

    // Best average pace for runs of at least 1km
    if (run.distanceMeters >= 1000 && run.avgPaceSecPerKm > 0) {
      if (!bestAveragePace || run.avgPaceSecPerKm < bestAveragePace.secPerKm) {
        bestAveragePace = {
          runId: run._id,
          secPerKm: Math.round(run.avgPaceSecPerKm),
          date: run.startedAt,
        };
      }
    }

    const track = run.track || [];
    if (track.length >= 2) {
      // 1k Rolling Window
      const time1k = findBestRollingWindowSec(track, 1000);
      if (time1k && (!fastest1k || time1k < fastest1k.timeSec)) {
        fastest1k = { runId: run._id, timeSec: time1k, date: run.startedAt };
      }

      // 2k Rolling Window
      const time2k = findBestRollingWindowSec(track, 2000);
      if (time2k && (!fastest2k || time2k < fastest2k.timeSec)) {
        fastest2k = { runId: run._id, timeSec: time2k, date: run.startedAt };
      }

      // 3k Rolling Window
      const time3k = findBestRollingWindowSec(track, 3000);
      if (time3k && (!fastest3k || time3k < fastest3k.timeSec)) {
        fastest3k = { runId: run._id, timeSec: time3k, date: run.startedAt };
      }

      // 5k Rolling Window
      const time5k = findBestRollingWindowSec(track, 5000);
      if (time5k && (!fastest5k || time5k < fastest5k.timeSec)) {
        fastest5k = { runId: run._id, timeSec: time5k, date: run.startedAt };
      }

      // 10k Rolling Window
      const time10k = findBestRollingWindowSec(track, 10000);
      if (time10k && (!fastest10k || time10k < fastest10k.timeSec)) {
        fastest10k = { runId: run._id, timeSec: time10k, date: run.startedAt };
      }
    }
  }

  return {
    fastest1k,
    fastest2k,
    fastest3k,
    fastest5k,
    fastest10k,
    bestAveragePace,
    longestRunMeters,
    fastestPlannedByBucket,
    totalDistanceMeters,
    totalRunsCount: runs.length,
  };
};

/**
 * Record a completed road work run
 */
export const recordCardioRun = async ({ userId, runData }) => {
  // Capture prior bests to detect if any PR was beaten
  const priorBests = await derivePersonalBests(userId);

  const cleanTrack = downsampleTrack(runData.track || []);

  const newRun = await CardioRun.create({
    user: userId,
    routeId: runData.routeId || null,
    startedAt: runData.startedAt || new Date(Date.now() - (runData.elapsedTimeSec || 60) * 1000),
    endedAt: runData.endedAt || new Date(),
    movingTimeSec: Math.round(runData.movingTimeSec || 0),
    elapsedTimeSec: Math.round(runData.elapsedTimeSec || 0),
    distanceMeters: Math.round(runData.distanceMeters || 0),
    avgPaceSecPerKm: Math.round(runData.avgPaceSecPerKm || 0),
    splits: runData.splits || [],
    track: cleanTrack,
    plannedDistanceMeters: runData.plannedDistanceMeters || 0,
    mode: runData.mode || 'loop',
    completed: runData.completed !== false,
  });

  // Derive new personal bests
  const updatedBests = await derivePersonalBests(userId);

  // Detect broken PRs
  const brokenBests = [];
  if (
    updatedBests.fastest1k?.runId?.toString() === newRun._id.toString() &&
    (!priorBests.fastest1k || updatedBests.fastest1k.timeSec < priorBests.fastest1k.timeSec)
  ) {
    brokenBests.push({ category: '1K PR', label: 'Fastest 1 km Segment', timeSec: updatedBests.fastest1k.timeSec });
  }
  if (
    updatedBests.fastest2k?.runId?.toString() === newRun._id.toString() &&
    (!priorBests.fastest2k || updatedBests.fastest2k.timeSec < priorBests.fastest2k.timeSec)
  ) {
    brokenBests.push({ category: '2K PR', label: 'Fastest 2 km Segment', timeSec: updatedBests.fastest2k.timeSec });
  }
  if (
    updatedBests.fastest3k?.runId?.toString() === newRun._id.toString() &&
    (!priorBests.fastest3k || updatedBests.fastest3k.timeSec < priorBests.fastest3k.timeSec)
  ) {
    brokenBests.push({ category: '3K PR', label: 'Fastest 3 km Segment', timeSec: updatedBests.fastest3k.timeSec });
  }
  if (
    updatedBests.fastest5k?.runId?.toString() === newRun._id.toString() &&
    (!priorBests.fastest5k || updatedBests.fastest5k.timeSec < priorBests.fastest5k.timeSec)
  ) {
    brokenBests.push({ category: '5K PR', label: 'Fastest 5 km Segment', timeSec: updatedBests.fastest5k.timeSec });
  }
  if (
    updatedBests.fastest10k?.runId?.toString() === newRun._id.toString() &&
    (!priorBests.fastest10k || updatedBests.fastest10k.timeSec < priorBests.fastest10k.timeSec)
  ) {
    brokenBests.push({ category: '10K PR', label: 'Fastest 10 km Segment', timeSec: updatedBests.fastest10k.timeSec });
  }
  if (
    updatedBests.bestAveragePace?.runId?.toString() === newRun._id.toString() &&
    (!priorBests.bestAveragePace || updatedBests.bestAveragePace.secPerKm < priorBests.bestAveragePace.secPerKm)
  ) {
    brokenBests.push({ category: 'Pace PR', label: 'Best Average Pace (≥1km)', secPerKm: updatedBests.bestAveragePace.secPerKm });
  }
  if (
    updatedBests.longestRunMeters === newRun.distanceMeters &&
    newRun.distanceMeters > (priorBests.longestRunMeters || 0)
  ) {
    brokenBests.push({ category: 'Distance PR', label: 'Longest Road Work Run', meters: newRun.distanceMeters });
  }
  const bucketKey = newRun.completed && newRun.plannedDistanceMeters >= 500 ? `${Math.round(newRun.plannedDistanceMeters / 1000)}k` : null;
  if (bucketKey && updatedBests.fastestPlannedByBucket?.[bucketKey]?.runId?.toString() === newRun._id.toString()) {
    if (!priorBests.fastestPlannedByBucket?.[bucketKey] || updatedBests.fastestPlannedByBucket[bucketKey].movingTimeSec < priorBests.fastestPlannedByBucket[bucketKey].movingTimeSec) {
      brokenBests.push({ category: `${bucketKey.toUpperCase()} Course PR`, label: `Fastest Completed ${bucketKey} Route`, timeSec: newRun.movingTimeSec });
    }
  }

  // Integration 1: Auto-complete Dashboard Body Forge habit checklist + record TG0 progress event
  let tz = 'Africa/Lagos';
  try {
    const user = await User.findById(userId);
    tz = user?.timezone || 'Africa/Lagos';
    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
    await DayLog.findOneAndUpdate(
      { userId, date: todayStr },
      { $set: { 'checklist.bodyweight': true } },
      { upsert: true }
    );
  } catch (habitErr) {
    console.warn('[CardioRun] Failed to auto-complete DayLog checklist:', habitErr.message);
  }

  await safeRecordProgressEvent(
    userId,
    {
      module: 'cardio',
      page: '/bodyweight/cardio',
      kind: 'session_completed',
      date: (newRun.endedAt || new Date()).toISOString(),
      durationSec: newRun.movingTimeSec || newRun.elapsedTimeSec || 0,
      passed: newRun.completed !== false,
      metrics: {
        distanceKm: Number(((newRun.distanceMeters || 0) / 1000).toFixed(2)),
        paceSecPerKm: newRun.avgPaceSecPerKm || 0,
      },
      meta: {
        mode: newRun.mode,
        plannedDistanceMeters: newRun.plannedDistanceMeters || 0,
        prCount: brokenBests.length,
      },
      dedupeKey: `cardio_run:${newRun._id}`,
    },
    tz
  );

  // Integration 2: Trigger short Mentor or Drill Instructor comment grounded in the run's numbers
  // PRIVACY: Location data / coordinates are NEVER sent to Groq or AI
  let instructorMessage = null;
  try {
    const distKm = (newRun.distanceMeters / 1000).toFixed(2);
    const min = Math.floor(newRun.movingTimeSec / 60);
    const sec = String(newRun.movingTimeSec % 60).padStart(2, '0');
    const paceMin = Math.floor(newRun.avgPaceSecPerKm / 60);
    const paceSec = String(newRun.avgPaceSecPerKm % 60).padStart(2, '0');
    const paceStr = `${paceMin}:${paceSec}`;
    const durationStr = `${min}:${sec}`;

    const prNote =
      brokenBests.length > 0 ? ` with ${brokenBests.length} new personal record!` : '.';
    const mentorMsg = `Solid aerobic work: completed ${distKm} km in ${durationStr} at ${paceStr}/km pace${prNote} Aerobic conditioning directly powers mental resilience and cognitive stamina.`;
    const drillMsg = `${distKm} km logged in ${durationStr} (${paceStr}/km). Road work builds unyielding mental grit when your legs want to quit. Stay disciplined and recover.`;

    instructorMessage = await InstructorMessage.create({
      userId,
      trigger: 'cardio',
      track: 'bodyweight',
      facts: {
        distanceKm: Number(distKm),
        movingTimeSec: newRun.movingTimeSec,
        paceStr,
        prCount: brokenBests.length,
      },
      mentor: mentorMsg,
      drill: drillMsg,
      isFallback: false,
      model: 'cardio-telemetry-engine',
    });
  } catch (instErr) {
    console.warn('[CardioRun] Failed to create instructor message for cardio run:', instErr.message);
  }

  return {
    run: newRun,
    brokenBests,
    personalBests: updatedBests,
    instructorMessage,
  };
};

/**
 * Get all runs for user
 */
export const getUserCardioRuns = async (userId) => {
  return CardioRun.find({ user: userId }).sort({ startedAt: -1 }).lean();
};

/**
 * Delete a cardio run
 */
export const deleteUserCardioRun = async (userId, runId) => {
  const result = await CardioRun.findOneAndDelete({ _id: runId, user: userId });
  if (!result) {
    throw ApiError.notFound('Run not found or not authorized to delete.');
  }
  await recordSyncTombstone(userId, 'cardioRun', runId);
  return { deleted: true, runId };
};

export default {
  recordCardioRun,
  getUserCardioRuns,
  deleteUserCardioRun,
  derivePersonalBests,
  findBestRollingWindowSec,
  downsampleTrack,
};
