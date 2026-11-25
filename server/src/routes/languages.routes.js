import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireFeature } from '../middleware/requireFeature.middleware.js';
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
  getDictationStories,
  evaluateFrenchDictation,
  getFrenchCatalogueWords,
  getRandomFrenchWord,
  addFrenchWord,
  getEnglishWordsCatalogue,
  getRandomEnglishWord,
  lookupWordUsage,
  fetchDynamicLanguageWords,
  getSrsQueue,
  createMissedWordEntry,
  gradeSrsReview,
} from '../controllers/languages.controller.js';

const router = Router();

// All language routes require authenticated user and enabled Languages module
router.use(requireAuth);
router.use(requireFeature('languages'));
router.use('/igbo', requireFeature('languages.igbo'));
router.use('/french', requireFeature('languages.french'));
router.use('/english', requireFeature('languages.english'));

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

// --- FRENCH EXTENSIONS & CATALOGUE ---
router.get('/french/dictation/sentences', getDictationSentences);
router.get('/french/dictation/stories', getDictationStories);
router.post('/french/dictation/evaluate', evaluateFrenchDictation);
router.get('/french/words', getFrenchCatalogueWords);
router.get('/french/dictionary/random', getRandomFrenchWord);
router.post('/french/words', addFrenchWord);

// --- ENGLISH SPELLING & CATALOGUE ---
router.get('/english/words', getEnglishWordsCatalogue);
router.get('/english/dictionary/random', getRandomEnglishWord);

// --- DYNAMIC DICTIONARY ENGINE & SM-2 MISSED WORDS SRS ---
router.get('/words/lookup', lookupWordUsage);
router.get('/words/dynamic', fetchDynamicLanguageWords);
router.get('/srs/due', getSrsQueue);
router.post('/srs/missed', createMissedWordEntry);
router.post('/srs/:id/review', gradeSrsReview);

export default router;
