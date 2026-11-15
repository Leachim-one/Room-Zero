import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { Link } from 'react-router-dom';
import LanguageDictionaryCatalogue from '../components/LanguageDictionaryCatalogue';
import LanguageSpellingAndSrs from '../components/LanguageSpellingAndSrs';
import {
  Languages,
  Mic,
  Square,
  Play,
  RotateCcw,
  Volume2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  HelpCircle,
  Sparkles,
  Plus,
  Edit2,
  Check,
  Flame,
  Clock,
  BookOpen,
  Award,
  ChevronRight,
  ShieldAlert,
  ArrowRight,
  Filter,
  Layers,
  Send,
  Brain,
} from 'lucide-react';

const IGBO_LEVELS = [
  { level: 1, name: 'Level 1: Greetings & Respect' },
  { level: 2, name: 'Level 2: Introductions & Identity' },
  { level: 3, name: 'Level 3: Numbers & Market' },
  { level: 4, name: 'Level 4: Family & Kinship' },
  { level: 5, name: 'Level 5: Food & Kitchen' },
  { level: 6, name: 'Level 6: Common Verbs & Routine' },
  { level: 7, name: 'Level 7: Tones & Minimal Pairs' },
];

const IGBO_DIACRITICS = ['ị', 'ọ', 'ụ', 'ṅ', 'á', 'à', 'é', 'è', 'í', 'ì', 'ó', 'ò', 'ú', 'ù'];
const FRENCH_ACCENTS = ['é', 'è', 'ê', 'à', 'â', 'ç', 'ô', 'û', 'ù', 'î', 'ï', 'œ'];

