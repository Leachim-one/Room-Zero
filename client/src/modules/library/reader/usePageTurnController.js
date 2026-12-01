import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Shared page-turn controller for EPUB, PDF, and TXT renderers:
 * - Coordinates edge buttons, normal-mode footer controls, keyboard shortcuts, and touch swipes
 * - Enforces first/last page boundaries from navState ({ canPrev, canNext, label })
 * - Triggers subtle transitions honoring prefers-reduced-motion
 */
export function usePageTurnController({
  rendererRef,
  navState,
  isFullPage,
  hasOverlaysOpen = false,
  onWakeControls,
  onToggleFullPage,
  onExitFullPage,
  onCloseOverlays,
  onZoomDelta,
  onZoomReset,
}) {
  const [pageTurnAnim, setPageTurnAnim] = useState(null); // 'prev' | 'next' | null
  const animTimerRef = useRef(null);
  const swipeStartRef = useRef(null);

  const refs = useRef({
    navState,
    isFullPage,
    hasOverlaysOpen,
    onWakeControls,
    onToggleFullPage,
    onExitFullPage,
    onCloseOverlays,
    onZoomDelta,
    onZoomReset,
  });
  refs.current = {
    navState,
    isFullPage,
    hasOverlaysOpen,
    onWakeControls,
    onToggleFullPage,
    onExitFullPage,
    onCloseOverlays,
    onZoomDelta,
    onZoomReset,
  };

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  const triggerTurnAnim = useCallback((dir) => {
    if (prefersReducedMotion()) return;
    setPageTurnAnim(dir);
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => setPageTurnAnim(null), 140);
  }, []);

  const turnPrev = useCallback(() => {
    if (!refs.current.navState?.canPrev) return;
    refs.current.onWakeControls?.();
    triggerTurnAnim('prev');
    rendererRef.current?.prev?.();
  }, [rendererRef, triggerTurnAnim]);

  const turnNext = useCallback(() => {
    if (!refs.current.navState?.canNext) return;
    refs.current.onWakeControls?.();
    triggerTurnAnim('next');
    rendererRef.current?.next?.();
  }, [rendererRef, triggerTurnAnim]);

  const handleKeyDown = useCallback(
    (e) => {
      if (!e) return;
      const target = e.target;
      const tag = String(target?.tagName || '').toLowerCase();
      const inEditable =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        Boolean(target?.isContentEditable);
      if (inEditable) return;

      const {
        isFullPage: full,
        hasOverlaysOpen: overlays,
        onExitFullPage: exitFull,
        onCloseOverlays: closeOverlays,
        onToggleFullPage: toggleFull,
        onZoomDelta: zoomDelta,
        onZoomReset: zoomReset,
        onWakeControls: wake,
      } = refs.current;

      if (e.key === 'Escape') {
        if (full) {
          e.preventDefault?.();
          exitFull?.();
        } else if (overlays) {
          e.preventDefault?.();
          closeOverlays?.();
        }
        return;
      }

      if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault?.();
        toggleFull?.();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault?.();
        zoomDelta?.(0.15);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        e.preventDefault?.();
        zoomDelta?.(-0.15);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault?.();
        zoomReset?.();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault?.();
        wake?.();
        turnNext();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault?.();
        wake?.();
        turnPrev();
        return;
      }
      if (e.key === ' ' || e.code === 'Space') {
        // Ignore Space when focused on interactive buttons/links so clicking still works normally
        if (tag === 'button' || tag === 'a') return;
        e.preventDefault?.();
        wake?.();
        if (e.shiftKey) turnPrev();
        else turnNext();
      }
    },
    [turnNext, turnPrev]
  );

  const handleIframeSwipe = useCallback(
    (dir) => {
      if (dir === 'next') turnNext();
      else if (dir === 'prev') turnPrev();
    },
    [turnNext, turnPrev]
  );

  const swipeHandlers = useMemo(
    () => ({
      onTouchStart: (e) => {
        if (e.touches?.length !== 1) {
          swipeStartRef.current = null;
          return;
        }
        const t = e.touches[0];
        swipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
      },
      onTouchMove: (e) => {
        if (e.touches?.length !== 1) {
          swipeStartRef.current = null;
        }
      },
      onTouchEnd: (e) => {
        const start = swipeStartRef.current;
        swipeStartRef.current = null;
        if (!start) return;
        const sel = typeof window !== 'undefined' ? window.getSelection?.()?.toString?.() : '';
        if (sel && sel.trim().length > 0) return;

        const endTouch = e.changedTouches?.[0];
        if (!endTouch) return;
        const dx = endTouch.clientX - start.x;
        const dy = endTouch.clientY - start.y;
        const dt = Date.now() - start.time;
        if (dt <= 600 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) turnNext();
          else turnPrev();
        }
      },
    }),
    [turnNext, turnPrev]
  );

  return {
    turnPrev,
    turnNext,
    pageTurnAnim,
    handleKeyDown,
    handleIframeSwipe,
    swipeHandlers,
  };
}
