import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  LogOut,
  Settings,
  Activity,
  Layers,
  Zap,
  BookOpen,
  BarChart3,
  Languages,
  Dumbbell,
  Crown,
} from 'lucide-react';

export const RootLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const desktopNavClass = ({ isActive }) =>
    `px-3 py-1.5 rounded-lg text-xs font-mono font-medium uppercase tracking-wider transition-all focus-visible:ring-2 focus-visible:ring-sky-500 ${
      isActive
        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-bold shadow-sm'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
    }`;

  const mobileNavClass = ({ isActive }) =>
    `flex flex-col items-center justify-center flex-1 py-2 text-[10px] font-mono uppercase tracking-tight transition-all select-none ${
      isActive
        ? 'text-sky-600 dark:text-sky-400 font-bold'
        : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#070a12] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#090d16]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          {/* Logo & Brand */}
          <div className="flex items-center gap-6">
            <NavLink
              to="/"
              className="flex items-center gap-2.5 group focus-visible:ring-2 focus-visible:ring-sky-500 rounded-lg p-1"
            >
              <div className="w-8 h-8 rounded-lg bg-slate-950 dark:bg-slate-100 text-white dark:text-slate-950 flex items-center justify-center font-mono font-bold text-sm tracking-tighter transition-transform group-hover:scale-105 shadow-sm">
                R0
              </div>
              <div className="flex flex-col">
                <span className="font-mono text-sm font-bold tracking-widest uppercase">
                  Room Zero
                </span>
                <span className="text-[10px] font-mono tracking-tighter text-slate-500 uppercase">
                  Adaptive Crucible
                </span>
              </div>
            </NavLink>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1.5 pl-4 border-l border-slate-200 dark:border-slate-800">
              <NavLink to="/" className={desktopNavClass}>
                Dashboard
              </NavLink>
              <NavLink to="/cs" className={desktopNavClass}>
                CS Track
              </NavLink>
              <NavLink to="/drills" className={desktopNavClass}>
                Drills
              </NavLink>
              <NavLink to="/languages" className={desktopNavClass}>
                Languages
              </NavLink>
              <NavLink to="/bodyweight" className={desktopNavClass}>
                Body Forge
              </NavLink>
              <NavLink to="/chess" className={desktopNavClass}>
                Chess Lab
              </NavLink>
              <NavLink to="/writing" className={desktopNavClass}>
                Writing
              </NavLink>
              <NavLink to="/stats" className={desktopNavClass}>
                Stats
              </NavLink>
            </nav>
          </div>

          {/* User Controls & Theme */}
          <div className="flex items-center gap-2.5">
            {user && (
              <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60 font-mono text-xs text-slate-700 dark:text-slate-300">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                <span className="font-semibold">{user.name}</span>
                <span className="text-slate-400">|</span>
                <span className="text-[11px] text-slate-500">{user.timezone || 'Africa/Lagos'}</span>
              </div>
            )}

            <ThemeToggle />

            {user && (
              <NavLink
                to="/settings"
                className={({ isActive }) =>
                  `p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    isActive ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : ''
                  }`
                }
                title="Room Zero Settings & Diagnostics"
                aria-label="Settings"
              >
                <Settings className="w-4 h-4" />
              </NavLink>
            )}

            {user && (
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors focus-visible:ring-2 focus-visible:ring-rose-500"
                title="Log out of Room Zero"
                aria-label="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Outlet with padding-bottom on mobile to avoid bottom nav collision */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 pb-24 md:pb-8">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation Bar (Visible only on < md screens) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/90 dark:bg-[#090d16]/90 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800/80 px-2 flex items-center justify-around shadow-lg">
        <NavLink to="/" end className={mobileNavClass}>
          <Activity className="w-4 h-4 mb-0.5" />
          <span>Dash</span>
        </NavLink>
        <NavLink to="/cs" className={mobileNavClass}>
          <Layers className="w-4 h-4 mb-0.5" />
          <span>CS</span>
        </NavLink>
        <NavLink to="/drills" className={mobileNavClass}>
          <Zap className="w-4 h-4 mb-0.5" />
          <span>Drills</span>
        </NavLink>
        <NavLink to="/languages" className={mobileNavClass}>
          <Languages className="w-4 h-4 mb-0.5" />
          <span>Lang</span>
        </NavLink>
        <NavLink to="/bodyweight" className={mobileNavClass}>
          <Dumbbell className="w-4 h-4 mb-0.5" />
          <span>Forge</span>
        </NavLink>
        <NavLink to="/chess" className={mobileNavClass}>
          <Crown className="w-4 h-4 mb-0.5" />
          <span>Chess</span>
        </NavLink>
        <NavLink to="/stats" className={mobileNavClass}>
          <BarChart3 className="w-4 h-4 mb-0.5" />
          <span>Stats</span>
        </NavLink>
      </div>

      {/* Desktop Footer */}
      <footer className="hidden md:block border-t border-slate-200 dark:border-slate-800/60 py-6 text-center text-xs text-slate-500 dark:text-slate-500 font-mono">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>ROOM ZERO // WHITE ROOM ADAPTIVE CRUCIBLE</span>
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
            SYSTEM OPERATIONAL
          </span>
        </div>
      </footer>
    </div>
  );
};

export default RootLayout;
