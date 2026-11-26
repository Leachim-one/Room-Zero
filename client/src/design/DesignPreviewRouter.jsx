import React, { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AppShellPreview } from './components/AppShellPreview';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './tokens.css';
import './designLayout.css';

import { PreviewAuthLogin, PreviewDashboard, PreviewDrills } from './previews/AuthDashboardDrills';
import { PreviewCsTrack } from './previews/CsTrackPreviews';
import { PreviewLanguages } from './previews/LanguagesPreviews';
import { PreviewBodyForge } from './previews/BodyForgePreviews';
import { PreviewCardio } from './previews/CardioPreviews';
import {
  PreviewChess,
  PreviewCalendar,
  PreviewSettings,
  PreviewSystemStates,
} from './previews/ChessCalendarSettingsStates';

export const PREVIEW_CATALOG = [
  { slug: 'auth-login', category: 'Auth', title: 'Sign In', beforeSlug: 'auth-login', fixes: ['O9'] },
  { slug: 'auth-register', category: 'Auth', title: 'Register', beforeSlug: 'auth-register', fixes: ['O9'] },
  { slug: 'dashboard', category: 'Dashboard', title: 'Dashboard & Crucible Pressure Index', beforeSlug: 'dashboard', fixes: ['O9', 'O10'] },

  { slug: 'cs-mentor', category: 'CS Track', title: 'CS Mentor Chat', beforeSlug: 'cs-mentor', fixes: ['O8', 'O9', 'O10'] },
  { slug: 'cs-roadmap', category: 'CS Track', title: 'CS Roadmap', beforeSlug: 'cs-roadmap', fixes: ['O8', 'O9'] },
  { slug: 'cs-build', category: 'CS Track', title: 'CS Build & Portfolio Rubric', beforeSlug: 'cs-build', fixes: ['O8', 'O9'] },
  { slug: 'cs-opportunities', category: 'CS Track', title: 'CS Online Opportunities', beforeSlug: 'cs-opportunities', fixes: ['O8', 'O9'] },
  { slug: 'cs-preferences', category: 'CS Track', title: 'CS Preferences Sheet', beforeSlug: 'cs-preferences', fixes: ['O8', 'O10'] },

  { slug: 'drills', category: 'Drills', title: 'Drills & Timed Maths', beforeSlug: 'drills', fixes: ['O9', 'O10'] },

  { slug: 'languages-igbo', category: 'Languages', title: 'Languages · Igbo Studio', beforeSlug: 'languages-igbo', fixes: ['O7', 'O9'] },
  { slug: 'languages-french-main', category: 'Languages', title: 'Languages · French Spelling & SRS', beforeSlug: 'languages-french-spelling', fixes: ['O7', 'O9'] },
  { slug: 'languages-english-main', category: 'Languages', title: 'Languages · English Spelling & SRS', beforeSlug: 'languages-english', fixes: ['O7', 'O9'] },
  { slug: 'languages-french-dictation-story', category: 'Languages', title: 'French Dictation · Story (Mobile Care)', beforeSlug: 'languages-french-dictation-story', fixes: ['O6', 'O7', 'O9'] },
  { slug: 'languages-french-dictation-sentence', category: 'Languages', title: 'French Dictation · Sentence (Mobile Care)', beforeSlug: 'languages-french-dictation-sentence', fixes: ['O6', 'O7', 'O9'] },
  { slug: 'languages-write', category: 'Languages', title: 'Languages · French Write Mode', beforeSlug: 'languages-write', fixes: ['O6', 'O7', 'O9'] },
  { slug: 'languages-catalogue', category: 'Languages', title: 'Languages · Dictionary Catalogue', beforeSlug: 'languages-catalogue', fixes: ['O7', 'O9'] },
  { slug: 'languages-missed-words', category: 'Languages', title: 'Languages · Missed Words SRS', beforeSlug: 'languages-french-spelling', fixes: ['O7', 'O9'] },

  { slug: 'bodyforge-weekly', category: 'Body Forge', title: 'Body Forge · Weekly Split', beforeSlug: 'bodyforge-weekly', fixes: ['O1', 'O9', 'O10'] },
  { slug: 'bodyforge-workout-setup', category: 'Body Forge', title: 'Workout Chamber · Setup State', beforeSlug: 'bodyforge-workout', fixes: ['O1', 'O9'] },
  { slug: 'bodyforge-workout-active', category: 'Body Forge', title: 'Workout Chamber · Active Set', beforeSlug: 'bodyforge-workout', fixes: ['O1', 'O9'] },
  { slug: 'bodyforge-workout-rest', category: 'Body Forge', title: 'Workout Chamber · Rest Countdown', beforeSlug: 'bodyforge-workout', fixes: ['O1', 'O9'] },
  { slug: 'bodyforge-workout-summary', category: 'Body Forge', title: 'Workout Chamber · Summary', beforeSlug: 'bodyforge-workout', fixes: ['O1', 'O9'] },
  { slug: 'bodyforge-catalogue', category: 'Body Forge', title: 'Body Forge · Catalogue Grid (Protected Structure)', beforeSlug: 'bodyforge-catalogue', fixes: ['O1', 'O3', 'O9'] },
  { slug: 'bodyforge-catalogue-detail', category: 'Body Forge', title: 'Body Forge · Exercise Detail', beforeSlug: 'bodyforge-catalogue-detail', fixes: ['O3', 'O9'] },
  { slug: 'bodyforge-skills-ladders', category: 'Body Forge', title: 'Body Forge · Skill Tree & Pattern Ladders', beforeSlug: 'bodyforge-skills-ladders', fixes: ['O2', 'O9'] },
  { slug: 'bodyforge-skills-tree', category: 'Body Forge', title: 'Body Forge · Skill Progression Map', beforeSlug: 'bodyforge-skills-tree', fixes: ['O2', 'O9'] },
  { slug: 'bodyforge-prs', category: 'Body Forge', title: 'Body Forge · PRs & Volume', beforeSlug: 'bodyforge-prs', fixes: ['O1', 'O9'] },
  { slug: 'bodyforge-profile', category: 'Body Forge', title: 'Body Forge · Profile & Goals', beforeSlug: 'bodyforge-profile', fixes: ['O1', 'O9'] },
  { slug: 'bodyforge-fuel', category: 'Body Forge', title: 'Body Forge · Fuel & Macros', beforeSlug: 'bodyforge-fuel', fixes: ['O1', 'O9'] },
  { slug: 'bodyforge-wellbeing', category: 'Body Forge', title: 'Body Forge · Wellbeing', beforeSlug: 'bodyforge-wellbeing', fixes: ['O1', 'O9'] },
  { slug: 'bodyforge-checkin-modal', category: 'Body Forge', title: 'Body Forge · Daily Check-In Modal', beforeSlug: 'bodyforge-checkin-modal', fixes: ['O9', 'O10'] },

  { slug: 'bodyforge-cardio-idle', category: 'Cardio', title: 'Cardio · Route Planner + Road Awareness Banner', beforeSlug: 'bodyforge-cardio-safety', fixes: ['O4', 'O5', 'O9'] },
  { slug: 'bodyforge-cardio-locking-gps', category: 'Cardio', title: 'Cardio · Locking GPS (±160 m) Overlay Fix', beforeSlug: 'bodyforge-cardio-locking-route', fixes: ['O4', 'O9'] },
  { slug: 'bodyforge-cardio-running', category: 'Cardio', title: 'Cardio · Live Tracking Run', beforeSlug: 'bodyforge-cardio-running', fixes: ['O4', 'O9'] },
  { slug: 'bodyforge-cardio-fullscreen', category: 'Cardio', title: 'Cardio · Fullscreen Map HUD', beforeSlug: 'bodyforge-cardio-running', fixes: ['O4', 'O9'] },

  { slug: 'chess-play', category: 'Chess Lab', title: 'Chess Lab · Play (Fit-to-Page + Dark Contrast Fix)', beforeSlug: 'chess-play', fixes: ['O9', 'O10'] },
  { slug: 'chess-puzzles', category: 'Chess Lab', title: 'Chess Lab · Puzzles', beforeSlug: 'chess-puzzles', fixes: ['O9'] },
  { slug: 'chess-learn', category: 'Chess Lab', title: 'Chess Lab · Learn 4-Step Loop (Protected Structure)', beforeSlug: 'chess-learn', fixes: ['O9'] },
  { slug: 'chess-masters', category: 'Chess Lab', title: 'Chess Lab · Masters', beforeSlug: 'chess-masters', fixes: ['O9'] },
  { slug: 'chess-style', category: 'Chess Lab', title: 'Chess Lab · My Style', beforeSlug: 'chess-style', fixes: ['O9'] },
  { slug: 'chess-history', category: 'Chess Lab', title: 'Chess Lab · History', beforeSlug: 'chess-history', fixes: ['O9'] },
  { slug: 'chess-leaks', category: 'Chess Lab', title: 'Chess Lab · Tactical Leaks', beforeSlug: 'chess-leaks', fixes: ['O9'] },
  { slug: 'chess-profile', category: 'Chess Lab', title: 'Chess Lab · Profile', beforeSlug: 'chess-profile', fixes: ['O9'] },

  { slug: 'calendar-month', category: 'Calendar & Settings', title: 'Calendar · Month & Agenda', beforeSlug: 'calendar', fixes: ['O9', 'O10'] },
  { slug: 'calendar-event-editor', category: 'Calendar & Settings', title: 'Calendar · Event Editor Modal', beforeSlug: 'calendar-event-modal', fixes: ['O9'] },
  { slug: 'settings-features', category: 'Calendar & Settings', title: 'Settings · Feature Toggles', beforeSlug: 'settings', fixes: ['O9', 'O10'] },
  { slug: 'settings-telegram', category: 'Calendar & Settings', title: 'Settings · Telegram & Notifications', beforeSlug: 'settings', fixes: ['O9'] },
  { slug: 'settings-voicelab', category: 'Calendar & Settings', title: 'Settings · Human Voice Lab', beforeSlug: 'settings', fixes: ['O9'] },

  { slug: 'states-empty-loading-error', category: 'System Patterns', title: 'States · Empty, Loading & Error', beforeSlug: 'dashboard', fixes: ['O9'] },
  { slug: 'patterns-modal-sheet', category: 'System Patterns', title: 'Patterns · Modal & Bottom Sheet', beforeSlug: 'calendar-event-modal', fixes: ['O9', 'O10'] },
];

