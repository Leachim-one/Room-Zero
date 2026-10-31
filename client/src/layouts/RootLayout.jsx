import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ThemeToggle } from '../components/ThemeToggle';
import { LogOut, Terminal, Activity, ShieldCheck, Compass, Settings } from 'lucide-react';

export const RootLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItemClass = ({ isActive }) =>
    `px-3 py-1.5 rounded-md text-xs font-medium uppercase tracking-wider transition-colors ${
      isActive
        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-semibold'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/50'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#070a12] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#090d16]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          {/* Logo & Brand */}
          <div className="flex items-center gap-6">
            <NavLink to="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg bg-slate-950 dark:bg-slate-100 text-white dark:text-slate-950 flex items-center justify-center font-mono font-bold text-sm tracking-tighter transition-transform group-hover:scale-105">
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

            {/* Navigation links */}
            <nav className="hidden md:flex items-center gap-1.5 pl-4 border-l border-slate-200 dark:border-slate-800">
              <NavLink to="/" className={navItemClass}>
                Dashboard
              </NavLink>
              <NavLink to="/cs" className={navItemClass}>
                CS Track
              </NavLink>
              <NavLink to="/drills" className={navItemClass}>
                Drills
              </NavLink>
              <NavLink to="/writing" className={navItemClass}>
                Writing
              </NavLink>
              <NavLink to="/stats" className={navItemClass}>
                Stats
              </NavLink>
            </nav>
          </div>

          {/* User Controls & Theme */}
          <div className="flex items-center gap-3">
            {user && (
              <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60 font-mono text-xs text-slate-700 dark:text-slate-300">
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
                  `p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors ${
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
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                title="Log out of Room Zero"
                aria-label="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Outlet */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/60 py-6 text-center text-xs text-slate-500 dark:text-slate-500 font-mono">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>ROOM ZERO // SPRINT 1 FOUNDATION</span>
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
            SYSTEM OPERATIONAL
          </span>
        </div>
      </footer>
    </div>
  );
};
