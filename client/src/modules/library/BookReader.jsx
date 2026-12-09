import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Highlighter,
  List,
  Maximize2,
  Minimize2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { keepAwake } from '../../platform';
import {
  getCachedBookMeta,
  setCachedBookMeta,
  updateCachedOverviewSettings,
} from './readingCache';
import EpubRenderer from './reader/EpubRenderer';
import PdfRenderer from './reader/PdfRenderer';
import TxtRenderer from './reader/TxtRenderer';
import { usePageTurnController } from './reader/usePageTurnController';

export const READER_THEMES = {
  paper: {
    id: 'paper',
    label: 'Paper',
    surfaceBg: '#fcfaf4',
    chromeBg: '#f3efe5',
    borderColor: '#e4ddd0',
    textColor: '#1f232b',
    mutedColor: '#5c616d',
    linkColor: '#9a3412',
    canvasFilter: 'none',
    swatchBg: '#fcfaf4',
    swatchBorder: '#d6cfc1',
  },
  sepia: {
    id: 'sepia',
    label: 'Sepia',
    surfaceBg: '#f4ecd8',
    chromeBg: '#ebe0c6',
    borderColor: '#d9caa9',
    textColor: '#3b2c1d',
    mutedColor: '#6b5640',
    linkColor: '#8c3b0e',
    canvasFilter: 'sepia(0.32) brightness(0.96) contrast(0.98)',
    swatchBg: '#f4ecd8',
    swatchBorder: '#c9b68e',
  },
  night: {
    id: 'night',
    label: 'Night',
    surfaceBg: '#11141b',
    chromeBg: '#171b24',
    borderColor: '#262c3a',
    textColor: '#e5e7ef',
    mutedColor: '#9ba3b4',
    linkColor: '#fb923c',
    canvasFilter: 'invert(0.9) hue-rotate(180deg) brightness(0.95) contrast(0.95)',
    swatchBg: '#11141b',
    swatchBorder: '#343c4e',
  },
};

const FULL_PAGE_STORAGE_KEY = 'room_zero_reader_full_page';

function clampZoom(z) {
  return Math.round(Math.max(0.7, Math.min(2.5, Number(z) || 1.0)) * 100) / 100;
}

