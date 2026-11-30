import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, ThumbsUp, ThumbsDown, Sparkles, SlidersHorizontal, X } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../hooks/useAuth';
import { MOTIVATION_CHANGED_EVENT } from './TodaysWhyWidget';

export default function MotivationNotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  const loadInbox = useCallback(async () => {
    if (!user?._id) return;
    try {
      setLoading(true);
      const res = await api.get('/motivation/inbox?limit=15');
      const d = res.data?.data;
      if (d) {
        setEnabled(Boolean(d.enabled));
        setUnreadCount(Number(d.unreadCount || 0));
        setItems(Array.isArray(d.items) ? d.items : []);
      }
    } catch {
      // Non-blocking header bell
    } finally {
      setLoading(false);
    }
  }, [user?._id]);

  useEffect(() => {
    loadInbox();
    const onUpdated = () => loadInbox();
    window.addEventListener(MOTIVATION_CHANGED_EVENT, onUpdated);
    return () => window.removeEventListener(MOTIVATION_CHANGED_EVENT, onUpdated);
  }, [loadInbox]);

  useEffect(() => {
    if (!open) return undefined;
    const onClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleMarkAllRead = async () => {
    try {
      await api.post('/motivation/inbox/read-all');
      setUnreadCount(0);
      setItems((prev) => prev.map((it) => ({ ...it, readAt: it.readAt || new Date().toISOString() })));
    } catch {
      // ignore
    }
  };

  const handleFeedback = async (item, action) => {
    if (!item.messageId) return;
    try {
      await api.post(`/motivation/messages/${item.messageId}/feedback`, {
        action,
        deliveryId: item.id,
      });
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, feedback: action } : it))
      );
      window.dispatchEvent(new CustomEvent(MOTIVATION_CHANGED_EVENT));
    } catch {
      // ignore
    }
  };

  if (!user || !enabled) return null;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="btn-motivation-inbox"
        aria-label="Motivation notifications"
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadInbox();
        }}
        className={`relative min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] border transition-colors cursor-pointer ${
          open
            ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--accent-text)]'
            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
        }`}
        title="Notification Center"
      >
        <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} />
        {unreadCount > 0 && (
          <span
            data-testid="motivation-unread-badge"
            className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[11px] font-bold tabular-nums leading-none"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="motivation-inbox-panel"
          role="dialog"
          aria-label="In-app notification center"
          className="fixed sm:absolute right-3 sm:right-0 top-[62px] sm:top-full sm:mt-2 w-[calc(100vw-24px)] sm:w-[380px] max-h-[75vh] flex flex-col rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Notification Center
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Private anchors appear safely inside the app only.
              </p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1"
                  title="Mark all read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Read all</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notification center"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {loading && items.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                Loading notifications…
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                No motivation notifications yet.
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 space-y-2 ${
                    !item.readAt ? 'bg-[var(--accent-tint)]/30' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </span>
                    <span className="text-[var(--text-muted)] font-mono">
                      {item.localDate}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {item.body}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1">
                      {item.messageId && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleFeedback(item, 'up')}
                            aria-label="Thumbs up"
                            className={`min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg border text-xs ${
                              item.feedback === 'up'
                                ? 'bg-[var(--success-tint)] border-[var(--success-border)] text-[var(--success-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFeedback(item, 'down')}
                            aria-label="Thumbs down"
                            className={`min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg border text-xs ${
                              item.feedback === 'down'
                                ? 'bg-[var(--danger-tint)] border-[var(--danger-border)] text-[var(--danger-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFeedback(item, 'more_like_this')}
                            aria-label="More like this"
                            className={`min-h-[32px] px-2 inline-flex items-center gap-1 rounded-lg border text-xs ${
                              item.feedback === 'more_like_this'
                                ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--accent-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                            }`}
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>More</span>
                          </button>
                        </>
                      )}
                    </div>
                    {item.isPrivate && (
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        Private
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2 text-xs">
            <Link
              to="/motivation"
              onClick={() => setOpen(false)}
              className="font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1.5 no-underline"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Manage Anchors &amp; Messages</span>
            </Link>
            <Link
              to="/settings"
              onClick={() => setOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] no-underline"
            >
              Settings
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
