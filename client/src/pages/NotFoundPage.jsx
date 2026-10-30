import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export const NotFoundPage = () => {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-4 font-mono">
      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center mb-4">
        <Compass className="w-6 h-6 animate-pulse" />
      </div>
      <h1 className="text-4xl font-bold tracking-tight mb-2">404</h1>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
        Sector does not exist within Room Zero coordinates.
      </p>
      <Link
        to="/"
        className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity"
      >
        Return to Quarters
      </Link>
    </div>
  );
};