export const LanguagesPage = () => {
  const toast = useToast();
  const [subTrack, setSubTrack] = useState('ig'); // 'ig' | 'fr'
  const [activeIgboLevel, setActiveIgboLevel] = useState(1);
  const [igboMode, setIgboMode] = useState('shadowing'); // 'shadowing' | 'drills' | 'bank'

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

  // MediaRecorder refs
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const traineeAudioPlayerRef = useRef(null);
  const refAudioPlayerRef = useRef(null);

  // Igbo Drills State
  const [drillType, setDrillType] = useState('listen_pick'); // 'listen_pick' | 'typed' | 'phrase_builder'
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

  // Item Bank / Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    igbo: '',
    english: '',
    level: 1,
    type: 'phrase',
    notes: '',
  });

  // --- FRENCH & ENGLISH STATE ---
  const [frenchMode, setFrenchMode] = useState('spelling'); // 'spelling' | 'dictation' | 'catalogue'
  const [englishMode, setEnglishMode] = useState('spelling'); // 'spelling' | 'catalogue'
  const [frenchSentences, setFrenchSentences] = useState([]);
  const [currentFrenchIdx, setCurrentFrenchIdx] = useState(0);
  const [dictationSubMode, setDictationSubMode] = useState('story'); // 'story' | 'sentence'
  const [dictationLevel, setDictationLevel] = useState(2);
  const [frenchStories, setFrenchStories] = useState([]);
  const [currentStoryIdx, setCurrentStoryIdx] = useState(0);
  const [isLoadingStories, setIsLoadingStories] = useState(false);
  const [isEvaluatingDictation, setIsEvaluatingDictation] = useState(false);
  const [hasFrenchTtsVoice, setHasFrenchTtsVoice] = useState(true);
  const [frenchInput, setFrenchInput] = useState('');
  const [frenchFeedback, setFrenchFeedback] = useState(null);
  const frenchInputRef = useRef(null);
  const dictationStartedAtRef = useRef(Date.now());

  // Fetch Igbo Telemetry
  const fetchTelemetry = async () => {
    try {
      const res = await api.get('/languages/igbo/stats');
      setIgboTelemetry(res.data.data);
    } catch (err) {
      console.warn('Failed to load Igbo stats:', err);
    }
  };

  // Fetch Igbo items for active level
  const fetchItems = async (level = activeIgboLevel) => {
    setIsLoadingItems(true);
    try {
      const res = await api.get(`/languages/igbo/items?level=${level}&limit=100`);
      const items = res.data.data.items || [];
      setIgboItems(items);
      if (items.length > 0 && !selectedShadowItem) {
        setSelectedShadowItem(items[0]);
      }
    } catch (err) {
      toast.error('Failed to load Igbo vocabulary.');
    } finally {
      setIsLoadingItems(false);
    }
  };

  // Fetch French dictation sentences
  const fetchFrenchSentences = async () => {
    try {
      const res = await api.get('/languages/french/dictation/sentences');
      setFrenchSentences(res.data.data || []);
    } catch (err) {
      console.warn('Failed to load French sentences:', err);
    }
  };

  // Fetch Long French Story Dictation paragraphs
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
      dictationStartedAtRef.current = Date.now();
    } catch (err) {
      console.warn('Failed to load French story dictation:', err);
    } finally {
      setIsLoadingStories(false);
    }
  };

  useEffect(() => {
    fetchTelemetry();
    fetchItems(activeIgboLevel);
    fetchFrenchSentences();
    fetchIgboSrs();
  }, [activeIgboLevel]);

  useEffect(() => {
    fetchFrenchStories(dictationLevel, false);
  }, [dictationLevel]);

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

  // Audio Pronouncer for French (SpeechSynthesis) supporting 1.0x Normal & 0.75x Slow
  const speakFrench = (text, rate = 1.0) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
      setHasFrenchTtsVoice(false);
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
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('SpeechSynthesis error:', e);
    }
  };

  const stopFrenchAudio = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  // --- IGBO AUDIO RECORDING (MediaRecorder) ---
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
    } catch (err) {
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

  // Submit Shadowing Attempt
  const handleSaveShadowing = async () => {
    if (!selectedShadowItem) return;
    setIsSubmittingRating(true);

    try {
      let uploadedAudioUrl = null;

      // If user recorded an audio attempt, upload via multer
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

  // Toggle Item Verification
  const toggleVerified = async (item) => {
    try {
      const res = await api.patch(`/languages/igbo/items/${item._id}`, {
        verified: !item.verified,
      });
      setIgboItems((prev) => prev.map((i) => (i._id === item._id ? res.data.data : i)));
      toast.success(res.data.data.verified ? 'Item marked verified.' : 'Item flagged unverified.');
    } catch (err) {
      toast.error('Failed to update verified status.');
    }
  };

  // Add Item to Bank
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

  // Initialize Igbo Drill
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
    } catch (err) {
      toast.error('Failed to initialize drill chamber.');
    }
  };

  // Evaluate Typed Igbo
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
    } catch (err) {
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

  // French Dictation Check (Word-by-word diff + accent error detection + SM-2 SRS queueing)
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

  return (
    <div className="space-y-8 animate-fade-in min-w-0 max-w-full overflow-x-hidden">
      {/* Super-App Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
              Module 03 // Polyglot Lab
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
            Language Crucible // Français & Asụsụ Ịgbò
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl mt-1">
            Orthographic mastery for French written composition, and speaking-first native audio
            shadowing with tone calibration for Igbo.
          </p>
        </div>

        {/* Sub-Track Switcher */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono flex-wrap">
          <button
            type="button"
            onClick={() => setSubTrack('ig')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-bold transition-all ${
              subTrack === 'ig'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>🇳🇬 Asụsụ Ịgbò (Speaking First)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTrack('fr')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-bold transition-all ${
              subTrack === 'fr'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>🇫🇷 Français (Spelling, Dictation & SRS)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTrack('en')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-bold transition-all ${
              subTrack === 'en'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>🇬🇧 English (Spelling, Meaning & SRS)</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* SUB-TRACK 1: ASỤSỤ ỊGBÒ (SPEAKING & TONES) */}
      {/* ========================================================= */}
      {subTrack === 'ig' && (
        <div className="space-y-6">
          {/* Honest AI & Speech Constraint Banner */}
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold uppercase tracking-wider block">
                Honest Constraint // Native Audio & Pitch Inflection
              </span>
              <p className="leading-relaxed opacity-90">
                Igbo is a tone language (High, Low, Downstep). Browser speech synthesis cannot
                correctly evaluate or synthesize Igbo tonal inflections. We use native reference
                audio, browser recording comparisons, and self-evaluated pitch ratings (1-5) to feed
                the SuperMemo-2 adaptive engine honestly.
              </p>
            </div>
          </div>

          {/* Igbo Telemetry Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Minutes Spoken
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {igboTelemetry.minutesSpoken}m
              </span>
              <span className="text-[10px] text-emerald-500 font-bold">Audio Tracked</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Phrases Mastered
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {igboTelemetry.phrasesMastered}
              </span>
              <span className="text-[10px] text-slate-400">SM-2 Spaced Target</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Igbo Streak
              </span>
              <span className="text-2xl font-black text-amber-500 mt-1 block flex items-center gap-1">
                <Flame className="w-5 h-5 fill-current" />
                <span>{igboTelemetry.streak} Days</span>
              </span>
              <span className="text-[10px] text-slate-400">Daily Oral Practice</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Items Due
              </span>
              <span className="text-2xl font-black text-sky-500 mt-1 block">
                {igboTelemetry.itemsDueForReview}
              </span>
              <span className="text-[10px] text-slate-400">Adaptive Queue</span>
            </div>
          </div>

          {/* Igbo Sub-Mode Switcher */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex flex-wrap items-center gap-2 max-w-full p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono">
              <button
                type="button"
                onClick={() => setIgboMode('shadowing')}
                className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                  igboMode === 'shadowing'
                    ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                🎙️ Shadowing Chamber
              </button>
              <button
                type="button"
                onClick={() => {
                  setIgboMode('drills');
                  startIgboDrill('listen_pick');
                }}
                className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                  igboMode === 'drills'
                    ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                🧩 Crucible Drills
              </button>
              <button
                type="button"
                onClick={() => setIgboMode('bank')}
                className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                  igboMode === 'bank'
                    ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                📚 Vocabulary Bank ({igboItems.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setIgboMode('srs');
                  fetchIgboSrs();
                }}
                className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                  igboMode === 'srs'
                    ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                🧠 Personal Igbo SRS ({igboSrsQueue.dueCount} due)
              </button>
            </div>

            {/* Level Selector Dropdown / Chips */}
            <div className="flex flex-wrap items-center gap-1.5 max-w-full text-xs font-mono">
              {IGBO_LEVELS.map((lvl) => (
                <button
                  key={lvl.level}
                  type="button"
                  onClick={() => setActiveIgboLevel(lvl.level)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                    activeIgboLevel === lvl.level
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  Lvl {lvl.level}
                </button>
              ))}
            </div>
          </div>

          {/* MODE 1: SHADOWING PRACTICE */}
          {igboMode === 'shadowing' && selectedShadowItem && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-6">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                      Shadowing Target // Level {selectedShadowItem.level} ({selectedShadowItem.type})
                    </span>
                    {!selectedShadowItem.verified ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
                        Unverified — Verify with Native Speaker
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
                        Verified
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAddIgboItemToSrs(selectedShadowItem)}
                      className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border border-indigo-500/30 bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500/20 transition-colors"
                    >
                      + Personal SRS
                    </button>
                  </div>
                  <h2 className="text-3xl font-black text-slate-900 dark:text-white mt-1">
                    {selectedShadowItem.igbo}
                  </h2>
                  <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    "{selectedShadowItem.english}"
                  </p>
                  {selectedShadowItem.notes && (
                    <p className="text-xs text-slate-500 mt-1 italic">
                      Note: {selectedShadowItem.notes}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nextIdx =
                      (igboItems.findIndex((i) => i._id === selectedShadowItem._id) + 1) %
                      igboItems.length;
                    setSelectedShadowItem(igboItems[nextIdx]);
                    setRecordedAudioBlob(null);
                    setRecordedAudioUrl(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1"
                >
                  <span>Next Target</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Side-by-Side Audio Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* 1. Reference Audio */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                    1. Reference Native Audio
                  </span>
                  {selectedShadowItem.audioUrl ? (
                    <audio
                      ref={refAudioPlayerRef}
                      src={selectedShadowItem.audioUrl}
                      controls
                      className="w-full h-10"
                    />
                  ) : (
                    <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>No reference audio recorded yet for this item.</span>
                    </div>
                  )}
                </div>

                {/* 2. Trainee Attempt Recorder */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      2. Your Shadowing Attempt
                    </span>
                    {isRecording && (
                      <span className="text-xs font-bold text-rose-500 flex items-center gap-1 animate-pulse">
                        <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                        Recording ({recordingSeconds}s)...
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="py-2 px-4 rounded-lg bg-emerald-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-emerald-500 flex items-center gap-2"
                      >
                        <Mic className="w-4 h-4" />
                        <span>Record Your Voice</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="py-2 px-4 rounded-lg bg-rose-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-rose-500 flex items-center gap-2 animate-pulse"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>Stop Recording</span>
                      </button>
                    )}

                    {recordedAudioUrl && (
                      <audio
                        ref={traineeAudioPlayerRef}
                        src={recordedAudioUrl}
                        controls
                        className="flex-1 h-9"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Self-Rating Assessment (1-5 Scale) */}
              <div className="p-5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 block">
                  3. Self-Rating on Tone & Fluency (Adaptive SM-2 Engine)
                </span>
                <div className="grid grid-cols-5 gap-2 text-xs font-mono">
                  {[
                    { val: 1, label: '1 - Struggling' },
                    { val: 2, label: '2 - Approximate' },
                    { val: 3, label: '3 - Good Pitch' },
                    { val: 4, label: '4 - Confident' },
                    { val: 5, label: '5 - Native-like' },
                  ].map((rate) => (
                    <button
                      key={rate.val}
                      type="button"
                      onClick={() => setShadowRating(rate.val)}
                      className={`p-2 rounded-lg border text-center transition-all ${
                        shadowRating === rate.val
                          ? 'border-emerald-500 bg-emerald-500 text-white font-bold shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <span className="block font-black text-sm">{rate.val}</span>
                      <span className="text-[10px] block truncate">{rate.label.split('-')[1]}</span>
                    </button>
                  ))}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingRating}
                    onClick={handleSaveShadowing}
                    className="py-2.5 px-6 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-wider hover:opacity-90 flex items-center gap-2"
                  >
                    <span>Commit Shadowing Evaluation</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODE 2: IGBO CRUCIBLE DRILLS */}
          {igboMode === 'drills' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-6">
              {/* Drill Selector Tabs */}
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => startIgboDrill('listen_pick')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    drillType === 'listen_pick'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  1. Listen & Pick Meaning
                </button>
                <button
                  type="button"
                  onClick={() => startIgboDrill('typed')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    drillType === 'typed'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  2. English Prompt to Typed Igbo
                </button>
                <button
                  type="button"
                  onClick={() => startIgboDrill('phrase_builder')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    drillType === 'phrase_builder'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  3. Phrase Builder
                </button>
              </div>

              {/* Active Drill Renderer */}
              {activeDrillData && activeDrillData.questions[currentDrillIdx] && (
                <div className="space-y-6 max-w-xl mx-auto py-4">
                  <div className="text-center space-y-2">
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                        Query {currentDrillIdx + 1} of {activeDrillData.questions.length}
                      </span>
                      {!activeDrillData.questions[currentDrillIdx].verified ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
                          Unverified — Verify with Native Speaker
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
                          Verified
                        </span>
                      )}
                    </div>

                    {/* DRILL 1: LISTEN & PICK */}
                    {drillType === 'listen_pick' && (
                      <div className="space-y-4">
                        <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto border border-emerald-500/20">
                          <Volume2 className="w-8 h-8" />
                        </div>
                        <div className="text-2xl font-black text-slate-900 dark:text-white">
                          "{activeDrillData.questions[currentDrillIdx].igboText}"
                        </div>
                        {activeDrillData.questions[currentDrillIdx].audioUrl ? (
                          <audio
                            src={activeDrillData.questions[currentDrillIdx].audioUrl}
                            controls
                            className="mx-auto"
                          />
                        ) : (
                          <span className="text-xs text-amber-500 font-bold block">
                            [No recorded reference audio yet]
                          </span>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-4">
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
                              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-left text-xs font-semibold hover:border-emerald-500 transition-colors"
                            >
                              {choice}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* DRILL 2: TYPED IGBO WITH DIACRITICS */}
                    {drillType === 'typed' && (
                      <div className="space-y-4">
                        <span className="text-xs text-slate-400 uppercase tracking-widest block">
                          Translate into written Igbo:
                        </span>
                        <div className="text-2xl font-black text-slate-900 dark:text-white">
                          "{activeDrillData.questions[currentDrillIdx].promptEnglish}"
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
                          className="w-full text-center py-3 text-xl font-bold rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:border-emerald-500 outline-none"
                        />

                        {/* Igbo Diacritics Helper Bar */}
                        <div className="flex items-center justify-center gap-1.5 flex-wrap pt-1">
                          {IGBO_DIACRITICS.map((char) => (
                            <button
                              key={char}
                              type="button"
                              onClick={() => insertDiacritic(char)}
                              className="w-8 h-8 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 font-bold text-sm transition-colors"
                            >
                              {char}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={handleEvaluateTypedIgbo}
                          className="py-2.5 px-6 rounded-lg bg-emerald-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-emerald-500 transition-colors"
                        >
                          Verify Answer [Enter]
                        </button>
                      </div>
                    )}

                    {/* DRILL 3: PHRASE BUILDER */}
                    {drillType === 'phrase_builder' && (
                      <div className="space-y-4">
                        <span className="text-xs text-slate-400 uppercase tracking-widest block">
                          Assemble Igbo tokens into the correct sequence:
                        </span>
                        <div className="text-xl font-bold text-slate-900 dark:text-white">
                          "{activeDrillData.questions[currentDrillIdx].english}"
                        </div>

                        {/* Assembled Tokens Area */}
                        <div className="min-h-[50px] p-3 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center gap-2 flex-wrap">
                          {selectedTokens.length === 0 ? (
                            <span className="text-xs text-slate-400 italic">
                              Click tokens below in order...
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
                                className="px-3 py-1 rounded bg-emerald-600 text-white font-bold text-xs flex items-center gap-1 shadow-sm"
                              >
                                <span>{tok}</span>
                                <span className="text-[10px] opacity-75">×</span>
                              </button>
                            ))
                          )}
                        </div>

                        {/* Unselected Token Pool */}
                        <div className="flex items-center justify-center gap-2 flex-wrap pt-2">
                          {phraseTokens.map((tok, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                setSelectedTokens((prev) => [...prev, tok]);
                                setPhraseTokens((prev) => prev.filter((_, idx) => idx !== i));
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs hover:border-emerald-500 shadow-sm transition-all"
                            >
                              {tok}
                            </button>
                          ))}
                        </div>

                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              const q = activeDrillData.questions[currentDrillIdx];
                              const assembledText = selectedTokens.join(' ').trim();
                              const assembled = assembledText.toLowerCase();
                              const target = q.expectedTokens
                                .join(' ')
                                .trim()
                                .toLowerCase();

                              const isCorrect = assembled === target;
                              recordNonTypedDrillResult(q, assembledText, isCorrect);
                              setDrillFeedback({
                                isCorrect,
                                feedback: isCorrect
                                  ? 'Flawless phrase assembly!'
                                  : `Incorrect order. Target: "${q.expectedSentence}"`,
                              });
                            }}
                            className="py-2 px-6 rounded-lg bg-emerald-600 text-white font-bold text-xs uppercase tracking-wider"
                          >
                            Verify Phrase
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Drill Feedback Box */}
                    {drillFeedback && (
                      <div
                        className={`p-4 rounded-xl border text-xs text-left ${
                          drillFeedback.isCorrect
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-bold mb-1">
                          {drillFeedback.isCorrect ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-500" />
                          )}
                          <span>
                            {drillFeedback.isCorrect
                              ? drillFeedback.tonesMissing
                                ? 'Accepted (Tones Missing)'
                                : 'Correct!'
                              : 'Discrepancy'}
                          </span>
                        </div>
                        <p>{drillFeedback.feedback}</p>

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
                                toast.success('Drill chamber completed & weak items queued for SRS.');
                                startIgboDrill(drillType);
                              }
                            }}
                            className="px-4 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-wider"
                          >
                            Next Query →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MODE 3: VOCABULARY BANK & ITEM CREATOR */}
          {igboMode === 'bank' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Level {activeIgboLevel} Vocabulary Bank
                  </h3>
                  <span className="text-xs text-slate-500">
                    Add new items, record reference audio clips, or verify existing entries.
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="py-1.5 px-3 rounded-lg bg-emerald-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-emerald-500 flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Item</span>
                </button>
              </div>

              {/* Items Table */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {igboItems.map((item) => (
                  <div key={item._id} className="py-3 flex items-center justify-between text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {item.igbo}
                        </span>
                        {!item.verified ? (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
                            Unverified — Verify with Native Speaker
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
                            Verified
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 uppercase">[{item.type}]</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">"{item.english}"</p>
                      {item.notes && (
                        <p className="text-[11px] text-slate-400 italic">{item.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {item.audioUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            const audio = new Audio(item.audioUrl);
                            audio.play();
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/20"
                          title="Play Reference Audio"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400">no audio</span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleAddIgboItemToSrs(item)}
                        className="px-2 py-1 rounded text-[10px] font-bold border border-indigo-500/30 text-indigo-500 hover:bg-indigo-500/10"
                      >
                        + Personal SRS
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleVerified(item)}
                        className="px-2 py-1 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {item.verified ? 'Mark Unverified' : 'Mark Verified'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MODE 4: PERSONAL IGBO SM-2 SRS DECK */}
          {igboMode === 'srs' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Brain className="w-4 h-4 text-emerald-500" />
                    <span>Personal Igbo SM-2 SRS Deck</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Missed drills, missing-tone answers, low shadowing scores (&lt; 3/5), and bookmarked phrases queue automatically here.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-500 font-bold border border-emerald-500/20">
                    {igboSrsQueue.dueCount} Due Now
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 font-bold">
                    {igboSrsQueue.totalSaved} Saved
                  </span>
                </div>
              </div>

              {isLoadingIgboSrs ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Loading Personal Igbo SRS queue...
                </div>
              ) : igboSrsQueue.due.length > 0 && igboSrsQueue.due[igboSrsIdx] ? (
                <div className="rounded-xl border border-emerald-500/30 bg-slate-50 dark:bg-slate-900/70 p-6 space-y-4">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>
                      Card {igboSrsIdx + 1} of {igboSrsQueue.due.length}
                    </span>
                    <span className="uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 font-bold">
                      {igboSrsQueue.due[igboSrsIdx].errorType || 'review'}
                    </span>
                  </div>

                  <div className="text-center py-3 space-y-2">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 block">
                      Recall the Igbo Phrase & Tones
                    </span>
                    <div className="text-xl font-black text-slate-900 dark:text-white">
                      "{igboSrsQueue.due[igboSrsIdx].translation || igboSrsQueue.due[igboSrsIdx].meaning || igboSrsQueue.due[igboSrsIdx].word}"
                    </div>
                  </div>

                  {!igboSrsReveal ? (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setIgboSrsReveal(true)}
                        className="px-5 py-2.5 rounded-lg bg-emerald-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-emerald-500"
                      >
                        Reveal Igbo & Tone Breakdown
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-4">
                      <div className="text-center space-y-1">
                        <div className="text-2xl font-black font-mono text-emerald-500">
                          {igboSrsQueue.due[igboSrsIdx].word}
                        </div>
                        {igboSrsQueue.due[igboSrsIdx].spellingBreakdown && (
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {igboSrsQueue.due[igboSrsIdx].spellingBreakdown}
                          </div>
                        )}
                        {igboSrsQueue.due[igboSrsIdx].exampleSentence && (
                          <p className="text-xs italic text-slate-400">
                            Note: {igboSrsQueue.due[igboSrsIdx].exampleSentence}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                        {[
                          { label: 'Again (1d)', quality: 1, cls: 'bg-rose-500/15 text-rose-500 border-rose-500/30' },
                          { label: 'Hard', quality: 3, cls: 'bg-amber-500/15 text-amber-500 border-amber-500/30' },
                          { label: 'Good', quality: 4, cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' },
                          { label: 'Easy', quality: 5, cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
                        ].map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={() => handleReviewIgboSrs(igboSrsQueue.due[igboSrsIdx]._id, btn.quality)}
                            className={`py-2 px-3 rounded-lg border font-bold text-xs transition-colors ${btn.cls}`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-10 text-center space-y-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {igboSrsQueue.totalSaved > 0
                      ? 'All saved Igbo SRS cards reviewed for now!'
                      : 'No personal Igbo SRS cards yet.'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Missed Igbo drill items or "+ Personal SRS" entries from the Vocabulary Bank appear here for spaced repetition.
                  </p>
                </div>
              )}

              {igboSrsQueue.all?.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">
                    Saved Igbo Deck ({igboSrsQueue.all.length})
                  </h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 max-h-60 overflow-y-auto">
                    {igboSrsQueue.all.map((card) => (
                      <div key={card._id} className="py-2.5 flex items-center justify-between text-xs gap-3">
                        <div>
                          <span className="font-bold font-mono text-slate-900 dark:text-white">
                            {card.word}
                          </span>
                          <span className="text-slate-500 ml-2">
                            {card.translation || card.meaning}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">
                          {card.intervalDays || 1}d interval • reps {card.repetitions || 0}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-TRACK 2: FRANÇAIS (SPELLING, DICTATION & WRITING) */}
      {/* ========================================================= */}
      {subTrack === 'fr' && (
        <div className="space-y-6">
          {/* French Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-xs">
            <div className="flex items-center gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono w-fit flex-wrap">
              <button
                type="button"
                onClick={() => setFrenchMode('spelling')}
                className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                  frenchMode === 'spelling'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                ⚡ Spelling &amp; Missed Words SRS
              </button>
              <button
                type="button"
                onClick={() => setFrenchMode('dictation')}
                className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                  frenchMode === 'dictation'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                🎧 Dictation Mode (Story &amp; Sentences)
              </button>
              <button
                type="button"
                onClick={() => setFrenchMode('catalogue')}
                className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                  frenchMode === 'catalogue'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                📖 Dictionary &amp; Catalogue
              </button>
            </div>

            <Link
              to="/writing"
              className="px-3.5 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold hover:bg-sky-500/20 transition-all"
            >
              ✍️ Open French Writing Studio →
            </Link>
          </div>

          {/* FRENCH MODE 1: SENTENCE & LONG STORY DICTATION */}
          {frenchMode === 'dictation' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 block">
                    French Audio Dictation // Sentence &amp; Long Story Paragraphs
                  </span>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {dictationSubMode === 'story'
                      ? 'Long Story Dictation (3–6 Cohesive Sentences)'
                      : 'Single Sentence Precision Dictation'}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono">
                    <button
                      type="button"
                      onClick={() => {
                        setDictationSubMode('story');
                        setFrenchFeedback(null);
                        setFrenchInput('');
                      }}
                      className={`px-3 py-1 rounded font-bold transition-all ${
                        dictationSubMode === 'story'
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      📖 Story (3–6 sentences)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDictationSubMode('sentence');
                        setFrenchFeedback(null);
                        setFrenchInput('');
                      }}
                      className={`px-3 py-1 rounded font-bold transition-all ${
                        dictationSubMode === 'sentence'
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      📝 Sentence
                    </button>
                  </div>

                  {dictationSubMode === 'story' ? (
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={`dict-lvl-${lvl}`}
                          type="button"
                          onClick={() => setDictationLevel(lvl)}
                          className={`px-2 py-1 rounded text-[11px] font-mono font-bold ${
                            dictationLevel === lvl
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          L{lvl}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={isLoadingStories}
                        onClick={() => fetchFrenchStories(dictationLevel, true)}
                        className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-mono hover:border-sky-500"
                      >
                        {isLoadingStories ? 'Loading...' : 'New Story ↻'}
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
                        dictationStartedAtRef.current = Date.now();
                      }}
                      className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-mono"
                    >
                      Next Sentence →
                    </button>
                  )}
                </div>
              </div>

              {!hasFrenchTtsVoice && (
                <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>French TTS Voice Unavailable:</strong> No native <code>fr-FR</code> voice was found in your browser's SpeechSynthesis list. Audio playback may use a fallback voice or remain silent, while accent &amp; word-diff grading remains fully active.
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
                    <div className="py-10 text-center text-xs text-slate-400">
                      Loading French dictation material...
                    </div>
                  );
                }

                return (
                  <div className="space-y-4 max-w-2xl mx-auto py-2">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakFrench(activeTarget.french, 1.0)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 active:scale-95 transition-all text-xs font-bold uppercase tracking-wider"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Play Normal (1.0x)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => speakFrench(activeTarget.french, 0.75)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 active:scale-95 transition-all text-xs font-bold uppercase tracking-wider"
                      >
                        <Clock className="w-4 h-4" />
                        <span>Play Slow (0.75x)</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopFrenchAudio}
                        className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 text-xs font-mono font-bold"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop</span>
                      </button>
                    </div>

                    <div className="text-center space-y-1">
                      <span className="text-[11px] text-slate-400 uppercase tracking-widest block">
                        English Meaning {activeTarget.title ? `— ${activeTarget.title}` : ''}
                      </span>
                      <div className="text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-300 leading-relaxed">
                        "{activeTarget.english}"
                      </div>
                    </div>

                    <textarea
                      ref={frenchInputRef}
                      rows={dictationSubMode === 'story' ? 5 : 2}
                      value={frenchInput}
                      onChange={(e) => setFrenchInput(e.target.value)}
                      placeholder={
                        dictationSubMode === 'story'
                          ? 'Transcrivez tout le paragraphe en français avec les accents exacts...'
                          : 'Tapez la phrase exacte avec les accents...'
                      }
                      className="w-full p-3.5 text-sm sm:text-base font-medium rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:border-sky-500 outline-none leading-relaxed"
                    />

                    {/* French Accent Toolbar (é è ê à â ç ô û ù î ï œ) */}
                    <div className="flex items-center justify-center gap-1.5 flex-wrap pt-1">
                      {FRENCH_ACCENTS.map((char) => (
                        <button
                          key={char}
                          type="button"
                          onClick={() => insertFrenchAccent(char)}
                          className="w-8 h-8 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 font-bold text-sm transition-colors"
                        >
                          {char}
                        </button>
                      ))}
                    </div>

                    <div className="text-center">
                      <button
                        type="button"
                        disabled={isEvaluatingDictation}
                        onClick={handleCheckFrenchDictation}
                        className="py-2.5 px-6 rounded-lg bg-sky-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-sky-500 disabled:opacity-50"
                      >
                        {isEvaluatingDictation ? 'Evaluating Diff...' : 'Verify Dictation'}
                      </button>
                    </div>

                    {/* Word-by-Word Diff Feedback Box */}
                    {frenchFeedback && (
                      <div
                        className={`p-5 rounded-xl border text-xs text-left space-y-3 ${
                          frenchFeedback.isCorrect
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                            : 'border-amber-500/30 bg-slate-50 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-bold">
                            {frenchFeedback.isCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-amber-500" />
                            )}
                            <span>
                              {frenchFeedback.isCorrect
                                ? '100% Exact Transcription'
                                : `${Math.round((frenchFeedback.accuracy || 0) * 100)}% Exact Accuracy`}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">
                            {frenchFeedback.message}
                          </span>
                        </div>

                        {Array.isArray(frenchFeedback.diffs) && frenchFeedback.diffs.length > 0 && (
                          <div className="p-3.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-x-2 gap-y-2 leading-loose text-sm font-mono">
                            {frenchFeedback.diffs.map((tok) => (
                              <span
                                key={`diff-${tok.index}`}
                                title={
                                  tok.status === 'exact'
                                    ? 'Exact match'
                                    : tok.status === 'accent_error'
                                    ? `Accent error — typed "${tok.submitted}" instead of "${tok.expected}"`
                                    : `Expected "${tok.expected}"${tok.submitted ? ` (typed "${tok.submitted}")` : ' (omitted)'}`
                                }
                                className="inline-flex items-center gap-1"
                              >
                                {tok.status === 'exact' ? (
                                  <span className="underline decoration-emerald-500 decoration-2 underline-offset-4 text-emerald-700 dark:text-emerald-400">
                                    {tok.expected}
                                  </span>
                                ) : tok.status === 'accent_error' ? (
                                  <span className="inline-flex items-center gap-1 px-1 rounded bg-amber-500/15">
                                    <span className="underline decoration-wavy decoration-amber-500 decoration-2 underline-offset-4 text-amber-700 dark:text-amber-300 font-bold">
                                      {tok.expected}
                                    </span>
                                    <span className="text-[9px] uppercase font-bold px-1 py-0.2 rounded bg-amber-500 text-slate-950">
                                      Accent Error
                                    </span>
                                  </span>
                                ) : (
                                  <span className="underline decoration-rose-500 decoration-2 underline-offset-4 bg-rose-500/15 text-rose-700 dark:text-rose-300 px-1 rounded font-bold">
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

          {/* FRENCH MODE 2: WRITTEN COMPOSITIONS LIVE AT /writing (NO DUPLICATE HERE) */}
          {/* FRENCH MODE 3: DICTIONARY & WORD CATALOGUE */}
          {frenchMode === 'catalogue' && (
            <LanguageDictionaryCatalogue language="french" />
          )}

          {/* FRENCH MODE 4: SPELLING CRUCIBLE & SM-2 MISSED WORDS SRS */}
          {frenchMode === 'spelling' && (
            <LanguageSpellingAndSrs language="french" />
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-TRACK 3: ENGLISH SPELLING, MEANING & SRS               */}
      {/* ========================================================= */}
      {subTrack === 'en' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-xs">
            <button
              type="button"
              onClick={() => setEnglishMode('spelling')}
              className={`px-3.5 py-2 rounded-lg font-bold transition-all ${
                englishMode === 'spelling'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ⚡ Spelling Drill &amp; Missed Words SRS
            </button>
            <button
              type="button"
              onClick={() => setEnglishMode('catalogue')}
              className={`px-3.5 py-2 rounded-lg font-bold transition-all ${
                englishMode === 'catalogue'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              📖 Dynamic Word Catalogue
            </button>
          </div>

          {englishMode === 'spelling' ? (
            <LanguageSpellingAndSrs language="english" />
          ) : (
            <LanguageDictionaryCatalogue language="english" />
          )}
        </div>
      )}

      {/* MODAL: ADD IGBO ITEM */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Add Igbo Vocabulary Item
            </h3>
            <form onSubmit={handleCreateItem} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Igbo Text (with diacritics)</label>
                <input
                  type="text"
                  required
                  value={newItemForm.igbo}
                  onChange={(e) => setNewItemForm({ ...newItemForm, igbo: e.target.value })}
                  placeholder="e.g. Ndēwō, Ákwá"
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-sm"
                />
                <div className="flex items-center gap-1 flex-wrap pt-2">
                  {IGBO_DIACRITICS.map((char) => (
                    <button
                      key={`modal-${char}`}
                      type="button"
                      onClick={() =>
                        setNewItemForm((prev) => ({ ...prev, igbo: `${prev.igbo}${char}` }))
                      }
                      className="w-7 h-7 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 font-bold text-xs transition-colors"
                    >
                      {char}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">English Translation</label>
                <input
                  type="text"
                  required
                  value={newItemForm.english}
                  onChange={(e) => setNewItemForm({ ...newItemForm, english: e.target.value })}
                  placeholder="e.g. Hello, Cry"
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Level (1-7)</label>
                  <select
                    value={newItemForm.level}
                    onChange={(e) =>
                      setNewItemForm({ ...newItemForm, level: Number(e.target.value) })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((l) => (
                      <option key={l} value={l}>
                        Level {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Type</label>
                  <select
                    value={newItemForm.type}
                    onChange={(e) => setNewItemForm({ ...newItemForm, type: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                  >
                    <option value="word">Word</option>
                    <option value="phrase">Phrase</option>
                    <option value="sentence">Sentence</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Linguistic / Tone Notes</label>
                <input
                  type="text"
                  value={newItemForm.notes}
                  onChange={(e) => setNewItemForm({ ...newItemForm, notes: e.target.value })}
                  placeholder="e.g. High-High pitch tone minimal pair"
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold"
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
