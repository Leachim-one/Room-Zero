import React, { useMemo } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { getVisibleNavItems } from '../config/featureRegistry';
import { AppHeader } from '../components/AppHeader';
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
};

export const RootLayout = () => {
  const { user } = useAuth();
  const { effectiveDisabledFeatureIds, isFeatureEnabled } = useFeatureToggles();
  const location = useLocation();
  const isChess = location.pathname.startsWith('/chess');
  const [isGameActive, setIsGameActive] = React.useState(false);
  const [csUnreadCount, setCsUnreadCount] = React.useState(() => getStoredCsUnreadNudges());

  const visibleNavItems = useMemo(
    () => getVisibleNavItems(effectiveDisabledFeatureIds),
    [effectiveDisabledFeatureIds]
  );

  React.useEffect(() => {
    const onBadgeUpdate = (e) => {
      setCsUnreadCount(Math.max(0, Number(e?.detail?.count ?? getStoredCsUnreadNudges()) || 0));
    };
    window.addEventListener(CS_UNREAD_NUDGES_EVENT, onBadgeUpdate);
    return () => window.removeEventListener(CS_UNREAD_NUDGES_EVENT, onBadgeUpdate);
  }, []);

  React.useEffect(() => {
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
  React.useEffect(() => {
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
    `flex flex-col items-center justify-center flex-1 min-w-0 py-1 text-[9px] font-mono uppercase tracking-tight transition-all select-none ${
      isActive
        ? 'text-sky-600 dark:text-sky-400 font-bold'
        : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
    }`;

  return (
    <div
      className={
        isGameActive
          ? 'h-[100dvh] max-h-[100dvh] flex flex-col bg-slate-50 dark:bg-[#070a12] text-slate-900 dark:text-slate-100 transition-colors overflow-hidden'
          : 'min-h-screen flex flex-col bg-slate-50 dark:bg-[#070a12] text-slate-900 dark:text-slate-100 transition-colors'
      }
    >
      {/* Unified Top Navbar (HEADER-UNIFY Single Source of Truth) */}
      <AppHeader isGameActive={isGameActive} />

      {/* Main Outlet with padding-bottom on mobile to avoid bottom nav collision */}
      <main
        className={
          isGameActive
            ? 'flex-1 w-full mx-auto p-0 min-h-0 flex flex-col overflow-hidden pb-14 md:pb-0'
            : isChess
            ? 'flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 pt-1 sm:pt-2 pb-24 md:pb-12'
            : 'flex-1 max-w-6xl w-full mx-auto px-4 py-8 pb-24 md:pb-8'
        }
      >
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation Bar (Visible only on < md screens, derived from registry) */}
      <div
        data-testid="mobile-bottom-nav"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/90 dark:bg-[#090d16]/90 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800/80 px-1 flex items-center justify-around shadow-lg h-14 shrink-0"
      >
        {visibleNavItems.map((item) => {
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
              {showCsBadge ? (
                <div className="relative flex flex-col items-center">
                  <IconComp className="w-4 h-4 mb-0.5" />
                  <span
                    data-testid="mobile-cs-badge"
                    className="absolute -top-1 -right-2.5 inline-flex items-center justify-center min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-600 text-white text-[9px] font-bold tabular-nums leading-none"
                  >
                    {csUnreadCount > 9 ? '9+' : csUnreadCount}
                  </span>
                  <span>{item.mobileLabel}</span>
                </div>
              ) : (
                <>
                  <IconComp className="w-4 h-4 mb-0.5" />
                  <span>{item.mobileLabel}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>

      {/* Desktop Footer */}
      {!isChess && (
        <footer className="hidden md:block border-t border-slate-200 dark:border-slate-800/60 py-6 text-center text-xs text-slate-500 dark:text-slate-500 font-mono">
          <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>ROOM ZERO // WHITE ROOM ADAPTIVE CRUCIBLE</span>
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
              SYSTEM OPERATIONAL
            </span>
          </div>
        </footer>
      )}
    </div>
  );
};

export default RootLayout;
