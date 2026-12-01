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
    <div
      data-testid="dashboard-current-book-card"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="p-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
          <BookOpen className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--accent)]">
            Reading {streakDays > 0 ? `• ${streakDays}d streak` : ''}
          </p>
          {currentBook ? (
            <>
              <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                {currentBook.title}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                {currentBook.progressPct || 0}% complete • {currentBook.format.toUpperCase()}
              </p>
            </>
          ) : (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Add an EPUB, PDF, or TXT book to start chapter quizzes and today&apos;s exercises.
            </p>
          )}
        </div>
      </div>
      <Link
        to="/reading"
        className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
      >
        <span>{currentBook ? 'Continue Reading' : 'Open Reading'}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}
