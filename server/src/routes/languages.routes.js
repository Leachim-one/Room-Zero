import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { uploadAudio } from '../middleware/upload.middleware.js';
import {
  listItems,
  addItem,
  editItem,
  removeItem,
  uploadItemAudio,
  uploadShadowingAudio,
  submitShadowing,
  getListenPickDrill,
  getTypedDrill,
  evaluateTyped,
  getPhraseBuilderDrill,
  submitIgboDrill,
  getIgboStats,
  getDictationSentences,
} from '../controllers/languages.controller.js';

const router = Router();

// All language routes require authenticated user
router.use(requireAuth);

// --- IGBO MINI APP ROUTES ---

// Item Bank
router.get('/igbo/items', listItems);
router.post('/igbo/items', addItem);
router.patch('/igbo/items/:id', editItem);
router.delete('/igbo/items/:id', removeItem);

// Audio uploads
router.post('/igbo/items/:id/audio', uploadAudio.single('audio'), uploadItemAudio);
router.post('/igbo/shadowing/upload', uploadAudio.single('audio'), uploadShadowingAudio);

// Shadowing practice
router.post('/igbo/shadowing', submitShadowing);

// Igbo Drills
router.get('/igbo/drills/listen-pick', getListenPickDrill);
router.get('/igbo/drills/typed', getTypedDrill);
router.post('/igbo/drills/typed/evaluate', evaluateTyped);
router.get('/igbo/drills/phrase-builder', getPhraseBuilderDrill);
router.post('/igbo/drills/submit', submitIgboDrill);

// Igbo Speaking Telemetry
router.get('/igbo/stats', getIgboStats);

// --- FRENCH EXTENSIONS ---
router.get('/french/dictation/sentences', getDictationSentences);

export default router;
