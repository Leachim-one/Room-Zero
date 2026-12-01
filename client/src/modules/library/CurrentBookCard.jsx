import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ArrowRight } from 'lucide-react';
import api from '../../api/axios';
import { useModuleRegistry } from '../navigation/ModuleRegistryContext';

export default function CurrentBookCard() {
  const { isModuleEnabled } = useModuleRegistry();
  const enabled = isModuleEnabled('library');
  const [currentBook, setCurrentBook] = useState(null);
  const [streakDays, setStreakDays] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    api
      .get('/reading/overview')
      .then((res) => {
        if (!active) return;
        setCurrentBook(res.data?.data?.currentBook || null);
        setStreakDays(res.data?.data?.settings?.streakDays || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <section
      data-testid="dashboard-current-book-card"
      aria-label="Current reading book"
      className="h-full rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-3.5 min-w-0"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
            Reading {streakDays > 0 ? `· ${streakDays}d streak` : ''}
          </h3>
        </div>
        <Link
          to="/reading"
          className="inline-flex items-center gap-1 min-h-[44px] px-2 rounded-[8px] text-xs font-semibold text-[var(--accent-text)] hover:underline shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <span>{currentBook ? 'Continue' : 'Open Shelf'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {currentBook ? (
        <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2">
          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
            {currentBook.title}
          </div>
          {currentBook.author && currentBook.author !== 'Unknown Author' && (
            <div className="text-xs text-[var(--text-muted)] truncate">
              {currentBook.author}
            </div>
          )}
          <div className="w-full h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] rounded-full transition-all"
              style={{ width: `${Math.min(100, currentBook.progressPct || 0)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-mono tabular-nums">
            <span>{currentBook.progressPct || 0}% complete</span>
            <span>{String(currentBook.format || '').toUpperCase()}</span>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Add an EPUB, PDF, or TXT book to unlock chapter quizzes, practical teachings, and today&apos;s exercises.
          </p>
        </div>
      )}

      <Link
        to={currentBook ? `/reading/${currentBook._id}` : '/reading'}
        className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
      >
        <span>{currentBook ? 'Continue Reading' : 'Open Reading'}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </section>
  );
}
