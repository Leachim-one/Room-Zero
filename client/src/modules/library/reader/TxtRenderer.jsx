import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import api from '../../../api/axios';
import { getCachedChapterText, prefetchChapterText } from '../readingCache';
import { prefersReducedMotion } from './usePageTurnController';

function parseTxtPositionRatio(posLoc = '', chapterIdx = 0) {
  const m = String(posLoc || '').match(/^txt:(\d+):([\d.]+)$/);
  if (m && Number(m[1]) === Number(chapterIdx)) {
    const val = Number(m[2]);
    if (Number.isFinite(val)) return Math.max(0, Math.min(1, val));
  }
  return 0;
}

const TxtRenderer = forwardRef(function TxtRenderer(
  {
    book,
    chapterIndex,
    activeTheme,
    zoomLevel,
    lineHeight,
    isFullPage,
    scrollContainerRef,
    onProgressUpdate,
    onChapterChange,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onNavStateChange,
    onReady,
  },
  ref
) {
  const [text, setText] = useState('');
  const [loadingText, setLoadingText] = useState(true);
  const textRef = useRef('');
  const pendingRatioRef = useRef(
    parseTxtPositionRatio(book?.positionLocation, chapterIndex)
  );
  const pinchDistRef = useRef(null);
  const rafScrollRef = useRef(null);

  const fontSizePx = Math.max(12, Math.min(43, Math.round(17 * (zoomLevel || 1))));
  const totalChapters = Math.max(1, book?.chapters?.length || 1);

  const handlersRef = useRef({
    onProgressUpdate,
    onChapterChange,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onNavStateChange,
    onReady,
  });
  handlersRef.current = {
    onProgressUpdate,
    onChapterChange,
    onZoomDelta,
    onPinchZoom,
    onPinchEnd,
    onNavStateChange,
    onReady,
  };

  const getScrollEl = () => scrollContainerRef?.current || null;

  const computePageStep = useCallback(
    (el) => {
      const viewportH = el?.clientHeight || 480;
      // Leave ~2 lines of context overlap so readers never lose their place across page turns
      const lineOverlapPx = Math.round(fontSizePx * lineHeight * 2);
      return Math.max(80, Math.round(viewportH - lineOverlapPx));
    },
    [fontSizePx, lineHeight]
  );

  const emitNavState = useCallback(
    (el, chIdx, pctOverride = null) => {
      const target = el || getScrollEl();
      const scrollTop = target?.scrollTop || 0;
      const scrollHeight = target?.scrollHeight || 0;
      const clientHeight = target?.clientHeight || 1;
      const maxScroll = Math.max(0, scrollHeight - clientHeight);
      const step = computePageStep(target);
      const ratio = maxScroll <= 0 ? 0 : Math.max(0, Math.min(1, scrollTop / maxScroll));
      const pct =
        pctOverride !== null
          ? pctOverride
          : Math.max(0, Math.min(100, Math.round(((chIdx + ratio) / totalChapters) * 100)));
      const totalPagesInCh = maxScroll <= 4 ? 1 : Math.max(1, Math.ceil(scrollHeight / step));
      const pageInCh =
        maxScroll <= 4 ? 1 : Math.min(totalPagesInCh, Math.floor((scrollTop + 4) / step) + 1);
      handlersRef.current.onNavStateChange?.({
        canPrev: chIdx > 0 || scrollTop > 4,
        canNext: chIdx < totalChapters - 1 || scrollTop < maxScroll - 4,
        label: `Ch. ${chIdx + 1}/${totalChapters} · p. ${pageInCh}/${totalPagesInCh} · ${pct}%`,
      });
    },
    [computePageStep, totalChapters]
  );

  const captureScrollRatio = useCallback(() => {
    const el = getScrollEl();
    if (!el) return pendingRatioRef.current || 0;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 0) return 0;
    const r = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
    pendingRatioRef.current = r;
    return r;
  }, []);

  const applyScrollRatio = useCallback(
    (ratio) => {
      const el = getScrollEl();
      if (!el) return;
      const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
      pendingRatioRef.current = clamped;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      el.scrollTop = Math.round(clamped * maxScroll);
      emitNavState(el, chapterIndex);
    },
    [chapterIndex, emitNavState]
  );

  // Load current chapter via cache + prefetch next chapter in background
  useEffect(() => {
    if (!book?._id) return undefined;
    let active = true;
    setLoadingText(true);

    const fetchChapter = (idx) => async () => {
      const res = await api.get(`/reading/books/${book._id}/chapters/${idx}/text`);
      return res.data?.data?.text || '';
    };

    getCachedChapterText(book._id, chapterIndex, fetchChapter(chapterIndex))
      .then((content) => {
        if (!active) return;
        textRef.current = content || '';
        setText(content || '');
        handlersRef.current.onReady?.();

        // Prefetch next chapter silently for instant page turn
        if (chapterIndex + 1 < totalChapters) {
          prefetchChapterText(book._id, chapterIndex + 1, fetchChapter(chapterIndex + 1));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingText(false);
      });

    return () => {
      active = false;
    };
  }, [book?._id, chapterIndex, totalChapters]);

  // Restore saved scroll ratio when chapter finishes loading, or preserve ratio across zoom/theme/full-page reflow
  useLayoutEffect(() => {
    if (loadingText) return;
    const targetRatio = pendingRatioRef.current;
    const id = requestAnimationFrame(() => applyScrollRatio(targetRatio));
    return () => cancelAnimationFrame(id);
  }, [loadingText, fontSizePx, lineHeight, activeTheme.id, isFullPage, chapterIndex, applyScrollRatio]);

  // Capture live scroll ratio from parent scroll container -> update overall progress & debounced save
  useEffect(() => {
    const el = getScrollEl();
    if (!el) return undefined;
    const onScroll = () => {
      if (rafScrollRef.current) return;
      rafScrollRef.current = requestAnimationFrame(() => {
        rafScrollRef.current = null;
        const ratio = captureScrollRatio();
        const pct = Math.max(
          0,
          Math.min(100, Math.round(((chapterIndex + ratio) / totalChapters) * 100))
        );
        emitNavState(el, chapterIndex, pct);
        handlersRef.current.onProgressUpdate?.({
          positionLocation: `txt:${chapterIndex}:${ratio.toFixed(4)}`,
          currentChapterIndex: chapterIndex,
          progressPct: pct,
        });
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => emitNavState(el, chapterIndex));
      ro.observe(el);
    }
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro?.disconnect?.();
      if (rafScrollRef.current) {
        cancelAnimationFrame(rafScrollRef.current);
        rafScrollRef.current = null;
      }
    };
  }, [chapterIndex, totalChapters, captureScrollRatio, emitNavState]);

  const jumpToChapter = (nextIdx, ratioOverride = 0) => {
    const clamped = Math.max(0, Math.min(totalChapters - 1, Number(nextIdx) || 0));
    pendingRatioRef.current = Math.max(0, Math.min(1, ratioOverride));
    handlersRef.current.onChapterChange?.(clamped);
    const pct = Math.max(
      0,
      Math.min(100, Math.round(((clamped + pendingRatioRef.current) / totalChapters) * 100))
    );
    handlersRef.current.onProgressUpdate?.({
      currentChapterIndex: clamped,
      positionLocation: `txt:${clamped}:${pendingRatioRef.current.toFixed(4)}`,
      progressPct: pct,
    });
  };

  useImperativeHandle(ref, () => ({
    prev: () => {
      const el = getScrollEl();
      if (el && el.scrollTop > 4) {
        const step = computePageStep(el);
        const nextTop = Math.max(0, el.scrollTop - step);
        el.scrollTo({
          top: nextTop,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
        return;
      }
      if (chapterIndex > 0) {
        jumpToChapter(chapterIndex - 1, 1.0);
      }
    },
    next: () => {
      const el = getScrollEl();
      const maxScroll = el ? Math.max(0, el.scrollHeight - el.clientHeight) : 0;
      if (el && el.scrollTop < maxScroll - 4) {
        const step = computePageStep(el);
        const nextTop = Math.min(maxScroll, el.scrollTop + step);
        el.scrollTo({
          top: nextTop,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
        return;
      }
      if (chapterIndex < totalChapters - 1) {
        jumpToChapter(chapterIndex + 1, 0);
      }
    },
    goToChapter: (chOrIndex) => {
      const idx = typeof chOrIndex === 'number' ? chOrIndex : chOrIndex?.index ?? 0;
      jumpToChapter(idx, 0);
    },
    goToLocation: (bm) => {
      const m = String(bm?.location || '').match(/^txt:(\d+):([\d.]+)$/);
      if (m) {
        const bmCh = Number(m[1]);
        const bmRatio = Number(m[2]);
        if (bmCh === chapterIndex) {
          applyScrollRatio(bmRatio);
        } else {
          jumpToChapter(bmCh, bmRatio);
        }
        return;
      }
      jumpToChapter(Number(bm?.chapterIndex) || 0, 0);
    },
    getBookmarkSnapshot: () => {
      const ratio = captureScrollRatio();
      const chTitle = book?.chapters?.[chapterIndex]?.title || `Chapter ${chapterIndex + 1}`;
      return {
        label: `${chTitle} (${Math.round(ratio * 100)}%)`.slice(0, 120),
        location: `txt:${chapterIndex}:${ratio.toFixed(4)}`,
        chapterIndex,
      };
    },
    getCurrentChapterText: async () => textRef.current || '',
  }));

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
      pinchDistRef.current = Math.hypot(dx, dy);
    }
  };

  const handleTouchMove = (e) => {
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

  const handleTouchEnd = () => {
    if (pinchDistRef.current) {
      pinchDistRef.current = null;
      handlersRef.current.onPinchEnd?.();
    }
  };

  return (
    <article
      data-testid="txt-render-article"
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="max-w-[68ch] mx-auto whitespace-pre-wrap font-serif pb-10"
      style={{
        color: activeTheme.textColor,
        fontSize: `${fontSizePx}px`,
        lineHeight,
      }}
    >
      <h2 className="font-display text-xl sm:text-2xl font-bold mb-5">
        {book?.chapters?.[chapterIndex]?.title || `Chapter ${chapterIndex + 1}`}
      </h2>
      {loadingText ? (
        <div className="space-y-3 animate-pulse" aria-hidden="true">
          <div className="h-4 w-full rounded bg-current opacity-15" />
          <div className="h-4 w-11/12 rounded bg-current opacity-10" />
          <div className="h-4 w-5/6 rounded bg-current opacity-10" />
        </div>
      ) : (
        text || 'Empty chapter text.'
      )}
    </article>
  );
});

export default React.memo(TxtRenderer);
