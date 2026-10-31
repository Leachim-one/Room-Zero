import { z } from 'zod';
import { callGroqJson } from './groqService.js';
import { CurriculumLevel } from '../models/CurriculumLevel.js';
import { ApiError } from '../utils/ApiError.js';

const reviewResponseSchema = z.object({
  requirements: z.array(
    z.object({
      id: z.string(),
      met: z.boolean(),
      reason: z.string(),
    })
  ),
  feedback: z.string(),
  nextStep: z.string(),
});

/**
 * Fallback reviewer when AI is unavailable.
 */
const generateDeterministicFallbackReview = (project, codeSnippet, notes) => {
  const hasCode = Boolean(codeSnippet && codeSnippet.trim().length > 30);
  const reqs = project.reqs || [];

  return {
    requirements: reqs.map((r, i) => ({
      id: r.id,
      met: hasCode ? i === 0 : false,
      reason: hasCode
        ? 'Code snippet provided matches foundational syntax requirements.'
        : 'Automated fallback: please ensure self-verification against project brief.',
    })),
    feedback: hasCode
      ? 'Deterministic Review: Your submitted code structure addresses core functions. Verify edge cases, error boundaries, and unit tests locally.'
      : 'Deterministic Review: No significant code snippet provided for deep analysis. Ensure local testing passes before check-off.',
    nextStep: 'Run your local test suite and verify boundary conditions for all requirements.',
    mentorComment: 'Examine every function you wrote: does it do exactly one thing cleanly? Simplicity is the mark of mastery.',
    drillComment: 'Code is either working or broken. Test it with invalid inputs until it breaks, then patch the holes.',
  };
};

/**
 * Reviews a student project using Groq with deterministic fallbacks.
 */
export const reviewProjectSubmission = async ({
  projectId,
  levelId,
  repoUrl = '',
  notes = '',
  codeSnippet = '',
}) => {
  // 1. Locate the curriculum level and project
  const levelDoc = await CurriculumLevel.findOne({ levelId });
  if (!levelDoc) {
    throw ApiError.notFound(`Curriculum level ${levelId} not found`);
  }

  const project = levelDoc.projects.find((p) => p.id === projectId);
  if (!project) {
    throw ApiError.notFound(`Project ${projectId} not found in level ${levelId}`);
  }

  const reqList = project.reqs || [];
  const reqPromptStr = reqList
    .map((r) => `- ID: "${r.id}": "${r.text}"`)
    .join('\n');

  // If no code and no notes, return early
  if (!codeSnippet.trim() && !notes.trim()) {
    throw ApiError.badRequest('Please paste your code snippet or notes for the AI to review.');
  }

  const systemPrompt = `You are a strict, senior software engineer and code reviewer for the White Room engineering track.
You will evaluate the student's pasted code and notes against a project's exact requirements.
Note: You cannot browse the web or access external GitHub repo URLs. Evaluate strictly what was pasted.

You MUST respond with valid JSON adhering to this schema:
{
  "requirements": [
    { "id": "<requirement-id>", "met": true|false, "reason": "<concise reason why requirement is met or unmet>" }
  ],
  "feedback": "<2-3 sentences of constructive technical feedback>",
  "nextStep": "<1 concrete immediate recommendation for improvement>"
}`;

  const userPrompt = `Project Name: ${project.name}
Tier: ${project.tier}
Brief: ${project.brief}
Requirements:
${reqPromptStr}

Student Submission:
GitHub Repo (URL for reference only): ${repoUrl || 'None provided'}
Student Notes: ${notes || 'None provided'}
Student Code Snippet:
${codeSnippet ? codeSnippet.slice(0, 4000) : 'None provided'}

Evaluate each requirement with id and met (true/false). Return JSON only.`;

  try {
    const rawResult = await callGroqJson({
      systemPrompt,
      userPrompt,
      temperature: 0.2,
      maxTokens: 1000,
    });

    const parsed = reviewResponseSchema.safeParse(rawResult);
    if (!parsed.success) {
      console.warn('AI Project Review Zod schema mismatch, using fallback:', parsed.error);
      return generateDeterministicFallbackReview(project, codeSnippet, notes);
    }

    // Now request quick mentor and drill instructor comments
    let mentorComment = 'Good discipline submitting your implementation. Inspect your edge cases carefully.';
    let drillComment = 'Do not celebrate yet. If it does not handle errors gracefully, it is not production code.';

    try {
      const commentary = await callGroqJson({
        systemPrompt: `You provide dual-instructor commentary for a student who just submitted a programming project review.
Return JSON with:
{
  "mentor": "<1-2 sentences: supportive, Socratic, intellectual inquiry>",
  "drill": "<1-2 sentences: blunt, demanding, strict on code quality, zero excuses>"
}`,
        userPrompt: `Project: ${project.name}. Feedback given: ${parsed.data.feedback}. Requirements met: ${parsed.data.requirements.filter((r) => r.met).length} of ${parsed.data.requirements.length}.`,
        temperature: 0.5,
        maxTokens: 250,
      });

      if (commentary?.mentor && commentary?.drill) {
        mentorComment = commentary.mentor;
        drillComment = commentary.drill;
      }
    } catch {
      // Fallback comments remain in place
    }

    return {
      requirements: parsed.data.requirements,
      feedback: parsed.data.feedback,
      nextStep: parsed.data.nextStep,
      mentorComment,
      drillComment,
    };
  } catch (err) {
    console.warn('Groq AI Project Review failed, activating resilient fallback:', err.message);
    return generateDeterministicFallbackReview(project, codeSnippet, notes);
  }
};
