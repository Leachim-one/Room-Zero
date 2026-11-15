import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  BookOpen,
  Search,
  Volume2,
  CheckCircle2,
  XCircle,
  Sparkles,
  Plus,
  RotateCcw,
  HelpCircle,
  Tag,
  Layers,
  ArrowRight,
  Filter,
  Lightbulb,
  Info,
  Calendar,
  Globe,
  Compass,
} from 'lucide-react';

const FRENCH_ACCENTS = ['é', 'è', 'ê', 'ë', 'à', 'â', 'î', 'ï', 'ô', 'ù', 'û', 'ç', 'œ'];

const THEMES = [
  { id: '', label: 'All Themes' },
  { id: 'daily_life', label: 'Daily Life' },
  { id: 'technology', label: 'Technology' },
  { id: 'work_and_study', label: 'Work & Study' },
  { id: 'nature', label: 'Nature' },
  { id: 'society', label: 'Society' },
  { id: 'abstract', label: 'Abstract' },
];

const PARTS_OF_SPEECH = [
  { id: '', label: 'All Parts of Speech' },
  { id: 'noun', label: 'Noun' },
  { id: 'verb', label: 'Verb' },
  { id: 'adjective', label: 'Adjective' },
  { id: 'adverb', label: 'Adverb' },
  { id: 'preposition', label: 'Preposition' },
  { id: 'conjunction', label: 'Conjunction' },
];

