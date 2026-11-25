import fs from 'fs';
import { z } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { BodyForgePhoto } from '../models/BodyForgePhoto.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { PHYSIQUE_SAFETY_FLOOR } from '../config/physiqueArchetypes.js';
import { computePhysiqueGapAnalysis } from './hypertrophyTrainer.service.js';

const visionOutputSchema = z.object({
  postureAndSymmetryNotes: z.array(z.string().min(4).max(240)).min(1).max(4),
  suggestedFocusMuscles: z
    .array(
      z.enum(['shoulders', 'chest', 'back', 'triceps', 'biceps', 'abs', 'legs', 'glutes'])
    )
    .min(1)
    .max(4),
  coachingTip: z.string().min(10).max(450),
});

/**
 * Strips any accidental body-fat percentage estimate or numeric rating to enforce safety rules.
 */
export function sanitizeVisualObservationText(text = '') {
  return String(text || '')
    .replace(/\b\d{1,2}(?:\.\d+)?\s*%\s*(?:body\s*fat|bf|fat)\b/gi, 'healthy athletic leanness')
    .replace(/\b(?:body\s*fat|bf)\s*(?:of|around|is|at)?\s*\d{1,2}(?:\.\d+)?\s*%/gi, 'healthy athletic composition')
    .replace(/\b\d+(?:\.\d+)?\s*\/\s*10\b/g, 'strong alignment')
    .trim();
}

function buildDeterministicObservation({ photo, assessment }) {
  const topMuscles = (assessment?.topPriorityGroups || ['shoulders', 'chest', 'back', 'triceps']).slice(0, 3);
  const isGoal = photo?.photoType === 'goal';

  const notes = isGoal
    ? [
        'Goal reference logged for V-taper deltoid-to-waist proportion and upper-chest/core definition.',
        'Program generator translates this target into >=2x/week lateral shoulder, upper-chest, lat, and arm volume.',
      ]
    : [
        'Focus on neutral scapular retraction and stacked ribcage-over-pelvis posture during overhead and horizontal pressing.',
        `Prioritizing ${topMuscles.join(', ')} symmetry across controlled 3-1-2-0 calisthenic sets.`,
      ];

  return {
    analyzedAt: new Date(),
    provider: 'deterministic_trainer_observation',
    postureAndSymmetryNotes: notes,
    suggestedFocusMuscles: topMuscles,
    coachingTip:
      `To progress toward ${assessment?.activeMilestone?.title || 'Milestone 1'}, keep 1–2 reps in reserve on compound push/pull movements and Pair direct triceps/biceps sets twice weekly.`,
    disclaimer: `${PHYSIQUE_SAFETY_FLOOR.NO_BF_ESTIMATE_RULE} ${PHYSIQUE_SAFETY_FLOOR.GENETIC_DISCLAIMER}`,
  };
}

/**
 * Runs optional Gemini Free-Tier Vision analysis ONLY on a user-owned photo where allowGroqAnalysis === true.
 * Never uses Groq for vision; falls back cleanly to deterministic trainer observation if GEMINI_API_KEY is unconfigured.
 */
export async function analyzeOptedInPhoto({ userId, photoId, fetchImpl = fetch } = {}) {
  const photo = await BodyForgePhoto.findOne({ _id: photoId, userId });
  if (!photo) {
    throw ApiError.notFound('Photo not found in your private vault.');
  }

  if (!photo.allowGroqAnalysis) {
    throw ApiError.forbidden(
      'Per-photo AI consent is required. Enable "Allow Trainer Visual Check" on this photo before requesting visual analysis.'
    );
  }

  const [profile, program] = await Promise.all([
    BodyForgeProfile.findOne({ userId }).lean(),
    BodyweightProgram.findOne({ userId, isActive: true }).sort({ generatedAt: -1 }).lean(),
  ]);

  const assessment = computePhysiqueGapAnalysis({
    profile: profile || {},
    muscleCoverage: program?.muscleCoverage || {},
  });

  let observation = buildDeterministicObservation({ photo, assessment });
  const geminiKey = String(env.GEMINI_API_KEY || '').trim();

  if (geminiKey && photo.filepath && fs.existsSync(photo.filepath)) {
    try {
      const imgBuffer = await fs.promises.readFile(photo.filepath);
      const base64Data = imgBuffer.toString('base64');
      const model = env.GEMINI_VISION_MODEL || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;

      const promptText =
        `You are a supportive calisthenics posture and athletic proportion coach.\n` +
        `Analyze this opted-in training photo strictly for posture, shoulder/core alignment, and constructive calisthenic muscle-group focus toward a "${assessment.archetypeName}" build.\n` +
        `STRICT SAFETY RULES:\n` +
        `- NEVER estimate body fat percentage (%).\n` +
        `- NEVER assign numeric ratings or compare the person with anyone else.\n` +
        `- Keep feedback encouraging, objective, and focused on movement and muscle groups (shoulders, chest, back, triceps, biceps, abs, legs, glutes).\n` +
        `Respond ONLY with valid JSON matching: {"postureAndSymmetryNotes":["..."],"suggestedFocusMuscles":["shoulders","chest"],"coachingTip":"..."}`;

      const resp = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: promptText },
                {
                  inline_data: {
                    mime_type: photo.mimetype || 'image/jpeg',
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (resp.ok) {
        const json = await resp.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        const parsedObj = JSON.parse(cleanedJson);
        const validated = visionOutputSchema.safeParse(parsedObj);
        if (validated.success) {
          observation = {
            analyzedAt: new Date(),
            provider: `gemini:${model}`,
            postureAndSymmetryNotes: validated.data.postureAndSymmetryNotes.map(sanitizeVisualObservationText),
            suggestedFocusMuscles: validated.data.suggestedFocusMuscles,
            coachingTip: sanitizeVisualObservationText(validated.data.coachingTip),
            disclaimer: `${PHYSIQUE_SAFETY_FLOOR.NO_BF_ESTIMATE_RULE} ${PHYSIQUE_SAFETY_FLOOR.GENETIC_DISCLAIMER}`,
          };
        }
      }
    } catch {
      // Fallback to deterministic observation gracefully
    }
  }

  photo.visualObservation = observation;
  await photo.save();

  return {
    photoId: photo._id,
    allowGroqAnalysis: photo.allowGroqAnalysis,
    visualObservation: photo.visualObservation,
  };
}
