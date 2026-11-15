import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ThemeToggle } from './ThemeToggle';
import { LogOut, Settings } from 'lucide-react';

/**
 * AppHeader.jsx
 * Unified Top Navigation Bar for Room Zero
 * Single source of truth calibrated from the Chess Lab reference layout.
 */
export function AppHeader({ isGameActive = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const desktopNavClass = ({ isActive }) =>
    `px-2 xl:px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium uppercase tracking-wider transition-all focus-visible:ring-2 focus-visible:ring-sky-500 whitespace-nowrap shrink-0 ${
      isActive
        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold shadow-sm'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
    }`;

  return (
    <header
      data-testid="app-header"
      className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#090d16]/85 backdrop-blur-md shrink-0 w-full"
    >
      <div
        data-testid="header-inner"
        className={`${
          isGameActive
            ? 'px-3 sm:px-4 h-11 sm:h-12 md:h-12'
            : 'px-4 sm:px-6 h-14 sm:h-16'
        } flex items-center justify-between w-full`}
      >
        {/* Left Side: Logo & Main Nav Tabs */}
        <div className="flex items-center gap-2.5 sm:gap-3 xl:gap-5 min-w-0">
          {/* Logo & Brand Block: Never wraps, never clips */}
          <NavLink
            to="/"
            data-testid="header-logo"
            className="flex items-center gap-2.5 group focus-visible:ring-2 focus-visible:ring-sky-500 rounded-lg p-1 shrink-0 select-none"
            title="Room Zero Dashboard"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-950 dark:bg-slate-100 text-white dark:text-slate-950 flex items-center justify-center font-mono font-bold text-sm tracking-tighter transition-transform group-hover:scale-105 shadow-sm shrink-0">
              R0
            </div>
            <div className="flex flex-col shrink-0 leading-tight">
              <span className="font-mono text-sm font-bold tracking-widest uppercase whitespace-nowrap">
                Room Zero
              </span>
              <span className="text-[10px] font-mono tracking-tighter text-slate-500 uppercase whitespace-nowrap">
                Adaptive Crucible
              </span>
            </div>
          </NavLink>

          {/* Desktop Navigation Links (compact on < xl, full on >= xl) */}
          <nav
            data-testid="header-nav"
            className="hidden md:flex items-center gap-1 xl:gap-1.5 pl-3 xl:pl-4 border-l border-slate-200 dark:border-slate-800 shrink-0"
          >
            <NavLink to="/" end className={desktopNavClass} data-testid="nav-dashboard">
              <span className="hidden xl:inline">Dashboard</span>
              <span className="xl:hidden">Dash</span>
            </NavLink>
            <NavLink to="/cs" className={desktopNavClass} data-testid="nav-cs">
              <span className="hidden xl:inline">CS Track</span>
              <span className="xl:hidden">CS</span>
            </NavLink>
            <NavLink to="/drills" className={desktopNavClass} data-testid="nav-drills">
              Drills
            </NavLink>
            <NavLink to="/languages" className={desktopNavClass} data-testid="nav-languages">
              <span className="hidden xl:inline">Languages</span>
              <span className="xl:hidden">Lang</span>
            </NavLink>
            <NavLink to="/bodyweight" className={desktopNavClass} data-testid="nav-bodyweight">
              <span className="hidden xl:inline">Body Forge</span>
              <span className="xl:hidden">Forge</span>
            </NavLink>
            <NavLink to="/chess" className={desktopNavClass} data-testid="nav-chess">
              <span className="hidden xl:inline">Chess Lab</span>
              <span className="xl:hidden">Chess</span>
            </NavLink>
            <NavLink to="/writing" className={desktopNavClass} data-testid="nav-writing">
              Writing
            </NavLink>
            <NavLink to="/calendar" className={desktopNavClass} data-testid="nav-calendar">
              Calendar
            </NavLink>
          </nav>
        </div>

        {/* Right Side: User Controls & Theme */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* User Profile Chip (Online pulse + user name + optional timezone on large displays) */}
          {user && (
            <div
              data-testid="user-chip"
              className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60 font-mono text-xs text-slate-700 dark:text-slate-300 shrink-0 select-none"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="font-semibold whitespace-nowrap max-w-[130px] xl:max-w-[160px] truncate">
                {user.name}
              </span>
              <span className="hidden 2xl:inline text-slate-400">|</span>
              <span className="hidden 2xl:inline text-[11px] text-slate-500 whitespace-nowrap">
                {user.timezone || 'Africa/Lagos'}
              </span>
            </div>
          )}

          {/* Theme Switcher Toggle */}
          <div data-testid="theme-toggle" className="shrink-0">
            <ThemeToggle />
          </div>

          {/* Settings Nav Button */}
          {user && (
            <NavLink
              to="/settings"
              data-testid="btn-settings"
              className={({ isActive }) =>
                `p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors focus-visible:ring-2 focus-visible:ring-sky-500 shrink-0 ${
                  isActive ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : ''
                }`
              }
              title="Room Zero Settings & Diagnostics"
              aria-label="Settings"
            >
              <Settings className="w-4 h-4" />
            </NavLink>
          )}

          {/* Logout Button */}
          {user && (
            <button
              type="button"
              data-testid="btn-logout"
              onClick={handleLogout}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors focus-visible:ring-2 focus-visible:ring-rose-500 shrink-0"
              title="Log out of Room Zero"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export default AppHeader;
