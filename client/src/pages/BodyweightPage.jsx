import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import {
  Dumbbell,
  Play,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Flame,
  Clock,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  TrendingUp,
  Award,
  Layers,
  Zap,
  Info,
  Check,
  Pause,
  Shuffle,
  SkipForward,
  BookOpen,
  Search,
  AlertTriangle,
  Grid,
  Volume2,
  Heart,
  VolumeX,
  ShieldCheck,
  Activity,
  HelpCircle,
  Sliders,
  Send,
} from 'lucide-react';
import ExerciseFigure from '../components/ExerciseFigure.jsx';
import ExerciseSwapModal from '../components/ExerciseSwapModal.jsx';
import ExerciseDetailModal from '../components/ExerciseDetailModal.jsx';
import PreWorkoutSetupModal from '../components/workout/PreWorkoutSetupModal.jsx';
import AutomaticWorkoutPlayer, {
  clearActiveWorkoutCheckpoint,
  readActiveWorkoutCheckpoint,
} from '../components/workout/AutomaticWorkoutPlayer.jsx';
import ProfileGoalsTab from '../components/profile/ProfileGoalsTab.jsx';
import NutritionFuelTab from '../components/nutrition/NutritionFuelTab.jsx';
import WeeklyProgramPlanner from '../components/program/WeeklyProgramPlanner.jsx';
import PostWorkoutFeedbackModal from '../components/workout/PostWorkoutFeedbackModal.jsx';
import DailyCheckInModal from '../components/wellbeing/DailyCheckInModal.jsx';
import FeelDownModal from '../components/wellbeing/FeelDownModal.jsx';
import WellbeingHistoryCard from '../components/wellbeing/WellbeingHistoryCard.jsx';
import CardioShell from '../components/cardio/CardioShell.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import BodyForgeLevelBar from '../components/BodyForgeLevelBar.jsx';
import SkillTreePage from '../components/SkillTreePage.jsx';
import { computeLiveSetCoachFeedback } from '../services/bodyForgeCoachClient.js';
import {
  isWithinQuietHours,
  filterSessionForQuietMode,
} from '../services/exerciseAlternatives.js';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useNowActions } from '../context/NowContext.jsx';
import { useFeatureToggles } from '../context/FeatureTogglesContext.jsx';
import {
  buildGuidedExerciseScript,
  formatRestAnnouncement,
  resolveGuidedAudioState,
} from '../config/workoutVoiceConfig.js';
import voiceAudioService from '../services/voiceAudioService.js';
import { getExercise } from '../config/exerciseRegistry.js';
import { getMuscle } from '../config/muscleTaxonomy.js';
import {
  EFFORT_SCALE_ANCHORS,
  EXERTION_HELP_COPY,
  getEffortAnchorText,
  computeDurationWeightedRPE,
  computeFosterTrainingLoad,
} from '../utils/exertion.js';

const TIER_RANK = {
  beginner: 1,
  novice: 2,
  intermediate: 3,
  advanced: 4,
  elite: 5,
};

export function validateClientSetVolume(rawValue) {
  if (rawValue === '' || rawValue === null || rawValue === undefined || typeof rawValue === 'boolean') {
    return { valid: false, value: null, error: 'Enter a whole number 0 or higher.' };
  }
  const parsed = typeof rawValue === 'number' ? rawValue : Number(String(rawValue).trim());
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
    return { valid: false, value: null, error: 'Reps/hold must be a whole integer >= 0 (no negatives or decimals).' };
  }
  return { valid: true, value: parsed, error: null };
}

const CATALOGUE_STATE_STORAGE_KEY = 'bf_catalogue_view_state_v1';

