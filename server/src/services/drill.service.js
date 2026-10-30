import { Attempt } from '../models/Attempt.js';
import { TrackState } from '../models/TrackState.js';
import { ApiError } from '../utils/ApiError.js';
import { generateMathsDrill } from './drillGenerator.js';
import { evaluateSessionAdaptation, calculateTimePressure } from './adaptiveEngine.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';

/**
 * Ensures a TrackState document exists for the user and track.
 */
export const getOrCreateTrackState = async (userId, track) => {
  let trackState = await TrackState.findOne({ userId, track });

  if (!trackState) {
    trackState = await TrackState.create({
      userId,
      track,
      level: ENGINE_CONFIG.ADAPTATION.INITIAL_LEVEL,
      timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
      unlocked: true, // Maths is unlocked on Day 1
    });
  }

  return trackState;
};

/**
 * Generates and initiates a new drill session.
 * Stores expected answers in the server Attempt document and returns questions without answers.
 */
export const startDrillSession = async ({ userId, track }) => {
  if (track !== 'maths') {
    throw ApiError.badRequest(`Unsupported drill track: ${track}. Maths is currently active.`);
  }

  const trackState = await getOrCreateTrackState(userId, track);
  const drill = generateMathsDrill(trackState.level, trackState.timeScale);

  // Store attempt session with server-side answers and start timestamp
  const attempt = await Attempt.create({
    userId,
    track,
    level: trackState.level,
    timeScale: trackState.timeScale,
    questions: drill.questionsWithAnswers,
    startedAt: new Date(),
    status: 'in-progress',
  });

  return {
    sessionId: attempt._id,
    track,
    level: trackState.level,
    timeScale: trackState.timeScale,
    timePressurePct: calculateTimePressure(trackState.timeScale),
    timeLimitSeconds: drill.timeLimitSeconds,
    targetAvgSeconds: drill.targetAvgSeconds,
    questions: drill.clientQuestions,
  };
};

/**
 * Validates, grades, and computes adaptive progression for a submitted drill.
 * Enforces timing integrity against server clock.
 */
export const submitDrillSession = async ({ userId, track, sessionId, submittedAnswers = [] }) => {
  const attempt = await Attempt.findOne({ _id: sessionId, userId, track });

  if (!attempt) {
    throw ApiError.notFound('Drill session not found');
  }

  if (attempt.status !== 'in-progress') {
    throw ApiError.badRequest('This drill session has already been completed or closed');
  }

  const now = Date.now();
  const serverElapsedMs = now - attempt.startedAt.getTime();

  // Timing Integrity Check:
  // Total client-reported time across all answered questions
  const totalClientMs = submittedAnswers.reduce(
    (sum, a) => sum + (Math.max(0, Number(a.clientElapsedMs)) || 0),
    0
  );

  // 1. Inhuman speed check: 10 questions completed in under 500ms total
  if (totalClientMs < 500 && submittedAnswers.length >= attempt.questions.length) {
    throw ApiError.badRequest('Integrity violation: Inhuman response speed detected');
  }

  // 2. Time-warp check: Client reports taking longer than the server-measured duration (+ 3s leeway for latency)
  if (totalClientMs > serverElapsedMs + 3000) {
    throw ApiError.badRequest('Integrity violation: Reported client duration exceeds server elapsed time');
  }

  // Grade each question against stored expected answers
  let correctCount = 0;
  const breakdown = [];

  const submittedMap = new Map();
  submittedAnswers.forEach((ans) => {
    submittedMap.set(ans.id, ans);
  });

  attempt.questions.forEach((q) => {
    const userSubmission = submittedMap.get(q.id);
    const submittedVal = userSubmission ? userSubmission.answer : null;
    const clientElapsed = userSubmission ? Math.max(0, Number(userSubmission.clientElapsedMs) || 0) : 0;

    // Numerical comparison for maths
    const isCorrect =
      submittedVal !== null &&
      submittedVal !== undefined &&
      String(submittedVal).trim() !== '' &&
      Number(submittedVal) === Number(q.expectedAnswer);

    if (isCorrect) correctCount++;

    q.submittedAnswer = submittedVal;
    q.isCorrect = isCorrect;
    q.clientElapsedMs = clientElapsed;

    breakdown.push({
      id: q.id,
      prompt: q.prompt,
      expectedAnswer: q.expectedAnswer,
      submittedAnswer: submittedVal,
      isCorrect,
      clientElapsedMs: clientElapsed,
    });
  });

  const totalQuestions = attempt.questions.length;
  const accuracy = Number((correctCount / totalQuestions).toFixed(4));
  const avgSeconds = totalQuestions > 0 ? Number(((totalClientMs / totalQuestions) / 1000).toFixed(2)) : 0;
  const targetSeconds = Number(((attempt.questions[0].questionTimeLimitMs / 1000) * 0.6).toFixed(2));

  // Run pure adaptive engine
  const adaptation = evaluateSessionAdaptation({
    currentLevel: attempt.level,
    currentTimeScale: attempt.timeScale,
    accuracy,
    avgSeconds,
    targetSeconds,
  });

  // Update track state
  const trackState = await getOrCreateTrackState(userId, track);
  trackState.level = adaptation.newLevel;
  trackState.timeScale = adaptation.newTimeScale;
  await trackState.save();

  // Finalize attempt document
  attempt.submittedAt = new Date();
  attempt.serverElapsedMs = serverElapsedMs;
  attempt.accuracy = accuracy;
  attempt.avgSeconds = avgSeconds;
  attempt.targetSeconds = targetSeconds;
  attempt.outcome = adaptation.outcome;
  attempt.newLevel = adaptation.newLevel;
  attempt.newTimeScale = adaptation.newTimeScale;
  attempt.status = 'completed';
  await attempt.save();

  return {
    sessionId: attempt._id,
    track,
    accuracy,
    correctCount,
    totalQuestions,
    avgSeconds,
    targetSeconds,
    outcome: adaptation.outcome,
    previousLevel: adaptation.previousLevel,
    newLevel: adaptation.newLevel,
    previousTimeScale: adaptation.previousTimeScale,
    newTimeScale: adaptation.newTimeScale,
    timePressurePct: adaptation.timePressurePct,
    breakdown,
  };
};
