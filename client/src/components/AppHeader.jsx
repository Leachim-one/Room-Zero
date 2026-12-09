import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useHomeLocation } from '../context/HomeLocationContext';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useModuleRegistry } from '../modules/navigation/ModuleRegistryContext';
import { isNative } from '../platform';
import { BottomSheet, Button } from './ui';
import { ThemeToggle } from './ThemeToggle';
import { LogOut, Settings } from 'lucide-react';
import { prefetchRouteChunk } from '../modules/offline/routePrefetch';
import {
  CS_UNREAD_NUDGES_EVENT,
  getStoredCsUnreadNudges,
} from '../utils/csAppBadge';

/**
 * AppHeader.jsx
 * Warm Studio unified top bar preserving "R0" logo mark, icons, and all test IDs.
 */
export function AppHeader({ isGameActive = false }) {
  const { user, logout, logoutAllDevices } = useAuth();
  const { homeLocation } = useHomeLocation();
  const { isFeatureEnabled } = useFeatureToggles();
  const { visibleNavItems } = useModuleRegistry();
  const navigate = useNavigate();
  const [csUnreadCount, setCsUnreadCount] = useState(() => getStoredCsUnreadNudges());
  const [mobileHidden, setMobileHidden] = useState(false);
  const [logoutSheetOpen, setLogoutSheetOpen] = useState(false);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    const onBadgeUpdate = (e) => {
      setCsUnreadCount(Math.max(0, Number(e?.detail?.count ?? getStoredCsUnreadNudges()) || 0));
    };
    window.addEventListener(CS_UNREAD_NUDGES_EVENT, onBadgeUpdate);
    return () => window.removeEventListener(CS_UNREAD_NUDGES_EVENT, onBadgeUpdate);
  }, []);

  // Slim mobile-only scroll collapse (<768px); desktop stays fixed cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onScroll = () => {
      if (window.innerWidth >= 768) {
        setMobileHidden(false);
        return;
      }
      const y = window.scrollY || 0;
      const prev = lastScrollYRef.current;
      if (y <= 64) {
        setMobileHidden(false);
      } else if (y > prev + 10 && y > 80) {
        setMobileHidden(true);
      } else if (y < prev - 8) {
        setMobileHidden(false);
      }
      lastScrollYRef.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const executeLogout = async (all = false) => {
    setLogoutSheetOpen(false);
    if (all && logoutAllDevices) {
      await logoutAllDevices();
    } else {
      await logout();
    }
    navigate('/login');
  };

  const handleLogoutClick = () => {
    const isPhoneViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isPhoneViewport || isNative()) {
      setLogoutSheetOpen(true);
    } else {
      void executeLogout(false);
    }
  };

  const desktopNavClass = ({ isActive }) =>
    `min-w-[44px] min-h-[44px] inline-flex items-center justify-center px-2 lg:px-2.5 py-2 rounded-[10px] text-[13px] lg:text-[13.5px] font-sans whitespace-nowrap shrink-0 transition-colors ${
      isActive
        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
        : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
    }`;

  return (
    <>
      <header
        data-testid="app-header"
        className={`sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] backdrop-blur-sm shrink-0 w-full pt-[var(--safe-top)] transition-transform duration-200 ${
          mobileHidden ? '-translate-y-full md:translate-y-0' : 'translate-y-0'
        }`}
      >
      <div
        data-testid="header-inner"
        className={`${
          isGameActive ? 'h-12 px-2.5 sm:px-4' : 'h-14 px-3 sm:px-6'
        } max-w-[1360px] mx-auto flex items-center justify-between gap-2 w-full`}
      >
        {/* Left Side: R0 Logo Mark & Derived Main Nav Tabs */}
        <div className="flex items-center gap-2 xl:gap-3 min-w-0 flex-1">
          <NavLink
            to="/"
            data-testid="header-logo"
            className="min-h-[44px] inline-flex items-center gap-2 group rounded-[10px] py-1 pr-1.5 min-w-0 shrink overflow-hidden select-none"
            title="Room Zero Dashboard"
          >
            <div className="w-[34px] h-[34px] rounded-[6px] bg-[var(--text-primary)] text-[var(--bg-canvas)] flex items-center justify-center font-mono font-bold text-sm tracking-tight transition-transform group-hover:scale-[1.03] shrink-0">
              R0
            </div>
            <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] truncate">
              Room Zero
            </span>
          </NavLink>

          {/* Desktop Navigation Links (1 unclipped row across >= 768px) */}
          <nav
            data-testid="header-nav"
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-0.5 lg:gap-1 pl-2.5 lg:pl-4 border-l border-[var(--border-subtle)] min-w-0 overflow-x-auto rz-tabs-scroller"
          >
            {visibleNavItems.map((item) => {
              const showCsBadge =
                item.badgeKey === 'csUnread' &&
                csUnreadCount > 0 &&
                isFeatureEnabled(item.id);
              const showShortOnly = item.label === item.shortLabel;
              return (
                <NavLink
                  key={item.id}
                  to={item.route}
                  end={Boolean(item.end)}
                  onMouseEnter={() => prefetchRouteChunk(item.route)}
                  onTouchStart={() => prefetchRouteChunk(item.route)}
                  onFocus={() => prefetchRouteChunk(item.route)}
                  className={desktopNavClass}
                  data-testid={`nav-${item.key}`}
                >
                  {showShortOnly ? (
                    item.label
                  ) : (
                    <>
                      <span className="hidden xl:inline">{item.label}</span>
                      <span className="xl:hidden">{item.shortLabel}</span>
                    </>
                  )}
                  {showCsBadge && (
                    <span
                      data-testid="app-cs-badge"
                      className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold tabular-nums leading-none"
                    >
                      {csUnreadCount > 9 ? '9+' : csUnreadCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Right Side: User Info, Theme Toggle, Settings, Sign Out */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user && (
            <div
              data-testid="user-chip"
              className="hidden xl:flex items-center gap-2 px-3 py-1.5 min-h-[36px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-secondary)] shrink-0 select-none"
            >
              <span className="font-medium text-[var(--text-primary)] whitespace-nowrap max-w-[130px] 2xl:max-w-[170px] truncate">
                {user.name}
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">
                {homeLocation?.timezone || user.timezone || 'Africa/Lagos'}
              </span>
            </div>
          )}

          <div data-testid="theme-toggle" className="shrink-0">
            <ThemeToggle />
          </div>

          {user && (
            <NavLink
              to="/settings"
              data-testid="btn-settings"
              className={({ isActive }) =>
                `min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] border transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--accent-text)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`
              }
              title="Room Zero Settings"
              aria-label="Settings"
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </NavLink>
          )}

          {user && (
            <button
              type="button"
              data-testid="btn-logout"
              onClick={handleLogoutClick}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--danger-text)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-tint)] transition-colors cursor-pointer shrink-0"
              title="Log out of Room Zero"
              aria-label="Logout"
            >
              <LogOut className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    </header>

    <BottomSheet
      open={logoutSheetOpen}
      onClose={() => setLogoutSheetOpen(false)}
      title="Sign out of Room Zero?"
      subtitle="Choose whether to sign out on this device or revoke all active sessions."
    >
      <div className="flex flex-col gap-2.5" data-testid="mobile-logout-sheet">
        <Button variant="secondary" fullWidth onClick={() => setLogoutSheetOpen(false)}>
          Stay Signed In
        </Button>
        <Button
          variant="secondary"
          fullWidth
          data-testid="confirm-logout-device-btn"
          onClick={() => void executeLogout(false)}
        >
          Sign Out This Device
        </Button>
        <Button
          variant="destructive"
          fullWidth
          data-testid="confirm-logout-all-btn"
          onClick={() => void executeLogout(true)}
        >
          Log Out All Devices
        </Button>
      </div>
    </BottomSheet>
    </>
  );
}

export default AppHeader;
