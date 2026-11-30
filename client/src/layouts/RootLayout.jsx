import React, { useEffect, useMemo, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useModuleRegistry } from '../modules/navigation/ModuleRegistryContext';
import { AppHeader } from '../components/AppHeader';
import { BottomSheet, ListRow } from '../components/ui';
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

export const RootLayout = () => {
  const { user } = useAuth();
  const { isFeatureEnabled } = useFeatureToggles();
  const { visibleNavItems } = useModuleRegistry();
  const location = useLocation();
  const isChess = location.pathname.startsWith('/chess');
  const [isGameActive, setIsGameActive] = useState(false);
  const [csUnreadCount, setCsUnreadCount] = useState(() => getStoredCsUnreadNudges());
  const [moreOpen, setMoreOpen] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  // Adaptive 5-slot mobile navigation: shows direct tabs when <= 5 modules are enabled,
  // or top 4 primary modules + "More" bottom sheet when > 5 modules are enabled (guarantees >= 44px targets & 12px labels at 320px).
  const { primaryMobileItems, overflowMobileItems } = useMemo(() => {
    if (visibleNavItems.length <= 5) {
      return { primaryMobileItems: visibleNavItems, overflowMobileItems: [] };
    }
    const chosen = [];
    for (const id of MOBILE_PRIMARY_PRIORITY) {
      if (chosen.length >= 4) break;
      const found = visibleNavItems.find((item) => item.id === id);
      if (found) chosen.push(found);
    }
    const chosenIds = new Set(chosen.map((c) => c.id));
    const orderedPrimary = visibleNavItems.filter((item) => chosenIds.has(item.id));
    const overflow = visibleNavItems.filter((item) => !chosenIds.has(item.id));
    return { primaryMobileItems: orderedPrimary, overflowMobileItems: overflow };
  }, [visibleNavItems]);

  const isOverflowRouteActive = useMemo(() => {
    if (location.pathname.startsWith('/settings')) return true;
    return overflowMobileItems.some((item) =>
      item.end ? location.pathname === item.route : location.pathname.startsWith(item.route)
    );
  }, [location.pathname, overflowMobileItems]);

  // Close mobile "More" sheet cleanly on route change
  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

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
    `flex-1 min-w-[44px] min-h-[52px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-[10px] text-xs leading-tight whitespace-nowrap select-none transition-colors ${
      isActive
        ? 'text-[var(--accent-text)] font-semibold'
        : 'text-[var(--text-muted)] font-medium hover:text-[var(--text-primary)]'
    }`;

  return (
    <div
      className={
        isGameActive
          ? 'h-[100dvh] max-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden'
          : 'min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-clip'
      }
    >
      <AppHeader isGameActive={isGameActive} />

      {/* Main Content with bottom-nav & safe-area clearance on mobile */}
      <main
        className={
          isGameActive
            ? 'flex-1 w-full mx-auto p-0 min-h-0 flex flex-col overflow-hidden pb-[calc(var(--bottom-nav-h)+var(--safe-bottom))] md:pb-0'
            : isChess
            ? 'flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 pt-2 pb-[calc(var(--bottom-nav-h)+var(--safe-bottom)+24px)] md:pb-12'
            : 'flex-1 max-w-[1120px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-[calc(var(--bottom-nav-h)+var(--safe-bottom)+32px)] md:pb-12'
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
          {primaryMobileItems.map((item) => {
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

          {overflowMobileItems.length > 0 && (
            <button
              type="button"
              data-testid="mobile-nav-more"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
              className={`flex-1 min-w-[44px] min-h-[52px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-[10px] text-xs leading-tight whitespace-nowrap select-none cursor-pointer transition-colors ${
                isOverflowRouteActive || moreOpen
                  ? 'text-[var(--accent-text)] font-semibold'
                  : 'text-[var(--text-muted)] font-medium hover:text-[var(--text-primary)]'
              }`}
            >
              <MoreHorizontal className="w-5 h-5" strokeWidth={isOverflowRouteActive ? 2.1 : 1.75} />
              <span>More</span>
            </button>
          )}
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
