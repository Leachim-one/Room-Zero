import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import voiceAudioService from '../services/voiceAudioService';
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
  { id: 'interjection', label: 'Interjection' },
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
  const [visibleLimit, setVisibleLimit] = useState(60);

  useEffect(() => {
    setVisibleLimit(60);
  }, [language, searchQuery, selectedLevel, selectedCategory, selectedTheme, selectedPartOfSpeech]);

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

  // Unified SpeechSynthesis routed through Natural/Neural Voice Ranking
  const speakWord = (text) => {
    if (!text) return;
    voiceAudioService.speakLanguageWord(text, isFrench ? 'french' : 'english');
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
    <div className="space-y-5 font-sans text-sm">
      {/* Top Banner & "Get Word to Try" Action Bar */}
      <div className="p-5 sm:p-6 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                {isFrench ? 'French Orthographic Catalogue' : 'English Spelling Dictionary'}
              </span>
              <span className="text-xs text-[var(--text-secondary)] rz-num">{totalCount} Catalogue Entries</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold font-display text-[var(--text-primary)]">
              {isFrench
                ? 'French Word Catalogue & Interactive Dictionary'
                : 'English Spelling & Vocabulary Catalogue'}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-xl mt-1">
              Browse words by level, theme, and part of speech. Click any entry to inspect IPA, etymology, memory hooks, and practice spelling instantly.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleGetRandomWord}
              disabled={isLoadingTrial}
              className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isLoadingTrial ? 'Drawing Word...' : 'Get Word for Me to Try'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-[var(--text-primary)] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Word</span>
            </button>
          </div>
        </div>

        {/* Interactive Trial Chamber (When active) */}
        {activeTrialWord && (
          <div className="p-4 sm:p-5 rounded-[var(--r-lg)] border border-[var(--info-border)] bg-[var(--info-tint)] space-y-4 animate-fade-in">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-surface)] text-[var(--info-text)] font-semibold">
                  Dictionary Challenge · Level {activeTrialWord.level}
                </span>
                <span className="text-[var(--text-secondary)]">Category: {activeTrialWord.category}</span>
                <span className="text-[var(--text-secondary)]">· Part of Speech: {activeTrialWord.partOfSpeech}</span>
                {activeTrialWord.gender && activeTrialWord.gender !== 'n/a' && (
                  <span className="text-[var(--accent-text)]">· Gender: {activeTrialWord.gender}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveTrialWord(null)}
                className="min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium"
              >
                Close Challenge
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-center sm:text-left space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)] block">
                  {isFrench ? 'English Meaning / Clue' : 'Definition'}
                </span>
                <div className="text-xl sm:text-2xl font-bold font-display text-[var(--text-primary)]">
                  "{activeTrialWord.meaning}"
                </div>
                {activeTrialWord.phonetic && (
                  <span className="text-xs text-[var(--text-secondary)] font-mono block">
                    Phonetic: {activeTrialWord.phonetic}
                  </span>
                )}
                {activeTrialWord.irregularPlural && (
                  <span className="text-xs text-[var(--accent-text)] font-mono block">
                    Irregular Plural: {activeTrialWord.irregularPlural}
                  </span>
                )}
                {activeTrialWord.notes && (
                  <span className="text-xs text-[var(--text-secondary)] italic block">
                    Note: {activeTrialWord.notes}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => speakWord(activeTrialWord.targetWord)}
                className="min-h-[44px] px-4 py-2.5 rounded-[var(--r-md)] border border-[var(--info-border)] bg-[var(--bg-surface)] text-[var(--info-text)] hover:bg-[var(--bg-elevated)] inline-flex items-center justify-center gap-2 font-semibold text-sm transition-colors shrink-0"
              >
                <Volume2 className="w-4 h-4" />
                <span>Hear Pronunciation</span>
              </button>
            </div>

            {/* Trial Typing Input */}
            <form onSubmit={handleCheckTrial} className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row gap-2">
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
                  className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] font-mono text-base font-semibold focus:outline-none focus:border-[var(--accent)]"
                  autoFocus
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-6 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-semibold text-sm transition-colors"
                >
                  Verify
                </button>
              </div>

              {/* French Accents Toolbar */}
              {isFrench && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-xs text-[var(--text-secondary)] block">Accents:</span>
                  <div className="grid grid-cols-5 min-[360px]:grid-cols-6 sm:grid-cols-7 gap-1.5">
                    {FRENCH_ACCENTS.map((char) => (
                      <button
                        key={char}
                        type="button"
                        onClick={() => insertAccent(char)}
                        className="min-h-[44px] w-full rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold text-base hover:bg-[var(--bg-inset)] transition-colors"
                      >
                        {char}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* Trial Feedback */}
            {trialFeedback && (
              <div
                className={`p-4 rounded-[var(--r-md)] border text-xs flex flex-col gap-3 animate-fade-in ${
                  trialFeedback.isCorrect
                    ? 'border-[var(--success-border)] bg-[var(--success-tint)] text-[var(--success-text)]'
                    : 'border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-start gap-3">
                    {trialFeedback.isCorrect ? (
                      <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-[var(--success)] mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 flex-shrink-0 text-[var(--danger)] mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <div className="font-bold text-sm">
                        {trialFeedback.isCorrect ? 'Correct!' : 'Incorrect'}
                      </div>
                      <p>{trialFeedback.message}</p>
                      {!trialFeedback.isCorrect && (
                        <div className="pt-1 flex flex-wrap items-center gap-3">
                          <span>
                            Target: <strong className="font-mono text-[var(--success-text)]">{trialFeedback.expected}</strong>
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
                    className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--info-border)] bg-[var(--bg-surface)] text-[var(--info-text)] font-semibold text-xs hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isLookingUpUsage ? 'Loading...' : 'Meaning / Use Case'}</span>
                  </button>
                </div>

                {lookupUsage && (
                  <div className="p-3 rounded-[var(--r-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] space-y-1">
                    <div>
                      <strong>Meaning:</strong> {lookupUsage.meaning}
                    </div>
                    {lookupUsage.useCase && (
                      <div>
                        <strong>Use Case:</strong> {lookupUsage.useCase}
                      </div>
                    )}
                    {lookupUsage.exampleSentence && (
                      <div className="italic text-[var(--text-secondary)]">"{lookupUsage.exampleSentence}"</div>
                    )}
                    {lookupUsage.spellingBreakdown && (
                      <div className="font-mono text-[var(--warning-text)]">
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
        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col gap-3">
          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search words, meanings, etymology..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] text-base"
            />
          </form>

          {/* Filter Selectors */}
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-5 gap-2.5 w-full">
            <select
              aria-label="Filter by level"
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="">All Levels</option>
              {[1, 2, 3, 4, 5, 6].map((l) => (
                <option key={l} value={l}>Level {l}</option>
              ))}
            </select>

            <select
              aria-label="Filter by theme"
              value={selectedTheme}
              onChange={(e) => setSelectedTheme(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
            >
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>

            <select
              aria-label="Filter by part of speech"
              value={selectedPartOfSpeech}
              onChange={(e) => setSelectedPartOfSpeech(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
            >
              {PARTS_OF_SPEECH.map((pos) => (
                <option key={pos.id} value={pos.id}>{pos.label}</option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="">All Categories</option>
              {isFrench ? (
                <>
                  <option value="common">Common</option>
                  <option value="accents">Accents</option>
                  <option value="double_and_silent_letters">Double &amp; Silent Letters</option>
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
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-[var(--text-primary)] font-semibold text-sm inline-flex items-center justify-center gap-1.5 min-[420px]:col-span-2 lg:col-span-1"
              title="Reset filters and reload"
            >
              <RotateCcw className="w-4 h-4 text-[var(--text-secondary)]" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Words Grid Display */}
      {loading ? (
        <div className="py-12 text-center text-[var(--text-secondary)]">Loading dictionary catalogue…</div>
      ) : words.length === 0 ? (
        <div className="p-8 text-center rounded-[var(--r-lg)] border border-dashed border-[var(--border-strong)] text-[var(--text-secondary)]">
          No words found matching your search. Try adjusting your filters or click "Add Word".
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {words.slice(0, visibleLimit).map((item) => {
            const wordText = isFrench ? item.french : item.word;
            const meaningText = isFrench ? item.english : item.definition;

            return (
              <div
                key={item._id}
                className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  {/* Badges row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-inset)] text-[var(--text-secondary)] rz-num">
                        Lvl {item.level}
                      </span>
                      {item.partOfSpeech && (
                        <span className="text-xs font-medium px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--info-tint)] text-[var(--info-text)] border border-[var(--info-border)]">
                          {item.partOfSpeech}
                        </span>
                      )}
                      {item.gender && item.gender !== 'n/a' && (
                        <span className="text-xs font-medium px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                          {item.gender === 'masculine' ? 'Masc' : item.gender === 'feminine' ? 'Fém' : item.gender}
                        </span>
                      )}
                      {item.theme && (
                        <span className="text-xs px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-inset)] text-[var(--text-secondary)]">
                          {item.theme.replace('_', ' ')}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => speakWord(wordText)}
                      className="min-w-[44px] min-h-[44px] p-2 rounded-[var(--r-md)] border border-[var(--border-subtle)] hover:bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--accent-text)] transition-colors inline-flex items-center justify-center shrink-0"
                      title="Pronounce word"
                      aria-label={`Pronounce ${wordText}`}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Word title & IPA */}
                  <div>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
                        {wordText}
                      </h3>
                      {item.phonetic && (
                        <span className="text-xs text-[var(--text-secondary)] font-mono">
                          {item.phonetic}
                        </span>
                      )}
                    </div>
                    <p className="text-[var(--text-secondary)] text-sm mt-0.5 leading-snug">
                      {meaningText}
                    </p>
                  </div>

                  {/* Irregular Plural if present */}
                  {item.irregularPlural && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--r-sm)] bg-[var(--warning-tint)] text-[var(--warning-text)] border border-[var(--warning-border)] text-xs font-mono">
                      <span>Plural:</span>
                      <strong className="font-bold">{item.irregularPlural}</strong>
                    </div>
                  )}

                  {/* Example sentence or notes */}
                  {(item.exampleSentence || item.notes) && (
                    <p className="text-xs text-[var(--text-secondary)] italic border-t border-[var(--border-subtle)] pt-2 line-clamp-2">
                      "{item.exampleSentence || item.notes}"
                    </p>
                  )}
                </div>

                {/* Card footer actions */}
                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLookupUsage(null);
                      setSelectedWordDetail(item);
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] hover:bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Info className="w-4 h-4" />
                    <span>Details</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startWordTrial(item)}
                    className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-[var(--text-primary)] font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>Practice Now</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  </button>
                </div>
              </div>
            );
          })}
          </div>
          {words.length > visibleLimit && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
              >
                Show more ({words.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Rich Word Detail Modal */}
      {selectedWordDetail &&
        createPortal(
          <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--bg-scrim)] p-4 overflow-y-auto">
            <div className="w-full max-w-lg rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-lg)] space-y-5 animate-fade-in my-8 max-h-[90vh] overflow-y-auto">
              {/* Header with Title and Voice */}
              <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-inset)] text-[var(--text-secondary)] text-xs font-semibold">
                      Level {selectedWordDetail.level}
                    </span>
                    {selectedWordDetail.partOfSpeech && (
                      <span className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--info-tint)] text-[var(--info-text)] border border-[var(--info-border)] text-xs font-semibold">
                        {selectedWordDetail.partOfSpeech}
                      </span>
                    )}
                    {selectedWordDetail.gender && selectedWordDetail.gender !== 'n/a' && (
                      <span className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-semibold">
                        {selectedWordDetail.gender === 'masculine' ? 'Masculine' : selectedWordDetail.gender === 'feminine' ? 'Feminine' : selectedWordDetail.gender}
                      </span>
                    )}
                    {selectedWordDetail.theme && (
                      <span className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-inset)] text-[var(--text-secondary)] text-xs">
                        {selectedWordDetail.theme.replace('_', ' ')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-3 pt-1 flex-wrap">
                    <h2 className="text-2xl font-bold font-display text-[var(--text-primary)]">
                      {isFrench ? selectedWordDetail.french : selectedWordDetail.word}
                    </h2>
                    {selectedWordDetail.phonetic && (
                      <span className="text-sm font-mono text-[var(--text-secondary)]">
                        {selectedWordDetail.phonetic}
                      </span>
                    )}
                  </div>

                  <div className="text-sm text-[var(--text-secondary)] font-medium">
                    {isFrench ? selectedWordDetail.english : selectedWordDetail.definition}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      speakWord(isFrench ? selectedWordDetail.french : selectedWordDetail.word)
                    }
                    className="min-w-[44px] min-h-[44px] p-2.5 rounded-[var(--r-md)] bg-[var(--info-tint)] hover:opacity-90 text-[var(--info-text)] border border-[var(--info-border)] transition-opacity inline-flex items-center justify-center"
                    title="Pronounce word"
                    aria-label="Pronounce word"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedWordDetail(null)}
                    className="min-w-[44px] min-h-[44px] p-2 rounded-[var(--r-md)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-inset)] text-base inline-flex items-center justify-center"
                    aria-label="Close details"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Irregular Plural section */}
              {selectedWordDetail.irregularPlural && (
                <div className="p-3.5 rounded-[var(--r-md)] border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)] space-y-1">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    <span>Irregular Plural Form</span>
                  </div>
                  <div className="text-sm font-mono font-bold">
                    {selectedWordDetail.irregularPlural}
                  </div>
                </div>
              )}

              {/* Etymology Section */}
              {selectedWordDetail.etymology && (
                <div className="p-3.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1">
                  <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[var(--info)]" />
                    <span>Etymology &amp; Historical Roots</span>
                  </div>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                    {selectedWordDetail.etymology}
                  </p>
                </div>
              )}

              {/* Memory Hook / Mnemonic Section */}
              {selectedWordDetail.memoryHook && (
                <div className="p-3.5 rounded-[var(--r-md)] border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)] space-y-1">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4" />
                    <span>Memory Hook &amp; Orthographic Mnemonic</span>
                  </div>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                    {selectedWordDetail.memoryHook}
                  </p>
                </div>
              )}

              {/* Example Sentences */}
              {(selectedWordDetail.exampleSentence || selectedWordDetail.notes) && (
                <div className="p-3.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1.5">
                  <div className="text-xs font-semibold text-[var(--text-secondary)]">
                    Contextual Example
                  </div>
                  <p className="text-sm italic text-[var(--text-primary)]">
                    « {selectedWordDetail.exampleSentence || selectedWordDetail.notes} »
                  </p>
                  {selectedWordDetail.exampleSentenceEn && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      "{selectedWordDetail.exampleSentenceEn}"
                    </p>
                  )}
                </div>
              )}

              {/* Accepted Grammatical Inflections */}
              {Array.isArray(selectedWordDetail.acceptedForms) &&
                selectedWordDetail.acceptedForms.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                      Accepted Morphological &amp; Grammatical Forms
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedWordDetail.acceptedForms.map((form) => (
                        <span
                          key={form}
                          className="px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--bg-inset)] text-[var(--text-primary)] font-mono text-xs"
                        >
                          {form}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              {/* Use-Case Lookup Output inside Modal */}
              {lookupUsage && (
                <div className="p-3.5 rounded-[var(--r-md)] border border-[var(--info-border)] bg-[var(--info-tint)] space-y-1.5 text-xs">
                  <div className="text-xs font-semibold text-[var(--info-text)]">
                    Meaning &amp; Everyday Use Case
                  </div>
                  <p className="text-[var(--text-primary)]">{lookupUsage.meaning}</p>
                  {lookupUsage.useCase && (
                    <p className="text-[var(--text-secondary)]">
                      <strong>Use case:</strong> {lookupUsage.useCase}
                    </p>
                  )}
                  {lookupUsage.exampleSentence && (
                    <p className="italic text-[var(--text-secondary)]">"{lookupUsage.exampleSentence}"</p>
                  )}
                  {lookupUsage.spellingBreakdown && (
                    <p className="font-mono text-[var(--warning-text)]">
                      Breakdown: {lookupUsage.spellingBreakdown}
                    </p>
                  )}
                </div>
              )}

              {/* Actions Footer */}
              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedWordDetail(null)}
                  className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-sm font-medium text-[var(--text-primary)]"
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
                    className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] border border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)] font-semibold text-xs inline-flex items-center gap-1.5 hover:opacity-90"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isLookingUpUsage ? 'Loading...' : 'Meaning / Use Case'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startWordTrial(selectedWordDetail)}
                    className="min-h-[44px] px-5 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-semibold text-sm inline-flex items-center gap-2 transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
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
          <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--bg-scrim)] p-4 overflow-y-auto">
            <div className="w-full max-w-md rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-lg)] space-y-4 my-8 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-bold font-display text-[var(--text-primary)]">
                Add New {isFrench ? 'French' : 'English'} Word to Dictionary
              </h3>

              <form onSubmit={handleAddSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    {isFrench ? 'French Word (with accents)' : 'English Word'}
                  </label>
                  <input
                    type="text"
                    required
                    value={addForm.word}
                    onChange={(e) => setAddForm({ ...addForm, word: e.target.value })}
                    placeholder={isFrench ? 'e.g. bibliothèque' : 'e.g. accommodate'}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base font-mono focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    {isFrench ? 'English Translation / Meaning' : 'Definition'}
                  </label>
                  <input
                    type="text"
                    required
                    value={addForm.translation}
                    onChange={(e) => setAddForm({ ...addForm, translation: e.target.value })}
                    placeholder="e.g. library, to accommodate"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Level (1-6)</label>
                    <select
                      value={addForm.level}
                      onChange={(e) => setAddForm({ ...addForm, level: Number(e.target.value) })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
                    >
                      {[1, 2, 3, 4, 5, 6].map((l) => (
                        <option key={l} value={l}>Level {l}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Part of Speech</label>
                    <select
                      value={addForm.partOfSpeech}
                      onChange={(e) => setAddForm({ ...addForm, partOfSpeech: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
                    >
                      {PARTS_OF_SPEECH.filter((p) => p.id).map((pos) => (
                        <option key={pos.id} value={pos.id}>{pos.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Theme</label>
                    <select
                      value={addForm.theme}
                      onChange={(e) => setAddForm({ ...addForm, theme: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
                    >
                      {THEMES.filter((t) => t.id).map((t) => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </div>

                  {isFrench && (
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Gender</label>
                      <select
                        value={addForm.gender}
                        onChange={(e) => setAddForm({ ...addForm, gender: e.target.value })}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
                      >
                        <option value="n/a">N/A</option>
                        <option value="masculine">Masculine</option>
                        <option value="feminine">Feminine</option>
                        <option value="both">Both</option>
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Phonetic IPA (optional)</label>
                  <input
                    type="text"
                    value={addForm.phonetic}
                    onChange={(e) => setAddForm({ ...addForm, phonetic: e.target.value })}
                    placeholder="/fʁɑ̃.sɛ/ or /əˈkɒm.ə.deɪt/"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base font-mono focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Irregular Plural (optional)</label>
                  <input
                    type="text"
                    value={addForm.irregularPlural}
                    onChange={(e) => setAddForm({ ...addForm, irregularPlural: e.target.value })}
                    placeholder="e.g. travaux, yeux, phenomena"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base font-mono focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Etymology (optional)</label>
                  <input
                    type="text"
                    value={addForm.etymology}
                    onChange={(e) => setAddForm({ ...addForm, etymology: e.target.value })}
                    placeholder="Latin/Greek origin"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Memory Hook / Mnemonic (optional)</label>
                  <input
                    type="text"
                    value={addForm.memoryHook}
                    onChange={(e) => setAddForm({ ...addForm, memoryHook: e.target.value })}
                    placeholder="Mnemonic or association tip"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)] text-base focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-sm font-medium text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingAdd}
                    className="min-h-[44px] px-5 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-semibold text-sm"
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
