import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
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
  const [phraseTokens, setPhraseTokens] = useState([]);
  const [selectedTokens, setSelectedTokens] = useState([]);
  const typedInputRef = useRef(null);

  // Item Bank / Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    igbo: '',
    english: '',
    level: 1,
    type: 'phrase',
    notes: '',
  });

  // --- FRENCH STATE ---
  const [frenchMode, setFrenchMode] = useState('dictation'); // 'dictation' | 'writing'
  const [frenchSentences, setFrenchSentences] = useState([]);
  const [currentFrenchIdx, setCurrentFrenchIdx] = useState(0);
  const [frenchInput, setFrenchInput] = useState('');
  const [frenchFeedback, setFrenchFeedback] = useState(null);
  const frenchInputRef = useRef(null);

  // French Writing Chamber
  const [writingPrompt, setWritingPrompt] = useState(null);
  const [writingText, setWritingText] = useState('');
  const [isGradingWriting, setIsGradingWriting] = useState(false);
  const [writingResult, setWritingResult] = useState(null);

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

  // Fetch writing prompt
  const fetchWritingPrompt = async () => {
    try {
      const res = await api.get('/writing/prompt');
      setWritingPrompt(res.data.data.prompt);
    } catch (err) {
      console.warn('Failed to load French prompt:', err);
    }
  };

  useEffect(() => {
    fetchTelemetry();
    fetchItems(activeIgboLevel);
    fetchFrenchSentences();
    fetchWritingPrompt();
  }, [activeIgboLevel]);

  // Audio Pronouncer for French (SpeechSynthesis)
  const speakFrench = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'fr-FR';
      utterance.rate = 0.88;
      const voices = window.speechSynthesis.getVoices();
      const frVoice = voices.find((v) => v.lang.startsWith('fr') || v.lang === 'fr-FR');
      if (frVoice) utterance.voice = frVoice;
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('SpeechSynthesis error:', e);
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
      });

      setDrillFeedback(res.data.data);
    } catch (err) {
      toast.error('Evaluation failed');
    }
  };

  // French Dictation Check
  const handleCheckFrenchDictation = () => {
    const s = frenchSentences[currentFrenchIdx];
    if (!s) return;

    const normInput = frenchInput.trim().toLowerCase();
    const normExpected = s.french.trim().toLowerCase();

    if (normInput === normExpected) {
      setFrenchFeedback({
        isCorrect: true,
        message: 'Parfait ! Orthographe et ponctuation exactes.',
      });
    } else {
      setFrenchFeedback({
        isCorrect: false,
        message: `Discrepancy detected. Expected: "${s.french}"`,
        expected: s.french,
      });
    }
  };

  // Submit French Writing to Groq
  const handleGradeWriting = async () => {
    if (!writingPrompt || !writingText.trim()) return;
    setIsGradingWriting(true);
    setWritingResult(null);

    try {
      const res = await api.post('/writing/submit', {
        promptId: writingPrompt.id || writingPrompt._id,
        text: writingText,
        clientElapsedMs: 60000,
      });
      setWritingResult(res.data.data);
      toast.success('French composition evaluated by Groq AI evaluator.');
    } catch (err) {
      toast.error(err.message || 'French grading failed');
    } finally {
      setIsGradingWriting(false);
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
    <div className="space-y-8 animate-fade-in">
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
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono">
          <button
            type="button"
            onClick={() => setSubTrack('ig')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-all ${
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
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-all ${
              subTrack === 'fr'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>🇫🇷 Français (Spelling & Writing)</span>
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
            <div className="flex items-center gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono">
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
            </div>

            {/* Level Selector Dropdown / Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-mono">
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
                    {!selectedShadowItem.verified && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
                        Unverified
                      </span>
                    )}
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
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                      Query {currentDrillIdx + 1} of {activeDrillData.questions.length}
                    </span>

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
                                const isCorrect =
                                  choice ===
                                  activeDrillData.questions[currentDrillIdx].correctEnglish;
                                setDrillFeedback({
                                  isCorrect,
                                  feedback: isCorrect
                                    ? 'Correct meaning!'
                                    : `Discrepancy. Correct: "${activeDrillData.questions[currentDrillIdx].correctEnglish}"`,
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
                              const assembled = selectedTokens.join(' ').trim().toLowerCase();
                              const target = activeDrillData.questions[
                                currentDrillIdx
                              ].expectedTokens
                                .join(' ')
                                .trim()
                                .toLowerCase();

                              const isCorrect = assembled === target;
                              setDrillFeedback({
                                isCorrect,
                                feedback: isCorrect
                                  ? 'Flawless phrase assembly!'
                                  : `Incorrect order. Target: "${activeDrillData.questions[currentDrillIdx].expectedSentence}"`,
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
                            onClick={() => {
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
                                toast.success('Drill chamber queries completed.');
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
                            Unverified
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
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-TRACK 2: FRANÇAIS (SPELLING, DICTATION & WRITING) */}
      {/* ========================================================= */}
      {subTrack === 'fr' && (
        <div className="space-y-6">
          {/* French Mode Switcher */}
          <div className="flex items-center gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono w-fit">
            <button
              type="button"
              onClick={() => setFrenchMode('dictation')}
              className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                frenchMode === 'dictation'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              🎧 Dictation Mode (Sentences)
            </button>
            <button
              type="button"
              onClick={() => setFrenchMode('writing')}
              className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                frenchMode === 'writing'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ✍️ Written Composition & AI Review
            </button>
          </div>

          {/* FRENCH MODE 1: SENTENCE DICTATION */}
          {frenchMode === 'dictation' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 block">
                    French Sentence Dictation // Level 1-5
                  </span>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    Listen to the French utterance and transcribe the exact orthography
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = (currentFrenchIdx + 1) % frenchSentences.length;
                      setCurrentFrenchIdx(next);
                      setFrenchInput('');
                      setFrenchFeedback(null);
                    }}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-mono"
                  >
                    Next Sentence →
                  </button>
                </div>
              </div>

              {frenchSentences[currentFrenchIdx] && (
                <div className="space-y-4 max-w-xl mx-auto py-4 text-center">
                  <button
                    type="button"
                    onClick={() => speakFrench(frenchSentences[currentFrenchIdx].french)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 active:scale-95 transition-all text-xs font-bold uppercase tracking-wider"
                  >
                    <Volume2 className="w-5 h-5 animate-pulse" />
                    <span>Play French Sentence</span>
                  </button>

                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400 uppercase tracking-widest block">
                      English Meaning
                    </span>
                    <div className="text-lg font-bold text-slate-800 dark:text-slate-200">
                      "{frenchSentences[currentFrenchIdx].english}"
                    </div>
                  </div>

                  <input
                    ref={frenchInputRef}
                    type="text"
                    value={frenchInput}
                    onChange={(e) => setFrenchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCheckFrenchDictation();
                    }}
                    placeholder="Tapez la phrase exacte avec les accents..."
                    className="w-full text-center py-3 text-lg font-bold rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:border-sky-500 outline-none"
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

                  <button
                    type="button"
                    onClick={handleCheckFrenchDictation}
                    className="py-2.5 px-6 rounded-lg bg-sky-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-sky-500"
                  >
                    Verify Dictation [Enter]
                  </button>

                  {/* Feedback Box */}
                  {frenchFeedback && (
                    <div
                      className={`p-4 rounded-xl border text-xs text-left ${
                        frenchFeedback.isCorrect
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold mb-1">
                        {frenchFeedback.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-500" />
                        )}
                        <span>
                          {frenchFeedback.isCorrect ? 'Accurate Transcription' : 'Mistake Detected'}
                        </span>
                      </div>
                      <p>{frenchFeedback.message}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* FRENCH MODE 2: WRITTEN COMPOSITION & GROQ REVIEW */}
          {frenchMode === 'writing' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-6">
              {writingPrompt ? (
                <div className="space-y-4">
                  <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 block">
                      Active Writing Prompt // Level {writingPrompt.level}
                    </span>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                      {writingPrompt.title}
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-1">
                      {writingPrompt.promptText}
                    </p>
                    <div className="flex items-center gap-4 text-xs text-slate-400 mt-2">
                      <span>Min Words: {writingPrompt.minWords}</span>
                      <span>
                        Required Words: {(writingPrompt.requiredWords || []).join(', ') || 'None'}
                      </span>
                    </div>
                  </div>

                  <textarea
                    rows={6}
                    value={writingText}
                    onChange={(e) => setWritingText(e.target.value)}
                    placeholder="Rédigez votre composition en français ici..."
                    className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-900 dark:text-white font-sans text-sm focus:border-sky-500 outline-none"
                  ></textarea>

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400 font-mono">
                      Word Count: {writingText.trim().split(/\s+/).filter(Boolean).length} /{' '}
                      {writingPrompt.minWords}
                    </span>

                    <button
                      type="button"
                      disabled={isGradingWriting || !writingText.trim()}
                      onClick={handleGradeWriting}
                      className="py-2.5 px-6 rounded-lg bg-sky-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-sky-500 disabled:opacity-50 flex items-center gap-2"
                    >
                      {isGradingWriting ? (
                        <span>Analyzing with Groq AI...</span>
                      ) : (
                        <>
                          <span>Submit Composition</span>
                          <Send className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>

                  {/* Groq Grading Results Display */}
                  {writingResult && (
                    <div className="p-5 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-4">
                      <div className="flex items-center justify-between border-b border-sky-500/20 pb-3">
                        <div>
                          <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 block">
                            Groq AI Evaluation Result
                          </span>
                          <span className="text-2xl font-black text-sky-600 dark:text-sky-400">
                            Score: {writingResult.score} / 100
                          </span>
                        </div>
                        <span className="text-xs font-mono text-slate-500">
                          Outcome: {writingResult.adaptation?.outcome}
                        </span>
                      </div>

                      {/* Corrections List */}
                      {writingResult.corrections?.length > 0 && (
                        <div className="space-y-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                            Specific Corrections:
                          </span>
                          {writingResult.corrections.map((c, i) => (
                            <div
                              key={i}
                              className="p-3 rounded-lg border border-rose-500/20 bg-rose-500/5 text-xs space-y-1"
                            >
                              <div className="flex items-center gap-2">
                                <span className="line-through text-rose-500 font-mono">
                                  {c.original}
                                </span>
                                <span>→</span>
                                <span className="font-bold text-emerald-500 font-mono">
                                  {c.fixed}
                                </span>
                              </div>
                              <p className="text-slate-600 dark:text-slate-400">
                                <strong>Rule:</strong> {c.reason}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Strengths */}
                      {writingResult.strengths?.length > 0 && (
                        <div className="space-y-1 text-xs">
                          <span className="font-bold uppercase tracking-wider text-slate-400 block">
                            Commendations:
                          </span>
                          <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                            {writingResult.strengths.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Polished Rewrite */}
                      {writingResult.rewrite && (
                        <div className="p-3 rounded-lg border border-sky-500/30 bg-sky-500/10 text-xs space-y-1">
                          <span className="font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 block">
                            Idiomatic Polish:
                          </span>
                          <p className="italic text-slate-800 dark:text-slate-200">
                            "{writingResult.rewrite}"
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  Loading French writing prompt...
                </div>
              )}
            </div>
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
