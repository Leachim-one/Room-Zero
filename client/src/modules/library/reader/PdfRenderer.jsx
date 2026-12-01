import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import api from '../../../api/axios';
import { getCachedBookFile } from '../readingCache';

const PdfRenderer = forwardRef(function PdfRenderer(
  {
    book,
    activeTheme,
    zoomLevel,
    isFullPage,
    onProgressUpdate,
    onChapterChange,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onReady,
    onPageStateChange,
    onNavStateChange,
  },
  ref
) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const pdfDocRef = useRef(null);
  const renderTaskRef = useRef(null);
  const pageRef = useRef(Math.max(1, book?.currentPage || 1));
  const totalPagesRef = useRef(Math.max(1, book?.totalPages || 1));
  const extractedTextRef = useRef('');
  const pinchStartDistRef = useRef(null);
  const pinchBaseZoomRef = useRef(zoomLevel || 1);
  const zoomRef = useRef(zoomLevel || 1);
  zoomRef.current = zoomLevel || 1;

  const [pdfPage, setPdfPage] = useState(Math.max(1, book?.currentPage || 1));
  const [pdfTotalPages, setPdfTotalPages] = useState(Math.max(1, book?.totalPages || 1));
  const [fallbackError, setFallbackError] = useState('');
  const [rendering, setRendering] = useState(true);

  const handlersRef = useRef({
    onProgressUpdate,
    onChapterChange,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onReady,
    onPageStateChange,
    onNavStateChange,
  });
  handlersRef.current = {
    onProgressUpdate,
    onChapterChange,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onReady,
    onPageStateChange,
    onNavStateChange,
  };

  pageRef.current = pdfPage;
  totalPagesRef.current = pdfTotalPages;

  const computeChapterForPage = useCallback(
    (pageNum, total) => {
      const chCount = Math.max(1, book?.chapters?.length || 1);
      const pagesPerCh = Math.max(1, Math.ceil(Math.max(1, total) / chCount));
      return Math.min(chCount - 1, Math.max(0, Math.floor((pageNum - 1) / pagesPerCh)));
    },
    [book?.chapters?.length]
  );

  const renderPage = useCallback(async (pdfDoc, pageNum, targetZoom) => {
    if (!pdfDoc || !canvasRef.current) return;
    try {
      await renderTaskRef.current?.cancel?.();
    } catch {}

    const page = await pdfDoc.getPage(pageNum);
    if (!canvasRef.current) return;

    const wrapWidth = wrapRef.current?.clientWidth || (isFullPage ? window.innerWidth - 32 : 720);
    const baseVp = page.getViewport({ scale: 1 });
    const maxFit = isFullPage ? 2.1 : 1.65;
    const fitScale = Math.min(maxFit, Math.max(0.55, (wrapWidth - 16) / Math.max(1, baseVp.width)));
    const scale = fitScale * targetZoom;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const viewport = page.getViewport({ scale: scale * dpr });

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
    canvas.style.height = `${Math.round(viewport.height / dpr)}px`;

    const task = page.render({ canvasContext: ctx, viewport });
    renderTaskRef.current = task;
    try {
      await task.promise;
    } catch (err) {
      if (err?.name === 'RenderingCancelledException') return;
    }

    try {
      const content = await page.getTextContent();
      extractedTextRef.current = content.items.map((it) => it.str).join(' ');
    } catch {}

    // Prefetch adjacent page so Next Page renders without page parse latency
    if (pageNum + 1 <= pdfDoc.numPages) {
      pdfDoc.getPage(pageNum + 1).catch(() => {});
    }
  }, [isFullPage]);

  const goToPage = useCallback(
    (targetPage) => {
      const total = totalPagesRef.current;
      const clamped = Math.max(1, Math.min(total, Number(targetPage) || 1));
      setPdfPage(clamped);
      const chIdx = computeChapterForPage(clamped, total);
      const pct = Math.min(100, Math.round((clamped / Math.max(1, total)) * 100));
      handlersRef.current.onChapterChange?.(chIdx);
      handlersRef.current.onPageStateChange?.({ page: clamped, totalPages: total });
      handlersRef.current.onNavStateChange?.({
        canPrev: clamped > 1,
        canNext: clamped < total,
        label: `Page ${clamped} / ${total}`,
      });
      handlersRef.current.onProgressUpdate?.({
        currentPage: clamped,
        totalPages: total,
        currentChapterIndex: chIdx,
        progressPct: pct,
        positionLocation: `page:${clamped}`,
      });
    },
    [computeChapterForPage]
  );

  useImperativeHandle(ref, () => ({
    prev: () => goToPage(pageRef.current - 1),
    next: () => goToPage(pageRef.current + 1),
    goToChapter: (chOrIndex) => {
      const idx = typeof chOrIndex === 'number' ? chOrIndex : chOrIndex?.index ?? 0;
      const chCount = Math.max(1, book?.chapters?.length || 1);
      const pagesPerCh = Math.max(1, Math.ceil(totalPagesRef.current / chCount));
      goToPage(Math.min(totalPagesRef.current, idx * pagesPerCh + 1));
    },
    goToLocation: (bm) => {
      if (/^page:(\d+)/.test(bm?.location || '')) {
        goToPage(Number(RegExp.$1));
      } else if (Number.isInteger(bm?.chapterIndex)) {
        const chCount = Math.max(1, book?.chapters?.length || 1);
        const pagesPerCh = Math.max(1, Math.ceil(totalPagesRef.current / chCount));
        goToPage(bm.chapterIndex * pagesPerCh + 1);
      }
    },
    getBookmarkSnapshot: () => ({
      label: `Page ${pageRef.current}`,
      location: `page:${pageRef.current}`,
      chapterIndex: computeChapterForPage(pageRef.current, totalPagesRef.current),
    }),
    getCurrentChapterText: async () => extractedTextRef.current || '',
  }));

  // Load PDF once per book._id via IndexedDB file cache
  useEffect(() => {
    if (!book?._id) return undefined;
    let cancelled = false;
    let loadedDoc = null;

    (async () => {
      try {
        setRendering(true);
        const [pdfjsLib, buf] = await Promise.all([
          import('pdfjs-dist'),
          getCachedBookFile(book._id, book.storageKey, async () => {
            const resp = await api.get(`/reading/books/${book._id}/file`, { responseType: 'arraybuffer' });
            return resp.data;
          }),
        ]);
        if (cancelled) return;
        if (pdfjsLib.GlobalWorkerOptions) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        }
        const pdfDoc = await pdfjsLib.getDocument({ data: buf.slice(0) }).promise;
        if (cancelled) {
          pdfDoc?.destroy?.();
          return;
        }
        loadedDoc = pdfDoc;
        pdfDocRef.current = pdfDoc;
        totalPagesRef.current = pdfDoc.numPages;
        setPdfTotalPages(pdfDoc.numPages);
        const initialPage = Math.max(1, Math.min(pageRef.current, pdfDoc.numPages));
        setPdfPage(initialPage);
        handlersRef.current.onPageStateChange?.({ page: initialPage, totalPages: pdfDoc.numPages });
        handlersRef.current.onNavStateChange?.({
          canPrev: initialPage > 1,
          canNext: initialPage < pdfDoc.numPages,
          label: `Page ${initialPage} / ${pdfDoc.numPages}`,
        });
        handlersRef.current.onChapterChange?.(computeChapterForPage(initialPage, pdfDoc.numPages));
        await renderPage(pdfDoc, initialPage, zoomRef.current);
        if (!cancelled) {
          setRendering(false);
          handlersRef.current.onReady?.();
        }
      } catch {
        if (!cancelled) {
          setRendering(false);
          setFallbackError('Could not render PDF pages in this browser.');
        }
      }
    })();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      try {
        renderTaskRef.current?.cancel?.();
        loadedDoc?.destroy?.();
      } catch {}
    };
  }, [book?._id]);

  // Re-render page when pdfPage, zoomLevel, or Full-Page container width changes
  useEffect(() => {
    if (!pdfDocRef.current) return;
    renderPage(pdfDocRef.current, pdfPage, zoomLevel);
  }, [pdfPage, zoomLevel, isFullPage, renderPage]);

  // Refit canvas smoothly when container resizes
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let timer = null;
    const ro = new ResizeObserver(() => {
      if (!pdfDocRef.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        renderPage(pdfDocRef.current, pageRef.current, zoomRef.current);
      }, 80);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [renderPage]);

  const handleWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      handlersRef.current.onZoomDelta?.(e.deltaY < 0 ? 0.12 : -0.12);
    }
  };

  const handleTouchStart = (e) => {
    if (e.touches?.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchBaseZoomRef.current = zoomRef.current;
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches?.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / Math.max(20, pinchStartDistRef.current);
      pinchStartDistRef.current = dist;
      if (Math.abs(ratio - 1) > 0.01) {
        handlersRef.current.onPinchZoom?.(ratio);
      }
    }
  };

  const handleTouchEnd = () => {
    if (pinchStartDistRef.current) {
      pinchStartDistRef.current = null;
      handlersRef.current.onPinchEnd?.();
    }
  };

  return (
    <div
      ref={wrapRef}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`w-full flex flex-col items-center justify-center relative ${
        isFullPage ? 'min-h-[calc(100dvh-2rem)]' : 'min-h-[500px]'
      }`}
    >
      {rendering && (
        <div
          className="w-[min(90%,540px)] h-[460px] rounded-[8px] animate-pulse bg-current opacity-10"
          aria-hidden="true"
        />
      )}
      {fallbackError ? (
        <p className="text-sm">{fallbackError}</p>
      ) : (
        <canvas
          ref={canvasRef}
          data-testid="pdf-render-canvas"
          className={`mx-auto rounded-[6px] shadow-sm transition-[filter] duration-200 ${
            rendering ? 'hidden' : 'block'
          }`}
          style={{ filter: activeTheme.canvasFilter }}
        />
      )}
    </div>
  );
});

export default React.memo(PdfRenderer);
