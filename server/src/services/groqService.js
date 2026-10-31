import Groq from 'groq-sdk';
import { z } from 'zod';
import { env } from '../config/env.js';
import { MENTOR_SYSTEM_PROMPT } from '../prompts/mentor.js';
import { DRILL_INSTRUCTOR_SYSTEM_PROMPT } from '../prompts/drillInstructor.js';

// Initialize official Groq client with API key from environment
let groqClient = null;

const getGroqClient = () => {
  if (!groqClient && env.GROQ_API_KEY && env.GROQ_API_KEY !== 'dummy_groq_api_key_for_local_development') {
    groqClient = new Groq({ apiKey: env.GROQ_API_KEY });
  }
  return groqClient;
};

// Zod validation schema for instructor output
export const instructorResponseSchema = z.object({
  mentor: z.string().min(1, 'Mentor feedback cannot be empty'),
  drill: z.string().min(1, 'Drill Instructor feedback cannot be empty'),
});

/**
 * Requests structured dual-instructor feedback from Groq.
 * Throws on API error, timeout, or schema mismatch so callers can execute fallbacks.
 */
export const requestInstructorFeedback = async (facts) => {
  const client = getGroqClient();

  if (!client) {
    throw new Error('Groq client uninitialized or running in offline mode.');
  }

  const promptMessage = `
You must evaluate the following session telemetry and output a single JSON object with keys "mentor" and "drill".
Each value must be AT MOST 2 CONCISE SENTENCES strictly adhering to your defined persona and safety rules.

Session Facts:
${JSON.stringify(facts, null, 2)}

Output format:
{
  "mentor": "Max 2 sentences from The Mentor.",
  "drill": "Max 2 sentences from The Drill Instructor."
}
`;

  // 6-second timeout to prevent API hangs
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const chatCompletion = await client.chat.completions.create(
      {
        messages: [
          {
            role: 'system',
            content: `${MENTOR_SYSTEM_PROMPT}\n\n---\n\n${DRILL_INSTRUCTOR_SYSTEM_PROMPT}`,
          },
          {
            role: 'user',
            content: promptMessage,
          },
        ],
        model: env.GROQ_MODEL,
        response_format: { type: 'json_object' },
        temperature: 0.6,
        max_tokens: 250,
      },
      { signal: controller.signal }
    );

    clearTimeout(timeoutId);

    const rawContent = chatCompletion.choices[0]?.message?.content;
    if (!rawContent) {
      throw new Error('Empty response received from Groq.');
    }

    const parsedJson = JSON.parse(rawContent);
    const validated = instructorResponseSchema.parse(parsedJson);

    return {
      ...validated,
      model: env.GROQ_MODEL,
      isFallback: false,
    };
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
};
