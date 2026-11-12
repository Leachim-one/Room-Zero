/**
 * client/src/utils/videoConcurrency.js
 * Global Video Concurrency Manager
 *
 * Caps simultaneously active playing HTML5 video streams to 6 across the viewport.
 * Automatically pauses off-screen videos via IntersectionObserver.
 * Respects `prefers-reduced-motion` and `navigator.connection.saveData`.
 */

class VideoConcurrencyManager {
  constructor(maxConcurrent = 6) {
    this.maxConcurrent = maxConcurrent;
    this.activeVideos = new Set();
    this.visibleQueue = [];
    this.observer = null;

    if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
      this.observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const videoEl = entry.target;
            if (entry.isIntersecting) {
              this.enqueue(videoEl);
            } else {
              this.dequeue(videoEl);
            }
          }
        },
        { threshold: 0.15 }
      );
    }
  }

  shouldAutoplay() {
    if (typeof window === 'undefined') return false;
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = navigator.connection && navigator.connection.saveData;
    return !reducedMotion && !saveData;
  }

  register(videoEl) {
    if (!videoEl || !this.observer) return;
    this.observer.observe(videoEl);
  }

  unregister(videoEl) {
    if (!videoEl) return;
    if (this.observer) this.observer.unobserve(videoEl);
    this.dequeue(videoEl);
  }

  enqueue(videoEl) {
    if (!this.shouldAutoplay()) {
      videoEl.pause();
      return;
    }

    if (!this.visibleQueue.includes(videoEl) && !this.activeVideos.has(videoEl)) {
      this.visibleQueue.push(videoEl);
    }
    this.flush();
  }

  dequeue(videoEl) {
    this.visibleQueue = this.visibleQueue.filter((v) => v !== videoEl);
    if (this.activeVideos.has(videoEl)) {
      try {
        videoEl.pause();
      } catch (_) {}
      this.activeVideos.delete(videoEl);
      this.flush();
    }
  }

  flush() {
    if (!this.shouldAutoplay()) return;

    while (this.activeVideos.size < this.maxConcurrent && this.visibleQueue.length > 0) {
      const videoEl = this.visibleQueue.shift();
      if (videoEl && videoEl.isConnected) {
        this.activeVideos.add(videoEl);
        videoEl.play().catch(() => {
          this.activeVideos.delete(videoEl);
        });
      }
    }
  }
}

export const globalVideoManager = new VideoConcurrencyManager(6);
