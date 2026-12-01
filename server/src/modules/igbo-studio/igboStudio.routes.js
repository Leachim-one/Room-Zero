import path from 'node:path';
import fs from 'node:fs/promises';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { requireModule } from '../navigation/requireModule.middleware.js';
import { validateUploadBuffer } from '../security/uploadValidator.js';
import { IgboStudioVocab } from './IgboStudioVocab.model.js';
import { IgboShadowSentence } from './IgboShadowSentence.model.js';
import {
  getIgboStudioOverview,
  listIgboVocab,
  rateIgboVocabSrs,
  generateShadowBatch,
  getNextShadowSentence,
  recordShadowAttempt,
  reportIgboMistake,
} from './igboStudio.service.js';
import {
  resolveIgboVoice,
  saveNativeIgboAudio,
  evaluateIgboPronunciation,
  getIgboAudioStoragePaths,
} from './igboVoiceProvider.service.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.use(requireAuth, requireModule('igbo_studio'));

router.get('/overview', async (req, res, next) => {
  try {
    const data = await getIgboStudioOverview(req.user._id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/vocab', async (req, res, next) => {
  try {
    const data = await listIgboVocab(req.user._id, {
      pack: req.query.pack || 'all',
      reviewStatus: req.query.reviewStatus || 'all',
      search: req.query.search || '',
      dueOnly: req.query.dueOnly === 'true',
      limit: req.query.limit || 120,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/vocab/:id/review', async (req, res, next) => {
  try {
    const rating = Number(req.body?.rating || 3);
    const updated = await rateIgboVocabSrs(req.user._id, req.params.id, rating);
    if (!updated) return res.status(404).json({ success: false, message: 'Vocab item not found.' });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/shadow/next', async (req, res, next) => {
  try {
    const data = await getNextShadowSentence(req.user._id, {
      pack: req.query.pack || 'all',
      level: req.query.level ? Number(req.query.level) : null,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

const generateSchema = z.object({
  pack: z.string().default('greetings'),
  level: z.coerce.number().int().min(1).max(7).default(2),
  count: z.coerce.number().int().min(5).max(50).default(25),
});

router.post('/shadow/generate', async (req, res, next) => {
  try {
    const parsed = generateSchema.parse(req.body || {});
    const data = await generateShadowBatch(req.user._id, parsed);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/shadow/:id/attempt', async (req, res, next) => {
  try {
    const data = await recordShadowAttempt(req.user._id, {
      sentenceId: req.params.id,
      selfRating: req.body?.selfRating,
      playbackSpeed: req.body?.playbackSpeed,
      pronunciationFeedback: req.body?.pronunciationFeedback,
    });
    if (!data) return res.status(404).json({ success: false, message: 'Shadowing sentence not found.' });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

const mistakeSchema = z.object({
  itemType: z.enum(['vocab', 'shadow']),
  itemId: z.string().min(1),
  note: z.string().max(500).optional(),
  fixedIgbo: z.string().max(400).optional().nullable(),
  fixedEnglish: z.string().max(400).optional().nullable(),
});

router.post('/mistakes/report', async (req, res, next) => {
  try {
    const parsed = mistakeSchema.parse(req.body || {});
    const data = await reportIgboMistake(req.user._id, parsed);
    if (!data) return res.status(404).json({ success: false, message: 'Item not found.' });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/voice/synthesize', async (req, res, next) => {
  try {
    const { itemType = 'shadow', itemId, speed = 1.0 } = req.body || {};
    const Model = itemType === 'vocab' ? IgboStudioVocab : IgboShadowSentence;
    const item = await Model.findOne({ _id: itemId, $or: [{ userId: null }, { userId: req.user._id }] });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found.' });

    const result = await resolveIgboVoice({
      text: item.igbo,
      fingerprint: item.fingerprint,
      speed: Number(speed) || 1.0,
      nativeAudioFile: item.nativeAudioFile,
    });

    if (result.cacheFile && item.cachedAudioFile !== result.cacheFile) {
      item.cachedAudioFile = result.cacheFile;
      await item.save().catch(() => {});
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/voice/upload-native', upload.single('audio'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Audio file is required.' });
    }
    const validation = validateUploadBuffer({
      filename: req.file.originalname || 'native.webm',
      mimeType: req.file.mimetype,
      buffer: req.file.buffer,
      profile: 'audio',
    });
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.reason });
    }

    const { itemType = 'shadow', itemId } = req.body || {};
    const Model = itemType === 'vocab' ? IgboStudioVocab : IgboShadowSentence;
    const item = await Model.findOne({ _id: itemId, $or: [{ userId: null }, { userId: req.user._id }] });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found.' });

    const ext = path.extname(req.file.originalname || '.webm') || '.webm';
    const fileName = await saveNativeIgboAudio({
      buffer: req.file.buffer,
      originalExtension: ext,
      prefix: `${itemType}_${String(item._id).slice(-6)}`,
    });

    item.nativeAudioFile = fileName;
    if (item.reviewStatus === 'needs_native_review') {
      item.reviewStatus = 'verified';
    }
    await item.save();

    res.status(201).json({
      success: true,
      data: {
        nativeAudioFile: fileName,
        audioUrl: `/api/v1/igbo-studio/voice/audio/native/${encodeURIComponent(fileName)}`,
        reviewStatus: item.reviewStatus,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/voice/audio/:bucket/:filename', async (req, res, next) => {
  try {
    const bucket = req.params.bucket === 'native' ? 'native' : 'cache';
    const safeName = path.basename(req.params.filename || '');
    const { CACHE_DIR, NATIVE_DIR } = getIgboAudioStoragePaths();
    const targetPath = path.join(bucket === 'native' ? NATIVE_DIR : CACHE_DIR, safeName);
    await fs.access(targetPath);
    res.sendFile(targetPath);
  } catch {
    res.status(404).json({ success: false, message: 'Audio file not found.' });
  }
});

router.post('/pronunciation/check', async (req, res, next) => {
  try {
    const { targetIgbo, targetEnglish = '', audioBase64 = null, mimeType = 'audio/webm' } = req.body || {};
    if (!targetIgbo) {
      return res.status(400).json({ success: false, message: 'targetIgbo is required.' });
    }
    const result = await evaluateIgboPronunciation({
      targetIgbo,
      targetEnglish,
      audioBase64,
      mimeType,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
