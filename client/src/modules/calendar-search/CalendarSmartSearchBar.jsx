import React, { useState, useEffect, useRef } from 'react';
import { Search, Calendar, Plus, Bell, ExternalLink, RotateCcw } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

export default function CalendarSmartSearchBar({
  todayKey,
  onJumpToDate,
  onQuickAddEvent,
}) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState([]);
  const [flatResults, setFlatResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [allowExternal, setAllowExternal] = useState(false);
  const [lastSelected, setLastSelected] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      setGroups([]);
      setFlatResults([]);
      setOpen(false);
      return undefined;
    }
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get(
          `/calendar-search?q=${encodeURIComponent(clean)}&today=${encodeURIComponent(todayKey)}&external=${allowExternal ? '1' : '0'}`
        );
        const d = res.data?.data;
        setGroups(d?.groups || []);
        setFlatResults(d?.results || []);
        setActiveIdx(0);
        setOpen(true);
      } catch {
        setGroups([]);
        setFlatResults([]);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timerRef.current);
  }, [query, todayKey, allowExternal]);

  const handleSelectItem = (item) => {
    if (!item?.date) return;
    onJumpToDate(item.date);
    setLastSelected(item);
    setOpen(false);
    toast.success(`Jumped to ${item.title} (${item.date}).`);
  };

  const handleKeyDown = (e) => {
    if (!open || flatResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % flatResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + flatResults.length) % flatResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSelectItem(flatResults[activeIdx] || flatResults[0]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div
      data-testid="calendar-smart-search"
      className="relative p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            data-testid="calendar-smart-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => flatResults.length > 0 && setOpen(true)}
            placeholder='Jump anywhere: "Palm Sunday", "next Friday", "When did I learn const?", topic/project, book, or date...'
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] px-2 min-h-[44px]">
          <input
            type="checkbox"
            checked={allowExternal}
            onChange={(e) => setAllowExternal(e.target.checked)}
          />
          External fallback
        </label>
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setOpen(false);
              setLastSelected(null);
            }}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-muted)]"
          >
            Clear
          </button>
        )}
      </div>

      {lastSelected?.previousDate && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-[var(--text-secondary)]">
          <span>
            Showing <strong className="text-[var(--text-primary)]">{lastSelected.title}</strong> ({lastSelected.date})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onJumpToDate(lastSelected.previousDate)}
              className="inline-flex items-center gap-1 text-[var(--accent-text)] font-semibold hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Previous ({lastSelected.previousDate})
            </button>
            <button
              type="button"
              onClick={() => onQuickAddEvent(lastSelected, false)}
              className="inline-flex items-center gap-1 text-[var(--text-primary)] font-semibold hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              Add to Calendar
            </button>
            <button
              type="button"
              onClick={() => onQuickAddEvent(lastSelected, true)}
              className="inline-flex items-center gap-1 text-[var(--accent-text)] font-semibold hover:underline"
            >
              <Bell className="w-3.5 h-3.5" />
              Remind me
            </button>
          </div>
        </div>
      )}

      {open && (
        <div
          role="listbox"
          className="mt-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-lg max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]"
        >
          {loading ? (
            <div className="p-3 text-xs text-[var(--text-muted)]">Searching…</div>
          ) : groups.length === 0 ? (
            <div className="p-3 text-xs text-[var(--text-muted)]">
              No matches found for &quot;{query}&quot;. Try a holiday, plain date (e.g. 2027-03-21), or enable External fallback.
            </div>
          ) : (
            groups.map((grp) => (
              <div key={grp.id} className="p-2 space-y-1">
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {grp.label}
                </div>
                {grp.items.map((item) => {
                  const idx = flatResults.findIndex((r) => r.id === item.id);
                  const isActive = idx === activeIdx;
                  return (
                    <div
                      key={item.id}
                      role="option"
                      aria-selected={isActive}
                      className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg text-xs cursor-pointer ${
                        isActive ? 'bg-[var(--accent-tint)]' : 'hover:bg-[var(--bg-elevated)]'
                      }`}
                      onClick={() => handleSelectItem(item)}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span>{item.title}</span>
                          {item.citationUrl && (
                            <a
                              href={item.citationUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-[var(--accent-text)]"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        {item.note && (
                          <div className="text-[11px] text-[var(--text-muted)] truncate max-w-xl">
                            {item.note}
                          </div>
                        )}
                      </div>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                        {item.date}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