const loadSavedCatalogueState = () => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(CATALOGUE_STATE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const MUSCLE_GROUPS = [
  { key: 'chest', label: 'Chest (Push-Ups)' },
  { key: 'abs', label: 'Abs & Core' },
  { key: 'back', label: 'Back & Pulling' },
  { key: 'shoulders', label: 'Shoulders & Overhead' },
  { key: 'legs', label: 'Legs & Quads' },
  { key: 'glutes', label: 'Glutes & Posterior' },
  { key: 'triceps', label: 'Triceps' },
  { key: 'biceps', label: 'Biceps & Arms' },
  { key: 'conditioning', label: 'Conditioning' },
];

const TAB_SECTIONS = [
  {
    title: 'Train',
    tabs: [
      { key: 'planner', slug: 'weekly', label: 'Weekly Split', icon: Calendar, testId: 'weekly-split-tab-btn' },
      { key: 'player', slug: 'workout', label: 'Workout Chamber', icon: Dumbbell, testId: 'workout-chamber-tab-btn' },
      { key: 'catalogue', slug: 'catalogue', label: 'Catalogue', icon: BookOpen, testId: 'catalogue-tab-btn' },
      { key: 'cardio', slug: 'cardio', label: 'Cardio', icon: Activity, testId: 'cardio-tab-btn' },
    ],
  },
  {
    title: 'Progress',
    tabs: [
      { key: 'stats', slug: 'progress', label: 'PRs & Volume', icon: TrendingUp, testId: 'prs-volume-tab-btn' },
    ],
  },
  {
    title: 'Me',
    tabs: [
      { key: 'profile', slug: 'profile', label: 'Profile & Goals', icon: Award, testId: 'profile-goals-tab-btn' },
      { key: 'fuel', slug: 'fuel', label: 'Fuel & Macros', icon: Flame, testId: 'nutrition-fuel-tab-btn' },
      { key: 'wellbeing', slug: 'wellbeing', label: 'Wellbeing', icon: Heart, testId: 'wellbeing-tab-btn' },
    ],
  },
];

const ALL_TABS = TAB_SECTIONS.flatMap((s) => s.tabs);

const TAB_SLUG_TO_MODE = {
  weekly: 'planner',
  planner: 'planner',
  split: 'planner',
  workout: 'player',
  player: 'player',
  chamber: 'player',
  catalogue: 'catalogue',
  catalog: 'catalogue',
  exercises: 'catalogue',
  cardio: 'cardio',
  run: 'cardio',
  running: 'cardio',
  progress: 'stats',
  stats: 'stats',
  prs: 'stats',
  profile: 'profile',
  goals: 'profile',
  fuel: 'fuel',
  nutrition: 'fuel',
  macros: 'fuel',
  wellbeing: 'wellbeing',
  recovery: 'wellbeing',
  skills: 'skills',
  ladders: 'skills',
};

const MODE_TO_SLUG = {
  planner: 'weekly',
  player: 'workout',
  catalogue: 'catalogue',
  cardio: 'cardio',
  stats: 'progress',
  profile: 'profile',
  fuel: 'fuel',
  wellbeing: 'wellbeing',
  skills: 'skills',
};

export const BodyweightPage = () => {
  const toast = useToast();
  const { preferences } = usePreferences();
  const { getNowMs } = useNowActions();
  const { isFeatureEnabled } = useFeatureToggles();
  const cardioEnabled = isFeatureEnabled('bodyweight.cardio');
  const fuelEnabled = isFeatureEnabled('bodyweight.fuel');
  const wellbeingEnabled = isFeatureEnabled('bodyweight.wellbeing');
  const visibleTabSections = TAB_SECTIONS.map((section) => ({
    ...section,
    tabs: section.tabs.filter((t) => {
      if (t.key === 'cardio') return cardioEnabled;
      if (t.key === 'fuel') return fuelEnabled;
      if (t.key === 'wellbeing') return wellbeingEnabled;
      return true;
    }),
  })).filter((s) => s.tabs.length > 0);
  const visibleAllTabs = visibleTabSections.flatMap((s) => s.tabs);
  const { tab, exerciseKey } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [viewMode, setViewMode] = useState(() => {
    if (exerciseKey) return 'catalogue';
    if (tab && TAB_SLUG_TO_MODE[tab]) {
      return TAB_SLUG_TO_MODE[tab];
    }
    return 'planner';
  });

  const [isDesktop, setIsDesktop] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 1100 : true
  );

  const mobileTabStripRef = useRef(null);
  const activeTabButtonRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1100px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Sync route param with viewMode
  useEffect(() => {
    if (exerciseKey) {
      if (viewMode !== 'catalogue') {
        setViewMode('catalogue');
      }
      return;
    }
    if (tab && TAB_SLUG_TO_MODE[tab]) {
      const targetMode = TAB_SLUG_TO_MODE[tab];
      if (targetMode !== viewMode) {
        setViewMode(targetMode);
      }
    } else if (!tab && location.pathname === '/bodyweight') {
      if (viewMode !== 'planner') {
        setViewMode('planner');
      }
    }
  }, [tab, exerciseKey, location.pathname]);

  const changeViewMode = (mode, updateHistory = true) => {
    setViewMode(mode);
    if (updateHistory) {
      const slug = MODE_TO_SLUG[mode] || mode;
      navigate(`/bodyweight/${slug}`);
    }
  };

  const handleTabClick = (tabKey) => {
    if (tabKey === 'player' && !activeSession && !workoutResult) {
      handleLaunchSession(selectedMuscle, null, { handsFree: false });
    } else {
      changeViewMode(tabKey);
    }
  };

  useEffect(() => {
    if (activeTabButtonRef.current && mobileTabStripRef.current) {
      activeTabButtonRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [viewMode]);

  const handleTabKeyDown = (e, currentKey) => {
    const currentIndex = visibleAllTabs.findIndex((t) => t.key === currentKey);
    if (currentIndex === -1) return;

    let targetIndex = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      targetIndex = (currentIndex + 1) % visibleAllTabs.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      targetIndex = (currentIndex - 1 + visibleAllTabs.length) % visibleAllTabs.length;
    } else if (e.key === 'Home') {
      e.preventDefault();
      targetIndex = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      targetIndex = visibleAllTabs.length - 1;
    }

    if (targetIndex !== -1) {
      const nextTab = visibleAllTabs[targetIndex];
      handleTabClick(nextTab.key);
      setTimeout(() => {
        const btn = document.querySelector(`[data-testid="${nextTab.testId}"]`);
        if (btn) btn.focus();
      }, 50);
    }
  };
  const [scheduleData, setScheduleData] = useState(null);
  const [selectedMuscle, setSelectedMuscle] = useState('chest');
  const [activeSession, setActiveSession] = useState(null);
  const [currentExIdx, setCurrentExIdx] = useState(0);
  const [currentSetIdx, setCurrentSetIdx] = useState(0);

  // Catalogue & Modal state (WP-R5 + R1 C5)
  const initialCatalogueState = loadSavedCatalogueState();
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [selectedDetailExercise, setSelectedDetailExercise] = useState(null);
  const detailOriginRef = useRef(location.state?.from || initialCatalogueState.from || 'catalogue');
  const catalogueRestoreRef = useRef({
    scrollY: initialCatalogueState.scrollY || 0,
    focusedKey: initialCatalogueState.focusedKey || null,
    pendingRestore: Boolean(initialCatalogueState.pendingRestore),
  });

  const [catalogueList, setCatalogueList] = useState([]);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueMuscle, setCatalogueMuscle] = useState(
    initialCatalogueState.muscle || 'all'
  );
  const [catalogueSearch, setCatalogueSearch] = useState(
    initialCatalogueState.search || ''
  );
  const [catalogueSort, setCatalogueSort] = useState(
    initialCatalogueState.sort || 'progression'
  );
  const [catalogueGroup, setCatalogueGroup] = useState(
    initialCatalogueState.group || 'none'
  );
  const [cataloguePage, setCataloguePage] = useState(
    initialCatalogueState.page || 1
  );
  const [cataloguePageSize, setCataloguePageSize] = useState(
    initialCatalogueState.pageSize !== undefined ? initialCatalogueState.pageSize : 12
  );

  // Sync selected exercise with URL route /bodyweight/catalogue/:exerciseKey
  useEffect(() => {
    if (location.state?.from) {
      detailOriginRef.current = location.state.from;
    }
    if (exerciseKey) {
      setViewMode('catalogue');
      const fromCatalog = catalogueList.find(
        (item) => item.key === exerciseKey || item.exerciseId === exerciseKey
      );
      const ex = fromCatalog || getExercise(exerciseKey);
      if (ex) {
        setSelectedDetailExercise(ex);
      } else if (catalogueList.length > 0) {
        setSelectedDetailExercise(null);
      }
    } else {
      setSelectedDetailExercise(null);
    }
  }, [exerciseKey, catalogueList, location.state]);

  // Persist Catalogue controls to sessionStorage so Back / reload keeps state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        CATALOGUE_STATE_STORAGE_KEY,
        JSON.stringify({
          muscle: catalogueMuscle,
          search: catalogueSearch,
          sort: catalogueSort,
          group: catalogueGroup,
          page: cataloguePage,
          pageSize: cataloguePageSize,
          scrollY: catalogueRestoreRef.current.scrollY,
          focusedKey: catalogueRestoreRef.current.focusedKey,
          pendingRestore: catalogueRestoreRef.current.pendingRestore,
          from: detailOriginRef.current,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [catalogueMuscle, catalogueSearch, catalogueSort, catalogueGroup, cataloguePage, cataloguePageSize]);

  // Restore scroll & card focus after navigating Back from exercise detail
  useEffect(() => {
    if (
      !exerciseKey &&
      viewMode === 'catalogue' &&
      !catalogueLoading &&
      catalogueRestoreRef.current?.pendingRestore
    ) {
      const { scrollY, focusedKey } = catalogueRestoreRef.current;
      catalogueRestoreRef.current.pendingRestore = false;
      requestAnimationFrame(() => {
        if (typeof window !== 'undefined' && scrollY > 0) {
          window.scrollTo({ top: scrollY, behavior: 'auto' });
        }
        if (focusedKey && typeof document !== 'undefined') {
          const cardEl = document.querySelector(`[data-testid="catalogue-card-${focusedKey}"]`);
          if (cardEl && typeof cardEl.focus === 'function') {
            cardEl.focus({ preventScroll: true });
          }
        }
      });
    }
  }, [exerciseKey, viewMode, catalogueLoading]);

  const openExerciseDetail = (exOrKey, origin = 'catalogue') => {
    const keyStr =
      typeof exOrKey === 'string'
        ? exOrKey
        : exOrKey?.key || exOrKey?.exerciseKey || exOrKey?.exerciseId;
    if (!keyStr) return;

    detailOriginRef.current = origin;
    if (origin === 'catalogue') {
      const currentScroll = typeof window !== 'undefined' ? window.scrollY : 0;
      catalogueRestoreRef.current = {
        scrollY: currentScroll,
        focusedKey: keyStr,
        pendingRestore: true,
      };
      try {
        sessionStorage.setItem(
          CATALOGUE_STATE_STORAGE_KEY,
          JSON.stringify({
            muscle: catalogueMuscle,
            search: catalogueSearch,
            sort: catalogueSort,
            group: catalogueGroup,
            page: cataloguePage,
            pageSize: cataloguePageSize,
            scrollY: currentScroll,
            focusedKey: keyStr,
            pendingRestore: true,
            from: 'catalogue',
          })
        );
      } catch {
        // ignore storage quota errors
      }
    }

    const resolvedEx =
      (typeof exOrKey === 'object' && exOrKey?.name ? exOrKey : null) ||
      catalogueList.find((item) => item.key === keyStr) ||
      getExercise(keyStr);
    if (resolvedEx) setSelectedDetailExercise(resolvedEx);
    navigate(`/bodyweight/catalogue/${keyStr}`, {
      state: { from: origin, focusedKey: keyStr },
    });
  };

  const handleCloseExerciseDetail = () => {
    const origin = location.state?.from || detailOriginRef.current || 'catalogue';
    setSelectedDetailExercise(null);
    if (origin === 'weekly') {
      navigate('/bodyweight/weekly');
    } else if (origin === 'skills') {
      navigate('/bodyweight/skills');
    } else if (origin === 'workout') {
      navigate('/bodyweight/workout');
    } else {
      catalogueRestoreRef.current.pendingRestore = true;
      navigate('/bodyweight/catalogue');
    }
  };

  // BF-2 Hands-Free Voice Player State & R1 C4 Exertion Settings
  const [showPreWorkoutModal, setShowPreWorkoutModal] = useState(false);
  const [sendingTelegramBrief, setSendingTelegramBrief] = useState(false);
  const [telegramBriefStatus, setTelegramBriefStatus] = useState(null);
  const [pendingSession, setPendingSession] = useState(null);
  const [isHandsFreeActive, setIsHandsFreeActive] = useState(false);
  const [resumableCheckpoint, setResumableCheckpoint] = useState(() => readActiveWorkoutCheckpoint());
  const [activeCheckpointToLoad, setActiveCheckpointToLoad] = useState(null);
  const [settingsRevision, setSettingsRevision] = useState(0);
  const [swapTargetExIdx, setSwapTargetExIdx] = useState(null);
  const [rpeMode, setRpeMode] = useState(() => {
    if (typeof window === 'undefined') return 'quick';
    return localStorage.getItem('bf_rpe_mode') === 'detailed' ? 'detailed' : 'quick';
  });
  const [showExertionHelp, setShowExertionHelp] = useState(false);
  const [showSafetyProtocol, setShowSafetyProtocol] = useState(false);
  const [showCustomFocus, setShowCustomFocus] = useState(false);

  const handleChangeRpeMode = async (nextMode) => {
    const cleanMode = nextMode === 'detailed' ? 'detailed' : 'quick';
    setRpeMode(cleanMode);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('bf_rpe_mode', cleanMode);
      }
      await api.put('/bodyweight/profile', { rpeMode: cleanMode });
    } catch {
      // Non-blocking if profile fetch/save fails offline
    }
  };

  const handleSendTodayTelegram = async () => {
    setSendingTelegramBrief(true);
    setTelegramBriefStatus(null);
    try {
      const res = await api.post('/bodyweight/telegram/send-today');
      const d = res.data?.data;
      const msg =
        res.data?.message ||
        (d?.ok ? "Sent today's exercises & rest times to Telegram!" : 'Link Telegram Chat ID in Settings first.');
      setTelegramBriefStatus({ ok: Boolean(d?.ok), text: msg });
      if (d?.ok) toast.success(msg);
      else toast.info(msg);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Could not send workout to Telegram.';
      setTelegramBriefStatus({ ok: false, text: msg });
      toast.error(msg);
    } finally {
      setSendingTelegramBrief(false);
    }
  };

  // Player state
  const [repInput, setRepInput] = useState(10);
  const [holdInput, setHoldInput] = useState(0);
  const [setVolumeError, setSetVolumeError] = useState('');
  const [liveCoachNote, setLiveCoachNote] = useState('');
  const [quietMode, setQuietMode] = useState(() =>
    isWithinQuietHours(new Date(getNowMs()), preferences?.quietHours)
  );
  const [spaceAvailable, setSpaceAvailable] = useState('standard');
  const [availableEquipment, setAvailableEquipment] = useState('all');
  const [swapModalInitialMode, setSwapModalInitialMode] = useState('adaptive');
  const [guidedPhase, setGuidedPhase] = useState('IDLE');
  const [guidedCaption, setGuidedCaption] = useState('');
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [explicitMute, setExplicitMute] = useState(() => !voiceAudioService.voiceEnabled);
  const [explicitUnmuteInQuiet, setExplicitUnmuteInQuiet] = useState(false);
  const guidedTimersRef = useRef([]);
  const [setRpe, setSetRpe] = useState(7);
  const [overallRpe, setOverallRpe] = useState(7);
  const [manualRpeOverridden, setManualRpeOverridden] = useState(false);
  const [sessionNotes, setSessionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [workoutResult, setWorkoutResult] = useState(null);
  const manualRestMetaRef = useRef(null);

  // Rest timer
  const [restTimeRemaining, setRestTimeRemaining] = useState(0);
  const [isRestActive, setIsRestActive] = useState(false);
  const restIntervalRef = useRef(null);

  // Hold timer (for isometric exercises)
  const [holdTimerActive, setHoldTimerActive] = useState(false);
  const [holdTimeRemaining, setHoldTimeRemaining] = useState(0);
  const holdIntervalRef = useRef(null);

  // Analytics & PRs
  const [analytics, setAnalytics] = useState(null);

  // BF-5 Program Planner & Post-Workout Feedback State
  const [programData, setProgramData] = useState(null);
  const [isProgramLoading, setIsProgramLoading] = useState(false);
  const [progressionData, setProgressionData] = useState(null);
  const [isProgressionLoading, setIsProgressionLoading] = useState(true);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [completedSessionForFeedback, setCompletedSessionForFeedback] = useState(null);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  // BF-7 Daily Wellbeing & Mental Health Check-In State
  const [todayCheckIn, setTodayCheckIn] = useState(null);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [showFeelDownModal, setShowFeelDownModal] = useState(false);
  const [wellbeingRefreshTrigger, setWellbeingRefreshTrigger] = useState(0);

  // Fetch Today's Wellbeing Check-In (BF-7)
  const fetchTodayCheckIn = async () => {
    try {
      const res = await api.get('/bodyweight/wellbeing/today');
      setTodayCheckIn(res.data.data?.checkIn || null);
    } catch (err) {
      console.warn('Failed to load today check-in:', err);
    }
  };

  const handleCheckInComplete = (data) => {
    setTodayCheckIn(data?.log || null);
    setWellbeingRefreshTrigger((prev) => prev + 1);
    fetchSchedule();
    fetchProgram();
    fetchProgression();
  };

  // Fetch Unified R4 DAG Progression Snapshot
  const fetchProgression = async () => {
    try {
      setIsProgressionLoading(true);
      const res = await api.get('/bodyweight/progression');
      setProgressionData(res.data.data);
    } catch (err) {
      console.warn('Failed to load progression snapshot:', err);
    } finally {
      setIsProgressionLoading(false);
    }
  };

  // Calibrate placement honestly from verified history or manual Combine test
  const handleCalibrateProgression = async (payload) => {
    try {
      const res = await api.post('/bodyweight/progression/calibrate', payload);
      setProgressionData(res.data.data);
      toast.success(res.data.message || 'Placement calibrated honestly.');
      fetchProgram();
      fetchSchedule();
    } catch (err) {
      toast.error(err.message || 'Failed to calibrate placement');
    }
  };

  // Fetch Active Weekly Program (BF-5)
  const fetchProgram = async () => {
    try {
      setIsProgramLoading(true);
      const res = await api.get('/bodyweight/program/current');
      setProgramData(res.data.data);
    } catch (err) {
      console.warn('Failed to load active bodyweight program:', err);
    } finally {
      setIsProgramLoading(false);
    }
  };

  // Regenerate Weekly Program (BF-5)
  const handleRegenerateProgram = async () => {
    try {
      setIsProgramLoading(true);
      const res = await api.post('/bodyweight/program/generate');
      setProgramData(res.data.data);
      toast.success('Weekly program regenerated.');
      fetchSchedule();
      fetchProgression();
    } catch (err) {
      toast.error(err.message || 'Failed to regenerate program');
    } finally {
      setIsProgramLoading(false);
    }
  };

  // Update Combine Benchmarks (BF-5)
  const handleUpdateCombine = async (combinePayload) => {
    try {
      setIsProgramLoading(true);
      const res = await api.post('/bodyweight/program/combine', combinePayload);
      setProgramData(res.data.data.program);
      toast.success('Combine benchmarks recorded and program tuned.');
      fetchSchedule();
      fetchProgression();
    } catch (err) {
      toast.error(err.message || 'Failed to update combine assessment');
    } finally {
      setIsProgramLoading(false);
    }
  };

  // Submit Post-Workout Feedback (BF-5)
  const handleFeedbackSubmit = async (feedbackPayload) => {
    try {
      setIsSubmittingFeedback(true);
      const res = await api.post('/bodyweight/session/feedback', feedbackPayload);
      setShowFeedbackModal(false);
      setCompletedSessionForFeedback(null);
      toast.success('Biomechanical feedback recorded! Weekly program adapted.');
      fetchProgram();
      fetchSchedule();
      fetchAnalytics();
      fetchProgression();
    } catch (err) {
      toast.error(err.message || 'Failed to apply feedback');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  // Fetch Weekly Schedule & Planner
  const fetchSchedule = async () => {
    try {
      const res = await api.get('/bodyweight/schedule');
      setScheduleData(res.data.data);
      if (res.data.data?.todaySchedule?.muscleGroup !== 'rest') {
        setSelectedMuscle(res.data.data?.todaySchedule?.muscleGroup || 'chest');
      }
    } catch (err) {
      console.warn('Failed to load bodyweight schedule:', err);
    }
  };

  // Fetch Analytics & PRs
  const fetchAnalytics = async () => {
    try {
      const res = await api.get('/bodyweight/stats');
      setAnalytics(res.data.data);
    } catch (err) {
      console.warn('Failed to load bodyweight stats:', err);
    }
  };

  // Fetch Full Exercise Catalogue (WP-R5)
  const fetchCatalogue = async () => {
    setCatalogueLoading(true);
    try {
      const res = await api.get('/bodyweight/exercises');
      const raw = res.data.data;
      setCatalogueList(Array.isArray(raw) ? raw : raw?.exercises || []);
    } catch (err) {
      console.warn('Failed to load exercise catalogue:', err);
    } finally {
      setCatalogueLoading(false);
    }
  };

  const fetchProfileRpeMode = async () => {
    try {
      const res = await api.get('/bodyweight/profile');
      const mode = res.data?.data?.profile?.rpeMode;
      if (mode === 'quick' || mode === 'detailed') {
        setRpeMode(mode);
        if (typeof window !== 'undefined') {
          localStorage.setItem('bf_rpe_mode', mode);
        }
      }
    } catch {
      // Optional; ignore if unauthenticated
    }
  };

  useEffect(() => {
    fetchSchedule();
    fetchAnalytics();
    fetchCatalogue();
    fetchProgram();
    fetchProgression();
    if (wellbeingEnabled) {
      fetchTodayCheckIn();
    }
    fetchProfileRpeMode();
  }, [wellbeingEnabled]);

  useEffect(() => {
    if (viewMode !== 'skills' && !visibleAllTabs.some((t) => t.key === viewMode)) {
      setViewMode('planner');
    }
  }, [cardioEnabled, fuelEnabled, wellbeingEnabled, viewMode]);

  const handleSelectVariation = (replacement) => {
    if (!activeSession) return;
    const targetIdx = swapTargetExIdx !== null ? swapTargetExIdx : currentExIdx;
    const targetEx = activeSession.exercises[targetIdx];
    if (!targetEx) return;
    const exercisesCopy = [...activeSession.exercises];
    exercisesCopy[targetIdx] = {
      ...targetEx,
      exerciseId: replacement._id || targetEx.exerciseId,
      exerciseKey: replacement.key,
      name: replacement.name,
      tier: replacement.tier || replacement.difficulty || targetEx.tier,
      isIsometric: Boolean(replacement.isIsometric),
      cues: replacement.cues || targetEx.cues,
      commonMistakes: replacement.commonMistakes || targetEx.commonMistakes,
      safety: replacement.safety || replacement.safetyNote || targetEx.safety,
      progressionOrder: replacement.progressionOrder || targetEx.progressionOrder,
      swappedFrom: targetEx.swappedFrom || targetEx.exerciseKey,
    };
    setActiveSession({ ...activeSession, exercises: exercisesCopy });
    setSwapTargetExIdx(null);
    setShowSwapModal(false);
    toast.success(`Swapped to ${replacement.name}`);
  };

  const handleSkipWithoutPenalty = () => {
    if (!activeSession) return;
    const currentEx = activeSession.exercises[currentExIdx];
    const exercisesCopy = activeSession.exercises.map((ex, idx) =>
      idx === currentExIdx ? { ...ex, skipped: true, verificationStatus: 'verified' } : ex
    );
    setActiveSession({ ...activeSession, exercises: exercisesCopy });
    setShowSwapModal(false);
    if (currentExIdx + 1 < exercisesCopy.length) {
      const nextIdx = currentExIdx + 1;
      setCurrentExIdx(nextIdx);
      setCurrentSetIdx(0);
      setLiveCoachNote('');
      setRepInput(exercisesCopy[nextIdx].sets[0]?.targetReps || 10);
      setHoldInput(exercisesCopy[nextIdx].sets[0]?.targetHoldSec || 0);
    }
    toast.info(`Skipped ${currentEx.name} cleanly with zero streak penalty.`);
  };

  const clearGuidedTimers = () => {
    for (const id of guidedTimersRef.current) clearTimeout(id);
    guidedTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearGuidedTimers();
      voiceAudioService.cancelSpeech();
    };
  }, []);

  const speechSupported = voiceAudioService.isSpeechSupported();
  const effectiveAudioState = resolveGuidedAudioState({
    voiceEnabled: !explicitMute,
    quietMode,
    explicitUnmuteInQuiet,
    speechSupported,
    captionsEnabled,
  });

  const handleToggleGuidedMute = () => {
    if (quietMode && !explicitUnmuteInQuiet) {
      setExplicitUnmuteInQuiet(true);
      setExplicitMute(false);
      voiceAudioService.setVoiceEnabled(true);
      return;
    }
    const nextMuted = !explicitMute;
    setExplicitMute(nextMuted);
    if (nextMuted) setExplicitUnmuteInQuiet(false);
    voiceAudioService.setVoiceEnabled(!nextMuted);
  };

  const startGuidedSequence = (exObj, setObj) => {
    if (!exObj) return;
    clearGuidedTimers();
    voiceAudioService.unlockAudio();

    const script = buildGuidedExerciseScript(exObj, {
      totalSets: exObj.sets?.length || 3,
      targetReps: setObj?.targetReps,
      targetHoldSec: setObj?.targetHoldSec,
      restSec: exObj.defaultRestSec || 60,
    });

    const audio = resolveGuidedAudioState({
      voiceEnabled: !explicitMute,
      quietMode,
      explicitUnmuteInQuiet,
      speechSupported: voiceAudioService.isSpeechSupported(),
      captionsEnabled,
    });

    const speakStep = (text) => {
      setGuidedCaption(text);
      if (audio.vibrateActive) voiceAudioService.triggerVibration([70]);
      voiceAudioService.speak(text, { muted: !audio.shouldSpeak });
    };

    setGuidedPhase('INTRO');
    speakStep(script.intro);

    const t1 = setTimeout(() => {
      setGuidedPhase('COUNTDOWN');
      speakStep('3');
    }, 1400);
    const t2 = setTimeout(() => {
      setGuidedPhase('COUNTDOWN');
      speakStep('2');
    }, 2200);
    const t3 = setTimeout(() => {
      setGuidedPhase('COUNTDOWN');
      speakStep('1');
    }, 3000);
    const t4 = setTimeout(() => {
      setGuidedPhase('ACTIVE_CUES');
      speakStep(`${script.countdown[3]} ${script.activeCues[0]}`);
    }, 3800);

    guidedTimersRef.current = [t1, t2, t3, t4];
  };

  const applyContextFilterToActiveSession = (nextQuiet = quietMode, nextSpace = spaceAvailable, nextEquip = availableEquipment) => {
    if (!activeSession?.exercises?.length) return;
    const filtered = filterSessionForQuietMode(activeSession.exercises, {
      quietMode: nextQuiet,
      spaceAvailable: nextSpace,
      availableEquipment: nextEquip,
    });
    if (filtered.swappedCount > 0) {
      setActiveSession({ ...activeSession, exercises: filtered.exercises });
      toast.info(`Adapted ${filtered.swappedCount} exercise(s) for current context.`);
    }
  };

  // Generate & Launch Workout Session (defaults to autonomous hands-free Guided Mode unless manualModeOptIn is active)
  const handleLaunchSession = async (
    muscle = selectedMuscle,
    specificExerciseKey = null,
    { handsFree = true } = {}
  ) => {
    try {
      clearGuidedTimers();
      clearActiveWorkoutCheckpoint();
      setResumableCheckpoint(null);
      setActiveCheckpointToLoad(null);
      setWorkoutResult(null);
      const res = await api.get(`/bodyweight/session/generate?muscleGroup=${muscle}`);
      let session = res.data.data;
      if (specificExerciseKey && session?.exercises) {
        const exIdx = session.exercises.findIndex((e) => e.exerciseKey === specificExerciseKey);
        if (exIdx > 0) {
          const [targetEx] = session.exercises.splice(exIdx, 1);
          session.exercises.unshift(targetEx);
        } else if (exIdx === -1) {
          const match = catalogueList.find((c) => c.key === specificExerciseKey);
          if (match) {
            session.exercises.unshift({
              exerciseId: match._id,
              exerciseKey: match.key,
              name: match.name,
              muscleGroup: match.primaryMuscle || match.muscleGroups?.[0] || muscle,
              equipment: match.equipment || 'none',
              tier: match.tier || 'beginner',
              isIsometric: Boolean(match.isIsometric),
              cues: match.cues || [],
              commonMistakes: match.commonMistakes || [],
              safety: match.safety || '',
              defaultRestSec: match.defaultRestSec || 60,
              progressionChain: match.progressionChain,
              progressionOrder: match.progressionOrder || 1,
              sets: [
                {
                  setNumber: 1,
                  targetReps: match.isIsometric ? 0 : match.defaultReps || 10,
                  actualReps: 0,
                  targetHoldSec: match.isIsometric ? match.defaultHoldSec || 30 : 0,
                  actualHoldSec: 0,
                  rpe: 7,
                  completed: false,
                },
                {
                  setNumber: 2,
                  targetReps: match.isIsometric ? 0 : match.defaultReps || 10,
                  actualReps: 0,
                  targetHoldSec: match.isIsometric ? match.defaultHoldSec || 30 : 0,
                  actualHoldSec: 0,
                  rpe: 7,
                  completed: false,
                },
                {
                  setNumber: 3,
                  targetReps: match.isIsometric ? 0 : match.defaultReps || 10,
                  actualReps: 0,
                  targetHoldSec: match.isIsometric ? match.defaultHoldSec || 30 : 0,
                  actualHoldSec: 0,
                  rpe: 7,
                  completed: false,
                },
              ],
            });
          }
        }
      }
      console.log('[BodyweightPage] Session generated successfully:', session?.programName, 'Exercises:', session?.exercises?.length);
      if (quietMode || spaceAvailable === 'compact' || availableEquipment !== 'all') {
        const filtered = filterSessionForQuietMode(session.exercises || [], {
          quietMode,
          spaceAvailable,
          availableEquipment,
        });
        session = { ...session, exercises: filtered.exercises };
      }
      setActiveSession(session);
      setCurrentExIdx(0);
      setCurrentSetIdx(0);
      setLiveCoachNote('');
      setManualRpeOverridden(false);
      setOverallRpe(7);
      manualRestMetaRef.current = null;

      // Pre-fill first exercise set target
      const firstEx = session.exercises[0];
      if (firstEx) {
        setRepInput(firstEx.sets[0]?.targetReps || 10);
        setHoldInput(firstEx.sets[0]?.targetHoldSec || 0);
        setHoldTimeRemaining(firstEx.sets[0]?.targetHoldSec || 0);
      }

      const settings = voiceAudioService.getSettings();
      const shouldRunHandsFree = Boolean(handsFree && !settings.manualModeOptIn);
      setIsHandsFreeActive(shouldRunHandsFree);
      changeViewMode('player');
      toast.info(`Commencing ${session.programName}`);
    } catch (err) {
      console.error('[BodyweightPage] handleLaunchSession error:', err);
      toast.error(err.message || 'Failed to generate workout session');
    }
  };

  // BF-2: Launch Hands-Free Voice Player with Audio Calibration
  const handleLaunchVoiceWorkout = async (muscle = selectedMuscle, specificExerciseKey = null) => {
    try {
      const res = await api.get(`/bodyweight/session/generate?muscleGroup=${muscle}`);
      const session = res.data.data;
      if (specificExerciseKey && session?.exercises) {
        const exIdx = session.exercises.findIndex((e) => e.exerciseKey === specificExerciseKey);
        if (exIdx > 0) {
          const [targetEx] = session.exercises.splice(exIdx, 1);
          session.exercises.unshift(targetEx);
        } else if (exIdx === -1) {
          const match = catalogueList.find((c) => c.key === specificExerciseKey);
          if (match) {
            session.exercises.unshift({
              exerciseId: match._id,
              exerciseKey: match.key,
              name: match.name,
              muscleGroup: match.primaryMuscle || match.muscleGroups?.[0] || muscle,
              equipment: match.equipment || 'none',
              tier: match.tier || 'beginner',
              isIsometric: Boolean(match.isIsometric),
              cues: match.cues || [],
              commonMistakes: match.commonMistakes || [],
              safety: match.safety || '',
              defaultRestSec: match.defaultRestSec || 60,
              progressionChain: match.progressionChain,
              progressionOrder: match.progressionOrder || 1,
              sets: [
                {
                  setNumber: 1,
                  targetReps: match.isIsometric ? 0 : match.defaultReps || 10,
                  actualReps: 0,
                  targetHoldSec: match.isIsometric ? match.defaultHoldSec || 30 : 0,
                  actualHoldSec: 0,
                  rpe: 7,
                  completed: false,
                },
                {
                  setNumber: 2,
                  targetReps: match.isIsometric ? 0 : match.defaultReps || 10,
                  actualReps: 0,
                  targetHoldSec: match.isIsometric ? match.defaultHoldSec || 30 : 0,
                  actualHoldSec: 0,
                  rpe: 7,
                  completed: false,
                },
                {
                  setNumber: 3,
                  targetReps: match.isIsometric ? 0 : match.defaultReps || 10,
                  actualReps: 0,
                  targetHoldSec: match.isIsometric ? match.defaultHoldSec || 30 : 0,
                  actualHoldSec: 0,
                  rpe: 7,
                  completed: false,
                },
              ],
            });
          }
        }
      }
      setPendingSession(session);
      setShowPreWorkoutModal(true);
    } catch (err) {
      console.error('[BodyweightPage] handleLaunchVoiceWorkout error:', err);
      toast.error(err.message || 'Failed to generate workout session');
    }
  };

  // BF-2: Complete follow-along session from AutomaticWorkoutPlayer
  const handleCompleteFollowAlongSession = async (payload) => {
    try {
      setIsSubmitting(true);
      const res = await api.post('/bodyweight/session/submit', payload);
      setWorkoutResult(res.data.data);
      setIsHandsFreeActive(false);
      if (res.data.data?.session) {
        setCompletedSessionForFeedback(res.data.data.session);
        setShowFeedbackModal(true);
      }
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      toast.success('Workout session logged! Dashboard habit checklist auto-completed.');
      fetchSchedule();
      fetchAnalytics();
      fetchProgression();
    } catch (err) {
      toast.error(err.message || 'Failed to submit workout');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Start Rest Timer
  const startRestTimer = (seconds = 60, setMeta = null) => {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    manualRestMetaRef.current = setMeta
      ? {
          ...setMeta,
          startedAt: Date.now(),
          prescribedSec: seconds,
        }
      : null;
    setRestTimeRemaining(seconds);
    setIsRestActive(true);
    if (guidedPhase !== 'IDLE') {
      const restLine = formatRestAnnouncement(seconds);
      setGuidedPhase('REST');
      setGuidedCaption(restLine);
      voiceAudioService.speak(restLine, { muted: !effectiveAudioState.shouldSpeak });
    }

    restIntervalRef.current = setInterval(() => {
      setRestTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(restIntervalRef.current);
          setIsRestActive(false);
          manualRestMetaRef.current = null;
          toast.success('Rest concluded. Next set ready.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // N2: Skip Rest inside Manual Chamber -> log shortenedRest / restSkipped
  const handleSkipManualRest = () => {
    if (restIntervalRef.current) clearInterval(restIntervalRef.current);
    const meta = manualRestMetaRef.current;
    manualRestMetaRef.current = null;
    setIsRestActive(false);
    setRestTimeRemaining(0);

    if (meta && activeSession?.exercises?.[meta.exIdx]?.sets?.[meta.setIdx]) {
      const elapsedSec = Math.max(
        0,
        Math.round((Date.now() - meta.startedAt) / 1000)
      );
      const exercisesCopy = activeSession.exercises.map((ex, eIdx) => {
        if (eIdx !== meta.exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, sIdx) =>
            sIdx === meta.setIdx
              ? {
                  ...s,
                  restSkipped: true,
                  shortenedRest: true,
                  actualRestSec: elapsedSec,
                }
              : s
          ),
        };
      });
      setActiveSession({ ...activeSession, exercises: exercisesCopy });
    }
    toast.info('Rest skipped — flagged to progression engine as higher density.');
  };

  // Start Hold Timer for Isometrics
  const toggleHoldTimer = (targetSec = 30) => {
    if (holdTimerActive) {
      clearInterval(holdIntervalRef.current);
      setHoldTimerActive(false);
      return;
    }

    if (holdTimeRemaining <= 0) {
      setHoldTimeRemaining(targetSec);
    }

    setHoldTimerActive(true);
    holdIntervalRef.current = setInterval(() => {
      setHoldTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(holdIntervalRef.current);
          setHoldTimerActive(false);
          setHoldInput(targetSec);
          toast.success('Isometric hold target reached!');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Adjust actual reps/hold via -1 / +1 stepper without clamping to target
  const handleAdjustSetVolume = (delta) => {
    if (!currentEx) return;
    const raw = currentEx.isIsometric ? holdInput : repInput;
    const base = Number.isFinite(Number(raw)) ? Math.floor(Number(raw)) : 0;
    const nextVal = Math.max(0, base + delta);
    setSetVolumeError('');
    if (currentEx.isIsometric) {
      setHoldInput(nextVal);
    } else {
      setRepInput(nextVal);
    }
  };

  // Undo most recently logged set across the active session
  const handleUndoLastSet = () => {
    if (!activeSession?.exercises?.length) return;
    let lastExIdx = -1;
    let lastSetIdx = -1;
    for (let eIdx = activeSession.exercises.length - 1; eIdx >= 0; eIdx--) {
      const sets = activeSession.exercises[eIdx]?.sets || [];
      for (let sIdx = sets.length - 1; sIdx >= 0; sIdx--) {
        if (sets[sIdx]?.completed) {
          lastExIdx = eIdx;
          lastSetIdx = sIdx;
          break;
        }
      }
      if (lastExIdx !== -1) break;
    }
    if (lastExIdx === -1) return;

    const prevLogged = activeSession.exercises[lastExIdx].sets[lastSetIdx];
    const isIso = Boolean(activeSession.exercises[lastExIdx].isIsometric);
    const restoredVal = isIso ? prevLogged.actualHoldSec || 0 : prevLogged.actualReps || 0;

    const exercisesCopy = activeSession.exercises.map((exItem, eIdx) =>
      eIdx !== lastExIdx
        ? exItem
        : {
            ...exItem,
            sets: exItem.sets.map((s, sIdx) =>
              sIdx !== lastSetIdx
                ? s
                : { ...s, completed: false, actualReps: 0, actualHoldSec: 0 }
            ),
          }
    );

    setActiveSession({ ...activeSession, exercises: exercisesCopy });
    setCurrentExIdx(lastExIdx);
    setCurrentSetIdx(lastSetIdx);
    setSetVolumeError('');
    if (isIso) {
      setHoldInput(restoredVal);
    } else {
      setRepInput(restoredVal);
    }
    toast.info(`Undid Set ${lastSetIdx + 1} (${activeSession.exercises[lastExIdx].name}).`);
  };

  // Log Current Set & Advance (never clamp actuals to target)
  const handleCompleteSet = () => {
    if (!activeSession) return;
    const exTemplate = activeSession.exercises[currentExIdx];
    const check = validateClientSetVolume(exTemplate.isIsometric ? holdInput : repInput);
    if (!check.valid) {
      setSetVolumeError(check.error);
      toast.error(check.error);
      return;
    }
    setSetVolumeError('');

    const exercisesCopy = activeSession.exercises.map((exItem) => ({
      ...exItem,
      sets: exItem.sets.map((s) => ({ ...s })),
    }));
    const ex = exercisesCopy[currentExIdx];
    const currentSet = ex.sets[currentSetIdx];

    currentSet.actualReps = ex.isIsometric ? 0 : check.value;
    currentSet.actualHoldSec = ex.isIsometric ? check.value : 0;
    currentSet.rpe = rpeMode === 'detailed' ? Number(setRpe) || 7 : null;
    currentSet.completed = true;

    // Mark exercise as verified once any set is manually logged
    if (!ex.exerciseEffort) {
      ex.exerciseEffort = rpeMode === 'detailed' ? Number(setRpe) || 7 : 7;
    }
    ex.verificationStatus = 'verified';

    setActiveSession({ ...activeSession, exercises: exercisesCopy });
    if (!manualRpeOverridden) {
      setOverallRpe(computeDurationWeightedRPE(exercisesCopy, overallRpe));
    }

    const targetVal = ex.isIsometric ? currentSet.targetHoldSec : currentSet.targetReps;
    setLiveCoachNote(
      computeLiveSetCoachFeedback({
        setNumber: currentSetIdx + 1,
        totalSets: ex.sets.length,
        targetVal,
        actualVal: check.value,
        isHold: Boolean(ex.isIsometric),
      })
    );

    const completedMeta = { exIdx: currentExIdx, setIdx: currentSetIdx };

    // Check if more sets remain in this exercise
    if (currentSetIdx + 1 < ex.sets.length) {
      setCurrentSetIdx((prev) => prev + 1);
      const nextSet = ex.sets[currentSetIdx + 1];
      setRepInput(nextSet.completed ? nextSet.actualReps : nextSet.targetReps);
      setHoldInput(nextSet.completed ? nextSet.actualHoldSec : nextSet.targetHoldSec);
      setHoldTimeRemaining(nextSet.targetHoldSec);
      startRestTimer(ex.defaultRestSec || 60, completedMeta);
    } else if (currentExIdx + 1 < exercisesCopy.length) {
      // Advance to next exercise
      const nextExIdx = currentExIdx + 1;
      setCurrentExIdx(nextExIdx);
      setCurrentSetIdx(0);
      const nextEx = exercisesCopy[nextExIdx];
      setRepInput(nextEx.sets[0]?.targetReps || 10);
      setHoldInput(nextEx.sets[0]?.targetHoldSec || 0);
      setHoldTimeRemaining(nextEx.sets[0]?.targetHoldSec || 0);
      startRestTimer(90, completedMeta); // slightly longer rest between different exercises
      toast.info(`Exercise completed. Next up: ${nextEx.name}`);
    } else {
      toast.success('All exercises and sets completed! Review exercise effort & commit session.');
    }
  };

  // Update per-exercise anchored effort (1-10)
  const handleSetExerciseEffort = (exIdx, effort) => {
    if (!activeSession) return;
    const exercisesCopy = activeSession.exercises.map((exItem, i) =>
      i === exIdx
        ? {
            ...exItem,
            exerciseEffort: effort,
            verificationStatus: 'verified',
          }
        : exItem
    );
    setActiveSession({ ...activeSession, exercises: exercisesCopy });
    if (!manualRpeOverridden) {
      setOverallRpe(computeDurationWeightedRPE(exercisesCopy, overallRpe));
    }
  };

  // Toggle "Form broke down" for an exercise
  const handleToggleFormBrokeDown = (exIdx) => {
    if (!activeSession) return;
    const exercisesCopy = activeSession.exercises.map((exItem, i) =>
      i === exIdx
        ? {
            ...exItem,
            formBrokeDown: !exItem.formBrokeDown,
            verificationStatus: 'verified',
          }
        : exItem
    );
    setActiveSession({ ...activeSession, exercises: exercisesCopy });
  };

  // Swap Exercise Variation (Easier or Harder)
  const handleSwapVariation = async (direction = 'easier') => {
    if (!activeSession) return;
    const currentEx = activeSession.exercises[currentExIdx];

    try {
      const res = await api.post('/bodyweight/session/swap', {
        exerciseKey: currentEx.exerciseKey,
        direction,
      });

      const replacement = res.data.data;
      if (replacement.key === currentEx.exerciseKey) {
        toast.info(
          direction === 'easier'
            ? 'Already at the baseline progression step.'
            : 'Already at the maximum progression step in this chain.'
        );
        return;
      }

      const exercisesCopy = [...activeSession.exercises];
      exercisesCopy[currentExIdx] = {
        ...currentEx,
        exerciseId: replacement._id,
        exerciseKey: replacement.key,
        name: replacement.name,
        tier: replacement.tier,
        isIsometric: replacement.isIsometric,
        cues: replacement.cues,
        commonMistakes: replacement.commonMistakes,
        safety: replacement.safety,
        progressionOrder: replacement.progressionOrder,
        swappedFrom: currentEx.exerciseKey,
      };

      setActiveSession({ ...activeSession, exercises: exercisesCopy });
      toast.success(`Swapped to ${replacement.name} (${replacement.tier}).`);
    } catch (err) {
      toast.error('Failed to swap variation');
    }
  };

  // Submit Workout Session
  const handleSubmitSession = async () => {
    if (!activeSession) return;
    setIsSubmitting(true);

    const normalizedExercises = activeSession.exercises.map((exItem) => ({
      ...exItem,
      exerciseEffort:
        exItem.exerciseEffort != null ? Number(exItem.exerciseEffort) : overallRpe,
      formBrokeDown: Boolean(exItem.formBrokeDown),
      verificationStatus:
        exItem.verificationStatus ||
        (exItem.sets?.some((s) => s.completed) ? 'verified' : 'unverified_as_prescribed'),
      sets: (exItem.sets || []).map((s) => ({
        ...s,
        rpe: rpeMode === 'detailed' ? s.rpe ?? null : null,
      })),
    }));

    const durationMin = activeSession.targetDurationMin || 25;
    const sessionLoad = computeFosterTrainingLoad(overallRpe, durationMin);

    try {
      const res = await api.post('/bodyweight/session/submit', {
        muscleGroup: activeSession.muscleGroup,
        programName: activeSession.programName,
        durationMin,
        exercises: normalizedExercises,
        overallRPE: overallRpe,
        rpeMode,
        sessionLoad,
        notes: sessionNotes,
      });

      setWorkoutResult(res.data.data);
      if (res.data.data?.session) {
        setCompletedSessionForFeedback(res.data.data.session);
        setShowFeedbackModal(true);
      }
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      toast.success('Workout session logged! Dashboard habit checklist auto-completed.');
      fetchSchedule();
      fetchAnalytics();
      fetchProgression();
    } catch (err) {
      toast.error(err.message || 'Failed to submit workout');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentEx = activeSession?.exercises?.[currentExIdx];
  const currentSet = currentEx?.sets?.[currentSetIdx];
  const isLastSet =
    Boolean(activeSession?.exercises?.length) &&
    Boolean(currentEx?.sets?.length) &&
    currentExIdx === activeSession.exercises.length - 1 &&
    currentSetIdx === currentEx.sets.length - 1;

  return (
    <div className="space-y-6 sm:space-y-8 animate-fade-in font-mono max-w-full">
      {/* Top Header (Streamlined Chrome) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
              Module 04 // Body Forge
            </span>
            <button
              type="button"
              data-testid="safety-protocol-toggle-btn"
              onClick={() => setShowSafetyProtocol((prev) => !prev)}
              className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors flex items-center gap-1"
            >
              <ShieldAlert className="w-3 h-3" />
              <span>{showSafetyProtocol ? 'Hide Safety Protocol' : 'Safety Protocol'}</span>
            </button>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
            Body Forge
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl mt-0.5 font-sans">
            Zero-equipment progressive calisthenics calibrated to your schedule and recovery.
          </p>
        </div>

        {/* Quick Wellbeing Action Buttons */}
        {wellbeingEnabled && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            data-testid="daily-checkin-btn"
            onClick={() => setShowCheckInModal(true)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border shadow-sm ${
              todayCheckIn
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white border-transparent'
            }`}
            title={todayCheckIn ? 'Today check-in logged (click to edit)' : 'Complete daily check-in'}
          >
            <Heart className="w-4 h-4 fill-current shrink-0" />
            <span>{todayCheckIn ? 'Check-In ✓' : 'Daily Check-In'}</span>
          </button>

          <button
            type="button"
            data-testid="feel-down-header-btn"
            onClick={() => setShowFeelDownModal(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 text-xs font-bold transition-all flex items-center gap-2 shadow-sm"
            title="Honest reset and Mentor guidance"
          >
            <Heart className="w-4 h-4 shrink-0" />
            <span>I Feel Down</span>
          </button>
        </div>
        )}
      </div>

      {/* Collapsible Safety Guardrail Banner (hidden behind toggle to keep chrome focused) */}
      {showSafetyProtocol && (
        <div
          data-testid="safety-protocol-banner"
          className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-3"
        >
          <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5 font-sans">
            <span className="font-bold uppercase tracking-wider block font-mono">
              Safety &amp; Biomechanical Guardrail
            </span>
            <p className="leading-relaxed text-[11px] opacity-90">
              Stop immediately if you experience sharp or stabbing joint pain. The Crucible pushes
              intense muscular effort, never reckless joint strain. Sunday is a mandatory full rest
              day for central nervous system restoration.
            </p>
          </div>
        </div>
      )}

      {/* Body Forge Calisthenics Level Bar -> routes cleanly to /bodyweight/skills */}
      {viewMode !== 'skills' && (
        <BodyForgeLevelBar
          progressionData={progressionData}
          isLoading={isProgressionLoading}
          compact={viewMode !== 'stats'}
          onOpenSkillTree={() => changeViewMode('skills')}
          onCalibrate={handleCalibrateProgression}
          onInspectExercise={(exKey) => openExerciseDetail(exKey, 'catalogue')}
        />
      )}

      {/* Mobile / Tablet Horizontal Tab Strip (< 1100px) */}
      {!isDesktop && (
        <div className="sticky top-14 z-20 w-full max-w-full py-2 bg-white/95 dark:bg-[#070b14]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="relative w-full max-w-full overflow-hidden">
            <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-6 bg-gradient-to-r from-white dark:from-[#070b14] to-transparent z-10 opacity-80" />
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-white dark:from-[#070b14] to-transparent z-10 opacity-80" />

            <div
              ref={mobileTabStripRef}
              role="tablist"
              aria-label="Body Forge Navigation"
              className="flex items-center gap-1.5 overflow-x-auto min-w-0 w-full max-w-full snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-1 py-1"
            >
              {visibleAllTabs.map((tabItem) => {
                const isActive = viewMode === tabItem.key;
                return (
                  <button
                    key={tabItem.key}
                    ref={isActive ? activeTabButtonRef : null}
                    role="tab"
                    aria-selected={isActive}
                    tabIndex={isActive ? 0 : -1}
                    data-testid={tabItem.testId}
                    onClick={() => handleTabClick(tabItem.key)}
                    onKeyDown={(e) => handleTabKeyDown(e, tabItem.key)}
                    className={`snap-start shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-orange-500 ${
                      isActive
                        ? 'bg-orange-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-900/80 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <tabItem.icon className="w-4 h-4 shrink-0" />
                    <span>{tabItem.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Layout: Sticky Left Rail (>= 1100px) + Content Column */}
      <div className="min-[1100px]:grid min-[1100px]:grid-cols-[232px_minmax(0,1fr)] gap-8 items-start">
        {/* Desktop Sticky Left Rail (>= 1100px) */}
        {isDesktop && (
          <aside
            className="flex flex-col sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto w-[232px] shrink-0 space-y-6 pr-2 [scrollbar-width:thin]"
            aria-label="Body Forge Left Navigation Rail"
          >
            {visibleTabSections.map((section) => (
              <div key={section.title} className="space-y-1.5">
                <h4 className="px-3 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
                  {section.title}
                </h4>
                <nav className="space-y-1" role="tablist" aria-orientation="vertical">
                  {section.tabs.map((tabItem) => {
                    const isActive = viewMode === tabItem.key;
                    return (
                      <button
                        key={tabItem.key}
                        role="tab"
                        aria-selected={isActive}
                        tabIndex={isActive ? 0 : -1}
                        data-testid={tabItem.testId}
                        onClick={() => handleTabClick(tabItem.key)}
                        onKeyDown={(e) => handleTabKeyDown(e, tabItem.key)}
                        className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2.5 text-left border focus:outline-none focus:ring-2 focus:ring-orange-500 ${
                          isActive
                            ? 'bg-orange-600 text-white border-orange-500 shadow-sm font-black'
                            : 'bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-transparent'
                        }`}
                      >
                        <tabItem.icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-white' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        <span className="truncate">{tabItem.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            ))}
          </aside>
        )}

        {/* Content Column */}
        <main className="min-w-0 w-full space-y-6">

      {/* BF-7 Dynamic Wellbeing & Volume Calibration Banner */}
      {todayCheckIn && (todayCheckIn.intensityReduction > 0 || todayCheckIn.sessionAdjustment !== 'normal' || todayCheckIn.drillInstructorSilenced) && (
        <div
          data-testid="wellbeing-calibration-banner"
          className={`p-4 rounded-xl border text-xs flex items-start gap-3 transition-all ${
            todayCheckIn.sessionAdjustment === 'mandatory_rest'
              ? 'border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
          }`}
        >
          {todayCheckIn.sessionAdjustment === 'mandatory_rest' ? (
            <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          ) : (
            <Heart className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 font-sans flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold uppercase tracking-wider font-mono">
                {todayCheckIn.sessionAdjustment === 'mandatory_rest'
                  ? 'Mandatory Rest Enforced'
                  : `Calisthenic Volume Eased by ${Math.round(todayCheckIn.intensityReduction * 100)}%`}
              </span>
              {todayCheckIn.drillInstructorSilenced && (
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-900/10 dark:bg-white/10 text-slate-700 dark:text-slate-300 flex items-center gap-1 font-semibold">
                  <VolumeX className="w-3 h-3" /> Drill Instructor Muted
                </span>
              )}
            </div>
            <p className="leading-relaxed text-[11px] opacity-90">
              {todayCheckIn.sessionAdjustment === 'mandatory_rest'
                ? 'Sharp pain reported. Heavy loading is halted today to protect your joints and connective tissue. Gentle mobility and hydration advised.'
                : `Check-in indicated CNS fatigue (${todayCheckIn.sleepHours}h sleep, energy ${todayCheckIn.energy}/5). Volume is dialed back so you stimulate recovery without burning out.`}
            </p>
            {todayCheckIn.mentorMessage && (
              <p className="text-[11px] italic pt-1 border-t border-amber-500/20 text-slate-700 dark:text-slate-300">
                Mentor: "{todayCheckIn.mentorMessage}"
              </p>
            )}
          </div>
        </div>
      )}

      {/* TG9: Cardio-to-Body-Forge Lower-Body Recovery Awareness */}
      {cardioEnabled && analytics?.cardioRecoveryAdvisory?.needsLowerBodyRecovery && (
        <div
          data-testid="cardio-recovery-advisory-banner"
          className={`p-4 rounded-xl border text-xs flex items-start gap-3 transition-all ${
            analytics.cardioRecoveryAdvisory.severity === 'high'
              ? 'border-orange-500/50 bg-orange-500/10 text-orange-800 dark:text-orange-200'
              : 'border-sky-500/40 bg-sky-500/10 text-sky-900 dark:text-sky-200'
          }`}
        >
          <Activity className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
          <div className="space-y-1 font-sans flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold uppercase tracking-wider font-mono">
                Cardio Lower-Body Recovery Advisory ({analytics.cardioRecoveryAdvisory.severity.toUpperCase()})
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-900/10 dark:bg-white/10">
                24h: {analytics.cardioRecoveryAdvisory.runsLast24hKm} km • 7d: {analytics.cardioRecoveryAdvisory.weeklyKm} km
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                Suggested Leg Scale: {Math.round((analytics.cardioRecoveryAdvisory.suggestedVolumeFactor || 1) * 100)}%
              </span>
            </div>
            <p className="leading-relaxed text-[11px] opacity-90" data-testid="cardio-recovery-message">
              {analytics.cardioRecoveryAdvisory.message}
            </p>
          </div>
        </div>
      )}

      {/* Interrupted Guided Workout Recovery Banner (visible across Weekly Split & Workout Chamber on refresh) */}
      {resumableCheckpoint && !isHandsFreeActive && (
        <div
          data-testid="resume-workout-banner"
          className="p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono"
        >
          <div>
            <span className="font-bold text-amber-600 dark:text-amber-400 uppercase block">
              Interrupted Guided Session Found
            </span>
            <span className="text-slate-700 dark:text-slate-200 font-sans">
              Resume <strong>{resumableCheckpoint.session?.programName || resumableCheckpoint.session?.muscleGroup}</strong> from your live timeline checkpoint?
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="discard-checkpoint-btn"
              onClick={() => {
                clearActiveWorkoutCheckpoint();
                setResumableCheckpoint(null);
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
            >
              Discard
            </button>
            <button
              type="button"
              data-testid="resume-checkpoint-btn"
              onClick={() => {
                voiceAudioService.unlockAudio({ requestWakeLock: true });
                setActiveSession(resumableCheckpoint.session);
                setActiveCheckpointToLoad(resumableCheckpoint);
                setResumableCheckpoint(null);
                setIsHandsFreeActive(true);
                changeViewMode('player');
              }}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold shadow"
            >
              Resume Workout
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 1: WEEKLY PLANNER & MUSCLE PROGRAM SELECTOR */}
      {/* ========================================================= */}
      {viewMode === 'planner' && (
        <ErrorBoundary variant="section" name="Weekly Split">
          <div className="space-y-6">
          {/* TG9: Strength Progression Trajectory Summary Pill */}
          {analytics?.progressionTrajectory && (
            <div
              data-testid="planner-trajectory-summary"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <TrendingUp className="w-4 h-4 text-orange-500 shrink-0" />
                <span className="font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
                  Trajectory:
                </span>
                <span
                  data-testid="planner-trajectory-badge"
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-black uppercase ${
                    analytics.progressionTrajectory.overallStatus === 'GAIN'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : analytics.progressionTrajectory.overallStatus === 'LOSS'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : analytics.progressionTrajectory.overallStatus === 'PLATEAU'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {analytics.progressionTrajectory.overallStatus}
                </span>
                <span className="text-slate-600 dark:text-slate-300 truncate">
                  {analytics.progressionTrajectory.summaryText}
                </span>
              </div>
              <button
                type="button"
                onClick={() => changeViewMode('stats')}
                className="text-[11px] font-mono font-bold text-orange-600 dark:text-orange-400 hover:underline shrink-0 text-left sm:text-right"
              >
                Inspect PRs & Volume →
              </button>
            </div>
          )}
          {/* Today's Mission Card */}
          {scheduleData?.todaySchedule && (
            <div className="p-4 sm:p-6 rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-500/10 via-transparent to-transparent bg-white dark:bg-[#0c1220] shadow-card space-y-4 max-w-full min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-orange-500/20 text-orange-600 dark:text-orange-400">
                      Today's Assignment // {scheduleData.todaySchedule.dayName}
                    </span>
                    {scheduleData.todaySchedule.isInternshipDay && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                        Internship Day (Condensed)
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white truncate">
                    {scheduleData.todaySchedule.sessionType}
                  </h2>
                  <p className="text-xs text-slate-500 font-sans">
                    {scheduleData.todaySchedule.tagline}
                  </p>
                </div>

                <div className="flex items-center flex-wrap sm:flex-nowrap gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                  <div className="text-left sm:text-right text-xs shrink-0 pr-1">
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">Duration</span>
                    <span className="font-bold text-slate-900 dark:text-white font-mono">
                      ~{scheduleData.todaySchedule.targetDurationMin} min
                    </span>
                  </div>

                  {scheduleData.todaySchedule.focus !== 'rest' ? (
                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                      <button
                        type="button"
                        data-testid="chamber-guided-start-btn"
                        onClick={async () => {
                          voiceAudioService.unlockAudio({ requestWakeLock: false });
                          await handleLaunchSession(scheduleData.todaySchedule.muscleGroup, null, {
                            handsFree: true,
                          });
                        }}
                        className="min-h-[44px] min-w-[44px] py-2.5 px-4 rounded-xl bg-orange-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-orange-500 flex items-center justify-center gap-1.5 shadow-sm transition-all hover:scale-[1.02]"
                        title="Start Autonomous Voice-Guided Workout"
                      >
                        <Volume2 className="w-4 h-4 shrink-0" />
                        <span>Guided Start</span>
                      </button>
                      <button
                        type="button"
                        data-testid="guided-settings-btn"
                        onClick={() => setShowPreWorkoutModal(true)}
                        className="min-h-[44px] min-w-[44px] py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 font-bold text-xs flex items-center justify-center gap-1.5"
                        title="Guided Voice & Timing Settings"
                      >
                        <Sliders className="w-4 h-4 shrink-0" />
                        <span className="hidden sm:inline">Voice Settings</span>
                      </button>
                      <button
                        type="button"
                        data-testid="bf-send-telegram-btn"
                        onClick={handleSendTodayTelegram}
                        disabled={sendingTelegramBrief}
                        className="min-h-[44px] min-w-[44px] py-2.5 px-3 rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300 hover:bg-sky-500/20 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                        title="Send today's exercises, rest timers & missed-exercise status to Telegram"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden md:inline">
                          {sendingTelegramBrief ? 'Sending...' : 'Send to Telegram'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                      <span className="min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold text-xs uppercase flex items-center justify-center">
                        Rest Protocol
                      </span>
                      <button
                        type="button"
                        data-testid="chamber-guided-start-btn"
                        onClick={async () => {
                          voiceAudioService.unlockAudio({ requestWakeLock: false });
                          await handleLaunchSession('chest', null, { handsFree: true });
                        }}
                        className="min-h-[44px] min-w-[44px] py-2 px-3 rounded-xl bg-orange-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-orange-500 flex items-center justify-center gap-1.5 shadow-sm"
                        title="Optional Guided Recovery Session"
                      >
                        <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Guided Start</span>
                      </button>
                      <button
                        type="button"
                        data-testid="guided-settings-btn"
                        onClick={() => setShowPreWorkoutModal(true)}
                        className="min-h-[44px] min-w-[44px] py-2 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-orange-500/40 font-bold text-xs flex items-center justify-center"
                        title="Guided Voice & Timing Settings"
                      >
                        <Sliders className="w-3.5 h-3.5 shrink-0" />
                      </button>
                      <button
                        type="button"
                        data-testid="bf-send-telegram-btn"
                        onClick={handleSendTodayTelegram}
                        disabled={sendingTelegramBrief}
                        className="min-h-[44px] min-w-[44px] py-2 px-3 rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300 hover:bg-sky-500/20 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                        title="Send today's rest/workout brief to Telegram"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden md:inline">
                          {sendingTelegramBrief ? 'Sending...' : 'Send to Telegram'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {telegramBriefStatus && (
                <div
                  data-testid="bf-send-telegram-status"
                  className={`px-3 py-2 rounded-xl border text-xs font-mono ${
                    telegramBriefStatus.ok
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                      : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {telegramBriefStatus.text}
                </div>
              )}
            </div>
          )}

          {/* BF-5 Weekly Program Planner, Muscle Coverage & Consistency */}
          <WeeklyProgramPlanner
            program={programData}
            onRegenerateProgram={handleRegenerateProgram}
            onUpdateCombine={handleUpdateCombine}
            onInspectExercise={(exKey) => openExerciseDetail(exKey, 'weekly')}
            isLoading={isProgramLoading}
          />

          {/* Custom Muscle-Group Focus Disclosure (Progressive Disclosure) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card overflow-hidden">
            <button
              type="button"
              data-testid="toggle-custom-focus-btn"
              onClick={() => setShowCustomFocus((prev) => !prev)}
              className="w-full p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
            >
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider">
                  Custom Muscle-Group Focus Session
                </h3>
                <p className="text-xs text-slate-500 font-sans mt-0.5">
                  Need an extra targeted calisthenic block outside today&apos;s prescribed split? Pick any focus group.
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 shrink-0">
                {showCustomFocus ? 'Hide Focus Grid' : 'Choose Focus'}
              </span>
            </button>

            {showCustomFocus && (
              <div className="p-5 pt-0 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
                {MUSCLE_GROUPS.map((mg) => (
                  <button
                    key={mg.key}
                    type="button"
                    onClick={() => {
                      setSelectedMuscle(mg.key);
                      handleLaunchSession(mg.key);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all hover:border-orange-500/50 hover:shadow-sm ${
                      selectedMuscle === mg.key
                        ? 'border-orange-500 bg-orange-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                    }`}
                  >
                    <span className="font-bold text-xs text-slate-900 dark:text-white block">
                      {mg.label}
                    </span>
                    <span className="text-[10px] text-slate-400 font-sans block mt-1">
                      Zero equipment progression chain
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        </ErrorBoundary>
      )}

      {/* ========================================================= */}
      {/* VIEW 2: WORKOUT PLAYER CHAMBER */}
      {/* ========================================================= */}
      {viewMode === 'player' && !activeSession && (
        <ErrorBoundary variant="section" name="Workout Chamber">
          <div className="p-8 sm:p-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-center space-y-4 max-w-xl mx-auto shadow-card">
            <div className="w-14 h-14 rounded-2xl bg-orange-500/10 text-orange-500 mx-auto flex items-center justify-center">
              <Dumbbell className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-black text-slate-900 dark:text-white">
              Workout Chamber Ready
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-sans max-w-md mx-auto leading-relaxed">
              No active workout session is currently loaded. Launch today's calisthenic routine or choose a custom target muscle group to begin.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleLaunchSession(selectedMuscle)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs uppercase tracking-wider shadow-sm transition-all flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Launch Today's Session</span>
              </button>
              <button
                type="button"
                onClick={() => changeViewMode('planner')}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                View Weekly Split
              </button>
            </div>
          </div>
        </ErrorBoundary>
      )}

      {viewMode === 'player' && activeSession && (
        <ErrorBoundary variant="section" name="Workout Chamber">
          <div className="space-y-6">
          {/* Post-Workout Completion Summary Modal */}
          {workoutResult && (
            <div className="p-6 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-xs space-y-4 shadow-card">
              <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
                <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  <span>Workout Logged // Crucible Auto-Completed</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold uppercase">
                  Adaptive Overload Saved
                </span>
              </div>

              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 font-sans">
                {workoutResult.message}
              </p>

              {workoutResult.newPRs?.length > 0 && (
                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-1">
                  <span className="font-bold text-amber-600 dark:text-amber-400 uppercase text-[11px] flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    <span>New Personal Records Set!</span>
                  </span>
                  {workoutResult.newPRs.map((pr, i) => (
                    <div key={i} className="text-slate-700 dark:text-slate-300">
                      • <strong>{pr.exercise}</strong>: {pr.value} {pr.metric === 'reps' ? 'reps' : 'seconds hold'}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSession(null);
                    setWorkoutResult(null);
                    changeViewMode('planner');
                  }}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold uppercase text-xs hover:opacity-90 transition-opacity"
                >
                  Return to Planner
                </button>
              </div>
            </div>
          )}

          {!workoutResult && isHandsFreeActive && activeSession ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-mono px-2">
                <span className="text-orange-500 font-bold flex items-center gap-1.5">
                  <Volume2 size={14} />
                  <span>Hands-Free Voice-Guided Player Active</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsHandsFreeActive(false)}
                  className="text-slate-400 hover:text-slate-200 underline font-mono text-[11px]"
                >
                  Switch to Manual Mode
                </button>
              </div>

              <AutomaticWorkoutPlayer
                session={activeSession}
                rpeMode={rpeMode}
                quietMode={quietMode}
                onToggleQuietMode={() => {
                  const next = !quietMode;
                  setQuietMode(next);
                  applyContextFilterToActiveSession(next, spaceAvailable, availableEquipment);
                }}
                explicitUnmuteInQuiet={explicitUnmuteInQuiet}
                onToggleUnmuteInQuiet={() => setExplicitUnmuteInQuiet((u) => !u)}
                onOpenSwapModal={(idx) => {
                  setSwapTargetExIdx(idx ?? currentExIdx);
                  setSwapModalInitialMode('adaptive');
                  setShowSwapModal(true);
                }}
                onOpenSettings={() => setShowPreWorkoutModal(true)}
                onSwitchToManual={() => setIsHandsFreeActive(false)}
                initialCheckpoint={activeCheckpointToLoad}
                settingsRevision={settingsRevision}
                onCompleteSession={handleCompleteFollowAlongSession}
                onCancel={() => {
                  clearActiveWorkoutCheckpoint();
                  setIsHandsFreeActive(false);
                  setActiveCheckpointToLoad(null);
                  setActiveSession(null);
                  changeViewMode('planner');
                }}
              />
            </div>
          ) : !workoutResult && currentEx && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-4 sm:p-6 shadow-card space-y-6 min-w-0">
              {/* Session Context Bar: Quiet Mode, Space & Equipment (TG8) */}
              <div
                data-testid="session-context-bar"
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="context-quiet-mode-toggle"
                    onClick={() => {
                      const next = !quietMode;
                      setQuietMode(next);
                      applyContextFilterToActiveSession(next, spaceAvailable, availableEquipment);
                    }}
                    className={`min-h-[36px] px-3 py-1 rounded-lg font-bold border flex items-center gap-1.5 transition-colors ${
                      quietMode
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Quiet Mode: {quietMode ? 'ON' : 'OFF'}</span>
                  </button>

                  <select
                    aria-label="Available training space"
                    data-testid="context-space-select"
                    value={spaceAvailable}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSpaceAvailable(val);
                      applyContextFilterToActiveSession(quietMode, val, availableEquipment);
                    }}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 font-bold"
                  >
                    <option value="standard">Space: Standard</option>
                    <option value="compact">Space: Compact</option>
                    <option value="open">Space: Open</option>
                  </select>

                  <select
                    aria-label="Available equipment"
                    data-testid="context-equipment-select"
                    value={availableEquipment}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAvailableEquipment(val);
                      applyContextFilterToActiveSession(quietMode, spaceAvailable, val);
                    }}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 font-bold"
                  >
                    <option value="all">Equip: All Props</option>
                    <option value="none">Equip: Zero Only</option>
                    <option value="chair_table">Equip: Chair/Table</option>
                    <option value="door_towel">Equip: Door/Towel</option>
                  </select>
                </div>

                <button
                  type="button"
                  data-testid="cant-do-right-now-btn"
                  onClick={() => {
                    setSwapModalInitialMode('adaptive');
                    setShowSwapModal(true);
                  }}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold flex items-center gap-1.5"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Can&apos;t do this right now</span>
                </button>
              </div>

              {/* Exercise Header & Progress */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-orange-500/20 text-orange-600 dark:text-orange-400">
                      Exercise {currentExIdx + 1} of {activeSession.exercises.length}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-400">
                      Tier: {currentEx.tier}
                    </span>
                    {currentEx.equipment === 'optional' && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                        Improvised Table/Towel (Optional)
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                    {currentEx.name}
                  </h2>
                </div>

                {/* Unified Guided Start & Variation Swapper (TG9 + W2 Autonomous Player) */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    data-testid="chamber-guided-start-btn"
                    onClick={() => {
                      clearGuidedTimers();
                      setGuidedPhase('IDLE');
                      setGuidedCaption('');
                      voiceAudioService.unlockAudio({ requestWakeLock: true });
                      setIsHandsFreeActive(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white flex items-center gap-1.5 font-bold shadow-sm"
                    title="Launch Autonomous Hands-Free Guided Workout"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Guided Start</span>
                  </button>
                  <button
                    type="button"
                    data-testid="guided-voice-mute-btn"
                    onClick={handleToggleGuidedMute}
                    className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1 font-bold ${
                      effectiveAudioState.shouldSpeak
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {effectiveAudioState.shouldSpeak ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Voice ON</span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>Muted</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="guided-captions-toggle-btn"
                    onClick={() => setCaptionsEnabled((c) => !c)}
                    className={`px-2.5 py-1.5 rounded-lg border font-bold ${
                      captionsEnabled
                        ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    Captions: {captionsEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSwapModalInitialMode('chain');
                      setShowSwapModal(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1 font-bold"
                    title="Open progression variation picker modal"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Swap</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwapVariation('easier')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-slate-600 dark:text-slate-400"
                    title="Swap to easier progression variation"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Easier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwapVariation('harder')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-slate-600 dark:text-slate-400"
                    title="Swap to harder progression variation"
                  >
                    <span>Harder</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Guided Live Captions & Speech Fallback HUD (TG9) */}
              {(!speechSupported || (captionsEnabled && (guidedCaption || guidedPhase !== 'IDLE'))) && (
                <div className="p-3 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                    <span
                      data-testid="guided-phase-badge"
                      className="px-2 py-0.5 rounded bg-sky-600 text-white text-[10px] font-black uppercase"
                    >
                      Guided Phase: {guidedPhase}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {effectiveAudioState.fallbackReason === 'quiet_mode_muted'
                        ? 'Quiet Mode: Captions + Vibration (Speech Muted)'
                        : effectiveAudioState.shouldSpeak
                        ? 'Spoken Guidance Active'
                        : 'Audio Muted (Captions Active)'}
                    </span>
                  </div>
                  {captionsEnabled && guidedCaption && (
                    <p
                      data-testid="guided-voice-captions"
                      className="font-sans text-slate-800 dark:text-slate-100 font-medium leading-relaxed"
                    >
                      {guidedCaption}
                    </p>
                  )}
                  {!speechSupported && (
                    <p
                      data-testid="speech-fallback-notice"
                      className="text-[11px] font-mono text-amber-600 dark:text-amber-400"
                    >
                      Browser speech synthesis unavailable — live text captions &amp; haptic cues active automatically.
                    </p>
                  )}
                </div>
              )}

              {/* Animated Figure & Form Cues / "What to Avoid" Grid (WP-R5 + R1 N1) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left: Bounded Media Box */}
                <div className="lg:col-span-6 grid place-items-center gap-2 min-w-0">
                  <div
                    data-testid="workout-media-box"
                    style={{ contain: 'layout paint' }}
                    className="w-full max-w-[380px] aspect-square overflow-hidden rounded-2xl"
                  >
                    <ExerciseFigure
                      key={currentEx.exerciseKey}
                      exerciseKey={currentEx.exerciseKey}
                      exercise={currentEx}
                      onOpenDetail={() => openExerciseDetail(currentEx, 'workout')}
                      className="w-full h-full"
                    />
                  </div>
                  <button
                    type="button"
                    data-testid="workout-inspect-detail-btn"
                    onClick={() => openExerciseDetail(currentEx, 'workout')}
                    className="text-[11px] font-mono font-bold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
                  >
                    <Zap className="w-3 h-3" />
                    <span>Inspect Full Form & Biomechanics</span>
                  </button>
                </div>

                {/* Right: Form Checkpoints & "What to Avoid" mini-callout */}
                <div className="lg:col-span-6 flex flex-col justify-between space-y-3.5 text-xs font-sans">
                  {/* Form Checkpoints */}
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                    <span className="font-bold uppercase tracking-wider text-slate-400 block font-mono text-[10px]">
                      Form Execution Checkpoints
                    </span>
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {currentEx.cues?.map((cue, i) => (
                        <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                          <span className="text-orange-500 font-bold">•</span>
                          <span>{cue}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* "What to Avoid" Mini-Callout */}
                  <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 space-y-2">
                    <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-bold uppercase text-[10px] font-mono">
                      <AlertTriangle size={14} className="shrink-0" />
                      <span>What to Avoid (Crucible Form Hazard)</span>
                    </div>
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {currentEx.commonMistakes?.map((m, i) => (
                        <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                          <span className="text-rose-500 font-bold shrink-0">×</span>
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                    {currentEx.safety && (
                      <p className="pt-1 text-[11px] text-amber-600 dark:text-amber-400 italic font-mono border-t border-rose-500/10">
                        Safety: {currentEx.safety}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Deterministic Coach Prescription & Live Set Card */}
              <div
                data-testid="workout-coach-card"
                className="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Body Forge Coach · {currentEx.coachPrescription?.status?.replace('_', ' ') || 'Baseline'}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono font-bold">
                    Next Target: {currentEx.isIsometric ? `${currentSet?.targetHoldSec || currentEx.coachPrescription?.targetHoldSec || 30}s` : `${currentSet?.targetReps || currentEx.coachPrescription?.targetReps || 10} reps`}
                  </span>
                </div>
                <p
                  data-testid="coach-why-text"
                  className="text-xs font-sans text-slate-700 dark:text-slate-200 leading-relaxed"
                >
                  {liveCoachNote ||
                    currentEx.coachPrescription?.why ||
                    'Hit your prescribed target across clean sets; two consecutive sessions meeting or beating target unlocks progression.'}
                </p>
              </div>

              {/* Current Set & Execution Inputs */}
              <div className="p-5 rounded-xl border border-orange-500/30 bg-orange-500/5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase text-slate-700 dark:text-slate-300 font-mono">
                    Set {currentSetIdx + 1} of {currentEx.sets.length} Target:{' '}
                    {currentEx.isIsometric
                      ? `${currentSet?.targetHoldSec}s Hold`
                      : `${currentSet?.targetReps} Reps`}
                  </span>

                  {/* Isometric Timer Trigger */}
                  {currentEx.isIsometric && (
                    <button
                      type="button"
                      onClick={() => toggleHoldTimer(currentSet?.targetHoldSec || 30)}
                      className={`px-3 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 uppercase transition-all ${
                        holdTimerActive
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'bg-orange-600 text-white'
                      }`}
                    >
                      {holdTimerActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>
                        {holdTimerActive
                          ? `Holding (${holdTimeRemaining}s)`
                          : `Start ${currentSet?.targetHoldSec}s Hold`}
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-orange-500/20">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono">
                    <Sliders className="w-3.5 h-3.5 text-orange-500" />
                    <span className="uppercase font-bold text-slate-500 dark:text-slate-400">
                      Exertion Logging:
                    </span>
                    <button
                      type="button"
                      data-testid="rpe-mode-quick-btn"
                      onClick={() => handleChangeRpeMode('quick')}
                      className={`px-2 py-0.5 rounded font-bold uppercase transition-colors ${
                        rpeMode === 'quick'
                          ? 'bg-orange-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      Quick (Default)
                    </button>
                    <button
                      type="button"
                      data-testid="rpe-mode-detailed-btn"
                      onClick={() => handleChangeRpeMode('detailed')}
                      className={`px-2 py-0.5 rounded font-bold uppercase transition-colors ${
                        rpeMode === 'detailed'
                          ? 'bg-orange-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      Detailed
                    </button>
                  </div>
                  <button
                    type="button"
                    data-testid="exertion-help-toggle"
                    onClick={() => setShowExertionHelp((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{showExertionHelp ? 'Hide Effort Guide' : 'Why Exercise + Session Effort?'}</span>
                  </button>
                </div>

                {showExertionHelp && (
                  <div
                    data-testid="exertion-help-panel"
                    className="p-3 rounded-xl border border-orange-500/25 bg-white/80 dark:bg-slate-900/80 text-[11px] font-sans text-slate-700 dark:text-slate-300 space-y-1.5"
                  >
                    <p>
                      <strong className="text-orange-600 dark:text-orange-400">Why 2 levels?</strong>{' '}
                      {EXERTION_HELP_COPY.whyTwoLevels}
                    </p>
                    <ul className="space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                      {EXERTION_HELP_COPY.tiers.map((tier) => (
                        <li key={tier.label}>
                          • <strong>{tier.label}:</strong> {tier.detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className={`grid grid-cols-1 ${rpeMode === 'detailed' ? 'sm:grid-cols-2' : ''} gap-4`}>
                  {/* Reps or Hold Input with Stepper & Independent Ledger */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="chamber-set-volume-input"
                        className="block text-[11px] text-slate-500 dark:text-slate-400 uppercase font-bold"
                      >
                        {currentEx.isIsometric ? 'Actual Hold (Seconds)' : 'Reps Completed (Any >= 0)'}
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">
                        Target: {currentEx.isIsometric ? `${currentSet?.targetHoldSec || 0}s` : `${currentSet?.targetReps || 0}`}
                      </span>
                    </div>

                    <div className="flex items-stretch gap-2">
                      <button
                        type="button"
                        data-testid="chamber-reps-minus-btn"
                        aria-label="Decrease completed reps or hold"
                        onClick={() => handleAdjustSetVolume(-1)}
                        className="min-w-[48px] min-h-[48px] rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-black text-lg hover:border-orange-500 transition-colors"
                      >
                        -1
                      </button>
                      <input
                        id="chamber-set-volume-input"
                        type="number"
                        min={0}
                        step={1}
                        data-testid="set-volume-input"
                        data-chamber-actual-input="true"
                        value={currentEx.isIsometric ? holdInput : repInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const v = validateClientSetVolume(raw);
                          setSetVolumeError(raw === '' || v.valid ? '' : v.error);
                          if (currentEx.isIsometric) {
                            setHoldInput(raw);
                          } else {
                            setRepInput(raw);
                          }
                        }}
                        className="flex-1 min-w-0 text-center py-2.5 text-2xl font-bold rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:border-orange-500 outline-none"
                      />
                      <button
                        type="button"
                        data-testid="chamber-reps-plus-btn"
                        aria-label="Increase completed reps or hold"
                        onClick={() => handleAdjustSetVolume(1)}
                        className="min-w-[48px] min-h-[48px] rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-black text-lg hover:border-orange-500 transition-colors"
                      >
                        +1
                      </button>
                    </div>

                    {setVolumeError && (
                      <p
                        data-testid="chamber-set-error"
                        className="text-[11px] font-mono text-rose-500 font-bold"
                      >
                        {setVolumeError}
                      </p>
                    )}

                    {/* Independent Target vs Logged Set Ledger */}
                    <div
                      data-testid="chamber-set-ledger"
                      className="flex flex-wrap gap-1.5 pt-1"
                    >
                      {(currentEx.sets || []).map((s, sIdx) => {
                        const tVal = currentEx.isIsometric ? `${s.targetHoldSec}s` : `${s.targetReps}`;
                        const aVal = currentEx.isIsometric ? `${s.actualHoldSec}s` : `${s.actualReps}`;
                        const exceeded = s.completed && (
                          currentEx.isIsometric ? s.actualHoldSec >= s.targetHoldSec : s.actualReps >= s.targetReps
                        );
                        return (
                          <span
                            key={s.setNumber || sIdx}
                            data-testid={`logged-set-pill-${sIdx}`}
                            className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold border ${
                              s.completed
                                ? exceeded
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                                : sIdx === currentSetIdx
                                ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/30'
                                : 'bg-white/60 dark:bg-slate-900/60 text-slate-400 border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            Set {s.setNumber || sIdx + 1}: Target {tVal} · {s.completed ? `Logged ${aVal}` : 'Pending'}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Detailed mode ONLY: per-set RPE selector */}
                  {rpeMode === 'detailed' && (
                    <div data-testid="detailed-set-rpe-group">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase font-bold mb-1">
                        <span>Per-Set RPE (Detailed Mode)</span>
                        <span className="text-orange-500 font-bold">{setRpe} / 10</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {[6, 7, 8, 9, 10].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setSetRpe(num)}
                            className={`flex-1 py-3 rounded-lg border font-bold text-xs transition-all ${
                              setRpe === num
                                ? 'border-orange-500 bg-orange-600 text-white shadow-sm'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Per-Exercise Anchored Effort (1-10) + Form Broke Down */}
                {(currentSetIdx + 1 === currentEx.sets.length ||
                  currentEx.sets.every((s) => s.completed)) && (
                  <div
                    data-testid="exercise-effort-card"
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-slate-800 dark:text-slate-200 font-mono block">
                          Exercise Effort: {currentEx.name}
                        </span>
                        <span className="text-[10px] text-slate-500 font-sans">
                          {getEffortAnchorText(currentEx.exerciseEffort || 7)}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="form-broke-down-btn"
                        onClick={() => handleToggleFormBrokeDown(currentExIdx)}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase transition-all ${
                          currentEx.formBrokeDown
                            ? 'bg-rose-600 text-white border-rose-500'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {currentEx.formBrokeDown ? 'Form Broke Down ✓' : 'Flag: Form Broke Down'}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                        <button
                          key={num}
                          type="button"
                          data-testid={`exercise-effort-${num}`}
                          onClick={() => handleSetExerciseEffort(currentExIdx, num)}
                          title={
                            EFFORT_SCALE_ANCHORS.find((a) => a.value === Math.max(6, num))?.description ||
                            getEffortAnchorText(num)
                          }
                          className={`flex-1 min-w-[28px] py-1.5 rounded border font-mono font-bold text-xs transition-all ${
                            (currentEx.exerciseEffort || 7) === num
                              ? 'border-orange-500 bg-orange-600 text-white shadow-sm'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Log Set & Undo Last Set Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    data-testid="chamber-undo-set-btn"
                    onClick={handleUndoLastSet}
                    disabled={!activeSession?.exercises?.some((e) => e.sets?.some((s) => s.completed))}
                    className="min-h-[44px] py-2 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs uppercase tracking-wider hover:border-orange-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Undo Last Set</span>
                  </button>

                  <button
                    type="button"
                    data-testid="log-set-btn"
                    onClick={handleCompleteSet}
                    className="min-h-[44px] py-2.5 px-6 rounded-lg bg-orange-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-orange-500 flex items-center gap-2 shadow-sm transition-all"
                  >
                    <span>
                      {isLastSet && currentSet?.completed
                        ? 'All Sets Complete ✓'
                        : currentSet?.completed
                        ? `Set ${currentSetIdx + 1} Logged ✓`
                        : `Log Set ${currentSetIdx + 1}`}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Active Rest Countdown Bar */}
              {isRestActive && (
                <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-sky-500" />
                    <span className="font-bold uppercase tracking-wider">
                      Rest Interval: {restTimeRemaining}s Remaining
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="manual-skip-rest-btn"
                    onClick={handleSkipManualRest}
                    className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] uppercase font-bold"
                  >
                    Skip Rest
                  </button>
                </div>
              )}

              {/* Overall Workout Exertion (RPE) & Foster Load */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold uppercase tracking-wider text-[11px] text-slate-800 dark:text-slate-200 font-mono">
                        Overall Session Exertion (Overall RPE)
                      </span>
                      <span className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[10px] font-bold">
                        {manualRpeOverridden ? 'Manual override' : 'Auto-weighted from exercises'}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-sans">
                      Foster Load:{' '}
                      <strong data-testid="manual-foster-load" className="text-slate-700 dark:text-slate-200 font-mono">
                        {computeFosterTrainingLoad(overallRpe, activeSession.targetDurationMin || 25)} AU
                      </strong>{' '}
                      ({overallRpe} RPE × {activeSession.targetDurationMin || 25} min) — tracks systemic fatigue &amp; deloads.
                    </span>
                  </div>
                  <span className="text-sm font-bold text-orange-500 font-mono self-start sm:self-auto">
                    {overallRpe} / 10 RPE
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      data-testid={`overall-rpe-${num}`}
                      onClick={() => {
                        setManualRpeOverridden(true);
                        setOverallRpe(num);
                      }}
                      className={`flex-1 min-w-[28px] py-2 rounded-lg border font-mono font-bold text-xs transition-all ${
                        overallRpe === num
                          ? 'border-orange-500 bg-orange-600 text-white shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1 font-mono">
                    Session Notes & Form Observations (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={sessionNotes}
                    onChange={(e) => setSessionNotes(e.target.value)}
                    placeholder="e.g. Crisp lockout on pushups; felt strong on hollow body hold..."
                    className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white font-sans focus:border-orange-500 outline-none resize-none"
                  />
                </div>
              </div>

              {/* Session Finalization Section */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <span className="text-xs text-slate-400 font-sans">
                  {isLastSet
                    ? 'All sets accounted for. Review RPE above and commit workout.'
                    : 'Log all sets or commit early if fatigue or joint discomfort dictates.'}
                </span>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmitSession}
                  className="w-full sm:w-auto py-2.5 px-6 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold text-xs uppercase tracking-wider hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm transition-all"
                >
                  <Check className="w-4 h-4" />
                  <span>Finish & Commit Workout</span>
                </button>
              </div>
            </div>
          )}
        </div>
        </ErrorBoundary>
      )}

      {/* ========================================================= */}
      {/* VIEW 3: BODYWEIGHT PRS & MUSCLE VOLUME STATS */}
      {/* ========================================================= */}
      {viewMode === 'stats' && (
        <ErrorBoundary variant="section" name="PRs & Volume">
          <div className="space-y-6">
          {/* Summary Metric Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Workouts Completed
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {analytics?.totalSessionsCompleted || 0}
              </span>
              <span className="text-[10px] text-orange-500">Zero Equipment</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Total Reps Accumulated
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
                {analytics?.totalRepsAllTime || 0}
              </span>
              <span className="text-[10px] text-emerald-500 font-bold">Bodyweight Load</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220]">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                Training Streak
              </span>
              <span className="text-2xl font-black text-amber-500 mt-1 block flex items-center gap-1">
                <Flame className="w-5 h-5 fill-current" />
                <span>{analytics?.streak || 0} Days</span>
              </span>
              <span className="text-[10px] text-slate-400">Consistent Effort</span>
            </div>
          </div>

          {/* TG9: Per-Exercise Strength Trajectory & Progression Recommendations */}
          <div
            data-testid="strength-progression-trajectory-panel"
            className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-orange-500" />
                <span>Strength Progression Trajectory</span>
              </h3>
              <span
                data-testid="overall-trajectory-badge"
                className={`px-2.5 py-0.5 rounded font-mono text-[10px] font-black uppercase self-start sm:self-auto ${
                  analytics?.progressionTrajectory?.overallStatus === 'GAIN'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : analytics?.progressionTrajectory?.overallStatus === 'LOSS'
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : analytics?.progressionTrajectory?.overallStatus === 'PLATEAU'
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
                }`}
              >
                {analytics?.progressionTrajectory?.overallStatus || 'BASELINE'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              {analytics?.progressionTrajectory?.summaryText ||
                'Log repeated sessions across core exercises to evaluate multi-week strength trajectory.'}
            </p>

            {analytics?.progressionTrajectory?.exercises?.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {analytics.progressionTrajectory.exercises.map((ex) => (
                  <div
                    key={ex.exerciseKey}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {ex.name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-black uppercase shrink-0 ${
                          ex.status === 'GAIN'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : ex.status === 'LOSS'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : ex.status === 'PLATEAU'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {ex.status} {ex.pctDelta !== 0 ? `(${ex.pctDelta > 0 ? '+' : ''}${ex.pctDelta}%)` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {ex.sessionsCount} session{ex.sessionsCount === 1 ? '' : 's'} • Latest Work: {ex.latestScore}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {ex.recommendation}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Personal Records (PRs) */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Award className="w-4 h-4 text-orange-500" />
                <span>Calisthenic Personal Records (PRs)</span>
              </h3>
              <span className="text-xs text-slate-400">Peak Performance</span>
            </div>

            {!analytics?.personalRecords?.length ? (
              <p className="text-xs text-slate-400 italic py-4">
                No Personal Records recorded yet. Complete a workout session to establish baseline records.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {analytics?.personalRecords?.map((pr) => (
                  <div
                    key={pr._id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-xs flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white block">
                        {pr.exerciseName}
                      </span>
                      <span className="text-[10px] text-slate-400 uppercase">
                        {pr.muscleGroup}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="font-black text-lg text-orange-600 dark:text-orange-400 block font-mono">
                        {pr.value} {pr.metricType === 'reps' ? 'reps' : 'sec'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 30-Day Calisthenic Volume Distribution Across Muscle Groups */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4 text-orange-500" />
                <span>30-Day Muscle Volume Distribution</span>
              </h3>
              <span className="text-xs text-slate-400">Total Work Volume</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {MUSCLE_GROUPS.map((mg) => {
                const vol = analytics?.muscleVolume?.[mg.key] || {
                  totalSets: 0,
                  totalReps: 0,
                  totalHoldSec: 0,
                  sessionsCount: 0,
                };
                const maxReps = Math.max(
                  1,
                  ...Object.values(analytics?.muscleVolume || {}).map((v) => v.totalReps || 0)
                );
                const pct = Math.min(100, Math.round((vol.totalReps / maxReps) * 100));

                return (
                  <div
                    key={mg.key}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white uppercase text-[11px]">
                        {mg.label.split(' ')[0]}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-orange-500">
                        {vol.totalReps} reps {vol.totalHoldSec > 0 ? `+ ${vol.totalHoldSec}s` : ''}
                      </span>
                    </div>

                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-orange-500 h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>{vol.totalSets} sets</span>
                      <span>{vol.sessionsCount} sessions</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Training Sessions Log */}
          {analytics?.recentSessions?.length > 0 && (
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-orange-500" />
                  <span>Recent Calisthenic Sessions</span>
                </h3>
                <span className="text-xs text-slate-400">Telemetry History</span>
              </div>

              <div className="space-y-2">
                {analytics.recentSessions.map((session) => (
                  <div
                    key={session._id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {session.programName}
                        </span>
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400">
                          {session.muscleGroup}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-sans block mt-0.5">
                        {session.date} • {session.durationMin} min duration • RPE {session.overallRPE}/10
                        {session.notes ? ` • "${session.notes}"` : ''}
                      </span>
                      {session.exercises?.some((ex) => ex.sets?.some((s) => s.completed)) && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5" data-testid={`session-sets-summary-${session._id}`}>
                          {session.exercises.map((ex) =>
                            (ex.sets || [])
                              .filter((s) => s.completed)
                              .map((s, sIdx) => (
                                <span
                                  key={`${ex.exerciseKey}-${sIdx}`}
                                  className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300"
                                >
                                  {ex.name} S{s.setNumber || sIdx + 1}:{' '}
                                  {ex.isIsometric
                                    ? `${s.actualHoldSec}s/${s.targetHoldSec}s`
                                    : `${s.actualReps}/${s.targetReps}`}
                                </span>
                              ))
                          )}
                        </div>
                      )}
                    </div>

                    <span className="text-emerald-500 font-bold text-xs flex items-center gap-1 self-start sm:self-auto">
                      <Check className="w-3.5 h-3.5" /> Completed
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        </ErrorBoundary>
      )}

      {/* ========================================================= */}
      {/* VIEW 4: EXERCISE CATALOGUE & ROUTE-BASED DETAIL (WP-R5 + R1) */}
      {/* ========================================================= */}
      {viewMode === 'catalogue' && exerciseKey && (
        <ErrorBoundary variant="section" name="Exercise Detail Page">
          {selectedDetailExercise ? (
            <ExerciseDetailModal
              mode="page"
              exercise={selectedDetailExercise}
              isOpen={true}
              backLabel={
                (location.state?.from || detailOriginRef.current) === 'weekly'
                  ? 'Back to Weekly Split'
                  : (location.state?.from || detailOriginRef.current) === 'workout'
                  ? 'Back to Workout'
                  : 'Back to Catalogue'
              }
              chainExercises={(catalogueList.length > 0 ? catalogueList : [])
                .filter(
                  (item) =>
                    selectedDetailExercise.progressionChain &&
                    item.progressionChain === selectedDetailExercise.progressionChain
                )
                .sort((a, b) => (a.progressionOrder || 0) - (b.progressionOrder || 0))}
              onNavigateExercise={(nextEx) => {
                const k =
                  typeof nextEx === 'string'
                    ? nextEx
                    : nextEx?.key || nextEx?.exerciseId;
                if (!k) return;
                const resolved =
                  (typeof nextEx === 'object' && nextEx?.name ? nextEx : null) ||
                  catalogueList.find((item) => item.key === k || item.exerciseId === k) ||
                  getExercise(k);
                const origin = location.state?.from || detailOriginRef.current || 'catalogue';
                if (resolved) setSelectedDetailExercise(resolved);
                navigate(`/bodyweight/catalogue/${k}`, {
                  replace: true,
                  state: { from: origin, focusedKey: catalogueRestoreRef.current?.focusedKey || k },
                });
              }}
              onClose={handleCloseExerciseDetail}
              onStartWorkout={(muscle, k) => handleLaunchSession(muscle, k)}
            />
          ) : catalogueLoading ? (
            <div className="flex items-center justify-center p-16 text-slate-400 text-xs font-mono">
              <div className="w-5 h-5 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mr-3" />
              <span>Loading exercise biomechanics…</span>
            </div>
          ) : (
            <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-center space-y-4">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Exercise &ldquo;{exerciseKey}&rdquo; was not found in the catalogue.
              </p>
              <button
                type="button"
                data-testid="back-to-catalogue-btn"
                onClick={handleCloseExerciseDetail}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Catalogue</span>
              </button>
            </div>
          )}
        </ErrorBoundary>
      )}

      {viewMode === 'catalogue' && !exerciseKey && (
        <ErrorBoundary variant="section" name="Exercise Catalogue">
          {(() => {
            const filteredList = catalogueList.filter((ex) => {
              const matchMuscle =
                catalogueMuscle === 'all' ||
                ex.primaryMuscle === catalogueMuscle ||
                ex.muscleGroups?.includes(catalogueMuscle);
              const q = catalogueSearch.trim().toLowerCase();
              const matchSearch =
                !q ||
                ex.name.toLowerCase().includes(q) ||
                ex.key.toLowerCase().includes(q);
              return matchMuscle && matchSearch;
            });

            const sortedList = [...filteredList].sort((a, b) => {
              if (catalogueSort === 'name') {
                return (a.name || '').localeCompare(b.name || '');
              }
              if (catalogueSort === 'tier') {
                return (
                  (TIER_RANK[a.tier] || 99) - (TIER_RANK[b.tier] || 99) ||
                  (a.progressionOrder || 0) - (b.progressionOrder || 0)
                );
              }
              return (
                (a.progressionOrder || 0) - (b.progressionOrder || 0) ||
                (a.name || '').localeCompare(b.name || '')
              );
            });

            const effectivePageSize =
              cataloguePageSize > 0 ? cataloguePageSize : Math.max(1, sortedList.length);
            const totalPages = Math.max(1, Math.ceil(sortedList.length / effectivePageSize));
            const safePage = Math.min(Math.max(1, cataloguePage), totalPages);
            const pageStart = (safePage - 1) * effectivePageSize;
            const visibleExercises =
              cataloguePageSize > 0
                ? sortedList.slice(pageStart, pageStart + effectivePageSize)
                : sortedList;

            const groupedSections = (() => {
              if (catalogueGroup === 'none') {
                return [{ groupTitle: null, items: visibleExercises }];
              }
              const map = new Map();
              for (const item of visibleExercises) {
                const gk =
                  catalogueGroup === 'tier'
                    ? item.tier || 'other'
                    : item.primaryMuscle || 'other';
                if (!map.has(gk)) map.set(gk, []);
                map.get(gk).push(item);
              }
              return Array.from(map.entries()).map(([groupTitle, items]) => ({
                groupTitle,
                items,
              }));
            })();

            const totalCount = catalogueList.length || 69;

            return (
              <div className="space-y-6">
                {/* Header & Controls Bar */}
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                        Calisthenic Motion Bank
                      </span>
                      <span className="text-xs text-slate-400">
                        {totalCount} Exercise Models
                      </span>
                    </div>
                    <h2 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                      Exercise Movement Catalogue
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Search Field */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        data-testid="catalogue-search-input"
                        placeholder={`Search ${totalCount} exercises…`}
                        value={catalogueSearch}
                        onChange={(e) => {
                          setCatalogueSearch(e.target.value);
                          setCataloguePage(1);
                        }}
                        className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white font-mono focus:border-orange-500 outline-none w-44 sm:w-52"
                      />
                    </div>

                    {/* Sort Control */}
                    <select
                      aria-label="Sort exercises"
                      data-testid="catalogue-sort-select"
                      value={catalogueSort}
                      onChange={(e) => {
                        setCatalogueSort(e.target.value);
                        setCataloguePage(1);
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 font-mono focus:border-orange-500 outline-none"
                    >
                      <option value="progression">Sort: Step Order</option>
                      <option value="name">Sort: Name (A–Z)</option>
                      <option value="tier">Sort: Tier</option>
                    </select>

                    {/* Group Control */}
                    <select
                      aria-label="Group exercises"
                      data-testid="catalogue-group-select"
                      value={catalogueGroup}
                      onChange={(e) => {
                        setCatalogueGroup(e.target.value);
                        setCataloguePage(1);
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 font-mono focus:border-orange-500 outline-none"
                    >
                      <option value="none">Group: Flat Grid</option>
                      <option value="muscle">Group: Muscle</option>
                      <option value="tier">Group: Tier</option>
                    </select>

                    {/* Page Size */}
                    <select
                      aria-label="Items per page"
                      data-testid="catalogue-pagesize-select"
                      value={cataloguePageSize}
                      onChange={(e) => {
                        setCataloguePageSize(Number(e.target.value));
                        setCataloguePage(1);
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 font-mono focus:border-orange-500 outline-none"
                    >
                      <option value={12}>12 / page</option>
                      <option value={24}>24 / page</option>
                      <option value={0}>Show All</option>
                    </select>
                  </div>
                </div>

                {/* Muscle Filter Pill Row */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                  {['all', 'chest', 'triceps', 'shoulders', 'back', 'biceps', 'abs', 'legs', 'glutes', 'conditioning'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      data-testid={`catalogue-filter-${m}`}
                      onClick={() => {
                        setCatalogueMuscle(m);
                        setCataloguePage(1);
                      }}
                      className={`px-3 py-1 rounded-lg uppercase font-bold transition-all shrink-0 ${
                        catalogueMuscle === m
                          ? 'bg-orange-600 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {/* Exercise Grid */}
                {catalogueLoading ? (
                  <div className="flex items-center justify-center p-16 text-slate-400 text-xs font-mono">
                    <div className="w-5 h-5 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mr-3" />
                    <span>Loading animated exercise motion models…</span>
                  </div>
                ) : visibleExercises.length === 0 ? (
                  <div className="p-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] text-center text-xs text-slate-400">
                    No exercises match your current filter/search.
                  </div>
                ) : (
                  <div id="catalogue-grid-container" className="space-y-6">
                    {groupedSections.map((section) => (
                      <div key={section.groupTitle || 'all'} className="space-y-3">
                        {section.groupTitle && (
                          <h3 className="text-xs font-black uppercase tracking-wider text-orange-500 border-b border-slate-200 dark:border-slate-800 pb-1">
                            {section.groupTitle} ({section.items.length})
                          </h3>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {section.items.map((ex) => {
                            const dagAccess = progressionData?.catalogueAccess?.[ex.key];
                            const isLockedNode = dagAccess && !dagAccess.unlocked;
                            const regEx = getExercise(ex.key);
                            return (
                            <div
                              key={ex.key}
                              data-testid={`catalogue-card-${ex.key}`}
                              tabIndex={-1}
                              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-card flex flex-col justify-between space-y-3 focus:outline-none focus:ring-2 focus:ring-orange-500 min-w-0"
                            >
                              <div>
                                {/* Badge Header */}
                                <div className="flex items-center justify-between gap-1 mb-2">
                                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400">
                                    {ex.primaryMuscle}
                                  </span>
                                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                    {dagAccess && (
                                      <span
                                        id={`catalogue-dag-badge-${ex.key}`}
                                        data-testid={`catalogue-dag-badge-${ex.key}`}
                                        className={`px-1.5 py-0.5 rounded font-bold uppercase ${
                                          isLockedNode
                                            ? 'bg-slate-800 text-slate-400 border border-slate-700'
                                            : dagAccess.status === 'active'
                                            ? 'bg-orange-500/15 text-orange-400 border border-orange-500/30'
                                            : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                        }`}
                                        title={
                                          isLockedNode
                                            ? dagAccess.unlockHint ||
                                              dagAccess.unmetPrerequisites?.map((u) => u.label || `${u.patternId} Lv ${u.level}`).join(', ')
                                            : 'Unlocked in your progression DAG'
                                        }
                                      >
                                        {isLockedNode ? 'Locked' : dagAccess.status === 'active' ? 'Active Rung' : 'Unlocked'}
                                      </span>
                                    )}
                                    <span className="uppercase font-bold">{ex.tier}</span>
                                    <span>•</span>
                                    <span>Step #{ex.progressionOrder}</span>
                                  </div>
                                </div>

                                {/* Bounded Media Box (R1 N1) */}
                                <div className="mb-3 grid place-items-center">
                                  <div
                                    data-testid="exercise-media-box"
                                    style={{ contain: 'layout paint' }}
                                    className="w-full max-w-[190px] aspect-square overflow-hidden rounded-xl"
                                  >
                                    <ExerciseFigure
                                      exerciseKey={ex.key}
                                      exercise={ex}
                                      compact={true}
                                      className="w-full h-full"
                                      onOpenDetail={() => openExerciseDetail(ex, 'catalogue')}
                                    />
                                  </div>
                                </div>

                                <h3 className="font-black text-sm text-slate-900 dark:text-white truncate">
                                  {ex.name}
                                </h3>

                                {/* Primary Cue Snippet */}
                                <p className="text-[11px] text-slate-500 font-sans mt-1 line-clamp-2">
                                  {ex.cues?.[0] || regEx?.cues?.[0] || 'Standard calisthenic form checkpoints.'}
                                </p>

                                {/* Muscle Legend & Drawn Props Chips (TG4) */}
                                {regEx?.muscles && (
                                  <div
                                    data-testid={`card-muscles-${ex.key}`}
                                    className="mt-2 flex flex-wrap gap-1"
                                  >
                                    {(regEx.muscles.primary || []).map((m) => (
                                      <span
                                        key={`cp-${m}`}
                                        data-muscle-chip={m}
                                        data-muscle-role="primary"
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 font-mono text-[10px] font-semibold"
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-red-600 shrink-0" />
                                        {getMuscle(m)?.plainAlias || m}
                                      </span>
                                    ))}
                                    {(regEx.muscles.secondary || []).map((m) => (
                                      <span
                                        key={`cs-${m}`}
                                        data-muscle-chip={m}
                                        data-muscle-role="secondary"
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 font-mono text-[10px]"
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0" />
                                        {getMuscle(m)?.plainAlias || m}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {regEx?.props?.length > 0 && (
                                  <div
                                    data-testid={`card-props-${ex.key}`}
                                    className="mt-1.5 flex flex-wrap gap-1"
                                  >
                                    {regEx.props.map((p) => (
                                      <span
                                        key={`cpr-${p.type}`}
                                        data-prop-chip={p.type}
                                        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-400"
                                      >
                                        {p.label}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {/* "What to avoid" mini preview */}
                                {ex.commonMistakes?.[0] && (
                                  <div className="mt-2.5 p-2 rounded-lg bg-rose-500/5 border border-rose-500/20 text-[10px] text-rose-600 dark:text-rose-400 font-sans flex items-start gap-1.5">
                                    <span className="font-bold shrink-0">Avoid:</span>
                                    <span className="line-clamp-1">{ex.commonMistakes[0]}</span>
                                  </div>
                                )}
                              </div>

                              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                                <button
                                  type="button"
                                  data-testid={`inspect-3d-${ex.key}`}
                                  onClick={() => openExerciseDetail(ex, 'catalogue')}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-orange-500/40 text-slate-700 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 font-mono font-bold text-[11px] flex items-center gap-1 transition-colors"
                                  title="Inspect Form & Muscle Biomechanics"
                                >
                                  <Zap size={11} className="text-orange-500" />
                                  <span>Form Detail</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleLaunchSession(ex.primaryMuscle, ex.key)}
                                  className="text-orange-600 dark:text-orange-400 hover:underline font-bold text-xs flex items-center gap-1"
                                >
                                  <span>Train</span>
                                  <ArrowRight size={12} />
                                </button>
                              </div>
                            </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                    {/* Pagination Footer */}
                    {totalPages > 1 && (
                      <div
                        data-testid="catalogue-pagination"
                        className="flex items-center justify-between pt-2 text-xs font-mono"
                      >
                        <button
                          type="button"
                          data-testid="catalogue-page-prev"
                          disabled={safePage <= 1}
                          onClick={() => setCataloguePage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] disabled:opacity-40 font-bold"
                        >
                          Prev Page
                        </button>
                        <span className="text-slate-500">
                          Page {safePage} of {totalPages} ({sortedList.length} exercises)
                        </span>
                        <button
                          type="button"
                          data-testid="catalogue-page-next"
                          disabled={safePage >= totalPages}
                          onClick={() => setCataloguePage((p) => Math.min(totalPages, p + 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] disabled:opacity-40 font-bold"
                        >
                          Next Page
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </ErrorBoundary>
      )}

      {/* ── T4: Cardio & Road Work Telemetry ── */}
      {viewMode === 'cardio' && (
        <ErrorBoundary variant="section" name="Cardio Road Work">
          <CardioShell />
        </ErrorBoundary>
      )}

      {/* ── R6: Skill Tree & Movement Ladders Dedicated Sub-Page ── */}
      {viewMode === 'skills' && (
        <ErrorBoundary variant="section" name="Skill Tree & Movement Ladders">
          <SkillTreePage
            progressionData={progressionData}
            isLoading={isProgressionLoading}
            onCalibrate={handleCalibrateProgression}
            onInspectExercise={(exKey) => openExerciseDetail(exKey, 'skills')}
            onBack={() => navigate('/bodyweight/weekly')}
          />
        </ErrorBoundary>
      )}

      {/* ── BF-3: Trainee Profile, Goals, Photos & Timeline Roadmap View ── */}
      {viewMode === 'profile' && (
        <ErrorBoundary variant="section" name="Profile & Goals">
          <ProfileGoalsTab
            onProfileUpdated={() => {
              fetchSchedule();
              fetchProgram();
            }}
          />
        </ErrorBoundary>
      )}

      {/* ── BF-4: Nutrition, Macro Targets, Food Log, Water & Allowed Supps ── */}
      {viewMode === 'fuel' && (
        <ErrorBoundary variant="section" name="Fuel & Macros">
          <NutritionFuelTab />
        </ErrorBoundary>
      )}

      {/* ── BF-7: Private Wellbeing & Mental Health Recovery View ── */}
      {viewMode === 'wellbeing' && (
        <ErrorBoundary variant="section" name="Wellbeing & Recovery">
          <WellbeingHistoryCard
            onCheckInRequested={() => setShowCheckInModal(true)}
            onFeelDownRequested={() => setShowFeelDownModal(true)}
            refreshTrigger={wellbeingRefreshTrigger}
          />
        </ErrorBoundary>
      )}
        </main>
      </div>

      {/* ── Progression Variation Swapper Modal (WP-R5) ── */}
      {showSwapModal && (activeSession?.exercises?.[swapTargetExIdx ?? currentExIdx] || currentEx) && typeof document !== 'undefined' && createPortal(
        <ExerciseSwapModal
          currentExercise={activeSession?.exercises?.[swapTargetExIdx ?? currentExIdx] || currentEx}
          cachedExercises={catalogueList}
          initialMode={swapModalInitialMode}
          sessionContext={{ quietMode, spaceAvailable, availableEquipment }}
          onSelectVariation={handleSelectVariation}
          onSkipWithoutPenalty={handleSkipWithoutPenalty}
          onClose={() => {
            setSwapTargetExIdx(null);
            setShowSwapModal(false);
          }}
        />,
        document.body
      )}

      {/* ── Fallback Exercise Detail Portal (only when not on /bodyweight/catalogue/:exerciseKey route) ── */}
      {selectedDetailExercise && !exerciseKey && typeof document !== 'undefined' && createPortal(
        <ExerciseDetailModal
          mode="modal"
          exercise={selectedDetailExercise}
          isOpen={!!selectedDetailExercise}
          onClose={handleCloseExerciseDetail}
          onStartWorkout={handleLaunchSession}
        />,
        document.body
      )}

      {/* ── Pre-Workout / Guided Voice & Timing Calibration Modal ── */}
      {showPreWorkoutModal && typeof document !== 'undefined' && createPortal(
        <PreWorkoutSetupModal
          session={pendingSession || activeSession}
          mode={pendingSession || activeSession ? 'launch' : 'settings'}
          isOpen={showPreWorkoutModal}
          rpeMode={rpeMode}
          onChangeRpeMode={handleChangeRpeMode}
          onSaveOnly={() => {
            setSettingsRevision((r) => r + 1);
            toast.success('Guided voice & timing settings saved.');
          }}
          onStart={(opts) => {
            if (opts?.rpeMode) {
              handleChangeRpeMode(opts.rpeMode);
            }
            setSettingsRevision((r) => r + 1);
            setShowPreWorkoutModal(false);
            if (pendingSession) {
              setActiveSession(pendingSession);
              setPendingSession(null);
            }
            setManualRpeOverridden(false);
            setIsHandsFreeActive(!opts?.manualModeOptIn);
            changeViewMode('player');
          }}
          onClose={() => {
            setShowPreWorkoutModal(false);
            setPendingSession(null);
          }}
        />,
        document.body
      )}

      {/* ── Post-Workout Biomechanical Feedback Pop-Up (BF-5) ── */}
      {showFeedbackModal && completedSessionForFeedback && typeof document !== 'undefined' && createPortal(
        <PostWorkoutFeedbackModal
          isOpen={showFeedbackModal}
          session={completedSessionForFeedback}
          onSubmitFeedback={handleFeedbackSubmit}
          isSubmitting={isSubmittingFeedback}
        />,
        document.body
      )}

      {/* ── BF-7: Daily Check-in & Feel Down Modals ── */}
      <DailyCheckInModal
        isOpen={showCheckInModal}
        onClose={() => setShowCheckInModal(false)}
        onCheckInComplete={handleCheckInComplete}
        existingLog={todayCheckIn}
      />

      <FeelDownModal
        isOpen={showFeelDownModal}
        onClose={() => setShowFeelDownModal(false)}
        onSupportReceived={() => {
          setWellbeingRefreshTrigger((prev) => prev + 1);
          fetchTodayCheckIn();
        }}
      />
    </div>
  );
};

export default BodyweightPage;
