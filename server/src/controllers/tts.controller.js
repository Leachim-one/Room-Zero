import { asyncHandler } from '../utils/asyncHandler.js';
import { getTtsCatalog, synthesizeNeuralSpeech } from '../services/tts.service.js';

/**
 * GET /api/v1/tts/catalog
 * Returns free human-sounding voice engine candidates, personas, and cache status.
 */
export const getCatalog = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: getTtsCatalog(),
  });
});

/**
 * POST /api/v1/tts/synthesize
 * Synthesizes speech via Groq Orpheus V1 English (`canopylabs/orpheus-v1-english`) with SHA-256 LRU caching,
 * or returns a graceful deterministic fallback descriptor if offline/rate-limited.
 */
export const postSynthesize = asyncHandler(async (req, res) => {
  const { text, persona, voice, speed } = req.body || {};
  const result = await synthesizeNeuralSpeech({
    text,
    persona,
    voice,
    speed,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});
