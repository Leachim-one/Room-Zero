import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import ReadingShelf from './ReadingShelf';
import {
  getCachedOverview,
  setCachedOverview,
  updateCachedOverviewBooks,
  updateCachedOverviewSettings,
} from './readingCache';

// Code-split heavy Reader (pdfjs-dist + epubjs) and AI Study chunks so Shelf paints fast
const BookReader = lazy(() => import('./BookReader'));
const ChapterStudyView = lazy(() => import('./ChapterStudyView'));

const ReaderRouteSkeleton = () => (
  <div className="max-w-5xl mx-auto space-y-3" data-testid="reader-loading-skeleton">
    <div className="h-14 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
    <div className="h-[540px] rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3 animate-pulse">
      <div className="h-5 w-1/3 rounded bg-[var(--bg-inset)]" />
      <div className="h-3.5 w-full rounded bg-[var(--bg-inset)]" />
      <div className="h-3.5 w-11/12 rounded bg-[var(--bg-inset)]" />
      <div className="h-3.5 w-4/5 rounded bg-[var(--bg-inset)]" />
    </div>
  </div>
);

/**
 * Route-driven orchestrator for Reading:
 * - /reading -> Kindle-style Shelf (never auto-opens or redirects into a book)
 * - /reading/:bookId -> Distraction-free Book Reader
 * - /reading/:bookId/study/:chapterIndex -> 4-stage AI/Private Chapter Study
 */
export default function LibraryPage() {
  const { bookId, chapterIndex } = useParams();
  const toast = useToast();

  const initialOv = getCachedOverview();
  const [books, setBooks] = useState(() => initialOv?.books || []);
  const [overviewLoading, setOverviewLoading] = useState(!initialOv);
  const loadedSettingsRef = useRef(Boolean(initialOv?.settings));

  const [settings, setSettings] = useState(
    () =>
      initialOv?.settings || {
        allowAiReadBookText: false,
        sendTelegramMoral: false,
        fontSizePx: 17,
        lineHeight: 1.7,
        readerTheme: 'paper',
        streakDays: 0,
        totalMinutesRead: 0,
      }
  );

  const setBooksSynced = useCallback((updater) => {
    setBooks((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      updateCachedOverviewBooks(() => next);
      return next;
    });
  }, []);

  const reloadOverview = useCallback(
    async (signal) => {
      try {
        const res = await api.get('/reading/overview', signal ? { signal } : undefined);
        const d = res.data?.data;
        if (d) setCachedOverview(d);
        if (d?.books) setBooks(d.books);
        if (d?.settings) {
          setSettings(d.settings);
          loadedSettingsRef.current = true;
        }
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        if (!getCachedOverview()) {
          toast.error(err.response?.data?.message || 'Failed to load Reading shelf.');
        }
      } finally {
        if (!signal?.aborted) setOverviewLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (bookId && loadedSettingsRef.current) return undefined;
    const controller = new AbortController();
    reloadOverview(controller.signal);
    return () => {
      controller.abort();
    };
  }, [bookId, reloadOverview]);

  const handleUpdateSettings = useCallback(
    async (patch, { localOnly = false } = {}) => {
      if (!patch) return;
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        updateCachedOverviewSettings(patch);
        return next;
      });
      if (localOnly) return;
      try {
        const res = await api.patch('/reading/settings', patch);
        if (res.data?.data) {
          setSettings(res.data.data);
          updateCachedOverviewSettings(res.data.data);
        }
      } catch {
        toast.error('Failed to update reading settings.');
      }
    },
    [toast]
  );

  if (bookId && chapterIndex !== undefined) {
    return (
      <Suspense fallback={<ReaderRouteSkeleton />}>
        <ChapterStudyView bookId={bookId} chapterIndex={chapterIndex} />
      </Suspense>
    );
  }

  if (bookId) {
    return (
      <Suspense fallback={<ReaderRouteSkeleton />}>
        <BookReader
          bookId={bookId}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
        />
      </Suspense>
    );
  }

  return (
    <ReadingShelf
      books={books}
      setBooks={setBooksSynced}
      loading={overviewLoading}
      settings={settings}
      onUpdateSettings={handleUpdateSettings}
      onReloadOverview={() => reloadOverview()}
    />
  );
}