export default function BookReader({ bookId, settings, onUpdateSettings }) {
  const toast = useToast();
  const navigate = useNavigate();

  const initialCachedBook = getCachedBookMeta(bookId);
  const [book, setBook] = useState(initialCachedBook);
  const [loading, setLoading] = useState(!initialCachedBook);
  const [loadError, setLoadError] = useState('');

  const [chapterIndex, setChapterIndex] = useState(initialCachedBook?.currentChapterIndex || 0);
  const [progressPct, setProgressPct] = useState(initialCachedBook?.progressPct || 0);
  const [pdfPageState, setPdfPageState] = useState({
    page: Math.max(1, initialCachedBook?.currentPage || 1),
    totalPages: Math.max(1, initialCachedBook?.totalPages || 1),
  });

  const [zoomLevel, setZoomLevel] = useState(() =>
    clampZoom(
      initialCachedBook?.zoomLevel ||
        (initialCachedBook?.fontSizePx ? initialCachedBook.fontSizePx / 17 : 1.0)
    )
  );

  const [showSettings, setShowSettings] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState('chapters'); // 'chapters' | 'bookmarks' | 'highlights'
  const [highlightInput, setHighlightInput] = useState('');

  const [isFullPage, setIsFullPage] = useState(() => {
    try {
      return localStorage.getItem(FULL_PAGE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [controlsAwake, setControlsAwake] = useState(true);
  const [keepScreenAwake, setKeepScreenAwake] = useState(() => {
    try {
      return localStorage.getItem('rz_reader_keep_awake') !== 'false';
    } catch {
      return true;
    }
  });
  const [navState, setNavState] = useState({ canPrev: true, canNext: true, label: '' });

  const [editingMeta, setEditingMeta] = useState(false);
  const [metaTitle, setMetaTitle] = useState(initialCachedBook?.title || '');
  const [metaAuthor, setMetaAuthor] = useState(initialCachedBook?.author || '');

  const mountedRef = useRef(true);
  const rendererRef = useRef(null);
  const scrollWrapRef = useRef(null);
  const openStartedAtRef = useRef(Date.now());
  const progressTimerRef = useRef(null);
  const zoomTimerRef = useRef(null);
  const idleTimerRef = useRef(null);
  const bookRef = useRef(book);
  bookRef.current = book;
  const zoomRef = useRef(zoomLevel);
  zoomRef.current = zoomLevel;
  const isFullPageRef = useRef(isFullPage);
  isFullPageRef.current = isFullPage;
  const enteredBrowserFullscreenRef = useRef(false);

  const activeTheme = READER_THEMES[settings?.readerTheme] || READER_THEMES.paper;
  const lineHeight = settings?.lineHeight || 1.7;

  useEffect(() => {
    if (!keepScreenAwake) {
      void keepAwake.release();
      return undefined;
    }
    void keepAwake.acquire();
    return () => {
      void keepAwake.release();
    };
  }, [keepScreenAwake]);

  const handleToggleKeepScreenAwake = () => {
    setKeepScreenAwake((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rz_reader_keep_awake', next ? 'true' : 'false');
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
      if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      document.body.style.overflow = '';
    };
  }, []);

  // Fetch latest book structure (?includeStudies=0 skips unused Study query)
  useEffect(() => {
    let active = true;
    const cached = getCachedBookMeta(bookId);
    if (!cached) setLoading(true);
    setLoadError('');

    api
      .get(`/reading/books/${bookId}?includeStudies=0`)
      .then((res) => {
        if (!active) return;
        const loaded = res.data?.data?.book;
        if (!loaded) {
          setLoadError('Book not found.');
          setLoading(false);
          return;
        }
        setCachedBookMeta(loaded);
        setBook(loaded);
        setChapterIndex(loaded.currentChapterIndex || 0);
        setProgressPct(loaded.progressPct || 0);
        setPdfPageState({
          page: Math.max(1, loaded.currentPage || 1),
          totalPages: Math.max(1, loaded.totalPages || 1),
        });
        const initialZoom =
          typeof loaded.zoomLevel === 'number' && Number.isFinite(loaded.zoomLevel)
            ? loaded.zoomLevel
            : loaded.fontSizePx
            ? loaded.fontSizePx / 17
            : 1.0;
        setZoomLevel(clampZoom(initialZoom));
        setMetaTitle(loaded.title || '');
        setMetaAuthor(loaded.author || '');
        openStartedAtRef.current = Date.now();
      })
      .catch((err) => {
        if (active && !cached) {
          setLoadError(err.response?.data?.message || 'Could not open book.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookId]);

  const sendPositionPatch = useCallback(
    async (patch = {}, { includeElapsed = false } = {}) => {
      const cur = bookRef.current;
      if (!cur?._id) return;
      const body = { ...patch };
      if (includeElapsed) {
        const sec = Math.max(5, Math.round((Date.now() - openStartedAtRef.current) / 1000));
        openStartedAtRef.current = Date.now();
        body.addedSeconds = sec;
      }
      try {
        const res = await api.patch(`/reading/books/${cur._id}/position`, body);
        if (mountedRef.current && res.data?.data) {
          const updated = { ...bookRef.current, ...res.data.data };
          setCachedBookMeta(updated);
          setBook(updated);
        }
        if (mountedRef.current && res.data?.readingSettings) {
          updateCachedOverviewSettings(res.data.readingSettings);
          onUpdateSettings?.(res.data.readingSettings, { localOnly: true });
        }
      } catch {}
    },
    [onUpdateSettings]
  );

  const handleProgressUpdate = useCallback(
    (payload) => {
      if (!payload) return;
      if (typeof payload.progressPct === 'number') setProgressPct(payload.progressPct);
      if (typeof payload.currentChapterIndex === 'number') setChapterIndex(payload.currentChapterIndex);
      if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
      progressTimerRef.current = setTimeout(() => {
        sendPositionPatch(payload);
      }, 350);
    },
    [sendPositionPatch]
  );

  // Reading-time & streak heartbeat (45s interval + visibilitychange)
  useEffect(() => {
    if (!book?._id) return undefined;
    const flushElapsed = () => {
      const elapsedSec = Math.round((Date.now() - openStartedAtRef.current) / 1000);
      if (elapsedSec >= 10) {
        sendPositionPatch({}, { includeElapsed: true });
      }
    };
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') flushElapsed();
    }, 45000);
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushElapsed();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [book?._id, sendPositionPatch]);

  // Unified zoom controls across EPUB, PDF, and TXT (persisted per book, debounced to avoid rapid-click PATCH races)
  const applyZoom = useCallback(
    (nextRaw, { debounceSave = true } = {}) => {
      const clamped = clampZoom(nextRaw);
      setZoomLevel(clamped);
      const persist = () => {
        const fontSizePx = Math.max(13, Math.min(28, Math.round(17 * clamped)));
        sendPositionPatch({ zoomLevel: clamped, fontSizePx });
      };
      if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
      if (debounceSave) {
        zoomTimerRef.current = setTimeout(persist, 220);
      } else {
        persist();
      }
    },
    [sendPositionPatch]
  );

  const handleZoomDelta = useCallback(
    (delta) => applyZoom(zoomRef.current + delta, { debounceSave: true }),
    [applyZoom]
  );

  const handlePinchZoom = useCallback((ratio) => {
    setZoomLevel((prev) => clampZoom(prev * ratio));
  }, []);

  const handlePinchEnd = useCallback(() => {
    applyZoom(zoomRef.current, { debounceSave: false });
  }, [applyZoom]);

  // Full-Page Reading Mode (Part 2) + Idle Floating Button Fade + Esc / F Shortcuts
  const wakeFullPageControls = useCallback(() => {
    if (!isFullPageRef.current) return;
    setControlsAwake(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      if (mountedRef.current && isFullPageRef.current) setControlsAwake(false);
    }, 3000);
  }, []);

  const setFullPageState = useCallback(
    async (nextFull, { syncBrowserFs = true } = {}) => {
      setIsFullPage(nextFull);
      try {
        localStorage.setItem(FULL_PAGE_STORAGE_KEY, nextFull ? '1' : '0');
      } catch {}
      document.body.style.overflow = nextFull ? 'hidden' : '';

      if (nextFull) {
        setShowSettings(false);
        setShowDrawer(false);
        setControlsAwake(true);
        if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
        idleTimerRef.current = setTimeout(() => {
          if (mountedRef.current && isFullPageRef.current) setControlsAwake(false);
        }, 3000);
        if (
          syncBrowserFs &&
          document.documentElement?.requestFullscreen &&
          !document.fullscreenElement
        ) {
          document.documentElement
            .requestFullscreen()
            .then(() => {
              enteredBrowserFullscreenRef.current = true;
            })
            .catch(() => {});
        }
      } else {
        if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
        setControlsAwake(true);
        if (
          syncBrowserFs &&
          enteredBrowserFullscreenRef.current &&
          document.fullscreenElement &&
          document.exitFullscreen
        ) {
          enteredBrowserFullscreenRef.current = false;
          document.exitFullscreen().catch(() => {});
        }
      }
    },
    []
  );

  useEffect(() => {
    document.body.style.overflow = isFullPage ? 'hidden' : '';
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && enteredBrowserFullscreenRef.current) {
        enteredBrowserFullscreenRef.current = false;
        setFullPageState(false, { syncBrowserFs: false });
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.body.style.overflow = '';
    };
  }, [setFullPageState]);

  const {
    turnPrev,
    turnNext,
    pageTurnAnim,
    handleKeyDown,
    handleIframeSwipe,
    swipeHandlers,
  } = usePageTurnController({
    rendererRef,
    navState,
    isFullPage,
    hasOverlaysOpen: showSettings || showDrawer,
    onWakeControls: wakeFullPageControls,
    onToggleFullPage: () => setFullPageState(!isFullPageRef.current),
    onExitFullPage: () => setFullPageState(false),
    onCloseOverlays: () => {
      setShowSettings(false);
      setShowDrawer(false);
    },
    onZoomDelta: handleZoomDelta,
    onZoomReset: () => applyZoom(1.0),
  });

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const handleBackToShelf = () => {
    if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
    if (enteredBrowserFullscreenRef.current && document.fullscreenElement) {
      enteredBrowserFullscreenRef.current = false;
      document.exitFullscreen?.().catch(() => {});
    }
    document.body.style.overflow = '';
    const sec = Math.max(5, Math.round((Date.now() - openStartedAtRef.current) / 1000));
    const snap = rendererRef.current?.getBookmarkSnapshot?.();
    const patch = {
      currentChapterIndex: chapterIndex,
      progressPct,
      zoomLevel,
      fontSizePx: Math.max(13, Math.min(28, Math.round(17 * zoomLevel))),
      addedSeconds: sec,
    };
    if (snap?.location) patch.positionLocation = snap.location;
    if (book?.format === 'pdf') {
      patch.currentPage = pdfPageState.page;
      patch.totalPages = pdfPageState.totalPages;
    }
    if (book?._id) {
      api.patch(`/reading/books/${book._id}/position`, patch).catch(() => {});
    }
    navigate('/reading');
  };

  const handleAddBookmark = async () => {
    if (!book) return;
    const snap = rendererRef.current?.getBookmarkSnapshot?.() || {
      label: book.chapters?.[chapterIndex]?.title || `Chapter ${chapterIndex + 1}`,
      location: book.positionLocation || `chapter:${chapterIndex}`,
      chapterIndex,
    };
    try {
      const res = await api.post(`/reading/books/${book._id}/bookmarks`, snap);
      setBook((prev) => {
        if (!prev) return prev;
        const next = { ...prev, bookmarks: [...(prev.bookmarks || []), res.data.data] };
        setCachedBookMeta(next);
        return next;
      });
      toast.success('Bookmark saved.');
    } catch {
      toast.error('Could not save bookmark.');
    }
  };

  const handleAddHighlight = async (e) => {
    e?.preventDefault?.();
    if (!book || !highlightInput.trim()) return;
    try {
      const res = await api.post(`/reading/books/${book._id}/highlights`, {
        text: highlightInput.trim(),
        chapterIndex,
      });
      setBook((prev) => {
        if (!prev) return prev;
        const next = { ...prev, highlights: [...(prev.highlights || []), res.data.data] };
        setCachedBookMeta(next);
        return next;
      });
      setHighlightInput('');
      toast.success('Highlight saved.');
    } catch {
      toast.error('Could not save highlight.');
    }
  };

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!book || !metaTitle.trim()) return;
    try {
      const res = await api.patch(`/reading/books/${book._id}/metadata`, {
        title: metaTitle.trim(),
        author: metaAuthor.trim() || 'Unknown Author',
      });
      if (res.data?.data) {
        setBook((prev) => {
          const next = { ...prev, ...res.data.data };
          setCachedBookMeta(next);
          return next;
        });
      }
      setEditingMeta(false);
      toast.success('Book details saved.');
    } catch {
      toast.error('Failed to update details.');
    }
  };

  const handleFinishChapter = async () => {
    if (!book) return;
    if (isFullPage) await setFullPageState(false);
    const suppliedChapterText = (await rendererRef.current?.getCurrentChapterText?.()) || '';
    navigate(`/reading/${book._id}/study/${chapterIndex}`, {
      state: { suppliedChapterText },
    });
  };

  if (loading) {
    return (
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
  }

  if (loadError || !book) {
    return (
      <div className="max-w-5xl mx-auto p-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <p className="text-sm text-[var(--danger)]">{loadError || 'Book unavailable.'}</p>
        <button
          type="button"
          onClick={() => navigate('/reading')}
          className="min-h-[40px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Shelf
        </button>
      </div>
    );
  }

  const totalChapters = Math.max(1, book.chapters?.length || 1);
  const zoomPct = Math.round(zoomLevel * 100);

  return (
    <div
      data-testid="reading-active-view"
      data-reader-theme={activeTheme.id}
      data-fullpage={isFullPage ? 'true' : 'false'}
      onMouseMove={isFullPage ? wakeFullPageControls : undefined}
      onTouchStart={isFullPage ? wakeFullPageControls : undefined}
      onPointerDown={isFullPage ? wakeFullPageControls : undefined}
      className={
        isFullPage
          ? 'fixed inset-0 z-[80] w-screen h-[100dvh] flex flex-col overflow-hidden'
          : 'max-w-5xl mx-auto min-w-0 flex flex-col gap-3 pb-24 md:pb-6'
      }
      style={isFullPage ? { backgroundColor: activeTheme.surfaceBg } : undefined}
    >
      {/* Floating Full-Page Controls: Collapse + Edge Prev/Next + Minimal Indicator (fade on inactivity) */}
      {isFullPage && (
        <>
          <button
            type="button"
            data-testid="reader-fullpage-exit"
            onClick={() => setFullPageState(false)}
            aria-label="Exit full-page reading"
            title="Exit full-page reading (Esc)"
            className={`fixed top-3 right-3 sm:top-4 sm:right-4 z-[90] min-w-[40px] min-h-[40px] px-3 rounded-full border shadow-md inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity duration-300 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              controlsAwake ? 'opacity-95' : 'opacity-0 pointer-events-none'
            }`}
            style={{
              backgroundColor: activeTheme.chromeBg,
              borderColor: activeTheme.borderColor,
              color: activeTheme.textColor,
            }}
          >
            <Minimize2 className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Exit</span>
          </button>

          <button
            type="button"
            data-testid="reader-page-prev"
            disabled={!navState.canPrev}
            onClick={turnPrev}
            aria-label="Previous page"
            title="Previous page (Left Arrow / PageUp / Shift+Space)"
            className={`fixed left-1.5 sm:left-3 top-1/2 -translate-y-1/2 z-[90] w-11 sm:w-14 h-36 sm:h-48 rounded-[16px] border shadow-sm inline-flex items-center justify-center transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              controlsAwake && navState.canPrev
                ? 'opacity-55 hover:opacity-100 focus-visible:opacity-100 cursor-pointer'
                : 'opacity-0 pointer-events-none'
            }`}
            style={{
              backgroundColor: activeTheme.chromeBg,
              borderColor: activeTheme.borderColor,
              color: activeTheme.textColor,
            }}
          >
            <ChevronLeft className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>

          <button
            type="button"
            data-testid="reader-page-next"
            disabled={!navState.canNext}
            onClick={turnNext}
            aria-label="Next page"
            title="Next page (Right Arrow / PageDown / Space)"
            className={`fixed right-1.5 sm:right-3 top-1/2 -translate-y-1/2 z-[90] w-11 sm:w-14 h-36 sm:h-48 rounded-[16px] border shadow-sm inline-flex items-center justify-center transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              controlsAwake && navState.canNext
                ? 'opacity-55 hover:opacity-100 focus-visible:opacity-100 cursor-pointer'
                : 'opacity-0 pointer-events-none'
            }`}
            style={{
              backgroundColor: activeTheme.chromeBg,
              borderColor: activeTheme.borderColor,
              color: activeTheme.textColor,
            }}
          >
            <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>

          {navState.label && (
            <div
              data-testid="reader-fullpage-indicator"
              className={`pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-[90] px-3 py-1 rounded-full border text-[11px] font-mono tabular-nums shadow-xs transition-opacity duration-300 ${
                controlsAwake ? 'opacity-80' : 'opacity-0'
              }`}
              style={{
                backgroundColor: activeTheme.chromeBg,
                borderColor: activeTheme.borderColor,
                color: activeTheme.mutedColor,
              }}
            >
              {navState.label}
            </div>
          )}
        </>
      )}

      {/* Minimal Distraction-Free Top Bar (hidden in Full-Page mode without unmounting reader) */}
      {!isFullPage && (
        <header
          data-testid="reader-topbar"
          className="sticky top-2 z-30 rounded-[14px] border px-3 sm:px-4 py-2 shadow-sm flex items-center justify-between gap-2 transition-colors relative"
          style={{
            backgroundColor: activeTheme.chromeBg,
            borderColor: activeTheme.borderColor,
            color: activeTheme.textColor,
          }}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              data-testid="reader-back-shelf"
              onClick={handleBackToShelf}
              className="min-h-[38px] px-2.5 sm:px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-opacity hover:opacity-80"
              style={{
                backgroundColor: activeTheme.surfaceBg,
                borderColor: activeTheme.borderColor,
                color: activeTheme.textColor,
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Shelf</span>
            </button>

            <div className="min-w-0 flex-1">
              <h1 className="font-display text-xs sm:text-sm font-bold truncate leading-tight">
                {book.title}
              </h1>
              <button
                type="button"
                onClick={() => setEditingMeta(true)}
                className="inline-flex items-center gap-1 text-[11px] truncate max-w-full hover:underline cursor-pointer"
                style={{ color: activeTheme.mutedColor }}
                title="Edit title or author"
              >
                <span className="truncate">{book.author || 'Unknown Author'}</span>
                <span data-testid="reader-progress-pct">· {progressPct}%</span>
                <Pencil className="w-2.5 h-2.5 shrink-0 opacity-75" />
              </button>
            </div>
          </div>

          {/* Right Chrome Cluster: Compact Streak + Contents + Bookmark + Settings Gear + Expand */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              data-testid="reader-streak-indicator"
              title={`${settings?.streakDays || 0} day reading streak · ${Math.round(settings?.totalMinutesRead || 0)}m read`}
              className="hidden sm:inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-[9px] border text-[11px] font-mono font-semibold tabular-nums"
              style={{
                backgroundColor: activeTheme.surfaceBg,
                borderColor: activeTheme.borderColor,
                color: activeTheme.linkColor,
              }}
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>{settings?.streakDays || 0}d</span>
            </span>

            <button
              type="button"
              data-testid="reader-toc-btn"
              aria-label="Contents and notes"
              onClick={() => {
                setShowDrawer((v) => !v);
                setShowSettings(false);
              }}
              className="min-h-[38px] px-2.5 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: showDrawer ? activeTheme.textColor : activeTheme.surfaceBg,
                borderColor: activeTheme.borderColor,
                color: showDrawer ? activeTheme.surfaceBg : activeTheme.textColor,
              }}
            >
              <List className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Contents</span>
            </button>

            <button
              type="button"
              data-testid="reader-bookmark-btn"
              aria-label="Save bookmark"
              onClick={handleAddBookmark}
              className="min-h-[38px] min-w-[38px] px-2.5 rounded-[10px] border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              style={{
                backgroundColor: activeTheme.surfaceBg,
                borderColor: activeTheme.borderColor,
                color: activeTheme.textColor,
              }}
              title="Save bookmark"
            >
              <Bookmark className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              data-testid="reader-settings-btn"
              aria-label="Reader settings"
              aria-expanded={showSettings}
              onClick={() => {
                setShowSettings((v) => !v);
                setShowDrawer(false);
              }}
              className="min-h-[38px] min-w-[38px] px-2.5 rounded-[10px] border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              style={{
                backgroundColor: showSettings ? activeTheme.textColor : activeTheme.surfaceBg,
                borderColor: activeTheme.borderColor,
                color: showSettings ? activeTheme.surfaceBg : activeTheme.textColor,
              }}
              title="Display settings (Theme & Zoom)"
            >
              <Settings className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              data-testid="reader-fullpage-toggle"
              aria-label="Enter full-page reading"
              title="Enter full-page reading (F)"
              onClick={() => setFullPageState(true)}
              className="min-h-[38px] min-w-[38px] px-2.5 rounded-[10px] border text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: activeTheme.surfaceBg,
                borderColor: activeTheme.borderColor,
                color: activeTheme.textColor,
              }}
            >
              <Maximize2 className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {/* Unified Settings Popover Panel (identical controls across EPUB, PDF & TXT) */}
          {showSettings && (
            <div
              data-testid="reader-settings-panel"
              role="dialog"
              aria-label="Reader display settings"
              className="absolute right-0 top-[calc(100%+8px)] w-[min(92vw,320px)] rounded-[14px] border p-4 shadow-xl z-40 space-y-4"
              style={{
                backgroundColor: activeTheme.surfaceBg,
                borderColor: activeTheme.borderColor,
                color: activeTheme.textColor,
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: activeTheme.mutedColor }}>
                  Display Settings
                </span>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  aria-label="Close settings"
                  className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg cursor-pointer"
                  style={{ color: activeTheme.mutedColor }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Theme Selection: Paper, Sepia, Night */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold block">Theme</span>
                <div className="grid grid-cols-3 gap-2">
                  {Object.values(READER_THEMES).map((t) => {
                    const active = activeTheme.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        data-testid={`reader-theme-${t.id}`}
                        aria-pressed={active}
                        onClick={() => onUpdateSettings?.({ readerTheme: t.id })}
                        className="min-h-[42px] px-2 py-1.5 rounded-[10px] border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                        style={{
                          backgroundColor: t.swatchBg,
                          color: t.textColor,
                          borderColor: active ? activeTheme.linkColor : t.swatchBorder,
                          boxShadow: active ? `0 0 0 2px ${activeTheme.linkColor}` : 'none',
                        }}
                      >
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Shared Zoom Control (70% - 250%, persisted per book across ALL formats) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">
                    {book.format === 'pdf' ? 'Page Zoom' : 'Zoom / Text Size'}
                  </span>
                  <span
                    data-testid="reader-zoom-pct"
                    className="font-mono tabular-nums"
                    style={{ color: activeTheme.mutedColor }}
                  >
                    {zoomPct}%
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="reader-zoom-out"
                    onClick={() => applyZoom(zoomLevel - 0.15)}
                    className="flex-1 min-h-[40px] rounded-[10px] border text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                    style={{ borderColor: activeTheme.borderColor, backgroundColor: activeTheme.chromeBg }}
                    aria-label="Zoom out"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="reader-zoom-reset"
                    onClick={() => applyZoom(1.0)}
                    className="min-h-[40px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ borderColor: activeTheme.borderColor, backgroundColor: activeTheme.chromeBg }}
                    aria-label="Reset zoom"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>100%</span>
                  </button>
                  <button
                    type="button"
                    data-testid="reader-zoom-in"
                    onClick={() => applyZoom(zoomLevel + 0.15)}
                    className="flex-1 min-h-[40px] rounded-[10px] border text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                    style={{ borderColor: activeTheme.borderColor, backgroundColor: activeTheme.chromeBg }}
                    aria-label="Zoom in"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {book.format !== 'pdf' && (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold block">Line Spacing</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: 'Compact', val: 1.45 },
                      { label: 'Balanced', val: 1.7 },
                      { label: 'Relaxed', val: 2.0 },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => onUpdateSettings?.({ lineHeight: opt.val })}
                        className="min-h-[36px] rounded-[8px] border text-[11px] font-semibold cursor-pointer"
                        style={{
                          borderColor:
                            Math.abs(lineHeight - opt.val) < 0.08
                              ? activeTheme.linkColor
                              : activeTheme.borderColor,
                          backgroundColor:
                            Math.abs(lineHeight - opt.val) < 0.08
                              ? activeTheme.chromeBg
                              : 'transparent',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Keep Screen Awake (Reading Comfort) */}
              <div
                className="pt-2 border-t space-y-1.5"
                style={{ borderColor: activeTheme.borderColor }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">Keep Screen Awake</span>
                  <button
                    type="button"
                    data-testid="reader-keep-awake-toggle"
                    onClick={handleToggleKeepScreenAwake}
                    className="min-h-[44px] px-3 rounded-[8px] border text-[11px] font-semibold cursor-pointer"
                    style={{
                      borderColor: keepScreenAwake ? activeTheme.linkColor : activeTheme.borderColor,
                      backgroundColor: activeTheme.chromeBg,
                    }}
                  >
                    {keepScreenAwake ? 'Awake ON' : 'Awake OFF'}
                  </button>
                </div>
              </div>

              {/* Per-Book AI Reading Consent Toggle */}
              <div
                className="pt-2 border-t space-y-1.5"
                style={{ borderColor: activeTheme.borderColor }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">AI Chapter Teaching</span>
                  <button
                    type="button"
                    data-testid="reader-ai-consent-toggle"
                    onClick={async () => {
                      const currentEffective =
                        typeof book.allowAiReadBookText === 'boolean'
                          ? book.allowAiReadBookText
                          : Boolean(settings?.allowAiReadBookText);
                      const nextVal = !currentEffective;
                      try {
                        const res = await api.patch(`/reading/books/${book._id}/metadata`, {
                          allowAiReadBookText: nextVal,
                        });
                        if (res.data?.data) setBook(res.data.data);
                        toast.success(
                          nextVal
                            ? 'AI teaching enabled for this book.'
                            : 'AI teaching turned off for this book.'
                        );
                      } catch {
                        toast.error('Could not update AI setting.');
                      }
                    }}
                    className="min-h-[34px] px-2.5 rounded-[8px] border text-[11px] font-semibold cursor-pointer"
                    style={{
                      borderColor:
                        (typeof book.allowAiReadBookText === 'boolean'
                          ? book.allowAiReadBookText
                          : Boolean(settings?.allowAiReadBookText))
                          ? activeTheme.linkColor
                          : activeTheme.borderColor,
                      backgroundColor: activeTheme.chromeBg,
                    }}
                  >
                    {(typeof book.allowAiReadBookText === 'boolean'
                      ? book.allowAiReadBookText
                      : Boolean(settings?.allowAiReadBookText))
                      ? 'ON for book'
                      : 'OFF (Private)'}
                  </button>
                </div>
                <p className="text-[11px] leading-snug" style={{ color: activeTheme.mutedColor }}>
                  Only the chapter text you choose to study is sent, solely to generate your teaching content.
                </p>
              </div>
            </div>
          )}
        </header>
      )}

      {/* Slide-down Contents, Bookmarks & Highlights Drawer (hidden in Full-Page mode) */}
      {!isFullPage && showDrawer && (
        <div
          data-testid="reader-contents-drawer"
          className="rounded-[14px] border p-4 space-y-3 shadow-sm"
          style={{
            backgroundColor: activeTheme.chromeBg,
            borderColor: activeTheme.borderColor,
            color: activeTheme.textColor,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {[
                { key: 'chapters', label: `Chapters (${book.chapters?.length || 0})` },
                { key: 'bookmarks', label: `Bookmarks (${book.bookmarks?.length || 0})` },
                { key: 'highlights', label: `Highlights (${book.highlights?.length || 0})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  data-testid={`drawer-tab-${t.key}`}
                  onClick={() => setDrawerTab(t.key)}
                  className="min-h-[34px] px-3 rounded-[8px] border text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: drawerTab === t.key ? activeTheme.textColor : activeTheme.surfaceBg,
                    borderColor: activeTheme.borderColor,
                    color: drawerTab === t.key ? activeTheme.surfaceBg : activeTheme.textColor,
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowDrawer(false)}
              className="min-h-[34px] px-2.5 rounded-[8px] text-xs cursor-pointer"
              style={{ color: activeTheme.mutedColor }}
            >
              Close
            </button>
          </div>

          {drawerTab === 'chapters' && (
            <div className="max-h-60 overflow-y-auto space-y-1">
              {(book.chapters || []).map((ch) => (
                <button
                  key={ch.index}
                  type="button"
                  data-testid={`drawer-chapter-${ch.index}`}
                  data-active-chapter={chapterIndex === ch.index ? 'true' : 'false'}
                  onClick={() => {
                    setChapterIndex(ch.index);
                    rendererRef.current?.goToChapter?.(ch);
                    sendPositionPatch({ currentChapterIndex: ch.index });
                    setShowDrawer(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-[8px] text-xs flex items-center justify-between cursor-pointer"
                  style={{
                    backgroundColor: chapterIndex === ch.index ? activeTheme.surfaceBg : 'transparent',
                    fontWeight: chapterIndex === ch.index ? 700 : 500,
                  }}
                >
                  <span className="truncate">{ch.title}</span>
                  {ch.completedAt && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />}
                </button>
              ))}
            </div>
          )}

          {drawerTab === 'bookmarks' && (
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {(book.bookmarks || []).length === 0 ? (
                <p className="text-xs" style={{ color: activeTheme.mutedColor }}>
                  No bookmarks saved yet. Tap the bookmark button in the top bar while reading.
                </p>
              ) : (
                (book.bookmarks || []).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    data-testid={`drawer-bookmark-${b.id}`}
                    onClick={() => {
                      rendererRef.current?.goToLocation?.(b);
                      setShowDrawer(false);
                    }}
                    className="w-full text-left text-xs px-3 py-2 rounded-[8px] border cursor-pointer"
                    style={{
                      backgroundColor: activeTheme.surfaceBg,
                      borderColor: activeTheme.borderColor,
                    }}
                  >
                    {b.label}
                  </button>
                ))
              )}
            </div>
          )}

          {drawerTab === 'highlights' && (
            <div className="space-y-2.5">
              <form onSubmit={handleAddHighlight} className="flex items-center gap-2">
                <input
                  type="text"
                  value={highlightInput}
                  onChange={(e) => setHighlightInput(e.target.value)}
                  placeholder="Paste a quote to save..."
                  className="flex-1 min-h-[38px] px-3 rounded-[8px] border text-xs"
                  style={{
                    backgroundColor: activeTheme.surfaceBg,
                    borderColor: activeTheme.borderColor,
                    color: activeTheme.textColor,
                  }}
                />
                <button
                  type="submit"
                  className="min-h-[38px] px-3 rounded-[8px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: activeTheme.surfaceBg,
                    borderColor: activeTheme.borderColor,
                    color: activeTheme.textColor,
                  }}
                >
                  <Highlighter className="w-3.5 h-3.5" /> Save
                </button>
              </form>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {(book.highlights || []).map((h) => (
                  <div
                    key={h.id}
                    className="text-xs px-3 py-2 rounded-[8px] border"
                    style={{
                      backgroundColor: activeTheme.surfaceBg,
                      borderColor: activeTheme.borderColor,
                    }}
                  >
                    &ldquo;{h.text}&rdquo;
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Distraction-Free Reading Surface (never unmounts when switching Full-Page) */}
      <main
        ref={scrollWrapRef}
        data-testid="reader-surface"
        {...swipeHandlers}
        className={`${
          isFullPage
            ? 'flex-1 w-full h-full overflow-y-auto overflow-x-auto px-14 sm:px-20 py-6'
            : `rounded-[16px] border min-h-[520px] p-4 sm:p-8 overflow-x-auto ${
                book.format === 'txt' ? 'max-h-[72dvh] overflow-y-auto' : ''
              }`
        } transition-[opacity,transform,background-color] duration-150 motion-reduce:transition-none motion-reduce:transform-none ${
          pageTurnAnim === 'next'
            ? 'opacity-90 -translate-x-0.5'
            : pageTurnAnim === 'prev'
            ? 'opacity-90 translate-x-0.5'
            : 'opacity-100 translate-x-0'
        }`}
        style={{
          backgroundColor: activeTheme.surfaceBg,
          borderColor: isFullPage ? 'transparent' : activeTheme.borderColor,
          color: activeTheme.textColor,
        }}
      >
        {book.format === 'epub' && (
          <EpubRenderer
            ref={rendererRef}
            book={book}
            activeTheme={activeTheme}
            zoomLevel={zoomLevel}
            lineHeight={lineHeight}
            isFullPage={isFullPage}
            onProgressUpdate={handleProgressUpdate}
            onChapterChange={setChapterIndex}
            onChaptersResolved={(resolved) =>
              setBook((prev) => (prev ? { ...prev, chapters: resolved } : prev))
            }
            onZoomDelta={handleZoomDelta}
            onPinchZoom={handlePinchZoom}
            onPinchEnd={handlePinchEnd}
            onShortcutKey={handleKeyDown}
            onSwipeTurn={handleIframeSwipe}
            onNavStateChange={setNavState}
            onUserActivity={wakeFullPageControls}
          />
        )}

        {book.format === 'pdf' && (
          <PdfRenderer
            ref={rendererRef}
            book={book}
            activeTheme={activeTheme}
            zoomLevel={zoomLevel}
            isFullPage={isFullPage}
            onProgressUpdate={handleProgressUpdate}
            onChapterChange={setChapterIndex}
            onZoomDelta={handleZoomDelta}
            onPinchZoom={handlePinchZoom}
            onPinchEnd={handlePinchEnd}
            onPageStateChange={setPdfPageState}
            onNavStateChange={setNavState}
          />
        )}

        {book.format === 'txt' && (
          <TxtRenderer
            ref={rendererRef}
            book={book}
            chapterIndex={chapterIndex}
            activeTheme={activeTheme}
            zoomLevel={zoomLevel}
            lineHeight={lineHeight}
            isFullPage={isFullPage}
            scrollContainerRef={scrollWrapRef}
            onProgressUpdate={handleProgressUpdate}
            onChapterChange={setChapterIndex}
            onZoomDelta={handleZoomDelta}
            onPinchZoom={handlePinchZoom}
            onPinchEnd={handlePinchEnd}
            onNavStateChange={setNavState}
          />
        )}
      </main>

      {/* Clean Minimal Bottom Navigation + Finish Chapter Bar (hidden in Full-Page mode) */}
      {!isFullPage && (
        <footer
          data-testid="reader-footer"
          className="rounded-[14px] border px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 transition-colors"
          style={{
            backgroundColor: activeTheme.chromeBg,
            borderColor: activeTheme.borderColor,
            color: activeTheme.textColor,
          }}
        >
          <div className="flex items-center gap-2">
            {book.format === 'epub' && (
              <>
                <button
                  type="button"
                  data-testid="epub-prev-btn"
                  disabled={!navState.canPrev}
                  onClick={turnPrev}
                  className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <span className="text-xs font-mono tabular-nums px-2" style={{ color: activeTheme.mutedColor }}>
                  Ch. {chapterIndex + 1} / {totalChapters}
                </span>
                <button
                  type="button"
                  data-testid="epub-next-btn"
                  disabled={!navState.canNext}
                  onClick={turnNext}
                  className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            {book.format === 'pdf' && (
              <>
                <button
                  type="button"
                  data-testid="pdf-prev-page"
                  disabled={!navState.canPrev}
                  onClick={turnPrev}
                  className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <span
                  data-testid="pdf-page-indicator"
                  className="text-xs font-mono tabular-nums px-2"
                  style={{ color: activeTheme.mutedColor }}
                >
                  Page {pdfPageState.page} / {pdfPageState.totalPages}
                </span>
                <button
                  type="button"
                  data-testid="pdf-next-page"
                  disabled={!navState.canNext}
                  onClick={turnNext}
                  className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            {book.format === 'txt' && (
              <>
                <button
                  type="button"
                  data-testid="txt-prev-ch"
                  disabled={!navState.canPrev}
                  onClick={turnPrev}
                  className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <span className="text-xs font-mono tabular-nums px-2" style={{ color: activeTheme.mutedColor }}>
                  Ch. {chapterIndex + 1} / {totalChapters}
                </span>
                <button
                  type="button"
                  data-testid="txt-next-ch"
                  disabled={!navState.canNext}
                  onClick={turnNext}
                  className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            data-testid="finish-chapter-btn"
            onClick={handleFinishChapter}
            className="min-h-[40px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Finish Chapter</span>
          </button>
        </footer>
      )}

      {/* Quick Metadata Edit Modal inside Reader */}
      {editingMeta && (
        <div
          className="fixed inset-0 z-[95] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit book details"
        >
          <form
            onSubmit={handleSaveMeta}
            className="w-full max-w-md rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Edit Book Details
              </h2>
              <button
                type="button"
                onClick={() => setEditingMeta(false)}
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-inset)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">Title</span>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">Author</span>
                <input
                  type="text"
                  value={metaAuthor}
                  onChange={(e) => setMetaAuthor(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMeta(false)}
                className="min-h-[40px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" /> Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
