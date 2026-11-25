import { z } from 'zod';
import { CS_CONFIG } from '../config/csConfig.js';
import { ApiError } from '../utils/ApiError.js';
import { CsStageTestAttempt } from '../models/CsStageTestAttempt.js';
import { CsQuestionFingerprint } from '../models/CsQuestionFingerprint.js';
import { CsFailedTestLog } from '../models/CsFailedTestLog.js';
import { CsRevisionTask } from '../models/CsRevisionTask.js';
import { CsConceptMastery } from '../models/CsConceptMastery.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import { ensureUserStagesInitialized } from './csStageCatalog.service.js';
import { transitionStageStatus } from './csStageEngine.service.js';
import { isDuplicateQuestion } from './csTestFingerprint.service.js';
import {
  generateUniqueQuestion,
  getRevisionContentForConcept,
  gradeShortExplanationDeterministic,
} from './csQuestionBank.service.js';
import { callGroqJson } from './groqService.js';

const SUBMIT_ANSWERS_SCHEMA = z.object({
  answers: z.array(
    z.object({
      qId: z.string().min(1),
      response: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional().default(''),
      sandboxReport: z
        .object({
          ran: z.boolean().optional(),
          passedCount: z.number().min(0).optional(),
          totalCount: z.number().min(0).optional(),
          timedOut: z.boolean().optional(),
          error: z.string().nullable().optional(),
          logs: z.array(z.string()).optional(),
          results: z.array(z.any()).optional(),
        })
        .nullable()
        .optional(),
    })
  ),
});

const LLM_MCQ_SCHEMA = z.object({
  prompt: z.string().min(18).max(450),
  choices: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(8).max(400),
});

const LLM_RUBRIC_GRADE_SCHEMA = z.object({
  criteria: z.array(
    z.object({
      criterionId: z.string().min(1),
      met: z.boolean(),
      reason: z.string().min(4).max(280),
    })
  ),
  overallReason: z.string().min(4).max(360),
});

/**
 * Removes sensitive answer keys while in_progress, while sending hidden cases in a separate
 * non-rendered sandbox payload so the opaque browser sandbox executes public + hidden tests.
 */
export function sanitizeAttemptForClient(attemptDoc) {
  if (!attemptDoc) return null;
  const raw = typeof attemptDoc.toObject === 'function' ? attemptDoc.toObject() : { ...attemptDoc };
  const isGraded = raw.status === 'graded';

  const questions = (raw.questions || []).map((q) => {
    if (isGraded) {
      return q;
    }
    return {
      qId: q.qId,
      type: q.type,
      conceptId: q.conceptId,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet || '',
      starterCode: q.starterCode || '',
      functionName: q.functionName || '',
      choices: q.choices || [],
      publicTestCases: q.publicTestCases || [],
      sandboxHiddenCases: q.hiddenTestCases || [],
      rubricCriteria: (q.rubricCriteria || []).map((c) => ({
        id: c.id,
        description: c.description,
        weight: c.weight,
      })),
      maxPoints: q.maxPoints || 20,
    };
  });

  return {
    ...raw,
    questions,
  };
}

