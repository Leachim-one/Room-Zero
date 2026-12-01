import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import api from '../../../api/axios';
import {
  getCachedBookFile,
  getCachedChapterText,
  getCachedEpubLocations,
  setCachedEpubLocations,
} from '../readingCache';

function normalizeHrefPath(href = '') {
  try {
    return decodeURIComponent(String(href || '').split('#')[0])
      .replace(/^\/+/, '')
      .replace(/^\.\//, '')
      .toLowerCase();
  } catch {
    return String(href || '').split('#')[0].toLowerCase();
  }
}

function findChapterIndexForHref(chapters = [], targetHref = '', spineIdx = 0) {
  const norm = normalizeHrefPath(targetHref);
  if (!norm || chapters.length === 0) {
    return Math.max(0, Math.min(chapters.length - 1, Number(spineIdx) || 0));
  }
  const base = norm.split('/').pop();
  const exact = chapters.findIndex((c) => {
    const cNorm = normalizeHrefPath(c.href);
    return cNorm && (cNorm === norm || cNorm.endsWith(`/${norm}`) || norm.endsWith(`/${cNorm}`));
  });
  if (exact >= 0) return exact;
  if (base) {
    const byBase = chapters.findIndex((c) => normalizeHrefPath(c.href).split('/').pop() === base);
    if (byBase >= 0) return byBase;
  }
  return Math.max(0, Math.min(chapters.length - 1, Number(spineIdx) || 0));
}

function buildEpubThemeCss(themeObj, fontSizePx, lineHeight) {
  return `
    html, body {
      background-color: ${themeObj.surfaceBg} !important;
      color: ${themeObj.textColor} !important;
      font-size: ${fontSizePx}px !important;
      line-height: ${lineHeight} !important;
      padding-top: 12px !important;
      padding-bottom: 24px !important;
    }
    p, div, span, li, blockquote, dd, dt, section, article, em, strong, i, b, small {
      color: ${themeObj.textColor} !important;
      background-color: transparent !important;
      font-size: inherit !important;
      line-height: ${lineHeight} !important;
    }
    h1 { color: ${themeObj.textColor} !important; font-size: 1.55em !important; line-height: 1.28 !important; }
    h2 { color: ${themeObj.textColor} !important; font-size: 1.32em !important; line-height: 1.32 !important; }
    h3, h4, h5, h6 { color: ${themeObj.textColor} !important; font-size: 1.12em !important; line-height: 1.35 !important; }
    a, a * { color: ${themeObj.linkColor} !important; }
    img, svg, figure {
      max-width: 100% !important;
      height: auto !important;
      opacity: ${themeObj.id === 'night' ? '0.9' : '1'};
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
      doc.documentElement.style.setProperty('font-size', `${fontSizePx}px`, 'important');
    }
    if (doc.body) {
      doc.body.style.setProperty('background-color', themeObj.surfaceBg, 'important');
      doc.body.style.setProperty('color', themeObj.textColor, 'important');
      doc.body.style.setProperty('font-size', `${fontSizePx}px`, 'important');
      doc.body.style.setProperty('line-height', String(lineHeight), 'important');
    }
  } catch {}
}

function computeHeightForWrap(wrapEl, isFullPage) {
  if (isFullPage) {
    return Math.max(360, (wrapEl?.clientHeight || window.innerHeight) - 8);
  }
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  return Math.max(460, Math.min(720, Math.round(vh * 0.68)));
}

const EpubRenderer = forwardRef(function EpubRenderer(
  {
    book,
    activeTheme,
    zoomLevel,
    lineHeight,
    isFullPage,
    onProgressUpdate,
    onChapterChange,
    onChaptersResolved,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onShortcutKey,
    onSwipeTurn,
    onNavStateChange,
    onUserActivity,
    onReady,
  },
  ref
) {
  const containerRef = useRef(null);
  const renditionRef = useRef(null);
  const bookInstanceRef = useRef(null);
  const locationsReadyRef = useRef(false);
  const currentCfiRef = useRef(book?.positionLocation || '');
  const chapterIndexRef = useRef(book?.currentChapterIndex || 0);
  const progressPctRef = useRef(book?.progressPct || 0);
  const chaptersRef = useRef(book?.chapters || []);
  const pinchDistRef = useRef(null);
  const swipeStartRef = useRef(null);

  const [fallbackText, setFallbackText] = useState('');
  const [rendering, setRendering] = useState(true);

  const fontSizePx = Math.max(12, Math.min(43, Math.round(17 * (zoomLevel || 1))));
  const prefsRef = useRef({ themeObj: activeTheme, fontSizePx, lineHeight });
  prefsRef.current = { themeObj: activeTheme, fontSizePx, lineHeight };

  const handlersRef = useRef({
    onProgressUpdate,
    onChapterChange,
    onChaptersResolved,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onShortcutKey,
    onSwipeTurn,
    onNavStateChange,
    onUserActivity,
    onReady,
  });
  handlersRef.current = {
    onProgressUpdate,
    onChapterChange,
    onChaptersResolved,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onShortcutKey,
    onSwipeTurn,
    onNavStateChange,
    onUserActivity,
    onReady,
  };

  useEffect(() => {
    if (Array.isArray(book?.chapters) && book.chapters.length > 0) {
      chaptersRef.current = book.chapters;
    }
  }, [book?.chapters]);

  const resolveDisplayTarget = (targetHref, fallbackIndex = 0) => {
    const spineItems = bookInstanceRef.current?.spine?.spineItems || [];
    const normTarget = normalizeHrefPath(targetHref);
    if (normTarget && spineItems.length > 0) {
      const targetBase = normTarget.split('/').pop();
      const found =
        spineItems.find((it) => {
          const ih = normalizeHrefPath(it.href);
          return ih === normTarget || ih.endsWith(`/${normTarget}`) || normTarget.endsWith(`/${ih}`);
        }) ||
        (targetBase
          ? spineItems.find((it) => normalizeHrefPath(it.href).split('/').pop() === targetBase)
          : null);
      if (found) return found.href;
    }
    if (spineItems[fallbackIndex]?.href) return spineItems[fallbackIndex].href;
    return targetHref || undefined;
  };

  useImperativeHandle(ref, () => ({
    prev: () => renditionRef.current?.prev?.(),
    next: () => renditionRef.current?.next?.(),
    goToChapter: async (chapterOrIndex) => {
      const idx = typeof chapterOrIndex === 'number' ? chapterOrIndex : chapterOrIndex?.index ?? 0;
      const ch = typeof chapterOrIndex === 'object' ? chapterOrIndex : chaptersRef.current[idx];
      const target = resolveDisplayTarget(ch?.href, idx);
      if (renditionRef.current && target) {
        await renditionRef.current.display(target);
        chapterIndexRef.current = idx;
        handlersRef.current.onChapterChange?.(idx);
      }
    },
    goToLocation: async (bm) => {
      if (!renditionRef.current) return;
      if (bm?.location && String(bm.location).startsWith('epubcfi(')) {
        await renditionRef.current.display(bm.location);
        return;
      }
      const idx = Number(bm?.chapterIndex) || 0;
      const target = resolveDisplayTarget(chaptersRef.current[idx]?.href, idx);
      if (target) await renditionRef.current.display(target);
    },
    getBookmarkSnapshot: () => {
      const idx = chapterIndexRef.current || 0;
      const title = chaptersRef.current[idx]?.title || `Chapter ${idx + 1}`;
      return {
        label: `${title} · ${progressPctRef.current || 0}%`.slice(0, 120),
        location: currentCfiRef.current || `chapter:${idx}`,
        chapterIndex: idx,
      };
    },
    getCurrentChapterText: async () => {
      try {
        const contents = renditionRef.current?.getContents?.();
        const iframeText = contents?.[0]?.document?.body?.innerText?.trim();
        if (iframeText && iframeText.length >= 80) return iframeText.slice(0, 14000);
      } catch {}
      try {
        return await getCachedChapterText(book._id, chapterIndexRef.current, async () => {
          const res = await api.get(`/reading/books/${book._id}/chapters/${chapterIndexRef.current}/text`);
          return res.data?.data?.text || '';
        });
      } catch {
        return '';
      }
    },
  }));

  // Mount epub.js ONCE per book._id
  useEffect(() => {
    if (!book?._id || !containerRef.current) return undefined;
    let destroyed = false;
    let bookInstance = null;

    (async () => {
      try {
        setRendering(true);
        const [{ default: ePub }, buf] = await Promise.all([
          import('epubjs'),
          getCachedBookFile(book._id, book.storageKey, async () => {
            const resp = await api.get(`/reading/books/${book._id}/file`, { responseType: 'arraybuffer' });
            return resp.data;
          }),
        ]);
        if (destroyed || !containerRef.current) return;

        containerRef.current.innerHTML = '';
        bookInstance = ePub(buf.slice(0));
        bookInstanceRef.current = bookInstance;

        const initialH = computeHeightForWrap(containerRef.current, isFullPage);
        const rendition = bookInstance.renderTo(containerRef.current, {
          width: '100%',
          height: `${initialH}px`,
          spread: 'none',
          flow: 'paginated',
        });
        renditionRef.current = rendition;

        // Track mount count on DOM for regression assertions (must remain 1 across Full-Page & Zoom toggles)
        containerRef.current.dataset.mountCount = String(
          (Number(containerRef.current.dataset.mountCount) || 0) + 1
        );

        const attachIframeInteractions = (contents) => {
          const doc = contents?.document;
          if (!doc) return;
          applyEpubThemeToDocument(doc, prefsRef.current);

          if (doc.dataset?.rzBound === '1') return;
          if (doc.documentElement) doc.documentElement.dataset.rzBound = '1';

          const onWheel = (e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              handlersRef.current.onZoomDelta?.(e.deltaY < 0 ? 0.12 : -0.12);
            }
          };
          const onTouchStart = (e) => {
            handlersRef.current.onUserActivity?.();
            if (e.touches?.length === 2) {
              swipeStartRef.current = null;
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              pinchDistRef.current = Math.hypot(dx, dy);
            } else if (e.touches?.length === 1) {
              const t = e.touches[0];
              swipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
            }
          };
          const onTouchMove = (e) => {
            if (e.touches?.length !== 1) {
              swipeStartRef.current = null;
            }
            if (e.touches?.length === 2 && pinchDistRef.current) {
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              const dist = Math.hypot(dx, dy);
              const ratio = dist / Math.max(20, pinchDistRef.current);
              pinchDistRef.current = dist;
              if (Math.abs(ratio - 1) > 0.01) {
                handlersRef.current.onPinchZoom?.(ratio);
              }
            }
          };
          const onTouchEnd = (e) => {
            if (pinchDistRef.current) {
              pinchDistRef.current = null;
              swipeStartRef.current = null;
              handlersRef.current.onPinchEnd?.();
              return;
            }
            const start = swipeStartRef.current;
            swipeStartRef.current = null;
            if (!start) return;
            const sel = doc.getSelection?.()?.toString?.() || '';
            if (sel.trim().length > 0) return;
            const t = e.changedTouches?.[0];
            if (!t) return;
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            const dt = Date.now() - start.time;
            if (dt <= 600 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              handlersRef.current.onSwipeTurn?.(dx < 0 ? 'next' : 'prev');
            }
          };
          const onKeyDown = (e) => {
            handlersRef.current.onShortcutKey?.(e);
          };
          const onActivity = () => handlersRef.current.onUserActivity?.();

          doc.addEventListener('wheel', onWheel, { passive: false });
          doc.addEventListener('touchstart', onTouchStart, { passive: true });
          doc.addEventListener('touchmove', onTouchMove, { passive: true });
          doc.addEventListener('touchend', onTouchEnd, { passive: true });
          doc.addEventListener('mousemove', onActivity, { passive: true });
          doc.addEventListener('pointerdown', onActivity, { passive: true });
          doc.addEventListener('keydown', onKeyDown);
        };

        rendition.hooks.content.register(attachIframeInteractions);

        const lastNavMetaRef = { dispPage: 1, dispTotal: 1, canPrev: false, canNext: true };

        const emitEpubNavState = (chIdx, pctVal) => {
          const chTotal = Math.max(1, chaptersRef.current.length);
          const { dispPage, dispTotal, canPrev, canNext } = lastNavMetaRef;
          handlersRef.current.onNavStateChange?.({
            canPrev,
            canNext,
            label: `Ch. ${chIdx + 1}/${chTotal} · p. ${dispPage}/${dispTotal} · ${pctVal}%`,
          });
        };

        const handleRelocated = (loc) => {
          if (destroyed) return;
          const cfi = loc?.start?.cfi || '';
          if (cfi) currentCfiRef.current = cfi;

          const spineItems = bookInstance.spine?.spineItems || [];
          const spineIdx = Number(loc?.start?.index ?? 0);
          const resolvedChIdx = findChapterIndexForHref(chaptersRef.current, loc?.start?.href, spineIdx);
          chapterIndexRef.current = resolvedChIdx;
          handlersRef.current.onChapterChange?.(resolvedChIdx);

          const dispPage = Math.max(1, Number(loc?.start?.displayed?.page) || 1);
          const dispTotal = Math.max(1, Number(loc?.start?.displayed?.total) || 1);
          const canPrev = !Boolean(loc?.atStart || (spineIdx === 0 && dispPage <= 1));
          const canNext = !Boolean(
            loc?.atEnd || (spineItems.length > 0 && spineIdx >= spineItems.length - 1 && dispPage >= dispTotal)
          );
          lastNavMetaRef.dispPage = dispPage;
          lastNavMetaRef.dispTotal = dispTotal;
          lastNavMetaRef.canPrev = canPrev;
          lastNavMetaRef.canNext = canNext;

          let pct = 0;
          if (locationsReadyRef.current && bookInstance.locations?.length?.() > 0 && cfi) {
            const raw = bookInstance.locations.percentageFromCfi(cfi);
            if (Number.isFinite(raw)) pct = Math.max(0, Math.min(100, Math.round(raw * 100)));
          } else if (spineItems.length > 0) {
            const frac = (spineIdx + (dispPage - 1) / dispTotal) / spineItems.length;
            pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
          }
          progressPctRef.current = pct;
          emitEpubNavState(resolvedChIdx, pct);
          handlersRef.current.onProgressUpdate?.({
            positionLocation: cfi,
            currentChapterIndex: resolvedChIdx,
            progressPct: pct,
          });
        };

        rendition.on('relocated', handleRelocated);

        const initialTarget =
          book.positionLocation && String(book.positionLocation).startsWith('epubcfi(')
            ? book.positionLocation
            : undefined;
        await rendition.display(initialTarget);
        if (destroyed) return;
        setRendering(false);
        handlersRef.current.onReady?.();

        // Background metadata/TOC & locations setup (non-blocking for first paint)
        bookInstance.ready.then(async () => {
          if (destroyed) return;
          try {
            const nav = await bookInstance.loaded?.navigation;
            const toc = nav?.toc || [];
            if (toc.length > 0 && chaptersRef.current.length > 0) {
              // Ensure chapters that lack href or have generic labels get matched cleanly
              const enriched = chaptersRef.current.map((ch) => ({ ...ch }));
              toc.forEach((entry, i) => {
                const matchIdx = findChapterIndexForHref(enriched, entry.href, i);
                if (enriched[matchIdx] && entry.label) {
                  if (/^chapter\s+\d+$/i.test(enriched[matchIdx].title)) {
                    enriched[matchIdx].title = entry.label.trim().slice(0, 120);
                  }
                  if (!enriched[matchIdx].href && entry.href) {
                    enriched[matchIdx].href = entry.href;
                  }
                }
              });
              chaptersRef.current = enriched;
              handlersRef.current.onChaptersResolved?.(enriched);
            }
          } catch {}

          // Load cached locations or generate asynchronously after paint
          try {
            const cachedLoc = await getCachedEpubLocations(book._id, book.storageKey);
            if (destroyed) return;
            if (cachedLoc) {
              bookInstance.locations.load(cachedLoc);
              locationsReadyRef.current = true;
              if (currentCfiRef.current) {
                const raw = bookInstance.locations.percentageFromCfi(currentCfiRef.current);
                if (Number.isFinite(raw)) {
                  const exactPct = Math.max(0, Math.min(100, Math.round(raw * 100)));
                  progressPctRef.current = exactPct;
                  emitEpubNavState(chapterIndexRef.current, exactPct);
                  handlersRef.current.onProgressUpdate?.({
                    positionLocation: currentCfiRef.current,
                    currentChapterIndex: chapterIndexRef.current,
                    progressPct: exactPct,
                  });
                }
              }
            } else {
              setTimeout(async () => {
                if (destroyed) return;
                try {
                  await bookInstance.locations.generate(1200);
                  if (destroyed) return;
                  locationsReadyRef.current = true;
                  const saved = bookInstance.locations.save();
                  setCachedEpubLocations(book._id, book.storageKey, saved).catch(() => {});
                  if (currentCfiRef.current) {
                    const raw = bookInstance.locations.percentageFromCfi(currentCfiRef.current);
                    if (Number.isFinite(raw)) {
                      const exactPct = Math.max(0, Math.min(100, Math.round(raw * 100)));
                      progressPctRef.current = exactPct;
                      emitEpubNavState(chapterIndexRef.current, exactPct);
                      handlersRef.current.onProgressUpdate?.({
                        positionLocation: currentCfiRef.current,
                        currentChapterIndex: chapterIndexRef.current,
                        progressPct: exactPct,
                      });
                    }
                  }
                } catch {}
              }, 350);
            }
          } catch {}
        });
      } catch {
        setRendering(false);
        const text = await getCachedChapterText(book._id, book.currentChapterIndex || 0, async () => {
          const r = await api
            .get(`/reading/books/${book._id}/chapters/${book.currentChapterIndex || 0}/text`)
            .catch(() => null);
          return r?.data?.data?.text || '';
        });
        if (!destroyed) setFallbackText(text || 'Unable to display this EPUB in browser.');
      }
    })();

    return () => {
      destroyed = true;
      renditionRef.current = null;
      bookInstanceRef.current = null;
      locationsReadyRef.current = false;
      try {
        bookInstance?.destroy?.();
      } catch {}
    };
  }, [book?._id]);

  const prevLayoutRef = useRef({ fontSizePx, lineHeight });

  // Re-apply theme, zoom scale (font-size) and lineHeight live WITHOUT reloading, preserving CFI position
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    const layoutChanged =
      prevLayoutRef.current.fontSizePx !== fontSizePx ||
      prevLayoutRef.current.lineHeight !== lineHeight;
    prevLayoutRef.current = { fontSizePx, lineHeight };

    let anchorCfi = currentCfiRef.current;
    if (layoutChanged) {
      try {
        const liveCfi = rendition.currentLocation?.()?.start?.cfi;
        if (liveCfi) anchorCfi = liveCfi;
      } catch {}
    }

    const contents = rendition.getContents?.();
    if (Array.isArray(contents)) {
      contents.forEach((c) => applyEpubThemeToDocument(c?.document, prefsRef.current));
    }
    try {
      rendition.themes?.fontSize?.(`${fontSizePx}px`);
    } catch {}

    if (layoutChanged && anchorCfi) {
      const t = setTimeout(() => {
        try {
          renditionRef.current?.display?.(anchorCfi);
        } catch {}
      }, 40);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [activeTheme.id, fontSizePx, lineHeight]);

  // Smoothly resize EPUB rendition when Full-Page toggles or viewport changes, keeping CFI position
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let timer = null;
    const ro = new ResizeObserver(() => {
      if (!renditionRef.current || !containerRef.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const rendition = renditionRef.current;
        if (!rendition || !containerRef.current) return;
        let anchorCfi = currentCfiRef.current;
        try {
          const liveCfi = rendition.currentLocation?.()?.start?.cfi;
          if (liveCfi) anchorCfi = liveCfi;
        } catch {}
        const w = Math.max(280, containerRef.current.clientWidth);
        const h = computeHeightForWrap(containerRef.current, isFullPage);
        try {
          rendition.resize(w, h);
          if (anchorCfi) {
            setTimeout(() => renditionRef.current?.display?.(anchorCfi), 30);
          }
        } catch {}
      }, 60);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [isFullPage]);

  if (fallbackText) {
    return (
      <article
        data-testid="txt-render-article"
        className="max-w-[68ch] mx-auto whitespace-pre-wrap font-serif py-2"
        style={{ color: activeTheme.textColor, fontSize: `${fontSizePx}px`, lineHeight }}
      >
        {fallbackText}
      </article>
    );
  }

  return (
    <div className={`w-full relative ${isFullPage ? 'flex-1 h-full flex items-center justify-center' : ''}`}>
      {rendering && (
        <div
          className="absolute inset-0 flex flex-col gap-3 p-6 animate-pulse pointer-events-none"
          aria-hidden="true"
        >
          <div className="h-5 w-1/3 rounded bg-current opacity-15" />
          <div className="h-3.5 w-full rounded bg-current opacity-10" />
          <div className="h-3.5 w-11/12 rounded bg-current opacity-10" />
          <div className="h-3.5 w-4/5 rounded bg-current opacity-10" />
        </div>
      )}
      <div
        ref={containerRef}
        data-testid="epub-render-container"
        className={`w-full rounded-[10px] overflow-hidden ${
          isFullPage ? 'h-[calc(100dvh-2rem)] max-w-[78ch] mx-auto' : 'min-h-[480px]'
        }`}
        style={{ backgroundColor: activeTheme.surfaceBg }}
      />
    </div>
  );
});

export default React.memo(EpubRenderer);
