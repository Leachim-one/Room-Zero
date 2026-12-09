import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useModuleRegistry } from '../modules/navigation/ModuleRegistryContext';
import { resolveMobileNavItems } from '../modules/navigation/moduleRegistry';
import { prefetchRouteChunk } from '../modules/offline/routePrefetch';
import { appLifecycle, backButton, notifications } from '../platform';
import { AppHeader } from '../components/AppHeader';
import { BottomSheet, ListRow } from '../components/ui';
import { useNow } from '../context/NowContext';
import { computeLiveRemainingSec } from '../utils/liveClock';
import { formatMMSS } from '../utils/csTimerAlarm';
import {
  CS_UNREAD_NUDGES_EVENT,
  getStoredCsUnreadNudges,
  syncBrowserAppBadge,
} from '../utils/csAppBadge';
import {
  Activity,
  Layers,
  Zap,
  BookOpen,
  Calendar,
  Languages,
  Dumbbell,
  Crown,
  Settings,
  MoreHorizontal,
  Target,
  Wallet,
  FlaskConical,
  WifiOff,
  RefreshCw,
  Clock,
} from 'lucide-react';

const MOBILE_ICON_MAP = {
  Activity,
  Layers,
  Zap,
  Languages,
  Dumbbell,
  Crown,
  BookOpen,
  Calendar,
  Target,
  Wallet,
  FlaskConical,
};

const MOBILE_PRIMARY_PRIORITY = ['dashboard', 'cs', 'languages', 'bodyweight', 'calendar', 'drills', 'chess'];

const LAST_ROUTE_STORAGE_KEY = 'rz_last_route_v1';