function normalizePredictString(val) {
  let s = String(val ?? '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

async function appendStageTestMessageToThread(userId, content, cards = [], nowDate = new Date()) {
  const thread =
    (await CsMentorThread.findOne({ userId, archived: { $ne: true }, isPrimary: true }).sort({
      lastMessageAt: -1,
    })) ||
    (await CsMentorThread.findOne({ userId, archived: { $ne: true } }).sort({
      lastMessageAt: -1,
    }));

  if (!thread) return null;

  const msg = await CsMentorMessage.create({
    userId,
    threadId: thread._id,
    role: 'assistant',
    content,
    cards,
    voiceUsed: 'mentor',
  });
  thread.lastMessageAt = nowDate;
  thread.messageCount = (thread.messageCount || 0) + 1;
  await thread.save();
  return msg.toObject();
}

async function upsertConceptMastery(userId, stageId, conceptId, { passedItem, scorePct, source, nowDate }) {
  const existing = await CsConceptMastery.findOne({ userId, conceptId });
  const prevAttempts = existing?.attemptsCount || 0;
  const prevPasses = existing?.passesCount || 0;
  const nextAttempts = prevAttempts + 1;
  const nextPasses = prevPasses + (passedItem ? 1 : 0);

  const prevScore = existing?.masteryScore || 0;
  const targetScore = Math.max(0, Math.min(100, Math.round(scorePct)));
  const blended =
    prevAttempts === 0 ? targetScore : Math.round(prevScore * 0.4 + targetScore * 0.6);

  const mergedSources = Array.from(new Set([...(existing?.sources || []), source])).slice(0, 6);

  return CsConceptMastery.findOneAndUpdate(
    { userId, conceptId },
    {
      $set: {
        stageId,
        masteryScore: Math.max(0, Math.min(100, blended)),
        attemptsCount: nextAttempts,
        passesCount: nextPasses,
        lastEvaluatedAt: nowDate,
        sources: mergedSources,
      },
    },
    { upsert: true, new: true }
  ).lean();
}

/**
 * Starts (or resumes) a unique, non-repeating end-of-stage test.
 */
export async function startStageTest(userId, stageId = null, opts = {}) {
  const tz = sanitizeTimezone(opts.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, opts.explicitNow);
  const nowDate = new Date(nowObj.epochMs);

  const { catalog, stageDocs } = await ensureUserStagesInitialized(userId, tz, nowDate);
  const targetStage =
    (stageId && stageDocs.find((s) => s.stageId === stageId)) ||
    stageDocs.find((s) => ['active', 'ready_for_test', 'revision', 'testing'].includes(s.status)) ||
    stageDocs[0];

  if (!targetStage) {
    throw ApiError.notFound('No stage available to test.');
  }

  if (targetStage.status === 'locked') {
    throw ApiError.badRequest(
      `Stage "${targetStage.title}" is still locked. Pass the preceding stage first.`
    );
  }
  if (targetStage.status === 'passed') {
    throw ApiError.badRequest(`You have already passed "${targetStage.title}".`);
  }

  if (targetStage.status === 'revision') {
    const pendingRevisions = await CsRevisionTask.find({
      userId,
      stageId: targetStage.stageId,
      status: 'pending',
    })
      .sort({ createdAt: 1 })
      .lean();
    if (pendingRevisions.length > 0) {
      const gateDetails = {
        blockedByRevision: true,
        stageId: targetStage.stageId,
        pendingRevisionTasks: pendingRevisions,
      };
      const gateErr = ApiError.badRequest(
        `Finish your ${pendingRevisions.length} revision task(s) on missed concepts before unlocking a fresh retest.`,
        [gateDetails]
      );
      gateErr.details = gateDetails;
      throw gateErr;
    }
  }

  // Resume active in_progress attempt across reloads without burning question variety
  const existingInProgress = await CsStageTestAttempt.findOne({
    userId,
    stageId: targetStage.stageId,
    status: 'in_progress',
  })
    .sort({ attemptNumber: -1 })
    .lean();

  if (existingInProgress) {
    return {
      attempt: sanitizeAttemptForClient(existingInProgress),
      stage: targetStage,
      isRetest: existingInProgress.attemptNumber > 1,
      prioritizedConcepts: targetStage.missedConcepts || [],
    };
  }

  if (targetStage.status !== 'testing') {
    await transitionStageStatus(userId, targetStage.stageId, 'testing', {
      timezone: tz,
      explicitNow: opts.explicitNow,
    });
  }

  const stageCat = catalog.find((c) => c.stageId === targetStage.stageId);
  const stageConcepts =
    stageCat?.conceptTags?.length > 0 ? stageCat.conceptTags : ['js_variables'];

  const [priorFingerprints, priorAttemptsCount, latestFailedLog] = await Promise.all([
    CsQuestionFingerprint.find({ userId }).lean(),
    CsStageTestAttempt.countDocuments({ userId, stageId: targetStage.stageId }),
    CsFailedTestLog.findOne({
      userId,
      stageId: targetStage.stageId,
      resolvedByRetestAt: null,
    })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const attemptNumber = priorAttemptsCount + 1;
  const prioritizedConcepts = Array.from(
    new Set([...(latestFailedLog?.missedConceptIds || []), ...stageConcepts])
  );

  const runningFingerprints = [...priorFingerprints];
  const questions = [];
  const questionTypes = ['mcq', 'predict_output', 'fix_bug', 'short_explanation', 'coding'];

  for (let idx = 0; idx < questionTypes.length; idx += 1) {
    const qType = questionTypes[idx];
    const targetConcept = prioritizedConcepts[idx % prioritizedConcepts.length];

    let picked = null;
    if (opts.useLlm === true && idx === 0 && qType === 'mcq' && process.env.GROQ_API_KEY) {
      const priorPromptsList = runningFingerprints
        .slice(-15)
        .map((fp) => `- ${fp.normalizedPrompt}`)
        .join('\n');
      for (let retry = 0; retry < 2; retry += 1) {
        try {
          const llmRes = await callGroqJson({
            feature: 'cs_grading',
            systemPrompt:
              'You write crisp, beginner-friendly JavaScript test MCQs in JSON. NEVER repeat or paraphrase excluded prompts.',
            userPrompt:
              `Stage: ${targetStage.title}\nConcept: ${targetConcept}\n` +
              (priorPromptsList ? `DO NOT repeat or paraphrase:\n${priorPromptsList}\n` : '') +
              `Return JSON { "prompt": string, "choices": [4 strings], "correctIndex": 0..3, "explanation": string }.`,
            maxTokens: 450,
          });
          const parsed = LLM_MCQ_SCHEMA.safeParse(llmRes);
          if (parsed.success) {
            const dup = isDuplicateQuestion(parsed.data.prompt, runningFingerprints, 0.65);
            if (!dup.duplicate) {
              picked = {
                qId: `q_mcq_llm_${Date.now().toString(36)}_${retry}`,
                type: 'mcq',
                conceptId: targetConcept,
                prompt: parsed.data.prompt,
                choices: parsed.data.choices,
                correctIndex: parsed.data.correctIndex,
                explanation: parsed.data.explanation,
                maxPoints: 20,
                fingerprintHash: dup.normalizedHash,
                normalizedPrompt: dup.normalizedPrompt,
                tokenTrigrams: dup.tokenTrigrams,
              };
              break;
            }
          }
        } catch {
          // cleanly fall back to deterministic question bank below
        }
      }
    }

    if (!picked) {
      picked = generateUniqueQuestion({
        stageId: targetStage.stageId,
        stageTitle: targetStage.title,
        conceptId: targetConcept,
        questionType: qType,
        existingFingerprints: runningFingerprints,
        seedOffset: priorAttemptsCount * 11 + idx * 7,
      });
    }

    runningFingerprints.push({
      normalizedHash: picked.fingerprintHash,
      normalizedPrompt: picked.normalizedPrompt,
      tokenTrigrams: picked.tokenTrigrams,
    });
    questions.push(picked);
  }

  const passMarkPct =
    Number(stageCat?.testSpec?.passMarkPct) || CS_CONFIG.STAGE_PASS_MARK_PCT || 75;

  const attempt = await CsStageTestAttempt.create({
    userId,
    stageId: targetStage.stageId,
    stageTitle: targetStage.title,
    attemptNumber,
    status: 'in_progress',
    passMarkPct,
    startedAt: nowDate,
    questions: questions.map((q) => ({
      qId: q.qId,
      type: q.type,
      conceptId: q.conceptId,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet || '',
      starterCode: q.starterCode || '',
      functionName: q.functionName || '',
      choices: q.choices || [],
      correctIndex: q.correctIndex ?? null,
      expectedOutput: q.expectedOutput ?? null,
      publicTestCases: q.publicTestCases || [],
      hiddenTestCases: q.hiddenTestCases || [],
      rubricCriteria: q.rubricCriteria || [],
      explanation: q.explanation || '',
      maxPoints: q.maxPoints || 20,
      fingerprintHash: q.fingerprintHash || '',
    })),
  });

  const fpPayload = questions.map((q) => ({
    userId,
    stageId: targetStage.stageId,
    conceptId: q.conceptId,
    questionType: q.type,
    normalizedHash: q.fingerprintHash,
    normalizedPrompt: q.normalizedPrompt,
    tokenTrigrams: q.tokenTrigrams,
    attemptId: attempt._id,
    createdAt: nowDate,
  }));

  let savedFpIds = [];
  try {
    const insertedFps = await CsQuestionFingerprint.insertMany(fpPayload, { ordered: false });
    savedFpIds = insertedFps.map((doc) => doc._id);
  } catch (fpErr) {
    if (Array.isArray(fpErr?.insertedDocs)) {
      savedFpIds = fpErr.insertedDocs.map((doc) => doc._id);
    } else if (fpErr?.code !== 11000) {
      throw fpErr;
    }
  }

  const [, refreshedStage] = await Promise.all([
    savedFpIds.length > 0
      ? CsStageTestAttempt.updateOne(
          { _id: attempt._id },
          { $set: { fingerprintIds: savedFpIds } }
        )
      : Promise.resolve(),
    CsStageProgress.findOne({
      userId,
      stageId: targetStage.stageId,
    }).lean(),
  ]);

  if (savedFpIds.length > 0) {
    attempt.fingerprintIds = savedFpIds;
  }

  return {
    attempt: sanitizeAttemptForClient(attempt),
    stage: refreshedStage || targetStage,
    isRetest: attemptNumber > 1,
    prioritizedConcepts,
  };
}

/**
 * Returns active in_progress attempt (if any) plus revision tasks & failed logs.
 */
export async function getActiveStageTest(userId, stageId = null) {
  const query = { userId, status: 'in_progress' };
  if (stageId) query.stageId = stageId;

  const [inProgress, pendingRevisions, failedLogs, mastery] = await Promise.all([
    CsStageTestAttempt.findOne(query).sort({ createdAt: -1 }).lean(),
    CsRevisionTask.find({
      userId,
      ...(stageId ? { stageId } : {}),
      status: 'pending',
    })
      .sort({ createdAt: 1 })
      .lean(),
    CsFailedTestLog.find({
      userId,
      ...(stageId ? { stageId } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    CsConceptMastery.find({ userId }).lean(),
  ]);

  return {
    attempt: sanitizeAttemptForClient(inProgress),
    pendingRevisionTasks: pendingRevisions,
    failedTestLogs: failedLogs,
    conceptMastery: mastery,
  };
}

/**
 * Returns historical attempts, failed logs, revision tasks, and concept mastery.
 */
export async function getStageTestHistoryAndMastery(userId, stageId = null) {
  const filter = stageId ? { userId, stageId } : { userId };
  const [attempts, failedTestLogs, revisionTasks, conceptMastery] = await Promise.all([
    CsStageTestAttempt.find(filter).sort({ createdAt: -1 }).limit(20).lean(),
    CsFailedTestLog.find(filter).sort({ createdAt: -1 }).limit(20).lean(),
    CsRevisionTask.find(filter).sort({ status: 1, createdAt: 1 }).limit(40).lean(),
    CsConceptMastery.find(stageId ? { userId, stageId } : { userId }).lean(),
  ]);

  return {
    attempts: attempts.map(sanitizeAttemptForClient),
    failedTestLogs,
    revisionTasks,
    conceptMastery,
  };
}

/**
 * Grades a submitted stage test deterministically + per-criterion rubric grading.
 * Never executes learner JS on the Node server.
 */
export async function gradeAndSubmitStageTest(userId, attemptId, answersPayload = {}, opts = {}) {
  const parsed = SUBMIT_ANSWERS_SCHEMA.parse(answersPayload || {});
  const tz = sanitizeTimezone(opts.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, opts.explicitNow);
  const nowDate = new Date(nowObj.epochMs);

  const attempt = await CsStageTestAttempt.findOne({ _id: attemptId, userId });
  if (!attempt) {
    throw ApiError.notFound('Stage test attempt not found.');
  }
  if (attempt.status === 'graded') {
    throw ApiError.badRequest('This stage test attempt has already been submitted and graded.');
  }

  const answerByQId = new Map(parsed.answers.map((a) => [a.qId, a]));
  const gradedAnswers = [];
  const wrongItems = [];
  const conceptOutcomes = new Map();
  let totalEarned = 0;
  let totalMax = 0;

  for (const q of attempt.questions || []) {
    const submitted = answerByQId.get(q.qId) || { qId: q.qId, response: '', sandboxReport: null };
    const maxPts = Number(q.maxPoints || 20);
    totalMax += maxPts;

    let earnedPoints = 0;
    let deterministicPassed = false;
    let rubricScores = [];
    let graderReason = '';
    let userSummary = String(submitted.response ?? '').slice(0, 140);

    if (q.type === 'mcq') {
      const selected = submitted.response === '' || submitted.response === null ? -1 : Number(submitted.response);
      deterministicPassed = Number.isInteger(selected) && selected === q.correctIndex;
      earnedPoints = deterministicPassed ? maxPts : 0;
      graderReason = deterministicPassed
        ? 'Correct choice selected.'
        : q.explanation || 'Selected option did not match the expected answer.';
      userSummary =
        Number.isInteger(selected) && q.choices?.[selected]
          ? q.choices[selected]
          : 'No option selected';
    } else if (q.type === 'predict_output') {
      const actual = normalizePredictString(submitted.response);
      const expected = normalizePredictString(q.expectedOutput);
      deterministicPassed = Boolean(actual) && actual === expected;
      earnedPoints = deterministicPassed ? maxPts : 0;
      graderReason = deterministicPassed
        ? `Output matched "${expected}".`
        : `Expected "${expected}", got "${actual || '(empty)'}". ${q.explanation || ''}`;
    } else if (q.type === 'fix_bug' || q.type === 'coding') {
      const userCode = String(submitted.response ?? '').trim();
      const report = submitted.sandboxReport;
      const expectedTotal =
        (q.publicTestCases?.length || 0) + (q.hiddenTestCases?.length || 0);
      const codeUnchanged =
        q.type === 'fix_bug' && userCode.trim() === String(q.starterCode || '').trim();
      const definesFn =
        !q.functionName ||
        new RegExp(`\\b${q.functionName}\\b`).test(userCode);

      if (!userCode || !report || report.ran !== true) {
        earnedPoints = 0;
        deterministicPassed = false;
        graderReason = 'No sandbox test execution report received (0 points).';
      } else if (report.timedOut) {
        earnedPoints = 0;
        deterministicPassed = false;
        graderReason = 'Code timed out at the 2000ms sandbox limit (possible infinite loop).';
      } else if (report.error) {
        earnedPoints = 0;
        deterministicPassed = false;
        graderReason = `Runtime error in sandbox: ${report.error}`;
      } else if (codeUnchanged) {
        earnedPoints = 0;
        deterministicPassed = false;
        graderReason = 'Buggy starter code was submitted without modification.';
      } else if (!definesFn) {
        earnedPoints = 0;
        deterministicPassed = false;
        graderReason = `Required function "${q.functionName}" was missing from your code.`;
      } else if (expectedTotal > 0 && Number(report.totalCount) !== expectedTotal) {
        earnedPoints = 0;
        deterministicPassed = false;
        graderReason = `Expected ${expectedTotal} sandbox checks, saw ${report.totalCount || 0}.`;
      } else {
        const totalChecks = Math.max(1, Number(report.totalCount || expectedTotal || 1));
        const passedChecks = Math.max(0, Math.min(totalChecks, Number(report.passedCount || 0)));
        earnedPoints = Math.round((passedChecks / totalChecks) * maxPts);
        deterministicPassed = passedChecks === totalChecks;
        graderReason = deterministicPassed
          ? `All ${totalChecks}/${totalChecks} sandbox checks passed.`
          : `${passedChecks}/${totalChecks} sandbox checks passed.`;
      }
      userSummary = `${q.functionName || 'code'}: ${graderReason}`;
    } else if (q.type === 'short_explanation') {
      const answerText = String(submitted.response ?? '').trim();
      let rubricEval = null;

      if (
        answerText.length >= 10 &&
        /[a-zA-Z]{3,}/.test(answerText) &&
        opts.useLlm !== false &&
        process.env.GROQ_API_KEY
      ) {
        try {
          const criteriaDesc = (q.rubricCriteria || [])
            .map((c) => `- id "${c.id}": ${c.description}`)
            .join('\n');
          const llmGrade = await callGroqJson({
            feature: 'cs_grading',
            systemPrompt:
              'Grade a beginner JavaScript explanation strictly per rubric criterion in JSON. Do not invent credit for empty or vague answers.',
            userPrompt:
              `Question: ${q.prompt}\nLearner Answer: ${answerText}\nCriteria:\n${criteriaDesc}\n` +
              `Return JSON { "criteria": [{ "criterionId": string, "met": boolean, "reason": string }], "overallReason": string }.`,
            maxTokens: 380,
          });
          const parsedGrade = LLM_RUBRIC_GRADE_SCHEMA.safeParse(llmGrade);
          if (parsedGrade.success) {
            const byId = new Map(parsedGrade.data.criteria.map((c) => [c.criterionId, c]));
            let pts = 0;
            const mappedScores = (q.rubricCriteria || []).map((c) => {
              const g = byId.get(c.id);
              const met = Boolean(g?.met);
              if (met) pts += Number(c.weight || 10);
              return {
                criterionId: c.id,
                met,
                reason: g?.reason || c.description,
              };
            });
            rubricEval = {
              earnedPoints: Math.min(maxPts, pts),
              rubricScores: mappedScores,
              graderReason: parsedGrade.data.overallReason,
            };
          }
        } catch {
          // cleanly fall back to deterministic rubric grader below
        }
      }

      if (!rubricEval) {
        rubricEval = gradeShortExplanationDeterministic(answerText, q.rubricCriteria || []);
      }

      earnedPoints = rubricEval.earnedPoints;
      rubricScores = rubricEval.rubricScores;
      graderReason = rubricEval.graderReason;
      deterministicPassed = earnedPoints >= Math.ceil(maxPts * 0.7);
      userSummary = answerText.slice(0, 140) || '(blank)';
    }

    totalEarned += earnedPoints;
    const itemRatio = (earnedPoints / maxPts) * 100;
    const itemPassed = itemRatio >= 70;

    gradedAnswers.push({
      qId: q.qId,
      response: submitted.response ?? '',
      sandboxResult: submitted.sandboxReport || null,
      deterministicPassed,
      earnedPoints,
      maxPoints: maxPts,
      rubricScores,
      graderReason,
      correctAnswerHint: q.explanation || '',
    });

    const prevConcept = conceptOutcomes.get(q.conceptId) || { sumPct: 0, count: 0, anyFail: false };
    conceptOutcomes.set(q.conceptId, {
      sumPct: prevConcept.sumPct + itemRatio,
      count: prevConcept.count + 1,
      anyFail: prevConcept.anyFail || !itemPassed,
    });

    if (!itemPassed) {
      wrongItems.push({
        qId: q.qId,
        conceptId: q.conceptId,
        questionType: q.type,
        promptSummary: String(q.prompt || '').slice(0, 180),
        userAnswerSummary: userSummary,
        correctionNote: q.explanation || graderReason,
      });
    }
  }

  const scorePct = totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : 0;
  const passed = scorePct >= attempt.passMarkPct;
  const missedConceptIds = Array.from(new Set(wrongItems.map((w) => w.conceptId).filter(Boolean)));

  attempt.answers = gradedAnswers;
  attempt.scorePct = scorePct;
  attempt.passed = passed;
  attempt.missedConceptIds = missedConceptIds;
  attempt.status = 'graded';
  attempt.submittedAt = nowDate;
  await attempt.save();

  const conceptMasteryUpdates = [];
  for (const [cId, outcome] of conceptOutcomes.entries()) {
    const avgPct = outcome.sumPct / Math.max(1, outcome.count);
    const updated = await upsertConceptMastery(userId, attempt.stageId, cId, {
      passedItem: !outcome.anyFail,
      scorePct: avgPct,
      source: 'stage_test',
      nowDate,
    });
    conceptMasteryUpdates.push(updated);
  }

  let failedTestLog = null;
  let revisionTasks = [];
  let unlockedNextStage = null;

  if (passed) {
    const transRes = await transitionStageStatus(userId, attempt.stageId, 'passed', {
      scorePct,
      passMarkPct: attempt.passMarkPct,
      timezone: tz,
      explicitNow: opts.explicitNow,
    });
    unlockedNextStage = transRes.unlockedNextStage || null;

    await CsFailedTestLog.updateMany(
      { userId, stageId: attempt.stageId, resolvedByRetestAt: null },
      { $set: { resolvedByRetestAt: nowDate } }
    );
    await CsRevisionTask.updateMany(
      { userId, stageId: attempt.stageId, status: 'pending' },
      { $set: { status: 'completed', completedAt: nowDate } }
    );

    const nextText = unlockedNextStage
      ? `**${unlockedNextStage.title}** is now unlocked as your active stage.`
      : 'You have cleared every stage currently unlocked.';
    await appendStageTestMessageToThread(
      userId,
      `You passed **${attempt.stageTitle}** with **${scorePct}%** (needed ${attempt.passMarkPct}%). ${nextText}`,
      [
        {
          type: 'stage_test',
          stageId: attempt.stageId,
          title: attempt.stageTitle,
          attemptId: String(attempt._id),
          attemptNumber: attempt.attemptNumber,
          status: 'graded',
          passed: true,
          scorePct,
          passMarkPct: attempt.passMarkPct,
          ready: false,
        },
      ],
      nowDate
    );
  } else {
    const fallbackConcepts =
      missedConceptIds.length > 0
        ? missedConceptIds
        : [attempt.questions?.[0]?.conceptId || 'js_variables'];

    await transitionStageStatus(userId, attempt.stageId, 'revision', {
      scorePct,
      missedConcepts: fallbackConcepts,
      timezone: tz,
      explicitNow: opts.explicitNow,
    });

    const createdLog = await CsFailedTestLog.create({
      userId,
      stageId: attempt.stageId,
      stageTitle: attempt.title || attempt.stageTitle,
      attemptId: attempt._id,
      attemptNumber: attempt.attemptNumber,
      scorePct,
      passMarkPct: attempt.passMarkPct,
      missedConceptIds: fallbackConcepts,
      wrongItems,
      createdAt: nowDate,
    });
    failedTestLog = createdLog.toObject();

    const existingPending = await CsRevisionTask.find({
      userId,
      stageId: attempt.stageId,
      status: 'pending',
    })
      .select('conceptId')
      .lean();
    const pendingSet = new Set(existingPending.map((t) => t.conceptId));

    for (const cId of fallbackConcepts) {
      if (pendingSet.has(cId)) continue;
      const content = getRevisionContentForConcept(cId, attempt.stageTitle);
      const taskDoc = await CsRevisionTask.create({
        userId,
        stageId: attempt.stageId,
        failedTestLogId: createdLog._id,
        conceptId: cId,
        title: content.title,
        microLesson: content.microLesson,
        practicePrompt: content.practicePrompt,
        checkQuestion: content.checkQuestion,
        status: 'pending',
      });
      revisionTasks.push(taskDoc.toObject());
      pendingSet.add(cId);
    }

    if (revisionTasks.length === 0) {
      revisionTasks = await CsRevisionTask.find({
        userId,
        stageId: attempt.stageId,
        status: 'pending',
      }).lean();
    }

    await appendStageTestMessageToThread(
      userId,
      `You scored **${scorePct}%** on **${attempt.stageTitle}** (pass mark is ${attempt.passMarkPct}%). No stress — we logged what tripped you up and created **${revisionTasks.length} targeted revision task(s)** so your next fresh test feels much clearer.`,
      [
        {
          type: 'stage_test',
          stageId: attempt.stageId,
          title: attempt.stageTitle,
          attemptId: String(attempt._id),
          attemptNumber: attempt.attemptNumber,
          status: 'graded',
          passed: false,
          scorePct,
          passMarkPct: attempt.passMarkPct,
          ready: false,
        },
        {
          type: 'revision',
          stageId: attempt.stageId,
          concepts: fallbackConcepts,
          taskCount: revisionTasks.length,
          note: 'Complete these short revisions first, then unlock a fresh non-repeating retest.',
        },
      ],
      nowDate
    );
  }

  return {
    attempt: sanitizeAttemptForClient(attempt),
    passed,
    scorePct,
    passMarkPct: attempt.passMarkPct,
    missedConceptIds,
    failedTestLog,
    revisionTasks,
    unlockedNextStage,
    conceptMastery: conceptMasteryUpdates,
  };
}

/**
 * Marks a targeted revision task completed after optional check question verification.
 */
export async function completeRevisionTask(userId, taskId, payload = {}, opts = {}) {
  const tz = sanitizeTimezone(opts.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, opts.explicitNow);
  const nowDate = new Date(nowObj.epochMs);

  const task = await CsRevisionTask.findOne({ _id: taskId, userId });
  if (!task) {
    throw ApiError.notFound('Revision task not found.');
  }

  if (
    task.checkQuestion?.choices?.length > 0 &&
    payload.selectedIndex !== undefined &&
    payload.selectedIndex !== null
  ) {
    const picked = Number(payload.selectedIndex);
    if (picked !== task.checkQuestion.correctIndex) {
      return {
        completed: false,
        correct: false,
        explanation:
          task.checkQuestion.explanation ||
          'Not quite right — re-read the quick breakdown above and try another option.',
        task: task.toObject(),
        remainingCount: await CsRevisionTask.countDocuments({
          userId,
          stageId: task.stageId,
          status: 'pending',
        }),
        readyForRetest: false,
        stageId: task.stageId,
      };
    }
  }

  task.status = 'completed';
  task.completedAt = nowDate;
  if (typeof payload.learnerNote === 'string' && payload.learnerNote.trim()) {
    task.learnerNote = payload.learnerNote.trim().slice(0, 500);
  }
  await task.save();

  // Gentle mastery bump for completing targeted revision
  const existingMastery = await CsConceptMastery.findOne({ userId, conceptId: task.conceptId });
  const bumpedScore = Math.min(65, (existingMastery?.masteryScore || 35) + 15);
  await CsConceptMastery.findOneAndUpdate(
    { userId, conceptId: task.conceptId },
    {
      $set: {
        stageId: task.stageId,
        masteryScore: Math.max(existingMastery?.masteryScore || 0, bumpedScore),
        lastEvaluatedAt: nowDate,
      },
      $addToSet: { sources: 'revision' },
    },
    { upsert: true }
  );

  const remainingCount = await CsRevisionTask.countDocuments({
    userId,
    stageId: task.stageId,
    status: 'pending',
  });

  return {
    completed: true,
    correct: true,
    task: task.toObject(),
    remainingCount,
    readyForRetest: remainingCount === 0,
    stageId: task.stageId,
  };
}

/**
 * Assigns real persisted revision tasks for a stage from Mentor tool invocation.
 */
export async function assignRevisionForStage(
  userId,
  stageId,
  concepts = [],
  note = '',
  timezone = CS_CONFIG.DEFAULT_TZ
) {
  const { stageDocs } = await ensureUserStagesInitialized(userId, timezone);
  const target =
    (stageId && stageDocs.find((s) => s.stageId === stageId)) ||
    stageDocs.find((s) => ['active', 'ready_for_test', 'revision', 'testing'].includes(s.status)) ||
    stageDocs[0];

  const resolvedStageId = target?.stageId || 's1_js_vars';
  const conceptList =
    Array.isArray(concepts) && concepts.length > 0 ? concepts : ['js_variables'];

  await CsStageProgress.updateOne(
    { userId, stageId: resolvedStageId },
    {
      $set: { status: 'revision', missedConcepts: conceptList },
      ...(note ? { $push: { revisionNotes: note } } : {}),
    }
  );

  const createdTasks = [];
  for (const cId of conceptList) {
    const existing = await CsRevisionTask.findOne({
      userId,
      stageId: resolvedStageId,
      conceptId: cId,
      status: 'pending',
    }).lean();
    if (existing) {
      createdTasks.push(existing);
      continue;
    }
    const content = getRevisionContentForConcept(cId, target?.title || resolvedStageId);
    const created = await CsRevisionTask.create({
      userId,
      stageId: resolvedStageId,
      conceptId: cId,
      title: content.title,
      microLesson: content.microLesson,
      practicePrompt: content.practicePrompt,
      checkQuestion: content.checkQuestion,
      status: 'pending',
    });
    createdTasks.push(created.toObject());
  }

  return {
    stageId: resolvedStageId,
    concepts: conceptList,
    tasks: createdTasks,
  };
}
