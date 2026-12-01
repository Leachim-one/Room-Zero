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

function buildEpubThemeCss(themeObj, fontSizePx, lineHeight) {
  return `
    html, body {
      background-color: ${themeObj.surfaceBg} !important;
      color: ${themeObj.textColor} !important;
      font-size: ${fontSizePx}px !important;
      line-height: ${lineHeight} !important;
      padding-top: 10px !important;
      padding-bottom: 18px !important;
    }
    p, div, span, li, blockquote, dd, dt, section, article {
      color: ${themeObj.textColor} !important;
      background-color: transparent !important;
      line-height: ${lineHeight} !important;
    }
    h1, h2, h3, h4, h5, h6 {
      color: ${themeObj.textColor} !important;
    }
    a, a * {
      color: ${themeObj.linkColor} !important;
    }
    img, svg, figure {
      opacity: ${themeObj.id === 'night' ? '0.92' : '1'};
      filter: none !important;
    }
  `;
}

function applyEpubThemeToDocument(doc, prefs) {
  if (!doc || !prefs?.themeObj) return;
  const { themeObj, fontSizePx, lineHeight } = prefs;
  try {
    let styleEl = doc.getElementById('room-zero-epub-theme');
    if (!styleEl && doc.head) {
      styleEl = doc.createElement('style');
      styleEl.id = 'room-zero-epub-theme';
      doc.head.appendChild(styleEl);
    }
    if (styleEl) {
      styleEl.textContent = buildEpubThemeCss(themeObj, fontSizePx, lineHeight);
    }
    if (doc.documentElement) {
      doc.documentElement.style.setProperty('background-color', themeObj.surfaceBg, 'important');
      doc.documentElement.style.setProperty('color', themeObj.textColor, 'important');
    }
    if (doc.body) {
      doc.body.style.setProperty('background-color', themeObj.surfaceBg, 'important');
      doc.body.style.setProperty('color', themeObj.textColor, 'important');
      doc.body.style.setProperty('font-size', `${fontSizePx}px`, 'important');
      doc.body.style.setProperty('line-height', String(lineHeight), 'important');
    }
  } catch {}
}

function applyEpubThemeStyles(rendition, themeObj, fontSizePx, lineHeight) {
  if (!rendition) return;
  try {
    const prefs = { themeObj, fontSizePx, lineHeight };
    const contents = rendition.getContents?.();
    if (Array.isArray(contents)) {
      contents.forEach((c) => applyEpubThemeToDocument(c?.document, prefs));
    }
    rendition.themes?.fontSize?.(`${fontSizePx}px`);
  } catch {}
}

