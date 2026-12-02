import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireFeature } from '../middleware/requireFeature.middleware.js';
import { uploadAudio, memoryUploadAudio } from '../middleware/upload.middleware.js';
import {
  listItems,
  addItem,
  editItem,
  removeItem,
  speakIgboPhrase,
  streamIgboCachedAudio,
  lookupIgboVocab,
  listIgboCuratedPacks,
  getIgboLadder,
  getIgboListeningPrompt,
  checkIgboListening,
  evaluateIgboShadowingSpeech,
  submitIgboStoryQuiz,
  listIgboConversations,
  startIgboConversation,
  postIgboConversationMessage,
  flagIgboConversationMessage,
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

// Shared Speech Synthesis, Disk Audio Cache & Dictionary Lookup
router.get('/igbo/speak', speakIgboPhrase);
router.post('/igbo/speak', speakIgboPhrase);
router.get('/igbo/audio/:cacheKey', streamIgboCachedAudio);
router.get('/igbo/vocab/lookup', lookupIgboVocab);
router.get('/igbo/packs', listIgboCuratedPacks);

// 5-Level Graded Ladder
router.get('/igbo/ladder', getIgboLadder);

// Listening Exercise
router.get('/igbo/listening/prompt', getIgboListeningPrompt);
router.post('/igbo/listening/check', checkIgboListening);

// Item Bank
router.get('/igbo/items', listItems);
router.post('/igbo/items', addItem);
router.patch('/igbo/items/:id', editItem);
router.delete('/igbo/items/:id', removeItem);

// Audio uploads & Igbo ASR Evaluation
router.post('/igbo/items/:id/audio', uploadAudio.single('audio'), uploadItemAudio);
router.post('/igbo/shadowing/upload', uploadAudio.single('audio'), uploadShadowingAudio);
router.post('/igbo/shadowing/evaluate', memoryUploadAudio.single('audio'), evaluateIgboShadowingSpeech);

// Shadowing practice
router.post('/igbo/shadowing', submitShadowing);

// Stories & Dialogues comprehension quiz
router.post('/igbo/stories/:id/submit', submitIgboStoryQuiz);

// Live Igbo Conversation
router.get('/igbo/conversations', listIgboConversations);
router.post('/igbo/conversations', startIgboConversation);
router.post('/igbo/conversations/:id/message', memoryUploadAudio.single('audio'), postIgboConversationMessage);
router.post('/igbo/conversations/:id/messages/:index/flag', flagIgboConversationMessage);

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
