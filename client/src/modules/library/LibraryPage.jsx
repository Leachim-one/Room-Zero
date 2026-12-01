import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import ReadingShelf from './ReadingShelf';
import BookReader from './BookReader';
import ChapterStudyView from './ChapterStudyView';

/**
 * Route-driven orchestrator for Reading:
 * - /reading -> Kindle-style Shelf (never auto-opens or redirects into a book)
 * - /reading/:bookId -> Distraction-free Book Reader
 * - /reading/:bookId/study/:chapterIndex -> 4-stage AI/Private Chapter Study
 */
export default function LibraryPage() {
  const { bookId, chapterIndex } = useParams();
  const toast = useToast();

  const [books, setBooks] = useState([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const loadedSettingsRef = useRef(false);

  const [settings, setSettings] = useState({
    allowAiReadBookText: false,
    sendTelegramMoral: false,
    fontSizePx: 17,
    lineHeight: 1.7,
    readerTheme: 'paper',
    streakDays: 0,
    totalMinutesRead: 0,
  });

  const reloadOverview = useCallback(async (signal) => {
    try {
      const res = await api.get('/reading/overview', signal ? { signal } : undefined);
      const d = res.data?.data;
      if (d?.books) setBooks(d.books);
      if (d?.settings) {
        setSettings(d.settings);
        loadedSettingsRef.current = true;
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      toast.error(err.response?.data?.message || 'Failed to load Reading shelf.');
    } finally {
      if (!signal?.aborted) setOverviewLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    // Only refresh Shelf books when on /reading, or once on initial mount for reader settings
    if (bookId && loadedSettingsRef.current) return undefined;
    const controller = new AbortController();
    reloadOverview(controller.signal);
    return () => {
      controller.abort();
    };
  }, [bookId, reloadOverview]);

  const handleUpdateSettings = async (patch, { localOnly = false } = {}) => {
    if (localOnly) {
      setSettings((prev) => ({ ...prev, ...patch }));
      return;
    }
    setSettings((prev) => ({ ...prev, ...patch }));
    try {
      const res = await api.patch('/reading/settings', patch);
      if (res.data?.data) setSettings(res.data.data);
    } catch {
      toast.error('Failed to update reading settings.');
    }
  };

  if (bookId && chapterIndex !== undefined) {
    return <ChapterStudyView bookId={bookId} chapterIndex={chapterIndex} />;
  }

  if (bookId) {
    return (
      <BookReader
        bookId={bookId}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
      />
    );
  }

  return (
    <ReadingShelf
      books={books}
      setBooks={setBooks}
      loading={overviewLoading}
      settings={settings}
      onUpdateSettings={handleUpdateSettings}
      onReloadOverview={() => reloadOverview()}
    />
  );
}