export default function BookReader({ bookId, settings, onUpdateSettings }) {
  const toast = useToast();
  const navigate = useNavigate();

  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [chapterIndex, setChapterIndex] = useState(0);
  const [chapterText, setChapterText] = useState('');
  const [chapterTextLoading, setChapterTextLoading] = useState(false);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfTotalPages, setPdfTotalPages] = useState(1);
  const [pdfExtractedText, setPdfExtractedText] = useState('');
  const [pdfFallbackText, setPdfFallbackText] = useState('');

  const [zoomLevel, setZoomLevel] = useState(1.0);
  const [bookFontSize, setBookFontSize] = useState(settings?.fontSizePx || 17);

  const [showSettings, setShowSettings] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState('chapters'); // 'chapters' | 'bookmarks' | 'highlights'
  const [highlightInput, setHighlightInput] = useState('');

  const [editingMeta, setEditingMeta] = useState(false);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaAuthor, setMetaAuthor] = useState('');

  const mountedRef = useRef(true);
  const epubMountRef = useRef(null);
  const epubRenditionRef = useRef(null);
  const pdfCanvasRef = useRef(null);
  const pdfViewportWrapRef = useRef(null);
  const pdfDocRef = useRef(null);
  const pdfRenderTaskRef = useRef(null);
  const openStartedAtRef = useRef(Date.now());
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(1.0);
  const positionSaveTimerRef = useRef(null);

  const activeTheme = READER_THEMES[settings?.readerTheme] || READER_THEMES.paper;
  const effectiveFontSize = bookFontSize || settings?.fontSizePx || 17;
  const lineHeight = settings?.lineHeight || 1.7;
  const themePrefsRef = useRef({ themeObj: activeTheme, fontSizePx: effectiveFontSize, lineHeight });
  themePrefsRef.current = { themeObj: activeTheme, fontSizePx: effectiveFontSize, lineHeight };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (positionSaveTimerRef.current) clearTimeout(positionSaveTimerRef.current);
    };
  }, []);

  // Load book by route param cleanly
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setBook(null);
    pdfDocRef.current = null;

    api
      .get(`/reading/books/${bookId}`)
      .then((res) => {
        if (!active) return;
        const loaded = res.data?.data?.book;
        if (!loaded) {
          setLoadError('Book not found.');
          setLoading(false);
          return;
        }
        setBook(loaded);
        setChapterIndex(loaded.currentChapterIndex || 0);
        setPdfPage(loaded.currentPage || 1);
        setPdfTotalPages(Math.max(1, loaded.totalPages || 1));
        setZoomLevel(Number(loaded.zoomLevel) || 1.0);
        setBookFontSize(Number(loaded.fontSizePx) || settings?.fontSizePx || 17);
        setMetaTitle(loaded.title || '');
        setMetaAuthor(loaded.author || '');
        openStartedAtRef.current = Date.now();
      })
      .catch((err) => {
        if (active) setLoadError(err.response?.data?.message || 'Could not open book.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookId]);

  const queuePersistPosition = useCallback(
    (patch = {}, { includeElapsed = false } = {}) => {
      if (!book?._id) return;
      const body = { ...patch };
      if (includeElapsed) {
        const sec = Math.max(5, Math.round((Date.now() - openStartedAtRef.current) / 1000));
        openStartedAtRef.current = Date.now();
        body.addedSeconds = sec;
      }
      // Fire-and-forget: NEVER mutate active route or call setActiveBook!
      api
        .patch(`/reading/books/${book._id}/position`, body)
        .then((res) => {
          if (mountedRef.current && res.data?.data) {
            setBook((prev) => (prev && prev._id === res.data.data._id ? { ...prev, ...res.data.data } : prev));
          }
        })
        .catch(() => {});
    },
    [book?._id]
  );

  // Load TXT chapter text whenever chapterIndex changes
  useEffect(() => {
    if (!book || book.format !== 'txt') return undefined;
    let active = true;
    setChapterTextLoading(true);
    api
      .get(`/reading/books/${book._id}/chapters/${chapterIndex}/text`)
      .then((res) => {
        if (active) setChapterText(res.data?.data?.text || '');
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChapterTextLoading(false);
      });
    return () => {
      active = false;
    };
  }, [book?._id, book?.format, chapterIndex]);

  // Mount epub.js once per EPUB book
  useEffect(() => {
    if (!book || book.format !== 'epub' || !epubMountRef.current) return undefined;
    let destroyed = false;
    let bookInstance = null;

    (async () => {
      try {
        const [{ default: ePub }, fileResp] = await Promise.all([
          import('epubjs'),
          api.get(`/reading/books/${book._id}/file`, { responseType: 'arraybuffer' }),
        ]);
        if (destroyed || !epubMountRef.current) return;
        epubMountRef.current.innerHTML = '';
        bookInstance = ePub(fileResp.data);
        const rendition = bookInstance.renderTo(epubMountRef.current, {
          width: '100%',
          height: '560px',
          spread: 'none',
        });
        epubRenditionRef.current = rendition;

        // Ensure every rendered section inherits latest theme/font/lineHeight from ref
        rendition.hooks.content.register((contents) => {
          const prefs = themePrefsRef.current;
          applyEpubThemeToDocument(contents?.document, prefs);
          rendition.themes?.fontSize?.(`${prefs.fontSizePx}px`);
        });

        applyEpubThemeStyles(
          rendition,
          themePrefsRef.current.themeObj,
          themePrefsRef.current.fontSizePx,
          themePrefsRef.current.lineHeight
        );

        if (book.positionLocation) {
          await rendition.display(book.positionLocation);
        } else {
          await rendition.display();
        }

        rendition.on('relocated', (loc) => {
          if (destroyed || !mountedRef.current) return;
          const cfi = loc?.start?.cfi || '';
          const pct = Math.round((loc?.start?.percentage || 0) * 100);
          queuePersistPosition({ positionLocation: cfi, progressPct: pct });
        });
      } catch {
        const txtRes = await api
          .get(`/reading/books/${book._id}/chapters/${chapterIndex}/text`)
          .catch(() => null);
        if (!destroyed && txtRes?.data?.data?.text) {
          setChapterText(txtRes.data.data.text);
        }
      }
    })();

    return () => {
      destroyed = true;
      epubRenditionRef.current = null;
      try {
        bookInstance?.destroy?.();
      } catch {}
    };
  }, [book?._id, book?.format]);

  // Live-sync EPUB theme, fontSize, lineHeight without reloading book
  useEffect(() => {
    if (book?.format !== 'epub' || !epubRenditionRef.current) return;
    applyEpubThemeStyles(epubRenditionRef.current, activeTheme, effectiveFontSize, lineHeight);
  }, [book?.format, activeTheme.id, effectiveFontSize, lineHeight]);

  const renderPdfPage = useCallback(async (pdfDoc, pageNum, targetZoom) => {
    if (!pdfDoc || !pdfCanvasRef.current || !mountedRef.current) return;
    try {
      await pdfRenderTaskRef.current?.cancel?.();
    } catch {}

    const page = await pdfDoc.getPage(pageNum);
    if (!mountedRef.current || !pdfCanvasRef.current) return;

    const wrapWidth = pdfViewportWrapRef.current?.clientWidth || 720;
    const baseVp = page.getViewport({ scale: 1 });
    const fitScale = Math.min(1.6, Math.max(0.55, (wrapWidth - 24) / Math.max(1, baseVp.width)));
    const scale = fitScale * targetZoom;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const viewport = page.getViewport({ scale: scale * dpr });

    const canvas = pdfCanvasRef.current;
    const ctx = canvas.getContext('2d');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
    canvas.style.height = `${Math.round(viewport.height / dpr)}px`;

    const task = page.render({ canvasContext: ctx, viewport });
    pdfRenderTaskRef.current = task;
    try {
      await task.promise;
    } catch (err) {
      if (err?.name === 'RenderingCancelledException') return;
    }

    try {
      const content = await page.getTextContent();
      const text = content.items.map((it) => it.str).join(' ');
      if (mountedRef.current) setPdfExtractedText(text);
    } catch {}
  }, []);

  // Load PDF document when opening a PDF book
  useEffect(() => {
    if (!book || book.format !== 'pdf') return undefined;
    let cancelled = false;
    let loadedDoc = null;

    (async () => {
      try {
        const [pdfjsLib, fileResp] = await Promise.all([
          import('pdfjs-dist'),
          api.get(`/reading/books/${book._id}/file`, { responseType: 'arraybuffer' }),
        ]);
        if (cancelled) return;
        if (pdfjsLib.GlobalWorkerOptions) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        }
        const loadingTask = pdfjsLib.getDocument({ data: fileResp.data });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) {
          pdfDoc?.destroy?.();
          return;
        }
        loadedDoc = pdfDoc;
        pdfDocRef.current = pdfDoc;
        setPdfTotalPages(pdfDoc.numPages);
        const initialPage = Math.max(1, Math.min(pdfPage, pdfDoc.numPages));
        if (initialPage !== pdfPage) setPdfPage(initialPage);
        await renderPdfPage(pdfDoc, initialPage, zoomLevel);
      } catch {
        if (!cancelled) {
          setPdfFallbackText('Could not render PDF pages in this browser. Try re-opening or zoom reset.');
        }
      }
    })();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      try {
        pdfRenderTaskRef.current?.cancel?.();
        loadedDoc?.destroy?.();
      } catch {}
    };
  }, [book?._id, book?.format]);

  // Re-render PDF page when page or zoomLevel changes
  useEffect(() => {
    if (book?.format !== 'pdf' || !pdfDocRef.current) return;
    renderPdfPage(pdfDocRef.current, pdfPage, zoomLevel);

    if (positionSaveTimerRef.current) clearTimeout(positionSaveTimerRef.current);
    positionSaveTimerRef.current = setTimeout(() => {
      const pct = Math.min(100, Math.round((pdfPage / Math.max(1, pdfTotalPages)) * 100));
      queuePersistPosition({
        currentPage: pdfPage,
        totalPages: pdfTotalPages,
        progressPct: pct,
        positionLocation: `page:${pdfPage}`,
        zoomLevel,
      });
    }, 220);
  }, [book?.format, pdfPage, pdfTotalPages, zoomLevel, renderPdfPage]);

  const changeZoom = (nextRaw) => {
    const clamped = Math.round(Math.max(0.6, Math.min(2.5, nextRaw)) * 100) / 100;
    setZoomLevel(clamped);
    queuePersistPosition({ zoomLevel: clamped });
  };

  const changeFontSize = (nextPx) => {
    const clamped = Math.max(13, Math.min(28, Math.round(nextPx)));
    setBookFontSize(clamped);
    queuePersistPosition({ fontSizePx: clamped });
    onUpdateSettings?.({ fontSizePx: clamped });
  };

  // Desktop Ctrl+Wheel zoom on PDF surface
  const handlePdfWheel = (e) => {
    if (book?.format !== 'pdf') return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      changeZoom(zoomLevel + delta);
    }
  };

  // Mobile 2-finger pinch zoom on PDF surface
  const handlePdfTouchStart = (e) => {
    if (book?.format === 'pdf' && e.touches?.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = zoomLevel;
    }
  };

  const handlePdfTouchMove = (e) => {
    if (book?.format === 'pdf' && e.touches?.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / Math.max(20, pinchStartDistRef.current);
      const next = Math.round(Math.max(0.6, Math.min(2.5, pinchStartZoomRef.current * ratio)) * 100) / 100;
      setZoomLevel(next);
    }
  };

  const handleBackToShelf = () => {
    const sec = Math.max(5, Math.round((Date.now() - openStartedAtRef.current) / 1000));
    const patch =
      book?.format === 'pdf'
        ? {
            currentPage: pdfPage,
            totalPages: pdfTotalPages,
            progressPct: Math.min(100, Math.round((pdfPage / Math.max(1, pdfTotalPages)) * 100)),
            zoomLevel,
            addedSeconds: sec,
          }
        : {
            currentChapterIndex: chapterIndex,
            fontSizePx: effectiveFontSize,
            addedSeconds: sec,
          };
    if (book?._id) {
      api.patch(`/reading/books/${book._id}/position`, patch).catch(() => {});
    }
    navigate('/reading');
  };

  const handleAddBookmark = async () => {
    if (!book) return;
    try {
      const res = await api.post(`/reading/books/${book._id}/bookmarks`, {
        label:
          book.format === 'pdf'
            ? `Page ${pdfPage}`
            : book.chapters?.[chapterIndex]?.title || `Chapter ${chapterIndex + 1}`,
        location: book.format === 'pdf' ? `page:${pdfPage}` : `chapter:${chapterIndex}`,
        chapterIndex,
      });
      setBook((prev) =>
        prev ? { ...prev, bookmarks: [...(prev.bookmarks || []), res.data.data] } : prev
      );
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
      setBook((prev) =>
        prev ? { ...prev, highlights: [...(prev.highlights || []), res.data.data] } : prev
      );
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
      if (res.data?.data) setBook((prev) => ({ ...prev, ...res.data.data }));
      setEditingMeta(false);
      toast.success('Book details saved.');
    } catch {
      toast.error('Failed to update details.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
        Opening book...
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

  return (
    <div
      data-testid="reading-active-view"
      data-reader-theme={activeTheme.id}
      className="max-w-5xl mx-auto min-w-0 flex flex-col gap-3 pb-24 md:pb-6"
    >
      {/* Minimal Distraction-Free Top Bar */}
      <header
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
              <span>· {book.progressPct || 0}%</span>
              <Pencil className="w-2.5 h-2.5 shrink-0 opacity-75" />
            </button>
          </div>
        </div>

        {/* Right Chrome Cluster: Compact Streak + Contents + Bookmark + Settings Gear */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            data-testid="reader-streak-indicator"
            title={`${settings?.streakDays || 0} day reading streak`}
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
        </div>

        {/* Settings Popover Panel */}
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

            {/* Zoom for PDF / Text Size for EPUB & TXT (Persisted Per Book) */}
            {book.format === 'pdf' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Page Zoom</span>
                  <span className="font-mono tabular-nums" style={{ color: activeTheme.mutedColor }}>
                    {Math.round(zoomLevel * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="pdf-zoom-out"
                    onClick={() => changeZoom(zoomLevel - 0.15)}
                    className="flex-1 min-h-[40px] rounded-[10px] border text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                    style={{ borderColor: activeTheme.borderColor, backgroundColor: activeTheme.chromeBg }}
                    aria-label="Zoom out"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="pdf-zoom-reset"
                    onClick={() => changeZoom(1.0)}
                    className="min-h-[40px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ borderColor: activeTheme.borderColor, backgroundColor: activeTheme.chromeBg }}
                    aria-label="Reset zoom"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Fit</span>
                  </button>
                  <button
                    type="button"
                    data-testid="pdf-zoom-in"
                    onClick={() => changeZoom(zoomLevel + 0.15)}
                    className="flex-1 min-h-[40px] rounded-[10px] border text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                    style={{ borderColor: activeTheme.borderColor, backgroundColor: activeTheme.chromeBg }}
                    aria-label="Zoom in"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Text Size</span>
                    <span className="font-mono tabular-nums" style={{ color: activeTheme.mutedColor }}>
                      {effectiveFontSize}px
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="font-size-down"
                      onClick={() => changeFontSize(effectiveFontSize - 1)}
                      className="flex-1 min-h-[40px] rounded-[10px] border text-xs font-bold cursor-pointer"
                      style={{ borderColor: activeTheme.borderColor, backgroundColor: activeTheme.chromeBg }}
                    >
                      A-
                    </button>
                    <button
                      type="button"
                      data-testid="font-size-up"
                      onClick={() => changeFontSize(effectiveFontSize + 1)}
                      className="flex-1 min-h-[40px] rounded-[10px] border text-xs font-bold cursor-pointer"
                      style={{ borderColor: activeTheme.borderColor, backgroundColor: activeTheme.chromeBg }}
                    >
                      A+
                    </button>
                  </div>
                </div>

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
              </>
            )}
          </div>
        )}
      </header>

      {/* Slide-down Contents, Bookmarks & Highlights Drawer */}
      {showDrawer && (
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
                  onClick={() => {
                    setChapterIndex(ch.index);
                    if (book.format === 'pdf') {
                      const approxPage = Math.max(
                        1,
                        Math.min(pdfTotalPages, ch.index * 12 + 1)
                      );
                      setPdfPage(approxPage);
                    }
                    queuePersistPosition({ currentChapterIndex: ch.index });
                    setShowDrawer(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-[8px] text-xs flex items-center justify-between cursor-pointer"
                  style={{
                    backgroundColor:
                      chapterIndex === ch.index ? activeTheme.surfaceBg : 'transparent',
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
                    onClick={() => {
                      if (book.format === 'pdf' && /^page:(\d+)/.test(b.location || '')) {
                        setPdfPage(Number(RegExp.$1));
                      } else if (Number.isInteger(b.chapterIndex)) {
                        setChapterIndex(b.chapterIndex);
                      }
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

      {/* Distraction-Free Reading Surface */}
      <main
        ref={pdfViewportWrapRef}
        onWheel={handlePdfWheel}
        onTouchStart={handlePdfTouchStart}
        onTouchMove={handlePdfTouchMove}
        data-testid="reader-surface"
        className="rounded-[16px] border min-h-[540px] p-4 sm:p-8 transition-colors overflow-x-auto"
        style={{
          backgroundColor: activeTheme.surfaceBg,
          borderColor: activeTheme.borderColor,
          color: activeTheme.textColor,
          fontSize: `${effectiveFontSize}px`,
          lineHeight,
        }}
      >
        {book.format === 'epub' && (
          <div
            ref={epubMountRef}
            data-testid="epub-render-container"
            className="w-full min-h-[520px] rounded-[10px] overflow-hidden"
            style={{ backgroundColor: activeTheme.surfaceBg }}
          />
        )}

        {book.format === 'pdf' && (
          <div className="flex flex-col items-center justify-center min-h-[500px]">
            {pdfFallbackText ? (
              <p className="text-sm">{pdfFallbackText}</p>
            ) : (
              <canvas
                ref={pdfCanvasRef}
                data-testid="pdf-render-canvas"
                className="mx-auto rounded-[6px] shadow-sm transition-[filter] duration-200"
                style={{ filter: activeTheme.canvasFilter }}
              />
            )}
          </div>
        )}

        {book.format === 'txt' && (
          <article
            data-testid="txt-render-article"
            className="max-w-[68ch] mx-auto whitespace-pre-wrap font-serif"
            style={{ color: activeTheme.textColor }}
          >
            <h2 className="font-display text-xl sm:text-2xl font-bold mb-5">
              {book.chapters?.[chapterIndex]?.title || `Chapter ${chapterIndex + 1}`}
            </h2>
            {chapterTextLoading ? 'Loading chapter...' : chapterText || 'Empty chapter text.'}
          </article>
        )}
      </main>

      {/* Clean Minimal Bottom Navigation + Finish Chapter Bar */}
      <footer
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
                onClick={() => epubRenditionRef.current?.prev?.()}
                className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </button>
              <button
                type="button"
                onClick={() => epubRenditionRef.current?.next?.()}
                className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                disabled={pdfPage <= 1}
                onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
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
                Page {pdfPage} / {pdfTotalPages}
              </span>
              <button
                type="button"
                data-testid="pdf-next-page"
                disabled={pdfPage >= pdfTotalPages}
                onClick={() => setPdfPage((p) => Math.min(pdfTotalPages, p + 1))}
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
                disabled={chapterIndex <= 0}
                onClick={() => {
                  const prev = Math.max(0, chapterIndex - 1);
                  setChapterIndex(prev);
                  queuePersistPosition({ currentChapterIndex: prev });
                }}
                className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
              >
                <ChevronLeft className="w-4 h-4" /> Prev Ch.
              </button>
              <span className="text-xs font-mono tabular-nums px-2" style={{ color: activeTheme.mutedColor }}>
                Ch. {chapterIndex + 1} / {totalChapters}
              </span>
              <button
                type="button"
                disabled={chapterIndex >= totalChapters - 1}
                onClick={() => {
                  const next = Math.min(totalChapters - 1, chapterIndex + 1);
                  setChapterIndex(next);
                  queuePersistPosition({ currentChapterIndex: next });
                }}
                className="min-h-[38px] px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: activeTheme.surfaceBg, borderColor: activeTheme.borderColor }}
              >
                Next Ch. <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          data-testid="finish-chapter-btn"
          onClick={() =>
            navigate(`/reading/${book._id}/study/${chapterIndex}`, {
              state: {
                suppliedChapterText: book.format === 'pdf' ? pdfExtractedText : chapterText,
              },
            })
          }
          className="min-h-[40px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>Finish Chapter</span>
        </button>
      </footer>

      {/* Quick Metadata Edit Modal inside Reader */}
      {editingMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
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