export default function DesignPreviewRouter() {
  const { slug = 'dashboard' } = useParams();
  const [searchParams] = useSearchParams();
  const [theme, setTheme] = useState(searchParams.get('theme') === 'light' ? 'light' : 'dark');
  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  if (slug === 'auth-login') return <PreviewAuthLogin theme={theme} onToggleTheme={toggleTheme} mode="login" />;
  if (slug === 'auth-register') return <PreviewAuthLogin theme={theme} onToggleTheme={toggleTheme} mode="register" />;
  if (slug === 'bodyforge-cardio-fullscreen') {
    return (
      <div className="rz-ds-root" data-rz-theme={theme}>
        <PreviewCardio modeState="fullscreen" />
      </div>
    );
  }

  let activeNav = 'dashboard';
  let content = null;
  let chessGameLock = false;
  let stickyBottomBar = false;

  switch (slug) {
    case 'dashboard':
      activeNav = 'dashboard';
      content = <PreviewDashboard />;
      break;
    case 'cs-mentor':
      activeNav = 'cs';
      stickyBottomBar = true;
      content = <PreviewCsTrack view="mentor" />;
      break;
    case 'cs-roadmap':
      activeNav = 'cs';
      content = <PreviewCsTrack view="roadmap" />;
      break;
    case 'cs-build':
      activeNav = 'cs';
      content = <PreviewCsTrack view="build" />;
      break;
    case 'cs-opportunities':
      activeNav = 'cs';
      content = <PreviewCsTrack view="opportunities" />;
      break;
    case 'cs-preferences':
      activeNav = 'cs';
      content = <PreviewCsTrack view="mentor" openPrefs />;
      break;
    case 'drills':
      activeNav = 'drills';
      content = <PreviewDrills />;
      break;
    case 'languages-igbo':
      activeNav = 'languages';
      content = <PreviewLanguages initialLang="ig" />;
      break;
    case 'languages-french-main':
      activeNav = 'languages';
      content = <PreviewLanguages initialLang="fr" initialFrMode="spelling" />;
      break;
    case 'languages-english-main':
      activeNav = 'languages';
      content = <PreviewLanguages initialLang="en" />;
      break;
    case 'languages-french-dictation-story':
      activeNav = 'languages';
      stickyBottomBar = true;
      content = <PreviewLanguages initialLang="fr" initialFrMode="dictation" initialDictSub="story" />;
      break;
    case 'languages-french-dictation-sentence':
      activeNav = 'languages';
      stickyBottomBar = true;
      content = <PreviewLanguages initialLang="fr" initialFrMode="dictation" initialDictSub="sentence" />;
      break;
    case 'languages-write':
      activeNav = 'languages';
      content = <PreviewLanguages initialLang="fr" initialFrMode="write" />;
      break;
    case 'languages-catalogue':
      activeNav = 'languages';
      content = <PreviewLanguages initialLang="fr" initialFrMode="catalogue" />;
      break;
    case 'languages-missed-words':
      activeNav = 'languages';
      content = <PreviewLanguages initialLang="fr" showMissedOnly />;
      break;
    case 'bodyforge-weekly':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="weekly" />;
      break;
    case 'bodyforge-workout-setup':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="workout" workoutState="setup" />;
      break;
    case 'bodyforge-workout-active':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="workout" workoutState="active" />;
      break;
    case 'bodyforge-workout-rest':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="workout" workoutState="rest" />;
      break;
    case 'bodyforge-workout-summary':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="workout" workoutState="summary" />;
      break;
    case 'bodyforge-catalogue':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="catalogue" />;
      break;
    case 'bodyforge-catalogue-detail':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="catalogue-detail" />;
      break;
    case 'bodyforge-skills-ladders':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="skills" skillView="ladders" />;
      break;
    case 'bodyforge-skills-tree':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="skills" skillView="tree" />;
      break;
    case 'bodyforge-prs':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="prs" />;
      break;
    case 'bodyforge-profile':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="profile" />;
      break;
    case 'bodyforge-fuel':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="fuel" />;
      break;
    case 'bodyforge-wellbeing':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="wellbeing" />;
      break;
    case 'bodyforge-checkin-modal':
      activeNav = 'bodyweight';
      content = <PreviewBodyForge tab="wellbeing" openCheckIn />;
      break;
    case 'bodyforge-cardio-idle':
      activeNav = 'bodyweight';
      content = <PreviewCardio modeState="idle" />;
      break;
    case 'bodyforge-cardio-locking-gps':
      activeNav = 'bodyweight';
      content = <PreviewCardio modeState="locking-gps" />;
      break;
    case 'bodyforge-cardio-running':
      activeNav = 'bodyweight';
      content = <PreviewCardio modeState="running" />;
      break;
    case 'chess-play':
      activeNav = 'chess';
      chessGameLock = true;
      content = <PreviewChess view="play" />;
      break;
    case 'chess-puzzles':
    case 'chess-learn':
    case 'chess-masters':
    case 'chess-style':
    case 'chess-history':
    case 'chess-leaks':
    case 'chess-profile':
      activeNav = 'chess';
      content = <PreviewChess view={slug.replace('chess-', '')} />;
      break;
    case 'calendar-month':
      activeNav = 'calendar';
      content = <PreviewCalendar />;
      break;
    case 'calendar-event-editor':
      activeNav = 'calendar';
      content = <PreviewCalendar openEditor />;
      break;
    case 'settings-features':
      activeNav = 'settings';
      content = <PreviewSettings section="features" />;
      break;
    case 'settings-telegram':
      activeNav = 'settings';
      content = <PreviewSettings section="telegram" />;
      break;
    case 'settings-voicelab':
      activeNav = 'settings';
      content = <PreviewSettings section="voicelab" />;
      break;
    case 'patterns-modal-sheet':
      activeNav = 'dashboard';
      content = <PreviewSystemStates pattern="patterns" />;
      break;
    case 'states-empty-loading-error':
    default:
      activeNav = 'dashboard';
      content = <PreviewSystemStates pattern="states" />;
      break;
  }

  return (
    <AppShellPreview
      theme={theme}
      onToggleTheme={toggleTheme}
      activeNav={activeNav}
      chessGameLock={chessGameLock}
      stickyBottomBar={stickyBottomBar}
    >
      {content}
    </AppShellPreview>
  );
}