export const RootLayout = () => {
  const { user } = useAuth();
  const toast = useToast();
  const { isFeatureEnabled } = useFeatureToggles();
  const { visibleNavItems } = useModuleRegistry();
  const location = useLocation();
  const navigate = useNavigate();
  const isChess = location.pathname.startsWith('/chess');
  const [isGameActive, setIsGameActive] = useState(false);
  const [csUnreadCount, setCsUnreadCount] = useState(() => getStoredCsUnreadNudges());
  const [moreOpen, setMoreOpen] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [syncState, setSyncState] = useState({ pendingCount: 0, syncing: false });
  const lastBackExitAttemptRef = useRef(0);
  const restoredRouteRef = useRef(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onSyncStatus = (e) => {
      if (e?.detail) {
        setSyncState({
          pendingCount: Number(e.detail.pendingCount || 0),
          syncing: Boolean(e.detail.syncing),
        });
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('rz-sync-status', onSyncStatus);

    const idleCb = window.requestIdleCallback || ((fn) => setTimeout(fn, 1800));
    const idleId = idleCb(() => {
      ['/calendar', '/languages', '/bodyweight', '/cs'].forEach((p) => prefetchRouteChunk(p));
    });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('rz-sync-status', onSyncStatus);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idleId);
      else clearTimeout(idleId);
    };
  }, []);

  // Mobile bottom nav strictly enforces NAVIGATION INVARIANT:
  // Dashboard first, up to 3 middle items, "More" immediately before Calendar (when > 3 middle items), Calendar last.
  const { barSlots, overflowMobileItems } = useMemo(
    () => resolveMobileNavItems(visibleNavItems),
    [visibleNavItems]
  );

  const isOverflowRouteActive = useMemo(() => {
    if (location.pathname.startsWith('/settings')) return true;
    return overflowMobileItems.some((item) =>
      item.end ? location.pathname === item.route : location.pathname.startsWith(item.route)
    );
  }, [location.pathname, overflowMobileItems]);

  // Persist last route & handle deep links + Android hardware back button
  useEffect(() => {
    setMoreOpen(false);
    if (typeof localStorage !== 'undefined' && location.pathname !== '/login' && location.pathname !== '/register') {
      try {
        localStorage.setItem(LAST_ROUTE_STORAGE_KEY, `${location.pathname}${location.search || ''}`);
      } catch {
        // ignore quota errors
      }
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (restoredRouteRef.current) return;
    restoredRouteRef.current = true;
    if (location.pathname === '/' && typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(LAST_ROUTE_STORAGE_KEY);
      if (saved && saved !== '/' && !saved.startsWith('/login') && !saved.startsWith('/register')) {
        // Only restore if launched cold inside native shell or explicit session resume
        if (document.documentElement.classList.contains('is-native')) {
          navigate(saved, { replace: true });
        }
      }
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    const removeBack = backButton.addBackListener(() => {
      if (moreOpen) {
        setMoreOpen(false);
        return;
      }
      const openDialog = document.querySelector('[role="dialog"]');
      if (openDialog) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        return;
      }
      const isChildRoute =
        /^\/(reading|bodyweight)\/.+/.test(location.pathname) ||
        location.pathname === '/settings';
      if (isChildRoute) {
        navigate(-1);
        return;
      }
      if (location.pathname !== '/') {
        navigate('/');
        return;
      }
      const now = Date.now();
      if (now - lastBackExitAttemptRef.current < 2000) {
        void backButton.exitApp();
      } else {
        lastBackExitAttemptRef.current = now;
        toast?.info?.('Press back again to exit Room Zero.');
      }
    });

    const removeUrlOpen = appLifecycle.addUrlOpenListener((ev) => {
      try {
        const parsed = new URL(ev?.url || '');
        if (parsed.pathname && parsed.pathname !== '/') {
          navigate(`${parsed.pathname}${parsed.search || ''}`);
        }
      } catch {
        // ignore malformed external URL
      }
    });

    const removeNotifAction = notifications.addActionListener((ev) => {
      const deepLinkPath = ev?.notification?.extra?.deepLinkPath || ev?.notification?.data?.deepLinkPath;
      if (typeof deepLinkPath === 'string' && deepLinkPath.startsWith('/')) {
        navigate(deepLinkPath);
      }
    });

    return () => {
      removeBack();
      removeUrlOpen();
      removeNotifAction();
    };
  }, [location.pathname, moreOpen, navigate, toast]);

  // Hide mobile fixed bottom bar gracefully when virtual keyboard shrinks visualViewport
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return undefined;
    const vv = window.visualViewport;
    const handleViewport = () => {
      const mobile = window.innerWidth < 768;
      const kbOpen = mobile && vv.height < window.innerHeight * 0.78;
      setIsKeyboardOpen(kbOpen);
      const offset = kbOpen ? Math.max(0, window.innerHeight - vv.height) : 0;
      document.documentElement.style.setProperty('--kb-offset', `${Math.round(offset)}px`);
    };
    vv.addEventListener('resize', handleViewport);
    window.addEventListener('resize', handleViewport);
    return () => {
      vv.removeEventListener('resize', handleViewport);
      window.removeEventListener('resize', handleViewport);
      document.documentElement.style.setProperty('--kb-offset', '0px');
    };
  }, []);

  useEffect(() => {
    const onBadgeUpdate = (e) => {
      setCsUnreadCount(Math.max(0, Number(e?.detail?.count ?? getStoredCsUnreadNudges()) || 0));
    };
    window.addEventListener(CS_UNREAD_NUDGES_EVENT, onBadgeUpdate);
    return () => window.removeEventListener(CS_UNREAD_NUDGES_EVENT, onBadgeUpdate);
  }, []);

  useEffect(() => {
    if (!user?._id) return undefined;
    let active = true;
    api
      .get('/cs-mentor/nudges')
      .then((res) => {
        if (!active) return;
        const count = res?.data?.data?.unreadNudgeCount;
        if (typeof count === 'number') {
          syncBrowserAppBadge(count);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?._id]);

  // Synchronize layout with active running chess game state
  useEffect(() => {
    const checkGameActive = () => {
      const active = document.body.classList.contains('chess-game-active');
      setIsGameActive(active);
    };

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.attributeName === 'class') {
          checkGameActive();
        }
      }
    });

    observer.observe(document.body, { attributes: true });
    checkGameActive();

    return () => {
      observer.disconnect();
      document.body.classList.remove('chess-game-active');
      document.documentElement.classList.remove('chess-game-active');
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    };
  }, [location.pathname]);

  const mobileNavClass = ({ isActive }) =>
    `flex-1 min-w-[44px] min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-[10px] text-[11px] leading-tight whitespace-nowrap select-none transition-colors ${
      isActive
        ? 'text-[var(--accent-text)] font-semibold'
        : 'text-[var(--text-muted)] font-medium hover:text-[var(--text-primary)]'
    }`;

  const [globalCsTimer, setGlobalCsTimer] = useState(() => {
    try {
      const raw = localStorage.getItem('rz_cs_active_timer_v1');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const { epochMs: timerNowMs } = useNow(1000);

  useEffect(() => {
    const readTimer = () => {
      try {
        const raw = localStorage.getItem('rz_cs_active_timer_v1');
        setGlobalCsTimer(raw ? JSON.parse(raw) : null);
      } catch {
        setGlobalCsTimer(null);
      }
    };
    const onCustom = (e) => setGlobalCsTimer(e?.detail || null);
    window.addEventListener('rz:cs-timer-sync', onCustom);
    window.addEventListener('storage', readTimer);
    return () => {
      window.removeEventListener('rz:cs-timer-sync', onCustom);
      window.removeEventListener('storage', readTimer);
    };
  }, []);

  const showFloatingTimer =
    Boolean(globalCsTimer) &&
    location.pathname !== '/cs' &&
    !isGameActive;
  const globalTimerRemainSec = useMemo(
    () => (globalCsTimer ? computeLiveRemainingSec(globalCsTimer, timerNowMs) : 0),
    [globalCsTimer, timerNowMs]
  );

  return (
    <div
      className={
        isGameActive
          ? 'h-[100dvh] max-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden'
          : 'min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-clip'
      }
    >
      <AppHeader isGameActive={isGameActive} />

      {showFloatingTimer && (
        <div
          data-testid="global-cs-timer-bar"
          className="sticky top-[var(--header-h,56px)] z-30 flex justify-center px-3 pt-1.5"
        >
          <button
            type="button"
            onClick={() => navigate('/cs')}
            className="inline-flex items-center gap-2 min-h-[36px] px-3.5 py-1 rounded-full border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--text-primary)] shadow-xs text-xs font-medium cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
            <span className="font-mono font-bold tabular-nums">{formatMMSS(globalTimerRemainSec)}</span>
            <span className="truncate max-w-[160px] text-[var(--text-secondary)]">
              {globalCsTimer?.label || 'CS Focus'}
            </span>
          </button>
        </div>
      )}

      {(!isOnline || syncState.syncing || syncState.pendingCount > 0) && (
        <div
          data-testid="network-sync-pill"
          className="sticky top-[var(--header-h,56px)] z-30 flex justify-center px-3 pt-1.5 pointer-events-none"
        >
          <div className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur-xs shadow-xs text-[11px] font-medium text-[var(--text-secondary)]">
            {!isOnline ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" />
                <span>Offline — changes saved locally{syncState.pendingCount > 0 ? ` (${syncState.pendingCount})` : ''}</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)] animate-spin shrink-0" />
                <span>Syncing{syncState.pendingCount > 0 ? ` (${syncState.pendingCount})` : '…'}</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Content with bottom-nav & safe-area clearance on mobile */}
      <main
        className={
          isGameActive
            ? 'flex-1 w-full max-w-full min-w-0 box-border mx-auto p-0 min-h-0 flex flex-col overflow-hidden pb-[calc(var(--bottom-nav-h)+var(--safe-bottom))] md:pb-0'
            : isChess
            ? 'flex-1 max-w-7xl w-full min-w-0 box-border mx-auto px-4 sm:px-6 pt-2 pb-[calc(var(--bottom-nav-h)+var(--safe-bottom)+24px)] md:pb-12'
            : 'flex-1 max-w-[1120px] w-full min-w-0 box-border mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-[calc(var(--bottom-nav-h)+var(--safe-bottom)+32px)] md:pb-12'
        }
      >
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation Bar (< 768px; hidden when virtual keyboard is open) */}
      {!isKeyboardOpen && (
        <nav
          data-testid="mobile-bottom-nav"
          aria-label="Mobile workspace navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] px-1 pt-1 pb-[calc(4px+var(--safe-bottom))] min-h-[var(--bottom-nav-h)] flex items-stretch justify-around shrink-0"
        >
          {barSlots.map((slot) => {
            if (slot.kind === 'more') {
              return (
                <button
                  key="more"
                  type="button"
                  data-testid="mobile-nav-more"
                  aria-expanded={moreOpen}
                  onClick={() => setMoreOpen(true)}
                  className={`flex-1 min-w-[44px] min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-[10px] text-[11px] leading-tight whitespace-nowrap select-none cursor-pointer transition-colors ${
                    isOverflowRouteActive || moreOpen
                      ? 'text-[var(--accent-text)] font-semibold'
                      : 'text-[var(--text-muted)] font-medium hover:text-[var(--text-primary)]'
                  }`}
                >
                  <MoreHorizontal className="w-5 h-5" strokeWidth={isOverflowRouteActive ? 2.1 : 1.75} />
                  <span>More</span>
                </button>
              );
            }
            const item = slot.item;
            const IconComp = MOBILE_ICON_MAP[item.iconName] || Activity;
            const showCsBadge =
              item.badgeKey === 'csUnread' &&
              csUnreadCount > 0 &&
              isFeatureEnabled(item.id);
            return (
              <NavLink
                key={item.id}
                to={item.route}
                end={Boolean(item.end)}
                onTouchStart={() => prefetchRouteChunk(item.route)}
                onFocus={() => prefetchRouteChunk(item.route)}
                className={mobileNavClass}
                data-testid={`mobile-nav-${item.key}`}
              >
                {({ isActive }) => (
                  <>
                    <div className="relative inline-flex items-center justify-center">
                      <IconComp className="w-5 h-5" strokeWidth={isActive ? 2.1 : 1.75} />
                      {showCsBadge && (
                        <span
                          data-testid="mobile-cs-badge"
                          className="absolute -top-1.5 -right-3 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold tabular-nums leading-none"
                        >
                          {csUnreadCount > 9 ? '9+' : csUnreadCount}
                        </span>
                      )}
                    </div>
                    <span>{item.mobileLabel}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      )}

      {/* Overflow Bottom Sheet for remaining enabled modules + Settings */}
      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More sections"
        subtitle="Additional modules and preferences"
      >
        <div className="flex flex-col">
          {overflowMobileItems.map((item) => {
            const IconComp = MOBILE_ICON_MAP[item.iconName] || Activity;
            return (
              <NavLink
                key={item.id}
                to={item.route}
                data-testid={`mobile-nav-${item.key}`}
                onClick={() => setMoreOpen(false)}
                className="no-underline"
              >
                {({ isActive }) => (
                  <ListRow
                    icon={IconComp}
                    title={item.label}
                    subtitle={
                      item.key === 'drills'
                        ? 'Timed cognitive agility sessions'
                        : item.key === 'chess'
                        ? 'Play, puzzles, and lessons'
                        : item.key === 'calendar'
                        ? 'Schedule and training history'
                        : item.key === 'conquest'
                        ? 'Goal tracks & Meta AI Ads pipeline'
                        : item.key === 'library'
                        ? 'Bookshelf, offline reader & quizzes'
                        : item.key === 'scent_lab'
                        ? 'Fragrance catalog & recommender'
                        : item.key === 'treasury'
                        ? 'Private finance & Telegram /finance'
                        : 'Training module'
                    }
                    trailing={
                      isActive ? (
                        <span className="text-xs font-semibold text-[var(--accent-text)]">Active</span>
                      ) : null
                    }
                  />
                )}
              </NavLink>
            );
          })}

          <NavLink
            to="/settings"
            data-testid="mobile-nav-settings"
            onClick={() => setMoreOpen(false)}
            className="no-underline"
          >
            {({ isActive }) => (
              <ListRow
                icon={Settings}
                title="Settings"
                subtitle="Feature toggles, Telegram, and voice"
                divider={false}
                trailing={
                  isActive ? (
                    <span className="text-xs font-semibold text-[var(--accent-text)]">Active</span>
                  ) : null
                }
              />
            )}
          </NavLink>
        </div>
      </BottomSheet>

      {/* Understated Desktop Footer */}
      {!isChess && (
        <footer className="hidden md:block border-t border-[var(--border-subtle)] py-5 text-xs text-[var(--text-muted)]">
          <div className="max-w-[1120px] mx-auto px-6 flex items-center justify-between gap-2">
            <span>Room Zero</span>
            <span>Personal training workspace</span>
          </div>
        </footer>
      )}
    </div>
  );
};

export default RootLayout;
