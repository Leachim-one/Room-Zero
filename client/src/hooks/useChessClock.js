/**
 * useChessClock.js
 * Manages two chess clocks (white and black) with increment support.
 * Returns time remaining in ms per side, and controls to start/stop/switch.
 */

import { useState, useRef, useEffect, useCallback } from 'react';

export function parseTimeControl(tc) {
  // "3+2" -> { baseMs: 180000, incrementMs: 2000 }
  // "unlimited" -> { baseMs: Infinity, incrementMs: 0 }
  if (tc === 'unlimited') return { baseMs: Infinity, incrementMs: 0 };
  const [base, inc] = tc.split('+').map(Number);
  return { baseMs: base * 60 * 1000, incrementMs: (inc || 0) * 1000 };
}

export function formatClock(ms) {
  if (!isFinite(ms)) return '∞';
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function useChessClock({ timeControl = '10+0', onTimeout } = {}) {
  const { baseMs, incrementMs } = parseTimeControl(timeControl);

  const [whiteMs, setWhiteMs] = useState(baseMs);
  const [blackMs, setBlackMs] = useState(baseMs);
  const [activeSide, setActiveSide] = useState(null); // 'white' | 'black' | null
  const [isRunning, setIsRunning] = useState(false);

  const intervalRef = useRef(null);
  const lastTickRef = useRef(null);
  const activeRef = useRef(activeSide);

  useEffect(() => {
    activeRef.current = activeSide;
  }, [activeSide]);

  const stop = useCallback(() => {
    setIsRunning(false);
    setActiveSide(null);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const tick = useCallback(() => {
    const now = Date.now();
    const elapsed = now - (lastTickRef.current || now);
    lastTickRef.current = now;

    const side = activeRef.current;
    if (!side) return;

    if (side === 'white') {
      setWhiteMs((prev) => {
        const next = Math.max(0, prev - elapsed);
        if (next === 0) {
          stop();
          onTimeout?.('white');
        }
        return next;
      });
    } else {
      setBlackMs((prev) => {
        const next = Math.max(0, prev - elapsed);
        if (next === 0) {
          stop();
          onTimeout?.('black');
        }
        return next;
      });
    }
  }, [stop, onTimeout]);

  // Switch clock to the other side (call after a move is made)
  const switchClock = useCallback(
    (movedSide) => {
      // Add increment to the side that just moved
      if (!isFinite(baseMs)) return; // unlimited — no clock

      if (movedSide === 'white') {
        setWhiteMs((prev) => Math.min(baseMs, prev + incrementMs));
        setActiveSide('black');
        activeRef.current = 'black';
      } else {
        setBlackMs((prev) => Math.min(baseMs, prev + incrementMs));
        setActiveSide('white');
        activeRef.current = 'white';
      }

      if (!isRunning) {
        setIsRunning(true);
        lastTickRef.current = Date.now();
        intervalRef.current = setInterval(tick, 100);
      }
    },
    [baseMs, incrementMs, isRunning, tick]
  );

  // Start clock for a specific side (call at game start after first move)
  const start = useCallback(
    (side) => {
      if (!isFinite(baseMs)) return;
      setActiveSide(side);
      activeRef.current = side;
      setIsRunning(true);
      lastTickRef.current = Date.now();
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = setInterval(tick, 100);
    },
    [baseMs, tick]
  );

  const reset = useCallback(() => {
    stop();
    setWhiteMs(baseMs);
    setBlackMs(baseMs);
  }, [baseMs, stop]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return {
    whiteMs,
    blackMs,
    activeSide,
    isRunning,
    start,
    switchClock,
    stop,
    reset,
    formatClock,
  };
}
