import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export const NotFoundPage = () => {
  return (
    <div className="min-h-[70dvh] flex flex-col items-center justify-center text-center px-4">
      <div className="w-12 h-12 rounded-[var(--r-lg)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center justify-center mb-4">
        <Compass className="w-6 h-6" />
      </div>
      <p className="font-mono text-sm text-[var(--text-muted)] mb-1">404</p>
      <h1 className="text-2xl font-bold font-display text-[var(--text-primary)] tracking-tight mb-2">
        Page not found
      </h1>
      <p className="text-sm text-[var(--text-secondary)] max-w-sm mb-6">
        That page doesn’t exist or may have moved. Head back to Today to continue.
      </p>
      <Link
        to="/"
        className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold transition-colors"
      >
        Back to Today
      </Link>
    </div>
  );
};
