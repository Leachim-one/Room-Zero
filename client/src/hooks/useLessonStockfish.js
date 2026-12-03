import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const DEFAULT_TIMEOUT_MS = 8000;

export default function useLessonStockfish() {
  const engineRef = useRef(null);
  const mountedRef = useRef(true);

  const [isReady, setIsReady] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [engineError, setEngineError] = useState(null);

  useEffect(() => {
    mountedRef.current = true;
    if (typeof Worker === 'undefined') {
      setEngineError('Web Worker unavailable in this browser.');
      return () => {
        mountedRef.current = false;
      };
    }

    let worker;
    try {
      worker = new Worker('/stockfish/stockfish.js');
    } catch (err) {
      setEngineError(err?.message || 'Failed to start Stockfish worker');
      return () => {
        mountedRef.current = false;
      };
    }

    let disposed = false;
    let bootTimer = null;
    let resolveBootFn = null;

    const instance = {
      worker,
      listener: null,
      queue: Promise.resolve(),
      disposed: () => disposed,
    };
    engineRef.current = instance;
    setIsReady(false);
    setEngineError(null);

    const handleMessage = (event) => {
      if (disposed || engineRef.current !== instance) return;
      const line = typeof event.data === 'string' ? event.data : String(event.data || '');
      if (instance.listener) {
        instance.listener(line);
      }
    };

    const handleError = (err) => {
      if (disposed || engineRef.current !== instance) return;
      if (mountedRef.current) {
        setEngineError(err?.message || 'Stockfish worker error');
        setIsThinking(false);
      }
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);

    instance.queue = new Promise((resolve) => {
      resolveBootFn = resolve;
      let phase = 'uci';
      let done = false;

      const finishBoot = () => {
        if (done) return;
        done = true;
        if (bootTimer) {
          clearTimeout(bootTimer);
          bootTimer = null;
        }
        instance.listener = null;
        if (!disposed && mountedRef.current && engineRef.current === instance) {
          setIsReady(true);
        }
        resolve();
      };

      bootTimer = setTimeout(finishBoot, 6000);

      instance.listener = (line) => {
        if (disposed) {
          finishBoot();
          return;
        }
        if (phase === 'uci' && line === 'uciok') {
          phase = 'ready';
          worker.postMessage('isready');
        } else if (phase === 'ready' && line === 'readyok') {
          finishBoot();
        }
      };

      worker.postMessage('uci');
    });

    return () => {
      disposed = true;
      mountedRef.current = false;
      if (bootTimer) {
        clearTimeout(bootTimer);
        bootTimer = null;
      }
      instance.listener = null;
      if (resolveBootFn) resolveBootFn();
      if (engineRef.current === instance) {
        engineRef.current = null;
      }
      try {
        worker.postMessage('quit');
      } catch {
        // ignore
      }
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      worker.terminate();
    };
  }, []);

  const runSearch = useCallback((fen, { depth = 8, skillLevel = 20 } = {}) => {
    const instance = engineRef.current;
    if (!instance || instance.disposed()) {
      return Promise.reject(new Error('Stockfish worker is not available'));
    }

    const runPromise = instance.queue.then(
      () =>
        new Promise((resolve, reject) => {
          if (instance.disposed() || engineRef.current !== instance) {
            reject(new Error('Stockfish worker was disposed'));
            return;
          }

          if (mountedRef.current) setIsThinking(true);

          const turn = String(fen || '').split(' ')[1] || 'w';
          const clampedSkill = Math.max(0, Math.min(20, Number(skillLevel ?? 20)));
          const safeDepth = Math.max(1, Math.min(16, Number(depth ?? 8)));

          let phase = 'sync';
          let scoreCp = 0;
          let mateIn = null;
          let pvUci = [];
          let resolved = false;

          const finish = (err, result) => {
            if (resolved) return;
            resolved = true;
            clearTimeout(timeoutId);
            instance.listener = null;
            if (mountedRef.current && engineRef.current === instance) {
              setIsThinking(false);
            }
            if (err) reject(err);
            else resolve(result);
          };

          const timeoutId = setTimeout(() => {
            try {
              instance.worker.postMessage('stop');
            } catch {
              // ignore
            }
            finish(null, {
              fen,
              turn,
              bestMoveUci: pvUci[0] || null,
              scoreCp,
              mateIn,
              pvUci,
              timedOut: true,
            });
          }, DEFAULT_TIMEOUT_MS);

          instance.listener = (line) => {
            if (instance.disposed() || engineRef.current !== instance) {
              finish(new Error('Stockfish worker was disposed'));
              return;
            }
            if (phase === 'sync') {
              if (line === 'readyok') {
                phase = 'search';
                instance.worker.postMessage(`setoption name Skill Level value ${clampedSkill}`);
                instance.worker.postMessage(`position fen ${fen}`);
                instance.worker.postMessage(`go depth ${safeDepth}`);
              }
              return;
            }

            if (line.startsWith('info ') && line.includes(' score ')) {
              const mCp = line.match(/\bscore cp (-?\d+)/);
              const mMate = line.match(/\bscore mate (-?\d+)/);
              const mPv = line.match(/\bpv (.+)$/);
              if (mCp) {
                const rawCp = Number.parseInt(mCp[1], 10);
                scoreCp = turn === 'w' ? rawCp : -rawCp;
                mateIn = null;
              } else if (mMate) {
                const rawMate = Number.parseInt(mMate[1], 10);
                mateIn = turn === 'w' ? rawMate : -rawMate;
                scoreCp = mateIn > 0 ? 10000 - mateIn * 100 : -10000 - mateIn * 100;
              }
              if (mPv) {
                pvUci = mPv[1].trim().split(/\s+/).filter(Boolean);
              }
            } else if (line.startsWith('bestmove ')) {
              const parts = line.split(/\s+/);
              const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
              finish(null, {
                fen,
                turn,
                bestMoveUci,
                scoreCp,
                mateIn,
                pvUci,
                timedOut: false,
              });
            }
          };

          instance.worker.postMessage('stop');
          instance.worker.postMessage('isready');
        })
    );

    instance.queue = runPromise.catch(() => {});
    return runPromise;
  }, []);

  const analyzePosition = useCallback(
    (fen, options = {}) => {
      const opts = typeof options === 'number' ? { depth: options } : (options || {});
      return runSearch(fen, { depth: opts.depth ?? 8, skillLevel: 20 });
    },
    [runSearch]
  );

  const getBestReply = useCallback(
    (fen, options = {}) =>
      runSearch(fen, {
        depth: options.depth ?? 7,
        skillLevel: options.skillLevel ?? 16,
      }),
    [runSearch]
  );

  return useMemo(
    () => ({
      isReady,
      isThinking,
      engineError,
      analyzePosition,
      getBestReply,
    }),
    [isReady, isThinking, engineError, analyzePosition, getBestReply]
  );
}