export default function LanguageDictionaryCatalogue({ language = 'french' }) {
  const toast = useToast();
  const isFrench = language === 'french';

  // Catalogue data state
  const [words, setWords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedTheme, setSelectedTheme] = useState('');
  const [selectedPartOfSpeech, setSelectedPartOfSpeech] = useState('');
  const [totalCount, setTotalCount] = useState(0);

  // Word Detail Modal state
  const [selectedWordDetail, setSelectedWordDetail] = useState(null);
  const [lookupUsage, setLookupUsage] = useState(null);
  const [isLookingUpUsage, setIsLookingUpUsage] = useState(false);

  const handleLookupWordUsage = async (wordToLookup) => {
    const clean = String(wordToLookup || '').trim();
    if (!clean) return;
    setIsLookingUpUsage(true);
    setLookupUsage(null);
    try {
      const res = await api.get(
        `/languages/words/lookup?word=${encodeURIComponent(clean)}&language=${isFrench ? 'french' : 'english'}`
      );
      setLookupUsage(res.data.data);
    } catch {
      toast.error('Dictionary / Groq use-case lookup unavailable.');
    } finally {
      setIsLookingUpUsage(false);
    }
  };

  // "Practice Now" interactive trial state
  const [activeTrialWord, setActiveTrialWord] = useState(null);
  const [trialInput, setTrialInput] = useState('');
  const [trialFeedback, setTrialFeedback] = useState(null);
  const [isLoadingTrial, setIsLoadingTrial] = useState(false);
  const trialInputRef = useRef(null);

  // Add word modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    word: '',
    translation: '',
    level: 1,
    category: 'common',
    partOfSpeech: 'noun',
    gender: 'n/a',
    theme: 'daily_life',
    phonetic: '',
    irregularPlural: '',
    etymology: '',
    memoryHook: '',
    exampleSentence: '',
    exampleSentenceEn: '',
    notes: '',
  });
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);

  // Unified SpeechSynthesis
  const speakWord = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = isFrench ? 'fr-FR' : 'en-US';
      utterance.rate = 0.9;
      const targetPrefix = isFrench ? 'fr' : 'en';
      const voices = window.speechSynthesis.getVoices();
      const voice = voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
      if (voice) utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('SpeechSynthesis error:', e);
    }
  };

  // Fetch words from backend
  const fetchCatalogue = async () => {
    setLoading(true);
    try {
      const endpoint = isFrench ? '/languages/french/words' : '/languages/english/words';
      const params = new URLSearchParams();
      if (selectedLevel) params.append('level', selectedLevel);
      if (selectedCategory) params.append('category', selectedCategory);
      if (selectedTheme) params.append('theme', selectedTheme);
      if (selectedPartOfSpeech) params.append('partOfSpeech', selectedPartOfSpeech);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      params.append('limit', '100');

      const res = await api.get(`${endpoint}?${params.toString()}`);
      setWords(res.data.data?.words || []);
      setTotalCount(res.data.data?.total || 0);
    } catch (err) {
      toast.error(`Failed to load ${isFrench ? 'French' : 'English'} dictionary catalogue`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalogue();
  }, [language, selectedLevel, selectedCategory, selectedTheme, selectedPartOfSpeech]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchCatalogue();
  };

  // Draw random word from dictionary to try
  const handleGetRandomWord = async () => {
    setIsLoadingTrial(true);
    setTrialFeedback(null);
    setTrialInput('');
    try {
      const endpoint = isFrench
        ? '/languages/french/dictionary/random'
        : '/languages/english/dictionary/random';
      const params = new URLSearchParams();
      if (selectedLevel) params.append('level', selectedLevel);
      if (selectedTheme) params.append('theme', selectedTheme);
      if (selectedPartOfSpeech) params.append('partOfSpeech', selectedPartOfSpeech);

      const res = await api.get(`${endpoint}?${params.toString()}`);
      const sampled = res.data.data?.[0];
      if (sampled) {
        startWordTrial(sampled);
        toast.info(`Drew "${isFrench ? sampled.french : sampled.word}" from dictionary! Listen and spell it.`);
      } else {
        toast.warning('No words found matching current filters.');
      }
    } catch (err) {
      toast.error('Could not draw word from dictionary.');
    } finally {
      setIsLoadingTrial(false);
    }
  };

  // Start trial for a specific word
  const startWordTrial = (item) => {
    const wordKey = isFrench ? item.french : item.word;
    const meaningKey = isFrench ? item.english : item.definition;

    setActiveTrialWord({
      raw: item,
      targetWord: wordKey,
      meaning: meaningKey,
      phonetic: item.phonetic,
      notes: item.notes || item.exampleSentence,
      level: item.level,
      category: item.category,
      partOfSpeech: item.partOfSpeech || 'noun',
      gender: item.gender || 'n/a',
      theme: item.theme || 'daily_life',
      irregularPlural: item.irregularPlural || '',
    });
    setTrialInput('');
    setTrialFeedback(null);
    setLookupUsage(null);

    // Close detail modal if open
    setSelectedWordDetail(null);

    // Speak word
    setTimeout(() => {
      speakWord(wordKey);
      trialInputRef.current?.focus();
    }, 150);
  };

  // Check trial submission
  const handleCheckTrial = (e) => {
    if (e) e.preventDefault();
    if (!activeTrialWord || !trialInput.trim()) return;

    const submitted = trialInput.trim();
    const target = activeTrialWord.targetWord.trim();

    const normalize = (str) =>
      str
        .toLowerCase()
        .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
        .replace(/\s+/g, ' ');

    const isMatch = normalize(submitted) === normalize(target);
    setLookupUsage(null);

    if (isMatch) {
      setTrialFeedback({
        isCorrect: true,
        expected: target,
        submitted,
        message: 'Accurate spelling! Well done.',
      });
      toast.success('Correct spelling!');
    } else {
      setTrialFeedback({
        isCorrect: false,
        expected: target,
        submitted,
        message: `Expected "${target}", received "${submitted}". Notice the letter sequence and orthography carefully.`,
      });
      api
        .post('/languages/srs/missed', {
          language: isFrench ? 'french' : 'english',
          word: target,
          meaning: activeTrialWord.meaning || '',
          submittedAnswer: submitted,
          errorType: 'spelling',
          source: 'drill',
        })
        .catch(() => {});
      toast.error('Incorrect spelling. Saved to Missed Words SRS deck.');
    }
  };

  // Insert accent into trial input
  const insertAccent = (char) => {
    setTrialInput((prev) => prev + char);
    trialInputRef.current?.focus();
  };

  // Add custom word submission
  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!addForm.word.trim() || !addForm.translation.trim()) {
      toast.error('Please enter both the word and its translation/definition');
      return;
    }

    setIsSubmittingAdd(true);
    try {
      const payload = isFrench
        ? {
            french: addForm.word.trim(),
            english: addForm.translation.trim(),
            level: Number(addForm.level),
            category: addForm.category,
            partOfSpeech: addForm.partOfSpeech,
            gender: addForm.gender,
            theme: addForm.theme,
            phonetic: addForm.phonetic.trim(),
            irregularPlural: addForm.irregularPlural.trim(),
            etymology: addForm.etymology.trim(),
            memoryHook: addForm.memoryHook.trim(),
            exampleSentence: addForm.exampleSentence.trim(),
            exampleSentenceEn: addForm.exampleSentenceEn.trim(),
            notes: addForm.notes.trim(),
          }
        : {
            word: addForm.word.trim(),
            definition: addForm.translation.trim(),
            level: Number(addForm.level),
            category: addForm.category,
            partOfSpeech: addForm.partOfSpeech,
            theme: addForm.theme,
            phonetic: addForm.phonetic.trim(),
            irregularPlural: addForm.irregularPlural.trim(),
            etymology: addForm.etymology.trim(),
            memoryHook: addForm.memoryHook.trim(),
            exampleSentence: addForm.exampleSentence.trim(),
          };

      const endpoint = isFrench ? '/languages/french/words' : '/languages/english/words';
      await api.post(endpoint, payload);
      toast.success(`Word added to ${isFrench ? 'French' : 'English'} dictionary catalogue!`);
      setShowAddModal(false);
      setAddForm({
        word: '',
        translation: '',
        level: 1,
        category: 'common',
        partOfSpeech: 'noun',
        gender: 'n/a',
        theme: 'daily_life',
        phonetic: '',
        irregularPlural: '',
        etymology: '',
        memoryHook: '',
        exampleSentence: '',
        exampleSentenceEn: '',
        notes: '',
      });
      fetchCatalogue();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add word');
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  return (
    <div className="space-y-6 font-mono text-xs">
      {/* Top Banner & "Get Word to Try" Action Bar */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  isFrench
                    ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20'
                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                }`}
              >
                {isFrench ? 'French Orthographic Catalogue' : 'English Spelling Dictionary'}
              </span>
              <span className="text-slate-400">{totalCount} Catalogue Entries</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {isFrench
                ? 'French Word Catalogue & Interactive Dictionary'
                : 'English Spelling & Vocabulary Catalogue'}
            </h2>
            <p className="text-slate-500 max-w-xl font-sans mt-0.5">
              Browse words by level, theme, and part of speech. Click any entry to inspect IPA, etymology, memory hooks, and practice spelling instantly.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleGetRandomWord}
              disabled={isLoadingTrial}
              className={`px-4 py-2 rounded-xl text-white font-bold flex items-center gap-2 transition-transform active:scale-95 shadow-sm ${
                isFrench ? 'bg-sky-600 hover:bg-sky-500' : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isLoadingTrial ? 'Drawing Word...' : 'Get Word for Me to Try'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Word</span>
            </button>
          </div>
        </div>

        {/* Interactive Trial Chamber (When active) */}
        {activeTrialWord && (
          <div className="p-5 rounded-xl border border-sky-500/30 bg-sky-500/5 dark:bg-sky-950/20 space-y-4 animate-fade-in">
            <div className="flex items-center justify-between border-b border-sky-500/20 pb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-600 dark:text-sky-300 font-bold uppercase text-[10px]">
                  Dictionary Challenge // Level {activeTrialWord.level}
                </span>
                <span className="text-slate-500">Category: {activeTrialWord.category}</span>
                <span className="text-slate-400">· Part of Speech: {activeTrialWord.partOfSpeech}</span>
                {activeTrialWord.gender && activeTrialWord.gender !== 'n/a' && (
                  <span className="text-indigo-400">· Gender: {activeTrialWord.gender}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveTrialWord(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-[11px]"
              >
                Close Challenge ✕
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-center sm:text-left space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  {isFrench ? 'English Meaning / Clue' : 'Definition'}
                </span>
                <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  "{activeTrialWord.meaning}"
                </div>
                {activeTrialWord.phonetic && (
                  <span className="text-xs text-slate-400 font-mono block">
                    Phonetic: {activeTrialWord.phonetic}
                  </span>
                )}
                {activeTrialWord.irregularPlural && (
                  <span className="text-xs text-indigo-500 font-mono block">
                    Irregular Plural: {activeTrialWord.irregularPlural}
                  </span>
                )}
                {activeTrialWord.notes && (
                  <span className="text-xs text-slate-500 italic font-sans block">
                    Note: {activeTrialWord.notes}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => speakWord(activeTrialWord.targetWord)}
                className="px-4 py-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 flex items-center gap-2 font-bold uppercase tracking-wider text-xs active:scale-95 transition-all shrink-0"
              >
                <Volume2 className="w-4 h-4 animate-pulse" />
                <span>Hear Pronunciation</span>
              </button>
            </div>

            {/* Trial Typing Input */}
            <form onSubmit={handleCheckTrial} className="space-y-3 pt-2">
              <div className="flex gap-2">
                <input
                  ref={trialInputRef}
                  type="text"
                  value={trialInput}
                  onChange={(e) => setTrialInput(e.target.value)}
                  placeholder={
                    isFrench
                      ? 'Type the French spelling with accents...'
                      : 'Type the English spelling...'
                  }
                  className="flex-1 p-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-base font-bold focus:outline-none focus:border-sky-500"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold uppercase tracking-wider hover:opacity-90"
                >
                  Verify
                </button>
              </div>

              {/* French Accents Toolbar */}
              {isFrench && (
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[10px] text-slate-400 uppercase mr-1">Accents:</span>
                  {FRENCH_ACCENTS.map((char) => (
                    <button
                      key={char}
                      type="button"
                      onClick={() => insertAccent(char)}
                      className="w-7 h-7 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {char}
                    </button>
                  ))}
                </div>
              )}
            </form>

            {/* Trial Feedback */}
            {trialFeedback && (
              <div
                className={`p-4 rounded-xl border text-xs flex flex-col gap-3 animate-fade-in ${
                  trialFeedback.isCorrect
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-start gap-3">
                    {trialFeedback.isCorrect ? (
                      <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-500 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 flex-shrink-0 text-rose-500 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <div className="font-bold">
                        {trialFeedback.isCorrect ? 'Correct!' : 'Incorrect'}
                      </div>
                      <p>{trialFeedback.message}</p>
                      {!trialFeedback.isCorrect && (
                        <div className="pt-1 flex items-center gap-3">
                          <span>
                            Target: <strong className="font-mono text-emerald-500">{trialFeedback.expected}</strong>
                          </span>
                          <span>
                            Your input: <span className="font-mono line-through opacity-75">{trialFeedback.submitted}</span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isLookingUpUsage}
                    onClick={() => handleLookupWordUsage(trialFeedback.expected)}
                    className="px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-300 font-bold text-[11px] hover:bg-sky-500/25 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isLookingUpUsage ? 'Loading...' : 'Meaning / Use Case'}</span>
                  </button>
                </div>

                {lookupUsage && (
                  <div className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 space-y-1">
                    <div>
                      <strong>Meaning:</strong> {lookupUsage.meaning}
                    </div>
                    {lookupUsage.useCase && (
                      <div>
                        <strong>Use Case:</strong> {lookupUsage.useCase}
                      </div>
                    )}
                    {lookupUsage.exampleSentence && (
                      <div className="italic text-slate-500">"{lookupUsage.exampleSentence}"</div>
                    )}
                    {lookupUsage.spellingBreakdown && (
                      <div className="font-mono text-amber-500">
                        Breakdown: {lookupUsage.spellingBreakdown}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search words, meanings, etymology..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 focus:outline-none focus:border-slate-400 text-xs"
              />
            </form>

            {/* Filter Selectors */}
            <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 flex-wrap">
              {/* Level Filter */}
              <select
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs"
              >
                <option value="">All Levels</option>
                {[1, 2, 3, 4, 5, 6].map((l) => (
                  <option key={l} value={l}>Level {l}</option>
                ))}
              </select>

              {/* Theme Filter */}
              <select
                value={selectedTheme}
                onChange={(e) => setSelectedTheme(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs"
              >
                {THEMES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>

              {/* Part of Speech Filter */}
              <select
                value={selectedPartOfSpeech}
                onChange={(e) => setSelectedPartOfSpeech(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs"
              >
                {PARTS_OF_SPEECH.map((pos) => (
                  <option key={pos.id} value={pos.id}>{pos.label}</option>
                ))}
              </select>

              {/* Category Filter */}
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs"
              >
                <option value="">All Categories</option>
                {isFrench ? (
                  <>
                    <option value="common">Common</option>
                    <option value="accents">Accents</option>
                    <option value="double_and_silent_letters">Double & Silent Letters</option>
                    <option value="long_professional">Long Professional</option>
                    <option value="tricky_words">Tricky</option>
                    <option value="advanced">Advanced</option>
                  </>
                ) : (
                  <>
                    <option value="common">Common</option>
                    <option value="double_letters">Double Letters</option>
                    <option value="silent_letters">Silent Letters</option>
                    <option value="frequently_misspelled">Frequently Misspelled</option>
                    <option value="academic">Academic</option>
                    <option value="advanced">Advanced</option>
                  </>
                )}
              </select>

              <button
                type="button"
                onClick={fetchCatalogue}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                title="Reset filters and reload"
              >
                <RotateCcw className="w-3 h-3 text-slate-400" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Words Grid Display */}
      {loading ? (
        <div className="py-12 text-center text-slate-400">Loading dictionary catalogue…</div>
      ) : words.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-400">
          No words found matching your search. Try adjusting your filters or click "Add Word".
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {words.map((item) => {
            const wordText = isFrench ? item.french : item.word;
            const meaningText = isFrench ? item.english : item.definition;

            return (
              <div
                key={item._id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] hover:border-slate-300 dark:hover:border-slate-700 transition-all space-y-2.5 shadow-2xs flex flex-col justify-between"
              >
                <div className="space-y-2">
                  {/* Badges row */}
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                        Lvl {item.level}
                      </span>
                      {item.partOfSpeech && (
                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                          {item.partOfSpeech}
                        </span>
                      )}
                      {item.gender && item.gender !== 'n/a' && (
                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                          {item.gender === 'masculine' ? '♂ Masc' : item.gender === 'feminine' ? '♀ Fém' : item.gender}
                        </span>
                      )}
                      {item.theme && (
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-400">
                          {item.theme.replace('_', ' ')}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => speakWord(wordText)}
                      className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-sky-500 transition-colors"
                      title="Pronounce word"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Word title & IPA */}
                  <div>
                    <div className="flex items-baseline gap-2">
                      <h3 className="text-base font-black text-slate-900 dark:text-white">
                        {wordText}
                      </h3>
                      {item.phonetic && (
                        <span className="text-[11px] text-slate-400 font-mono">
                          {item.phonetic}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 text-xs font-sans mt-0.5 leading-snug">
                      {meaningText}
                    </p>
                  </div>

                  {/* Irregular Plural if present */}
                  {item.irregularPlural && (
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[10px] font-mono">
                      <span>Plural:</span>
                      <strong className="font-bold">{item.irregularPlural}</strong>
                    </div>
                  )}

                  {/* Example sentence or notes */}
                  {(item.exampleSentence || item.notes) && (
                    <p className="text-[11px] text-slate-500 italic font-sans border-t border-slate-100 dark:border-slate-800/80 pt-1.5 line-clamp-2">
                      "{item.exampleSentence || item.notes}"
                    </p>
                  )}
                </div>

                {/* Card footer actions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLookupUsage(null);
                      setSelectedWordDetail(item);
                    }}
                    className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium text-[11px] flex items-center gap-1 transition-colors"
                  >
                    <Info className="w-3 h-3" />
                    <span>Details</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startWordTrial(item)}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[11px] flex items-center gap-1.5 transition-colors active:scale-95"
                  >
                    <span>Practice Now</span>
                    <ArrowRight className="w-3 h-3 text-slate-400" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Rich Word Detail Modal */}
      {selectedWordDetail &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-2xl space-y-5 animate-fade-in my-8 max-h-[90vh] overflow-y-auto">
              {/* Header with Title and Voice */}
              <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-bold uppercase">
                      Level {selectedWordDetail.level}
                    </span>
                    {selectedWordDetail.partOfSpeech && (
                      <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-[10px] font-bold uppercase">
                        {selectedWordDetail.partOfSpeech}
                      </span>
                    )}
                    {selectedWordDetail.gender && selectedWordDetail.gender !== 'n/a' && (
                      <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 text-[10px] font-bold uppercase">
                        {selectedWordDetail.gender === 'masculine' ? '♂ Masculine' : selectedWordDetail.gender === 'feminine' ? '♀ Feminine' : selectedWordDetail.gender}
                      </span>
                    )}
                    {selectedWordDetail.theme && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px] uppercase">
                        {selectedWordDetail.theme.replace('_', ' ')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-3 pt-1">
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                      {isFrench ? selectedWordDetail.french : selectedWordDetail.word}
                    </h2>
                    {selectedWordDetail.phonetic && (
                      <span className="text-sm font-mono text-slate-400">
                        {selectedWordDetail.phonetic}
                      </span>
                    )}
                  </div>

                  <div className="text-sm text-slate-600 dark:text-slate-300 font-sans font-medium">
                    {isFrench ? selectedWordDetail.english : selectedWordDetail.definition}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      speakWord(isFrench ? selectedWordDetail.french : selectedWordDetail.word)
                    }
                    className="p-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30 transition-all active:scale-95"
                    title="Pronounce word"
                  >
                    <Volume2 className="w-5 h-5 animate-pulse" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedWordDetail(null)}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Irregular Plural section */}
              {selectedWordDetail.irregularPlural && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <Tag className="w-3 h-3" />
                    <span>Irregular Plural Form</span>
                  </div>
                  <div className="text-sm font-mono font-bold">
                    {selectedWordDetail.irregularPlural}
                  </div>
                </div>
              )}

              {/* Etymology Section */}
              {selectedWordDetail.etymology && (
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Globe className="w-3 h-3 text-sky-500" />
                    <span>Etymology & Historical Roots</span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 font-sans leading-relaxed">
                    {selectedWordDetail.etymology}
                  </p>
                </div>
              )}

              {/* Memory Hook / Mnemonic Section */}
              {selectedWordDetail.memoryHook && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>Memory Hook & Orthographic Mnemonic</span>
                  </div>
                  <p className="text-xs font-sans leading-relaxed">
                    {selectedWordDetail.memoryHook}
                  </p>
                </div>
              )}

              {/* Example Sentences */}
              {(selectedWordDetail.exampleSentence || selectedWordDetail.notes) && (
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Contextual Example
                  </div>
                  <p className="text-xs font-serif italic text-slate-800 dark:text-slate-200">
                    « {selectedWordDetail.exampleSentence || selectedWordDetail.notes} »
                  </p>
                  {selectedWordDetail.exampleSentenceEn && (
                    <p className="text-[11px] font-sans text-slate-500">
                      "{selectedWordDetail.exampleSentenceEn}"
                    </p>
                  )}
                </div>
              )}

              {/* Accepted Grammatical Inflections */}
              {Array.isArray(selectedWordDetail.acceptedForms) &&
                selectedWordDetail.acceptedForms.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Accepted Morphological & Grammatical Forms
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedWordDetail.acceptedForms.map((form) => (
                        <span
                          key={form}
                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[11px]"
                        >
                          {form}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              {/* Use-Case Lookup Output inside Modal */}
              {lookupUsage && (
                <div className="p-3.5 rounded-xl border border-sky-500/30 bg-sky-500/10 space-y-1.5 text-xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-500">
                    Meaning & Everyday Use Case
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">{lookupUsage.meaning}</p>
                  {lookupUsage.useCase && (
                    <p className="text-slate-600 dark:text-slate-300">
                      <strong>Use case:</strong> {lookupUsage.useCase}
                    </p>
                  )}
                  {lookupUsage.exampleSentence && (
                    <p className="italic text-slate-500">"{lookupUsage.exampleSentence}"</p>
                  )}
                  {lookupUsage.spellingBreakdown && (
                    <p className="font-mono text-amber-500">
                      Breakdown: {lookupUsage.spellingBreakdown}
                    </p>
                  )}
                </div>
              )}

              {/* Actions Footer */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedWordDetail(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                >
                  Close
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isLookingUpUsage}
                    onClick={() =>
                      handleLookupWordUsage(
                        isFrench ? selectedWordDetail.french : selectedWordDetail.word
                      )
                    }
                    className="px-4 py-2 rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold text-xs flex items-center gap-1.5 hover:bg-sky-500/20"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isLookingUpUsage ? 'Loading...' : 'Meaning / Use Case'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startWordTrial(selectedWordDetail)}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-wider flex items-center gap-2 hover:opacity-90 active:scale-95 shadow-sm"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Practice this Word Now</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Add Word Modal */}
      {showAddModal &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-xl space-y-4 my-8 max-h-[90vh] overflow-y-auto">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Add New {isFrench ? 'French' : 'English'} Word to Dictionary
              </h3>

              <form onSubmit={handleAddSubmit} className="space-y-3">
                <div>
                  <label className="block text-slate-400 mb-1">
                    {isFrench ? 'French Word (with accents)' : 'English Word'}
                  </label>
                  <input
                    type="text"
                    required
                    value={addForm.word}
                    onChange={(e) => setAddForm({ ...addForm, word: e.target.value })}
                    placeholder={isFrench ? 'e.g. bibliothèque' : 'e.g. accommodate'}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">
                    {isFrench ? 'English Translation / Meaning' : 'Definition'}
                  </label>
                  <input
                    type="text"
                    required
                    value={addForm.translation}
                    onChange={(e) => setAddForm({ ...addForm, translation: e.target.value })}
                    placeholder="e.g. library, to accommodate"
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Level (1-6)</label>
                    <select
                      value={addForm.level}
                      onChange={(e) => setAddForm({ ...addForm, level: Number(e.target.value) })}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                    >
                      {[1, 2, 3, 4, 5, 6].map((l) => (
                        <option key={l} value={l}>Level {l}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">Part of Speech</label>
                    <select
                      value={addForm.partOfSpeech}
                      onChange={(e) => setAddForm({ ...addForm, partOfSpeech: e.target.value })}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                    >
                      {PARTS_OF_SPEECH.filter((p) => p.id).map((pos) => (
                        <option key={pos.id} value={pos.id}>{pos.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Theme</label>
                    <select
                      value={addForm.theme}
                      onChange={(e) => setAddForm({ ...addForm, theme: e.target.value })}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                    >
                      {THEMES.filter((t) => t.id).map((t) => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </div>

                  {isFrench && (
                    <div>
                      <label className="block text-slate-400 mb-1">Gender</label>
                      <select
                        value={addForm.gender}
                        onChange={(e) => setAddForm({ ...addForm, gender: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                      >
                        <option value="n/a">N/A</option>
                        <option value="masculine">Masculine (♂)</option>
                        <option value="feminine">Feminine (♀)</option>
                        <option value="both">Both</option>
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Phonetic IPA (optional)</label>
                  <input
                    type="text"
                    value={addForm.phonetic}
                    onChange={(e) => setAddForm({ ...addForm, phonetic: e.target.value })}
                    placeholder="/fʁɑ̃.sɛ/ or /əˈkɒm.ə.deɪt/"
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Irregular Plural (optional)</label>
                  <input
                    type="text"
                    value={addForm.irregularPlural}
                    onChange={(e) => setAddForm({ ...addForm, irregularPlural: e.target.value })}
                    placeholder="e.g. travaux, yeux, phenomena"
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Etymology (optional)</label>
                  <input
                    type="text"
                    value={addForm.etymology}
                    onChange={(e) => setAddForm({ ...addForm, etymology: e.target.value })}
                    placeholder="Latin/Greek origin"
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Memory Hook / Mnemonic (optional)</label>
                  <input
                    type="text"
                    value={addForm.memoryHook}
                    onChange={(e) => setAddForm({ ...addForm, memoryHook: e.target.value })}
                    placeholder="Mnemonic or association tip"
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingAdd}
                    className="px-5 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs"
                  >
                    {isSubmittingAdd ? 'Saving…' : 'Add to Catalogue'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
