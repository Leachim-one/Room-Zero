import React from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { AppHeader } from '../components/AppHeader';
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

export const RootLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isChess = location.pathname.startsWith('/chess');
  const [isGameActive, setIsGameActive] = React.useState(false);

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

      {/* Mobile Bottom Navigation Bar (Visible only on < md screens) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/90 dark:bg-[#090d16]/90 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800/80 px-1 flex items-center justify-around shadow-lg h-14 shrink-0">
        <NavLink to="/" end className={mobileNavClass} data-testid="mobile-nav-dashboard">
          <Activity className="w-4 h-4 mb-0.5" />
          <span>Dash</span>
        </NavLink>
        <NavLink to="/cs" className={mobileNavClass} data-testid="mobile-nav-cs">
          <Layers className="w-4 h-4 mb-0.5" />
          <span>CS</span>
        </NavLink>
        <NavLink to="/drills" className={mobileNavClass} data-testid="mobile-nav-drills">
          <Zap className="w-4 h-4 mb-0.5" />
          <span>Drills</span>
        </NavLink>
        <NavLink to="/languages" className={mobileNavClass} data-testid="mobile-nav-languages">
          <Languages className="w-4 h-4 mb-0.5" />
          <span>Lang</span>
        </NavLink>
        <NavLink to="/bodyweight" className={mobileNavClass} data-testid="mobile-nav-bodyweight">
          <Dumbbell className="w-4 h-4 mb-0.5" />
          <span>Forge</span>
        </NavLink>
        <NavLink to="/chess" className={mobileNavClass} data-testid="mobile-nav-chess">
          <Crown className="w-4 h-4 mb-0.5" />
          <span>Chess</span>
        </NavLink>
        <NavLink to="/writing" className={mobileNavClass} data-testid="mobile-nav-writing">
          <BookOpen className="w-4 h-4 mb-0.5" />
          <span>Write</span>
        </NavLink>
        <NavLink to="/calendar" className={mobileNavClass} data-testid="mobile-nav-calendar">
          <Calendar className="w-4 h-4 mb-0.5" />
          <span>Cal</span>
        </NavLink>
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
