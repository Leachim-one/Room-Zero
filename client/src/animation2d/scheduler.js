/**
 * client/src/animation2d/scheduler.js
 * Shared single-rAF animation clock for all Exercise2DStage instances.
 * Drives multiple visible cards cleanly without spawning per-card intervals or video decoders.
 */

class Animation2DScheduler {
  constructor() {
    this.subscribers = new Set();
    this.rafId = null;
    this.lastTs = null;
  }

  subscribe(callback) {
    this.subscribers.add(callback);
    this._ensureRunning();
    return () => {
      this.subscribers.delete(callback);
      if (this.subscribers.size === 0) {
        this._stop();
      }
    };
  }

  _ensureRunning() {
    if (this.rafId !== null || typeof window === 'undefined') return;
    const tick = (ts) => {
      if (this.lastTs === null) this.lastTs = ts;
      const dtSec = Math.min(0.1, Math.max(0, (ts - this.lastTs) / 1000));
      this.lastTs = ts;

      this.subscribers.forEach((cb) => {
        try {
          cb(dtSec, ts);
        } catch {
          // isolate subscriber callback errors so shared clock stays alive
        }
      });

      if (this.subscribers.size > 0) {
        this.rafId = window.requestAnimationFrame(tick);
      } else {
        this.rafId = null;
        this.lastTs = null;
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  _stop() {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastTs = null;
  }
}

export const globalAnimationScheduler = new Animation2DScheduler();
