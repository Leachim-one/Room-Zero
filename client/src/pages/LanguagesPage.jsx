import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useModuleRegistry } from '../modules/navigation/ModuleRegistryContext';
import LanguageDictionaryCatalogue from '../components/LanguageDictionaryCatalogue';
import LanguageSpellingAndSrs from '../components/LanguageSpellingAndSrs';
import FrenchWritingStudio from '../components/FrenchWritingStudio';

const IgboStudioPanel = lazy(() => import('../modules/igbo-studio/IgboStudioPanel'));
import {
  Mic,
  Square,
  Volume2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Plus,
  Flame,
  Clock,
  ChevronRight,
  ChevronDown,
  ShieldAlert,
  ArrowRight,
  Brain,
  Zap,
  Headphones,
  PenLine,
  BookOpen,
  Layers,
  RefreshCw,
} from 'lucide-react';

const IGBO_LEVELS = [
  { level: 1, name: 'Greetings & Respect' },
  { level: 2, name: 'Introductions & Identity' },
  { level: 3, name: 'Numbers & Market' },
  { level: 4, name: 'Family & Kinship' },
  { level: 5, name: 'Food & Kitchen' },
  { level: 6, name: 'Verbs & Routine' },
  { level: 7, name: 'Tones & Minimal Pairs' },
];

const IGBO_DIACRITICS = ['ị', 'ọ', 'ụ', 'ṅ', 'á', 'à', 'é', 'è', 'í', 'ì', 'ó', 'ò', 'ú', 'ù'];
const FRENCH_ACCENTS = ['é', 'è', 'ê', 'à', 'â', 'ç', 'ô', 'û', 'ù', 'î', 'ï', 'œ'];

const VALID_LANGS = new Set(['ig', 'fr', 'en']);
const VALID_FR_MODES = new Set(['write', 'spelling', 'dictation', 'catalogue']);
const VALID_EN_MODES = new Set(['spelling', 'catalogue']);
const VALID_IG_MODES = new Set(['shadowing', 'drills', 'bank', 'srs', 'studio']);

function getLanguagePrefStorageKey(userId) {
  return `rz_languages_last_state_${userId || 'anon'}`;
}

