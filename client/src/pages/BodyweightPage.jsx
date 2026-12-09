import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { readLocalFirst, writeLocalFirst } from '../modules/offline/localFirstCache';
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
  TrendingDown,
  Minus,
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
  MoreHorizontal,
} from 'lucide-react';
import { Tabs } from '../components/ui';
import { InSessionLayout } from '../components/mobile';
import { haptics } from '../platform';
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
const CardioShell = React.lazy(() => import('../components/cardio/CardioShell.jsx'));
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
  WORKOUT_VOICE_CONFIG,
  formatRestAnnouncement,
  resolveGuidedAudioState,
} from '../config/workoutVoiceConfig.js';
import {
  buildWorkoutTimeline,
  collectTimelineAudioCues,
  normalizeTimelineSettings,
  peekNextTimelineCue,
} from '../utils/workoutTimeline.js';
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
  const [trajectoryFilter, setTrajectoryFilter] = useState('ALL');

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
    const cached = await readLocalFirst('bf', 'schedule');
    if (cached) {
      setScheduleData(cached);
      if (cached?.todaySchedule?.muscleGroup !== 'rest') {
        setSelectedMuscle(cached?.todaySchedule?.muscleGroup || 'chest');
      }
    }
    try {
      const res = await api.get('/bodyweight/schedule');
      setScheduleData(res.data.data);
      writeLocalFirst('bf', 'schedule', res.data.data);
      if (res.data.data?.todaySchedule?.muscleGroup !== 'rest') {
        setSelectedMuscle(res.data.data?.todaySchedule?.muscleGroup || 'chest');
      }
    } catch (err) {
      if (!cached) console.warn('Failed to load bodyweight schedule:', err);
    }
  };

  // Fetch Analytics & PRs
  const fetchAnalytics = async () => {
    const cached = await readLocalFirst('bf', 'stats');
    if (cached) setAnalytics(cached);
    try {
      const res = await api.get('/bodyweight/stats');
      setAnalytics(res.data.data);
      writeLocalFirst('bf', 'stats', res.data.data);
    } catch (err) {
      if (!cached) console.warn('Failed to load bodyweight stats:', err);
    }
  };

  // Fetch Full Exercise Catalogue (WP-R5)
  const fetchCatalogue = async () => {
    const cached = await readLocalFirst('bf', 'catalogue');
    if (cached) {
      setCatalogueList(cached);
      setCatalogueLoading(false);
    } else {
      setCatalogueLoading(true);
    }
    try {
      const res = await api.get('/bodyweight/exercises');
      const raw = res.data.data;
      const list = Array.isArray(raw) ? raw : raw?.exercises || [];
      setCatalogueList(list);
      writeLocalFirst('bf', 'catalogue', list);
    } catch (err) {
      if (!cached) console.warn('Failed to load exercise catalogue:', err);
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
    for (const id of guidedTimersRef.current) {
      clearTimeout(id);
      clearInterval(id);
    }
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
    voiceAudioService.cancelSpeech();
    voiceAudioService.unlockAudio();
    voiceAudioService.warmUpSpeechEngine();

    const baseSettings = normalizeTimelineSettings({
      ...(voiceAudioService.getSettings() || {}),
      firstSetupSec: 4,
      transitionCountdownSec: 3,
      verbosity: 'minimal',
    });

    const singleExerciseSession = {
      exercises: [
        {
          ...exObj,
          sets: [
            {
              ...(setObj || exObj.sets?.[0] || {}),
              targetReps: setObj?.targetReps || exObj.sets?.[0]?.targetReps || 10,
              targetHoldSec: setObj?.targetHoldSec || exObj.sets?.[0]?.targetHoldSec,
              restSec: exObj.defaultRestSec || 60,
            },
          ],
        },
      ],
    };

    const startMs = Date.now();
    const miniTimeline = buildWorkoutTimeline(singleExerciseSession, baseSettings, startMs);
    const spokenSet = new Set();
    let prevNow = startMs - 1;

    const audio = resolveGuidedAudioState({
      voiceEnabled: !explicitMute,
      quietMode,
      explicitUnmuteInQuiet,
      speechSupported: voiceAudioService.isSpeechSupported(),
      captionsEnabled,
    });

    const tick = () => {
      const currNow = Date.now();
      const leadMs = WORKOUT_VOICE_CONFIG.CUE_LEAD_IN_MS || 110;
      const targetNow = currNow + leadMs;
      const due = collectTimelineAudioCues(miniTimeline, prevNow, targetNow, baseSettings, spokenSet);
      prevNow = targetNow;

      const upcoming = peekNextTimelineCue(miniTimeline, targetNow, baseSettings, spokenSet);
      if (upcoming) voiceAudioService.prepareNextCue(upcoming);

      for (const cue of due) {
        if (cue.state === 'SETUP_COUNTDOWN') {
          setGuidedPhase(cue.source === 'setup_countdown' ? 'COUNTDOWN' : 'INTRO');
        } else if (cue.state === 'SET_ACTIVE') {
          setGuidedPhase('ACTIVE_CUES');
        }
        setGuidedCaption(cue.text);
        if (audio.vibrateActive && cue.priority === 'high') {
          voiceAudioService.triggerVibration([70]);
        }
        voiceAudioService.speak(cue.text, {
          priority: cue.priority,
          muted: !audio.shouldSpeak,
          state: cue.state,
          source: cue.source,
          windowMs: cue.windowMs,
          essentialText: cue.essentialText,
          cueId: cue.id,
          interrupt: cue.interrupt,
          queue: cue.queue,
          nonInterruptible: cue.nonInterruptible,
          forceInterrupt: cue.forceInterrupt,
          rateMultiplier: cue.rateMultiplier,
          skipRateSpeedup: cue.skipRateSpeedup,
          scheduledAtMs: cue.timestampMs,
          maxDelayMs: cue.maxDelayMs,
        });
      }

      if (currNow > miniTimeline.completionCueMs + 500) {
        clearGuidedTimers();
      }
    };

    tick();
    const intervalId = setInterval(tick, 100);
    guidedTimersRef.current = [intervalId];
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
    haptics.impact('light');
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
    <div className="space-y-4 sm:space-y-5 animate-fade-in max-w-full">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-[1.75rem] font-bold font-display tracking-tight text-[var(--text-primary)]">
              Body Forge<span className="sr-only"> // Calisthenic Overload</span>
            </h1>
            <button
              type="button"
              data-testid="safety-protocol-toggle-btn"
              onClick={() => setShowSafetyProtocol((prev) => !prev)}
              className="min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] text-xs font-semibold border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)] hover:opacity-90 transition-opacity flex items-center gap-1.5"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{showSafetyProtocol ? 'Hide form & recovery notes' : 'Form & recovery notes'}</span>
            </button>
          </div>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Zero-equipment calisthenics adapted to your schedule and recovery.
          </p>
        </div>

        {/* Quick Wellbeing Action Buttons */}
        {wellbeingEnabled && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            data-testid="daily-checkin-btn"
            onClick={() => setShowCheckInModal(true)}
            className={`min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] text-sm font-semibold transition-colors flex items-center gap-2 border shadow-[var(--shadow-sm)] ${
              todayCheckIn
                ? 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] border-transparent'
            }`}
            title={todayCheckIn ? 'Today check-in logged (click to edit)' : 'Complete daily check-in'}
          >
            <Heart className="w-4 h-4 fill-current shrink-0" />
            <span>{todayCheckIn ? 'Checked in' : 'Daily check-in'}</span>
          </button>

          <button
            type="button"
            data-testid="feel-down-header-btn"
            onClick={() => setShowFeelDownModal(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] bg-[var(--danger-tint)] hover:opacity-90 text-[var(--danger-text)] border border-[var(--danger-border)] text-sm font-semibold transition-opacity flex items-center gap-2 shadow-[var(--shadow-sm)]"
            title="Recovery support and guidance"
          >
            <Heart className="w-4 h-4 shrink-0" />
            <span>I feel down</span>
          </button>
        </div>
        )}
      </div>

      {/* Collapsible Safety Guardrail Banner */}
      {showSafetyProtocol && (
        <div
          data-testid="safety-protocol-banner"
          className="p-4 rounded-[var(--r-lg)] border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)] text-sm flex items-start gap-3"
        >
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-semibold block text-[var(--text-primary)]">
              Form &amp; recovery notes
            </span>
            <p className="leading-relaxed text-xs text-[var(--text-secondary)]">
              Stop immediately if you feel sharp or stabbing joint pain. Train hard on the target
              muscles without forcing stiff joints. Sunday is a dedicated full rest day for recovery.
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

      {/* Mobile / Tablet Horizontal Tab Strip (< 1100px) — Scrollable edge fades + More sheet (O1 fix) */}
      {!isDesktop && (
        <div className="sticky top-14 z-20 w-full max-w-full py-1.5 bg-[var(--bg-canvas)] backdrop-blur-sm">
          <Tabs
            ariaLabel="Body Forge Navigation"
            activeId={viewMode}
            tabs={visibleAllTabs}
            onChange={(key) => handleTabClick(key)}
            overflowSheetTitle="All Body Forge sections"
            moreTestId="bodyforge-tabs-more-btn"
          />
        </div>
      )}

      {/* Main Layout: Sticky Left Rail (>= 1100px) + Content Column */}
      <div className="min-[1100px]:grid min-[1100px]:grid-cols-[232px_minmax(0,1fr)] gap-8 items-start">
        {/* Desktop Sticky Left Rail (>= 1100px) */}
        {isDesktop && (
          <aside
            className="flex flex-col sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto w-[232px] shrink-0 space-y-6 pr-2 [scrollbar-width:thin]"
            aria-label="Body Forge Left Navigation Rail"
          >
            {visibleTabSections.map((section) => (
              <div key={section.title} className="space-y-1.5">
                <h4 className="px-3 text-xs font-semibold text-[var(--text-muted)]">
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
                        className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-[10px] text-sm transition-colors flex items-center gap-2.5 text-left border cursor-pointer ${
                          isActive
                            ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--text-primary)] font-semibold'
                            : 'bg-transparent hover:bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-transparent font-medium'
                        }`}
                      >
                        <tabItem.icon
                          className="w-4 h-4 shrink-0"
                          strokeWidth={1.75}
                          style={{ color: isActive ? 'var(--accent-text)' : 'var(--text-muted)' }}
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
        <main className="min-w-0 max-w-full w-full box-border overflow-x-clip space-y-6">

      {/* BF-7 Dynamic Wellbeing & Volume Calibration Banner */}
      {todayCheckIn && (todayCheckIn.intensityReduction > 0 || todayCheckIn.sessionAdjustment !== 'normal' || todayCheckIn.drillInstructorSilenced) && (
        <div
          data-testid="wellbeing-calibration-banner"
          className={`p-4 rounded-[var(--r-lg)] border text-sm flex items-start gap-3 ${
            todayCheckIn.sessionAdjustment === 'mandatory_rest'
              ? 'border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--danger-text)]'
              : 'border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning-text)]'
          }`}
        >
          {todayCheckIn.sessionAdjustment === 'mandatory_rest' ? (
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <Heart className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-[var(--text-primary)]">
                {todayCheckIn.sessionAdjustment === 'mandatory_rest'
                  ? 'Mandatory Rest Enforced'
                  : `Calisthenic Volume Eased by ${Math.round(todayCheckIn.intensityReduction * 100)}%`}
              </span>
              {todayCheckIn.drillInstructorSilenced && (
                <span className="px-2.5 py-0.5 rounded-full text-xs bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] flex items-center gap-1 font-medium">
                  <VolumeX className="w-3.5 h-3.5" /> Drill Instructor Muted
                </span>
              )}
            </div>
            <p className="leading-relaxed text-xs text-[var(--text-secondary)]">
              {todayCheckIn.sessionAdjustment === 'mandatory_rest'
                ? 'Sharp pain reported. Heavy loading is halted today to protect your joints and connective tissue. Focus on gentle mobility and hydration.'
                : `Check-in indicated fatigue (${todayCheckIn.sleepHours}h sleep, energy ${todayCheckIn.energy}/5). Volume is dialed back to support recovery.`}
            </p>
            {todayCheckIn.mentorMessage && (
              <p className="text-xs italic pt-1.5 border-t border-[var(--border-subtle)] text-[var(--text-secondary)]">
                Mentor: &ldquo;{todayCheckIn.mentorMessage}&rdquo;
              </p>
            )}
          </div>
        </div>
      )}

      {/* TG9: Cardio-to-Body-Forge Lower-Body Recovery Awareness */}
      {cardioEnabled && analytics?.cardioRecoveryAdvisory?.needsLowerBodyRecovery && (
        <div
          data-testid="cardio-recovery-advisory-banner"
          className={`p-4 rounded-[var(--r-lg)] border text-sm flex items-start gap-3 ${
            analytics.cardioRecoveryAdvisory.severity === 'high'
              ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
              : 'border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)]'
          }`}
        >
          <Activity className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1.5 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-[var(--text-primary)]">
                Lower-body recovery note ({analytics.cardioRecoveryAdvisory.severity.toLowerCase()})
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                24h: {analytics.cardioRecoveryAdvisory.runsLast24hKm} km · 7d: {analytics.cardioRecoveryAdvisory.weeklyKm} km
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-[var(--success-tint)] text-[var(--success-text)] border border-[var(--success-border)]">
                Leg scale: {Math.round((analytics.cardioRecoveryAdvisory.suggestedVolumeFactor || 1) * 100)}%
              </span>
            </div>
            <p className="leading-relaxed text-xs text-[var(--text-secondary)]" data-testid="cardio-recovery-message">
              {analytics.cardioRecoveryAdvisory.message}
            </p>
          </div>
        </div>
      )}

      {/* Interrupted Guided Workout Recovery Banner */}
      {resumableCheckpoint && !isHandsFreeActive && (
        <div
          data-testid="resume-workout-banner"
          className="p-4 rounded-[var(--r-lg)] border border-[var(--warning-border)] bg-[var(--warning-tint)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
        >
          <div>
            <span className="font-semibold text-[var(--warning-text)] block">
              Unfinished guided workout
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              Resume <strong className="text-[var(--text-primary)]">{resumableCheckpoint.session?.programName || resumableCheckpoint.session?.muscleGroup}</strong> from where you paused?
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
              className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] font-semibold text-xs"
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
              className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs shadow-[var(--shadow-sm)]"
            >
              Resume workout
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
              className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <TrendingUp className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                <span className="font-semibold text-[var(--text-secondary)] shrink-0">
                  Progress trend:
                </span>
                <span
                  data-testid="planner-trajectory-badge"
                  className={`px-2.5 py-0.5 rounded-[var(--r-sm)] font-mono text-xs font-semibold ${
                    analytics.progressionTrajectory.overallStatus === 'GAIN'
                      ? 'bg-[var(--success-tint)] text-[var(--success-text)]'
                      : analytics.progressionTrajectory.overallStatus === 'LOSS'
                      ? 'bg-[var(--danger-tint)] text-[var(--danger-text)]'
                      : analytics.progressionTrajectory.overallStatus === 'PLATEAU'
                      ? 'bg-[var(--warning-tint)] text-[var(--warning-text)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {analytics.progressionTrajectory.overallStatus}
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  {analytics.progressionTrajectory.summaryText}
                </span>
              </div>
              <button
                type="button"
                onClick={() => changeViewMode('stats')}
                className="min-h-[44px] text-xs font-semibold text-[var(--accent-text)] hover:underline shrink-0 text-left sm:text-right inline-flex items-center"
              >
                Inspect PRs &amp; Volume →
              </button>
            </div>
          )}
          {/* Today's Session Card */}
          {scheduleData?.todaySchedule && (
            <div className="p-4 sm:p-6 rounded-[var(--r-xl)] border border-[var(--accent-border)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4 max-w-full min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                      Today · {scheduleData.todaySchedule.dayName}
                    </span>
                    {scheduleData.todaySchedule.isInternshipDay && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--info-tint)] text-[var(--info-text)] border border-[var(--info-border)]">
                        Workday (Condensed)
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold font-display text-[var(--text-primary)]">
                    {scheduleData.todaySchedule.sessionType}
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {scheduleData.todaySchedule.tagline}
                  </p>
                </div>

                <div className="flex items-center flex-wrap sm:flex-nowrap gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)]">
                  <div className="text-left sm:text-right text-xs shrink-0 pr-1">
                    <span className="text-[var(--text-muted)] block">Duration</span>
                    <span className="font-bold font-mono tabular-nums text-[var(--text-primary)]">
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
                        className="min-h-[44px] min-w-[44px] py-2.5 px-4 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm flex items-center justify-center gap-1.5 shadow-[var(--shadow-sm)] transition-colors"
                        title="Start Autonomous Voice-Guided Workout"
                      >
                        <Volume2 className="w-4 h-4 shrink-0" />
                        <span>Guided Start</span>
                      </button>
                      <button
                        type="button"
                        data-testid="guided-settings-btn"
                        onClick={() => setShowPreWorkoutModal(true)}
                        className="min-h-[44px] min-w-[44px] py-2.5 px-3 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-border)] font-semibold text-xs flex items-center justify-center gap-1.5"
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
                        className="min-h-[44px] min-w-[44px] py-2.5 px-3 rounded-[var(--r-md)] border border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)] hover:opacity-90 font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                        title="Send today's exercises, rest timers & missed-exercise status to Telegram"
                      >
                        <Send className="w-4 h-4 shrink-0" />
                        <span className="hidden md:inline">
                          {sendingTelegramBrief ? 'Sending...' : 'Send to Telegram'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                      <span className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-semibold text-xs flex items-center justify-center">
                        Rest day
                      </span>
                      <button
                        type="button"
                        data-testid="chamber-guided-start-btn"
                        onClick={async () => {
                          voiceAudioService.unlockAudio({ requestWakeLock: false });
                          await handleLaunchSession('chest', null, { handsFree: true });
                        }}
                        className="min-h-[44px] min-w-[44px] py-2 px-3.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm flex items-center justify-center gap-1.5 shadow-[var(--shadow-sm)]"
                        title="Optional Guided Recovery Session"
                      >
                        <Volume2 className="w-4 h-4 shrink-0" />
                        <span>Guided Start</span>
                      </button>
                      <button
                        type="button"
                        data-testid="guided-settings-btn"
                        onClick={() => setShowPreWorkoutModal(true)}
                        className="min-h-[44px] min-w-[44px] py-2 px-2.5 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-border)] font-semibold text-xs flex items-center justify-center"
                        title="Guided Voice & Timing Settings"
                        aria-label="Guided Voice & Timing Settings"
                      >
                        <Sliders className="w-4 h-4 shrink-0" />
                      </button>
                      <button
                        type="button"
                        data-testid="bf-send-telegram-btn"
                        onClick={handleSendTodayTelegram}
                        disabled={sendingTelegramBrief}
                        className="min-h-[44px] min-w-[44px] py-2 px-3 rounded-[var(--r-md)] border border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)] hover:opacity-90 font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                        title="Send today's rest/workout brief to Telegram"
                      >
                        <Send className="w-4 h-4 shrink-0" />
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
                  className={`px-3.5 py-2.5 rounded-[var(--r-md)] border text-xs ${
                    telegramBriefStatus.ok
                      ? 'border-[var(--success-border)] bg-[var(--success-tint)] text-[var(--success-text)]'
                      : 'border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)]'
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
          <div className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] overflow-hidden">
            <button
              type="button"
              data-testid="toggle-custom-focus-btn"
              onClick={() => setShowCustomFocus((prev) => !prev)}
              className="w-full min-h-[48px] p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <div>
                <h3 className="font-bold font-display text-sm text-[var(--text-primary)]">
                  Custom muscle-group session
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Want an extra targeted session outside today&apos;s plan? Pick any muscle group.
                </p>
              </div>
              <span className="min-h-[44px] inline-flex items-center px-3.5 py-1.5 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] shrink-0">
                {showCustomFocus ? 'Hide Focus Grid' : 'Choose Focus'}
              </span>
            </button>

            {showCustomFocus && (
              <div className="p-4 sm:p-5 pt-4 border-t border-[var(--border-subtle)] grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 gap-3">
                {MUSCLE_GROUPS.map((mg) => (
                  <button
                    key={mg.key}
                    type="button"
                    onClick={() => {
                      setSelectedMuscle(mg.key);
                      handleLaunchSession(mg.key);
                    }}
                    className={`min-h-[64px] p-4 rounded-[var(--r-md)] border text-left transition-colors hover:border-[var(--accent-border)] ${
                      selectedMuscle === mg.key
                        ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <span className="font-semibold text-sm text-[var(--text-primary)] block">
                      {mg.label}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)] block mt-1">
                      Zero equipment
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
          <div className="p-6 sm:p-10 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4 max-w-xl mx-auto shadow-[var(--shadow-sm)]">
            <div className="w-12 h-12 rounded-[var(--r-lg)] bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] mx-auto flex items-center justify-center">
              <Dumbbell className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold font-display text-[var(--text-primary)]">
              Workout Chamber Ready
            </h2>
            <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
              No active session loaded. Start today&apos;s session or return to the weekly split to choose a focus.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleLaunchSession(selectedMuscle)}
                className="min-h-[44px] px-5 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm shadow-[var(--shadow-sm)] transition-colors flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Today&apos;s Session</span>
              </button>
              <button
                type="button"
                onClick={() => changeViewMode('planner')}
                className="min-h-[44px] px-4 py-2.5 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold text-sm hover:bg-[var(--bg-canvas)] transition-colors"
              >
                View Weekly Split
              </button>
            </div>
          </div>
        </ErrorBoundary>
      )}

      {viewMode === 'player' && activeSession && (
        <ErrorBoundary variant="section" name="Workout Chamber">
          <InSessionLayout active={!workoutResult} keepAwake={true}>
          <div className="space-y-6">
          {/* Post-Workout Completion Summary Modal */}
          {workoutResult && (
            <div className="p-5 sm:p-6 rounded-[var(--r-xl)] border border-[var(--success-border)] bg-[var(--success-tint)] text-sm space-y-4 shadow-[var(--shadow-sm)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--success-border)] pb-3">
                <div className="flex items-center gap-2 font-bold text-[var(--success-text)] text-base">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>
                    Workout logged<span className="sr-only"> // Crucible Auto-Completed</span>
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--success-text)] border border-[var(--success-border)] text-xs font-semibold">
                  Progress saved
                </span>
              </div>

              <p className="text-sm font-medium text-[var(--text-primary)]">
                {workoutResult.message}
              </p>

              {workoutResult.newPRs?.length > 0 && (
                <div className="p-3.5 rounded-[var(--r-md)] border border-[var(--warning-border)] bg-[var(--warning-tint)] space-y-1.5">
                  <span className="font-semibold text-[var(--warning-text)] text-xs flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    <span>New Personal Records Set!</span>
                  </span>
                  {workoutResult.newPRs.map((pr, i) => (
                    <div key={i} className="text-xs text-[var(--text-primary)]">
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
                  className="min-h-[44px] px-5 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm transition-colors"
                >
                  Return to Planner
                </button>
              </div>
            </div>
          )}

          {!workoutResult && isHandsFreeActive && activeSession ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                <span className="text-[var(--accent-text)] font-semibold flex items-center gap-1.5">
                  <Volume2 size={15} />
                  <span>Guided voice player active</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsHandsFreeActive(false)}
                  className="min-h-[44px] px-3 rounded-[var(--r-md)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline text-xs font-medium"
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
            <div className="rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-[var(--shadow-sm)] space-y-6 min-w-0">
              {/* Session Context Bar: Quiet Mode, Space & Equipment */}
              <div
                data-testid="session-context-bar"
                className="p-3 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs"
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
                    className={`min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] font-semibold border flex items-center gap-1.5 transition-colors ${
                      quietMode
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-strong)]'
                    }`}
                  >
                    <VolumeX className="w-4 h-4" />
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
                    className="min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] font-medium"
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
                    className="min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] font-medium"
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
                  className="min-h-[44px] px-3.5 py-1.5 rounded-[var(--r-md)] border border-[var(--warning-border)] bg-[var(--warning-tint)] hover:opacity-90 text-[var(--warning-text)] font-semibold flex items-center gap-1.5"
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Can&apos;t do this right now</span>
                </button>
              </div>

              {/* Exercise Header & Progress */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                      Exercise {currentExIdx + 1} of {activeSession.exercises.length}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium capitalize bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      Tier: {currentEx.tier}
                    </span>
                    {currentEx.equipment === 'optional' && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--info-tint)] text-[var(--info-text)] border border-[var(--info-border)]">
                        Table/Towel (Optional)
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold font-display text-[var(--text-primary)] mt-1.5">
                    {currentEx.name}
                  </h2>
                </div>

                {/* Unified Guided Start & Variation Swapper */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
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
                    className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] flex items-center gap-1.5 font-semibold shadow-[var(--shadow-sm)]"
                    title="Launch Autonomous Hands-Free Guided Workout"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Guided Start</span>
                  </button>
                  <button
                    type="button"
                    data-testid="guided-voice-mute-btn"
                    onClick={handleToggleGuidedMute}
                    className={`min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border flex items-center gap-1.5 font-semibold ${
                      effectiveAudioState.shouldSpeak
                        ? 'border-[var(--success-border)] bg-[var(--success-tint)] text-[var(--success-text)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {effectiveAudioState.shouldSpeak ? (
                      <>
                        <Volume2 className="w-4 h-4" />
                        <span>Voice ON</span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-4 h-4" />
                        <span>Muted</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="guided-captions-toggle-btn"
                    onClick={() => setCaptionsEnabled((c) => !c)}
                    className={`min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border font-semibold ${
                      captionsEnabled
                        ? 'border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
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
                    className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] flex items-center gap-1.5 font-semibold"
                    title="Open progression variation picker modal"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Swap Variation</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwapVariation('easier')}
                    className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] flex items-center gap-1 text-[var(--text-secondary)] font-semibold"
                    title="Swap to easier progression variation"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Easier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwapVariation('harder')}
                    className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] flex items-center gap-1 text-[var(--text-secondary)] font-semibold"
                    title="Swap to harder progression variation"
                  >
                    <span>Harder</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Guided Live Captions & Speech Fallback HUD */}
              {(!speechSupported || (captionsEnabled && (guidedCaption || guidedPhase !== 'IDLE'))) && (
                <div className="p-3.5 rounded-[var(--r-lg)] border border-[var(--info-border)] bg-[var(--info-tint)] space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      data-testid="guided-phase-badge"
                      className="px-2.5 py-0.5 rounded-[var(--r-sm)] bg-[var(--info)] text-[var(--accent-fg)] text-xs font-semibold"
                    >
                      Phase: {guidedPhase}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {effectiveAudioState.fallbackReason === 'quiet_mode_muted'
                        ? 'Quiet Mode: Captions + Vibration (Speech Muted)'
                        : effectiveAudioState.shouldSpeak
                        ? 'Spoken guidance active'
                        : 'Audio muted (captions active)'}
                    </span>
                  </div>
                  {captionsEnabled && guidedCaption && (
                    <p
                      data-testid="guided-voice-captions"
                      className="text-[var(--text-primary)] font-medium leading-relaxed"
                    >
                      {guidedCaption}
                    </p>
                  )}
                  {!speechSupported && (
                    <p
                      data-testid="speech-fallback-notice"
                      className="text-xs text-[var(--warning-text)]"
                    >
                      Speech synthesis unavailable — live text captions &amp; haptic cues active automatically.
                    </p>
                  )}
                </div>
              )}

              {/* Animated Figure & Form Cues / "What to Avoid" Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-6 grid place-items-center gap-2 min-w-0">
                  <div
                    data-testid="workout-media-box"
                    style={{ contain: 'layout paint' }}
                    className="w-full max-w-[380px] aspect-square overflow-hidden rounded-[var(--r-lg)]"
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
                    className="min-h-[44px] px-3 text-xs font-semibold text-[var(--accent-text)] hover:underline flex items-center gap-1.5"
                  >
                    <Zap className="w-4 h-4" />
                    <span>Inspect Full Form &amp; Biomechanics</span>
                  </button>
                </div>

                {/* Right: Form Checkpoints & "What to Avoid" */}
                <div className="lg:col-span-6 flex flex-col justify-between space-y-3.5 text-sm">
                  <div className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
                    <span className="font-semibold text-[var(--text-primary)] block text-xs">
                      Form checkpoints
                    </span>
                    <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                      {currentEx.cues?.map((cue, i) => (
                        <li key={i} className="flex items-start gap-2 leading-relaxed">
                          <span className="text-[var(--accent-text)] font-bold">•</span>
                          <span>{cue}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-[var(--r-lg)] border border-[var(--danger-border)] bg-[var(--danger-tint)] space-y-2">
                    <div className="flex items-center gap-1.5 text-[var(--danger-text)] font-semibold text-xs">
                      <AlertTriangle size={15} className="shrink-0" />
                      <span>What to avoid</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-[var(--text-primary)]">
                      {currentEx.commonMistakes?.map((m, i) => (
                        <li key={i} className="flex items-start gap-2 leading-relaxed">
                          <span className="text-[var(--danger)] font-bold shrink-0">×</span>
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                    {currentEx.safety && (
                      <p className="pt-2 text-xs text-[var(--warning-text)] border-t border-[var(--danger-border)]">
                        Safety: {currentEx.safety}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Deterministic Coach Prescription & Live Set Card */}
              <div
                data-testid="workout-coach-card"
                className="p-4 rounded-[var(--r-lg)] border border-[var(--info-border)] bg-[var(--info-tint)] space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--info-text)] flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" />
                    <span>Body Forge Coach · {currentEx.coachPrescription?.status?.replace('_', ' ') || 'Baseline'}</span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-surface)] border border-[var(--info-border)] text-[var(--info-text)] text-xs font-mono font-semibold">
                    Next Target: {currentEx.isIsometric ? `${currentSet?.targetHoldSec || currentEx.coachPrescription?.targetHoldSec || 30}s` : `${currentSet?.targetReps || currentEx.coachPrescription?.targetReps || 10} reps`}
                  </span>
                </div>
                <p
                  data-testid="coach-why-text"
                  className="text-xs text-[var(--text-primary)] leading-relaxed"
                >
                  {liveCoachNote ||
                    currentEx.coachPrescription?.why ||
                    'Hit your prescribed target across clean sets; two consecutive sessions meeting or beating target unlocks progression.'}
                </p>
              </div>

              {/* Current Set & Execution Inputs */}
              <div className="p-4 sm:p-5 rounded-[var(--r-lg)] border border-[var(--accent-border)] bg-[var(--bg-elevated)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[var(--text-primary)] font-mono">
                    Set {currentSetIdx + 1} of {currentEx.sets.length} · Target:{' '}
                    {currentEx.isIsometric
                      ? `${currentSet?.targetHoldSec}s Hold`
                      : `${currentSet?.targetReps} Reps`}
                  </span>

                  {/* Isometric Timer Trigger */}
                  {currentEx.isIsometric && (
                    <button
                      type="button"
                      onClick={() => toggleHoldTimer(currentSet?.targetHoldSec || 30)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] font-semibold text-xs flex items-center gap-1.5 transition-colors ${
                        holdTimerActive
                          ? 'bg-[var(--danger)] text-[var(--accent-fg)]'
                          : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)]'
                      }`}
                    >
                      {holdTimerActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>
                        {holdTimerActive
                          ? `Holding (${holdTimeRemaining}s)`
                          : `Start ${currentSet?.targetHoldSec}s Hold`}
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Sliders className="w-4 h-4 text-[var(--accent-text)]" />
                    <span className="font-semibold text-[var(--text-secondary)]">
                      Effort logging:
                    </span>
                    <button
                      type="button"
                      data-testid="rpe-mode-quick-btn"
                      onClick={() => handleChangeRpeMode('quick')}
                      className={`min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] font-semibold transition-colors border ${
                        rpeMode === 'quick'
                          ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-secondary)]'
                      }`}
                    >
                      Quick (Default)
                    </button>
                    <button
                      type="button"
                      data-testid="rpe-mode-detailed-btn"
                      onClick={() => handleChangeRpeMode('detailed')}
                      className={`min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] font-semibold transition-colors border ${
                        rpeMode === 'detailed'
                          ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-secondary)]'
                      }`}
                    >
                      Detailed
                    </button>
                  </div>
                  <button
                    type="button"
                    data-testid="exertion-help-toggle"
                    onClick={() => setShowExertionHelp((prev) => !prev)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    <HelpCircle className="w-4 h-4" />
                    <span>{showExertionHelp ? 'Hide effort guide' : 'How effort logging works'}</span>
                  </button>
                </div>

                {showExertionHelp && (
                  <div
                    data-testid="exertion-help-panel"
                    className="p-3.5 rounded-[var(--r-md)] border border-[var(--accent-border)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] space-y-1.5"
                  >
                    <p>
                      <strong className="text-[var(--accent-text)]">Why two ratings?</strong>{' '}
                      {EXERTION_HELP_COPY.whyTwoLevels}
                    </p>
                    <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                      {EXERTION_HELP_COPY.tiers.map((tier) => (
                        <li key={tier.label}>
                          • <strong className="text-[var(--text-primary)]">{tier.label}:</strong> {tier.detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className={`grid grid-cols-1 ${rpeMode === 'detailed' ? 'sm:grid-cols-2' : ''} gap-4`}>
                  {/* Reps or Hold Input */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="chamber-set-volume-input"
                        className="block text-xs text-[var(--text-secondary)] font-semibold"
                      >
                        {currentEx.isIsometric ? 'Actual hold (seconds)' : 'Reps completed (0 or more)'}
                      </label>
                      <span className="text-xs font-mono text-[var(--text-muted)]">
                        Target: {currentEx.isIsometric ? `${currentSet?.targetHoldSec || 0}s` : `${currentSet?.targetReps || 0}`}
                      </span>
                    </div>

                    <div className="flex items-stretch gap-2">
                      <button
                        type="button"
                        data-testid="chamber-reps-minus-btn"
                        aria-label="Decrease completed reps or hold"
                        onClick={() => handleAdjustSetVolume(-1)}
                        className="min-w-[56px] min-h-[56px] rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-bold text-lg hover:border-[var(--accent)] transition-colors"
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
                        className="flex-1 min-w-0 min-h-[56px] text-center py-2.5 text-2xl font-bold rounded-[var(--r-md)] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono focus:border-[var(--accent)] outline-none"
                      />
                      <button
                        type="button"
                        data-testid="chamber-reps-plus-btn"
                        aria-label="Increase completed reps or hold"
                        onClick={() => handleAdjustSetVolume(1)}
                        className="min-w-[56px] min-h-[56px] rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-bold text-lg hover:border-[var(--accent)] transition-colors"
                      >
                        +1
                      </button>
                    </div>

                    {setVolumeError && (
                      <p
                        data-testid="chamber-set-error"
                        className="text-xs font-medium text-[var(--danger-text)]"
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
                            className={`px-2.5 py-1 rounded-[var(--r-sm)] text-xs font-mono font-semibold border ${
                              s.completed
                                ? exceeded
                                  ? 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]'
                                  : 'bg-[var(--warning-tint)] text-[var(--warning-text)] border-[var(--warning-border)]'
                                : sIdx === currentSetIdx
                                ? 'bg-[var(--accent-tint)] text-[var(--accent-text)] border-[var(--accent-border)]'
                                : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)]'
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
                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-semibold mb-1.5">
                        <span>Per-set effort</span>
                        <span className="text-[var(--accent-text)] font-mono font-bold">{setRpe} / 10</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[6, 7, 8, 9, 10].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setSetRpe(num)}
                            className={`flex-1 min-h-[44px] py-2 rounded-[var(--r-md)] border font-mono font-bold text-sm transition-colors ${
                              setRpe === num
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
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
                    className="p-3.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-[var(--text-primary)] block">
                          Exercise effort: {currentEx.name}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {getEffortAnchorText(currentEx.exerciseEffort || 7)}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="form-broke-down-btn"
                        onClick={() => handleToggleFormBrokeDown(currentExIdx)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] border text-xs font-semibold transition-colors ${
                          currentEx.formBrokeDown
                            ? 'bg-[var(--danger)] text-[var(--accent-fg)] border-[var(--danger)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-strong)]'
                        }`}
                      >
                        {currentEx.formBrokeDown ? 'Form broke down ✓' : 'Flag form breakdown'}
                      </button>
                    </div>
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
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
                          className={`min-h-[44px] rounded-[var(--r-md)] border font-mono font-semibold text-sm transition-colors ${
                            (currentEx.exerciseEffort || 7) === num
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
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
                    className="min-h-[44px] py-2 px-4 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold text-sm hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Undo Last Set</span>
                  </button>

                  <button
                    type="button"
                    data-testid="log-set-btn"
                    onClick={handleCompleteSet}
                    className="min-h-[44px] py-2.5 px-6 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm flex items-center gap-2 shadow-[var(--shadow-sm)] transition-colors"
                  >
                    <span>
                      {isLastSet && currentSet?.completed
                        ? 'All Sets Complete ✓'
                        : currentSet?.completed
                        ? `Set ${currentSetIdx + 1} Logged ✓`
                        : `Log Set ${currentSetIdx + 1}`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Active Rest Countdown Bar */}
              {isRestActive && (
                <div className="p-4 rounded-[var(--r-lg)] border border-[var(--info-border)] bg-[var(--info-tint)] text-[var(--info-text)] text-sm flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span className="font-mono font-semibold">
                      Rest Interval: {restTimeRemaining}s Remaining
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="manual-skip-rest-btn"
                    onClick={handleSkipManualRest}
                    className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] bg-[var(--info)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold"
                  >
                    Skip Rest
                  </button>
                </div>
              )}

              {/* Overall Workout Exertion (RPE) & Foster Load */}
              <div className="p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[var(--text-primary)]">
                        Overall session effort
                      </span>
                      <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-semibold">
                        {manualRpeOverridden ? 'Manual override' : 'Auto-weighted'}
                      </span>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)] block mt-0.5">
                      Session load:{' '}
                      <strong data-testid="manual-foster-load" className="text-[var(--text-primary)] font-mono">
                        {computeFosterTrainingLoad(overallRpe, activeSession.targetDurationMin || 25)} AU
                      </strong>{' '}
                      ({overallRpe} RPE × {activeSession.targetDurationMin || 25} min)
                    </span>
                  </div>
                  <span className="text-sm font-bold text-[var(--accent-text)] font-mono self-start sm:self-auto">
                    {overallRpe} / 10
                  </span>
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      data-testid={`overall-rpe-${num}`}
                      onClick={() => {
                        setManualRpeOverridden(true);
                        setOverallRpe(num);
                      }}
                      className={`min-h-[44px] rounded-[var(--r-md)] border font-mono font-semibold text-sm transition-colors ${
                        overallRpe === num
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--text-primary)]'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs text-[var(--text-secondary)] font-semibold mb-1.5">
                    Session notes (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={sessionNotes}
                    onChange={(e) => setSessionNotes(e.target.value)}
                    placeholder="e.g. Crisp lockout on pushups; felt strong on hollow body hold..."
                    className="w-full p-3 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] focus:border-[var(--accent)] outline-none resize-none"
                  />
                </div>
              </div>

              {/* Session Finalization Section */}
              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-4">
                <span className="text-xs text-[var(--text-secondary)]">
                  {isLastSet
                    ? 'All sets accounted for. Review effort above and save your workout.'
                    : 'Log all sets or save early if fatigue or joint discomfort dictates.'}
                </span>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmitSession}
                  className="w-full sm:w-auto min-h-[44px] py-2.5 px-6 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2 shadow-[var(--shadow-sm)] transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>Finish &amp; Commit Workout</span>
                </button>
              </div>
            </div>
          )}
        </div>
        </InSessionLayout>
        </ErrorBoundary>
      )}

      {/* ========================================================= */}
      {/* VIEW 3: BODYWEIGHT PRS & MUSCLE VOLUME STATS */}
      {/* ========================================================= */}
      {viewMode === 'stats' && (
        <ErrorBoundary variant="section" name="PRs & Volume">
          <div className="space-y-6">
          {/* Summary Metric Counters (3-up compact on phone) */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 text-sm">
            <div className="p-2.5 sm:p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] block leading-snug">
                Workouts Completed
              </span>
              <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {analytics?.totalSessionsCompleted || 0}
              </span>
              <span className="text-[11px] sm:text-xs text-[var(--accent-text)] font-medium">Zero equipment</span>
            </div>

            <div className="p-2.5 sm:p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] block leading-snug">
                Total reps logged
              </span>
              <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1 block">
                {analytics?.totalRepsAllTime || 0}
              </span>
              <span className="text-[11px] sm:text-xs text-[var(--success-text)] font-semibold">Bodyweight work</span>
            </div>

            <div className="p-2.5 sm:p-4 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] block leading-snug">
                Training streak
              </span>
              <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--warning-text)] mt-1 flex items-center gap-1">
                <Flame className="w-4 h-4 sm:w-5 sm:h-5 fill-current shrink-0" />
                <span>{analytics?.streak || 0}d</span>
              </span>
              <span className="text-[11px] sm:text-xs text-[var(--text-muted)]">Consistent</span>
            </div>
          </div>

          {/* TG9: Per-Exercise Strength Trajectory & Progression Recommendations */}
          <div
            data-testid="strength-progression-trajectory-panel"
            className="p-5 sm:p-6 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-bold font-display text-base text-[var(--text-primary)] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[var(--accent-text)]" />
                <span>Strength progression trajectory</span>
              </h3>
              <span
                data-testid="overall-trajectory-badge"
                className={`px-2.5 py-0.5 rounded-[var(--r-sm)] font-mono text-xs font-semibold self-start sm:self-auto ${
                  analytics?.progressionTrajectory?.overallStatus === 'GAIN'
                    ? 'bg-[var(--success-tint)] text-[var(--success-text)]'
                    : analytics?.progressionTrajectory?.overallStatus === 'LOSS'
                    ? 'bg-[var(--danger-tint)] text-[var(--danger-text)]'
                    : analytics?.progressionTrajectory?.overallStatus === 'PLATEAU'
                    ? 'bg-[var(--warning-tint)] text-[var(--warning-text)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {analytics?.progressionTrajectory?.overallStatus || 'BASELINE'}
              </span>
            </div>

            <p className="text-sm text-[var(--text-secondary)]">
              {analytics?.progressionTrajectory?.summaryText ||
                'Log repeated sessions across core exercises to see your multi-week strength trend.'}
            </p>

            {analytics?.progressionTrajectory?.exercises?.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar" role="group" aria-label="Filter trajectory by status">
                {['ALL', 'GAIN', 'PLATEAU', 'LOSS', 'BASELINE'].map((statusKey) => (
                  <button
                    key={statusKey}
                    type="button"
                    data-testid={`trajectory-filter-${statusKey}`}
                    onClick={() => setTrajectoryFilter(statusKey)}
                    className={`min-h-[44px] px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 transition-colors ${
                      trajectoryFilter === statusKey
                        ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {statusKey === 'ALL' ? 'All' : statusKey}
                  </button>
                ))}
              </div>
            )}

            {analytics?.progressionTrajectory?.exercises?.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {analytics.progressionTrajectory.exercises
                  .filter((ex) => trajectoryFilter === 'ALL' || ex.status === trajectoryFilter)
                  .map((ex) => {
                    const StatusIcon =
                      ex.status === 'GAIN'
                        ? TrendingUp
                        : ex.status === 'LOSS'
                        ? TrendingDown
                        : ex.status === 'PLATEAU'
                        ? Minus
                        : ShieldCheck;
                    return (
                  <div
                    key={ex.exerciseKey}
                    className="p-3.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5 text-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)] break-words leading-snug min-w-0">
                        {ex.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--r-sm)] font-mono text-xs font-semibold shrink-0 ${
                          ex.status === 'GAIN'
                            ? 'bg-[var(--success-tint)] text-[var(--success-text)]'
                            : ex.status === 'LOSS'
                            ? 'bg-[var(--danger-tint)] text-[var(--danger-text)]'
                            : ex.status === 'PLATEAU'
                            ? 'bg-[var(--warning-tint)] text-[var(--warning-text)]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <StatusIcon className="w-3 h-3 shrink-0" />
                        <span>{ex.status} {ex.pctDelta !== 0 ? `(${ex.pctDelta > 0 ? '+' : ''}${ex.pctDelta}%)` : ''}</span>
                      </span>
                    </div>
                    <div className="text-xs font-mono text-[var(--text-muted)]">
                      {ex.sessionsCount} session{ex.sessionsCount === 1 ? '' : 's'} · Latest work: {ex.latestScore}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {ex.recommendation}
                    </p>
                  </div>
                    );
                  })}
              </div>
            ) : null}
          </div>

          {/* Personal Records (PRs) */}
          <div className="p-5 sm:p-6 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold font-display text-base text-[var(--text-primary)] flex items-center gap-2">
                <Award className="w-4 h-4 text-[var(--accent-text)]" />
                <span>Personal records</span>
              </h3>
              <span className="text-xs text-[var(--text-muted)]">Best marks</span>
            </div>

            {!analytics?.personalRecords?.length ? (
              <p className="text-sm text-[var(--text-secondary)] py-3">
                No personal records yet. Complete a session to set your starting marks.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {analytics?.personalRecords?.map((pr) => (
                  <div
                    key={pr._id}
                    className="p-3.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold text-[var(--text-primary)] block">
                        {pr.exerciseName}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] capitalize">
                        {pr.muscleGroup}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-bold text-lg text-[var(--accent-text)] block font-mono tabular-nums">
                        {pr.value} {pr.metricType === 'reps' ? 'reps' : 'sec'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 30-Day Calisthenic Volume Distribution */}
          <div className="p-5 sm:p-6 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold font-display text-base text-[var(--text-primary)] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--accent-text)]" />
                <span>30-Day Muscle Volume Distribution</span>
              </h3>
              <span className="text-xs text-[var(--text-muted)]">Total work</span>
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
                    className="p-3.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)] text-xs uppercase">
                        {mg.label.split(' ')[0]}
                      </span>
                      <span className="text-xs font-mono font-semibold text-[var(--accent-text)] tabular-nums">
                        {vol.totalReps} reps {vol.totalHoldSec > 0 ? `+ ${vol.totalHoldSec}s` : ''}
                      </span>
                    </div>

                    <div className="w-full bg-[var(--bg-surface)] h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-[var(--accent)] h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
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
            <div className="p-5 sm:p-6 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold font-display text-base text-[var(--text-primary)] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--accent-text)]" />
                  <span>Recent Calisthenic Sessions</span>
                </h3>
                <span className="text-xs text-[var(--text-muted)]">Session history</span>
              </div>

              <div className="space-y-2.5">
                {analytics.recentSessions.map((session) => (
                  <div
                    key={session._id}
                    className="p-3.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {session.programName}
                        </span>
                        <span className="text-xs capitalize font-semibold px-2.5 py-0.5 rounded-[var(--r-sm)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                          {session.muscleGroup}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--text-secondary)] block mt-1">
                        {session.date} · {session.durationMin} min · RPE {session.overallRPE}/10
                        {session.notes ? ` · "${session.notes}"` : ''}
                      </span>
                      {session.exercises?.some((ex) => ex.sets?.some((s) => s.completed)) && (
                        <div className="flex flex-wrap gap-1.5 mt-2" data-testid={`session-sets-summary-${session._id}`}>
                          {session.exercises.map((ex) =>
                            (ex.sets || [])
                              .filter((s) => s.completed)
                              .map((s, sIdx) => (
                                <span
                                  key={`${ex.exerciseKey}-${sIdx}`}
                                  className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-secondary)]"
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

                    <span className="text-[var(--success-text)] font-semibold text-xs flex items-center gap-1 self-start sm:self-auto shrink-0">
                      <Check className="w-4 h-4" /> Completed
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
      {/* VIEW 4: EXERCISE CATALOGUE & ROUTE-BASED DETAIL (Protected Structure Preserved, O3 Responsive Fix) */}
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
            <div className="flex items-center justify-center p-16 text-[var(--text-secondary)] text-sm">
              <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mr-3" />
              <span>Loading exercise guide…</span>
            </div>
          ) : (
            <div className="p-8 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Exercise &ldquo;{exerciseKey}&rdquo; was not found in the catalogue.
              </p>
              <button
                type="button"
                data-testid="back-to-catalogue-btn"
                onClick={handleCloseExerciseDetail}
                className="min-h-[44px] px-4 py-2 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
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
              <div className="space-y-5">
                {/* Header & O3 Full-Width Search + Uniform 3-Column Select Grid */}
                <div className="p-4 sm:p-5 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-xl font-bold font-display text-[var(--text-primary)]">
                      Exercise Movement Catalogue
                    </h2>
                    <span className="text-xs font-mono text-[var(--text-muted)]">
                      {totalCount} exercises
                    </span>
                  </div>

                  <div className="space-y-3">
                    {/* Full-width 16px search input (no truncated placeholder on 390px) */}
                    <div className="relative w-full">
                      <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                      <input
                        type="text"
                        data-testid="catalogue-search-input"
                        placeholder={`Search all ${totalCount} exercises…`}
                        value={catalogueSearch}
                        onChange={(e) => {
                          setCatalogueSearch(e.target.value);
                          setCataloguePage(1);
                        }}
                        className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
                      />
                    </div>

                    {/* Uniform 3-column controls grid */}
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5">
                      <select
                        aria-label="Sort exercises"
                        data-testid="catalogue-sort-select"
                        value={catalogueSort}
                        onChange={(e) => {
                          setCatalogueSort(e.target.value);
                          setCataloguePage(1);
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
                      >
                        <option value="progression">Sort: Step</option>
                        <option value="name">Sort: A–Z</option>
                        <option value="tier">Sort: Tier</option>
                      </select>

                      <select
                        aria-label="Group exercises"
                        data-testid="catalogue-group-select"
                        value={catalogueGroup}
                        onChange={(e) => {
                          setCatalogueGroup(e.target.value);
                          setCataloguePage(1);
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
                      >
                        <option value="none">Group: Flat</option>
                        <option value="muscle">Group: Muscle</option>
                        <option value="tier">Group: Tier</option>
                      </select>

                      <select
                        aria-label="Items per page"
                        data-testid="catalogue-pagesize-select"
                        value={cataloguePageSize}
                        onChange={(e) => {
                          setCataloguePageSize(Number(e.target.value));
                          setCataloguePage(1);
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
                      >
                        <option value={12}>12 / page</option>
                        <option value={24}>24 / page</option>
                        <option value={0}>Show All</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Muscle Filter Pill Row (Scrollable 44px strip with right scroll fade) */}
                <div className="relative">
                  <div className="flex items-center gap-2 overflow-x-auto rz-tabs-scroller pb-1 pr-6 text-xs">
                    {['all', 'chest', 'triceps', 'shoulders', 'back', 'biceps', 'abs', 'legs', 'glutes', 'conditioning'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        data-testid={`catalogue-filter-${m}`}
                        onClick={() => {
                          setCatalogueMuscle(m);
                          setCataloguePage(1);
                        }}
                        className={`min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] capitalize font-semibold transition-colors shrink-0 border ${
                          catalogueMuscle === m
                            ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)] shadow-[var(--shadow-sm)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 right-0 bottom-1 w-8 bg-gradient-to-l from-[var(--bg-canvas)] to-transparent"
                  />
                </div>

                {/* Exercise Grid */}
                {catalogueLoading ? (
                  <div className="flex items-center justify-center p-16 text-[var(--text-secondary)] text-sm">
                    <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mr-3" />
                    <span>Loading exercises…</span>
                  </div>
                ) : visibleExercises.length === 0 ? (
                  <div className="p-10 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-sm text-[var(--text-secondary)]">
                    No exercises match your current filter or search.
                  </div>
                ) : (
                  <div id="catalogue-grid-container" className="space-y-6">
                    {groupedSections.map((section) => (
                      <div key={section.groupTitle || 'all'} className="space-y-3">
                        {section.groupTitle && (
                          <h3 className="text-sm font-bold font-display capitalize text-[var(--accent-text)] border-b border-[var(--border-subtle)] pb-1.5">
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
                              className="p-4 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col justify-between space-y-3 focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] min-w-0"
                            >
                              <div>
                                {/* Badge Header */}
                                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2.5">
                                  <span className="text-xs capitalize font-semibold px-2.5 py-0.5 rounded-[var(--r-sm)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                                    {ex.primaryMuscle}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                                    {dagAccess && (
                                      <span
                                        id={`catalogue-dag-badge-${ex.key}`}
                                        data-testid={`catalogue-dag-badge-${ex.key}`}
                                        className={`px-2 py-0.5 rounded-[var(--r-sm)] font-semibold border ${
                                          isLockedNode
                                            ? 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                                            : dagAccess.status === 'active'
                                            ? 'bg-[var(--accent-tint)] text-[var(--accent-text)] border-[var(--accent-border)]'
                                            : 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]'
                                        }`}
                                        title={
                                          isLockedNode
                                            ? dagAccess.unlockHint ||
                                              dagAccess.unmetPrerequisites?.map((u) => u.label || `${u.patternId} Lv ${u.level}`).join(', ')
                                            : 'Unlocked in your progression tree'
                                        }
                                      >
                                        {isLockedNode ? 'Locked' : dagAccess.status === 'active' ? 'Active Rung' : 'Unlocked'}
                                      </span>
                                    )}
                                    <span className="capitalize font-medium">{ex.tier}</span>
                                    <span>·</span>
                                    <span className="font-mono">#{ex.progressionOrder}</span>
                                  </div>
                                </div>

                                {/* Bounded Media Box */}
                                <div className="mb-3 grid place-items-center">
                                  <div
                                    data-testid="exercise-media-box"
                                    style={{ contain: 'layout paint' }}
                                    className="w-full max-w-[190px] aspect-square overflow-hidden rounded-[var(--r-lg)]"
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

                                <h3 className="font-bold font-display text-base text-[var(--text-primary)] break-words leading-snug">
                                  {ex.name}
                                </h3>

                                {/* Primary Cue Snippet */}
                                <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                                  {ex.cues?.[0] || regEx?.cues?.[0] || 'Standard calisthenic form checkpoints.'}
                                </p>

                                {/* Muscle Legend & Drawn Props Chips */}
                                {regEx?.muscles && (
                                  <div
                                    data-testid={`card-muscles-${ex.key}`}
                                    className="mt-2.5 flex flex-wrap gap-1.5"
                                  >
                                    {(regEx.muscles.primary || []).map((m) => (
                                      <span
                                        key={`cp-${m}`}
                                        data-muscle-chip={m}
                                        data-muscle-role="primary"
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--danger-tint)] text-[var(--danger-text)] border border-[var(--danger-border)] text-xs font-medium"
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--danger)] shrink-0" />
                                        {getMuscle(m)?.plainAlias || m}
                                      </span>
                                    ))}
                                    {(regEx.muscles.secondary || []).map((m) => (
                                      <span
                                        key={`cs-${m}`}
                                        data-muscle-chip={m}
                                        data-muscle-role="secondary"
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs"
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                                        {getMuscle(m)?.plainAlias || m}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {regEx?.props?.length > 0 && (
                                  <div
                                    data-testid={`card-props-${ex.key}`}
                                    className="mt-1.5 flex flex-wrap gap-1.5"
                                  >
                                    {regEx.props.map((p) => (
                                      <span
                                        key={`cpr-${p.type}`}
                                        data-prop-chip={p.type}
                                        className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
                                      >
                                        {p.label}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {/* "What to avoid" mini preview */}
                                {ex.commonMistakes?.[0] && (
                                  <div className="mt-2.5 p-2.5 rounded-[var(--r-md)] bg-[var(--danger-tint)] border border-[var(--danger-border)] text-xs text-[var(--danger-text)] flex items-start gap-1.5">
                                    <span className="font-semibold shrink-0">Avoid:</span>
                                    <span className="line-clamp-1">{ex.commonMistakes[0]}</span>
                                  </div>
                                )}
                              </div>

                              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                                <button
                                  type="button"
                                  data-testid={`inspect-3d-${ex.key}`}
                                  onClick={() => openExerciseDetail(ex, 'catalogue')}
                                  className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent-border)] text-[var(--text-primary)] font-semibold text-xs flex items-center gap-1.5 transition-colors"
                                  title="Inspect Form & Muscle Biomechanics"
                                >
                                  <Zap size={14} className="text-[var(--accent-text)]" />
                                  <span>Form Detail</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleLaunchSession(ex.primaryMuscle, ex.key)}
                                  className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] text-[var(--accent-text)] hover:bg-[var(--accent-tint)] font-semibold text-xs flex items-center gap-1 transition-colors"
                                >
                                  <span>Train</span>
                                  <ArrowRight size={14} />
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
                        className="flex items-center justify-between gap-2 pt-2 text-xs font-mono"
                      >
                        <button
                          type="button"
                          data-testid="catalogue-page-prev"
                          disabled={safePage <= 1}
                          onClick={() => setCataloguePage((p) => Math.max(1, p - 1))}
                          className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-40 font-semibold"
                        >
                          Prev
                        </button>
                        <span className="text-[var(--text-secondary)]">
                          Page {safePage} of {totalPages} ({sortedList.length})
                        </span>
                        <button
                          type="button"
                          data-testid="catalogue-page-next"
                          disabled={safePage >= totalPages}
                          onClick={() => setCataloguePage((p) => Math.min(totalPages, p + 1))}
                          className="min-h-[44px] px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-40 font-semibold"
                        >
                          Next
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
          <React.Suspense
            fallback={
              <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
                Loading Cardio GPS Studio...
              </div>
            }
          >
            <CardioShell />
          </React.Suspense>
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