function readSavedLanguageState(userId) {
  try {
    const raw = localStorage.getItem(getLanguagePrefStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeSavedLanguageState(userId, nextState) {
  try {
    localStorage.setItem(getLanguagePrefStorageKey(userId), JSON.stringify(nextState));
  } catch {
    // Non-fatal storage error
  }
}

export const LanguagesPage = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isFeatureEnabled, saving: togglesSaving } = useFeatureToggles();
  const { isModuleEnabled } = useModuleRegistry();
  const igboStudioEnabled = isModuleEnabled('igbo_studio');

  const igboEnabled = isFeatureEnabled('languages.igbo');
  const frenchEnabled = isFeatureEnabled('languages.french');
  const writeEnabled = isFeatureEnabled('languages.write');
  const englishEnabled = isFeatureEnabled('languages.english');
  const anyFrenchModeEnabled = frenchEnabled || writeEnabled;

  // Determine initial active language & per-language mode from URL query OR persisted last-used state
  const resolveInitialState = () => {
    const qLangRaw = String(searchParams.get('lang') || '').toLowerCase();
    const qModeRaw = String(searchParams.get('mode') || '').toLowerCase();
    const saved = readSavedLanguageState(user?._id);

    let lang = VALID_LANGS.has(qLangRaw)
      ? qLangRaw
      : qModeRaw === 'write'
      ? 'fr'
      : saved?.lang && VALID_LANGS.has(saved.lang)
      ? saved.lang
      : 'ig';

    const availableLangs = [
      igboEnabled ? 'ig' : null,
      anyFrenchModeEnabled ? 'fr' : null,
      englishEnabled ? 'en' : null,
    ].filter(Boolean);
    if (!qLangRaw && qModeRaw !== 'write' && availableLangs.length > 0 && !availableLangs.includes(lang)) {
      lang = availableLangs[0];
    }

    const defaultFrMode = frenchEnabled ? 'spelling' : writeEnabled ? 'write' : 'spelling';
    let frMode =
      lang === 'fr' && VALID_FR_MODES.has(qModeRaw)
        ? qModeRaw
        : saved?.frMode && VALID_FR_MODES.has(saved.frMode)
        ? saved.frMode
        : defaultFrMode;

    if (!(lang === 'fr' && qModeRaw === 'write')) {
      if (frMode === 'write' && !writeEnabled && frenchEnabled) frMode = 'spelling';
      if (frMode !== 'write' && !frenchEnabled && writeEnabled) frMode = 'write';
    }

    const enMode =
      lang === 'en' && VALID_EN_MODES.has(qModeRaw)
        ? qModeRaw
        : saved?.enMode && VALID_EN_MODES.has(saved.enMode)
        ? saved.enMode
        : 'spelling';

    const igMode =
      lang === 'ig' && VALID_IG_MODES.has(qModeRaw)
        ? qModeRaw
        : saved?.igMode && VALID_IG_MODES.has(saved.igMode)
        ? saved.igMode
        : 'shadowing';

    return { lang, frMode, enMode, igMode };
  };

  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = resolveInitialState();
  }

  const [subTrack, setSubTrack] = useState(initialRef.current.lang);
  const [frenchMode, setFrenchMode] = useState(initialRef.current.frMode);
  const [englishMode, setEnglishMode] = useState(initialRef.current.enMode);
  const [igboMode, setIgboMode] = useState(initialRef.current.igMode);
  const [activeIgboLevel, setActiveIgboLevel] = useState(1);
  const [showPitchNote, setShowPitchNote] = useState(false);

  // Sync URL query transitions (e.g. /writing -> /languages?lang=fr&mode=write)
  useEffect(() => {
    const qLang = String(searchParams.get('lang') || '').toLowerCase();
    const qMode = String(searchParams.get('mode') || '').toLowerCase();
    if (!qLang && !qMode) return;

    const targetLang = VALID_LANGS.has(qLang) ? qLang : qMode === 'write' ? 'fr' : subTrack;
    if (VALID_LANGS.has(targetLang)) {
      setSubTrack(targetLang);
      if (targetLang === 'fr' && VALID_FR_MODES.has(qMode)) setFrenchMode(qMode);
      if (targetLang === 'en' && VALID_EN_MODES.has(qMode)) setEnglishMode(qMode);
      if (targetLang === 'ig' && VALID_IG_MODES.has(qMode)) setIgboMode(qMode);
    }
  }, [searchParams]);

  // Load persisted preference once user ID finishes hydrating if no explicit URL params overrode it
  const hydratedUserKeyRef = useRef(null);
  useEffect(() => {
    if (!user?._id || hydratedUserKeyRef.current === user._id) return;
    hydratedUserKeyRef.current = user._id;
    const qLang = searchParams.get('lang');
    const qMode = searchParams.get('mode');
    if (qLang || qMode) return;
    const saved = readSavedLanguageState(user._id);
    if (!saved) return;
    if (VALID_LANGS.has(saved.lang)) setSubTrack(saved.lang);
    if (VALID_FR_MODES.has(saved.frMode)) setFrenchMode(saved.frMode);
    if (VALID_EN_MODES.has(saved.enMode)) setEnglishMode(saved.enMode);
    if (VALID_IG_MODES.has(saved.igMode)) setIgboMode(saved.igMode);
  }, [user?._id]);

  useEffect(() => {
    writeSavedLanguageState(user?._id, {
      lang: subTrack,
      frMode: frenchMode,
      enMode: englishMode,
      igMode: igboMode,
    });
  }, [user?._id, subTrack, frenchMode, englishMode, igboMode]);

  useEffect(() => {
    const hasExplicitWriteDeepLink =
      searchParams.get('lang') === 'fr' && searchParams.get('mode') === 'write';
    const availableLangs = [
      igboEnabled ? 'ig' : null,
      anyFrenchModeEnabled ? 'fr' : null,
      englishEnabled ? 'en' : null,
    ].filter(Boolean);

    if (availableLangs.length > 0 && !availableLangs.includes(subTrack) && !hasExplicitWriteDeepLink) {
      setSubTrack(availableLangs[0]);
    }
    if (frenchMode === 'write' && !writeEnabled && frenchEnabled && !hasExplicitWriteDeepLink) {
      setFrenchMode('spelling');
    }
    if (frenchMode !== 'write' && !frenchEnabled && writeEnabled) {
      setFrenchMode('write');
    }
  }, [igboEnabled, frenchEnabled, writeEnabled, anyFrenchModeEnabled, englishEnabled, subTrack, frenchMode, searchParams]);

  const clearQueryParamsIfPresent = () => {
    if (searchParams.get('lang') || searchParams.get('mode')) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleSelectLanguage = (nextLang) => {
    clearQueryParamsIfPresent();
    setSubTrack(nextLang);
  };

  const handleSelectFrenchMode = (nextMode) => {
    clearQueryParamsIfPresent();
    setFrenchMode(nextMode);
  };

  const handleSelectEnglishMode = (nextMode) => {
    clearQueryParamsIfPresent();
    setEnglishMode(nextMode);
  };

  // --- IGBO STATE ---
  const [igboItems, setIgboItems] = useState([]);
  const [isLoadingItems, setIsLoadingItems] = useState(false);
  const [selectedShadowItem, setSelectedShadowItem] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [shadowRating, setShadowRating] = useState(3);
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [igboTelemetry, setIgboTelemetry] = useState({
    minutesSpoken: 0,
    phrasesMastered: 0,
    streak: 0,
    itemsDueForReview: 0,
  });

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const traineeAudioPlayerRef = useRef(null);
  const refAudioPlayerRef = useRef(null);

  // Igbo Drills State
  const [drillType, setDrillType] = useState('listen_pick');
  const [activeDrillData, setActiveDrillData] = useState(null);
  const [currentDrillIdx, setCurrentDrillIdx] = useState(0);
  const [typedInput, setTypedInput] = useState('');
  const [drillFeedback, setDrillFeedback] = useState(null);
  const [drillAnswersLog, setDrillAnswersLog] = useState([]);
  const drillStartedAtRef = useRef(Date.now());
  const [phraseTokens, setPhraseTokens] = useState([]);
  const [selectedTokens, setSelectedTokens] = useState([]);
  const typedInputRef = useRef(null);

  // Personal Igbo SM-2 SRS Deck State
  const [igboSrsQueue, setIgboSrsQueue] = useState({ due: [], dueCount: 0, totalSaved: 0, all: [] });
  const [isLoadingIgboSrs, setIsLoadingIgboSrs] = useState(false);
  const [igboSrsIdx, setIgboSrsIdx] = useState(0);
  const [igboSrsReveal, setIgboSrsReveal] = useState(false);

  // Add Item Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    igbo: '',
    english: '',
    level: 1,
    type: 'phrase',
    notes: '',
  });

  // --- FRENCH DICTATION STATE ---
  const [frenchSentences, setFrenchSentences] = useState([]);
  const [currentFrenchIdx, setCurrentFrenchIdx] = useState(0);
  const [dictationSubMode, setDictationSubMode] = useState('story');
  const [dictationLevel, setDictationLevel] = useState(2);
  const [frenchStories, setFrenchStories] = useState([]);
  const [currentStoryIdx, setCurrentStoryIdx] = useState(0);
  const [isLoadingStories, setIsLoadingStories] = useState(false);
  const [isEvaluatingDictation, setIsEvaluatingDictation] = useState(false);
  const [hasFrenchTtsVoice, setHasFrenchTtsVoice] = useState(true);
  const [frAudioStatus, setFrAudioStatus] = useState('idle'); // idle | playing_normal | playing_slow
  const [showDictationMeaning, setShowDictationMeaning] = useState(false); // collapsed by default
  const [frenchInput, setFrenchInput] = useState('');
  const [frenchFeedback, setFrenchFeedback] = useState(null);
  const frenchInputRef = useRef(null);
  const dictationStartedAtRef = useRef(Date.now());

  const fetchTelemetry = async () => {
    try {
      const res = await api.get('/languages/igbo/stats');
      setIgboTelemetry(res.data.data);
    } catch (err) {
      console.warn('Failed to load Igbo stats:', err);
    }
  };

  const fetchItems = async (level = activeIgboLevel) => {
    setIsLoadingItems(true);
    try {
      const res = await api.get(`/languages/igbo/items?level=${level}&limit=100`);
      const items = res.data.data.items || [];
      setIgboItems(items);
      if (items.length > 0 && !selectedShadowItem) {
        setSelectedShadowItem(items[0]);
      }
    } catch {
      toast.error('Failed to load Igbo vocabulary.');
    } finally {
      setIsLoadingItems(false);
    }
  };

  const fetchFrenchSentences = async () => {
    try {
      const res = await api.get('/languages/french/dictation/sentences');
      setFrenchSentences(res.data.data || []);
    } catch (err) {
      console.warn('Failed to load French sentences:', err);
    }
  };

  const fetchFrenchStories = async (lvl = dictationLevel, refresh = false) => {
    setIsLoadingStories(true);
    try {
      const res = await api.get(
        `/languages/french/dictation/stories?level=${lvl}&refresh=${refresh}`
      );
      setFrenchStories(res.data.data || []);
      setCurrentStoryIdx(0);
      setFrenchFeedback(null);
      setFrenchInput('');
      setShowDictationMeaning(false);
      dictationStartedAtRef.current = Date.now();
    } catch (err) {
      console.warn('Failed to load French story dictation:', err);
    } finally {
      setIsLoadingStories(false);
    }
  };

  const fetchIgboSrs = async () => {
    setIsLoadingIgboSrs(true);
    try {
      const res = await api.get('/languages/srs/due?language=igbo');
      setIgboSrsQueue(res.data.data || { due: [], dueCount: 0, totalSaved: 0, all: [] });
      setIgboSrsIdx(0);
      setIgboSrsReveal(false);
    } catch {
      // non-fatal
    } finally {
      setIsLoadingIgboSrs(false);
    }
  };

  const startIgboDrill = async (type = drillType) => {
    setDrillType(type);
    setCurrentDrillIdx(0);
    setDrillFeedback(null);
    setDrillAnswersLog([]);
    drillStartedAtRef.current = Date.now();
    setTypedInput('');
    setSelectedTokens([]);

    try {
      let endpoint = `/languages/igbo/drills/listen-pick?level=${activeIgboLevel}`;
      if (type === 'typed') endpoint = `/languages/igbo/drills/typed?level=${activeIgboLevel}`;
      if (type === 'phrase_builder')
        endpoint = `/languages/igbo/drills/phrase-builder?level=${activeIgboLevel}`;

      const res = await api.get(endpoint);
      setActiveDrillData(res.data.data);

      if (type === 'phrase_builder' && res.data.data.questions?.[0]) {
        setPhraseTokens([...res.data.data.questions[0].scrambledTokens]);
      }
    } catch {
      toast.error('Failed to initialize drill chamber.');
    }
  };

  useEffect(() => {
    if (togglesSaving) return;
    if (igboEnabled) {
      fetchTelemetry();
      fetchItems(activeIgboLevel);
      fetchIgboSrs();
      if (igboMode === 'drills') {
        startIgboDrill(drillType);
      }
    }
    if (frenchEnabled) {
      fetchFrenchSentences();
    }
  }, [activeIgboLevel, igboEnabled, frenchEnabled, togglesSaving]);

  useEffect(() => {
    if (!togglesSaving && frenchEnabled) {
      fetchFrenchStories(dictationLevel, false);
    }
  }, [dictationLevel, frenchEnabled, togglesSaving]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setHasFrenchTtsVoice(false);
      return;
    }
    const checkVoices = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      setHasFrenchTtsVoice(voices.some((v) => v.lang?.toLowerCase().startsWith('fr')));
    };
    checkVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', checkVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', checkVoices);
    };
  }, []);

  const handleAddIgboItemToSrs = async (item) => {
    if (!item?.igbo) return;
    try {
      await api.post('/languages/srs/missed', {
        language: 'igbo',
        word: item.igbo,
        translation: item.english || '',
        meaning: item.english || '',
        exampleSentence: item.notes || '',
        errorType: 'manual',
        source: 'vocabulary_bank',
      });
      toast.success(`Added "${item.igbo}" to Personal Igbo SRS Deck.`);
      fetchIgboSrs();
    } catch (err) {
      toast.error(err.message || 'Could not add Igbo item to SRS.');
    }
  };

  const handleReviewIgboSrs = async (cardId, quality) => {
    try {
      await api.post(`/languages/srs/${cardId}/review`, {
        passed: quality >= 3,
        quality,
      });
      toast.success(quality >= 3 ? 'SRS interval extended.' : 'Card queued for near-term review.');
      await fetchIgboSrs();
    } catch (err) {
      toast.error(err.message || 'Failed to record SRS review.');
    }
  };

  const speakFrench = (text, rate = 1.0) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
      setHasFrenchTtsVoice(false);
      setFrAudioStatus('idle');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'fr-FR';
      utterance.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const frVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('fr'));
      setHasFrenchTtsVoice(Boolean(frVoice));
      if (frVoice) utterance.voice = frVoice;
      setFrAudioStatus(rate < 1 ? 'playing_slow' : 'playing_normal');
      utterance.onend = () => setFrAudioStatus('idle');
      utterance.onerror = () => setFrAudioStatus('idle');
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      setFrAudioStatus('idle');
      console.warn('SpeechSynthesis error:', e);
    }
  };

  const stopFrenchAudio = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setFrAudioStatus('idle');
  };

  const startRecording = async () => {
    try {
      audioChunksRef.current = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setRecordedAudioBlob(audioBlob);
        const url = URL.createObjectURL(audioBlob);
        setRecordedAudioUrl(url);
      };

      recorder.start(100);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      toast.error('Microphone access denied or unavailable.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      setIsRecording(false);
      clearInterval(recordingTimerRef.current);
    }
  };

  const handleSaveShadowing = async () => {
    if (!selectedShadowItem) return;
    setIsSubmittingRating(true);

    try {
      let uploadedAudioUrl = null;
      if (recordedAudioBlob) {
        const formData = new FormData();
        formData.append('audio', recordedAudioBlob, `shadow_${selectedShadowItem._id}.webm`);
        const uploadRes = await api.post('/languages/igbo/shadowing/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        uploadedAudioUrl = uploadRes.data.data.audioUrl;
      }

      await api.post('/languages/igbo/shadowing', {
        itemId: selectedShadowItem._id,
        rating: shadowRating,
        secondsSpoken: Math.max(3, recordingSeconds),
        audioUrl: uploadedAudioUrl,
      });

      toast.success(`Shadowing registered (Self-Rating: ${shadowRating}/5).`);
      fetchTelemetry();
      fetchIgboSrs();
      setRecordedAudioBlob(null);
      setRecordedAudioUrl(null);
      setRecordingSeconds(0);
    } catch (err) {
      toast.error(err.message || 'Failed to submit shadowing evaluation.');
    } finally {
      setIsSubmittingRating(false);
    }
  };

  const toggleVerified = async (item) => {
    try {
      const res = await api.patch(`/languages/igbo/items/${item._id}`, {
        verified: !item.verified,
      });
      setIgboItems((prev) => prev.map((i) => (i._id === item._id ? res.data.data : i)));
      toast.success(res.data.data.verified ? 'Item marked verified.' : 'Item flagged unverified.');
    } catch {
      toast.error('Failed to update verified status.');
    }
  };

  const handleCreateItem = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/languages/igbo/items', newItemForm);
      setIgboItems((prev) => [res.data.data, ...prev]);
      setShowAddModal(false);
      setNewItemForm({ igbo: '', english: '', level: activeIgboLevel, type: 'phrase', notes: '' });
      toast.success('Igbo vocabulary item saved (marked Unverified).');
    } catch (err) {
      toast.error(err.message || 'Failed to create item.');
    }
  };

  const handleEvaluateTypedIgbo = async () => {
    const q = activeDrillData?.questions[currentDrillIdx];
    if (!q) return;

    try {
      const res = await api.post('/languages/igbo/drills/typed/evaluate', {
        submitted: typedInput,
        expected: q.expectedIgbo,
        english: q.promptEnglish || '',
        notes: q.notes || '',
      });

      const evalData = res.data.data;
      setDrillFeedback(evalData);
      setDrillAnswersLog((prev) => [
        ...prev.filter((entry) => entry.id !== q.id),
        {
          id: q.id,
          itemId: q.itemId,
          prompt: q.promptEnglish,
          promptEnglish: q.promptEnglish,
          expectedAnswer: q.expectedIgbo,
          expectedIgbo: q.expectedIgbo,
          submittedAnswer: typedInput,
          isCorrect: Boolean(evalData.isCorrect),
          tonesMissing: Boolean(evalData.tonesMissing),
          notes: q.notes || '',
        },
      ]);
      if (!evalData.isCorrect || evalData.tonesMissing) {
        fetchIgboSrs();
      }
    } catch {
      toast.error('Evaluation failed');
    }
  };

  const recordNonTypedDrillResult = (q, submittedAnswer, isCorrect) => {
    if (!q) return;
    setDrillAnswersLog((prev) => [
      ...prev.filter((entry) => entry.id !== q.id),
      {
        id: q.id,
        itemId: q.itemId,
        prompt: q.igboText || q.english || q.promptEnglish || 'Igbo prompt',
        igboText: q.igboText,
        correctEnglish: q.correctEnglish,
        expectedSentence: q.expectedSentence,
        english: q.english,
        expectedAnswer: q.correctEnglish || q.expectedSentence || q.expectedIgbo,
        submittedAnswer,
        isCorrect: Boolean(isCorrect),
        notes: q.notes || '',
      },
    ]);
  };

  const handleSubmitCompletedIgboDrill = async (finalLog) => {
    const questionsPayload = finalLog?.length ? finalLog : drillAnswersLog;
    if (!questionsPayload.length) return;
    try {
      const durationMs = Math.max(1000, Date.now() - (drillStartedAtRef.current || Date.now()));
      await api.post('/languages/igbo/drills/submit', {
        level: activeIgboLevel,
        drillType,
        questions: questionsPayload,
        durationMs,
      });
      fetchTelemetry();
      fetchIgboSrs();
    } catch {
      // non-fatal
    }
  };

  const handleCheckFrenchDictation = async () => {
    const activeTarget =
      dictationSubMode === 'story'
        ? frenchStories[currentStoryIdx]
        : frenchSentences[currentFrenchIdx];
    if (!activeTarget?.french) return;

    setIsEvaluatingDictation(true);
    try {
      const durationSec = Math.max(
        1,
        Math.round((Date.now() - (dictationStartedAtRef.current || Date.now())) / 1000)
      );
      const res = await api.post('/languages/french/dictation/evaluate', {
        submittedText: frenchInput,
        expectedText: activeTarget.french,
        title: activeTarget.title || activeTarget.english || 'French Dictation',
        mode: dictationSubMode === 'story' ? 'story_dictation' : 'sentence_dictation',
        level: activeTarget.level || dictationLevel,
        durationSec,
      });

      const data = res.data.data;
      setFrenchFeedback({
        ...data,
        expected: activeTarget.french,
        isCorrect: data.accuracy === 1,
        message:
          data.accuracy === 1
            ? 'Parfait ! Orthographe et accents 100% exacts.'
            : `${data.exactCount}/${data.totalWords} exact • ${data.accentErrorCount} accent error(s) • ${data.wrongCount} missed/wrong`,
      });
      if (data.queuedToSrsCount > 0) {
        toast.info(`${data.queuedToSrsCount} missed word(s) added to French SM-2 SRS Deck.`);
      }
    } catch (err) {
      toast.error(err.message || 'Dictation verification failed.');
    } finally {
      setIsEvaluatingDictation(false);
    }
  };

  const insertDiacritic = (char) => {
    setTypedInput((prev) => prev + char);
    typedInputRef.current?.focus();
  };

  const insertFrenchAccent = (char) => {
    setFrenchInput((prev) => prev + char);
    frenchInputRef.current?.focus();
  };

  const allSubmodesOff = !igboEnabled && !anyFrenchModeEnabled && !englishEnabled;

  return (
    <div data-testid="languages-page" className="space-y-5 animate-fade-in min-w-0 max-w-full overflow-x-hidden">
      {/* Unified Workspace Header */}
      <div className="p-4 sm:p-5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Languages
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              Offline-ready spelling, audio dictation, French composition, and tonal Igbo speaking practice.
            </p>
          </div>

          {/* Equal-width Language Switcher (zero flags / emojis) */}
          <div className="grid grid-flow-col auto-cols-fr gap-1.5 p-1 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] w-full sm:w-auto">
            {igboEnabled && (
              <button
                type="button"
                data-testid="lang-tab-ig"
                aria-pressed={subTrack === 'ig'}
                onClick={() => handleSelectLanguage('ig')}
                className={`min-h-[44px] flex items-center justify-center px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  subTrack === 'ig'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>Asụsụ Ịgbò</span>
              </button>
            )}
            {anyFrenchModeEnabled && (
              <button
                type="button"
                data-testid="lang-tab-fr"
                aria-pressed={subTrack === 'fr'}
                onClick={() => handleSelectLanguage('fr')}
                className={`min-h-[44px] flex items-center justify-center px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  subTrack === 'fr'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>Français</span>
              </button>
            )}
            {englishEnabled && (
              <button
                type="button"
                data-testid="lang-tab-en"
                aria-pressed={subTrack === 'en'}
                onClick={() => handleSelectLanguage('en')}
                className={`min-h-[44px] flex items-center justify-center px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  subTrack === 'en'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>English</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Secondary Mode Strip (Fix O7: smooth horizontal scroll, zero awkward wrapping, zero emojis) */}
        {subTrack === 'fr' && (anyFrenchModeEnabled || searchParams.get('mode') === 'write') && (
          <div className="pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] w-full sm:w-fit max-w-full">
              {frenchEnabled && (
                <>
                  <button
                    type="button"
                    data-testid="fr-mode-spelling"
                    aria-pressed={frenchMode === 'spelling'}
                    onClick={() => handleSelectFrenchMode('spelling')}
                    className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                      frenchMode === 'spelling'
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Zap className="w-4 h-4 shrink-0" />
                    <span>Spelling &amp; SRS</span>
                  </button>
                  <button
                    type="button"
                    data-testid="fr-mode-dictation"
                    aria-pressed={frenchMode === 'dictation'}
                    onClick={() => handleSelectFrenchMode('dictation')}
                    className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                      frenchMode === 'dictation'
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Headphones className="w-4 h-4 shrink-0" />
                    <span>
                      Dictation<span className="sr-only"> Mode</span>
                    </span>
                  </button>
                </>
              )}
              {(writeEnabled || (searchParams.get('lang') === 'fr' && searchParams.get('mode') === 'write')) && (
                <button
                  type="button"
                  data-testid="fr-mode-write"
                  aria-pressed={frenchMode === 'write'}
                  onClick={() => handleSelectFrenchMode('write')}
                  className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                    frenchMode === 'write'
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <PenLine className="w-4 h-4 shrink-0" />
                  <span>Write</span>
                </button>
              )}
              {frenchEnabled && (
                <button
                  type="button"
                  data-testid="fr-mode-catalogue"
                  aria-pressed={frenchMode === 'catalogue'}
                  onClick={() => handleSelectFrenchMode('catalogue')}
                  className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                    frenchMode === 'catalogue'
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Catalogue</span>
                </button>
              )}
            </div>
          </div>
        )}

        {subTrack === 'en' && englishEnabled && (
          <div className="pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] w-full sm:w-fit max-w-full">
              <button
                type="button"
                data-testid="en-mode-spelling"
                aria-pressed={englishMode === 'spelling'}
                onClick={() => handleSelectEnglishMode('spelling')}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  englishMode === 'spelling'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Zap className="w-4 h-4 shrink-0" />
                <span>Spelling &amp; SRS</span>
              </button>
              <button
                type="button"
                data-testid="en-mode-catalogue"
                aria-pressed={englishMode === 'catalogue'}
                onClick={() => handleSelectEnglishMode('catalogue')}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  englishMode === 'catalogue'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Catalogue</span>
              </button>
            </div>
          </div>
        )}

        {subTrack === 'ig' && igboEnabled && (
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-[12px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] max-w-full">
              <button
                type="button"
                data-testid="ig-mode-shadowing"
                aria-pressed={igboMode === 'shadowing'}
                onClick={() => {
                  clearQueryParamsIfPresent();
                  setIgboMode('shadowing');
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  igboMode === 'shadowing'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Mic className="w-4 h-4 shrink-0" />
                <span>Shadowing</span>
              </button>
              <button
                type="button"
                data-testid="ig-mode-drills"
                aria-pressed={igboMode === 'drills'}
                onClick={() => {
                  clearQueryParamsIfPresent();
                  setIgboMode('drills');
                  startIgboDrill('listen_pick');
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  igboMode === 'drills'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>Drills</span>
              </button>
              <button
                type="button"
                data-testid="ig-mode-bank"
                aria-pressed={igboMode === 'bank'}
                onClick={() => {
                  clearQueryParamsIfPresent();
                  setIgboMode('bank');
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  igboMode === 'bank'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>
                  <span className="sr-only">Vocabulary </span>Bank ({igboItems.length})
                </span>
              </button>
              <button
                type="button"
                data-testid="ig-mode-srs"
                aria-pressed={igboMode === 'srs'}
                onClick={() => {
                  clearQueryParamsIfPresent();
                  setIgboMode('srs');
                  fetchIgboSrs();
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                  igboMode === 'srs'
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Brain className="w-4 h-4 shrink-0" />
                <span>
                  <span className="sr-only">Personal Igbo </span>SRS ({igboSrsQueue.dueCount} due)
                </span>
              </button>
              {igboStudioEnabled && (
                <button
                  type="button"
                  data-testid="ig-mode-studio"
                  aria-pressed={igboMode === 'studio'}
                  onClick={() => {
                    clearQueryParamsIfPresent();
                    setIgboMode('studio');
                  }}
                  className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-colors ${
                    igboMode === 'studio'
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold shadow-[var(--shadow-sm)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>Igbo Studio</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-xs font-mono">
              {IGBO_LEVELS.map((lvl) => (
                <button
                  key={lvl.level}
                  type="button"
                  title={lvl.name}
                  onClick={() => setActiveIgboLevel(lvl.level)}
                  className={`min-h-[44px] min-w-[44px] rounded-[10px] text-xs font-semibold tabular-nums transition-colors ${
                    activeIgboLevel === lvl.level
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                      : 'bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  L{lvl.level}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {allSubmodesOff && !(searchParams.get('lang') === 'fr' && searchParams.get('mode') === 'write') && (
        <div
          data-testid="languages-all-submodes-disabled"
          className="p-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3"
        >
          <p className="font-display text-base font-semibold text-[var(--text-primary)]">
            All language sub-modes are currently turned off.
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            Turn on Igbo, Français, French Writing Studio, or English in Settings to resume practice here.
          </p>
          <Link
            to="/settings"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
          >
            Open Settings
          </Link>
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-TRACK 1: ASỤSỤ ỊGBÒ (SPEAKING & TONES) */}
      {/* ========================================================= */}
      {subTrack === 'ig' && igboEnabled && (
        <div className="space-y-4">
          {/* Telemetry Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-xs text-[var(--text-tertiary)] block">
                Minutes Spoken
              </span>
              <span className="font-mono tabular-nums text-xl font-bold text-[var(--text-primary)] mt-1 block">
                {igboTelemetry.minutesSpoken}m
              </span>
            </div>

            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-xs text-[var(--text-tertiary)] block">
                Phrases Mastered
              </span>
              <span className="font-mono tabular-nums text-xl font-bold text-[var(--text-primary)] mt-1 block">
                {igboTelemetry.phrasesMastered}
              </span>
            </div>

            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-xs text-[var(--text-tertiary)] block">
                Igbo Streak
              </span>
              <span className="font-mono tabular-nums text-xl font-bold text-[var(--accent)] mt-1 flex items-center gap-1">
                <Flame className="w-4 h-4 fill-current" />
                <span>{igboTelemetry.streak}d</span>
              </span>
            </div>

            <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-xs text-[var(--text-tertiary)] block">
                Items Due
              </span>
              <span className="font-mono tabular-nums text-xl font-bold text-[var(--text-primary)] mt-1 block">
                {igboTelemetry.itemsDueForReview}
              </span>
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--info-soft)] text-[var(--text-primary)] text-xs sm:text-sm">
            <button
              type="button"
              onClick={() => setShowPitchNote((v) => !v)}
              className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between text-left font-semibold text-xs sm:text-sm text-[var(--info)]"
            >
              <span className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Native Audio &amp; Pitch Constraint</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform shrink-0 ${showPitchNote ? 'rotate-180' : ''}`}
              />
            </button>
            {showPitchNote && (
              <p className="px-4 pb-3.5 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-subtle)] pt-2.5">
                Igbo is a tone language (High, Low, Downstep). Browser speech synthesis cannot
                correctly evaluate or synthesize Igbo tonal inflections. We use native reference
                audio, browser recording comparisons, and self-evaluated pitch ratings (1-5) to feed
                the SuperMemo-2 adaptive engine honestly.
              </p>
            )}
          </div>

          {/* MODE 1: SHADOWING PRACTICE */}
          {igboMode === 'shadowing' && selectedShadowItem && (
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono text-[var(--text-secondary)]">
                      Shadowing · Level {selectedShadowItem.level} ({selectedShadowItem.type})
                    </span>
                    {!selectedShadowItem.verified ? (
                      <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--border-subtle)]">
                        Unverified<span className="sr-only"> — Verify with Native Speaker</span>
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--success-soft)] text-[var(--success)] border border-[var(--border-subtle)]">
                        Verified
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAddIgboItemToSrs(selectedShadowItem)}
                      className="min-h-[44px] px-3 py-1.5 rounded-[10px] text-xs font-semibold border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--accent)] hover:border-[var(--border-strong)] transition-colors"
                    >
                      + Personal SRS
                    </button>
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] mt-2">
                    {selectedShadowItem.igbo}
                  </h2>
                  <p className="text-sm sm:text-base font-medium text-[var(--success)] mt-1">
                    &ldquo;{selectedShadowItem.english}&rdquo;
                  </p>
                  {selectedShadowItem.notes && (
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                      Note: {selectedShadowItem.notes}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!igboItems.length) return;
                    const nextIdx =
                      (igboItems.findIndex((i) => i._id === selectedShadowItem._id) + 1) %
                      igboItems.length;
                    setSelectedShadowItem(igboItems[nextIdx]);
                    setRecordedAudioBlob(null);
                    setRecordedAudioUrl(null);
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] flex items-center gap-1 shrink-0"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
                  <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                    1. Reference Native Audio
                  </span>
                  {selectedShadowItem.audioUrl ? (
                    <audio
                      ref={refAudioPlayerRef}
                      src={selectedShadowItem.audioUrl}
                      controls
                      className="w-full h-11"
                    />
                  ) : (
                    <div className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--warning-soft)] text-[var(--warning)] text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>No reference audio recorded yet for this item.</span>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                      2. Your Shadowing Attempt
                    </span>
                    {isRecording && (
                      <span className="text-xs font-semibold text-[var(--danger)] flex items-center gap-1.5 animate-pulse">
                        <span className="w-2 h-2 rounded-full bg-[var(--danger)] inline-block" />
                        Recording ({recordingSeconds}s)...
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="min-h-[44px] py-2 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors"
                      >
                        <Mic className="w-4 h-4 shrink-0" />
                        <span>Record</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="min-h-[44px] py-2 px-4 rounded-[10px] bg-[var(--danger)] text-[var(--accent-fg)] font-semibold text-xs sm:text-sm flex items-center gap-1.5 animate-pulse"
                      >
                        <Square className="w-4 h-4 fill-current shrink-0" />
                        <span>Stop</span>
                      </button>
                    )}

                    {recordedAudioUrl && (
                      <audio
                        ref={traineeAudioPlayerRef}
                        src={recordedAudioUrl}
                        controls
                        className="flex-1 h-11 min-w-[160px]"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3">
                <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                  3. Self-Rating on Tone &amp; Fluency (SM-2)
                </span>
                <div className="grid grid-cols-5 gap-2 text-xs">
                  {[
                    { val: 1, label: 'Struggling' },
                    { val: 2, label: 'Approx.' },
                    { val: 3, label: 'Good' },
                    { val: 4, label: 'Confident' },
                    { val: 5, label: 'Native' },
                  ].map((rate) => (
                    <button
                      key={rate.val}
                      type="button"
                      onClick={() => setShadowRating(rate.val)}
                      className={`min-h-[52px] p-2 rounded-[10px] border text-center transition-colors ${
                        shadowRating === rate.val
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span className="block font-mono font-bold text-sm tabular-nums">{rate.val}</span>
                      <span className="text-xs block truncate">{rate.label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={isSubmittingRating}
                    onClick={handleSaveShadowing}
                    className="min-h-[44px] py-2 px-5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] font-semibold text-sm flex items-center gap-2 transition-colors"
                  >
                    <span>Commit Evaluation</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODE 2: IGBO CRUCIBLE DRILLS */}
          {igboMode === 'drills' && (
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4">
              <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3 text-xs sm:text-sm overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => startIgboDrill('listen_pick')}
                  className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-[10px] font-medium transition-colors ${
                    drillType === 'listen_pick'
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-inset)]'
                  }`}
                >
                  1. Listen &amp; Pick
                </button>
                <button
                  type="button"
                  onClick={() => startIgboDrill('typed')}
                  className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-[10px] font-medium transition-colors ${
                    drillType === 'typed'
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-inset)]'
                  }`}
                >
                  2. Typed Igbo
                </button>
                <button
                  type="button"
                  onClick={() => startIgboDrill('phrase_builder')}
                  className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-[10px] font-medium transition-colors ${
                    drillType === 'phrase_builder'
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-inset)]'
                  }`}
                >
                  3. Phrase Builder
                </button>
              </div>

              {activeDrillData && activeDrillData.questions[currentDrillIdx] && (
                <div className="space-y-4 max-w-xl mx-auto py-2">
                  <div className="text-center space-y-2.5">
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-[var(--text-tertiary)] tabular-nums">
                        Question {currentDrillIdx + 1} of {activeDrillData.questions.length}
                      </span>
                      {!activeDrillData.questions[currentDrillIdx].verified ? (
                        <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--warning-soft)] text-[var(--warning)]">
                          Unverified<span className="sr-only"> — Verify with Native Speaker</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--success-soft)] text-[var(--success)]">
                          Verified
                        </span>
                      )}
                    </div>

                    {drillType === 'listen_pick' && (
                      <div className="space-y-3.5">
                        <div className="w-12 h-12 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto border border-[var(--border-subtle)]">
                          <Volume2 className="w-6 h-6" />
                        </div>
                        <div className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                          &ldquo;{activeDrillData.questions[currentDrillIdx].igboText}&rdquo;
                        </div>
                        {activeDrillData.questions[currentDrillIdx].audioUrl ? (
                          <audio
                            src={activeDrillData.questions[currentDrillIdx].audioUrl}
                            controls
                            className="mx-auto"
                          />
                        ) : (
                          <span className="text-xs text-[var(--warning)] font-medium block">
                            No recorded reference audio yet
                          </span>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                          {activeDrillData.questions[currentDrillIdx].choices.map((choice, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                const q = activeDrillData.questions[currentDrillIdx];
                                const isCorrect = choice === q.correctEnglish;
                                recordNonTypedDrillResult(q, choice, isCorrect);
                                setDrillFeedback({
                                  isCorrect,
                                  feedback: isCorrect
                                    ? 'Correct meaning!'
                                    : `Discrepancy. Correct: "${q.correctEnglish}"`,
                                });
                              }}
                              className="min-h-[48px] p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-left text-sm font-medium text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors"
                            >
                              {choice}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {drillType === 'typed' && (
                      <div className="space-y-3.5">
                        <div className="font-display text-xl font-semibold text-[var(--text-primary)]">
                          &ldquo;{activeDrillData.questions[currentDrillIdx].promptEnglish}&rdquo;
                        </div>

                        <input
                          ref={typedInputRef}
                          type="text"
                          value={typedInput}
                          onChange={(e) => setTypedInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleEvaluateTypedIgbo();
                          }}
                          placeholder="Type Igbo text with tones..."
                          className="w-full min-h-[48px] text-center px-3.5 py-2.5 text-base font-medium rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] font-mono focus:border-[var(--accent)] outline-none"
                        />

                        {/* Symmetric 7x2 Diacritic Pad */}
                        <div className="grid grid-cols-7 gap-1.5 max-w-sm mx-auto">
                          {IGBO_DIACRITICS.map((char) => (
                            <button
                              key={char}
                              type="button"
                              onClick={() => insertDiacritic(char)}
                              className="min-h-[44px] min-w-[44px] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-semibold text-base transition-colors"
                            >
                              {char}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={handleEvaluateTypedIgbo}
                          className="min-h-[44px] py-2 px-5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm transition-colors"
                        >
                          Verify Answer
                        </button>
                      </div>
                    )}

                    {drillType === 'phrase_builder' && (
                      <div className="space-y-3.5">
                        <div className="font-display text-lg font-semibold text-[var(--text-primary)]">
                          &ldquo;{activeDrillData.questions[currentDrillIdx].english}&rdquo;
                        </div>

                        <div className="min-h-[56px] p-3 rounded-[10px] border border-dashed border-[var(--border-default)] bg-[var(--bg-inset)] flex items-center justify-center gap-2 flex-wrap">
                          {selectedTokens.length === 0 ? (
                            <span className="text-xs text-[var(--text-tertiary)] italic">
                              Tap words below in order...
                            </span>
                          ) : (
                            selectedTokens.map((tok, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => {
                                  setSelectedTokens((prev) => prev.filter((_, idx) => idx !== i));
                                  setPhraseTokens((prev) => [...prev, tok]);
                                }}
                                className="min-h-[44px] px-3 py-1.5 rounded-[8px] bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold text-xs sm:text-sm"
                              >
                                {tok} ×
                              </button>
                            ))
                          )}
                        </div>

                        <div className="flex items-center justify-center gap-2 flex-wrap">
                          {phraseTokens.map((tok, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                setSelectedTokens((prev) => [...prev, tok]);
                                setPhraseTokens((prev) => prev.filter((_, idx) => idx !== i));
                              }}
                              className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium text-xs sm:text-sm hover:border-[var(--accent)] transition-colors"
                            >
                              {tok}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const q = activeDrillData.questions[currentDrillIdx];
                            const assembledText = selectedTokens.join(' ').trim();
                            const isCorrect =
                              assembledText.toLowerCase() ===
                              q.expectedTokens.join(' ').trim().toLowerCase();
                            recordNonTypedDrillResult(q, assembledText, isCorrect);
                            setDrillFeedback({
                              isCorrect,
                              feedback: isCorrect
                                ? 'Flawless phrase assembly!'
                                : `Incorrect order. Target: "${q.expectedSentence}"`,
                            });
                          }}
                          className="min-h-[44px] py-2 px-5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm transition-colors"
                        >
                          Verify Phrase
                        </button>
                      </div>
                    )}

                    {drillFeedback && (
                      <div
                        className={`p-4 rounded-[12px] border text-xs sm:text-sm text-left ${
                          drillFeedback.isCorrect
                            ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                            : 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-semibold mb-1">
                          {drillFeedback.isCorrect ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 shrink-0" />
                          )}
                          <span>
                            {drillFeedback.isCorrect
                              ? drillFeedback.tonesMissing
                                ? 'Accepted (Tones Missing)'
                                : 'Correct!'
                              : 'Discrepancy'}
                          </span>
                        </div>
                        <p className="text-[var(--text-primary)]">{drillFeedback.feedback}</p>
                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            onClick={async () => {
                              if (currentDrillIdx + 1 < activeDrillData.questions.length) {
                                const nextIdx = currentDrillIdx + 1;
                                setCurrentDrillIdx(nextIdx);
                                setDrillFeedback(null);
                                setTypedInput('');
                                setSelectedTokens([]);
                                if (
                                  drillType === 'phrase_builder' &&
                                  activeDrillData.questions[nextIdx]
                                ) {
                                  setPhraseTokens([
                                    ...activeDrillData.questions[nextIdx].scrambledTokens,
                                  ]);
                                }
                              } else {
                                await handleSubmitCompletedIgboDrill(drillAnswersLog);
                                toast.success('Drill completed & weak items queued for SRS.');
                                startIgboDrill(drillType);
                              }
                            }}
                            className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs sm:text-sm"
                          >
                            Next Question →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MODE 3: VOCABULARY BANK */}
          {igboMode === 'bank' && (
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-3.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="font-display font-semibold text-base text-[var(--text-primary)]">
                    Level {activeIgboLevel} Vocabulary Bank
                  </h3>
                  <span className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    Add entries or queue phrases to your Personal SRS deck.
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="min-h-[44px] py-2 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs sm:text-sm flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Add Item</span>
                </button>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {isLoadingItems ? (
                  <p className="py-8 text-center text-sm text-[var(--text-secondary)]">Loading items...</p>
                ) : (
                  igboItems.map((item) => (
                    <div key={item._id} className="py-3 flex items-center justify-between gap-2 text-xs sm:text-sm flex-wrap">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--text-primary)]">{item.igbo}</span>
                          {!item.verified ? (
                            <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--warning-soft)] text-[var(--warning)]">
                              Unverified<span className="sr-only"> — Verify with Native Speaker</span>
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-[6px] text-xs font-medium bg-[var(--success-soft)] text-[var(--success)]">
                              Verified
                            </span>
                          )}
                          <span className="text-xs text-[var(--text-tertiary)] capitalize">[{item.type}]</span>
                        </div>
                        <p className="text-[var(--text-secondary)]">&ldquo;{item.english}&rdquo;</p>
                      </div>

                      <div className="flex items-center gap-2">
                        {item.audioUrl && (
                          <button
                            type="button"
                            onClick={() => new Audio(item.audioUrl).play()}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent)]"
                            title="Play Reference Audio"
                            aria-label="Play Reference Audio"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAddIgboItemToSrs(item)}
                          className="min-h-[44px] px-3 py-1.5 rounded-[10px] text-xs font-semibold border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--accent)] hover:border-[var(--border-strong)]"
                        >
                          + Personal SRS
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleVerified(item)}
                          className="min-h-[44px] px-3 py-1.5 rounded-[10px] text-xs font-medium border border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        >
                          {item.verified ? 'Mark Unverified' : 'Mark Verified'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* MODE 4: PERSONAL IGBO SM-2 SRS DECK */}
          {igboMode === 'srs' && (
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-base text-[var(--text-primary)] flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Personal Igbo SM-2 SRS Deck</span>
                </h3>
                <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                  <span className="px-2.5 py-0.5 rounded-[6px] bg-[var(--success-soft)] text-[var(--success)] font-semibold">
                    {igboSrsQueue.dueCount} Due Now
                  </span>
                  <span className="px-2.5 py-0.5 rounded-[6px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-semibold">
                    {igboSrsQueue.totalSaved} Saved
                  </span>
                </div>
              </div>

              {isLoadingIgboSrs ? (
                <div className="py-8 text-center text-sm text-[var(--text-secondary)]">
                  Loading Personal Igbo SRS queue...
                </div>
              ) : igboSrsQueue.due.length > 0 && igboSrsQueue.due[igboSrsIdx] ? (
                <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-[var(--text-secondary)]">
                    <span className="tabular-nums">Card {igboSrsIdx + 1} of {igboSrsQueue.due.length}</span>
                    <span className="capitalize px-2.5 py-0.5 rounded-[6px] bg-[var(--warning-soft)] text-[var(--warning)] font-semibold">
                      {igboSrsQueue.due[igboSrsIdx].errorType || 'review'}
                    </span>
                  </div>

                  <div className="text-center py-2 space-y-1">
                    <div className="font-display text-xl font-semibold text-[var(--text-primary)]">
                      &ldquo;{igboSrsQueue.due[igboSrsIdx].translation || igboSrsQueue.due[igboSrsIdx].meaning || igboSrsQueue.due[igboSrsIdx].word}&rdquo;
                    </div>
                  </div>

                  {!igboSrsReveal ? (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setIgboSrsReveal(true)}
                        className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm transition-colors"
                      >
                        Reveal Igbo &amp; Tone Breakdown
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3.5 border-t border-[var(--border-subtle)] pt-3.5">
                      <div className="text-center space-y-1">
                        <div className="text-2xl font-bold font-mono text-[var(--success)]">
                          {igboSrsQueue.due[igboSrsIdx].word}
                        </div>
                        {igboSrsQueue.due[igboSrsIdx].spellingBreakdown && (
                          <div className="text-xs sm:text-sm font-mono text-[var(--text-secondary)]">
                            {igboSrsQueue.due[igboSrsIdx].spellingBreakdown}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { label: 'Again (1d)', quality: 1, cls: 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]' },
                          { label: 'Hard', quality: 3, cls: 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]' },
                          { label: 'Good', quality: 4, cls: 'bg-[var(--success-soft)] text-[var(--success)] border-[var(--success-border)]' },
                          { label: 'Easy', quality: 5, cls: 'bg-[var(--info-soft)] text-[var(--info)] border-[var(--info-border)]' },
                        ].map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={() => handleReviewIgboSrs(igboSrsQueue.due[igboSrsIdx]._id, btn.quality)}
                            className={`min-h-[44px] py-2 px-3 rounded-[10px] border font-semibold text-xs sm:text-sm ${btn.cls}`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-8 text-center space-y-2 rounded-[12px] border border-dashed border-[var(--border-default)]">
                  <CheckCircle2 className="w-6 h-6 text-[var(--success)] mx-auto" />
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {igboSrsQueue.totalSaved > 0
                      ? 'All saved Igbo SRS cards reviewed for now!'
                      : 'No personal Igbo SRS cards yet.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {igboMode === 'studio' && igboStudioEnabled && (
            <Suspense
              fallback={
                <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
                  Loading Igbo Studio...
                </div>
              }
            >
              <IgboStudioPanel />
            </Suspense>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-TRACK 2: FRANÇAIS (SPELLING, DICTATION, WRITE, CATALOGUE) */}
      {/* ========================================================= */}
      {subTrack === 'fr' && (
        <div className="space-y-4">
          {frenchMode === 'write' && <FrenchWritingStudio />}

          {frenchMode === 'dictation' && frenchEnabled && (
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-[var(--shadow-sm)] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
                    {dictationSubMode === 'story'
                      ? 'Long Story Dictation (3–6 Cohesive Sentences)'
                      : 'Single Sentence Precision Dictation'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                    Listen carefully, transcribe with exact French accents, and inspect word-level feedback.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="grid grid-cols-2 p-1 rounded-[10px] bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setDictationSubMode('story');
                        setFrenchFeedback(null);
                        setFrenchInput('');
                        setShowDictationMeaning(false);
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-[8px] font-medium transition-colors ${
                        dictationSubMode === 'story'
                          ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Story
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDictationSubMode('sentence');
                        setFrenchFeedback(null);
                        setFrenchInput('');
                        setShowDictationMeaning(false);
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-[8px] font-medium transition-colors ${
                        dictationSubMode === 'sentence'
                          ? 'bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Sentence
                    </button>
                  </div>

                  {dictationSubMode === 'story' ? (
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <div className="grid grid-cols-5 gap-1.5 w-full min-[430px]:w-auto">
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <button
                            key={`dict-lvl-${lvl}`}
                            type="button"
                            onClick={() => setDictationLevel(lvl)}
                            className={`min-h-[44px] min-w-[44px] rounded-[10px] text-xs font-mono font-semibold tabular-nums transition-colors ${
                              dictationLevel === lvl
                                ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                                : 'bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            L{lvl}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={isLoadingStories}
                        onClick={() => fetchFrenchStories(dictationLevel, true)}
                        className="w-full min-[430px]:w-auto min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isLoadingStories ? 'animate-spin' : ''}`} />
                        <span>{isLoadingStories ? 'Loading...' : 'New'}</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const next =
                          frenchSentences.length > 0
                            ? (currentFrenchIdx + 1) % frenchSentences.length
                            : 0;
                        setCurrentFrenchIdx(next);
                        setFrenchInput('');
                        setFrenchFeedback(null);
                        setShowDictationMeaning(false);
                        dictationStartedAtRef.current = Date.now();
                      }}
                      className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)]"
                    >
                      Next sentence →
                    </button>
                  )}
                </div>
              </div>

              {!hasFrenchTtsVoice && (
                <div className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--warning-soft)] text-[var(--warning)] text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    No native <code>fr-FR</code> SpeechSynthesis voice found; text diff &amp; accent grading remains active.
                  </span>
                </div>
              )}

              {(() => {
                const activeTarget =
                  dictationSubMode === 'story'
                    ? frenchStories[currentStoryIdx]
                    : frenchSentences[currentFrenchIdx];

                if (!activeTarget) {
                  return (
                    <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
                      Loading French dictation material...
                    </div>
                  );
                }

                return (
                  <div className="space-y-4 max-w-2xl mx-auto">
                    {/* Unified Audio Player Card (O6 fix: equal 3-button sizing + live playback state) */}
                    <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              frAudioStatus === 'idle'
                                ? 'bg-[var(--border-strong)]'
                                : 'bg-[var(--accent)] animate-pulse'
                            }`}
                          />
                          {frAudioStatus === 'playing_normal'
                            ? 'Playing at normal speed (1.0x)…'
                            : frAudioStatus === 'playing_slow'
                            ? 'Playing slowly (0.75x)…'
                            : 'Ready to listen'}
                        </span>
                        {activeTarget.title && (
                          <span className="text-xs font-medium text-[var(--text-primary)] truncate max-w-xs">
                            {activeTarget.title}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => speakFrench(activeTarget.french, 1.0)}
                          className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-[10px] border text-xs sm:text-sm font-semibold transition-colors ${
                            frAudioStatus === 'playing_normal'
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <Volume2 className="w-4 h-4 shrink-0" />
                          <span>
                            Play normal<span className="sr-only"> (1.0x)</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => speakFrench(activeTarget.french, 0.75)}
                          className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-[10px] border text-xs sm:text-sm font-semibold transition-colors ${
                            frAudioStatus === 'playing_slow'
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>
                            Play slow<span className="sr-only"> (0.75x)</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={stopFrenchAudio}
                          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--danger)] hover:border-[var(--danger-border)] text-xs sm:text-sm font-semibold transition-colors"
                        >
                          <Square className="w-4 h-4 shrink-0" />
                          <span>Stop</span>
                        </button>
                      </div>
                    </div>

                    {/* Collapsible English Meaning (Collapsed by default per D3 approval) */}
                    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowDictationMeaning((v) => !v)}
                        className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                      >
                        <span>
                          English meaning{activeTarget.title ? ` — ${activeTarget.title}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] shrink-0">
                          {showDictationMeaning ? 'Hide' : 'Show'}
                          <ChevronDown
                            className={`w-4 h-4 transition-transform ${
                              showDictationMeaning ? 'rotate-180' : ''
                            }`}
                          />
                        </span>
                      </button>
                      {showDictationMeaning && (
                        <div className="px-4 pb-3.5 pt-2 border-t border-[var(--border-subtle)] text-sm text-[var(--text-primary)] leading-relaxed">
                          &ldquo;{activeTarget.english}&rdquo;
                        </div>
                      )}
                    </div>

                    <textarea
                      ref={frenchInputRef}
                      rows={dictationSubMode === 'story' ? 5 : 3}
                      value={frenchInput}
                      onChange={(e) => setFrenchInput(e.target.value)}
                      placeholder={
                        dictationSubMode === 'story'
                          ? 'Transcrivez tout le paragraphe en français avec les accents exacts...'
                          : 'Tapez la phrase exacte avec les accents...'
                      }
                      className="w-full p-3.5 text-base font-medium rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] font-sans focus:border-[var(--accent)] outline-none leading-relaxed resize-y"
                    />

                    {/* Symmetric 6x2 French Accent Keypad (O6 fix: no uneven 10+2 wrap) */}
                    <div className="space-y-1.5">
                      <span className="text-xs text-[var(--text-tertiary)] block text-center">
                        Tap to insert accent
                      </span>
                      <div className="grid grid-cols-6 gap-2 max-w-md mx-auto">
                        {FRENCH_ACCENTS.map((char) => (
                          <button
                            key={char}
                            type="button"
                            onClick={() => insertFrenchAccent(char)}
                            className="min-w-[44px] min-h-[44px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-semibold text-base transition-colors"
                          >
                            {char}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Sticky Primary Action Bar (above mobile nav) */}
                    <div className="sticky bottom-20 md:bottom-4 z-10 p-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] backdrop-blur-md shadow-[var(--shadow-md)] flex justify-end">
                      <button
                        type="button"
                        disabled={isEvaluatingDictation}
                        onClick={handleCheckFrenchDictation}
                        className="w-full sm:w-auto min-h-[44px] py-2.5 px-6 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] font-semibold text-sm transition-colors"
                      >
                        {isEvaluatingDictation ? 'Evaluating Diff...' : 'Verify dictation'}
                      </button>
                    </div>

                    {frenchFeedback && (
                      <div
                        className={`p-4 rounded-[12px] border text-xs sm:text-sm text-left space-y-3 ${
                          frenchFeedback.isCorrect
                            ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                            : 'border-[var(--warning-border)] bg-[var(--bg-inset)] text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                          <span className="tabular-nums">
                            {frenchFeedback.isCorrect
                              ? '100% Exact Transcription'
                              : `${Math.round((frenchFeedback.accuracy || 0) * 100)}% Exact Accuracy`}
                          </span>
                          <span className="font-mono text-xs text-[var(--text-secondary)]">
                            {frenchFeedback.message}
                          </span>
                        </div>

                        {Array.isArray(frenchFeedback.diffs) && frenchFeedback.diffs.length > 0 && (
                          <div className="p-3.5 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-wrap gap-x-2 gap-y-2 leading-loose text-sm font-mono">
                            {frenchFeedback.diffs.map((tok) => (
                              <span key={`diff-${tok.index}`} className="inline-flex items-center gap-1.5">
                                {tok.status === 'exact' ? (
                                  <span className="underline decoration-[var(--success)] decoration-2 underline-offset-4 text-[var(--success)]">
                                    {tok.expected}
                                  </span>
                                ) : tok.status === 'accent_error' ? (
                                  <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[6px] bg-[var(--warning-soft)]">
                                    <span className="underline decoration-wavy decoration-[var(--warning)] decoration-2 underline-offset-4 text-[var(--warning)] font-semibold">
                                      {tok.expected}
                                    </span>
                                    <span className="text-xs font-sans font-semibold px-1.5 py-0.5 rounded-[6px] bg-[var(--warning)] text-[var(--accent-fg)]">
                                      Accent error
                                    </span>
                                  </span>
                                ) : (
                                  <span className="underline decoration-[var(--danger)] decoration-2 underline-offset-4 bg-[var(--danger-soft)] text-[var(--danger)] px-1.5 py-0.5 rounded-[6px] font-semibold">
                                    {tok.expected}
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {frenchMode === 'catalogue' && frenchEnabled && (
            <LanguageDictionaryCatalogue language="french" />
          )}

          {frenchMode === 'spelling' && frenchEnabled && (
            <LanguageSpellingAndSrs language="french" />
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-TRACK 3: ENGLISH SPELLING, MEANING & SRS               */}
      {/* ========================================================= */}
      {subTrack === 'en' && englishEnabled && (
        <div className="space-y-4">
          {englishMode === 'spelling' ? (
            <LanguageSpellingAndSrs language="english" />
          ) : (
            <LanguageDictionaryCatalogue language="english" />
          )}
        </div>
      )}

      {/* MODAL: ADD IGBO ITEM */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-lg)] space-y-4">
            <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Add Igbo Vocabulary Item
            </h3>
            <form onSubmit={handleCreateItem} className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Igbo Text (with diacritics)
                </label>
                <input
                  type="text"
                  required
                  value={newItemForm.igbo}
                  onChange={(e) => setNewItemForm({ ...newItemForm, igbo: e.target.value })}
                  placeholder="e.g. Ndēwō, Ákwá"
                  className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-base text-[var(--text-primary)]"
                />
                <div className="grid grid-cols-7 gap-1.5 pt-2.5">
                  {IGBO_DIACRITICS.map((char) => (
                    <button
                      key={`modal-${char}`}
                      type="button"
                      onClick={() =>
                        setNewItemForm((prev) => ({ ...prev, igbo: `${prev.igbo}${char}` }))
                      }
                      className="min-h-[44px] min-w-[44px] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)] font-semibold text-base text-[var(--text-primary)]"
                    >
                      {char}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  English Translation
                </label>
                <input
                  type="text"
                  required
                  value={newItemForm.english}
                  onChange={(e) => setNewItemForm({ ...newItemForm, english: e.target.value })}
                  placeholder="e.g. Hello, Cry"
                  className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Level (1-7)
                  </label>
                  <select
                    value={newItemForm.level}
                    onChange={(e) =>
                      setNewItemForm({ ...newItemForm, level: Number(e.target.value) })
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base sm:text-sm text-[var(--text-primary)]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((l) => (
                      <option key={l} value={l}>
                        Level {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Type
                  </label>
                  <select
                    value={newItemForm.type}
                    onChange={(e) => setNewItemForm({ ...newItemForm, type: e.target.value })}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base sm:text-sm text-[var(--text-primary)]"
                  >
                    <option value="word">Word</option>
                    <option value="phrase">Phrase</option>
                    <option value="sentence">Sentence</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Linguistic / Tone Notes
                </label>
                <input
                  type="text"
                  value={newItemForm.notes}
                  onChange={(e) => setNewItemForm({ ...newItemForm, notes: e.target.value })}
                  placeholder="e.g. High-High pitch tone minimal pair"
                  className="w-full min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm"
                >
                  Create (Unverified)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LanguagesPage;
